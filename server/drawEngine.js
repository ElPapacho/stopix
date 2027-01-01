// =========================================================
// STOPIX — Draw & Guess Mode Engine (server/drawEngine.js)
// Handles turn rotation, word suggestions, live canvas strokes,
// progressive guessing points, and round results handoff.
// =========================================================
const crypto = require('crypto');
const analytics = require('../data/analytics');
const {
  MAX_REROLLS_PER_TURN,
  pickRotatedSuggestions,
  hasDrawableWords
} = require('./drawWordManager');
const { recordGuessedHumanDrawing } = require('../data/learned_drawings');
const {
  normalizeText,
  startsWithLetter,
  broadcastRoom,
  pickLetter,
  cryptoShuffle,
  resolveTotalRounds
} = require('./helpers');
const { sanitizeUGCText } = require('./moderation');
const {
  clearDrawBotTimers,
  pickBotDrawingForRoom,
  scheduleBotDrawingTurn,
  scheduleBotGuesses
} = require('./drawBots');

const DRAW_PICK_SECONDS = 60;
const DRAW_DEFAULT_SECONDS = 90;
const DRAW_RESULTS_SECONDS = 10;

let hooks = {
  clearVotingTimers: null,
  advanceFromResults: null
};

function bindDrawEngineHooks(h) {
  hooks = { ...hooks, ...h };
}

function clearDrawTimers(room) {
  if (room.drawPickInterval) {
    clearInterval(room.drawPickInterval);
    room.drawPickInterval = null;
  }
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }
  if (room.startDelayTimeout) {
    clearTimeout(room.startDelayTimeout);
    room.startDelayTimeout = null;
  }
  clearDrawBotTimers(room);
}

// Levenshtein distance for "close guess" private feedback
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function pickWordSuggestions(room, letter, category) {
  return pickRotatedSuggestions(room, letter, category, 3);
}

function pickCategoryForDraw(room, letter) {
  const cats = (room.rules && room.rules.categories && room.rules.categories.length)
    ? room.rules.categories
    : ['Animal', 'Personaje', 'Famoso', 'País', 'Objeto / Cosa', 'Deporte'];
  // Prefer categories that actually have drawable dictionary words for this letter
  const withWords = cats.filter((c) => hasDrawableWords(letter, c));
  const pool = withWords.length > 0 ? withWords : cats;
  return pool[crypto.randomInt(0, pool.length)];
}

// Fair shuffled bag: random order, guaranteeing EVERY player draws before anyone repeats
function pickNextDrawer(room) {
  const active = room.players.filter((p) => p.isBot || p.connected);
  const candidates = active.length > 0 ? active : room.players;
  if (!candidates.length) return null;

  const activeIds = new Set(candidates.map((p) => p.id));
  room.drawTurnBag = (room.drawTurnBag || []).filter((id) => activeIds.has(id));

  if (room.drawTurnBag.length === 0) {
    room.drawTurnBag = cryptoShuffle(candidates.map((p) => p.id));
    // Avoid back-to-back same drawer across bag boundaries when >1 player
    if (room.lastDrawerId && room.drawTurnBag.length > 1 && room.drawTurnBag[0] === room.lastDrawerId) {
      room.drawTurnBag.push(room.drawTurnBag.shift());
    }
  }

  const nextId = room.drawTurnBag.shift();
  room.lastDrawerId = nextId;
  return candidates.find((p) => p.id === nextId) || candidates[0];
}

function buildMaskedHint(word) {
  if (!word) return '';
  const trimmed = word.trim();
  let firstShown = false;
  return trimmed
    .split('')
    .map((ch) => {
      if (ch === ' ') return '  ';
      if (!firstShown) {
        firstShown = true;
        return ch.toUpperCase();
      }
      return '_';
    })
    .join(' ');
}

function getGuessPoints(orderIndex) {
  // 1st guesser gets highest points, scaling down progressively
  if (orderIndex === 0) return 15;
  if (orderIndex === 1) return 12;
  if (orderIndex === 2) return 10;
  return 8;
}

