// =========================================================
// STOPIX — Round Ranking View & Final Podium View (With Ties + Share)
// =========================================================
import { state, $, escapeHtml, isHost } from '../store.js';
import { playSound } from '../audio.js';
import { renderAvatarImg } from '../avatarSprites.js';
import { shareTextOrCopy } from '../ui.js';
import { t, tCat } from '../i18nClient.js';
import { sendWS, leaveCurrentRoom } from '../network.js';

export function updateResultsTimer(timeLeft, totalTime) {
  const barEl = $('results-timer-bar-fill');
  const badgeEl = $('results-timer-badge');
  if (!barEl || !badgeEl) return;
  const total = totalTime || 12;
  const left = Math.max(0, Number(timeLeft || 0));
  badgeEl.textContent = `${left}s`;
  const pct = Math.max(0, Math.min(100, (left / total) * 100));
  barEl.style.width = `${pct}%`;
  const isUrgent = left <= 3;
  badgeEl.classList.toggle('urgent', isUrgent);
  barEl.classList.toggle('urgent', isUrgent);
  barEl.classList.toggle('warn', !isUrgent);
}

export function renderResults() {
  const room = state.room;
  if (!room) return;
  $('results-title').textContent = `RANKING DE LA RONDA ${room.currentRound}/${room.effectiveTotalRounds || room.rules.totalRounds}`;
  const stopper = room.players.find((p) => p.id === room.stoppedBy);
  if (room.gameMode === 'draw' && room.lastRevealedWord) {
    $('results-subtitle').textContent = `Letra ${room.currentLetter} · 🎨 ${t('draw_word_was', 'La palabra era')}: ${room.lastRevealedWord.toUpperCase()}`;
  } else {
    $('results-subtitle').textContent = stopper
      ? `Letra ${room.currentLetter} · ${stopper.name} presionó STOP`
      : `Letra ${room.currentLetter} · Tiempo terminado`;
  }

  const roundRanked = [...room.players].sort((a, b) => {
    const ra = (room.roundScores && room.roundScores[a.id]?.total) || 0;
    const rb = (room.roundScores && room.roundScores[b.id]?.total) || 0;
    if (rb !== ra) return rb - ra;
    return b.score - a.score;
  });

  const rankList = $('round-ranking-list');
  if (rankList) {
    rankList.innerHTML = '';
    let lastRoundPts = null;
    let lastPos = 1;
    roundRanked.forEach((p, idx) => {
      const rs = (room.roundScores && room.roundScores[p.id]) || { total: 0 };
      const gainVal = Number(rs.total || 0);
      const pos = lastRoundPts !== null && gainVal === lastRoundPts ? lastPos : idx + 1;
      lastRoundPts = gainVal;
      lastPos = pos;
      const gainText = gainVal > 0 ? `+${gainVal} ronda` : `${gainVal} ronda`;
      const li = document.createElement('li');
      li.className = `ranking-row${pos <= 3 ? ` rank-${pos}` : ''}`;
      li.style.animationDelay = `${idx * 45}ms`;
      li.innerHTML = `
        <div class="ranking-row-left">
          <span class="rank-num-circle${pos <= 3 ? ` r${pos}` : ''}">${pos}</span>
          <span class="player-avatar-dot">${renderAvatarImg(p.avatarId, p.avatarVariant, 'avatar-sprite-sm')}</span>
          <div class="ranking-player-info">
            <span class="ranking-player-name">${escapeHtml(p.name)}</span>
            <span class="ranking-player-sub">Ronda ${room.currentRound}</span>
          </div>
        </div>
        <div class="ranking-scores-col">
          <span class="round-gain-pill${gainVal <= 0 ? ' zero' : ''}" style="animation-delay:${180 + idx * 90}ms">${gainText}</span>
          <span class="ranking-total-pill" title="Total acumulado en la partida">⭐ ${p.score}</span>
        </div>
      `;
      rankList.appendChild(li);
    });
  }

  const wrap = $('results-table-wrap');
  if (wrap) {
    let html = '<table class="score-table"><thead><tr><th>Jugador</th>';
    room.rules.categories.forEach((c) => (html += `<th>${escapeHtml(tCat(c))}</th>`));
    html += '<th>Ronda</th></tr></thead><tbody>';

    roundRanked.forEach((p) => {
      const rs = (room.roundScores && room.roundScores[p.id]) || { total: 0, byCategory: {} };
      html += `<tr><td><strong class="player-inline">${renderAvatarImg(p.avatarId, p.avatarVariant, 'avatar-sprite-xs')} ${escapeHtml(p.name)}</strong></td>`;
      room.rules.categories.forEach((cat) => {
        const item = (rs.byCategory && rs.byCategory[cat]) || { word: '', pts: 0, status: 'empty' };
        const label = item.word ? `${escapeHtml(item.word)} (${item.pts > 0 ? '+' + item.pts : item.pts})` : `— (${item.pts})`;
        html += `<td><span class="word-pill ${item.status}">${label}</span></td>`;
      });
      const bonusTxt = rs.stopBonus ? ` (+${rs.stopBonus} STOP)` : '';
      html += `<td><strong>${rs.total} pts</strong>${bonusTxt ? `<br><small class="muted-text-sm">${bonusTxt}</small>` : ''}</td></tr>`;
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;
  }

  const readyIds = room.resultsReadyIds || [];
  const iAmReady = readyIds.includes(state.playerId);
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected).length;
  const isLast = room.currentRound >= room.rules.totalRounds;
  const readyBtn = $('btn-ready-next');
  const readyLabel = $('results-ready-label');
  const readyHint = $('results-ready-hint');

  if (readyBtn && readyLabel) {
    readyBtn.disabled = iAmReady;
    readyBtn.classList.toggle('vote-locked', iAmReady);
    readyLabel.textContent = iAmReady
      ? `LISTO (${readyIds.length}/${Math.max(1, connectedHumans)})`
      : isLast
        ? 'VER PODIO FINAL'
        : 'TODO LISTO';
  }
  if (readyHint) {
    readyHint.textContent = iAmReady
      ? 'Esperando a los demás jugadores…'
      : isLast
        ? '¡Última ronda completada! Pulsa para ver el podio'
        : 'Pulsa cuando estés listo para la siguiente ronda';
  }

  updateResultsTimer(room.resultsTimeLeft, room.resultsDuration || 12);
}

export function renderGameOver() {
  const sorted = [...state.room.players].sort((a, b) => b.score - a.score);
  const ranked = [];
  sorted.forEach((p, idx) => {
    const place = idx > 0 && p.score === sorted[idx - 1].score ? ranked[idx - 1].place : idx + 1;
    ranked.push({ player: p, place });
  });

  const winnersCount = ranked.filter((r) => r.place === 1).length;
  const stage = $('podium-stage');
  const restWrap = $('podium-rest-wrap');
  const restList = $('podium-rest-list');

  stage?.parentElement?.querySelector('.podium-tie-badge')?.remove();
  if (winnersCount > 1 && stage) {
    const tieBadge = document.createElement('span');
    tieBadge.className = 'podium-tie-badge';
    tieBadge.textContent = `🤝 ¡EMPATE EN EL 1° LUGAR! (${winnersCount} ganadores)`;
    stage.parentElement.insertBefore(tieBadge, stage);
  }

  if (stage) {
    stage.innerHTML = '';
    const order = [];
    if (ranked[1]) order.push(ranked[1]);
    if (ranked[0]) order.push(ranked[0]);
    if (ranked[2]) order.push(ranked[2]);

    order.forEach(({ player: p, place }, i) => {
      const col = document.createElement('div');
      const visualPlace = Math.min(3, place);
      col.className = `podium-col place-${visualPlace}`;
      col.style.animationDelay = `${i * 90}ms`;
      col.innerHTML = `
        ${place === 1 ? '<span class="podium-crown">👑</span>' : ''}
        <div class="podium-avatar-ring">${renderAvatarImg(p.avatarId, p.avatarVariant, 'avatar-sprite-card')}</div>
        <span class="podium-name">${escapeHtml(p.name)}</span>
        <span class="podium-pts">⭐ ${p.score} pts</span>
        <div class="podium-block">${place}</div>
      `;
      stage.appendChild(col);
    });
  }

  const rest = ranked.slice(3);
  if (restWrap && restList) {
    restWrap.classList.toggle('hidden', rest.length === 0);
    restList.innerHTML = '';
    rest.forEach(({ player: p, place }) => {
      const li = document.createElement('li');
      li.className = `ranking-row${place === 1 ? ' rank-1' : ''}`;
      li.innerHTML = `
        <div class="ranking-row-left">
          <span class="rank-num-circle${place <= 3 ? ` r${place}` : ''}">${place}</span>
          <span class="player-avatar-dot">${renderAvatarImg(p.avatarId, p.avatarVariant, 'avatar-sprite-sm')}</span>
          <span class="ranking-player-name">${place === 1 ? '👑 ' : ''}${escapeHtml(p.name)}</span>
        </div>
        <span class="score-star-pill">⭐ ${p.score}</span>
      `;
      restList.appendChild(li);
    });
  }

  $('btn-play-again')?.classList.toggle('hidden', !isHost());
}

export function initResultsViews() {
  $('btn-ready-next')?.addEventListener('click', () => {
    playSound('tick');
    sendWS({ type: 'ready_next_round' });
  });
  $('btn-play-again')?.addEventListener('click', () => sendWS({ type: 'play_again' }));
  $('btn-back-home')?.addEventListener('click', leaveCurrentRoom);

  $('btn-share-podium')?.addEventListener('click', () => {
    playSound('tick');
    if (!state.room) return;
    const sorted = [...state.room.players].sort((a, b) => b.score - a.score);
    const medals = ['🥇', '🥈', '🥉'];
    const lines = sorted.slice(0, 5).map((p, idx) => {
      const icon = medals[idx] || `${idx + 1}°`;
      return `${icon} ${p.name} — ${p.score} pts`;
    });
    const text = `🏆 ¡Resultados en STOPIX!\n${lines.join('\n')}\n¿Me ganas la próxima? Juega gratis aquí:`;
    shareTextOrCopy('Resultados STOPIX', text);
  });
}
