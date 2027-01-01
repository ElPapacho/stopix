// =========================================================
// STOPIX — MAIN Frontend Entry Point
// Connects Core Modules, Dedicated Modals & Game Views
// =========================================================
import { state, $, views } from './store.js';
import { initAudio, playSound } from './audio.js';
import { hideLoading, openModal, showToast, initUI } from './ui.js';
import { setI18nHooks, initLanguageModal, t } from './i18nClient.js';
import { initAndroidBackHandler } from './androidBack.js';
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
  pingSyncOrReconnect,
  initLeaveAndEmotes
} from './network.js';

// Dedicated Modals
import { renderAvatarPicker, initAvatarModal } from './modals/avatarModal.js';
import { openEnterPinModal, initPinModals } from './modals/pinModal.js';
import { initPwaAndOfflineModals } from './modals/pwaOffline.js';
import { renderPlayDrawer, initPlayDrawer } from './modals/playDrawer.js';
import { initReportModal } from './modals/reportModal.js';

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

function syncHomeModeUI(animate = false) {
  const mode = state.selectedGameMode === 'draw' ? 'draw' : 'classic';
  const wrap = $('home-mode-wrap');
  const btns = document.querySelectorAll('.mode-tab-btn');
  const banner = $('home-mode-desc-banner');
  const iconEl = $('home-mode-desc-icon');
  const textEl = $('home-mode-desc-text');

  document.documentElement.dataset.gameMode = mode;
  if (wrap) wrap.dataset.activeMode = mode;
  btns.forEach((b) => {
    const active = b.dataset.mode === mode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
    if (active && animate) {
      b.classList.remove('mode-pop');
      void b.offsetWidth;
      b.classList.add('mode-pop');
    }
  });

  if (banner) {
    banner.dataset.mode = mode;
    if (animate) {
      banner.classList.remove('mode-swap-anim');
      void banner.offsetWidth;
      banner.classList.add('mode-swap-anim');
    }
  }
  if (iconEl) iconEl.textContent = mode === 'draw' ? '🎨' : '⚡';
  if (textEl) {
    textEl.textContent = mode === 'draw'
      ? t('mode_draw_desc', 'Dibuja en vivo sin escribir letras y adivina antes de que acabe el reloj.')
      : t('mode_classic_desc', 'Escribe más rápido que los demás con cada letra y grita ¡STOP! primero.');
  }
  renderRoomsList();
}

// 1. Wire cross-module hooks cleanly
setI18nHooks({
  saveProfile,
  onLanguageChanged: () => {
    renderAvatarPicker();
    syncHomeModeUI(false);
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
  btns.forEach((b) => {
    b.addEventListener('click', () => {
      const next = b.dataset.mode === 'draw' ? 'draw' : 'classic';
      if (state.selectedGameMode !== next) {
        state.selectedGameMode = next;
        playSound('tick');
        syncHomeModeUI(true);
      }
    });
  });
  syncHomeModeUI(false);
}

// 2. Main Application Boot
async function init() {
  const bootStart = performance.now();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  const PRESETS_CACHE_KEY = 'stopix_presets_cache_v1';
  const applyPresetsData = (data) => {
    if (!data || typeof data !== 'object') return;
    state.suggestedCategories = data.suggestedCategories || [];
    state.defaultCategories = data.defaultCategories || [];
    state.drawDefaultCategories = data.drawDefaultCategories || [];
    state.drawSuggestedCategories = data.drawSuggestedCategories || [];
    state.avatars = data.avatars || [];
    state.avatarPacks = data.avatarPacks || [];
    state.avatarVariants = data.avatarVariants || [];
    state.allLetters = data.allLetters || [];
    state.defaultExcludedLetters = data.defaultExcludedLetters || [];
  };

  let hadCachedPresets = false;
  try {
    const cachedRaw = localStorage.getItem(PRESETS_CACHE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (parsed && Array.isArray(parsed.avatars) && parsed.avatars.length > 0) {
        applyPresetsData(parsed);
        hadCachedPresets = true;
      }
    }
  } catch {
    // ignore storage errors
  }

  const refreshPresets = async () => {
    try {
      const res = await fetch('/api/presets');
      if (!res.ok) return;
      const data = await res.json();
      applyPresetsData(data);
      try {
        localStorage.setItem(PRESETS_CACHE_KEY, JSON.stringify(data));
      } catch {
        // ignore quota errors
      }
      if (hadCachedPresets) {
        renderAvatarPicker();
      }
    } catch {
      if (!hadCachedPresets) {
        showToast('Error al cargar datos del servidor.');
      }
    }
  };

  if (hadCachedPresets) {
    // Instant boot on repeat visits & weak Wi-Fi; refresh presets silently in background
    refreshPresets();
  } else {
    await refreshPresets();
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
  initReportModal();
  initLeaveAndEmotes();
  initAndroidBackHandler();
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
      setTimeout(hideLoading, Math.max(0, 180 - elapsed));
    }
  }

  // Auto-reconnect on mobile return from home screen / WhatsApp / network drop
  const triggerReconnectIfNeeded = (label) => {
    if (state.userLeftExplicitly) return;
    const sess = loadRoomSession();
    if (state.room || sess) {
      pingSyncOrReconnect(label);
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
  window.addEventListener('focus', () => {
    triggerReconnectIfNeeded('Reconectando partida…');
  });
  window.addEventListener('online', () => {
    triggerReconnectIfNeeded('Conexión restaurada · Reconectando partida…');
  });
}

init();
