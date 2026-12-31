// =========================================================
// STOPIX — Lobby View (Players, Interactive Topics, Rules, Letters, Chat)
// =========================================================
import { state, $, escapeHtml, isHost } from '../store.js';
import { playSound } from '../audio.js';
import { renderAvatarImg } from '../avatarSprites.js';
import { showLoading, showToast } from '../ui.js';
import { t, tCat } from '../i18nClient.js';
import { sendWS, requestLeaveRoom } from '../network.js';
import { openReportConfirmModal } from '../modals/reportModal.js';

export function updateRules(partial) {
  if (!isHost()) return;
  state.room.rules = { ...state.room.rules, ...partial };
  sendWS({ type: 'update_rules', rules: partial });
  renderLobby();
}

export function renderChat() {
  const box = $('chat-messages');
  if (!box || !state.room) return;
  const msgs = (state.room.chat || []).filter((m) => !state.mutedPlayerIds.has(m.playerId));
  if (!msgs.length && state.mutedPlayerIds.size === 0) {
    box.innerHTML = '<div class="muted-text-sm">Sin mensajes aún. ¡Saluda a la sala!</div>';
    return;
  }
  const mutedBanner = state.mutedPlayerIds.size > 0
    ? `<div class="chat-muted-bar"><span>🔇 ${state.mutedPlayerIds.size} silenciado(s)</span><button type="button" class="chat-unmute-all-btn" data-unmute-all="1">${escapeHtml(t('chat_unmute', 'Desactivar silencio'))}</button></div>`
    : '';
  box.innerHTML = mutedBanner + msgs
    .map((m) => {
      const isOther = m.playerId && m.playerId !== state.playerId;
      const actions = isOther
        ? `<span class="chat-msg-actions">
            <button type="button" class="chat-mod-btn" data-mute-pid="${escapeHtml(m.playerId)}" data-mute-name="${escapeHtml(m.name)}" title="${escapeHtml(t('chat_mute', 'Silenciar'))}" aria-label="${escapeHtml(t('chat_mute', 'Silenciar'))}">🔇</button>
            <button type="button" class="chat-mod-btn is-report" data-report-pid="${escapeHtml(m.playerId)}" data-report-name="${escapeHtml(m.name)}" title="${escapeHtml(t('chat_report', 'Reportar'))}" aria-label="${escapeHtml(t('chat_report', 'Reportar'))}">🚩</button>
          </span>`
        : '';
      return `<div class="chat-msg"><span class="chat-msg-body"><strong>${renderAvatarImg(m.avatarId, m.avatarVariant, 'avatar-sprite-xs')} ${escapeHtml(m.name)}:</strong> ${escapeHtml(m.text)}</span>${actions}</div>`;
    })
    .join('');

  box.querySelectorAll('[data-mute-pid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.mutePid;
      const pname = btn.dataset.muteName || '';
      if (!pid) return;
      state.mutedPlayerIds.add(pid);
      playSound('tick');
      showToast(`🔇 ${pname} ${t('chat_muted_toast', 'silenciado')}`);
      renderChat();
    });
  });
  box.querySelectorAll('[data-report-pid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.reportPid;
      if (!pid) return;
      openReportConfirmModal({
        targetId: pid,
        targetName: btn.dataset.reportName || '',
        source: 'chat',
        btnEl: btn
      });
    });
  });
  box.querySelector('[data-unmute-all]')?.addEventListener('click', () => {
    state.mutedPlayerIds.clear();
    playSound('tick');
    showToast(`🔊 ${t('chat_unmuted_toast', 'Mensajes restaurados')}`);
    renderChat();
  });
  box.scrollTop = box.scrollHeight;
}

