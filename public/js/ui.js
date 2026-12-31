// =========================================================
// STOPIX — Shared UI Helpers (Views, Splash, Banners, Modals, Theme, Emotes)
// =========================================================
import { state, $, views, escapeHtml } from './store.js';
import { playSound } from './audio.js';
import { renderAvatarImg } from './avatarSprites.js';

export function showView(name) {
  Object.entries(views).forEach(([k, el]) => {
    if (el) el.classList.toggle('active', k === name);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (name !== 'home' && typeof window.__stopixArmBackGuard === 'function') {
    window.__stopixArmBackGuard();
  }
}

let hideLoadingTimer = null;
export function showLoading(text = 'Conectando…') {
  const el = $('loading-overlay');
  if (!el) return;
  if (hideLoadingTimer) {
    clearTimeout(hideLoadingTimer);
    hideLoadingTimer = null;
  }
  el.classList.remove('is-hiding', 'hidden');
  const txt = $('loading-text');
  if (txt) txt.textContent = text;
}

export function hideLoading() {
  const el = $('loading-overlay');
  if (!el || el.classList.contains('hidden')) return;
  el.classList.add('is-hiding');
  if (hideLoadingTimer) clearTimeout(hideLoadingTimer);
  hideLoadingTimer = setTimeout(() => {
    el.classList.add('hidden');
    el.classList.remove('is-hiding');
    hideLoadingTimer = null;
  }, 280);
}

let phaseBannerTimer = null;
export function showPhaseBanner({
  theme = 'stop',
  badge = '¡STOP!',
  highlight = '',
  title = '',
  sub = '',
  avatarId = null,
  avatarVariant = 'base',
  durationMs = 2400
}) {
  const overlay = $('phase-banner-overlay');
  const card = $('phase-banner-card');
  const badgeEl = $('phase-banner-badge');
  const avatarEl = $('phase-banner-avatar');
  const highlightEl = $('phase-banner-highlight');
  const titleEl = $('phase-banner-title');
  const subEl = $('phase-banner-sub');
  if (!overlay || !card) return;

  if (phaseBannerTimer) {
    clearTimeout(phaseBannerTimer);
    phaseBannerTimer = null;
  }

  card.className = `phase-banner-card banner-${theme}`;
  card.style.animation = 'none';
  void card.offsetWidth;
  card.style.animation = '';

  if (badgeEl) badgeEl.textContent = badge;
  if (highlightEl) {
    if (highlight) {
      highlightEl.textContent = highlight;
      highlightEl.classList.remove('hidden');
    } else {
      highlightEl.textContent = '';
      highlightEl.classList.add('hidden');
    }
  }
  if (titleEl) {
    titleEl.textContent = title;
    titleEl.classList.toggle('hidden', !title);
  }
  if (subEl) subEl.textContent = sub;

  if (avatarEl) {
    if (avatarId) {
      avatarEl.innerHTML = renderAvatarImg(avatarId, avatarVariant, 'avatar-sprite-card');
      avatarEl.classList.remove('hidden');
    } else {
      avatarEl.innerHTML = '';
      avatarEl.classList.add('hidden');
    }
  }

  overlay.classList.remove('hidden');
  phaseBannerTimer = setTimeout(() => {
    overlay.classList.add('hidden');
    phaseBannerTimer = null;
  }, durationMs);
}

export function hidePhaseBanner() {
  if (phaseBannerTimer) {
    clearTimeout(phaseBannerTimer);
    phaseBannerTimer = null;
  }
  $('phase-banner-overlay')?.classList.add('hidden');
}

export function openModal(id) {
  $(id)?.classList.remove('hidden');
  if (typeof window.__stopixArmBackGuard === 'function') {
    window.__stopixArmBackGuard();
  }
}

export function closeModal(id) {
  $(id)?.classList.add('hidden');
}

let toastTimer = null;
export function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  playSound('alert');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

export function spawnFloatingEmote(name, emoji, avatarId = null, avatarVariant = 'base') {
  const layer = $('emote-float-layer');
  if (!layer) return;
  const bubble = document.createElement('div');
  bubble.className = 'emote-bubble';
  const leftPct = 18 + Math.floor(Math.random() * 64);
  bubble.style.left = `${leftPct}%`;
  const spriteHtml = avatarId ? renderAvatarImg(avatarId, avatarVariant, 'avatar-sprite-xs') : '';
  bubble.innerHTML = `${spriteHtml}<span class="emote-bubble-name">${escapeHtml(name)}</span><span class="emote-bubble-emoji">${escapeHtml(emoji)}</span>`;
  layer.appendChild(bubble);
  setTimeout(() => bubble.remove(), 2300);
}

export async function shareTextOrCopy(title, text) {
  const url = location.origin + '/';
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch {
      // user cancelled or unsupported -> fall back to clipboard
    }
  }
  const full = `${text}\n${url}`;
  try {
    await navigator.clipboard.writeText(full);
    showToast('📋 ¡Enlace y resultado copiados para compartir!');
  } catch {
    showToast(text);
  }
}

export function applyTheme(theme) {
  state.currentTheme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = state.currentTheme;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', state.currentTheme === 'light' ? '#EEF2F8' : '#0B0F17');
  }
  const icon = state.currentTheme === 'light' ? '🌙' : '☀️';
  const btn = $('btn-theme-toggle');
  if (btn) {
    btn.textContent = icon;
    btn.title = state.currentTheme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro';
  }
  document.querySelectorAll('.theme-icon-sync').forEach((el) => (el.textContent = icon));
}

export function initUI({ saveProfile }) {
  // Modal close buttons & backdrop click
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bg) => {
    bg.addEventListener('click', (e) => {
      if (e.target === bg) bg.classList.add('hidden');
    });
  });

  // Info modal button
  $('btn-open-info')?.addEventListener('click', () => openModal('modal-info'));

  // Theme toggle (Home + In-Game)
  const toggleThemeHandler = () => {
    applyTheme(state.currentTheme === 'light' ? 'dark' : 'light');
    saveProfile();
    playSound('tick');
  };
  $('btn-theme-toggle')?.addEventListener('click', toggleThemeHandler);
  document.querySelectorAll('[data-toggle-theme]').forEach((btn) => {
    btn.addEventListener('click', toggleThemeHandler);
  });
}
