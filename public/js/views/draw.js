// =========================================================
// STOPIX — Draw & Guess View (public/js/views/draw.js)
// Word-pick panel (3 suggestions + custom word) + Touch/Mouse Canvas
// + Live stroke sync + Guesses chat & progressive points feedback
// =========================================================
import { state, $, escapeHtml } from '../store.js';
import { playSound } from '../audio.js';
import { renderAvatarImg } from '../avatarSprites.js';
import { showToast } from '../ui.js';
import { t, tCat } from '../i18nClient.js';
import { sendWS } from '../network.js';

const PALETTE = [
  '#0F172A', '#FFFFFF', '#EF4444', '#F59E0B', '#FACC15',
  '#10B981', '#0EA5E9', '#6366F1', '#EC4899', '#92400E'
];

let canvas = null;
let ctx = null;
let isDrawing = false;
let currentColor = '#0F172A';
let currentSize = 6;
let isEraser = false;
let lastPt = null;
let currentStrokeId = null;
let localStrokes = [];

function isMeDrawer() {
  return Boolean(state.room && state.room.draw && state.room.draw.drawerId === state.playerId);
}

function getCanvasBgColor() {
  return '#FFFFFF';
}

function resizeCanvas() {
  if (!canvas || !ctx) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  redrawAllStrokes();
}

function drawSegment(stroke) {
  if (!canvas || !ctx || !stroke) return;
  const w = canvas.width;
  const h = canvas.height;
  const scale = Math.max(1, w / 420);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.erase ? getCanvasBgColor() : stroke.color;
  ctx.lineWidth = (stroke.erase ? stroke.size * 2.2 : stroke.size) * scale;
  ctx.beginPath();
  ctx.moveTo(stroke.x0 * w, stroke.y0 * h);
  ctx.lineTo(stroke.x1 * w, stroke.y1 * h);
  ctx.stroke();
  ctx.restore();
}

export function clearDrawCanvas(resetHistory = true) {
  if (resetHistory) localStrokes = [];
  if (!canvas || !ctx) return;
  ctx.save();
  ctx.fillStyle = getCanvasBgColor();
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

export function redrawAllStrokes() {
  clearDrawCanvas(false);
  for (const s of localStrokes) {
    drawSegment(s);
  }
}

export function applyRemoteStroke(stroke) {
  if (!stroke) return;
  localStrokes.push(stroke);
  drawSegment(stroke);
}

export function syncAllStrokes(strokes) {
  localStrokes = Array.isArray(strokes) ? [...strokes] : [];
  redrawAllStrokes();
}

export function updateDrawTimer(timeLeft, totalTime) {
  const timerEl = $('draw-timer');
  const barEl = $('draw-timer-bar-fill');
  if (!timerEl || !barEl) return;
  const total = totalTime || 60;
  const left = Math.max(0, Number(timeLeft || 0));
  timerEl.textContent = `${left}s`;
  const pct = Math.max(0, Math.min(100, (left / total) * 100));
  barEl.style.width = `${pct}%`;
  const isUrgent = left <= 10;
  const isWarn = !isUrgent && pct <= 40;
  timerEl.classList.toggle('urgent', isUrgent);
  barEl.classList.toggle('urgent', isUrgent);
  barEl.classList.toggle('warn', isWarn);
  if (left > 0 && left <= 5) playSound('tick');
}

export function renderDrawGuesses() {
  const box = $('draw-guesses-list');
  const ds = state.room && state.room.draw;
  if (!box || !ds) return;
  const logs = (ds.guessesLog || []).filter((m) => m.type === 'correct' || !state.mutedPlayerIds.has(m.playerId));
  if (!logs.length) {
    box.innerHTML = `<div class="muted-text-sm">${escapeHtml(t('draw_guess_empty', 'Escribe tus intentos para adivinar el dibujo…'))}</div>`;
    return;
  }
  box.innerHTML = logs
    .map((m) => {
      if (m.type === 'correct') {
        const medal = m.order === 1 ? '🥇' : m.order === 2 ? '🥈' : m.order === 3 ? '🥉' : '✅';
        return `<div class="draw-guess-item is-correct">
          <strong>${medal} ${escapeHtml(m.name)}</strong>
          <span>${escapeHtml(t('draw_guessed_word', '¡Adivinó!'))} +${m.pts} pts</span>
        </div>`;
      }
      const isOther = m.playerId && m.playerId !== state.playerId;
      const actions = isOther
        ? `<span class="chat-msg-actions">
            <button type="button" class="chat-mod-btn" data-mute-pid="${escapeHtml(m.playerId)}" data-mute-name="${escapeHtml(m.name)}" title="${escapeHtml(t('chat_mute', 'Silenciar'))}">🔇</button>
            <button type="button" class="chat-mod-btn is-report" data-report-pid="${escapeHtml(m.playerId)}" title="${escapeHtml(t('chat_report', 'Reportar'))}">🚩</button>
          </span>`
        : '';
      return `<div class="draw-guess-item">
        <span class="chat-msg-body"><strong>${renderAvatarImg(m.avatarId, m.avatarVariant, 'avatar-sprite-xs')} ${escapeHtml(m.name)}:</strong> <span>${escapeHtml(m.text)}</span></span>${actions}
      </div>`;
    })
    .join('');

  box.querySelectorAll('[data-mute-pid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.mutePid;
      if (!pid) return;
      state.mutedPlayerIds.add(pid);
      playSound('tick');
      showToast(`🔇 ${btn.dataset.muteName || ''} ${t('chat_muted_toast', 'silenciado')}`);
      renderDrawGuesses();
    });
  });
  box.querySelectorAll('[data-report-pid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.reportPid;
      if (!pid) return;
      playSound('tick');
      sendWS({ type: 'report_player', targetId: pid, source: 'chat' });
    });
  });
  box.scrollTop = box.scrollHeight;
}