export function renderLobby() {
  const room = state.room;
  if (!room) return;
  const host = isHost();

  $('room-code-display').textContent = room.code;
  const pubBtn = $('btn-toggle-public');
  if (pubBtn) {
    pubBtn.textContent = room.isPublic ? '🌐 Pública' : '🔒 Privada';
    pubBtn.classList.toggle('is-public', !!room.isPublic);
    pubBtn.classList.toggle('is-private', !room.isPublic);
    pubBtn.disabled = !host;
  }
  const pinBtn = $('btn-lobby-pin');
  if (pinBtn) {
    const showPinBtn = !room.isPublic && (host || room.hasPin);
    pinBtn.classList.toggle('hidden', !showPinBtn);
    pinBtn.classList.toggle('has-pin', !!room.hasPin);
    pinBtn.disabled = !host;
    if (room.hasPin) {
      pinBtn.textContent = host && room.pin ? `🔑 PIN: ${room.pin}` : '🔑 Protegida';
    } else {
      pinBtn.textContent = '🔑 Sin clave (+)';
    }
  }

  const isDraw = room.gameMode === 'draw';
  const modeBadge = $('lobby-mode-badge');
  if (modeBadge) {
    modeBadge.classList.toggle('hidden', !isDraw);
    if (isDraw) modeBadge.textContent = `🎨 ${t('mode_draw', 'Adivina')}`;
  }

  document.querySelectorAll('#lobby-pane-reglas [data-classic-only]').forEach((el) => {
    el.classList.toggle('hidden', isDraw);
  });
  document.querySelectorAll('#lobby-pane-reglas [data-draw-only]').forEach((el) => {
    el.classList.toggle('hidden', !isDraw);
  });

  $('btn-add-bot')?.classList.toggle('hidden', !host);
  $('btn-start-game').classList.toggle('hidden', !host || !!room.isOfficial);
  $('cat-add-controls').classList.toggle('hidden', !host || !!room.isOfficial);
  $('rules-lock-hint').textContent = room.isOfficial
    ? (isDraw ? 'Reglas oficiales Adivina' : 'Reglas oficiales Clásicas')
    : (host ? t('tap_to_toggle', 'Toca para activar') : t('host_only_edits', 'Solo el anfitrión edita'));

  const cdBar = $('official-countdown-bar');
  const cdText = $('official-countdown-text');
  if (cdBar && cdText) {
    if (room.isOfficial) {
      cdBar.classList.remove('hidden');
      if (typeof room.lobbyCountdown === 'number' && room.lobbyCountdown > 0) {
        cdText.textContent = `La partida inicia en ${room.lobbyCountdown}s…`;
      } else {
        cdText.textContent = 'Esperando jugadores para iniciar…';
      }
    } else {
      cdBar.classList.add('hidden');
    }
  }

  // Players (Arcade Cards) — DOM diffing via playersSig prevents 1s countdown flicker on 20 players
  $('player-count').textContent = room.players.length;
  if ($('tab-player-count')) $('tab-player-count').textContent = room.players.length;
  const playersSig = `${room.code}|${room.hostId}|${room.isOfficial ? 1 : 0}|${host ? 1 : 0}|` +
    room.players.map((p) => `${p.id}:${p.name}:${p.avatarId}:${p.avatarVariant || 'base'}:${p.rank || ''}:${p.isBot ? 1 : 0}`).join(',');
  const pList = $('lobby-players-list');
  if (pList.dataset.playersSig !== playersSig) {
    pList.dataset.playersSig = playersSig;
    pList.innerHTML = '';
    room.players.forEach((p, idx) => {
      const li = document.createElement('li');
      const showHostBadge = !room.isOfficial && p.id === room.hostId;
      li.className = `player-card-arcade ${showHostBadge ? 'is-host' : ''}`;
      li.style.animationDelay = `${Math.min(idx, 12) * 35}ms`;
      li.innerHTML = `
        <div class="player-card-sprite-wrap">${renderAvatarImg(p.avatarId, p.avatarVariant, 'avatar-sprite')}</div>
        <span class="player-card-name">${escapeHtml(p.name)}</span>
        <div>
          ${p.rank ? `<span class="player-rank-tag">${escapeHtml(p.rank)}</span>` : ''}
          ${showHostBadge ? '<span class="player-role-badge">Anfitrión</span>' : ''}
          ${!room.isPublic && p.isBot ? '<span class="player-bot-badge">BOT</span>' : ''}
        </div>
      `;
      if (host && p.id !== room.hostId) {
        const rm = document.createElement('button');
        rm.className = 'player-card-remove';
        rm.textContent = '×';
        rm.title = 'Quitar';
        rm.addEventListener('click', () => sendWS({ type: 'remove_player', targetId: p.id }));
        li.appendChild(rm);
      }
      pList.appendChild(li);
    });
  }

  // Interactive Topics Grid
  const activeSet = new Set(room.rules.categories);
  const suggestedPool = room.gameMode === 'draw' && state.drawSuggestedCategories.length
    ? state.drawSuggestedCategories
    : state.suggestedCategories;
  const allTopics = Array.from(new Set([...room.rules.categories, ...suggestedPool]));
  $('cat-count').textContent = room.rules.categories.length;
  if ($('tab-cat-count')) $('tab-cat-count').textContent = room.rules.categories.length;

  const catList = $('categories-list');
  catList.innerHTML = '';
  allTopics.forEach((topic) => {
    const isActive = activeSet.has(topic);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = !host;
    btn.className = `topic-pill ${isActive ? 'active' : ''}`;
    btn.innerHTML = `<span>${escapeHtml(tCat(topic))}</span><span class="topic-pill-check">${isActive ? '✓' : '+'}</span>`;
    btn.addEventListener('click', () => {
      if (!host) return;
      let next;
      if (isActive) {
        next = room.rules.categories.filter((c) => c !== topic);
      } else {
        if (room.rules.categories.length >= 15) {
          showToast('Máximo 15 temas por ronda.');
          return;
        }
        next = [...room.rules.categories, topic];
      }
      playSound('tick');
      updateRules({ categories: next });
    });
    catList.appendChild(btn);
  });

  // Tactile Rule Pills
  document.querySelectorAll('.segmented-pills').forEach((group) => {
    const key = group.dataset.ruleKey;
    const rawVal = key === 'showDrawCategory' ? Boolean(room.rules[key]) : room.rules[key];
    const currentVal = String(rawVal);
    group.querySelectorAll('.seg-pill').forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.ruleVal === currentVal);
      pill.disabled = !host;
    });
  });

  const ptsU = $('pts-unique');
  const ptsD = $('pts-duplicate');
  const ptsS = $('pts-stop');
  const ptsE = $('pts-empty');
  if (ptsU) { ptsU.value = room.rules.ptsUnique ?? 10; ptsU.disabled = !host; }
  if (ptsD) { ptsD.value = room.rules.ptsDuplicate ?? 5; ptsD.disabled = !host; }
  if (ptsS) { ptsS.value = room.rules.ptsStopBonus ?? 0; ptsS.disabled = !host; }
  if (ptsE) { ptsE.value = room.rules.ptsEmpty ?? 0; ptsE.disabled = !host; }

  const scoreDesc = $('scoring-mode-desc');
  if (scoreDesc) {
    const descMap = {
      classic: 'Como el Stop tradicional: Única 10 pts · Repetida 5 pts · Sin bono STOP.',
      arcade: 'Única: 15 pts · Repetida: 5 pts · Quien grita STOP gana +5 pts extra.',
      strict: 'Modo difícil: Única 10 pts · Repetida 0 pts · Casilla vacía resta -2 pts.',
      custom: `Personalizada: Única ${room.rules.ptsUnique ?? 10} · Repetida ${room.rules.ptsDuplicate ?? 5} · STOP +${room.rules.ptsStopBonus ?? 0} · Vacía ${room.rules.ptsEmpty ?? 0}.`
    };
    scoreDesc.textContent = descMap[room.rules.scoringMode] || descMap.classic;
  }

  // Letters grid
  const lettersGrid = $('letters-grid');
  lettersGrid.innerHTML = '';
  const excluded = new Set(room.rules.excludedLetters || []);
  state.allLetters.forEach((letter) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = !host;
    btn.className = `letter-toggle ${excluded.has(letter) ? 'excluded' : ''}`;
    btn.textContent = letter;
    btn.addEventListener('click', () => {
      const nextSet = new Set(room.rules.excludedLetters || []);
      if (nextSet.has(letter)) nextSet.delete(letter);
      else nextSet.add(letter);
      updateRules({ excludedLetters: Array.from(nextSet) });
    });
    lettersGrid.appendChild(btn);
  });

  renderChat();
}

