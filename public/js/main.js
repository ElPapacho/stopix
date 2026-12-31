// =========================================================
// STOPIX — MAIN Frontend Entry Point
// Connects Core Modules, Dedicated Modals & Game Views
// =========================================================
import { state, $, views } from './store.js';
import { initAudio } from './audio.js';
import { hideLoading, openModal, showToast, initUI } from './ui.js';
import { setI18nHooks, initLanguageModal } from './i18nClient.js';
import {
  saveProfile,
  loadProfile,
  readProfile,
  getPlayerRankBadge,
  updateHomeRankUI,
  initProfileAndUnlockModal
} from './profile.js';
import {
  bindNetworkCallbacks,
  connectWS,
  sendWS,
  loadRoomSession,
  attemptAutoReconnect,
  resetReconnectAttempts,
  initLeaveAndEmotes
} from './network.js';

// Dedicated Modals
import { renderAvatarPicker, initAvatarModal } from './modals/avatarModal.js';
import { openEnterPinModal, initPinModals } from './modals/pinModal.js';
import { initPwaAndOfflineModals } from './modals/pwaOffline.js';
import { renderPlayDrawer, initPlayDrawer } from './modals/playDrawer.js';

// Dedicated Views
import { renderRoomsList, fetchPublicRooms, createOnlineRoom, initRoomsView } from './views/rooms.js';
import { renderLobby, renderChat, initLobbyView } from './views/lobby.js';
import { renderPlayScreen, runLetterReveal, updateTimerDisplay, initPlayView } from './views/play.js';
import {
  renderDrawScreen,
  updateDrawTimer,
  applyRemoteStroke,
  clearDrawCanvas,
  syncAllStrokes,
  appendDrawGuessEntry,
  showCloseGuessToast,
  initDrawView
} from './views/draw.js';
import { renderVoting, updateVotingTimer, initVotingView } from './views/voting.js';
import { renderResults, updateResultsTimer, renderGameOver, initResultsViews } from './views/results.js';

// 1. Wire cross-module hooks cleanly
setI18nHooks({
  saveProfile,
  onLanguageChanged: () => {
    renderAvatarPicker();
    renderRoomsList();
    updateHomeRankUI();
    if (state.room) {
      if (state.room.phase === 'lobby') renderLobby();
      else if (state.room.phase === 'playing') renderPlayScreen(false);
      else if (state.room.phase === 'draw_pick' || state.room.phase === 'drawing') renderDrawScreen(false);
      else if (state.room.phase === 'voting') renderVoting(false);
      else if (state.room.phase === 'results') renderResults();
    }
  }
});

bindNetworkCallbacks({
  renderLobby,
  renderChat,
  renderPlayScreen,
  runLetterReveal,
  updateTimerDisplay,
  renderPlayDrawer,
  renderVoting,
  updateVotingTimer,
  renderResults,
  updateResultsTimer,
  renderGameOver,
  openEnterPinModal,
  renderDrawScreen,
  updateDrawTimer,
  applyRemoteStroke,
  clearDrawCanvas,
  syncAllStrokes,
  appendDrawGuessEntry,
  showCloseGuessToast
});

function initHomeModeSelector() {
  const btns = document.querySelectorAll('.mode-tab-btn');
  const syncModeUI = () => {
    btns.forEach((b) => {
      const active = b.dataset.mode === state.selectedGameMode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    renderRoomsList();
  };
  btns.forEach((b) => {
    b.addEventListener('click', () => {
      state.selectedGameMode = b.dataset.mode === 'draw' ? 'draw' : 'classic';
      syncModeUI();
    });
  });
  syncModeUI();
}

// 2. Main Application Boot
async function init() {
  const bootStart = performance.now();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  try {
    const res = await fetch('/api/presets');
    const data = await res.json();
    state.suggestedCategories = data.suggestedCategories || [];
    state.defaultCategories = data.defaultCategories || [];
    state.avatars = data.avatars || [];
    state.avatarPacks = data.avatarPacks || [];
    state.avatarVariants = data.avatarVariants || [];
    state.allLetters = data.allLetters || [];
    state.defaultExcludedLetters = data.defaultExcludedLetters || [];
  } catch {
    showToast('Error al cargar datos del servidor.');
  }

  // Load saved profile, theme, volume, language & progression
  loadProfile();
  renderAvatarPicker();

  // Initialize every module & modal cleanly
  initUI({ saveProfile });
  initAudio({ openModal, saveProfile });
  initLanguageModal();
  initProfileAndUnlockModal({ renderAvatarPicker });
  initAvatarModal();
  initPinModals({ createOnlineRoom });
  initPwaAndOfflineModals({ fetchPublicRooms });
  initPlayDrawer();
  initLeaveAndEmotes();
  initHomeModeSelector();
  initRoomsView();
  initLobbyView();
  initPlayView();
  initDrawView();
  initVotingView();
  initResultsViews();

  // Pre-fetch rooms list and auto-refresh every 5s when viewing Rooms
  fetchPublicRooms();
  setInterval(() => {
    if (views.rooms?.classList.contains('active')) {
      fetchPublicRooms();
    }
  }, 5000);

  // Direct invite link ?room=CODE -> auto-join room immediately
  const params = new URLSearchParams(location.search);
  const inviteCode = (params.get('room') || '').trim().toUpperCase().slice(0, 5);
  if (inviteCode.length >= 4) {
    if ($('join-code-input')) $('join-code-input').value = inviteCode;
    history.replaceState({}, '', location.pathname);
    readProfile();
    connectWS(() => {
      sendWS({
        type: 'join_room',
        code: inviteCode,
        name: state.playerName,
        avatarId: state.selectedAvatar,
        avatarVariant: state.selectedVariant,
        rank: getPlayerRankBadge()
      });
    }, `Entrando a sala ${inviteCode}…`);
  } else {
    // Auto-rejoin active room if page was suspended, reloaded, or returned from background
    const sess = loadRoomSession();
    if (sess?.code && sess?.playerId) {
      connectWS(() => {
        sendWS({
          type: 'rejoin_room',
          code: sess.code,
          playerId: sess.playerId,
          name: state.playerName
        });
      }, 'Reconectando partida…');
    } else {
      const elapsed = performance.now() - bootStart;
      setTimeout(hideLoading, Math.max(0, 620 - elapsed));
    }
  }

  // Auto-reconnect on mobile return from home screen / WhatsApp / network drop
  const triggerReconnectIfNeeded = (label) => {
    if (state.userLeftExplicitly) return;
    const sess = loadRoomSession();
    if (state.room || sess) {
      if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
        resetReconnectAttempts();
        attemptAutoReconnect(label);
      }
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      triggerReconnectIfNeeded('Reconectando partida…');
    }
  });
  window.addEventListener('pageshow', () => {
    triggerReconnectIfNeeded('Reconectando partida…');
  });
  window.addEventListener('online', () => {
    triggerReconnectIfNeeded('Conexión restaurada · Reconectando partida…');
  });
}

init();
