// =========================================================
// STOPIX — Active Play Board View & Hexagon Letter Roulette
// =========================================================
import { state, $, escapeHtml, startsWithLetter } from '../store.js';
import { playSound } from '../audio.js';
import { t, tCat } from '../i18nClient.js';
import { sendWS } from '../network.js';

let letterRevealToken = 0;
let letterRevealTimers = [];

export function cancelLetterReveal() {
  letterRevealToken += 1;
  letterRevealTimers.forEach((id) => clearTimeout(id));
  letterRevealTimers = [];
}

let lastPlayCountdownSec = null;

export function updateTimerDisplay(timeLeft, totalTime) {
  const timerEl = $('play-timer');
  const barEl = $('timer-bar-fill');
  if (!timerEl || !barEl) return;
  if (!totalTime || totalTime <= 0) {
    lastPlayCountdownSec = null;
    timerEl.textContent = '∞';
    timerEl.classList.remove('ok', 'warn', 'urgent');
    barEl.style.width = '100%';
    barEl.classList.remove('ok', 'warn', 'urgent');
    return;
  }
  const left = Math.max(0, Math.round(Number(timeLeft || 0)));
  timerEl.textContent = `${left}s`;
  const pct = Math.max(0, Math.min(100, (left / totalTime) * 100));
  barEl.style.width = `${pct}%`;
  const isUrgent = left <= 10;
  const isWarn = !isUrgent && pct <= 40;
  const isOk = !isUrgent && !isWarn;
  timerEl.classList.toggle('ok', isOk);
  timerEl.classList.toggle('warn', isWarn);
  timerEl.classList.toggle('urgent', isUrgent);
  barEl.classList.toggle('ok', isOk);
  barEl.classList.toggle('warn', isWarn);
  barEl.classList.toggle('urgent', isUrgent);
  if (left > 0 && left <= 10) {
    if (lastPlayCountdownSec !== left) {
      lastPlayCountdownSec = left;
      playSound(left <= 3 ? 'countdown_urgent' : 'countdown');
    }
  } else {
    lastPlayCountdownSec = null;
  }
}

export function updateStopButtonState() {
  const room = state.room;
  if (!room) return;
  const total = room.rules.categories.length;
  const filled = Object.values(state.answers).filter((v) => v && v.trim().length > 0).length;

  let required = 0;
  if (room.rules.minToStop === 'half') required = Math.ceil(total / 2);
  else if (room.rules.minToStop === 'all') required = total;

  const btn = $('btn-stop');
  const hint = $('stop-requirement-hint');
  if (!btn || !hint) return;

  if (required === 0) {
    hint.textContent = `Modo libre (${filled}/${total} llenas)`;
    btn.disabled = false;
  } else {
    const ok = filled >= required;
    hint.textContent = ok
      ? `¡Listo para gritar STOP! (${filled}/${required})`
      : `Llena al menos ${required} temas (${filled}/${required})`;
    btn.disabled = !ok;
  }
}

export function renderPlayScreen(withRoulette = false) {
  const room = state.room;
  if (!room) return;
  const badge = $('letter-octagon-badge');
  if (badge) {
    badge.style.animation = 'none';
    void badge.offsetWidth;
    badge.style.animation = '';
  }
  $('play-letter').textContent = room.currentLetter;
  $('play-round-badge').textContent = `🏁 ${t('round_word', 'Ronda')} ${room.currentRound} / ${room.rules.totalRounds}`;
  updateTimerDisplay(room.timeLeft, room.rules.roundTime);

  const form = $('answers-form');
  form.onsubmit = (e) => e.preventDefault();
  form.innerHTML = '';

  const totalCats = room.rules.categories.length;
  room.rules.categories.forEach((cat, idx) => {
    const card = document.createElement('div');
    card.className = 'answer-card';
    const inputId = `ans-input-${idx}`;
    const existingVal = String(state.answers[cat] || '');
    const hintKey = idx === totalCats - 1 ? 'done' : 'next';
    card.innerHTML = `
      <div class="answer-card-head">
        <label for="${inputId}">${escapeHtml(tCat(cat))}</label>
        <span class="answer-status-dot" aria-hidden="true"></span>
      </div>
      <div class="answer-input-wrap">
        <span class="answer-letter-tag" aria-hidden="true">${escapeHtml(room.currentLetter)}</span>
        <input type="text" id="${inputId}" enterkeyhint="${hintKey}" placeholder="${escapeHtml(room.currentLetter)}…" value="${escapeHtml(existingVal)}" />
      </div>
    `;
    const applyCardValidation = (raw) => {
      const val = raw.trim();
      card.classList.remove('valid-card', 'mismatch-card');
      if (val.length > 0) {
        card.classList.add(startsWithLetter(val, room.currentLetter) ? 'valid-card' : 'mismatch-card');
      }
    };
    applyCardValidation(existingVal);

    const input = card.querySelector('input');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const allInputs = Array.from(form.querySelectorAll('input'));
        const next = allInputs[idx + 1];
        if (next) next.focus();
        else input.blur();
      }
    });
    input.addEventListener('input', () => {
      state.answers[cat] = input.value;
      applyCardValidation(input.value);
      updateStopButtonState();
      sendWS({ type: 'update_answers', answers: state.answers });
    });
    form.appendChild(card);
  });

  if (!withRoulette) {
    const firstInput = form.querySelector('input');
    if (firstInput) firstInput.focus();
  }
  updateStopButtonState();
}