export function initLobbyView() {
  $('btn-leave-lobby')?.addEventListener('click', requestLeaveRoom);
  $('btn-copy-code')?.addEventListener('click', () => {
    if (state.room?.code) {
      navigator.clipboard?.writeText(state.room.code);
      showToast(`Código ${state.room.code} copiado`);
    }
  });
  $('btn-share-link')?.addEventListener('click', async () => {
    if (!state.room?.code) return;
    const shareUrl = `${location.origin}/?room=${state.room.code}`;
    const pinNote = !state.room.isPublic && state.room.hasPin && state.room.pin
      ? ` · Clave: ${state.room.pin}`
      : '';
    const shareText = `¡Únete a mi sala de STOPIX! Código: ${state.room.code}${pinNote}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'STOPIX', text: shareText, url: shareUrl });
        return;
      } catch {
        // canceled
      }
    }
    navigator.clipboard?.writeText(`${shareText} ${shareUrl}`);
    showToast('Enlace de invitación copiado');
  });
  $('btn-toggle-public')?.addEventListener('click', () => {
    if (isHost() && state.room) {
      sendWS({ type: 'update_room_meta', isPublic: !state.room.isPublic });
    }
  });
  $('btn-add-bot')?.addEventListener('click', () => sendWS({ type: 'add_bot' }));

  $('chat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('chat-input');
    const text = inp.value.trim();
    if (!text) return;
    sendWS({ type: 'chat_message', text });
    inp.value = '';
  });

  const addCustomTopic = () => {
    const inp = $('new-category-input');
    const val = inp.value.trim();
    if (!val || !state.room || !isHost()) return;
    if (state.room.rules.categories.length >= 15) {
      showToast('Máximo 15 temas por ronda.');
      return;
    }
    if (!state.room.rules.categories.includes(val)) {
      updateRules({ categories: [...state.room.rules.categories, val] });
    }
    inp.value = '';
  };
  $('btn-add-category')?.addEventListener('click', addCustomTopic);
  $('new-category-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomTopic();
    }
  });

  // 3-tab switching
  document.querySelectorAll('.lobby-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.lobbyTab;
      document.querySelectorAll('.lobby-tab').forEach((tb) => {
        const active = tb.dataset.lobbyTab === target;
        tb.classList.toggle('active', active);
        tb.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.lobby-pane').forEach((p) => {
        p.classList.toggle('active', p.id === `lobby-pane-${target}`);
      });
    });
  });

  // Tactile Rule Pills
  const SCORING_PRESETS = {
    classic: { ptsUnique: 10, ptsDuplicate: 5, ptsStopBonus: 0, ptsEmpty: 0 },
    arcade: { ptsUnique: 15, ptsDuplicate: 5, ptsStopBonus: 5, ptsEmpty: 0 },
    strict: { ptsUnique: 10, ptsDuplicate: 0, ptsStopBonus: 0, ptsEmpty: -2 }
  };

  document.querySelectorAll('.segmented-pills').forEach((group) => {
    const key = group.dataset.ruleKey;
    group.querySelectorAll('.seg-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        if (!isHost()) return;
        const raw = pill.dataset.ruleVal;
        const val = key === 'roundTime'
          ? parseInt(raw, 10)
          : key === 'showDrawCategory'
            ? raw === 'true'
            : (key === 'totalRounds' && /^\d+$/.test(raw) ? parseInt(raw, 10) : raw);
        playSound('tick');
        if (key === 'scoringMode' && SCORING_PRESETS[val]) {
          updateRules({ scoringMode: val, ...SCORING_PRESETS[val] });
        } else {
          updateRules({ [key]: val });
        }
      });
    });
  });

  [
    ['pts-unique', 'ptsUnique'],
    ['pts-duplicate', 'ptsDuplicate'],
    ['pts-stop', 'ptsStopBonus'],
    ['pts-empty', 'ptsEmpty']
  ].forEach(([elId, ruleKey]) => {
    $(elId)?.addEventListener('change', (e) => {
      if (!isHost()) return;
      const num = parseInt(e.target.value, 10);
      if (!Number.isFinite(num)) return;
      updateRules({ scoringMode: 'custom', [ruleKey]: num });
    });
  });

  $('btn-start-game')?.addEventListener('click', () => {
    if (!state.room?.rules.categories.length) {
      showToast('Activa al menos 1 tema para iniciar.');
      return;
    }
    showLoading('Iniciando ronda…');
    sendWS({ type: 'start_game' });
  });
}
