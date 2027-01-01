// =========================================================
// STOPIX — Avatar Sprite Renderer & Cloth-Only HSL Recolor Engine
// =========================================================
import { state, escapeHtml } from './store.js';

const recolorCache = new Map();
const recolorInFlight = new Set();
const recolorQueue = [];
let recolorActive = 0;
const MAX_CONCURRENT_RECOLOR = 3;

export function getAvatar(id) {
  const found = state.avatars.find((a) => a.id === id);
  if (found) return found;
  if (id && typeof id === 'string') {
    return { id, name: id, img: `/avatars/${encodeURIComponent(id)}.png`, emoji: '🎮' };
  }
  return state.avatars[0] || { id: 'kairo', name: 'Kairo', img: '/avatars/kairo.png', emoji: '⚡' };
}

export function getVariant(variantId) {
  return (
    state.avatarVariants.find((v) => v.id === variantId) || {
      id: 'base',
      name: 'Original',
      hueShift: 0,
      satMult: 1,
      lightMult: 1
    }
  );
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0; let g = 0; let b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function isSkinTone(r, g, b, h, s, l) {
  return r > g && g > b && (r - b) > 12 && h >= 6 && h <= 46 && s >= 0.14 && s <= 0.78 && l >= 0.28 && l <= 0.89;
}

function drainRecolorQueue() {
  while (recolorActive < MAX_CONCURRENT_RECOLOR && recolorQueue.length > 0) {
    const job = recolorQueue.shift();
    runRecolorJob(job.avatarId, job.variantId, job.key);
  }
}

function runRecolorJob(avatarId, variantId, key) {
  const av = getAvatar(avatarId);
  const v = getVariant(variantId);
  if (!av.img || !v || v.id === 'base') {
    recolorInFlight.delete(key);
    return;
  }

  recolorActive += 1;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  const finish = () => {
    recolorInFlight.delete(key);
    recolorActive = Math.max(0, recolorActive - 1);
    drainRecolorQueue();
  };
  img.onload = () => {
    try {
      const natW = img.naturalWidth || 128;
      const natH = img.naturalHeight || 128;
      const scale = Math.min(1, 144 / Math.max(natW, natH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(32, Math.round(natW * scale));
      canvas.height = Math.max(32, Math.round(natH * scale));
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;

      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 20) continue;
        const r = d[i]; const g = d[i + 1]; const b = d[i + 2];
        const [h, s, l] = rgbToHsl(r, g, b);

        // Skip outlines, blacks, whites, grays, and human skin tones
        if (s < 0.14 || l < 0.13 || l > 0.92) continue;
        if (isSkinTone(r, g, b, h, s, l)) continue;

        const nh = (h + (v.hueShift || 0)) % 360;
        const ns = Math.min(1, s * (v.satMult ?? 1));
        const nl = Math.min(0.92, Math.max(0.12, l * (v.lightMult ?? 1)));
        const [nr, ng, nb] = hslToRgb(nh, ns, nl);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }

      ctx.putImageData(imgData, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      recolorCache.set(key, dataUrl);
      document.querySelectorAll(`img[data-recolor-key="${key}"]`).forEach((el) => {
        el.src = dataUrl;
      });
    } catch {
      // fallback to original sprite
    } finally {
      finish();
    }
  };
  img.onerror = finish;
  img.src = av.img;
}

function requestOutfitRecolor(avatarId, variantId) {
  const key = `${avatarId}::${variantId}`;
  if (recolorCache.has(key) || recolorInFlight.has(key)) return;
  const av = getAvatar(avatarId);
  const v = getVariant(variantId);
  if (!av.img || !v || v.id === 'base') return;

  recolorInFlight.add(key);
  recolorQueue.push({ avatarId, variantId, key });
  drainRecolorQueue();
}

// Resilient automatic image retry on mobile transient disconnects
window.__stopixRetryImg = function (el) {
  if (!el) return;
  const baseSrc = el.getAttribute('data-base-src');
  if (!baseSrc) return;
  const tries = parseInt(el.getAttribute('data-retry') || '0', 10);
  if (tries >= 2) {
    el.onerror = null;
    return;
  }
  el.setAttribute('data-retry', String(tries + 1));
  setTimeout(() => {
    el.src = `${baseSrc}?r=${tries + 1}`;
  }, 450 * (tries + 1));
};

export function renderAvatarImg(avatarId, variantId = 'base', sizeClass = 'avatar-sprite-sm') {
  const av = getAvatar(avatarId);
  if (!av.img) return `<span>${av.emoji || '🎮'}</span>`;
  const baseAttr = `data-base-src="${av.img}" loading="lazy" decoding="async" onerror="window.__stopixRetryImg(this)"`;
  if (!variantId || variantId === 'base') {
    return `<img src="${av.img}" ${baseAttr} alt="${escapeHtml(av.name)}" class="avatar-sprite ${sizeClass}" />`;
  }
  const key = `${avatarId}::${variantId}`;
  const cached = recolorCache.get(key);
  if (!cached) requestOutfitRecolor(avatarId, variantId);
  return `<img src="${cached || av.img}" ${baseAttr} data-recolor-key="${key}" alt="${escapeHtml(av.name)}" class="avatar-sprite ${sizeClass}" />`;
}
