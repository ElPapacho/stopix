// =========================================================
// STOPIX — WebSocket Client, Session Reconnect & Leave Confirm Modal
// =========================================================
import { state, $, views, SESSION_KEY, SESSION_TTL_MS } from './store.js';
import { playSound } from './audio.js';
import {
  showView,
  showLoading,
  hideLoading,
  showPhaseBanner,
  hidePhaseBanner,
  openModal,
  closeModal,
  showToast,
  spawnFloatingEmote
} from './ui.js';
import { t, tCat } from './i18nClient.js';
import { recordLocalMatchFinished } from './profile.js';

let reconnectTimer = null;
let reconnectAttempts = 0;
let pingWatchdogTimer = null;

function clearPingWatchdog() {
  if (pingWatchdogTimer) {
    clearTimeout(pingWatchdogTimer);
    pingWatchdogTimer = null;
  }
}

export function pingSyncOrReconnect(reasonText = 'Reconectando partida…') {
  if (state.userLeftExplicitly) return;
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    resetReconnectAttempts();
    attemptAutoReconnect(reasonText);
    return;
  }
  const activeWs = state.ws;
  sendWS({ type: 'ping_sync' });
  clearPingWatchdog();
  pingWatchdogTimer = setTimeout(() => {
    pingWatchdogTimer = null;
    if (state.userLeftExplicitly) return;
    if (state.ws === activeWs) {
      try {
        activeWs.close();
      } catch {
        // ignore
      }
      state.ws = null;
      resetReconnectAttempts();
      attemptAutoReconnect(reasonText);
    }
  }, 4000);
}

let netCallbacks = {
  renderLobby: () => {},
  renderChat: () => {},
  renderPlayScreen: () => {},
  runLetterReveal: () => {},
  updateTimerDisplay: () => {},
  renderPlayDrawer: () => {},
  renderVoting: () => {},
  updateVotingTimer: () => {},
  renderResults: () => {},
  updateResultsTimer: () => {},
  renderGameOver: () => {},
  openEnterPinModal: () => {},
  renderDrawScreen: () => {},
  updateDrawTimer: () => {},
  applyRemoteStroke: () => {},
  clearDrawCanvas: () => {},
  syncAllStrokes: () => {},
  appendDrawGuessEntry: () => {},
  showCloseGuessToast: () => {}
};

export function bindNetworkCallbacks(cbs) {
  netCallbacks = { ...netCallbacks, ...cbs };
}

export function saveRoomSession(code, playerId) {
  try {
    const payload = JSON.stringify({ code, playerId, name: state.playerName, savedAt: Date.now() });
    localStorage.setItem(SESSION_KEY, payload);
    sessionStorage.setItem(SESSION_KEY, payload);
  } catch {
    // ignore
  }
}

export function loadRoomSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const sess = JSON.parse(raw);
    if (!sess?.code || !sess?.playerId) return null;
    if (sess.savedAt && Date.now() - sess.savedAt > SESSION_TTL_MS) {
      clearRoomSession();
      return null;
    }
    return sess;
  } catch {
    return null;
  }
}

export function clearRoomSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function cancelPendingReconnect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  reconnectAttempts = 0;
}

export function resetReconnectAttempts() {
  reconnectAttempts = 0;
}

export function sendWS(payload) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify(payload));
  }
}

export function attemptAutoReconnect(reasonText = 'Reconectando partida…') {
  if (state.userLeftExplicitly) return;
  const sess = loadRoomSession();
  const targetCode = state.room?.code || sess?.code;
  const targetPlayerId = state.playerId || sess?.playerId;
  if (!targetCode || !targetPlayerId) return;
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  if (reconnectAttempts >= 15) {
    hideLoading();
    showToast('No se pudo reconectar automáticamente. Ingresa el código para volver.');
    return;
  }

  reconnectAttempts += 1;
  const label = reconnectAttempts > 1 ? `${reasonText} (intento ${reconnectAttempts})` : reasonText;
  showLoading(label);

  connectWS(() => {
    sendWS({
      type: 'rejoin_room',
      code: targetCode,
      playerId: targetPlayerId,
      name: state.playerName
    });
  }, label);
}

