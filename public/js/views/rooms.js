// =========================================================
// STOPIX — Rooms Browser View (Public/Private Accordion, Quick Match, Join Code)
// =========================================================
import { state, $, escapeHtml, createDefaultRules } from '../store.js';
import { playSound } from '../audio.js';
import { showView, showLoading, hideLoading, showToast } from '../ui.js';
import { t, tCat } from '../i18nClient.js';
import { readProfile, getPlayerRankBadge } from '../profile.js';
import { connectWS, sendWS, loadRoomSession } from '../network.js';
import { openPrivatePinModal } from '../modals/pinModal.js';

function formatRoomRuleScore(mode) {
  if (mode === 'arcade') return '⚡ Arcade (+5 STOP)';
  if (mode === 'strict') return '⚔️ Estricta (-2)';
  if (mode === 'custom') return '⚙️ Personalizada';
  return '⭐ Clásica (10/5)';
}

function formatMinToStop(val) {
  if (val === '0' || val === 0) return '✋ STOP: Libre';
  if (val === 'half') return '✋ STOP: Mitad';
  return '✋ STOP: Todas (100%)';
}

export function createOnlineRoom(isPublic, pin = '') {
  readProfile();
  const mode = state.selectedGameMode === 'draw' ? 'draw' : 'classic';
  connectWS(() => {
    sendWS({
      type: 'create_room',
      gameMode: mode,
      name: state.playerName,
      avatarId: state.selectedAvatar,
      avatarVariant: state.selectedVariant,
      rank: getPlayerRankBadge(),
      isPublic,
      pin: !isPublic ? pin : '',
      rules: createDefaultRules(mode)
    });
  }, isPublic ? 'Creando sala pública…' : 'Creando sala privada…');
}

