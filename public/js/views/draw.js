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
import { openReportConfirmModal } from '../modals/reportModal.js';

const INK_COLOR = '#0F172A';

let canvas = null;
let ctx = null;
let isDrawing = false;
let currentColor = INK_COLOR;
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
  ctx.strokeStyle = stroke.erase ? getCanvasBgColor() : INK_COLOR;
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

function formatDrawTime(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }
  return `${s}s`;
}

let lastDrawCountdownSec = null;

export function updateDrawTimer(timeLeft, totalTime) {
  const timerEl = $('draw-timer');
  const barEl = $('draw-timer-bar-fill');
  if (!timerEl || !barEl) return;
  const total = totalTime || 90;
  const left = Math.max(0, Math.round(Number(timeLeft || 0)));
  timerEl.textContent = formatDrawTime(left);
  const pct = Math.max(0, Math.min(100, (left / total) * 100));
  barEl.style.width = `${pct}%`;
  const isUrgent = left <= 10;
  const isWarn = !isUrgent && (left <= 30 || pct <= 40);
  const isOk = !isUrgent && !isWarn;
  timerEl.classList.toggle('ok', isOk);
  timerEl.classList.toggle('warn', isWarn);
  timerEl.classList.toggle('urgent', isUrgent);
  barEl.classList.toggle('ok', isOk);
  barEl.classList.toggle('warn', isWarn);
  barEl.classList.toggle('urgent', isUrgent);
  if (left > 0 && left <= 10) {
    if (lastDrawCountdownSec !== left) {
      lastDrawCountdownSec = left;
      playSound(left <= 3 ? 'countdown_urgent' : 'countdown');
    }
  } else {
    lastDrawCountdownSec = null;
  }
}

export function renderDrawGuesses() {
  const box = $('draw-guesses-list');
  const ds = state.room && state.room.draw;
  if (!box || !ds) return;
  const logs = (ds.guessesLog || []).filter((m) => m.type === 'correct' || m.type === 'hint' || !state.mutedPlayerIds.has(m.playerId));
  if (!logs.length) {
    box.innerHTML = `<div class="muted-text-sm">${escapeHtml(t('draw_guess_empty', 'Escribe tus intentos para adivinar el dibujo…'))}</div>`;
    return;
  }
  box.innerHTML = logs
    .map((m) => {
      if (m.type === 'hint') {
        return `<div class="draw-guess-item is-hint">
          <strong>💡 ${escapeHtml(t('draw_cat_hint_badge', 'Pista (30s)'))}:</strong>
          <span>${escapeHtml(t('draw_cat_hint_label', 'Categoría'))}: <strong>${escapeHtml(tCat(m.category))}</strong></span>
        </div>`;
      }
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
            <button type="button" class="chat-mod-btn is-report" data-report-pid="${escapeHtml(m.playerId)}" data-report-name="${escapeHtml(m.name)}" title="${escapeHtml(t('chat_report', 'Reportar'))}">🚩</button>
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
      openReportConfirmModal({
        targetId: pid,
        targetName: btn.dataset.reportName || '',
        source: 'chat',
        btnEl: btn
      });
    });
  });
  box.scrollTop = box.scrollHeight;
}

export function appendDrawGuessEntry(entry) {
  if (!state.room || !state.room.draw) return;
  state.room.draw.guessesLog = state.room.draw.guessesLog || [];
  if (entry && !state.room.draw.guessesLog.some((x) => x.id === entry.id)) {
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
  if ($('draw-round-badge')) $('draw-round-badge').textContent = `🏁 ${t('round_word', 'Ronda')} ${room.currentRound} / ${room.effectiveTotalRounds || room.rules.totalRounds}`;
  const catPill = $('draw-category-pill');
  if (catPill) {
    const hasCat = Boolean(ds.category);
    catPill.classList.toggle('hidden', !hasCat);
    const isHintReveal = Boolean(hasCat && ds.categoryHintRevealed && !drawer && !room.rules?.showDrawCategory);
    catPill.classList.toggle('is-hint-revealed', isHintReveal);
    if (hasCat) {
      catPill.textContent = isHintReveal ? `💡 ${tCat(ds.category)}` : `🎯 ${tCat(ds.category)}`;
    }
  }

  const wordBanner = $('draw-word-banner');
  if (wordBanner) {
    if (isPick) {
      wordBanner.textContent = drawer
        ? `${t('draw_pick_prompt', 'Elige qué dibujar')} (${ds.pickTimeLeft ?? 60}s)`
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
      if ($('draw-pick-timer')) $('draw-pick-timer').textContent = `${ds.pickTimeLeft ?? 60}s`;
      if ($('draw-pick-meta')) {
        $('draw-pick-meta').textContent = `${t('draw_letter_label', 'Letra')} ${room.currentLetter}${ds.category ? ` · ${tCat(ds.category)}` : ''}`;
      }
      const suggWrap = $('draw-suggestions-list');
      if (suggWrap) {
        const rerollsLeft = typeof ds.rerollsLeft === 'number' ? ds.rerollsLeft : 0;
        const sig = `${room.currentRound}|${room.currentLetter}|${rerollsLeft}|${(ds.suggestions || []).join(',')}`;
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
          if (rerollsLeft > 0) {
            const rerollBtn = document.createElement('button');
            rerollBtn.type = 'button';
            rerollBtn.className = 'draw-reroll-btn';
            rerollBtn.textContent = `🔄 ${t('draw_reroll_words', 'Otras palabras')} (${rerollsLeft})`;
            rerollBtn.addEventListener('click', () => {
              playSound('tick');
              rerollBtn.disabled = true;
              sendWS({ type: 'draw_reroll_words' });
            });
            suggWrap.appendChild(rerollBtn);
          }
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
        const catChunk = ds.category ? ` · 🎯 ${tCat(ds.category)}` : '';
        $('draw-waiter-sub').textContent = `${t('draw_letter_label', 'Letra')} ${room.currentLetter}${catChunk} · ${ds.pickTimeLeft ?? 60}s`;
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

  updateDrawTimer(room.timeLeft, room.rules.roundTime || 90);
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

  // Brush sizes (monochrome black ink)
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
  const guessInp = $('draw-guess-input');
  const setKbdOpen = (open) => {
    document.body.classList.toggle('kbd-open', open);
    if (state.room && state.room.phase === 'drawing') {
      requestAnimationFrame(() => {
        resizeCanvas();
        if (open) window.scrollTo({ top: 0, behavior: 'instant' });
      });
    }
  };

  guessInp?.addEventListener('focus', () => setKbdOpen(true));
  guessInp?.addEventListener('blur', () => {
    setTimeout(() => {
      if (document.activeElement !== guessInp) setKbdOpen(false);
    }, 120);
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      const kbdVisible = window.visualViewport.height < window.innerHeight * 0.78;
      if (document.activeElement === guessInp || !kbdVisible) {
        setKbdOpen(kbdVisible && document.activeElement === guessInp);
      }
      if (state.room && state.room.phase === 'drawing') {
        requestAnimationFrame(resizeCanvas);
      }
    });
  }

  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      if (state.room && state.room.phase === 'drawing') resizeCanvas();
    }, 180);
  });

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