export function connectWS(onOpen, loadingLabel = 'Conectando con STOPIX…') {
  state.userLeftExplicitly = false;
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    onOpen();
    return;
  }
  showLoading(loadingLabel);
  try {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}`);
    state.ws = ws;
    let opened = false;

    ws.onopen = () => {
      opened = true;
      cancelPendingReconnect();
      onOpen();
    };
    ws.onmessage = (ev) => {
      clearPingWatchdog();
      const msg = JSON.parse(ev.data);
      handleWSMessage(msg);
    };
    ws.onerror = () => {
      // onclose handles retry if in an active room
    };
    ws.onclose = () => {
      clearPingWatchdog();
      if (state.ws === ws) state.ws = null;
      if (state.userLeftExplicitly) {
        hideLoading();
        return;
      }
      const sess = loadRoomSession();
      const hasActiveRoom = !!(state.room || sess);
      if (hasActiveRoom && reconnectAttempts < 15) {
        const delay = Math.min(5000, 900 + reconnectAttempts * 700);
        showLoading('Pérdida de conexión · Reconectando partida…');
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          attemptAutoReconnect('Pérdida de conexión · Reconectando partida…');
        }, delay);
      } else {
        hideLoading();
        if (!opened) {
          showToast('Error al conectar con el servidor.');
        }
      }
    };
  } catch {
    hideLoading();
    showToast('Error al abrir conexión WebSocket.');
  }
}

export function syncViewWithRoomPhase() {
  const room = state.room;
  if (!room) return;
  const phase = room.phase;
  if (phase === 'playing') {
    const notOnPlay = !views.play?.classList.contains('active');
    const roundChanged = state.lastRenderedRound !== room.currentRound || state.lastRenderedLetter !== room.currentLetter;
    if (notOnPlay || roundChanged) {
      hidePhaseBanner();
      closeModal('modal-play-drawer');
      if (roundChanged) {
        state.answers = {};
        state.lastRenderedRound = room.currentRound;
        state.lastRenderedLetter = room.currentLetter;
      }
      netCallbacks.renderPlayScreen(false);
      showView('play');
    }
  } else if ((phase === 'draw_pick' || phase === 'drawing') && !views.draw?.classList.contains('active')) {
    hidePhaseBanner();
    closeModal('modal-play-drawer');
    showView('draw');
    netCallbacks.renderDrawScreen(false);
  } else if (phase === 'voting' && !views.voting?.classList.contains('active')) {
    hidePhaseBanner();
    closeModal('modal-play-drawer');
    netCallbacks.renderVoting(false);
    showView('voting');
  } else if (phase === 'results' && !views.results?.classList.contains('active')) {
    hidePhaseBanner();
    closeModal('modal-play-drawer');
    netCallbacks.renderResults();
    showView('results');
  } else if (phase === 'gameover' && !views.gameover?.classList.contains('active')) {
    hidePhaseBanner();
    closeModal('modal-play-drawer');
    netCallbacks.renderGameOver();
    showView('gameover');
  } else if (phase === 'lobby' && !views.lobby?.classList.contains('active')) {
    hidePhaseBanner();
    netCallbacks.renderLobby();
    showView('lobby');
  }
}

function handleWSMessage(msg) {
  if (msg.type === 'pin_required') {
    hideLoading();
    cancelPendingReconnect();
    netCallbacks.openEnterPinModal(msg.code || '', !!msg.wrongPin);
    return;
  }

  if (msg.type === 'error_msg') {
    hideLoading();
    cancelPendingReconnect();
    if (msg.message && (msg.message.includes('expiró') || msg.message.includes('reconectar'))) {
      clearRoomSession();
      state.room = null;
      state.playerId = null;
      showView('home');
    }
    showToast(msg.message);
    return;
  }

  if (msg.room) {
    state.room = msg.room;
  }

  switch (msg.type) {
    case 'room_joined':
      hideLoading();
      cancelPendingReconnect();
      state.playerId = msg.playerId;
      saveRoomSession(state.room.code, msg.playerId);
      if (msg.myAnswers && typeof msg.myAnswers === 'object') {
        state.answers = { ...state.answers, ...msg.myAnswers };
      }
      if (msg.reconnected) {
        showToast(`✅ Reconectado a la sala ${state.room.code}`);
      }
      if (state.room.phase === 'lobby') {
        state.lastRenderedRound = 0;
        state.lastRenderedLetter = '';
        netCallbacks.renderLobby();
        showView('lobby');
      } else if (state.room.phase === 'playing') {
        state.lastRenderedRound = state.room.currentRound;
        state.lastRenderedLetter = state.room.currentLetter;
        netCallbacks.renderPlayScreen(false);
        showView('play');
      } else if (state.room.phase === 'draw_pick' || state.room.phase === 'drawing') {
        showView('draw');
        netCallbacks.renderDrawScreen(false);
        if (Array.isArray(msg.drawStrokes)) {
          requestAnimationFrame(() => netCallbacks.syncAllStrokes(msg.drawStrokes));
        }
      } else if (state.room.phase === 'voting') {
        netCallbacks.renderVoting(false);
        showView('voting');
      } else if (state.room.phase === 'results') {
        netCallbacks.renderResults();
        showView('results');
      } else if (state.room.phase === 'gameover') {
        netCallbacks.renderGameOver();
        showView('gameover');
      }
      break;

    case 'room_updated':
      syncViewWithRoomPhase();
      if (state.room.phase === 'lobby') {
        netCallbacks.renderLobby();
      } else if (state.room.phase === 'draw_pick' || state.room.phase === 'drawing') {
        netCallbacks.renderDrawScreen(false);
        if (Array.isArray(msg.drawStrokes)) {
          requestAnimationFrame(() => netCallbacks.syncAllStrokes(msg.drawStrokes));
        }
      } else if (state.room.phase === 'voting') {
        netCallbacks.renderVoting(false);
      } else if (state.room.phase === 'results') {
        netCallbacks.renderResults();
      }
      if (!$('modal-play-drawer')?.classList.contains('hidden') && state.activeDrawer === 'players') {
        netCallbacks.renderPlayDrawer('players');
      }
      break;

    case 'chat_updated':
      netCallbacks.renderChat();
      if (!$('modal-play-drawer')?.classList.contains('hidden') && state.activeDrawer === 'chat') {
        netCallbacks.renderPlayDrawer('chat');
      }
      break;

    case 'round_started':
      hideLoading();
      hidePhaseBanner();
      state.answers = {};
      state.lastRenderedRound = state.room.currentRound;
      state.lastRenderedLetter = state.room.currentLetter;
      netCallbacks.renderPlayScreen(true);
      showView('play');
      netCallbacks.runLetterReveal(state.room.currentLetter, state.room.currentRound);
      break;

    case 'timer_tick':
      syncViewWithRoomPhase();
      if (state.room?.currentLetter && $('play-letter')) {
        $('play-letter').textContent = state.room.currentLetter;
      }
      netCallbacks.updateTimerDisplay(state.room.timeLeft, state.room.rules.roundTime);
      break;

    case 'stop_called': {
      playSound('stop');
      document.querySelectorAll('#answers-form input').forEach((inp) => (inp.disabled = true));
      if ($('btn-stop')) $('btn-stop').disabled = true;
      sendWS({ type: 'update_answers', answers: state.answers });

      const stopper = state.room.players.find((p) => p.id === msg.stoppedBy);
      const stopperName = msg.stoppedByName || (stopper ? stopper.name : 'Alguien');
      showPhaseBanner({
        theme: 'stop',
        badge: '✋ ¡STOP!',
        highlight: stopperName,
        title: '¡DETUVO LA RONDA!',
        sub: 'Preparando validación de respuestas…',
        avatarId: msg.avatarId || stopper?.avatarId || 'kairo',
        avatarVariant: msg.avatarVariant || stopper?.avatarVariant || 'base',
        durationMs: 2400
      });
      break;
    }

    case 'round_time_up':
      playSound('stop');
      document.querySelectorAll('#answers-form input').forEach((inp) => (inp.disabled = true));
      if ($('btn-stop')) $('btn-stop').disabled = true;
      sendWS({ type: 'update_answers', answers: state.answers });
      showPhaseBanner({
        theme: 'time',
        badge: '⏱ ¡TIEMPO!',
        highlight: 'RONDA FINALIZADA',
        title: 'Se acabó el tiempo',
        sub: 'Pasando a validar las respuestas…',
        durationMs: 2200
      });
      break;

    case 'voting_cat_done':
      playSound('vote');
      showPhaseBanner({
        theme: 'vote',
        badge: msg.isLast ? '✓ FIN DE VOTACIÓN' : 'SIGUIENTE TEMA',
        highlight: msg.isLast
          ? 'CALCULANDO PUNTAJES'
          : tCat(msg.nextCategory || '').toUpperCase(),
        title: `✓ ${tCat(msg.completedCategory || '')} validado`,
        sub: msg.isLast ? 'Preparando ranking de la ronda…' : 'Prepárate para validar',
        durationMs: 1150
      });
      break;

    case 'voting_started':
      hidePhaseBanner();
      closeModal('modal-play-drawer');
      playSound('vote');
      netCallbacks.renderVoting(true);
      showView('voting');
      break;

    case 'voting_step':
      hidePhaseBanner();
      playSound('tick');
      netCallbacks.renderVoting(true);
      showView('voting');
      break;

    case 'voting_tick':
      syncViewWithRoomPhase();
      netCallbacks.updateVotingTimer(state.room.votingTimeLeft, state.room.votingDuration || 15);
      break;

    case 'results_tick':
      syncViewWithRoomPhase();
      netCallbacks.updateResultsTimer(state.room.resultsTimeLeft, state.room.resultsDuration || 12);
      break;

    case 'player_reported':
      if (state.room.phase === 'voting') netCallbacks.renderVoting(false);
      showToast(`🚩 Reporte registrado (${msg.count}/${msg.threshold})`);
      break;

    case 'you_were_reported': {
      playSound('stop');
      const reporterName = msg.reporterName || 'Alguien';
      if (msg.warnOnly || !msg.threshold || msg.threshold >= 99) {
        const tpl = t(
          'you_were_reported_warn',
          '⚠️ {name} te reportó por conducta inapropiada. Respeta las reglas de la sala.'
        );
        showToast(tpl.replace('{name}', reporterName));
      } else {
        const tpl = t(
          'you_were_reported_toast',
          '⚠️ {name} te reportó por conducta inapropiada ({count}/{threshold}). Respeta las reglas para evitar ser expulsado.'
        );
        showToast(
          tpl
            .replace('{name}', reporterName)
            .replace('{count}', String(msg.count || 1))
            .replace('{threshold}', String(msg.threshold))
        );
      }
      break;
    }

    case 'report_rate_limited':
      if (msg.reason === 'cooldown') {
        const tpl = t('report_cooldown_toast', '⏳ Espera {sec}s antes de enviar otro reporte.');
        showToast(tpl.replace('{sec}', String(msg.waitSec || 30)));
      } else {
        showToast(t('report_limit_toast', '⛔ Alcanzaste el límite de 2 reportes en esta partida.'));
      }
      break;

    case 'report_host_protected':
      showToast(t('report_host_protected', '🛡️ Aviso enviado al anfitrión (no puede ser expulsado en sala privada).'));
      break;

    case 'chat_report_ack':
      showToast('🚩 Reporte enviado. Puedes silenciar al jugador con 🔇.');
      break;

    case 'player_kicked':
      showToast(`🚫 ${msg.kickedName} fue expulsado de la sala por reportes.`);
      if (state.room.phase === 'voting') netCallbacks.renderVoting(false);
      else if (state.room.phase === 'lobby') netCallbacks.renderLobby();
      break;

    case 'kicked':
      state.userLeftExplicitly = true;
      cancelPendingReconnect();
      hidePhaseBanner();
      clearRoomSession();
      if (state.ws) state.ws.close();
      state.room = null;
      state.playerId = null;
      closeModal('modal-play-drawer');
      showView('home');
      showToast(msg.message || 'Fuiste expulsado de la sala por reportes.');
      break;

    case 'round_results':
      hidePhaseBanner();
      closeModal('modal-play-drawer');
      playSound('win');
      netCallbacks.renderResults();
      showView('results');
      break;

    case 'player_emote':
      if (msg.emoji) {
        spawnFloatingEmote(msg.name || '', msg.emoji, msg.avatarId, msg.avatarVariant || 'base');
      }
      break;

    case 'game_over':
      hidePhaseBanner();
      closeModal('modal-play-drawer');
      playSound('gameover');
      netCallbacks.renderGameOver();
      showView('gameover');
      recordLocalMatchFinished();
      break;

    // Draw & Guess Mode live events
    case 'draw_pick_started':
      hideLoading();
      hidePhaseBanner();
      closeModal('modal-play-drawer');
      netCallbacks.renderDrawScreen(true);
      showView('draw');
      netCallbacks.runLetterReveal(state.room.currentLetter, state.room.currentRound);
      break;

    case 'draw_pick_tick':
      netCallbacks.renderDrawScreen(false);
      break;

    case 'draw_turn_started':
      hidePhaseBanner();
      if (msg.secretWord && state.room?.draw) {
        state.room.draw.secretWord = msg.secretWord;
      }
      playSound('start');
      netCallbacks.renderDrawScreen(true);
      showView('draw');
      break;

    case 'draw_timer_tick':
      syncViewWithRoomPhase();
      netCallbacks.updateDrawTimer(state.room.timeLeft, state.room.rules.roundTime || 90);
      if (state.room?.draw?.guessesLog?.length) {
        netCallbacks.appendDrawGuessEntry(null);
      }
      break;

    case 'draw_category_hint':
      syncViewWithRoomPhase();
      playSound('hint');
      netCallbacks.updateDrawTimer(state.room.timeLeft, state.room.rules.roundTime || 90);
      if (msg.entry) {
        netCallbacks.appendDrawGuessEntry(msg.entry);
      }
      if (msg.category) {
        showToast(`💡 ${t('draw_cat_hint_toast', 'Pista (30s): Categoría')} ${tCat(msg.category)}`);
      }
      netCallbacks.renderDrawScreen(false);
      break;

    case 'draw_stroke':
      netCallbacks.applyRemoteStroke(msg.stroke);
      break;

    case 'draw_clear':
      netCallbacks.clearDrawCanvas(true);
      break;

    case 'draw_sync_strokes':
      netCallbacks.syncAllStrokes(msg.strokes || []);
      break;

    case 'draw_guess_msg':
      netCallbacks.appendDrawGuessEntry(msg.entry || null);
      break;

    case 'draw_correct':
      playSound('vote');
      netCallbacks.appendDrawGuessEntry(msg.entry || null);
      if (msg.guesserName) {
        showToast(`🎉 ¡${msg.guesserName} adivinó! +${msg.pts || 15} pts`);
      }
      netCallbacks.renderDrawScreen(false);
      break;

    case 'draw_close_hint':
      if (msg.guess) netCallbacks.showCloseGuessToast(msg.guess);
      break;

    case 'draw_turn_ended':
      closeModal('modal-play-drawer');
      playSound('win');
      showPhaseBanner({
        theme: 'vote',
        badge: msg.winnerName ? '🎉 ¡ADIVINADO!' : '⏱ ¡FIN DEL DIBUJO!',
        highlight: (msg.secretWord || '').toUpperCase(),
        title: msg.winnerName
          ? (msg.guessedCount > 1
              ? `🏆 ¡Adivinó ${msg.winnerName} (+${msg.guessedCount - 1} más)!`
              : `🏆 ¡Adivinó ${msg.winnerName}!`)
          : 'Nadie adivinó esta vez',
        sub: `🎨 Dibujó ${msg.drawerName || ''} · Calculando puntajes…`,
        avatarId: msg.winnerAvatarId || null,
        avatarVariant: msg.winnerAvatarVariant || 'base',
        durationMs: 2200
      });
      netCallbacks.renderResults();
      showView('results');
      break;
  }
}

export function requestLeaveRoom() {
  const msgEl = $('confirm-leave-msg');
  if (msgEl) {
    const inMatch = state.room && ['playing', 'draw_pick', 'drawing', 'voting', 'results'].includes(state.room.phase);
    msgEl.textContent = inMatch
      ? 'Hay una partida en curso. ¿Seguro que deseas salir de la sala?'
      : '¿Seguro que deseas salir de la sala actual?';
  }
  openModal('modal-confirm-leave');
}

export function leaveCurrentRoom() {
  state.userLeftExplicitly = true;
  cancelPendingReconnect();
  hidePhaseBanner();
  clearRoomSession();
  if (state.ws) {
    if (state.ws.readyState === WebSocket.OPEN) {
      try {
        state.ws.send(JSON.stringify({ type: 'leave_room' }));
      } catch {
        // ignore
      }
    }
    state.ws.close();
  }
  state.room = null;
  state.playerId = null;
  closeModal('modal-play-drawer');
  closeModal('modal-confirm-leave');
  showView('home');
}

export function initLeaveAndEmotes() {
  $('btn-confirm-leave-yes')?.addEventListener('click', leaveCurrentRoom);
  document.querySelectorAll('[data-leave-room]').forEach((btn) => {
    btn.addEventListener('click', requestLeaveRoom);
  });
  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const emoji = btn.dataset.emote;
      if (!emoji) return;
      playSound('tick');
      sendWS({ type: 'emote', emoji });
    });
  });
}