export function renderRoomsList() {
  const listEl = $('public-rooms-list');
  const titleEl = $('rooms-list-title');
  if (!listEl) return;

  const isPub = state.selectedRoomsFilter === 'public';
  const mode = state.selectedGameMode === 'draw' ? 'draw' : 'classic';
  const modeTag = mode === 'draw' ? ` · 🎨 ${t('mode_draw', 'Adivina')}` : '';
  if (titleEl) {
    titleEl.textContent = (isPub
      ? t('open_rooms_title', 'Salas públicas abiertas')
      : t('open_private_rooms', 'Salas privadas abiertas')) + modeTag;
  }

  const rawRooms = isPub ? state.cachedPublicRooms : state.cachedPrivateRooms;
  const rooms = rawRooms.filter((r) => (r.gameMode || 'classic') === mode);
  if (!rooms.length) {
    const emptyMsg = isPub
      ? t('empty_rooms', 'No hay salas públicas abiertas. ¡Crea la primera arriba!')
      : t('empty_private_rooms', 'No hay salas privadas activas ahora. ¡Crea una arriba!');
    listEl.innerHTML = `<div class="empty-rooms-msg">${escapeHtml(emptyMsg)}</div>`;
    return;
  }

  listEl.innerHTML = '';
  rooms.forEach((r) => {
    const isExpanded = state.expandedRoomCode === r.code;
    const isPlaying = r.phase !== 'lobby';
    const isFull = r.playerCount >= r.maxPlayers;
    const canJoin = !isPlaying && !isFull;
    const card = document.createElement('div');
    card.className = `room-card-rich ${r.isOfficial ? 'is-official' : ''} ${isPlaying ? 'is-playing' : ''} ${isExpanded ? 'expanded' : ''}`;

    let statusHtml = '';
    if (r.phase === 'lobby') {
      if (typeof r.lobbyCountdown === 'number' && r.lobbyCountdown > 0) {
        statusHtml = `<span class="room-status-badge countdown">⏳ ${r.lobbyCountdown}s</span>`;
      } else {
        statusHtml = `<span class="room-status-badge waiting">${escapeHtml(t('status_waiting', '🟢 En espera'))}</span>`;
      }
    } else {
      statusHtml = `<span class="room-status-badge playing">🎮 R${r.currentRound}/${r.totalRounds}</span>`;
    }

    const pinBadge = !r.isPublic && r.hasPin
      ? '<span class="room-status-badge pin">🔑 PIN</span>'
      : '';

    const valLabel = r.validationMode === 'auto' ? t('val_auto', '🤖 Automática') : t('val_vote', '🗳️ Votación');
    const timeShort = r.roundTime > 0 ? `${r.roundTime}s` : '∞';
    const allCats = (r.categories && r.categories.length ? r.categories : r.categoriesPreview || []).map((c) => tCat(c));

    const btnClass = isPlaying
      ? 'btn-in-game'
      : isFull
        ? 'btn-room-full'
        : (r.hasPin ? 'btn-amber' : 'btn-emerald');
    const btnLabel = isPlaying
      ? t('status_in_game', '🎮 En juego')
      : isFull
        ? t('status_full', 'Llena')
        : (r.hasPin ? `🔑 ${t('btn_enter', 'Entrar')}` : t('btn_enter', 'Entrar →'));

    card.innerHTML = `
      <div class="room-card-summary">
        <button type="button" class="room-card-toggle" aria-expanded="${isExpanded ? 'true' : 'false'}">
          <div class="room-card-title-row">
            <strong class="room-card-name">${escapeHtml(r.name)}</strong>
            ${pinBadge}
          </div>
          <div class="room-card-meta-line">
            <span>👥 ${r.playerCount}/${r.maxPlayers} · ${r.categoriesCount} temas · ${timeShort}</span>
            ${statusHtml}
            <span class="room-expand-chevron" aria-hidden="true">${isExpanded ? '▴' : '▾'}</span>
          </div>
        </button>
        <button type="button" class="btn ${btnClass} room-join-btn" ${canJoin ? '' : 'disabled'}>${escapeHtml(btnLabel)}</button>
      </div>
      <div class="room-card-details ${isExpanded ? '' : 'hidden'}">
        <div class="room-rule-pills">
          <span class="room-rule-pill">⏱ ${timeShort}</span>
          <span class="room-rule-pill">🔁 ${r.totalRounds === 'all1' ? t('rounds_all_1', 'Todos 1×') : r.totalRounds === 'all2' ? t('rounds_all_2', 'Todos 2×') : r.totalRounds === 'all3' ? t('rounds_all_3', 'Todos 3×') : `${r.totalRounds} rondas`}</span>
          ${r.gameMode === 'draw'
            ? `<span class="room-rule-pill">🎨 ${escapeHtml(t('mode_draw', 'Adivina'))}</span>
               <span class="room-rule-pill">⭐ +15/+12/+10/+8</span>`
            : `<span class="room-rule-pill">${valLabel}</span>
               <span class="room-rule-pill">${formatRoomRuleScore(r.scoringMode)}</span>
               <span class="room-rule-pill">${formatMinToStop(r.minToStop)}</span>`}
        </div>
        <div class="room-topics-full">
          <strong>🎯 Temas (${r.categoriesCount}):</strong> ${escapeHtml(allCats.join(' · '))}
        </div>
      </div>
    `;

    const toggleBtn = card.querySelector('.room-card-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        playSound('tick');
        state.expandedRoomCode = state.expandedRoomCode === r.code ? null : r.code;
        renderRoomsList();
      });
    }

    const joinBtn = card.querySelector('.room-join-btn');
    if (joinBtn && canJoin) {
      joinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playSound('tick');
        readProfile();
        connectWS(() => {
          sendWS({
            type: 'join_room',
            code: r.code,
            name: state.playerName,
            avatarId: state.selectedAvatar,
            avatarVariant: state.selectedVariant,
            rank: getPlayerRankBadge()
          });
        }, 'Entrando a sala…');
      });
    }
    listEl.appendChild(card);
  });
}

export async function fetchPublicRooms(retryCount = 0) {
  const listEl = $('public-rooms-list');
  if (!state.roomsLoadedOnce && listEl && !state.cachedPublicRooms.length && !state.cachedPrivateRooms.length) {
    listEl.innerHTML = '<div class="empty-rooms-msg">⏳ Cargando salas…</div>';
  }
  try {
    const res = await fetch('/api/rooms', { cache: 'no-store' });
    if (!res.ok) throw new Error('rooms_fetch_failed');
    const data = await res.json();
    state.cachedPublicRooms = data.publicRooms || data.rooms || [];
    state.cachedPrivateRooms = data.privateRooms || [];
    state.roomsLoadedOnce = true;
    renderRoomsList();
  } catch {
    if (retryCount < 2) {
      setTimeout(() => fetchPublicRooms(retryCount + 1), 800);
    } else if (!state.roomsLoadedOnce) {
      renderRoomsList();
    }
  }
}

