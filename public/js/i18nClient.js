// =========================================================
// STOPIX — 20-Language Client Engine & Language Picker Modal
// =========================================================
import { state, $, escapeHtml } from './store.js';
import { playSound } from './audio.js';
import { openModal, closeModal, showToast } from './ui.js';

let i18nHooks = {
  saveProfile: () => {},
  onLanguageChanged: () => {}
};

export function setI18nHooks(hooks) {
  i18nHooks = { ...i18nHooks, ...hooks };
}

export function getI18nPack() {
  return window.STOPIX_I18N || {
    LANGUAGES: [{ code: 'es', flag: '🇪🇸', name: 'Español', dir: 'ltr' }],
    UI: { es: {} },
    CATS: {}
  };
}

export function detectDefaultLang() {
  const pack = getI18nPack();
  const nav = (navigator.language || 'es').toLowerCase().split('-')[0];
  return pack.LANGUAGES.some((l) => l.code === nav) ? nav : 'es';
}

export function t(key, fallback = '') {
  const pack = getI18nPack();
  return (pack.UI[state.currentLang] && pack.UI[state.currentLang][key])
    || (pack.UI.es && pack.UI.es[key])
    || fallback
    || key;
}

export function tCat(catName) {
  if (!catName || state.currentLang === 'es') return catName;
  const pack = getI18nPack();
  const map = pack.CATS && pack.CATS[state.currentLang];
  return (map && map[catName]) || catName;
}

export function tAvatarName(av) {
  if (!av) return '';
  if (state.currentLang === 'es') return av.name;
  const pack = getI18nPack();
  const map = pack.AVATAR_NAMES && pack.AVATAR_NAMES[state.currentLang];
  return (map && map[av.id]) || av.name;
}

export function tPackName(packObj) {
  if (!packObj) return '';
  if (state.currentLang === 'es') return packObj.name;
  const pack = getI18nPack();
  const map = pack.PACK_NAMES && pack.PACK_NAMES[state.currentLang];
  return (map && map[packObj.id]) || packObj.name;
}

export function tVariantName(v) {
  if (!v) return '';
  if (state.currentLang === 'es') return v.name;
  const pack = getI18nPack();
  const map = pack.VARIANT_NAMES && pack.VARIANT_NAMES[state.currentLang];
  return (map && map[v.id]) || v.name;
}

export function renderLanguageGrid() {
  const grid = $('language-grid');
  if (!grid) return;
  const pack = getI18nPack();
  grid.innerHTML = '';
  pack.LANGUAGES.forEach((lang) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lang-option-btn ${lang.code === state.currentLang ? 'active' : ''}`;
    btn.innerHTML = `<span class="lang-option-flag">${lang.flag}</span><span class="lang-option-name">${escapeHtml(lang.name)}</span>`;
    btn.addEventListener('click', () => {
      playSound('tick');
      applyLanguage(lang.code);
      i18nHooks.saveProfile();
      closeModal('modal-language');
      showToast(`${lang.flag} ${lang.name}`);
    });
    grid.appendChild(btn);
  });
}

export function applyLanguage(langCode) {
  const pack = getI18nPack();
  const meta = pack.LANGUAGES.find((l) => l.code === langCode) || pack.LANGUAGES[0];
  state.currentLang = meta.code;
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir || 'ltr';

  const langBtn = $('btn-lang-toggle');
  if (langBtn) {
    langBtn.textContent = meta.flag;
    langBtn.title = `${meta.name} — Idioma / Language`;
  }

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    const val = t(key, el.textContent);
    if (val) el.textContent = val;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    const val = t(key, el.getAttribute('placeholder') || '');
    if (val) el.setAttribute('placeholder', val);
  });

  i18nHooks.onLanguageChanged();
  renderLanguageGrid();
}

export function initLanguageModal() {
  $('btn-lang-toggle')?.addEventListener('click', () => {
    playSound('tick');
    renderLanguageGrid();
    openModal('modal-language');
  });
}
