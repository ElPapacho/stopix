const { AVATARS } = require('../data/presets');
const analytics = require('../data/analytics');
const { rooms } = require('./state');
const {
  normalizeText,
  startsWithLetter,
  generateRoomCode,
  defaultRules,
  getReportThreshold,
  sanitizeRoomState,
  broadcastRoom
} = require('./helpers');
const {
  resetOfficialRoomToLobby,
  startOfficialLobbyCountdown
} = require('./officialRooms');
const {
  clearVotingTimers,
  advanceFromResults,
  checkAllHumansReadyForNext,
  resolveCurrentVotingCategory,
  checkAllHumansValidated,
  finalizeRound,
  startRound
} = require('./gameEngine');
const {
  selectDrawWord,
  rerollDrawSuggestions,
  handleDrawStroke,
  handleDrawClear,
  handleDrawUndo,
  handleDrawGuess,
  finishDrawTurn
} = require('./drawEngine');
const {
  sanitizeUGCText,
  sanitizeNickname,
  trackChatBehavior,
  checkSabotageStop,
  getSmartReportThreshold,
  checkReporterRateLimit,
  recordReporterUsed
} = require('./moderation');

function attachWebSocketHandlers(wss) {
  wss.on('connection', (ws) => {
    let currentRoom = null;
    let currentPlayerId = null;

    ws.on('message', (rawMsg) => {
      let msg;
      try {
        msg = JSON.parse(rawMsg.toString());
      } catch {
        return;
      }

      const { type } = msg;

      if (type === 'create_room') {
        let code = generateRoomCode();
        while (rooms.has(code)) code = generateRoomCode();

        const playerId = 'p_' + Math.random().toString(36).slice(2, 9);
        const playerName = sanitizeNickname(msg.name, 'Jugador 1');
        const isPublic = msg.isPublic !== false;
        const gameMode = msg.gameMode === 'draw' ? 'draw' : 'classic';
        const cleanPin = !isPublic && typeof msg.pin === 'string' && /^\d{4}$/.test(msg.pin.trim())
          ? msg.pin.trim()
          : '';
        const baseRules = defaultRules(gameMode);
        const rawRoomName = msg.roomName || (gameMode === 'draw' ? `🎨 Sala de ${playerName}` : `Sala de ${playerName}`);
        const room = {
          code,
          hostId: playerId,
          gameMode,
          isPublic,
          pin: cleanPin,
          roomName: sanitizeUGCText(rawRoomName, 32) || `Sala de ${playerName}`,
          phase: 'lobby',
          rules: msg.rules ? { ...baseRules, ...msg.rules } : baseRules,
          currentRound: 0,
          currentLetter: '',
          usedLetters: [],
          timeLeft: 0,
          stoppedBy: null,
          drawState: null,
          drawTurnCursor: 0,
          chat: [],
          players: [
            {
              id: playerId,
              name: playerName,
              avatarId: msg.avatarId || 'kairo',
              avatarVariant: msg.avatarVariant || 'base',
              rank: typeof msg.rank === 'string' ? msg.rank.slice(0, 24) : '',
              isBot: false,
              score: 0,
              connected: true,
              ws
            }
          ],
          roundAnswers: {},
          votes: {},
          roundScores: null,
          timerInterval: null
        };

        rooms.set(code, room);
        analytics.recordRoomCreated({ isPublic, hasPin: !!cleanPin, rules: room.rules });
        analytics.recordPlayerJoin(msg.avatarId || 'kairo', msg.avatarVariant || 'base');
        currentRoom = room;
        currentPlayerId = playerId;
        ws.send(
          JSON.stringify({
            type: 'room_joined',
            playerId,
            room: sanitizeRoomState(room, playerId)
          })
        );
        return;
      }

      if (type === 'join_room') {
        const code = (msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          ws.send(
            JSON.stringify({
              type: 'error_msg',
              message: `No existe ninguna sala con el código ${code}.`
            })
          );
          return;
        }

        if (room.cleanupTimeout) {
          clearTimeout(room.cleanupTimeout);
          room.cleanupTimeout = null;
        }

        // Returning player reconnecting:
        // - Always allow exact playerId match (same device session)
        // - Only allow name-only fallback during an active match (never in lobby!) for a disconnected player
        const normReqName = normalizeText(msg.name || '');
        const returningPlayer =
          (msg.playerId && room.players.find((p) => !p.isBot && p.id === msg.playerId)) ||
          (room.phase !== 'lobby' &&
            normReqName &&
            room.players.find((p) => !p.isBot && !p.connected && !p.explicitLeave && normalizeText(p.name) === normReqName));

        if (returningPlayer) {
          returningPlayer.connected = true;
          returningPlayer.explicitLeave = false;
          returningPlayer.ws = ws;
          if (room.hostGraceTimeout && returningPlayer.id === room.hostId) {
            clearTimeout(room.hostGraceTimeout);
            room.hostGraceTimeout = null;
          }
          if (room.drawerGraceTimeout && room.drawState && returningPlayer.id === room.drawState.drawerId) {
            clearTimeout(room.drawerGraceTimeout);
            room.drawerGraceTimeout = null;
          }
          currentRoom = room;
          currentPlayerId = returningPlayer.id;
          ws.send(
            JSON.stringify({
              type: 'room_joined',
              playerId: returningPlayer.id,
              reconnected: true,
              myAnswers: (room.roundAnswers && room.roundAnswers[returningPlayer.id]) || {},
              drawStrokes: room.phase === 'drawing' && room.drawState ? room.drawState.strokes : undefined,
              room: sanitizeRoomState(room, returningPlayer.id)
            })
          );
          broadcastRoom(room, 'room_updated');
          return;
        }

        if (room.phase !== 'lobby') {
          ws.send(
            JSON.stringify({
              type: 'error_msg',
              message: 'La partida ya comenzó. Si estabas jugando, usa el mismo nombre o código para reconectarte.'
            })
          );
          return;
        }

        const maxPlayers = room.isPublic ? 10 : 20;
        if (room.players.length >= maxPlayers) {
          if (room.isOfficial) {
            const botIdx = room.players.findIndex((p) => p.isBot);
            if (botIdx !== -1) {
              room.players.splice(botIdx, 1);
            }
          }
          if (room.players.length >= maxPlayers) {
            ws.send(
              JSON.stringify({
                type: 'error_msg',
                message: `La sala está llena (máximo ${maxPlayers} jugadores).`
              })
            );
            return;
          }
        }

        if (!room.isPublic && room.pin) {
          const providedPin = typeof msg.pin === 'string' ? msg.pin.trim() : '';
          if (providedPin !== room.pin) {
            ws.send(
              JSON.stringify({
                type: 'pin_required',
                code: room.code,
                wrongPin: providedPin.length > 0
              })
            );
            return;
          }
        }

        const playerId = 'p_' + Math.random().toString(36).slice(2, 9);
        const joinedAvatar = msg.avatarId || AVATARS[room.players.length % AVATARS.length].id;
        const joinedVariant = msg.avatarVariant || 'base';
        const baseNick = sanitizeNickname(msg.name, `Jugador ${room.players.length + 1}`);
        const usedNorms = new Set(room.players.map((p) => normalizeText(p.name)));
        let uniqueNick = baseNick;
        if (usedNorms.has(normalizeText(uniqueNick))) {
          let suffix = 2;
          while (suffix < 99) {
            const tag = ` (${suffix})`;
            const candidate = baseNick.slice(0, Math.max(2, 18 - tag.length)).trim() + tag;
            if (!usedNorms.has(normalizeText(candidate))) {
              uniqueNick = candidate;
              break;
            }
            suffix += 1;
          }
        }
        room.players.push({
          id: playerId,
          name: uniqueNick,
          avatarId: joinedAvatar,
          avatarVariant: joinedVariant,
          rank: typeof msg.rank === 'string' ? msg.rank.slice(0, 24) : '',
          isBot: false,
          score: 0,
          connected: true,
          ws
        });
        analytics.recordPlayerJoin(joinedAvatar, joinedVariant);

        if (room.isOfficial && room.phase === 'lobby') {
          startOfficialLobbyCountdown(room);
        }

        currentRoom = room;
        currentPlayerId = playerId;
        ws.send(
          JSON.stringify({
            type: 'room_joined',
            playerId,
            room: sanitizeRoomState(room)
          })
        );
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (type === 'rejoin_room') {
        const code = (msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'error_msg', message: 'La sala ya expiró.' }));
          return;
        }
        const normReqName = normalizeText(msg.name || '');
        const existing =
          (msg.playerId && room.players.find((p) => !p.isBot && p.id === msg.playerId)) ||
          (!msg.playerId &&
            room.phase !== 'lobby' &&
            normReqName &&
            room.players.find((p) => !p.isBot && !p.connected && !p.explicitLeave && normalizeText(p.name) === normReqName));
        if (!existing) {
          ws.send(JSON.stringify({ type: 'error_msg', message: 'No se pudo reconectar a la sala.' }));
          return;
        }
        if (room.cleanupTimeout) {
          clearTimeout(room.cleanupTimeout);
          room.cleanupTimeout = null;
        }
        existing.connected = true;
        existing.explicitLeave = false;
        existing.ws = ws;
        if (room.hostGraceTimeout && existing.id === room.hostId) {
          clearTimeout(room.hostGraceTimeout);
          room.hostGraceTimeout = null;
        }
        if (room.drawerGraceTimeout && room.drawState && existing.id === room.drawState.drawerId) {
          clearTimeout(room.drawerGraceTimeout);
          room.drawerGraceTimeout = null;
        }
        currentRoom = room;
        currentPlayerId = existing.id;
        ws.send(
          JSON.stringify({
            type: 'room_joined',
            playerId: existing.id,
            reconnected: true,
            myAnswers: (room.roundAnswers && room.roundAnswers[existing.id]) || {},
            drawStrokes: room.phase === 'drawing' && room.drawState ? room.drawState.strokes : undefined,
            room: sanitizeRoomState(room, existing.id)
          })
        );
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (!currentRoom || !currentPlayerId) return;
      const room = currentRoom;

      if (type === 'update_rules' && currentPlayerId === room.hostId && room.phase === 'lobby') {
        const nextRules = { ...room.rules, ...msg.rules };
        if (Array.isArray(nextRules.categories)) {
          nextRules.categories = nextRules.categories
            .map((c) => sanitizeUGCText(c, 28))
            .filter(Boolean)
            .slice(0, 15);
        }
        if (room.gameMode === 'draw') {
          const rt = Number(nextRules.roundTime);
          nextRules.roundTime = Number.isFinite(rt) && rt > 0 ? Math.max(30, Math.min(180, Math.round(rt))) : 90;
          nextRules.showDrawCategory = Boolean(nextRules.showDrawCategory);
        }
        room.rules = nextRules;
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (type === 'update_room_meta' && currentPlayerId === room.hostId && room.phase === 'lobby') {
        if (typeof msg.isPublic === 'boolean') {
          room.isPublic = msg.isPublic;
          if (room.isPublic) room.pin = '';
        }
        if (typeof msg.pin === 'string' && !room.isPublic) {
          const trimmed = msg.pin.trim();
          if (trimmed === '') {
            room.pin = '';
          } else if (/^\d{4}$/.test(trimmed)) {
            room.pin = trimmed;
          }
        }
        if (typeof msg.roomName === 'string' && msg.roomName.trim()) {
          room.roomName = sanitizeUGCText(msg.roomName, 32) || room.roomName;
        }
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (type === 'chat_message') {
        trackChatBehavior(room, currentPlayerId, msg.text);
        const text = sanitizeUGCText(msg.text, 140);
        if (!text) return;
        const sender = room.players.find((p) => p.id === currentPlayerId);
        if (!sender) return;
        room.chat = room.chat || [];
        room.chat.push({
          id: 'm_' + Date.now() + Math.random().toString(36).slice(2, 5),
          playerId: sender.id,
          name: sender.name,
          avatarId: sender.avatarId,
          avatarVariant: sender.avatarVariant || 'base',
          text,
          ts: Date.now()
        });
        if (room.chat.length > 50) room.chat = room.chat.slice(-50);
        broadcastRoom(room, 'chat_updated');
        return;
      }

      if (type === 'add_bot' && currentPlayerId === room.hostId && room.phase === 'lobby') {
        if (room.players.length >= 10) return;
        const botIndex = room.players.filter((p) => p.isBot).length + 1;
        const botAvatar = AVATARS[(room.players.length + 2) % AVATARS.length];
        room.players.push({
          id: 'bot_' + Math.random().toString(36).slice(2, 8),
          name: `Bot ${botAvatar.name} #${botIndex}`,
          avatarId: botAvatar.id,
          isBot: true,
          score: 0,
          connected: true
        });
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (type === 'remove_player' && currentPlayerId === room.hostId && room.phase === 'lobby') {
        room.players = room.players.filter((p) => p.id !== msg.targetId || p.id === room.hostId);
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (type === 'start_game' && currentPlayerId === room.hostId && room.phase === 'lobby') {
        if (!room.rules.categories || room.rules.categories.length < 1) {
          ws.send(
            JSON.stringify({
              type: 'error_msg',
              message: 'Agrega al menos 1 categoría para empezar.'
            })
          );
          return;
        }
        room.currentRound = 0;
        room.usedLetters = [];
        for (const p of room.players) p.score = 0;
        startRound(room);
        return;
      }

      if (type === 'update_answers' && room.phase === 'playing') {
        room.roundAnswers[currentPlayerId] = msg.answers || {};
        const player = room.players.find((p) => p.id === currentPlayerId);
        if (player) {
          const filled = Object.values(room.roundAnswers[currentPlayerId]).filter(
            (v) => typeof v === 'string' && v.trim().length > 0
          ).length;
          player.filledCount = filled;
        }
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (type === 'emote') {
        const allowed = new Set(['🔥', '😂', '😱', '👏', '😤', '🏆']);
        const emoji = typeof msg.emoji === 'string' ? msg.emoji.trim() : '';
        if (!allowed.has(emoji)) return;
        const p = room.players.find((x) => x.id === currentPlayerId);
        if (!p) return;
        const now = Date.now();
        if (p.lastEmoteAt && now - p.lastEmoteAt < 700) return;
        p.lastEmoteAt = now;
        analytics.recordEmote();
        broadcastRoom(room, 'player_emote', {
          playerId: p.id,
          name: p.name,
          avatarId: p.avatarId,
          avatarVariant: p.avatarVariant || 'base',
          emoji
        });
        return;
      }

      if (type === 'trigger_stop' && room.phase === 'playing') {
        if (room.stoppingRound) return;
        analytics.recordStopCalled();
        room.roundAnswers[currentPlayerId] = msg.answers || {};
        const totalCats = room.rules.categories.length;
        const filled = Object.values(room.roundAnswers[currentPlayerId]).filter(
          (v) => typeof v === 'string' && v.trim().length > 0
        ).length;

        let required = 0;
        if (room.rules.minToStop === 'half') required = Math.ceil(totalCats / 2);
        else if (room.rules.minToStop === 'all') required = totalCats;
        else required = parseInt(room.rules.minToStop, 10) || 0;

        if (filled < required) {
          ws.send(
            JSON.stringify({
              type: 'error_msg',
              message: `Necesitas al menos ${required} respuestas para presionar STOP.`
            })
          );
          return;
        }

        checkSabotageStop(room, currentPlayerId, room.roundAnswers[currentPlayerId]);
        room.stoppingRound = true;
        if (room.timerInterval) {
          clearInterval(room.timerInterval);
          room.timerInterval = null;
        }
        const stopper = room.players.find((p) => p.id === currentPlayerId);
        broadcastRoom(room, 'stop_called', {
          stoppedBy: currentPlayerId,
          stoppedByName: stopper ? stopper.name : 'Alguien',
          avatarId: stopper ? stopper.avatarId : 'kairo',
          avatarVariant: stopper ? stopper.avatarVariant : 'base'
        });
        room.votingAdvanceTimeout = setTimeout(() => {
          finalizeRound(room, currentPlayerId);
        }, 2200);
        return;
      }

      if (type === 'toggle_vote' && room.phase === 'voting') {
        if (room.votingReady && room.votingReady.has(currentPlayerId)) return;
        const currentCat = room.rules.categories[room.votingIndex];
        if (!currentCat || msg.category !== currentCat) return;
        const targetIds = Array.isArray(msg.targetIds) && msg.targetIds.length
          ? msg.targetIds
          : msg.targetId
            ? [msg.targetId]
            : [];
        if (!targetIds.length) return;

        room.playerVotes = room.playerVotes || {};
        if (!room.playerVotes[currentPlayerId]) room.playerVotes[currentPlayerId] = {};

        const firstKey = `${targetIds[0]}::${currentCat}`;
        const firstRaw = (room.roundAnswers[targetIds[0]] && room.roundAnswers[targetIds[0]][currentCat]) || '';
        const prev =
          typeof room.playerVotes[currentPlayerId][firstKey] === 'boolean'
            ? room.playerVotes[currentPlayerId][firstKey]
            : startsWithLetter(firstRaw, room.currentLetter);
        const nextVal = !prev;

        for (const tid of targetIds) {
          room.playerVotes[currentPlayerId][`${tid}::${currentCat}`] = nextVal;
        }
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (type === 'confirm_category_vote' && room.phase === 'voting') {
        room.votingReady = room.votingReady || new Set();
        room.votingReady.add(currentPlayerId);
        broadcastRoom(room, 'room_updated');
        checkAllHumansValidated(room);
        return;
      }

      if (type === 'report_player') {
        const reporter = room.players.find((p) => p.id === currentPlayerId);
        if (!reporter) return;

        const rateCheck = checkReporterRateLimit(room, currentPlayerId);
        if (!rateCheck.ok) {
          if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify({
              type: 'report_rate_limited',
              reason: rateCheck.reason,
              waitSec: rateCheck.waitSec || 0
            }));
          }
          return;
        }

        const rawTargets = Array.isArray(msg.targetIds) && msg.targetIds.length
          ? msg.targetIds
          : msg.targetId
            ? [msg.targetId]
            : [];
        const validTargets = rawTargets.filter((tid) => tid && tid !== currentPlayerId);
        if (!validTargets.length) return;

        room.reports = room.reports || {};
        let usedQuota = false;

        for (const tid of validTargets) {
          const target = room.players.find((p) => p.id === tid);
          if (!target) continue;

          // Private room host protection: warn host directly, never kick by prank
          if (!room.isPublic && target.id === room.hostId) {
            if (!usedQuota) {
              recordReporterUsed(room, currentPlayerId);
              usedQuota = true;
            }
            if (!target.isBot && target.ws && target.ws.readyState === 1) {
              target.ws.send(JSON.stringify({
                type: 'you_were_reported',
                reporterName: reporter.name,
                count: 1,
                threshold: 99,
                warnOnly: true
              }));
            }
            if (ws && ws.readyState === 1) {
              ws.send(JSON.stringify({ type: 'report_host_protected' }));
            }
            continue;
          }

          if (!room.reports[target.id]) room.reports[target.id] = new Set();
          if (room.reports[target.id].has(currentPlayerId)) continue;
          room.reports[target.id].add(currentPlayerId);
          if (!usedQuota) {
            recordReporterUsed(room, currentPlayerId);
            usedQuota = true;
          }

          const threshold = getSmartReportThreshold(room, target);
          const count = room.reports[target.id].size;

          if (count >= threshold) {
            const kickedName = target.name;
            if (!target.isBot && target.ws && target.ws.readyState === 1) {
              target.ws.send(
                JSON.stringify({
                  type: 'kicked',
                  message: 'Fuiste expulsado de la sala por reportes de los jugadores.'
                })
              );
              target.ws.close();
            }
            room.players = room.players.filter((p) => p.id !== target.id);
            delete room.reports[target.id];
            if (room.votingReady) room.votingReady.delete(target.id);
            if (room.hostId === target.id) {
              const nextHost = room.players.find((p) => !p.isBot && p.connected);
              if (nextHost) room.hostId = nextHost.id;
            }
            broadcastRoom(room, 'player_kicked', { kickedName, targetId: target.id });
            if (room.phase === 'voting') {
              checkAllHumansValidated(room);
            }
          } else {
            // Directly warn the reported human player with the reporter's name so they can correct behavior
            if (!target.isBot && target.ws && target.ws.readyState === 1) {
              target.ws.send(JSON.stringify({
                type: 'you_were_reported',
                reporterName: reporter.name,
                count,
                threshold,
                warnOnly: threshold >= 99
              }));
            }
            if (threshold >= 99) {
              if (ws && ws.readyState === 1) {
                ws.send(JSON.stringify({ type: 'chat_report_ack', targetId: target.id }));
              }
            } else {
              broadcastRoom(room, 'player_reported', {
                targetId: target.id,
                count,
                threshold
              });
            }
          }
        }
        return;
      }

      if (type === 'finish_voting' && currentPlayerId === room.hostId && room.phase === 'voting') {
        resolveCurrentVotingCategory(room);
        return;
      }

      if (type === 'ready_next_round' && room.phase === 'results') {
        room.resultsReady = room.resultsReady || new Set();
        room.resultsReady.add(currentPlayerId);
        broadcastRoom(room, 'room_updated');
        checkAllHumansReadyForNext(room);
        return;
      }

      if (type === 'next_round' && currentPlayerId === room.hostId && room.phase === 'results') {
        advanceFromResults(room);
        return;
      }

      if (type === 'play_again' && currentPlayerId === room.hostId) {
        clearVotingTimers(room);
        room.phase = 'lobby';
        room.currentRound = 0;
        room.chat = [];
        room.reports = {};
        room.conduct = {};
        room.reporterState = {};
        room.drawState = null;
        room.drawTurnCursor = 0;
        if (room.usedLetters && room.usedLetters.length > 0) {
          room.previousMatchLetters = [...room.usedLetters];
        }
        room.usedLetters = [];
        for (const p of room.players) p.score = 0;
        broadcastRoom(room, 'room_updated');
        return;
      }

      // Draw & Guess Mode WS Events
      if (type === 'draw_pick_word' && room.phase === 'draw_pick') {
        const res = selectDrawWord(room, currentPlayerId, msg.word);
        if (!res.ok && res.error) {
          ws.send(JSON.stringify({ type: 'error_msg', message: res.error }));
        }
        return;
      }

      if (type === 'draw_reroll_words' && room.phase === 'draw_pick') {
        rerollDrawSuggestions(room, currentPlayerId);
        return;
      }

      if (type === 'draw_stroke' && room.phase === 'drawing') {
        handleDrawStroke(room, currentPlayerId, msg.stroke);
        return;
      }

      if (type === 'draw_clear' && room.phase === 'drawing') {
        handleDrawClear(room, currentPlayerId);
        return;
      }

      if (type === 'draw_undo' && room.phase === 'drawing') {
        handleDrawUndo(room, currentPlayerId);
        return;
      }

      if (type === 'draw_guess' && room.phase === 'drawing') {
        handleDrawGuess(room, currentPlayerId, msg.text, ws);
        return;
      }

      if (type === 'ping_sync') {
        ws.send(
          JSON.stringify({
            type: 'room_updated',
            drawStrokes: room.phase === 'drawing' && room.drawState ? room.drawState.strokes : undefined,
            room: sanitizeRoomState(room, currentPlayerId)
          })
        );
        return;
      }

      if (type === 'leave_room') {
        const leaving = room.players.find((p) => p.id === currentPlayerId);
        if (leaving) leaving.explicitLeave = true;
        ws.close();
        return;
      }
    });

    ws.on('close', () => {
      if (!currentRoom || !currentPlayerId) return;
      const room = currentRoom;
      const player = room.players.find((p) => p.id === currentPlayerId);
      if (player && player.ws && player.ws !== ws) return;
      const explicitLeave = Boolean(player && player.explicitLeave);
      if (player) {
        player.connected = false;
        player.ws = null;
      }
      const humansLeft = room.players.filter((p) => !p.isBot && p.connected);
      if (humansLeft.length === 0) {
        if (room.isOfficial) {
          if (!room.cleanupTimeout) {
            room.cleanupTimeout = setTimeout(() => {
              room.cleanupTimeout = null;
              const stillEmpty = room.players.every((p) => p.isBot || !p.connected);
              if (stillEmpty) {
                resetOfficialRoomToLobby(room);
              }
            }, 10000);
          }
          return;
        }
        if (!room.cleanupTimeout) {
          room.cleanupTimeout = setTimeout(() => {
            const stillEmpty = room.players.every((p) => p.isBot || !p.connected);
            if (stillEmpty) {
              if (room.timerInterval) clearInterval(room.timerInterval);
              clearVotingTimers(room);
              rooms.delete(room.code);
            }
          }, 300000);
        }
        return;
      }

      // Host retention: give 90s grace period on accidental mobile/WhatsApp backgrounding!
      // Only transfer immediately if the host clicked "Leave room" explicitly.
      if (!room.isOfficial && room.hostId === currentPlayerId) {
        if (explicitLeave) {
          if (room.hostGraceTimeout) {
            clearTimeout(room.hostGraceTimeout);
            room.hostGraceTimeout = null;
          }
          room.hostId = humansLeft[0].id;
        } else if (!room.hostGraceTimeout) {
          const prevHostId = currentPlayerId;
          room.hostGraceTimeout = setTimeout(() => {
            room.hostGraceTimeout = null;
            const hostPlayer = room.players.find((p) => p.id === prevHostId);
            if (hostPlayer && hostPlayer.connected) return;
            const nextHuman = room.players.find((p) => !p.isBot && p.connected);
            if (nextHuman && room.hostId === prevHostId) {
              room.hostId = nextHuman.id;
              broadcastRoom(room, 'room_updated');
            }
          }, 90000);
        }
      }

      broadcastRoom(room, 'room_updated');
      if (room.phase === 'voting') {
        checkAllHumansValidated(room);
      } else if (room.phase === 'results') {
        checkAllHumansReadyForNext(room);
      } else if (room.phase === 'drawing' && room.drawState && room.drawState.drawerId === currentPlayerId) {
        if (explicitLeave) {
          finishDrawTurn(room, 'drawer_left');
        } else if (!room.drawerGraceTimeout) {
          const disconnectedDrawerId = currentPlayerId;
          room.drawerGraceTimeout = setTimeout(() => {
            room.drawerGraceTimeout = null;
            if (room.phase !== 'drawing' || !room.drawState || room.drawState.drawerId !== disconnectedDrawerId) return;
            const dp = room.players.find((p) => p.id === disconnectedDrawerId);
            if (!dp || !dp.connected) {
              finishDrawTurn(room, 'drawer_left');
            }
          }, 20000);
        }
      }
    });
  });

  // Keep WebSocket connections alive through Fly.io / mobile proxies
  setInterval(() => {
    wss.clients.forEach((client) => {
      if (client.readyState === 1) {
        client.ping();
      }
    });
  }, 25000);
}

module.exports = { attachWebSocketHandlers };
