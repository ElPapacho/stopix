// =========================================================
// STOPIX — Category-by-Category Anonymous Voting View
// =========================================================
import { state, $, normalizeText } from '../store.js';
import { playSound } from '../audio.js';
import { t, tCat } from '../i18nClient.js';
import { sendWS } from '../network.js';
import { openReportConfirmModal } from '../modals/reportModal.js';

export function updateVotingTimer(timeLeft, totalTime) {
  const barEl = $('vote-timer-bar-fill');
  const badgeEl = $('vote-timer-badge');
  if (!barEl || !badgeEl) return;
  const total = totalTime || 15;
  const left = Math.max(0, Number(timeLeft || 0));
  badgeEl.textContent = `${left}s`;
  const pct = Math.max(0, Math.min(100, (left / total) * 100));
  barEl.style.width = `${pct}%`;
  const isUrgent = left <= 4;
  const isWarn = !isUrgent && left <= 7;
  badgeEl.classList.toggle('urgent', isUrgent);
  barEl.classList.toggle('urgent', isUrgent);
  barEl.classList.toggle('warn', isWarn);
  if (left > 0 && left <= 3) playSound('tick');
}

export function renderVoting(animateStep = false) {
  const room = state.room;
  if (!room) return;
  const cats = room.rules.categories || [];
  const idx = Math.min(Math.max(0, room.votingIndex || 0), Math.max(0, cats.length - 1));
  const currentCat = cats[idx] || '';

  $('vote-letter').textContent = room.currentLetter;
  if ($('vote-round-chip')) {
    $('vote-round-chip').textContent = `🏁 ${t('round_word', 'Ronda')} ${room.currentRound} / ${room.rules.totalRounds}`;
  }
  if ($('vote-players-badge')) {
    $('vote-players-badge').textContent = room.players.length;
  }
  $('vote-category-title').textContent = tCat(currentCat).toUpperCase();
  $('vote-progress-sub').textContent = `VALIDA LAS RESPUESTAS ${idx + 1}/${cats.length}`;

  if (animateStep && $('vote-stage')) {
    const stage = $('vote-stage');
    stage.classList.remove('step-animate');
    void stage.offsetWidth;
    stage.classList.add('step-animate');
  }

  const readyIds = room.votingReadyIds || [];
  const iAmReady = readyIds.includes(state.playerId);
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected).length;
  const reportsEnabled = connectedHumans >= 4;
  const myBallot = (room.playerVotes && room.playerVotes[state.playerId]) || {};
  const reports = room.reports || {};
  const threshold = room.reportThreshold || 2;

  const grid = $('vote-pills-grid');
  grid.innerHTML = '';

  // Group identical answers so repeated words appear ONCE with ×N count and remain 100% anonymous
  const groupMap = new Map();
  room.players.forEach((p) => {
    const word = ((room.roundAnswers && room.roundAnswers[p.id] && room.roundAnswers[p.id][currentCat]) || '').trim();
    if (!word) return;
    const norm = normalizeText(word);
    if (!groupMap.has(norm)) {
      groupMap.set(norm, { displayWord: word, playerIds: [] });
    }
    groupMap.get(norm).playerIds.push(p.id);
  });
  const groups = Array.from(groupMap.values());

  if (groups.length === 0) {
    grid.innerHTML = '<p class="muted-text">Nadie escribió en este tema…</p>';
  } else {
    groups.forEach((grp, i) => {
      const firstId = grp.playerIds[0];
      const key = `${firstId}::${currentCat}`;
      const isValid =
        typeof myBallot[key] === 'boolean'
          ? myBallot[key]
          : room.votes && room.votes[key] !== false;

      const card = document.createElement('div');
      card.className = animateStep ? 'vote-pill-card is-entering' : 'vote-pill-card';
      if (animateStep) {
        card.style.animationDelay = `${i * 45}ms`;
      }

      const pillWrap = document.createElement('div');
      pillWrap.className = 'vote-pill-wrap';

      const pillBtn = document.createElement('button');
      pillBtn.type = 'button';
      pillBtn.className = `vote-word-pill ${isValid ? 'valid' : 'invalid'}${iAmReady ? ' locked' : ''}`;
      pillBtn.textContent = grp.displayWord;
      pillBtn.disabled = iAmReady;
      pillBtn.addEventListener('click', () => {
        if (iAmReady) return;
        playSound('tick');
        sendWS({ type: 'toggle_vote', targetIds: grp.playerIds, category: currentCat });
      });
      pillWrap.appendChild(pillBtn);

      if (grp.playerIds.length > 1) {
        const dupBadge = document.createElement('span');
        dupBadge.className = 'vote-dup-badge';
        dupBadge.textContent = `×${grp.playerIds.length}`;
        dupBadge.title = `${grp.playerIds.length} jugadores escribieron esta respuesta`;
        pillWrap.appendChild(dupBadge);
      }

      const statusRow = document.createElement('div');
      statusRow.className = 'vote-status-row';

      const statusTag = document.createElement('span');
      statusTag.className = `vote-status-tag ${isValid ? 'valid' : 'invalid'}${iAmReady ? ' locked' : ''}`;
      statusTag.textContent = isValid ? '¡VALIDADO!' : '¡INVÁLIDO!';
      statusRow.appendChild(statusTag);

      // Anonymous report button ONLY when 4+ human players are in the room
      const otherAuthorIds = grp.playerIds.filter((id) => id !== state.playerId);
      if (reportsEnabled && otherAuthorIds.length > 0) {
        const alreadyReported = otherAuthorIds.every((id) => (reports[id] || []).includes(state.playerId));
        const maxCount = Math.max(0, ...otherAuthorIds.map((id) => (reports[id] || []).length));
        const repBtn = document.createElement('button');
        repBtn.type = 'button';
        repBtn.className = `vote-report-btn${alreadyReported ? ' reported' : ''}`;
        repBtn.disabled = alreadyReported;
        repBtn.setAttribute('aria-label', 'Reportar respuesta inapropiada');
        repBtn.title = alreadyReported
          ? 'Ya reportaste esta respuesta'
          : `Reportar respuesta inapropiada (${maxCount}/${threshold})`;
        repBtn.textContent = maxCount > 0 ? `🚩 ${maxCount}/${threshold}` : '🚩';
        repBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (alreadyReported) return;
          openReportConfirmModal({
            targetIds: otherAuthorIds,
            source: 'voting',
            btnEl: repBtn
          });
        });
        statusRow.appendChild(repBtn);
      }

      card.appendChild(pillWrap);
      card.appendChild(statusRow);
      grid.appendChild(card);
    });
  }

  const confirmBtn = $('btn-confirm-vote');
  const confirmLabel = $('vote-confirm-label');
  const hintEl = $('vote-status-hint');
  if (confirmBtn && confirmLabel) {
    confirmBtn.disabled = iAmReady;
    confirmBtn.classList.toggle('vote-locked', iAmReady);
    confirmLabel.textContent = iAmReady
      ? `ESPERANDO (${readyIds.length}/${Math.max(1, connectedHumans)})`
      : 'VALIDAR';
  }
  if (hintEl) {
    hintEl.textContent = iAmReady
      ? 'Voto enviado. Esperando a los demás jugadores…'
      : reportsEnabled
        ? 'Toca una respuesta para invalidarla · 🚩 para reportar'
        : 'Toca una respuesta para marcarla válida o inválida';
  }

  updateVotingTimer(room.votingTimeLeft, room.votingDuration || 15);
}

export function initVotingView() {
  $('btn-confirm-vote')?.addEventListener('click', () => {
    playSound('tick');
    sendWS({ type: 'confirm_category_vote' });
  });
}
