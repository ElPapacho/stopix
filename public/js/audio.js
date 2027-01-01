// =========================================================
// STOPIX — Arcade WebAudio Synthesizer & Sound Volume Modal
// =========================================================
import { state, $ } from './store.js';

let audioCtx = null;

export function ensureAudioReady() {
  const AudioContextCls = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCls) return null;
  if (!audioCtx) audioCtx = new AudioContextCls();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function getSoundIcon(vol) {
  if (vol <= 0) return '🔇';
  if (vol < 50) return '🔉';
  return '🔊';
}

export function applySoundVolume(vol) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(vol) || 0)));
  state.soundVolume = clamped;
  state.soundEnabled = clamped > 0;
  if (clamped > 0) state.lastNonZeroVolume = clamped;

  const icon = getSoundIcon(clamped);
  if ($('btn-sound-toggle')) $('btn-sound-toggle').textContent = icon;
  document.querySelectorAll('.sound-icon-sync').forEach((el) => (el.textContent = icon));
  document.querySelectorAll('.sound-pct-sync').forEach((el) => (el.textContent = `${clamped}%`));

  if ($('volume-slider')) $('volume-slider').value = String(clamped);
  if ($('volume-modal-icon')) $('volume-modal-icon').textContent = icon;
  if ($('volume-modal-pct')) $('volume-modal-pct').textContent = `${clamped}%`;
  if ($('btn-volume-mute')) {
    $('btn-volume-mute').textContent = clamped === 0 ? '🔊 Activar sonido' : '🔇 Silenciar';
  }
}