export function updateCreateVisUI() {
  const pubOpt = $('vis-opt-public');
  const privOpt = $('vis-opt-private');
  const createBtn = $('btn-create-online');
  const createHex = $('create-cta-hex');
  const createLabel = $('create-cta-label');
  if (pubOpt) {
    pubOpt.classList.toggle('active', state.createAsPublic);
    pubOpt.setAttribute('aria-checked', state.createAsPublic ? 'true' : 'false');
  }
  if (privOpt) {
    privOpt.classList.toggle('active', !state.createAsPublic);
    privOpt.setAttribute('aria-checked', !state.createAsPublic ? 'true' : 'false');
  }
  if (createBtn) {
    createBtn.classList.toggle('arcade-cta-amber', state.createAsPublic);
    createBtn.classList.toggle('arcade-cta-cyan', !state.createAsPublic);
  }
  if (createHex) createHex.textContent = state.createAsPublic ? '🌐' : '🔒';
  if (createLabel) {
    const key = state.createAsPublic ? 'btn_create_public' : 'btn_create_private';
    createLabel.dataset.i18n = key;
    createLabel.textContent = state.createAsPublic
      ? t('btn_create_public', 'CREAR SALA PÚBLICA')
      : t('btn_create_private', 'CREAR SALA PRIVADA');
  }
  state.selectedRoomsFilter = state.createAsPublic ? 'public' : 'private';
  renderRoomsList();
}

export function initRoomsView() {
  $('btn-open-public')?.addEventListener('click', () => {
    showView('rooms');
    updateCreateVisUI();
    fetchPublicRooms();
  });
  $('btn-open-private')?.addEventListener('click', () => showView('private'));
  $('btn-rooms-back')?.addEventListener('click', () => showView('home'));
  $('btn-private-back')?.addEventListener('click', () => showView('home'));

  $('btn-refresh-rooms')?.addEventListener('click', async () => {
    const btn = $('btn-refresh-rooms');
    const badge = $('live-rooms-badge');
    playSound('tick');
    if (btn) {
      btn.classList.remove('is-spinning');
      void btn.offsetWidth;
      btn.classList.add('is-spinning');
    }
    await fetchPublicRooms();
    if (badge) {
      badge.textContent = t('refreshed_badge', '● Actualizado');
      setTimeout(() => {
        badge.textContent = t('live_badge', '● En vivo');
      }, 1600);
    }
  });

  $('vis-opt-public')?.addEventListener('click', () => {
    state.createAsPublic = true;
    playSound('tick');
    updateCreateVisUI();
  });
  $('vis-opt-private')?.addEventListener('click', () => {
    state.createAsPublic = false;
    playSound('tick');
    updateCreateVisUI();
  });

  $('btn-create-online')?.addEventListener('click', () => {
    if (state.createAsPublic) {
      createOnlineRoom(true);
    } else {
      openPrivatePinModal('create');
    }
  });
  $('btn-create-private')?.addEventListener('click', () => openPrivatePinModal('create'));

  // Quick Match button
  $('btn-quick-match')?.addEventListener('click', async () => {
    playSound('tick');
    readProfile();
    showLoading('Buscando la mejor sala disponible…');
    try {
      const res = await fetch('/api/rooms', { cache: 'no-store' });
      const data = await res.json();
      const mode = state.selectedGameMode === 'draw' ? 'draw' : 'classic';
      const pubs = (data.publicRooms || data.rooms || []).filter(
        (r) => r.phase === 'lobby' && r.playerCount < r.maxPlayers && (r.gameMode || 'classic') === mode
      );
      pubs.sort((a, b) => {
        const aCd = typeof a.lobbyCountdown === 'number' ? 1 : 0;
        const bCd = typeof b.lobbyCountdown === 'number' ? 1 : 0;
        if (aCd !== bCd) return bCd - aCd;
        if (a.playerCount !== b.playerCount) return b.playerCount - a.playerCount;
        return (b.isOfficial ? 1 : 0) - (a.isOfficial ? 1 : 0);
      });
      if (pubs.length > 0) {
        const best = pubs[0];
        connectWS(() => {
          sendWS({
            type: 'join_room',
            code: best.code,
            name: state.playerName,
            avatarId: state.selectedAvatar,
            avatarVariant: state.selectedVariant,
            rank: getPlayerRankBadge()
          });
        }, `Entrando a ${best.name}…`);
      } else {
        createOnlineRoom(true);
      }
    } catch {
      hideLoading();
      showToast('No se pudo conectar. Intenta de nuevo.');
    }
  });

  // Direct Join-by-Code bar
  $('btn-join-online')?.addEventListener('click', () => {
    readProfile();
    const code = ($('join-code-input').value || '').trim().toUpperCase();
    if (code.length < 4) {
      showToast('Ingresa un código de sala válido.');
      return;
    }
    const sess = loadRoomSession();
    const savedPid = sess && sess.code === code ? sess.playerId : undefined;
    connectWS(() => {
      sendWS({
        type: 'join_room',
        code,
        playerId: savedPid,
        name: state.playerName,
        avatarId: state.selectedAvatar,
        avatarVariant: state.selectedVariant,
        rank: getPlayerRankBadge()
      });
    }, `Entrando a sala ${code}…`);
  });

  $('join-code-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('btn-join-online')?.click();
    }
  });
}
