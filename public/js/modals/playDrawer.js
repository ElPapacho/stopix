// =========================================================
// STOPIX — In-Game HUD Drawer Modal (Info/Letters, Players, Live Chat)
// =========================================================
import { state, $, escapeHtml } from '../store.js';
import { playSound } from '../audio.js';
import { renderAvatarImg } from '../avatarSprites.js';
import { openModal } from '../ui.js';
import { sendWS } from '../network.js';

export function renderPlayDrawer(mode) {
  state.activeDrawer = mode;
  const body = $('drawer-body');
  const title = $('drawer-title');
  if (!state.room || !body || !title) return;
  const room = state.room;

  if (mode === 'info') {
    title.textContent = 'ⓘ INFORMACIÓN';
    const r = room.rules || {};
    const stopLabel = r.minToStop === 'all' ? 'TODAS' : r.minToStop === 'half' ? 'MITAD' : 'LIBRE';
    const timeLabel = r.roundTime > 0 ? `${r.roundTime}s` : 'LIBRE';
    const excluded = new Set(r.excludedLetters || []);
    const allL = (state.allLetters && state.allLetters.length ? state.allLetters : 'ABCDEFGHIJKLMNOPRSTUV'.split(''))
      .filter((l) => !excluded.has(l));
    const usedSet = new Set(room.usedLetters || []);

    body.innerHTML = `
      <div class="info-stats-grid">
        <div class="info-stat-box">
          <span class="info-stat-icon">🔄</span>
          <span class="info-stat-label">Rondas</span>
          <span class="info-stat-val">${room.currentRound}/${r.totalRounds || 5}</span>
        </div>
        <div class="info-stat-box">
          <span class="info-stat-icon">✋</span>
          <span class="info-stat-label">STOP</span>
          <span class="info-stat-val">${stopLabel}</span>
        </div>
        <div class="info-stat-box">
          <span class="info-stat-icon">⏱</span>
          <span class="info-stat-label">Tiempo</span>
          <span class="info-stat-val">${timeLabel}</span>
        </div>
      </div>
      <div class="info-pts-strip">
        <span class="info-pts-chip">Única: +${r.ptsUnique ?? 10}</span>
        <span class="info-pts-chip">Repetida: +${r.ptsDuplicate ?? 5}</span>
        ${r.ptsStopBonus ? `<span class="info-pts-chip">Bono STOP: +${r.ptsStopBonus}</span>` : ''}
        ${r.ptsEmpty ? `<span class="info-pts-chip">Vacía: ${r.ptsEmpty}</span>` : ''}
      </div>
      <div class="info-letters-header">🔤 LETRAS (${usedSet.size}/${allL.length} usadas)</div>
      <div class="info-letters-grid">
        ${allL
          .map((l) => {
            const isCur = l === room.currentLetter;
            const isUsed = usedSet.has(l);
            return `<span class="info-letter-chip${isCur ? ' current' : isUsed ? ' used' : ''}">${l}</span>`;
          })
          .join('')}
      </div>
    `;
  } else if (mode === 'players') {
    const maxP = room.maxPlayers || (room.isPublic ? 10 : 20);
    title.textContent = `👥 JUGADORES ${room.players.length}/${maxP}`;
    const sorted = [...room.players].sort((a, b) => b.score - a.score);
    const readySet = new Set(
      room.phase === 'voting'
        ? (room.votingReadyIds || [])
        : room.phase === 'results'
          ? (room.resultsReadyIds || [])
          : []
    );
    body.innerHTML = `<ul class="player-list">${sorted
      .map((p) => {
        const isReady = readySet.has(p.id);
        return `
        <li class="player-item">
          <div class="player-item-left">
            <span class="player-avatar-dot">${renderAvatarImg(p.avatarId, p.avatarVariant, 'avatar-sprite-sm')}</span>
            <span>${escapeHtml(p.name)}</span>
          </div>
          <div class="drawer-player-right">
            <span class="score-star-pill">⭐ ${p.score}</span>
            ${isReady ? '<span class="ready-check-badge" title="Listo">✓</span>' : ''}
          </div>
        </li>`;
      })
      .join('')}</ul>`;
  } else {
    title.textContent = '💬 Chat General';
    const msgs = room.chat || [];
    const reactions = ['😄', '😜', '😡', '🤩', '🥳', '😭', '😍', '🔥'];
    body.innerHTML = `
      <div class="chat-messages" id="drawer-chat-msgs">
        ${msgs.length ? msgs.map((m) => `<div class="chat-msg"><strong>${renderAvatarImg(m.avatarId, m.avatarVariant, 'avatar-sprite-xs')} ${escapeHtml(m.name)}:</strong>${escapeHtml(m.text)}</div>`).join('') : '<div class="muted-text-sm">Sin mensajes aún.</div>'}
      </div>
      <div class="chat-reactions-strip">
        ${reactions.map((em) => `<button type="button" class="chat-react-btn" data-react="${em}">${em}</button>`).join('')}
      </div>
      <form id="drawer-chat-form" class="chat-form" autocomplete="off">
        <input type="text" id="drawer-chat-input" maxlength="140" placeholder="Escribe en el chat…" />
        <button type="submit" class="btn-mini btn-mini-accent">Enviar</button>
      </form>
    `;
    const msgBox = $('drawer-chat-msgs');
    if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;
    body.querySelectorAll('.chat-react-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSound('tick');
        sendWS({ type: 'chat_message', text: btn.dataset.react });
      });
    });
    const f = $('drawer-chat-form');
    f?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('drawer-chat-input');
      const text = inp.value.trim();
      if (!text) return;
      sendWS({ type: 'chat_message', text });
      inp.value = '';
    });
  }
  openModal('modal-play-drawer');
}

export function initPlayDrawer() {
  document.querySelectorAll('[data-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playSound('tick');
      renderPlayDrawer(btn.dataset.drawer);
    });
  });
}