function playTone(ctx, { type = 'triangle', freq = 440, endFreq = null, startOffset = 0, duration = 0.12, vol = 0.22 }) {
  const scale = state.soundVolume / 100;
  if (scale <= 0) return;
  const scaledVol = Math.max(0.002, vol * scale);
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(scaledVol, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playNoiseBurst(ctx, { startOffset = 0, duration = 0.09, vol = 0.14 }) {
  const scale = state.soundVolume / 100;
  if (scale <= 0) return;
  const scaledVol = Math.max(0.002, vol * scale);
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  const now = ctx.currentTime + startOffset;
  gain.gain.setValueAtTime(scaledVol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  src.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
}

export function playSound(kind) {
  if (!state.soundEnabled || state.soundVolume <= 0) return;
  try {
    const ctx = ensureAudioReady();
    if (!ctx) return;

    if (kind === 'click') {
      playTone(ctx, { type: 'square', freq: 620, endFreq: 930, duration: 0.045, vol: 0.14 });
    } else if (kind === 'tick') {
      playTone(ctx, { type: 'square', freq: 1046, endFreq: 784, duration: 0.055, vol: 0.18 });
    } else if (kind === 'countdown') {
      playTone(ctx, { type: 'triangle', freq: 880, endFreq: 660, duration: 0.065, vol: 0.22 });
    } else if (kind === 'countdown_urgent') {
      playTone(ctx, { type: 'square', freq: 1175, endFreq: 1397, duration: 0.055, vol: 0.24 });
      playTone(ctx, { type: 'square', freq: 1568, startOffset: 0.075, duration: 0.06, vol: 0.22 });
    } else if (kind === 'hint') {
      playTone(ctx, { type: 'triangle', freq: 659, duration: 0.08, vol: 0.22 });
      playTone(ctx, { type: 'triangle', freq: 988, startOffset: 0.075, duration: 0.14, vol: 0.24 });
    } else if (kind === 'vote') {
      playTone(ctx, { type: 'square', freq: 988, duration: 0.06, vol: 0.18 });
      playTone(ctx, { type: 'square', freq: 1319, startOffset: 0.06, duration: 0.14, vol: 0.2 });
    } else if (kind === 'alert') {
      playTone(ctx, { type: 'square', freq: 784, duration: 0.07, vol: 0.18 });
      playTone(ctx, { type: 'square', freq: 1175, startOffset: 0.085, duration: 0.1, vol: 0.2 });
    } else if (kind === 'start') {
      playTone(ctx, { type: 'square', freq: 523, duration: 0.08, vol: 0.22 });
      playTone(ctx, { type: 'square', freq: 659, startOffset: 0.075, duration: 0.08, vol: 0.22 });
      playTone(ctx, { type: 'square', freq: 784, startOffset: 0.15, duration: 0.08, vol: 0.22 });
      playTone(ctx, { type: 'square', freq: 1046, startOffset: 0.225, duration: 0.22, vol: 0.25 });
    } else if (kind === 'stop') {
      playTone(ctx, { type: 'square', freq: 740, endFreq: 520, duration: 0.12, vol: 0.26 });
      playTone(ctx, { type: 'sawtooth', freq: 520, endFreq: 165, startOffset: 0.12, duration: 0.28, vol: 0.28 });
      playTone(ctx, { type: 'square', freq: 260, endFreq: 110, startOffset: 0.12, duration: 0.28, vol: 0.22 });
      playNoiseBurst(ctx, { startOffset: 0.02, duration: 0.11, vol: 0.18 });
    } else if (kind === 'win') {
      playTone(ctx, { type: 'square', freq: 523, duration: 0.1, vol: 0.2 });
      playTone(ctx, { type: 'square', freq: 659, startOffset: 0.09, duration: 0.1, vol: 0.2 });
      playTone(ctx, { type: 'square', freq: 784, startOffset: 0.18, duration: 0.1, vol: 0.22 });
      playTone(ctx, { type: 'square', freq: 1046, startOffset: 0.28, duration: 0.26, vol: 0.24 });
    } else if (kind === 'gameover') {
      const melody = [
        [523, 0.0, 0.11],
        [659, 0.11, 0.11],
        [784, 0.22, 0.11],
        [1046, 0.33, 0.22],
        [784, 0.56, 0.11],
        [1046, 0.68, 0.42]
      ];
      melody.forEach(([f, off, dur]) => {
        playTone(ctx, { type: 'square', freq: f, startOffset: off, duration: dur, vol: 0.24 });
      });
      playTone(ctx, { type: 'triangle', freq: 262, startOffset: 0.0, duration: 0.32, vol: 0.24 });
      playTone(ctx, { type: 'triangle', freq: 392, startOffset: 0.33, duration: 0.32, vol: 0.24 });
      playTone(ctx, { type: 'triangle', freq: 523, startOffset: 0.68, duration: 0.45, vol: 0.26 });
    }
  } catch {
    // ignore
  }
}

export function initAudio({ openModal, saveProfile }) {
  // Unlock Web Audio on first user interaction (Android Chrome & iOS Safari)
  ['pointerdown', 'touchstart', 'keydown'].forEach((evt) => {
    window.addEventListener(evt, () => {
      if (state.soundEnabled) ensureAudioReady();
    }, { passive: true, capture: true });
  });

  // Global tactile click sound on all buttons
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn || btn.disabled || btn.id === 'btn-sound-toggle') return;
    playSound('click');
  }, true);

  // Sound Volume Modal controls
  $('btn-sound-toggle')?.addEventListener('click', () => openModal('modal-sound'));
  document.querySelectorAll('[data-open-sound]').forEach((btn) => {
    btn.addEventListener('click', () => openModal('modal-sound'));
  });
  $('volume-slider')?.addEventListener('input', (e) => {
    applySoundVolume(e.target.value);
    saveProfile();
  });
  $('volume-slider')?.addEventListener('change', () => {
    if (state.soundVolume > 0) playSound('tick');
  });
  $('btn-volume-mute')?.addEventListener('click', () => {
    if (state.soundVolume > 0) {
      applySoundVolume(0);
    } else {
      applySoundVolume(state.lastNonZeroVolume > 0 ? state.lastNonZeroVolume : 80);
      playSound('tick');
    }
    saveProfile();
  });
  $('btn-volume-test')?.addEventListener('click', () => {
    if (state.soundVolume === 0) {
      applySoundVolume(state.lastNonZeroVolume > 0 ? state.lastNonZeroVolume : 80);
    }
    saveProfile();
    playSound('start');
  });
}