export function runLetterReveal(targetLetter, roundNum) {
  cancelLetterReveal();
  const myToken = letterRevealToken;

  const overlay = $('letter-reveal-overlay');
  const introStage = $('reveal-intro-stage');
  const introTitle = $('reveal-intro-title');
  const introNum = $('reveal-intro-num');
  const introSub = $('reveal-intro-sub');
  const letterStage = $('reveal-letter-stage');
  const frame = $('reveal-hex-frame');
  const charEl = $('reveal-letter-char');
  const roundEl = $('reveal-round-label');
  const subEl = $('reveal-sub-label');
  if (!overlay || !frame || !charEl) {
    playSound('start');
    return;
  }

  const excluded = new Set((state.room && state.room.rules && state.room.rules.excludedLetters) || []);
  const basePool = state.allLetters && state.allLetters.length ? state.allLetters : 'ABCDEFGHIJKLMNOPRSTUV'.split('');
  const activePool = basePool.filter((l) => !excluded.has(l));
  const pool = activePool.length >= 2 ? activePool : basePool;

  const schedule = (fn, ms) => {
    const id = setTimeout(() => {
      if (myToken !== letterRevealToken) return;
      fn();
    }, ms);
    letterRevealTimers.push(id);
  };

  overlay.classList.remove('hidden', 'exiting');
  frame.classList.remove('locked', 'fly-up');

  const startLetterRoulette = () => {
    if (introStage) introStage.classList.add('hidden');
    if (letterStage) letterStage.classList.remove('hidden');
    charEl.classList.add('spinning');
    if (roundEl) roundEl.textContent = `${t('round_word', 'Ronda').toUpperCase()} ${roundNum || 1}`;
    if (subEl) subEl.textContent = 'Sorteando letra…';

    let step = 0;
    let lastRand = '';
    const delays = [50, 55, 65, 75, 90, 110, 130, 160, 195, 235, 280];

    const tick = () => {
      if (myToken !== letterRevealToken) return;
      const authLetter = (state.room && state.room.currentLetter) || targetLetter;

      if (step < delays.length) {
        let nextChar = pool[Math.floor(Math.random() * pool.length)];
        if (pool.length > 1 && nextChar === lastRand) {
          nextChar = pool[(pool.indexOf(nextChar) + 1) % pool.length];
        }
        if (step === delays.length - 1 && pool.length > 1 && nextChar === authLetter) {
          nextChar = pool[(pool.indexOf(nextChar) + 1) % pool.length];
        }
        lastRand = nextChar;
        charEl.textContent = nextChar;
        if (step >= delays.length - 3 || step % 2 === 0) {
          playSound('tick');
        }
        const wait = delays[step++];
        schedule(tick, wait);
      } else {
        const finalLetter = (state.room && state.room.currentLetter) || targetLetter;
        charEl.classList.remove('spinning');
        charEl.textContent = finalLetter;
        if ($('play-letter')) $('play-letter').textContent = finalLetter;
        frame.classList.add('locked');
        if (subEl) subEl.textContent = `¡Letra ${finalLetter}!`;
        playSound('start');

        schedule(() => {
          frame.classList.add('fly-up');
          overlay.classList.add('exiting');
          schedule(() => {
            overlay.classList.add('hidden');
            overlay.classList.remove('exiting');
            frame.classList.remove('locked', 'fly-up');
          }, 380);
        }, 1050);
      }
    };
    tick();
  };

  // On Round 1 (match start), show a 3-second STOPIX logo countdown before revealing the letter
  if (Number(roundNum || 1) === 1 && introStage && introNum) {
    if (letterStage) letterStage.classList.add('hidden');
    introStage.classList.remove('hidden');
    if (introTitle) introTitle.textContent = t('match_intro_ready', '¡PREPÁRENSE!');
    if (introSub) introSub.textContent = t('match_intro_sub', 'La partida comienza en…');

    const showCount = (num, isFinal) => {
      introNum.textContent = String(num);
      introNum.classList.remove('pop', 'is-one');
      void introNum.offsetWidth;
      introNum.classList.add('pop');
      if (isFinal) introNum.classList.add('is-one');
      playSound(isFinal ? 'countdown_urgent' : 'countdown');
    };

    showCount(3, false);
    schedule(() => showCount(2, false), 950);
    schedule(() => showCount(1, true), 1900);
    schedule(() => startLetterRoulette(), 2850);
  } else {
    startLetterRoulette();
  }
}

export function initPlayView() {
  $('btn-stop')?.addEventListener('click', () => {
    sendWS({ type: 'trigger_stop', answers: state.answers });
  });
}