export function appendDrawGuessEntry(entry) {
  if (!state.room || !state.room.draw || !entry) return;
  state.room.draw.guessesLog = state.room.draw.guessesLog || [];
  if (!state.room.draw.guessesLog.some((x) => x.id === entry.id)) {
    state.room.draw.guessesLog.push(entry);
  }
  renderDrawGuesses();
}

export function renderDrawScreen(resetCanvas = false) {
  const room = state.room;
  if (!room || !room.draw) return;
  const ds = room.draw;
  const drawer = isMeDrawer();
  const isPick = room.phase === 'draw_pick';
  const iGuessed = (ds.guessedIds || []).includes(state.playerId);

  if ($('draw-letter')) $('draw-letter').textContent = room.currentLetter || '?';
  if ($('draw-round-badge')) $('draw-round-badge').textContent = `R${room.currentRound}/${room.effectiveTotalRounds || room.rules.totalRounds}`;
  if ($('draw-category-pill')) $('draw-category-pill').textContent = `🎯 ${tCat(ds.category || '')}`;

  const wordBanner = $('draw-word-banner');
  if (wordBanner) {
    if (isPick) {
      wordBanner.textContent = drawer
        ? `${t('draw_pick_prompt', 'Elige qué dibujar')} (${ds.pickTimeLeft ?? 12}s)`
        : `🎨 ${ds.drawerName} ${t('draw_is_picking', 'está eligiendo palabra…')}`;
      wordBanner.classList.remove('is-secret', 'is-guessed');
    } else if (drawer) {
      wordBanner.textContent = `✏️ ${ds.secretWord || ''}`;
      wordBanner.classList.add('is-secret');
      wordBanner.classList.remove('is-guessed');
    } else if (iGuessed) {
      wordBanner.textContent = `✅ ${t('draw_you_guessed', '¡Ya adivinaste! Esperando a los demás…')}`;
      wordBanner.classList.add('is-guessed');
      wordBanner.classList.remove('is-secret');
    } else {
      wordBanner.textContent = ds.maskedHint || `${room.currentLetter} _ _ _`;
      wordBanner.classList.remove('is-secret', 'is-guessed');
    }
  }

  // Toggle Pick Panel vs Active Canvas Stage
  const pickStage = $('draw-pick-stage');
  const activeStage = $('draw-active-stage');
  if (pickStage) pickStage.classList.toggle('hidden', !isPick);
  if (activeStage) activeStage.classList.toggle('hidden', isPick);

  if (isPick) {
    const pickerBox = $('draw-picker-controls');
    const waiterBox = $('draw-waiter-box');
    if (pickerBox) pickerBox.classList.toggle('hidden', !drawer);
    if (waiterBox) waiterBox.classList.toggle('hidden', drawer);

    if (drawer) {
      if ($('draw-pick-timer')) $('draw-pick-timer').textContent = `${ds.pickTimeLeft ?? 12}s`;
      if ($('draw-pick-meta')) {
        $('draw-pick-meta').textContent = `${t('draw_letter_label', 'Letra')} ${room.currentLetter} · ${tCat(ds.category || '')}`;
      }
      const suggWrap = $('draw-suggestions-list');
      if (suggWrap) {
        const sig = `${room.currentRound}|${room.currentLetter}|${(ds.suggestions || []).join(',')}`;
        if (suggWrap.dataset.sig !== sig) {
          suggWrap.dataset.sig = sig;
          suggWrap.innerHTML = '';
          (ds.suggestions || []).forEach((word) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'draw-sugg-btn';
            btn.textContent = word;
            btn.addEventListener('click', () => {
              playSound('tick');
              sendWS({ type: 'draw_pick_word', word });
            });
            suggWrap.appendChild(btn);
          });
        }
      }
      const customInp = $('draw-custom-word-input');
      if (customInp) {
        customInp.placeholder = `${room.currentLetter}…`;
      }
    } else {
      if ($('draw-waiter-title')) {
        $('draw-waiter-title').textContent = `🎨 ${ds.drawerName} ${t('draw_is_picking', 'está eligiendo palabra…')}`;
      }
      if ($('draw-waiter-sub')) {
        $('draw-waiter-sub').textContent = `${t('draw_letter_label', 'Letra')} ${room.currentLetter} · 🎯 ${tCat(ds.category || '')} · ${ds.pickTimeLeft ?? 12}s`;
      }
    }
    return;
  }

  // Active Drawing Phase
  const toolsBar = $('draw-tools-bar');
  const guessForm = $('draw-guess-form');
  if (toolsBar) toolsBar.classList.toggle('hidden', !drawer);
  if (guessForm) guessForm.classList.toggle('hidden', drawer);

  const guessInp = $('draw-guess-input');
  if (guessInp) {
    guessInp.disabled = drawer || iGuessed;
    guessInp.placeholder = iGuessed
      ? t('draw_already_guessed_ph', '¡Ya adivinaste! Espera a los demás…')
      : `${t('draw_guess_placeholder', 'Adivina la palabra')} (${room.currentLetter}…)`;
  }

  if (resetCanvas) {
    localStrokes = [];
  }
  requestAnimationFrame(() => {
    resizeCanvas();
  });

  updateDrawTimer(room.timeLeft, room.rules.roundTime || 60);
  renderDrawGuesses();
}

function getNormPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
  };
}

function emitAndDraw(x0, y0, x1, y1, seq) {
  const stroke = {
    id: currentStrokeId,
    color: currentColor,
    size: currentSize,
    erase: isEraser,
    x0, y0, x1, y1,
    seq
  };
  localStrokes.push(stroke);
  drawSegment(stroke);
  sendWS({ type: 'draw_stroke', stroke });
}

export function initDrawView() {
  canvas = $('draw-canvas');
  if (canvas) {
    ctx = canvas.getContext('2d');
    window.addEventListener('resize', () => {
      if (state.room && state.room.phase === 'drawing') resizeCanvas();
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (!isMeDrawer() || state.room?.phase !== 'drawing') return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      isDrawing = true;
      currentStrokeId = 's_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
      const pt = getNormPoint(e);
      lastPt = pt;
      emitAndDraw(pt.x, pt.y, pt.x + 0.001, pt.y + 0.001, false);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!isDrawing || !isMeDrawer() || !lastPt) return;
      e.preventDefault();
      const pt = getNormPoint(e);
      const dist = Math.hypot(pt.x - lastPt.x, pt.y - lastPt.y);
      if (dist < 0.003) return;
      emitAndDraw(lastPt.x, lastPt.y, pt.x, pt.y, true);
      lastPt = pt;
    });

    const endStroke = () => {
      isDrawing = false;
      lastPt = null;
    };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
  }

  // Render color palette buttons
  const palEl = $('draw-palette');
  if (palEl) {
    palEl.innerHTML = '';
    PALETTE.forEach((hex, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `draw-color-btn ${idx === 0 ? 'active' : ''}`;
      btn.style.backgroundColor = hex;
      btn.setAttribute('aria-label', hex);
      btn.addEventListener('click', () => {
        isEraser = false;
        currentColor = hex;
        palEl.querySelectorAll('.draw-color-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        $('btn-draw-eraser')?.classList.remove('active');
      });
      palEl.appendChild(btn);
    });
  }

  // Brush sizes
  document.querySelectorAll('[data-brush-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentSize = Number(btn.dataset.brushSize) || 6;
      isEraser = false;
      document.querySelectorAll('[data-brush-size]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      $('btn-draw-eraser')?.classList.remove('active');
    });
  });

  $('btn-draw-eraser')?.addEventListener('click', () => {
    isEraser = !isEraser;
    $('btn-draw-eraser')?.classList.toggle('active', isEraser);
  });

  $('btn-draw-undo')?.addEventListener('click', () => {
    if (!isMeDrawer()) return;
    playSound('tick');
    sendWS({ type: 'draw_undo' });
  });

  $('btn-draw-clear')?.addEventListener('click', () => {
    if (!isMeDrawer()) return;
    playSound('tick');
    clearDrawCanvas(true);
    sendWS({ type: 'draw_clear' });
  });

  // Custom word pick submit
  $('draw-custom-word-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('draw-custom-word-input');
    const word = (inp?.value || '').trim();
    if (!word) return;
    playSound('tick');
    sendWS({ type: 'draw_pick_word', word });
    if (inp) inp.value = '';
  });

  // Guess submit
  $('draw-guess-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('draw-guess-input');
    const text = (inp?.value || '').trim();
    if (!text) return;
    sendWS({ type: 'draw_guess', text });
    if (inp) inp.value = '';
  });
}

export function showCloseGuessToast(guess) {
  showToast(`🔥 "${guess}" — ${t('draw_very_close', '¡Muy cerca!')}`);
}