function startDrawRound(room) {
  clearDrawTimers(room);
  if (hooks.clearVotingTimers) hooks.clearVotingTimers(room);

  room.currentRound = (room.currentRound || 0) + 1;
  if (room.currentRound === 1) {
    room.effectiveTotalRounds = resolveTotalRounds(room);
    room.drawTurnBag = [];
    room.lastDrawerId = null;
    analytics.recordMatchStarted(room.rules);
  }

  const drawer = pickNextDrawer(room);
  let letter;
  let category;
  let suggestions = [];
  let botDrawing = null;

  if (drawer && drawer.isBot) {
    botDrawing = pickBotDrawingForRoom(room);
    letter = botDrawing ? botDrawing.letter : pickLetter(room);
    category = botDrawing ? botDrawing.category : pickCategoryForDraw(room, letter);
    if (letter && !room.usedLetters.includes(letter)) {
      room.usedLetters.push(letter);
    }
    suggestions = botDrawing ? [botDrawing.word] : pickWordSuggestions(room, letter, category);
  } else {
    letter = pickLetter(room);
    category = pickCategoryForDraw(room, letter);
    suggestions = pickWordSuggestions(room, letter, category);
  }

  room.currentLetter = letter;
  room.phase = 'draw_pick';
  room.drawState = {
    drawerId: drawer ? drawer.id : null,
    drawerName: drawer ? drawer.name : 'Jugador',
    category,
    suggestions,
    rerollsLeft: MAX_REROLLS_PER_TURN,
    secretWord: '',
    maskedHint: '',
    pickTimeLeft: DRAW_PICK_SECONDS,
    guessedIds: [],
    guessOrder: [],
    strokes: [],
    guessesLog: []
  };
  room.timeLeft = room.rules.roundTime > 0 ? room.rules.roundTime : DRAW_DEFAULT_SECONDS;
  room.roundScores = null;

  // Send room_updated/draw_pick_started (drawer receives suggestions; others do not need secret)
  broadcastRoom(room, 'draw_pick_started');

  // If the drawer is a stealth bot, schedule its realistic word pick + stroke playback
  if (drawer && drawer.isBot && botDrawing) {
    scheduleBotDrawingTurn(room, drawer, botDrawing, { selectDrawWord, handleDrawStroke, handleDrawUndo });
    return;
  }

  // Delay pick countdown so the 3s match intro (Round 1) + 3.4s hexagon letter roulette finish first
  const revealDelayMs = room.currentRound === 1 ? 6600 : 3600;
  room.startDelayTimeout = setTimeout(() => {
    if (room.phase !== 'draw_pick') return;
    room.drawPickInterval = setInterval(() => {
      if (room.phase !== 'draw_pick' || !room.drawState) {
        clearDrawTimers(room);
        return;
      }
      room.drawState.pickTimeLeft -= 1;
      if (room.drawState.pickTimeLeft <= 0) {
        const autoWord = (room.drawState.suggestions && room.drawState.suggestions[0])
          || `${room.currentLetter}unto`;
        selectDrawWord(room, room.drawState.drawerId, autoWord);
      } else {
        broadcastRoom(room, 'draw_pick_tick');
      }
    }, 1000);
  }, revealDelayMs);
}

function selectDrawWord(room, playerId, rawWord) {
  if (!room || room.phase !== 'draw_pick' || !room.drawState) return { ok: false, error: 'No es momento de elegir palabra.' };
  if (room.drawState.drawerId && playerId !== room.drawState.drawerId) {
    return { ok: false, error: 'Solo el dibujante puede elegir la palabra.' };
  }

  const word = sanitizeUGCText(rawWord, 28);
  if (word.length < 2) {
    return { ok: false, error: 'Escribe una palabra de al menos 2 letras.' };
  }
  if (!startsWithLetter(word, room.currentLetter)) {
    return { ok: false, error: `La palabra debe empezar con la letra ${room.currentLetter}.` };
  }

  clearDrawTimers(room);
  room.phase = 'drawing';
  room.drawState.secretWord = word;
  room.drawState.maskedHint = buildMaskedHint(word);
  room.drawState.strokes = [];
  room.drawState.guessedIds = [];
  room.drawState.guessOrder = [];
  room.drawState.guessesLog = [];
  room.drawState.categoryHintRevealed = Boolean(room.rules?.showDrawCategory);
  room.timeLeft = room.rules.roundTime > 0 ? room.rules.roundTime : DRAW_DEFAULT_SECONDS;

  // Send personalized draw_turn_started so ONLY the drawer sees secretWord (and category if hidden)
  for (const p of room.players) {
    if (!p.isBot && p.ws && p.ws.readyState === 1) {
      const payload = {
        type: 'draw_turn_started',
        secretWord: p.id === room.drawState.drawerId ? word : undefined,
        room: require('./helpers').sanitizeRoomState(room, p.id)
      };
      p.ws.send(JSON.stringify(payload));
    }
  }

  room.timerInterval = setInterval(() => {
    if (room.phase !== 'drawing') {
      clearDrawTimers(room);
      return;
    }
    room.timeLeft -= 1;
    if (room.timeLeft <= 0) {
      room.timeLeft = 0;
      finishDrawTurn(room, 'timeout');
    } else {
      // Reveal category as a helpful hint to guessers when 30 seconds remain (if hidden by default)
      if (
        room.timeLeft <= 30 &&
        !room.rules?.showDrawCategory &&
        !room.drawState.categoryHintRevealed &&
        room.drawState.category
      ) {
        room.drawState.categoryHintRevealed = true;
        const entry = {
          id: 'hint_' + Date.now() + Math.random().toString(36).slice(2, 5),
          type: 'hint',
          category: room.drawState.category
        };
        room.drawState.guessesLog.push(entry);
        if (room.drawState.guessesLog.length > 40) {
          room.drawState.guessesLog = room.drawState.guessesLog.slice(-40);
        }
        broadcastRoom(room, 'draw_category_hint', { category: room.drawState.category, entry });
      } else {
        broadcastRoom(room, 'draw_timer_tick');
      }
    }
  }, 1000);

  // Schedule realistic stealth bot guesses (never guesses on empty canvas)
  scheduleBotGuesses(room, { handleDrawGuess });

  return { ok: true };
}

function handleDrawStroke(room, playerId, stroke) {
  if (!room || room.phase !== 'drawing' || !room.drawState) return;
  if (playerId !== room.drawState.drawerId) return;
  if (!stroke || typeof stroke !== 'object') return;

  // Store bounded normalized stroke (0..1 coordinates) — monochrome black ink for Draw & Guess
  const cleanStroke = {
    id: String(stroke.id || Date.now()).slice(0, 20),
    color: '#0F172A',
    size: Math.max(2, Math.min(28, Number(stroke.size) || 5)),
    erase: !!stroke.erase,
    x0: Math.max(0, Math.min(1, Number(stroke.x0) || 0)),
    y0: Math.max(0, Math.min(1, Number(stroke.y0) || 0)),
    x1: Math.max(0, Math.min(1, Number(stroke.x1) || 0)),
    y1: Math.max(0, Math.min(1, Number(stroke.y1) || 0)),
    seq: Boolean(stroke.seq)
  };
  if (room.drawState.strokes.length < 3500) {
    room.drawState.strokes.push(cleanStroke);
  }

  const payload = JSON.stringify({ type: 'draw_stroke', stroke: cleanStroke });
  for (const p of room.players) {
    if (!p.isBot && p.id !== playerId && p.ws && p.ws.readyState === 1) {
      p.ws.send(payload);
    }
  }
}

function handleDrawClear(room, playerId) {
  if (!room || room.phase !== 'drawing' || !room.drawState) return;
  if (playerId !== room.drawState.drawerId) return;
  room.drawState.strokes = [];
  const payload = JSON.stringify({ type: 'draw_clear' });
  for (const p of room.players) {
    if (!p.isBot && p.ws && p.ws.readyState === 1) {
      p.ws.send(payload);
    }
  }
}

function handleDrawUndo(room, playerId) {
  if (!room || room.phase !== 'drawing' || !room.drawState) return;
  if (playerId !== room.drawState.drawerId) return;
  const strokes = room.drawState.strokes;
  if (!strokes.length) return;
  const lastId = strokes[strokes.length - 1].id;
  room.drawState.strokes = strokes.filter((s) => s.id !== lastId);
  const payload = JSON.stringify({ type: 'draw_sync_strokes', strokes: room.drawState.strokes });
  for (const p of room.players) {
    if (!p.isBot && p.ws && p.ws.readyState === 1) {
      p.ws.send(payload);
    }
  }
}

function handleDrawGuess(room, playerId, rawText, ws) {
  if (!room || room.phase !== 'drawing' || !room.drawState) return;
  if (playerId === room.drawState.drawerId) return; // Drawer cannot guess own word
  const text = sanitizeUGCText(rawText, 60);
  if (!text) return;

  const player = room.players.find((p) => p.id === playerId);
  if (!player) return;

  // Already guessed players just chat normally without spoilers
  const alreadyGuessed = room.drawState.guessedIds.includes(playerId);
  const normGuess = normalizeText(text);
  const normSecret = normalizeText(room.drawState.secretWord);

  if (!alreadyGuessed && normSecret && normGuess === normSecret) {
    const orderIdx = room.drawState.guessedIds.length;
    const pts = getGuessPoints(orderIdx);
    room.drawState.guessedIds.push(playerId);
    room.drawState.guessOrder.push({
      playerId,
      name: player.name,
      avatarId: player.avatarId,
      avatarVariant: player.avatarVariant || 'base',
      pts,
      order: orderIdx + 1
    });

    const entry = {
      id: 'g_' + Date.now() + Math.random().toString(36).slice(2, 5),
      type: 'correct',
      playerId: player.id,
      name: player.name,
      avatarId: player.avatarId,
      avatarVariant: player.avatarVariant || 'base',
      pts,
      order: orderIdx + 1
    };
    room.drawState.guessesLog.push(entry);
    if (room.drawState.guessesLog.length > 40) room.drawState.guessesLog = room.drawState.guessesLog.slice(-40);

    broadcastRoom(room, 'draw_correct', { guesserId: player.id, guesserName: player.name, pts, order: orderIdx + 1, entry });

    // Check if ALL connected human guessers have guessed!
    const otherHumans = room.players.filter((p) => !p.isBot && p.connected && p.id !== room.drawState.drawerId);
    const allGuessed = otherHumans.length > 0 && otherHumans.every((p) => room.drawState.guessedIds.includes(p.id));
    if (allGuessed) {
      setTimeout(() => {
        if (room.phase === 'drawing') {
          finishDrawTurn(room, 'all_guessed');
        }
      }, 900);
    }
    return;
  }

  // Prevent leaking the secret word in public chat if already guessed or contained verbatim
  if (alreadyGuessed && normSecret && normGuess.includes(normSecret)) {
    return;
  }

  // Check for "very close!" private hint
  if (!alreadyGuessed && normSecret && normSecret.length >= 4 && levenshtein(normGuess, normSecret) === 1) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'draw_close_hint', guess: text }));
    }
  }

  const entry = {
    id: 'g_' + Date.now() + Math.random().toString(36).slice(2, 5),
    type: 'guess',
    playerId: player.id,
    name: player.name,
    avatarId: player.avatarId,
    avatarVariant: player.avatarVariant || 'base',
    text
  };
  room.drawState.guessesLog.push(entry);
  if (room.drawState.guessesLog.length > 40) room.drawState.guessesLog = room.drawState.guessesLog.slice(-40);
  broadcastRoom(room, 'draw_guess_msg', { entry });
}

function finishDrawTurn(room, reason = 'timeout') {
  if (!room || room.phase !== 'drawing' || !room.drawState) return;
  clearDrawTimers(room);

  const secretWord = room.drawState.secretWord;
  const drawerId = room.drawState.drawerId;
  const guessOrder = room.drawState.guessOrder || [];
  const drawerPlayer = room.players.find((p) => p.id === drawerId);

  // Anonymously learn real human drawings that at least 1 player guessed!
  if (drawerPlayer && !drawerPlayer.isBot && guessOrder.length > 0 && secretWord) {
    recordGuessedHumanDrawing({
      letter: room.currentLetter,
      category: room.drawState.category,
      word: secretWord,
      strokes: room.drawState.strokes
    });
  }

  const roundScores = {};

  for (const p of room.players) {
    roundScores[p.id] = { total: 0, byCategory: {} };
  }

  // Award points to guessers
  guessOrder.forEach((g) => {
    if (roundScores[g.playerId]) {
      roundScores[g.playerId].total += g.pts;
      roundScores[g.playerId].byCategory[room.drawState.category] = {
        word: secretWord,
        pts: g.pts,
        status: 'unique'
      };
    }
  });

  // Drawer earns +5 pts per player who guessed correctly (capped at +20)
  if (drawerId && roundScores[drawerId] && guessOrder.length > 0) {
    const drawerPts = Math.min(20, guessOrder.length * 5);
    roundScores[drawerId].total += drawerPts;
    roundScores[drawerId].byCategory[room.drawState.category] = {
      word: `🎨 ${secretWord}`,
      pts: drawerPts,
      status: 'unique'
    };
  }

  for (const p of room.players) {
    p.score += roundScores[p.id].total;
  }

  room.roundScores = roundScores;
  room.lastRevealedWord = secretWord;
  room.stoppedBy = null;
  room.phase = 'results';
  room.resultsTimeLeft = DRAW_RESULTS_SECONDS;
  room.resultsReady = new Set();

  const firstWinner = guessOrder.length > 0 ? guessOrder[0] : null;
  broadcastRoom(room, 'draw_turn_ended', {
    secretWord,
    reason,
    drawerName: room.drawState.drawerName,
    category: room.drawState.category,
    winnerName: firstWinner ? firstWinner.name : '',
    winnerAvatarId: firstWinner ? firstWinner.avatarId : null,
    winnerAvatarVariant: firstWinner ? (firstWinner.avatarVariant || 'base') : 'base',
    guessedCount: guessOrder.length
  });

  room.resultsInterval = setInterval(() => {
    if (room.phase !== 'results') {
      if (hooks.clearVotingTimers) hooks.clearVotingTimers(room);
      return;
    }
    room.resultsTimeLeft -= 1;
    if (room.resultsTimeLeft <= 0) {
      room.resultsTimeLeft = 0;
      if (hooks.advanceFromResults) hooks.advanceFromResults(room);
    } else {
      broadcastRoom(room, 'results_tick');
    }
  }, 1000);
}

function rerollDrawSuggestions(room, playerId) {
  if (!room || room.phase !== 'draw_pick' || !room.drawState) return { ok: false };
  if (room.drawState.drawerId && playerId !== room.drawState.drawerId) return { ok: false };
  if ((room.drawState.rerollsLeft || 0) <= 0) return { ok: false };

  const next = pickWordSuggestions(room, room.currentLetter, room.drawState.category);
  if (!next || next.length === 0) return { ok: false };

  room.drawState.suggestions = next;
  room.drawState.rerollsLeft = Math.max(0, (room.drawState.rerollsLeft || 0) - 1);
  broadcastRoom(room, 'room_updated');
  return { ok: true, suggestions: next, rerollsLeft: room.drawState.rerollsLeft };
}

module.exports = {
  bindDrawEngineHooks,
  clearDrawTimers,
  startDrawRound,
  selectDrawWord,
  rerollDrawSuggestions,
  handleDrawStroke,
  handleDrawClear,
  handleDrawUndo,
  handleDrawGuess,
  finishDrawTurn
};
