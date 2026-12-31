(() => {
  const state = {
    suggestedCategories: [],
    defaultCategories: [],
    avatars: [],
    avatarPacks: [],
    avatarVariants: [],
    allLetters: [],
    defaultExcludedLetters: [],
    selectedPack: 'ki',
    selectedAvatar: 'kairo',
    selectedVariant: 'base',
    playerName: 'Jugador 1',

    ws: null,
    playerId: null,
    room: null,
    answers: {}
  };

  const $ = (id) => document.getElementById(id);
  const views = {
    home: $('view-home'),
    rooms: $('view-rooms'),
    private: $('view-private'),
    lobby: $('view-lobby'),
    play: $('view-play'),
    voting: $('view-voting'),
    results: $('view-results'),
    gameover: $('view-gameover')
  };

  function showView(name) {
    Object.entries(views).forEach(([k, el]) => {
      if (el) el.classList.toggle('active', k === name);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  let hideLoadingTimer = null;
  function showLoading(text = 'Conectando…') {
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

  function hideLoading() {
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
  function showPhaseBanner({ theme = 'stop', badge = '¡STOP!', highlight = '', title = '', sub = '', avatarId = null, avatarVariant = 'base', durationMs = 2400 }) {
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
    // Restart slam animation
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

  function hidePhaseBanner() {
    if (phaseBannerTimer) {
      clearTimeout(phaseBannerTimer);
      phaseBannerTimer = null;
    }
    $('phase-banner-overlay')?.classList.add('hidden');
  }

  function openModal(id) {
    $(id)?.classList.remove('hidden');
  }

  function closeModal(id) {
    $(id)?.classList.add('hidden');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    playSound('alert');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeText(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function startsWithLetter(word, letter) {
    const nw = normalizeText(word);
    const nl = normalizeText(letter);
    return nw.length >= 2 && nw.startsWith(nl);
  }

  function getAvatar(id) {
    const found = state.avatars.find((a) => a.id === id);
    if (found) return found;
    if (id && typeof id === 'string') {
      return { id, name: id, img: `/avatars/${encodeURIComponent(id)}.png`, emoji: '🎮' };
    }
    return state.avatars[0] || { id: 'kairo', name: 'Kairo', img: '/avatars/kairo.png', emoji: '⚡' };
  }

  function getVariant(variantId) {
    return state.avatarVariants.find((v) => v.id === variantId) || { id: 'base', name: 'Original', hueShift: 0, satMult: 1, lightMult: 1 };
  }

  // Skin-preserving Canvas Outfit Recolor Engine (changes clothes/armor ONLY, never skin!)
  const recolorCache = new Map();
  const recolorInFlight = new Set();

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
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
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function isSkinTone(r, g, b, h, s, l) {
    // Warm peach/tan/shaded human skin tones: keep face, hands, arms untouched
    return r > g && g > b && (r - b) > 12 && h >= 6 && h <= 46 && s >= 0.14 && s <= 0.78 && l >= 0.28 && l <= 0.89;
  }

  const recolorQueue = [];
  let recolorActive = 0;
  const MAX_CONCURRENT_RECOLOR = 3;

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
          const r = d[i], g = d[i + 1], b = d[i + 2];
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

  function renderAvatarImg(avatarId, variantId = 'base', sizeClass = 'avatar-sprite-sm') {
    const av = getAvatar(avatarId);
    if (!av.img) return `<span>${av.emoji || '🎮'}</span>`;
    const baseAttr = `data-base-src="${av.img}" decoding="async" onerror="window.__stopixRetryImg(this)"`;
    if (!variantId || variantId === 'base') {
      return `<img src="${av.img}" ${baseAttr} alt="${escapeHtml(av.name)}" class="avatar-sprite ${sizeClass}" />`;
    }
    const key = `${avatarId}::${variantId}`;
    const cached = recolorCache.get(key);
    if (!cached) requestOutfitRecolor(avatarId, variantId);
    return `<img src="${cached || av.img}" ${baseAttr} data-recolor-key="${key}" alt="${escapeHtml(av.name)}" class="avatar-sprite ${sizeClass}" />`;
  }

  // Arcade Web Audio SFX (mobile-unlocked on first touch!)
  let soundEnabled = true;
  let audioCtx = null;

  function ensureAudioReady() {
    const AudioContextCls = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCls) return null;
    if (!audioCtx) audioCtx = new AudioContextCls();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  // Unlock Web Audio on first user interaction (required on Android Chrome & iOS Safari)
  ['pointerdown', 'touchstart', 'keydown'].forEach((evt) => {
    window.addEventListener(evt, () => {
      if (soundEnabled) ensureAudioReady();
    }, { passive: true, capture: true });
  });

  // Global tactile click sound on all buttons
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn || btn.disabled || btn.id === 'btn-sound-toggle') return;
    playSound('click');
  }, true);

  let soundVolume = 80; // 0..100
  let lastNonZeroVolume = 80;

  function getSoundIcon(vol) {
    if (vol <= 0) return '🔇';
    if (vol < 50) return '🔉';
    return '🔊';
  }

  function applySoundVolume(vol) {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(vol) || 0)));
    soundVolume = clamped;
    soundEnabled = clamped > 0;
    if (clamped > 0) lastNonZeroVolume = clamped;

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
    const scale = soundVolume / 100;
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
    const scale = soundVolume / 100;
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

  function playSound(kind) {
    if (!soundEnabled || soundVolume <= 0) return;
    try {
      const ctx = ensureAudioReady();
      if (!ctx) return;

      if (kind === 'click') {
        // Crisp 8-bit arcade button blip
        playTone(ctx, { type: 'square', freq: 620, endFreq: 930, duration: 0.045, vol: 0.14 });
      } else if (kind === 'tick') {
        // 8-bit roulette / countdown tick
        playTone(ctx, { type: 'square', freq: 1046, endFreq: 784, duration: 0.055, vol: 0.18 });
      } else if (kind === 'vote') {
        // Classic 8-bit coin/confirm chime (B5 -> E6)
        playTone(ctx, { type: 'square', freq: 988, duration: 0.06, vol: 0.18 });
        playTone(ctx, { type: 'square', freq: 1319, startOffset: 0.06, duration: 0.14, vol: 0.2 });
      } else if (kind === 'alert') {
        // Retro 2-tone pixel alert
        playTone(ctx, { type: 'square', freq: 784, duration: 0.07, vol: 0.18 });
        playTone(ctx, { type: 'square', freq: 1175, startOffset: 0.085, duration: 0.1, vol: 0.2 });
      } else if (kind === 'start') {
        // 8-bit round start arpeggio (C5 - E5 - G5 - C6)
        playTone(ctx, { type: 'square', freq: 523, duration: 0.08, vol: 0.22 });
        playTone(ctx, { type: 'square', freq: 659, startOffset: 0.075, duration: 0.08, vol: 0.22 });
        playTone(ctx, { type: 'square', freq: 784, startOffset: 0.15, duration: 0.08, vol: 0.22 });
        playTone(ctx, { type: 'square', freq: 1046, startOffset: 0.225, duration: 0.22, vol: 0.25 });
      } else if (kind === 'stop') {
        // Unmistakable 8-bit STOP! buzzer + brake drop + retro noise hit
        playTone(ctx, { type: 'square', freq: 740, endFreq: 520, duration: 0.12, vol: 0.26 });
        playTone(ctx, { type: 'sawtooth', freq: 520, endFreq: 165, startOffset: 0.12, duration: 0.28, vol: 0.28 });
        playTone(ctx, { type: 'square', freq: 260, endFreq: 110, startOffset: 0.12, duration: 0.28, vol: 0.22 });
        playNoiseBurst(ctx, { startOffset: 0.02, duration: 0.11, vol: 0.18 });
      } else if (kind === 'win') {
        // Round results 8-bit jingle
        playTone(ctx, { type: 'square', freq: 523, duration: 0.1, vol: 0.2 });
        playTone(ctx, { type: 'square', freq: 659, startOffset: 0.09, duration: 0.1, vol: 0.2 });
        playTone(ctx, { type: 'square', freq: 784, startOffset: 0.18, duration: 0.1, vol: 0.22 });
        playTone(ctx, { type: 'square', freq: 1046, startOffset: 0.28, duration: 0.26, vol: 0.24 });
      } else if (kind === 'gameover') {
        // Epic 8-bit Champion Podium Fanfare (melody + bass)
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

  const PROFILE_KEY = 'stopix_profile_v1';
  const SESSION_KEY = 'stopix_session_v1';
  let currentTheme = 'dark';
  let currentLang = 'es';
  let deferredInstallPrompt = null;

  function getI18nPack() {
    return window.STOPIX_I18N || { LANGUAGES: [{ code: 'es', flag: '🇪🇸', name: 'Español', dir: 'ltr' }], UI: { es: {} }, CATS: {} };
  }

  function detectDefaultLang() {
    const pack = getI18nPack();
    const nav = (navigator.language || 'es').toLowerCase().split('-')[0];
    return pack.LANGUAGES.some((l) => l.code === nav) ? nav : 'es';
  }

  function t(key, fallback = '') {
    const pack = getI18nPack();
    return (pack.UI[currentLang] && pack.UI[currentLang][key])
      || (pack.UI.es && pack.UI.es[key])
      || fallback
      || key;
  }

  function tCat(catName) {
    if (!catName || currentLang === 'es') return catName;
    const pack = getI18nPack();
    const map = pack.CATS && pack.CATS[currentLang];
    return (map && map[catName]) || catName;
  }

  function tAvatarName(av) {
    if (!av) return '';
    if (currentLang === 'es') return av.name;
    const pack = getI18nPack();
    const map = pack.AVATAR_NAMES && pack.AVATAR_NAMES[currentLang];
    return (map && map[av.id]) || av.name;
  }

  function tPackName(packObj) {
    if (!packObj) return '';
    if (currentLang === 'es') return packObj.name;
    const pack = getI18nPack();
    const map = pack.PACK_NAMES && pack.PACK_NAMES[currentLang];
    return (map && map[packObj.id]) || packObj.name;
  }

  function tVariantName(v) {
    if (!v) return '';
    if (currentLang === 'es') return v.name;
    const pack = getI18nPack();
    const map = pack.VARIANT_NAMES && pack.VARIANT_NAMES[currentLang];
    return (map && map[v.id]) || v.name;
  }

  function renderLanguageGrid() {
    const grid = $('language-grid');
    if (!grid) return;
    const pack = getI18nPack();
    grid.innerHTML = '';
    pack.LANGUAGES.forEach((lang) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lang-option-btn ${lang.code === currentLang ? 'active' : ''}`;
      btn.innerHTML = `<span class="lang-option-flag">${lang.flag}</span><span class="lang-option-name">${escapeHtml(lang.name)}</span>`;
      btn.addEventListener('click', () => {
        playSound('tick');
        applyLanguage(lang.code);
        saveProfile();
        closeModal('modal-language');
        showToast(`${lang.flag} ${lang.name}`);
      });
      grid.appendChild(btn);
    });
  }

  function applyLanguage(langCode) {
    const pack = getI18nPack();
    const meta = pack.LANGUAGES.find((l) => l.code === langCode) || pack.LANGUAGES[0];
    currentLang = meta.code;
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

    renderAvatarPicker();
    if (typeof renderRoomsList === 'function') renderRoomsList();
    if (typeof updateHomeRankUI === 'function') updateHomeRankUI();

    // Re-render dynamic views so translated categories and rules reflect immediately
    if (state.room) {
      if (state.room.phase === 'lobby') renderLobby();
      else if (state.room.phase === 'playing') renderPlayScreen();
      else if (state.room.phase === 'voting') renderVoting(false);
      else if (state.room.phase === 'results') renderResults();
    }
    renderLanguageGrid();
  }

  function applyTheme(theme) {
    currentTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = currentTheme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', currentTheme === 'light' ? '#EEF2F8' : '#0C1019');
    }
    const icon = currentTheme === 'light' ? '🌙' : '☀️';
    const btn = $('btn-theme-toggle');
    if (btn) {
      btn.textContent = icon;
      btn.title = currentTheme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro';
    }
    document.querySelectorAll('.theme-icon-sync').forEach((el) => (el.textContent = icon));
  }

  function saveProfile() {
    try {
      localStorage.setItem(
        PROFILE_KEY,
        JSON.stringify({
          playerName: state.playerName,
          selectedAvatar: state.selectedAvatar,
          selectedVariant: state.selectedVariant,
          selectedPack: state.selectedPack,
          soundEnabled,
          soundVolume,
          theme: currentTheme,
          lang: currentLang
        })
      );
    } catch {
      // ignore storage quota/private mode errors
    }
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (!raw) {
        applyTheme('dark');
        applySoundVolume(80);
        applyLanguage(detectDefaultLang());
        return;
      }
      const saved = JSON.parse(raw);
      if (saved.playerName) {
        state.playerName = String(saved.playerName).slice(0, 18);
        if ($('player-name')) $('player-name').value = state.playerName;
      }
      if (saved.selectedAvatar && state.avatars.some((a) => a.id === saved.selectedAvatar)) {
        state.selectedAvatar = saved.selectedAvatar;
      }
      if (saved.selectedVariant && state.avatarVariants.some((v) => v.id === saved.selectedVariant)) {
        state.selectedVariant = saved.selectedVariant;
      }
      if (saved.selectedPack && state.avatarPacks.some((p) => p.id === saved.selectedPack)) {
        state.selectedPack = saved.selectedPack;
      }
      if (typeof saved.soundVolume === 'number') {
        applySoundVolume(saved.soundVolume);
      } else if (typeof saved.soundEnabled === 'boolean') {
        applySoundVolume(saved.soundEnabled ? 80 : 0);
      } else {
        applySoundVolume(80);
      }
      applyTheme(saved.theme || 'dark');
      applyLanguage(saved.lang || detectDefaultLang());
    } catch {
      applyTheme('dark');
      applySoundVolume(80);
      applyLanguage('es');
    }
    loadLocalStats();
    if (!isVariantUnlocked(state.selectedAvatar, state.selectedVariant)) {
      state.selectedVariant = 'base';
    }
    updateHomeRankUI();
  }

  // Local Progression, Ranks & Per-Character Color Unlocks (No accounts needed!)
  const STATS_KEY = 'stopix_stats_v1';
  const VARIANT_UNLOCK_MATCHES = {
    base: 0,
    azul: 5,
    carmesi: 15,
    esmeralda: 30,
    dorado: 50,
    sombra: 100
  };
  const RANK_TIERS = [
    { min: 100, label: '💎 Leyenda' },
    { min: 50, label: '👑 Maestro' },
    { min: 25, label: '⚔️ Veterano' },
    { min: 10, label: '🔥 Guerrero' },
    { min: 3, label: '⚡ Aprendiz' },
    { min: 0, label: '🌱 Novato' }
  ];

  let localStats = {
    matchesPlayed: 0,
    wins: 0,
    podiums: 0,
    avatarMatches: {}
  };
  let lastUnlockedInfo = null;

  function loadLocalStats() {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        localStats = {
          matchesPlayed: Number(parsed.matchesPlayed) || 0,
          wins: Number(parsed.wins) || 0,
          podiums: Number(parsed.podiums) || 0,
          avatarMatches: parsed.avatarMatches && typeof parsed.avatarMatches === 'object' ? parsed.avatarMatches : {}
        };
      }
    } catch {
      // ignore
    }
  }

  function saveLocalStats() {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(localStats));
    } catch {
      // ignore
    }
  }

  function getPlayerLevel() {
    const m = localStats.matchesPlayed || 0;
    const w = localStats.wins || 0;
    return 1 + Math.floor((m + w * 2) / 2);
  }

  function getPlayerRank() {
    const m = localStats.matchesPlayed || 0;
    return RANK_TIERS.find((r) => m >= r.min) || RANK_TIERS[RANK_TIERS.length - 1];
  }

  function getPlayerRankBadge() {
    return `Nv. ${getPlayerLevel()} · ${getPlayerRank().label}`;
  }

  function getAvatarMatchCount(avatarId) {
    return Number((localStats.avatarMatches && localStats.avatarMatches[avatarId]) || 0);
  }

  function getVariantReq(variantId) {
    return VARIANT_UNLOCK_MATCHES[variantId] ?? 0;
  }

  function isVariantUnlocked(avatarId, variantId) {
    return getAvatarMatchCount(avatarId) >= getVariantReq(variantId);
  }

  function getNextLockedVariant(avatarId) {
    const played = getAvatarMatchCount(avatarId);
    const ordered = ['azul', 'carmesi', 'esmeralda', 'dorado', 'sombra'];
    for (const vid of ordered) {
      const req = getVariantReq(vid);
      if (played < req) {
        const vObj = getVariant(vid);
        return { variant: vObj, played, req };
      }
    }
    return null;
  }

  function updateHomeRankUI() {
    const el = $('home-rank-pill');
    if (!el) return;
    const badge = getPlayerRankBadge();
    const m = localStats.matchesPlayed || 0;
    const w = localStats.wins || 0;
    el.textContent = w > 0 ? `${badge} · ${m} partidas · ${w} 🏆` : `${badge} · ${m} partidas`;
  }

  async function shareTextOrCopy(title, text) {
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

  function showColorUnlockModal(avatarId, variantId, reqMatches) {
    const av = getAvatar(avatarId);
    const v = getVariant(variantId);
    const avName = tAvatarName(av);
    const vName = tVariantName(v);
    lastUnlockedInfo = { avatarId, variantId, avName, vName, reqMatches };

    const prev = $('unlock-avatar-preview');
    if (prev) prev.innerHTML = renderAvatarImg(avatarId, variantId, 'avatar-sprite');
    if ($('unlock-variant-title')) $('unlock-variant-title').textContent = `${vName} · ${avName}`;
    if ($('unlock-variant-desc')) {
      $('unlock-variant-desc').textContent = `¡Completaste ${reqMatches} partidas con ${avName} y desbloqueaste el color ${vName}!`;
    }
    playSound('win');
    openModal('modal-unlock');
  }

  function recordLocalMatchFinished() {
    if (!state.room || !state.playerId) return;
    const sorted = [...state.room.players].sort((a, b) => b.score - a.score);
    const topScore = sorted.length ? sorted[0].score : 0;
    const me = sorted.find((p) => p.id === state.playerId);
    const myRankIdx = sorted.findIndex((p) => p.id === state.playerId);

    const avId = state.selectedAvatar || 'kairo';
    const prevCount = getAvatarMatchCount(avId);
    const nextCount = prevCount + 1;

    localStats.matchesPlayed = (localStats.matchesPlayed || 0) + 1;
    if (me && me.score === topScore && topScore > 0) {
      localStats.wins = (localStats.wins || 0) + 1;
    }
    if (myRankIdx >= 0 && myRankIdx < 3) {
      localStats.podiums = (localStats.podiums || 0) + 1;
    }
    localStats.avatarMatches[avId] = nextCount;
    saveLocalStats();
    updateHomeRankUI();

    // Check if we just crossed a color unlock milestone (5, 15, 30, 50, 100) for this character!
    const milestones = [
      ['azul', 5],
      ['carmesi', 15],
      ['esmeralda', 30],
      ['dorado', 50],
      ['sombra', 100]
    ];
    for (const [vid, req] of milestones) {
      if (prevCount < req && nextCount >= req) {
        setTimeout(() => showColorUnlockModal(avId, vid, req), 900);
        break;
      }
    }
  }

  function spawnFloatingEmote(name, emoji, avatarId = null, avatarVariant = 'base') {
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

  const SESSION_TTL_MS = 30 * 60 * 1000;
  let userLeftExplicitly = false;
  let reconnectTimer = null;
  let reconnectAttempts = 0;

  function saveRoomSession(code, playerId) {
    try {
      const payload = JSON.stringify({ code, playerId, name: state.playerName, savedAt: Date.now() });
      localStorage.setItem(SESSION_KEY, payload);
      sessionStorage.setItem(SESSION_KEY, payload);
    } catch {
      // ignore
    }
  }

  function loadRoomSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const sess = JSON.parse(raw);
      if (!sess?.code || !sess?.playerId) return null;
      if (sess.savedAt && Date.now() - sess.savedAt > SESSION_TTL_MS) {
        clearRoomSession();
        return null;
      }
      return sess;
    } catch {
      return null;
    }
  }

  function clearRoomSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }

  function cancelPendingReconnect() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    reconnectAttempts = 0;
  }

  function readProfile() {
    const name = ($('player-name')?.value || '').trim();
    state.playerName = name || 'Jugador 1';
    saveProfile();
  }

  function createDefaultRules() {
    return {
      categories: state.defaultCategories.length ? [...state.defaultCategories] : ['Nombre', 'Apellido', 'Animal', 'Ciudad o País', 'Color', 'Fruta o Verdura', 'Objeto / Cosa'],
      minToStop: 'all',
      roundTime: 60,
      totalRounds: 5,
      scoringMode: 'classic',
      ptsUnique: 10,
      ptsDuplicate: 5,
      ptsStopBonus: 0,
      ptsEmpty: 0,
      validationMode: 'vote',
      excludedLetters: [...state.defaultExcludedLetters]
    };
  }

  function isHost() {
    return state.room && state.playerId === state.room.hostId;
  }

  function attemptAutoReconnect(reasonText = 'Reconectando partida…') {
    if (userLeftExplicitly) return;
    const sess = loadRoomSession();
    const targetCode = state.room?.code || sess?.code;
    const targetPlayerId = state.playerId || sess?.playerId;
    if (!targetCode || !targetPlayerId) return;
    if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    if (reconnectAttempts >= 8) {
      hideLoading();
      showToast('No se pudo reconectar automáticamente. Ingresa el código para volver.');
      return;
    }

    reconnectAttempts += 1;
    const label =
      reconnectAttempts > 1
        ? `${reasonText} (intento ${reconnectAttempts})`
        : reasonText;
    showLoading(label);

    connectWS(() => {
      sendWS({
        type: 'rejoin_room',
        code: targetCode,
        playerId: targetPlayerId,
        name: state.playerName
      });
    }, label);
  }

  // WebSocket
  function connectWS(onOpen, loadingLabel = 'Conectando con STOPIX…') {
    userLeftExplicitly = false;
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      onOpen();
      return;
    }
    showLoading(loadingLabel);
    try {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${location.host}`);
      state.ws = ws;
      let opened = false;

      ws.onopen = () => {
        opened = true;
        cancelPendingReconnect();
        onOpen();
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        handleWSMessage(msg);
      };
      ws.onerror = () => {
        // onclose handles retry if in an active room
      };
      ws.onclose = () => {
        if (state.ws === ws) state.ws = null;
        if (userLeftExplicitly) {
          hideLoading();
          return;
        }
        const sess = loadRoomSession();
        const hasActiveRoom = !!(state.room || sess);
        if (hasActiveRoom && reconnectAttempts < 8) {
          const delay = Math.min(5000, 900 + reconnectAttempts * 700);
          showLoading('Pérdida de conexión · Reconectando partida…');
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            attemptAutoReconnect('Pérdida de conexión · Reconectando partida…');
          }, delay);
        } else {
          hideLoading();
          if (!opened) {
            showToast('Error al conectar con el servidor.');
          }
        }
      };
    } catch {
      hideLoading();
      showToast('Error al abrir conexión WebSocket.');
    }
  }

  function sendWS(payload) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify(payload));
    }
  }

  let pendingPinJoinCode = null;
  let pinModalMode = 'create'; // 'create' | 'edit'

  function handleWSMessage(msg) {
    if (msg.type === 'pin_required') {
      hideLoading();
      cancelPendingReconnect();
      pendingPinJoinCode = msg.code || '';
      const errEl = $('enter-pin-error');
      const descEl = $('enter-pin-desc');
      const inp = $('enter-pin-input');
      if (descEl) descEl.textContent = `Ingresa la contraseña de 4 dígitos para entrar a la sala ${pendingPinJoinCode}.`;
      if (errEl) errEl.classList.toggle('hidden', !msg.wrongPin);
      if (inp) {
        inp.value = '';
        setTimeout(() => inp.focus(), 60);
      }
      openModal('modal-enter-pin');
      return;
    }

    if (msg.type === 'error_msg') {
      hideLoading();
      cancelPendingReconnect();
      if (msg.message && (msg.message.includes('expiró') || msg.message.includes('reconectar'))) {
        clearRoomSession();
        state.room = null;
        state.playerId = null;
        showView('home');
      }
      showToast(msg.message);
      return;
    }

    if (msg.room) {
      state.room = msg.room;
    }

    switch (msg.type) {
      case 'room_joined':
        hideLoading();
        cancelPendingReconnect();
        state.playerId = msg.playerId;
        saveRoomSession(state.room.code, msg.playerId);
        if (msg.myAnswers && typeof msg.myAnswers === 'object') {
          state.answers = { ...state.answers, ...msg.myAnswers };
        }
        if (msg.reconnected) {
          showToast(`✅ Reconectado a la sala ${state.room.code}`);
        }
        if (state.room.phase === 'lobby') {
          state.lastRenderedRound = 0;
          state.lastRenderedLetter = '';
          renderLobby();
          showView('lobby');
        } else if (state.room.phase === 'playing') {
          state.lastRenderedRound = state.room.currentRound;
          state.lastRenderedLetter = state.room.currentLetter;
          renderPlayScreen(false);
          showView('play');
        } else if (state.room.phase === 'voting') {
          renderVoting(false);
          showView('voting');
        } else if (state.room.phase === 'results') {
          renderResults();
          showView('results');
        } else if (state.room.phase === 'gameover') {
          renderGameOver();
          showView('gameover');
        }
        break;

      case 'room_updated':
        syncViewWithRoomPhase();
        if (state.room.phase === 'lobby') {
          renderLobby();
        } else if (state.room.phase === 'voting') {
          renderVoting(false);
        } else if (state.room.phase === 'results') {
          renderResults();
        }
        if (!$('modal-play-drawer').classList.contains('hidden') && state.activeDrawer === 'players') {
          renderPlayDrawer('players');
        }
        break;

      case 'chat_updated':
        renderChat();
        if (!$('modal-play-drawer').classList.contains('hidden') && state.activeDrawer === 'chat') {
          renderPlayDrawer('chat');
        }
        break;

      case 'round_started':
        hideLoading();
        hidePhaseBanner();
        state.answers = {};
        state.lastRenderedRound = state.room.currentRound;
        state.lastRenderedLetter = state.room.currentLetter;
        renderPlayScreen(true);
        showView('play');
        runLetterReveal(state.room.currentLetter, state.room.currentRound);
        break;

      case 'timer_tick':
        syncViewWithRoomPhase();
        if (state.room?.currentLetter && $('play-letter')) {
          $('play-letter').textContent = state.room.currentLetter;
        }
        updateTimerDisplay(state.room.timeLeft, state.room.rules.roundTime);
        break;

      case 'stop_called': {
        playSound('stop');
        // Lock all inputs immediately and flush answers
        document.querySelectorAll('#answers-form input').forEach((inp) => (inp.disabled = true));
        if ($('btn-stop')) $('btn-stop').disabled = true;
        sendWS({ type: 'update_answers', answers: state.answers });

        const stopper = state.room.players.find((p) => p.id === msg.stoppedBy);
        const stopperName = msg.stoppedByName || (stopper ? stopper.name : 'Alguien');
        showPhaseBanner({
          theme: 'stop',
          badge: '✋ ¡STOP!',
          highlight: stopperName,
          title: '¡DETUVO LA RONDA!',
          sub: 'Preparando validación de respuestas…',
          avatarId: msg.avatarId || stopper?.avatarId || 'kairo',
          avatarVariant: msg.avatarVariant || stopper?.avatarVariant || 'base',
          durationMs: 2400
        });
        break;
      }

      case 'round_time_up':
        playSound('stop');
        document.querySelectorAll('#answers-form input').forEach((inp) => (inp.disabled = true));
        if ($('btn-stop')) $('btn-stop').disabled = true;
        sendWS({ type: 'update_answers', answers: state.answers });
        showPhaseBanner({
          theme: 'time',
          badge: '⏱ ¡TIEMPO!',
          highlight: 'RONDA FINALIZADA',
          title: 'Se acabó el tiempo',
          sub: 'Pasando a validar las respuestas…',
          durationMs: 2200
        });
        break;

      case 'voting_cat_done':
        playSound('vote');
        showPhaseBanner({
          theme: 'vote',
          badge: msg.isLast ? '✓ FIN DE VOTACIÓN' : 'SIGUIENTE TEMA',
          highlight: msg.isLast
            ? 'CALCULANDO PUNTAJES'
            : tCat(msg.nextCategory || '').toUpperCase(),
          title: `✓ ${tCat(msg.completedCategory || '')} validado`,
          sub: msg.isLast ? 'Preparando ranking de la ronda…' : 'Prepárate para validar',
          durationMs: 1150
        });
        break;

      case 'voting_started':
        hidePhaseBanner();
        closeModal('modal-play-drawer');
        playSound('vote');
        renderVoting(true);
        showView('voting');
        break;

      case 'voting_step':
        hidePhaseBanner();
        playSound('tick');
        renderVoting(true);
        showView('voting');
        break;

      case 'voting_tick':
        syncViewWithRoomPhase();
        updateVotingTimer(state.room.votingTimeLeft, state.room.votingDuration || 15);
        break;

      case 'results_tick':
        syncViewWithRoomPhase();
        updateResultsTimer(state.room.resultsTimeLeft, state.room.resultsDuration || 12);
        break;

      case 'player_reported':
        if (state.room.phase === 'voting') renderVoting(false);
        showToast(`🚩 Reporte registrado (${msg.count}/${msg.threshold})`);
        break;

      case 'player_kicked':
        showToast(`🚫 ${msg.kickedName} fue expulsado de la sala por reportes.`);
        if (state.room.phase === 'voting') renderVoting(false);
        else if (state.room.phase === 'lobby') renderLobby();
        break;

      case 'kicked':
        userLeftExplicitly = true;
        cancelPendingReconnect();
        hidePhaseBanner();
        clearRoomSession();
        if (state.ws) state.ws.close();
        state.room = null;
        state.playerId = null;
        closeModal('modal-play-drawer');
        showView('home');
        showToast(msg.message || 'Fuiste expulsado de la sala por reportes.');
        break;

      case 'round_results':
        hidePhaseBanner();
        closeModal('modal-play-drawer');
        playSound('win');
        renderResults();
        showView('results');
        break;

      case 'player_emote':
        if (msg.emoji) {
          spawnFloatingEmote(msg.name || '', msg.emoji, msg.avatarId, msg.avatarVariant || 'base');
        }
        break;

      case 'game_over':
        hidePhaseBanner();
        closeModal('modal-play-drawer');
        playSound('gameover');
        renderGameOver();
        showView('gameover');
        recordLocalMatchFinished();
        break;
    }
  }

  function syncViewWithRoomPhase() {
    const room = state.room;
    if (!room) return;
    const phase = room.phase;
    if (phase === 'playing') {
      const notOnPlay = !views.play?.classList.contains('active');
      const roundChanged = state.lastRenderedRound !== room.currentRound || state.lastRenderedLetter !== room.currentLetter;
      if (notOnPlay || roundChanged) {
        hidePhaseBanner();
        closeModal('modal-play-drawer');
        if (roundChanged) {
          state.answers = {};
          state.lastRenderedRound = room.currentRound;
          state.lastRenderedLetter = room.currentLetter;
        }
        renderPlayScreen(false);
        showView('play');
      }
    } else if (phase === 'voting' && !views.voting?.classList.contains('active')) {
      hidePhaseBanner();
      closeModal('modal-play-drawer');
      renderVoting(false);
      showView('voting');
    } else if (phase === 'results' && !views.results?.classList.contains('active')) {
      hidePhaseBanner();
      closeModal('modal-play-drawer');
      renderResults();
      showView('results');
    } else if (phase === 'gameover' && !views.gameover?.classList.contains('active')) {
      hidePhaseBanner();
      closeModal('modal-play-drawer');
      renderGameOver();
      showView('gameover');
    } else if (phase === 'lobby' && !views.lobby?.classList.contains('active')) {
      hidePhaseBanner();
      renderLobby();
      showView('lobby');
    }
  }

  // Public & Private Rooms Browser (Compact Expandable Accordion Cards)
  let selectedRoomsFilter = 'public'; // 'public' | 'private'
  let cachedPublicRooms = [];
  let cachedPrivateRooms = [];
  let expandedRoomCode = null;

  function formatRoomRuleScore(mode) {
    if (mode === 'arcade') return '⚡ Arcade (+5 STOP)';
    if (mode === 'strict') return '⚔️ Estricta (-2)';
    if (mode === 'custom') return '⚙️ Personalizada';
    return '⭐ Clásica (10/5)';
  }

  function formatMinToStop(val) {
    if (val === '0' || val === 0) return '✋ STOP: Libre';
    if (val === 'half') return '✋ STOP: Mitad';
    return '✋ STOP: Todas (100%)';
  }

  function renderRoomsList() {
    const listEl = $('public-rooms-list');
    const titleEl = $('rooms-list-title');
    if (!listEl) return;

    const isPub = selectedRoomsFilter === 'public';
    if (titleEl) {
      titleEl.textContent = isPub
        ? t('open_rooms_title', 'Salas públicas abiertas')
        : t('open_private_rooms', 'Salas privadas abiertas');
    }

    const rooms = isPub ? cachedPublicRooms : cachedPrivateRooms;
    if (!rooms.length) {
      const emptyMsg = isPub
        ? t('empty_rooms', 'No hay salas públicas abiertas. ¡Crea la primera arriba!')
        : t('empty_private_rooms', 'No hay salas privadas activas ahora. ¡Crea una arriba!');
      listEl.innerHTML = `<div class="empty-rooms-msg">${escapeHtml(emptyMsg)}</div>`;
      return;
    }

    listEl.innerHTML = '';
    rooms.forEach((r) => {
      const isExpanded = expandedRoomCode === r.code;
      const isPlaying = r.phase !== 'lobby';
      const isFull = r.playerCount >= r.maxPlayers;
      const canJoin = !isPlaying && !isFull;
      const card = document.createElement('div');
      card.className = `room-card-rich ${r.isOfficial ? 'is-official' : ''} ${isPlaying ? 'is-playing' : ''} ${isExpanded ? 'expanded' : ''}`;

      let statusHtml = '';
      if (r.phase === 'lobby') {
        if (typeof r.lobbyCountdown === 'number' && r.lobbyCountdown > 0) {
          statusHtml = `<span class="room-status-badge countdown">⏳ ${r.lobbyCountdown}s</span>`;
        } else {
          statusHtml = `<span class="room-status-badge waiting">${escapeHtml(t('status_waiting', '🟢 En espera'))}</span>`;
        }
      } else {
        statusHtml = `<span class="room-status-badge playing">🎮 R${r.currentRound}/${r.totalRounds}</span>`;
      }

      const pinBadge = !r.isPublic && r.hasPin
        ? `<span class="room-status-badge pin">🔑 PIN</span>`
        : '';

      const valLabel = r.validationMode === 'auto' ? t('val_auto', '🤖 Automática') : t('val_vote', '🗳️ Votación');
      const timeShort = r.roundTime > 0 ? `${r.roundTime}s` : '∞';
      const allCats = (r.categories && r.categories.length ? r.categories : r.categoriesPreview || []).map((c) => tCat(c));

      const btnClass = isPlaying
        ? 'btn-in-game'
        : isFull
          ? 'btn-room-full'
          : (r.hasPin ? 'btn-amber' : 'btn-emerald');
      const btnLabel = isPlaying
        ? t('status_in_game', '🎮 En juego')
        : isFull
          ? t('status_full', 'Llena')
          : (r.hasPin ? `🔑 ${t('btn_enter', 'Entrar')}` : t('btn_enter', 'Entrar →'));

      card.innerHTML = `
        <div class="room-card-summary">
          <button type="button" class="room-card-toggle" aria-expanded="${isExpanded ? 'true' : 'false'}">
            <div class="room-card-title-row">
              <strong class="room-card-name">${escapeHtml(r.name)}</strong>
              ${pinBadge}
            </div>
            <div class="room-card-meta-line">
              <span>👥 ${r.playerCount}/${r.maxPlayers} · ${r.categoriesCount} temas · ${timeShort}</span>
              ${statusHtml}
              <span class="room-expand-chevron" aria-hidden="true">${isExpanded ? '▴' : '▾'}</span>
            </div>
          </button>
          <button type="button" class="btn ${btnClass} room-join-btn" ${canJoin ? '' : 'disabled'}>${escapeHtml(btnLabel)}</button>
        </div>
        <div class="room-card-details ${isExpanded ? '' : 'hidden'}">
          <div class="room-rule-pills">
            <span class="room-rule-pill">⏱ ${timeShort}</span>
            <span class="room-rule-pill">🔁 ${r.totalRounds} rondas</span>
            <span class="room-rule-pill">${valLabel}</span>
            <span class="room-rule-pill">${formatRoomRuleScore(r.scoringMode)}</span>
            <span class="room-rule-pill">${formatMinToStop(r.minToStop)}</span>
          </div>
          <div class="room-topics-full">
            <strong>🎯 Temas (${r.categoriesCount}):</strong> ${escapeHtml(allCats.join(' · '))}
          </div>
        </div>
      `;

      const toggleBtn = card.querySelector('.room-card-toggle');
      if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
          playSound('tick');
          expandedRoomCode = expandedRoomCode === r.code ? null : r.code;
          renderRoomsList();
        });
      }

      const joinBtn = card.querySelector('.room-join-btn');
      if (joinBtn && canJoin) {
        joinBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          playSound('tick');
          readProfile();
          connectWS(() => {
            sendWS({
              type: 'join_room',
              code: r.code,
              name: state.playerName,
              avatarId: state.selectedAvatar,
              avatarVariant: state.selectedVariant,
              rank: getPlayerRankBadge()
            });
          }, 'Entrando a sala…');
        });
      }
      listEl.appendChild(card);
    });
  }

  let roomsLoadedOnce = false;
  async function fetchPublicRooms(retryCount = 0) {
    const listEl = $('public-rooms-list');
    if (!roomsLoadedOnce && listEl && !cachedPublicRooms.length && !cachedPrivateRooms.length) {
      listEl.innerHTML = '<div class="empty-rooms-msg">⏳ Cargando salas…</div>';
    }
    try {
      const res = await fetch('/api/rooms', { cache: 'no-store' });
      if (!res.ok) throw new Error('rooms_fetch_failed');
      const data = await res.json();
      cachedPublicRooms = data.publicRooms || data.rooms || [];
      cachedPrivateRooms = data.privateRooms || [];
      roomsLoadedOnce = true;
      renderRoomsList();
    } catch {
      if (retryCount < 2) {
        setTimeout(() => fetchPublicRooms(retryCount + 1), 800);
      } else if (!roomsLoadedOnce) {
        renderRoomsList();
      }
    }
  }

  // Avatar Showcase & Modal Picker (with Per-Character Color Unlocks!)
  function renderAvatarPicker() {
    if (!isVariantUnlocked(state.selectedAvatar, state.selectedVariant)) {
      state.selectedVariant = 'base';
    }
    const av = getAvatar(state.selectedAvatar);
    const avName = tAvatarName(av);
    const homePreview = $('avatar-preview-box');
    if (homePreview) {
      homePreview.innerHTML = renderAvatarImg(state.selectedAvatar, state.selectedVariant, 'avatar-sprite');
    }
    const label = $('avatar-selected-label');
    if (label) {
      const v = getVariant(state.selectedVariant);
      label.textContent = v.id === 'base' ? avName : `${avName} · ${tVariantName(v)}`;
    }

    const modalPreview = $('modal-avatar-preview');
    if (modalPreview) {
      modalPreview.innerHTML = renderAvatarImg(state.selectedAvatar, state.selectedVariant, 'avatar-sprite');
    }
    const modalName = $('modal-avatar-name');
    if (modalName) {
      const v = getVariant(state.selectedVariant);
      modalName.textContent = v.id === 'base' ? avName : `${avName} (${tVariantName(v)})`;
    }
    const modalPack = $('modal-avatar-pack');
    if (modalPack) {
      const pObj = state.avatarPacks.find((p) => p.id === av.pack);
      if (pObj) modalPack.textContent = tPackName(pObj);
    }

    const varContainer = $('avatar-variant-picker');
    if (varContainer) {
      varContainer.innerHTML = '';
      const playedWithChar = getAvatarMatchCount(state.selectedAvatar);
      state.avatarVariants.forEach((v) => {
        const vName = tVariantName(v);
        const unlocked = isVariantUnlocked(state.selectedAvatar, v.id);
        const req = getVariantReq(v.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `variant-dot ${state.selectedVariant === v.id ? 'selected' : ''} ${unlocked ? '' : 'locked'}`;
        btn.style.backgroundColor = v.swatch;
        btn.title = unlocked ? vName : `🔒 ${vName} (${playedWithChar}/${req} partidas)`;
        btn.setAttribute('aria-label', btn.title);
        if (!unlocked) {
          btn.textContent = '🔒';
        }
        btn.addEventListener('click', () => {
          if (!unlocked) {
            showToast(`🔒 Juega ${req} partidas con ${avName} para desbloquear ${vName} (${playedWithChar}/${req})`);
            return;
          }
          playSound('tick');
          state.selectedVariant = v.id;
          saveProfile();
          renderAvatarPicker();
        });
        varContainer.appendChild(btn);
      });
    }

    const unlockHintEl = $('variant-unlock-hint');
    if (unlockHintEl) {
      const playedWithChar = getAvatarMatchCount(state.selectedAvatar);
      const nextLock = getNextLockedVariant(state.selectedAvatar);
      if (nextLock) {
        unlockHintEl.textContent = `🎮 ${playedWithChar} partidas con ${avName} · Próximo color: ${tVariantName(nextLock.variant)} (${nextLock.played}/${nextLock.req})`;
      } else {
        unlockHintEl.textContent = `✨ ¡Todos los colores desbloqueados con ${avName}! (${playedWithChar} partidas)`;
      }
    }

    const tabsEl = $('avatar-pack-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = '';
      state.avatarPacks.forEach((pack) => {
        const count = state.avatars.filter((a) => a.pack === pack.id).length;
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = `pack-tab ${state.selectedPack === pack.id ? 'active' : ''}`;
        tab.textContent = `${tPackName(pack)} (${count})`;
        tab.addEventListener('click', () => {
          state.selectedPack = pack.id;
          saveProfile();
          renderAvatarPicker();
        });
        tabsEl.appendChild(tab);
      });
    }

    const container = $('avatar-picker');
    if (container) {
      container.innerHTML = '';
      const filtered = state.avatars.filter((a) => !a.pack || a.pack === state.selectedPack);
      filtered.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `avatar-option ${state.selectedAvatar === item.id ? 'selected' : ''}`;
        const itemVar = isVariantUnlocked(item.id, state.selectedVariant) ? state.selectedVariant : 'base';
        btn.innerHTML = `${renderAvatarImg(item.id, itemVar, 'avatar-sprite-card')}<span class="avatar-name">${escapeHtml(tAvatarName(item))}</span>`;
        btn.addEventListener('click', () => {
          playSound('tick');
          state.selectedAvatar = item.id;
          if (!isVariantUnlocked(item.id, state.selectedVariant)) {
            state.selectedVariant = 'base';
          }
          saveProfile();
          renderAvatarPicker();
        });
        container.appendChild(btn);
      });
    }
  }

  // Lobby Render (Toggleable Topics Grid — Zero Country Presets!)
  function updateRules(partial) {
    if (!isHost()) return;
    state.room.rules = { ...state.room.rules, ...partial };
    sendWS({ type: 'update_rules', rules: partial });
    renderLobby();
  }

  function renderLobby() {
    const room = state.room;
    if (!room) return;
    const host = isHost();

    $('room-code-display').textContent = room.code;
    const pubBtn = $('btn-toggle-public');
    if (pubBtn) {
      pubBtn.textContent = room.isPublic ? '🌐 Pública' : '🔒 Privada';
      pubBtn.classList.toggle('is-public', !!room.isPublic);
      pubBtn.classList.toggle('is-private', !room.isPublic);
      pubBtn.disabled = !host;
    }
    const pinBtn = $('btn-lobby-pin');
    if (pinBtn) {
      const showPinBtn = !room.isPublic && (host || room.hasPin);
      pinBtn.classList.toggle('hidden', !showPinBtn);
      pinBtn.classList.toggle('has-pin', !!room.hasPin);
      pinBtn.disabled = !host;
      if (room.hasPin) {
        pinBtn.textContent = host && room.pin ? `🔑 PIN: ${room.pin}` : '🔑 Protegida';
      } else {
        pinBtn.textContent = '🔑 Sin clave (+)';
      }
    }

    $('btn-add-bot')?.classList.toggle('hidden', !host);
    $('btn-start-game').classList.toggle('hidden', !host || !!room.isOfficial);
    $('cat-add-controls').classList.toggle('hidden', !host || !!room.isOfficial);
    $('rules-lock-hint').textContent = room.isOfficial
      ? 'Reglas oficiales Clásicas'
      : (host ? t('tap_to_toggle', 'Toca para activar') : t('host_only_edits', 'Solo el anfitrión edita'));

    const cdBar = $('official-countdown-bar');
    const cdText = $('official-countdown-text');
    if (cdBar && cdText) {
      if (room.isOfficial) {
        cdBar.classList.remove('hidden');
        if (typeof room.lobbyCountdown === 'number' && room.lobbyCountdown > 0) {
          cdText.textContent = `La partida inicia en ${room.lobbyCountdown}s…`;
        } else {
          cdText.textContent = 'Esperando jugadores para iniciar…';
        }
      } else {
        cdBar.classList.add('hidden');
      }
    }

    // Players (Arcade Cards) — only rebuild DOM when players actually change (prevents 1s countdown flicker/broken imgs!)
    $('player-count').textContent = room.players.length;
    if ($('tab-player-count')) $('tab-player-count').textContent = room.players.length;
    const playersSig = `${room.code}|${room.hostId}|${room.isOfficial ? 1 : 0}|${host ? 1 : 0}|` +
      room.players.map((p) => `${p.id}:${p.name}:${p.avatarId}:${p.avatarVariant || 'base'}:${p.rank || ''}:${p.isBot ? 1 : 0}`).join(',');
    const pList = $('lobby-players-list');
    if (pList.dataset.playersSig !== playersSig) {
      pList.dataset.playersSig = playersSig;
      pList.innerHTML = '';
      room.players.forEach((p, idx) => {
        const li = document.createElement('li');
        const showHostBadge = !room.isOfficial && p.id === room.hostId;
        li.className = `player-card-arcade ${showHostBadge ? 'is-host' : ''}`;
        li.style.animationDelay = `${Math.min(idx, 12) * 35}ms`;
        li.innerHTML = `
          <div class="player-card-sprite-wrap">${renderAvatarImg(p.avatarId, p.avatarVariant, 'avatar-sprite')}</div>
          <span class="player-card-name">${escapeHtml(p.name)}</span>
          <div>
            ${p.rank ? `<span class="player-rank-tag">${escapeHtml(p.rank)}</span>` : ''}
            ${showHostBadge ? '<span class="player-role-badge">Anfitrión</span>' : ''}
            ${!room.isPublic && p.isBot ? '<span class="player-bot-badge">BOT</span>' : ''}
          </div>
        `;
        if (host && p.id !== room.hostId) {
          const rm = document.createElement('button');
          rm.className = 'player-card-remove';
          rm.textContent = '×';
          rm.title = 'Quitar';
          rm.addEventListener('click', () => sendWS({ type: 'remove_player', targetId: p.id }));
          li.appendChild(rm);
        }
        pList.appendChild(li);
      });
    }

    // Combine suggested topics + any custom topics currently active
    const activeSet = new Set(room.rules.categories);
    const allTopics = Array.from(new Set([...room.rules.categories, ...state.suggestedCategories]));
    $('cat-count').textContent = room.rules.categories.length;
    if ($('tab-cat-count')) $('tab-cat-count').textContent = room.rules.categories.length;

    const catList = $('categories-list');
    catList.innerHTML = '';
    allTopics.forEach((topic) => {
      const isActive = activeSet.has(topic);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !host;
      btn.className = `topic-pill ${isActive ? 'active' : ''}`;
      btn.innerHTML = `<span>${escapeHtml(tCat(topic))}</span><span class="topic-pill-check">${isActive ? '✓' : '+'}</span>`;
      btn.addEventListener('click', () => {
        if (!host) return;
        let next;
        if (isActive) {
          next = room.rules.categories.filter((c) => c !== topic);
        } else {
          if (room.rules.categories.length >= 15) {
            showToast('Máximo 15 temas por ronda.');
            return;
          }
          next = [...room.rules.categories, topic];
        }
        playSound('tick');
        updateRules({ categories: next });
      });
      catList.appendChild(btn);
    });

    // Tactile Rule Pills
    document.querySelectorAll('.segmented-pills').forEach((group) => {
      const key = group.dataset.ruleKey;
      const currentVal = String(room.rules[key]);
      group.querySelectorAll('.seg-pill').forEach((pill) => {
        pill.classList.toggle('active', pill.dataset.ruleVal === currentVal);
        pill.disabled = !host;
      });
    });

    const ptsU = $('pts-unique');
    const ptsD = $('pts-duplicate');
    const ptsS = $('pts-stop');
    const ptsE = $('pts-empty');
    if (ptsU) { ptsU.value = room.rules.ptsUnique ?? 10; ptsU.disabled = !host; }
    if (ptsD) { ptsD.value = room.rules.ptsDuplicate ?? 5; ptsD.disabled = !host; }
    if (ptsS) { ptsS.value = room.rules.ptsStopBonus ?? 0; ptsS.disabled = !host; }
    if (ptsE) { ptsE.value = room.rules.ptsEmpty ?? 0; ptsE.disabled = !host; }

    const scoreDesc = $('scoring-mode-desc');
    if (scoreDesc) {
      const descMap = {
        classic: 'Como el Stop tradicional: Única 10 pts · Repetida 5 pts · Sin bono STOP.',
        arcade: 'Única: 15 pts · Repetida: 5 pts · Quien grita STOP gana +5 pts extra.',
        strict: 'Modo difícil: Única 10 pts · Repetida 0 pts · Casilla vacía resta -2 pts.',
        custom: `Personalizada: Única ${room.rules.ptsUnique ?? 10} · Repetida ${room.rules.ptsDuplicate ?? 5} · STOP +${room.rules.ptsStopBonus ?? 0} · Vacía ${room.rules.ptsEmpty ?? 0}.`
      };
      scoreDesc.textContent = descMap[room.rules.scoringMode] || descMap.classic;
    }

    // Letters
    const lettersGrid = $('letters-grid');
    lettersGrid.innerHTML = '';
    const excluded = new Set(room.rules.excludedLetters || []);
    state.allLetters.forEach((letter) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !host;
      btn.className = `letter-toggle ${excluded.has(letter) ? 'excluded' : ''}`;
      btn.textContent = letter;
      btn.addEventListener('click', () => {
        const nextSet = new Set(room.rules.excludedLetters || []);
        if (nextSet.has(letter)) nextSet.delete(letter);
        else nextSet.add(letter);
        updateRules({ excludedLetters: Array.from(nextSet) });
      });
      lettersGrid.appendChild(btn);
    });

    renderChat();
  }

  function renderChat() {
    const box = $('chat-messages');
    if (!box || !state.room) return;
    const msgs = state.room.chat || [];
    if (!msgs.length) {
      box.innerHTML = '<div class="muted-text-sm">Sin mensajes aún. ¡Saluda a la sala!</div>';
      return;
    }
    box.innerHTML = msgs
      .map((m) => `<div class="chat-msg"><strong>${renderAvatarImg(m.avatarId, m.avatarVariant, 'avatar-sprite-xs')} ${escapeHtml(m.name)}:</strong>${escapeHtml(m.text)}</div>`)
      .join('');
    box.scrollTop = box.scrollHeight;
  }

  // Play Screen (Stopots 2-Column Compact Grid!)
  function renderPlayScreen(withRoulette = false) {
    const room = state.room;
    const badge = $('letter-octagon-badge');
    if (badge) {
      badge.style.animation = 'none';
      void badge.offsetWidth;
      badge.style.animation = '';
    }
    $('play-letter').textContent = room.currentLetter;
    $('play-round-badge').textContent = `${room.currentRound}/${room.rules.totalRounds}`;
    updateTimerDisplay(room.timeLeft, room.rules.roundTime);

    const form = $('answers-form');
    form.onsubmit = (e) => e.preventDefault();
    form.innerHTML = '';

    room.rules.categories.forEach((cat, idx) => {
      const card = document.createElement('div');
      card.className = 'answer-card';
      const inputId = `ans-input-${idx}`;
      card.innerHTML = `
        <label for="${inputId}">${escapeHtml(tCat(cat))}</label>
        <input type="text" id="${inputId}" enterkeyhint="next" placeholder="${room.currentLetter}…" value="${escapeHtml(state.answers[cat] || '')}" />
      `;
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
        const val = input.value.trim();
        card.classList.remove('valid-card', 'mismatch-card');
        if (val.length > 0) {
          card.classList.add(startsWithLetter(val, room.currentLetter) ? 'valid-card' : 'mismatch-card');
        }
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

  function updateStopButtonState() {
    const room = state.room;
    const total = room.rules.categories.length;
    const filled = Object.values(state.answers).filter((v) => v && v.trim().length > 0).length;

    let required = 0;
    if (room.rules.minToStop === 'half') required = Math.ceil(total / 2);
    else if (room.rules.minToStop === 'all') required = total;

    const btn = $('btn-stop');
    const hint = $('stop-requirement-hint');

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

  let letterRevealToken = 0;
  let letterRevealTimers = [];

  function cancelLetterReveal() {
    letterRevealToken += 1;
    letterRevealTimers.forEach((id) => clearTimeout(id));
    letterRevealTimers = [];
  }

  function runLetterReveal(targetLetter, roundNum) {
    cancelLetterReveal();
    const myToken = letterRevealToken;

    const overlay = $('letter-reveal-overlay');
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

    overlay.classList.remove('hidden', 'exiting');
    frame.classList.remove('locked', 'fly-up');
    charEl.classList.add('spinning');
    if (roundEl) roundEl.textContent = `RONDA ${roundNum || 1}`;
    if (subEl) subEl.textContent = 'Sorteando letra…';

    let step = 0;
    let lastRand = '';
    const delays = [50, 55, 65, 75, 90, 110, 130, 160, 195, 235, 280];
    const schedule = (fn, ms) => {
      const id = setTimeout(() => {
        if (myToken !== letterRevealToken) return;
        fn();
      }, ms);
      letterRevealTimers.push(id);
    };

    const tick = () => {
      if (myToken !== letterRevealToken) return;
      const authLetter = (state.room && state.room.currentLetter) || targetLetter;

      if (step < delays.length) {
        let nextChar = pool[Math.floor(Math.random() * pool.length)];
        if (pool.length > 1 && nextChar === lastRand) {
          nextChar = pool[(pool.indexOf(nextChar) + 1) % pool.length];
        }
        // Never flash the real target letter on the final decoy tick right before locking
        if (step === delays.length - 1 && pool.length > 1 && nextChar === authLetter) {
          nextChar = pool[(pool.indexOf(nextChar) + 1) % pool.length];
        }
        lastRand = nextChar;
        charEl.textContent = nextChar;
        // Keep spinning motion until final lock so decoy letters are never mistaken for the chosen letter
        if (step >= delays.length - 3) {
          playSound('tick');
        } else if (step % 2 === 0) {
          playSound('tick');
        }
        const wait = delays[step++];
        schedule(tick, wait);
      } else {
        // Always lock onto the authoritative room letter and sync the board badge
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
  }

  function updateTimerDisplay(timeLeft, totalTime) {
    const timerEl = $('play-timer');
    const barEl = $('timer-bar-fill');
    if (!totalTime || totalTime <= 0) {
      timerEl.textContent = '∞';
      timerEl.classList.remove('urgent');
      barEl.style.width = '100%';
      barEl.classList.remove('urgent', 'warn');
      return;
    }
    timerEl.textContent = `${timeLeft}s`;
    const pct = Math.max(0, Math.min(100, (timeLeft / totalTime) * 100));
    barEl.style.width = `${pct}%`;
    const isUrgent = timeLeft <= 10;
    const isWarn = !isUrgent && pct <= 40;
    timerEl.classList.toggle('urgent', isUrgent);
    barEl.classList.toggle('urgent', isUrgent);
    barEl.classList.toggle('warn', isWarn);
    if (timeLeft > 0 && timeLeft <= 5) playSound('tick');
  }

  function renderPlayDrawer(mode) {
    state.activeDrawer = mode;
    const body = $('drawer-body');
    const title = $('drawer-title');
    if (!state.room) return;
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

  // Voting, Results & Podium
  function updateVotingTimer(timeLeft, totalTime) {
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

  function renderVoting(animateStep = false) {
    const room = state.room;
    if (!room) return;
    const cats = room.rules.categories || [];
    const idx = Math.min(Math.max(0, room.votingIndex || 0), Math.max(0, cats.length - 1));
    const currentCat = cats[idx] || '';

    $('vote-letter').textContent = room.currentLetter;
    if ($('vote-round-chip')) {
      $('vote-round-chip').textContent = `R${room.currentRound}/${room.rules.totalRounds}`;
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

    // Group identical answers (case/accent insensitive) so repeated words only appear ONCE and stay 100% anonymous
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
        card.className = 'vote-pill-card';
        card.style.animationDelay = `${i * 45}ms`;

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
            playSound('stop');
            sendWS({ type: 'report_player', targetIds: otherAuthorIds });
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

  function updateResultsTimer(timeLeft, totalTime) {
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

  function renderResults() {
    const room = state.room;
    if (!room) return;
    $('results-title').textContent = `RANKING DE LA RONDA ${room.currentRound}/${room.rules.totalRounds}`;
    const stopper = room.players.find((p) => p.id === room.stoppedBy);
    $('results-subtitle').textContent = stopper
      ? `Letra ${room.currentLetter} · ${stopper.name} presionó STOP`
      : `Letra ${room.currentLetter} · Tiempo terminado`;

    // Sort strictly by points earned in THIS round!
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

    // Collapsible detailed word-by-word table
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

    // Ready button ("TODO LISTO")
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

  function renderGameOver() {
    const sorted = [...state.room.players].sort((a, b) => b.score - a.score);
    // Compute real competition ranks (ties share the same rank: 1, 1, 3...)
    const ranked = [];
    sorted.forEach((p, idx) => {
      const place = idx > 0 && p.score === sorted[idx - 1].score ? ranked[idx - 1].place : idx + 1;
      ranked.push({ player: p, place });
    });

    const winnersCount = ranked.filter((r) => r.place === 1).length;
    const stage = $('podium-stage');
    const restWrap = $('podium-rest-wrap');
    const restList = $('podium-rest-list');

    // Remove previous tie badge if any
    stage?.parentElement?.querySelector('.podium-tie-badge')?.remove();
    if (winnersCount > 1 && stage) {
      const tieBadge = document.createElement('span');
      tieBadge.className = 'podium-tie-badge';
      tieBadge.textContent = `🤝 ¡EMPATE EN EL 1° LUGAR! (${winnersCount} ganadores)`;
      stage.parentElement.insertBefore(tieBadge, stage);
    }

    if (stage) {
      stage.innerHTML = '';
      // Display order: slot 2 (left), slot 1 (center), slot 3 (right)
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

    // 4th entry onwards table (preserving tied rank numbers!)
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

    $('btn-play-again').classList.toggle('hidden', !isHost());
  }

  function requestLeaveRoom() {
    const msgEl = $('confirm-leave-msg');
    if (msgEl) {
      const inMatch = state.room && ['playing', 'voting', 'results'].includes(state.room.phase);
      msgEl.textContent = inMatch
        ? 'Hay una partida en curso. ¿Seguro que deseas salir de la sala?'
        : '¿Seguro que deseas salir de la sala actual?';
    }
    openModal('modal-confirm-leave');
  }

  function leaveCurrentRoom() {
    userLeftExplicitly = true;
    cancelPendingReconnect();
    hidePhaseBanner();
    clearRoomSession();
    if (state.ws) state.ws.close();
    state.room = null;
    state.playerId = null;
    closeModal('modal-play-drawer');
    closeModal('modal-confirm-leave');
    showView('home');
  }

  function createOnlineRoom(isPublic, pin = '') {
    readProfile();
    connectWS(() => {
      sendWS({
        type: 'create_room',
        name: state.playerName,
        avatarId: state.selectedAvatar,
        avatarVariant: state.selectedVariant,
        rank: getPlayerRankBadge(),
        isPublic,
        pin: !isPublic ? pin : '',
        rules: createDefaultRules()
      });
    }, isPublic ? 'Creando sala pública…' : 'Creando sala privada…');
  }

  function openPrivatePinModal(mode = 'create') {
    pinModalMode = mode;
    const titleEl = $('pin-modal-title');
    const descEl = $('pin-modal-desc');
    const inp = $('private-pin-input');
    const withLabel = $('btn-pin-with-label');
    const withoutBtn = $('btn-pin-without');

    if (mode === 'create') {
      if (titleEl) titleEl.textContent = '🔒 Crear Sala Privada';
      if (descEl) descEl.textContent = '¿Quieres proteger tu sala privada con una contraseña numérica de 4 dígitos?';
      if (withLabel) withLabel.textContent = 'CREAR CON CONTRASEÑA';
      if (withoutBtn) withoutBtn.textContent = 'Crear sin contraseña';
      if (inp) inp.value = '';
    } else {
      const currentPin = (state.room && state.room.pin) || '';
      if (titleEl) titleEl.textContent = '🔑 Contraseña de Sala Privada';
      if (descEl) descEl.textContent = currentPin
        ? `Contraseña actual: ${currentPin}. Ingresa 4 dígitos nuevos para cambiarla o quítala abajo.`
        : 'Agrega una contraseña numérica de 4 dígitos para proteger esta sala privada.';
      if (withLabel) withLabel.textContent = 'GUARDAR CONTRASEÑA';
      if (withoutBtn) withoutBtn.textContent = currentPin ? 'Quitar contraseña' : 'Mantener sin contraseña';
      if (inp) inp.value = currentPin;
    }
    openModal('modal-private-pin');
    if (inp) setTimeout(() => inp.focus(), 60);
  }

  function bindEvents() {
    // Save name automatically as user types
    $('player-name')?.addEventListener('input', () => {
      const val = ($('player-name').value || '').trim();
      state.playerName = val || 'Jugador 1';
      saveProfile();
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.add('hidden');
      });
    });

    // Confirm Leave modal
    $('btn-confirm-leave-yes')?.addEventListener('click', leaveCurrentRoom);

    // Graduable Sound Volume modal (Home + In-Game)
    $('btn-sound-toggle')?.addEventListener('click', () => openModal('modal-sound'));
    document.querySelectorAll('[data-open-sound]').forEach((btn) => {
      btn.addEventListener('click', () => openModal('modal-sound'));
    });
    $('volume-slider')?.addEventListener('input', (e) => {
      applySoundVolume(e.target.value);
      saveProfile();
    });
    $('volume-slider')?.addEventListener('change', () => {
      if (soundVolume > 0) playSound('tick');
    });
    $('btn-volume-mute')?.addEventListener('click', () => {
      if (soundVolume > 0) {
        applySoundVolume(0);
      } else {
        applySoundVolume(lastNonZeroVolume > 0 ? lastNonZeroVolume : 80);
        playSound('tick');
      }
      saveProfile();
    });
    $('btn-volume-test')?.addEventListener('click', () => {
      if (soundVolume === 0) applySoundVolume(lastNonZeroVolume > 0 ? lastNonZeroVolume : 80);
      saveProfile();
      playSound('start');
    });

    // Theme toggle (Home + In-Game)
    const toggleThemeHandler = () => {
      applyTheme(currentTheme === 'light' ? 'dark' : 'light');
      saveProfile();
      playSound('tick');
    };
    $('btn-theme-toggle')?.addEventListener('click', toggleThemeHandler);
    document.querySelectorAll('[data-toggle-theme]').forEach((btn) => {
      btn.addEventListener('click', toggleThemeHandler);
    });

    // 4-Digit Numeric PIN inputs filter
    ['private-pin-input', 'enter-pin-input'].forEach((id) => {
      $(id)?.addEventListener('input', (e) => {
        e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
      });
    });

    $('btn-pin-with')?.addEventListener('click', () => {
      const pinVal = ($('private-pin-input')?.value || '').trim();
      if (!/^\d{4}$/.test(pinVal)) {
        showToast('Ingresa una contraseña numérica de exactamente 4 dígitos.');
        return;
      }
      closeModal('modal-private-pin');
      if (pinModalMode === 'create') {
        createOnlineRoom(false, pinVal);
      } else if (isHost() && state.room) {
        sendWS({ type: 'update_room_meta', pin: pinVal });
        showToast(`🔑 Contraseña ${pinVal} guardada`);
      }
    });

    $('btn-pin-without')?.addEventListener('click', () => {
      closeModal('modal-private-pin');
      if (pinModalMode === 'create') {
        createOnlineRoom(false, '');
      } else if (isHost() && state.room && state.room.hasPin) {
        sendWS({ type: 'update_room_meta', pin: '' });
        showToast('🔓 Contraseña eliminada de la sala');
      }
    });

    $('btn-lobby-pin')?.addEventListener('click', () => {
      if (isHost() && state.room && !state.room.isPublic) {
        openPrivatePinModal('edit');
      }
    });

    const submitEnterPin = () => {
      const pinVal = ($('enter-pin-input')?.value || '').trim();
      if (!/^\d{4}$/.test(pinVal)) {
        showToast('Ingresa los 4 dígitos de la contraseña.');
        return;
      }
      if (!pendingPinJoinCode) return;
      closeModal('modal-enter-pin');
      readProfile();
      const sess = loadRoomSession();
      const savedPid = sess && sess.code === pendingPinJoinCode ? sess.playerId : undefined;
      connectWS(() => {
        sendWS({
          type: 'join_room',
          code: pendingPinJoinCode,
          pin: pinVal,
          playerId: savedPid,
          name: state.playerName,
          avatarId: state.selectedAvatar,
          avatarVariant: state.selectedVariant,
          rank: getPlayerRankBadge()
        });
      }, `Verificando clave de ${pendingPinJoinCode}…`);
    };
    $('btn-submit-enter-pin')?.addEventListener('click', submitEnterPin);
    $('enter-pin-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitEnterPin();
      }
    });

    // Home navigation
    $('btn-lang-toggle')?.addEventListener('click', () => {
      playSound('tick');
      renderLanguageGrid();
      openModal('modal-language');
    });
    $('btn-open-info')?.addEventListener('click', () => openModal('modal-info'));
    $('btn-open-avatar-modal')?.addEventListener('click', () => {
      renderAvatarPicker();
      openModal('modal-avatar');
    });
    $('btn-quick-match')?.addEventListener('click', async () => {
      playSound('tick');
      readProfile();
      showLoading('Buscando la mejor sala disponible…');
      try {
        const res = await fetch('/api/rooms', { cache: 'no-store' });
        const data = await res.json();
        const pubs = (data.publicRooms || data.rooms || []).filter(
          (r) => r.phase === 'lobby' && r.playerCount < r.maxPlayers
        );
        // Prefer room with active countdown or most players, then official rooms
        pubs.sort((a, b) => {
          const aCd = typeof a.lobbyCountdown === 'number' ? 1 : 0;
          const bCd = typeof b.lobbyCountdown === 'number' ? 1 : 0;
          if (aCd !== bCd) return bCd - aCd;
          if (a.playerCount !== b.playerCount) return b.playerCount - a.playerCount;
          return (b.isOfficial ? 1 : 0) - (a.isOfficial ? 1 : 0);
        });
        if (pubs.length > 0) {
          const best = pubs[0];
          connectWS(() => {
            sendWS({
              type: 'join_room',
              code: best.code,
              name: state.playerName,
              avatarId: state.selectedAvatar,
              avatarVariant: state.selectedVariant,
              rank: getPlayerRankBadge()
            });
          }, `Entrando a ${best.name}…`);
        } else {
          createOnlineRoom(true);
        }
      } catch {
        hideLoading();
        showToast('No se pudo conectar. Intenta de nuevo.');
      }
    });

    // Live Emote Reaction Buttons
    document.querySelectorAll('.emote-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const emoji = btn.dataset.emote;
        if (!emoji) return;
        playSound('tick');
        sendWS({ type: 'emote', emoji });
      });
    });

    // Share Final Podium Results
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

    // Celebratory Color Unlock Modal Buttons
    $('btn-unlock-equip')?.addEventListener('click', () => {
      playSound('tick');
      if (lastUnlockedInfo) {
        state.selectedAvatar = lastUnlockedInfo.avatarId;
        state.selectedVariant = lastUnlockedInfo.variantId;
        saveProfile();
        renderAvatarPicker();
        showToast(`⚡ ¡Equipaste ${lastUnlockedInfo.vName} en ${lastUnlockedInfo.avName}!`);
      }
      closeModal('modal-unlock');
    });

    $('btn-unlock-share')?.addEventListener('click', () => {
      playSound('tick');
      if (!lastUnlockedInfo) return;
      const text = `🎨 ¡Desbloqueé el color ${lastUnlockedInfo.vName} para ${lastUnlockedInfo.avName} en STOPIX tras completar ${lastUnlockedInfo.reqMatches} partidas! 🔥 Únete a jugar:`;
      shareTextOrCopy('Nuevo color desbloqueado en STOPIX', text);
    });

    $('btn-open-public')?.addEventListener('click', () => {
      showView('rooms');
      updateCreateVisUI();
      fetchPublicRooms();
    });
    $('btn-open-private')?.addEventListener('click', () => showView('private'));
    $('btn-open-offline')?.addEventListener('click', () => openModal('modal-offline'));

    // PWA Web App Install ("Descargar App") — uses early-captured prompt from <head>
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone && $('btn-install-app')) {
      $('btn-install-app').classList.add('hidden');
    }
    if (window.__stopixInstallPrompt) {
      deferredInstallPrompt = window.__stopixInstallPrompt;
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      window.__stopixInstallPrompt = e;
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      window.__stopixInstallPrompt = null;
      $('btn-install-app')?.classList.add('hidden');
      showToast('✅ ¡STOPIX instalada en tu pantalla de inicio!');
    });
    $('btn-install-app')?.addEventListener('click', async () => {
      playSound('tick');
      const promptEv = deferredInstallPrompt || window.__stopixInstallPrompt;
      if (promptEv) {
        promptEv.prompt();
        const choice = await promptEv.userChoice.catch(() => null);
        if (choice && choice.outcome === 'accepted') {
          deferredInstallPrompt = null;
          window.__stopixInstallPrompt = null;
          $('btn-install-app')?.classList.add('hidden');
        }
      } else {
        openModal('modal-install');
      }
    });

    $('btn-playstore-soon')?.addEventListener('click', () => {
      playSound('tick');
      closeModal('modal-offline');
      showToast(t('offline_toast', '🚀 ¡Muy pronto disponible en Google Play Store!'));
    });

    $('btn-rooms-back')?.addEventListener('click', () => showView('home'));
    $('btn-private-back')?.addEventListener('click', () => showView('home'));
    $('btn-refresh-rooms')?.addEventListener('click', async () => {
      const btn = $('btn-refresh-rooms');
      const badge = $('live-rooms-badge');
      playSound('tick');
      if (btn) {
        btn.classList.remove('is-spinning');
        void btn.offsetWidth;
        btn.classList.add('is-spinning');
      }
      await fetchPublicRooms();
      if (badge) {
        badge.textContent = t('refreshed_badge', '● Actualizado');
        setTimeout(() => {
          badge.textContent = t('live_badge', '● En vivo');
        }, 1600);
      }
    });

    let createAsPublic = true;
    const updateCreateVisUI = () => {
      const pubOpt = $('vis-opt-public');
      const privOpt = $('vis-opt-private');
      const createBtn = $('btn-create-online');
      const createHex = $('create-cta-hex');
      const createLabel = $('create-cta-label');
      if (pubOpt) {
        pubOpt.classList.toggle('active', createAsPublic);
        pubOpt.setAttribute('aria-checked', createAsPublic ? 'true' : 'false');
      }
      if (privOpt) {
        privOpt.classList.toggle('active', !createAsPublic);
        privOpt.setAttribute('aria-checked', !createAsPublic ? 'true' : 'false');
      }
      if (createBtn) {
        createBtn.classList.toggle('arcade-cta-amber', createAsPublic);
        createBtn.classList.toggle('arcade-cta-cyan', !createAsPublic);
      }
      if (createHex) createHex.textContent = createAsPublic ? '🌐' : '🔒';
      if (createLabel) {
        const key = createAsPublic ? 'btn_create_public' : 'btn_create_private';
        createLabel.dataset.i18n = key;
        createLabel.textContent = createAsPublic
          ? t('btn_create_public', 'CREAR SALA PÚBLICA')
          : t('btn_create_private', 'CREAR SALA PRIVADA');
      }
      selectedRoomsFilter = createAsPublic ? 'public' : 'private';
      renderRoomsList();
    };

    $('vis-opt-public')?.addEventListener('click', () => {
      createAsPublic = true;
      playSound('tick');
      updateCreateVisUI();
    });
    $('vis-opt-private')?.addEventListener('click', () => {
      createAsPublic = false;
      playSound('tick');
      updateCreateVisUI();
    });

    $('btn-create-online')?.addEventListener('click', () => {
      if (createAsPublic) {
        createOnlineRoom(true);
      } else {
        openPrivatePinModal('create');
      }
    });
    $('btn-create-private')?.addEventListener('click', () => openPrivatePinModal('create'));

    $('btn-scan-local')?.addEventListener('click', () => {
      closeModal('modal-offline');
      showView('rooms');
      fetchPublicRooms();
      showToast('Buscando salas en la red actual…');
    });

    $('btn-join-online')?.addEventListener('click', () => {
      readProfile();
      const code = ($('join-code-input').value || '').trim().toUpperCase();
      if (code.length < 4) {
        showToast('Ingresa un código de sala válido.');
        return;
      }
      const sess = loadRoomSession();
      const savedPid = sess && sess.code === code ? sess.playerId : undefined;
      connectWS(() => {
        sendWS({
          type: 'join_room',
          code,
          playerId: savedPid,
          name: state.playerName,
          avatarId: state.selectedAvatar,
          avatarVariant: state.selectedVariant,
          rank: getPlayerRankBadge()
        });
      }, `Entrando a sala ${code}…`);
    });

    $('join-code-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('btn-join-online')?.click();
      }
    });

    // Lobby actions
    $('btn-leave-lobby')?.addEventListener('click', requestLeaveRoom);
    $('btn-copy-code')?.addEventListener('click', () => {
      if (state.room?.code) {
        navigator.clipboard?.writeText(state.room.code);
        showToast(`Código ${state.room.code} copiado`);
      }
    });
    $('btn-share-link')?.addEventListener('click', async () => {
      if (!state.room?.code) return;
      const shareUrl = `${location.origin}/?room=${state.room.code}`;
      const pinNote = !state.room.isPublic && state.room.hasPin && state.room.pin
        ? ` · Clave: ${state.room.pin}`
        : '';
      const shareText = `¡Únete a mi sala de STOPIX! Código: ${state.room.code}${pinNote}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: 'STOPIX', text: shareText, url: shareUrl });
          return;
        } catch {
          // canceled
        }
      }
      navigator.clipboard?.writeText(`${shareText} ${shareUrl}`);
      showToast('Enlace de invitación copiado');
    });
    $('btn-toggle-public')?.addEventListener('click', () => {
      if (isHost() && state.room) {
        sendWS({ type: 'update_room_meta', isPublic: !state.room.isPublic });
      }
    });
    $('btn-add-bot')?.addEventListener('click', () => sendWS({ type: 'add_bot' }));

    $('chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('chat-input');
      const text = inp.value.trim();
      if (!text) return;
      sendWS({ type: 'chat_message', text });
      inp.value = '';
    });

    const addCustomTopic = () => {
      const inp = $('new-category-input');
      const val = inp.value.trim();
      if (!val || !state.room || !isHost()) return;
      if (state.room.rules.categories.length >= 15) {
        showToast('Máximo 15 temas por ronda.');
        return;
      }
      if (!state.room.rules.categories.includes(val)) {
        updateRules({ categories: [...state.room.rules.categories, val] });
      }
      inp.value = '';
    };
    $('btn-add-category')?.addEventListener('click', addCustomTopic);
    $('new-category-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomTopic();
      }
    });

    // Lobby 3-tab switching
    document.querySelectorAll('.lobby-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.lobbyTab;
        document.querySelectorAll('.lobby-tab').forEach((t) => {
          const active = t.dataset.lobbyTab === target;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        document.querySelectorAll('.lobby-pane').forEach((p) => {
          p.classList.toggle('active', p.id === `lobby-pane-${target}`);
        });
      });
    });

    // Tactile Rule Pills click handlers
    const SCORING_PRESETS = {
      classic: { ptsUnique: 10, ptsDuplicate: 5, ptsStopBonus: 0, ptsEmpty: 0 },
      arcade: { ptsUnique: 15, ptsDuplicate: 5, ptsStopBonus: 5, ptsEmpty: 0 },
      strict: { ptsUnique: 10, ptsDuplicate: 0, ptsStopBonus: 0, ptsEmpty: -2 }
    };

    document.querySelectorAll('.segmented-pills').forEach((group) => {
      const key = group.dataset.ruleKey;
      group.querySelectorAll('.seg-pill').forEach((pill) => {
        pill.addEventListener('click', () => {
          if (!isHost()) return;
          const raw = pill.dataset.ruleVal;
          const val = key === 'roundTime' || key === 'totalRounds' ? parseInt(raw, 10) : raw;
          playSound('tick');
          if (key === 'scoringMode' && SCORING_PRESETS[val]) {
            updateRules({ scoringMode: val, ...SCORING_PRESETS[val] });
          } else {
            updateRules({ [key]: val });
          }
        });
      });
    });

    // Editable custom point inputs
    [
      ['pts-unique', 'ptsUnique'],
      ['pts-duplicate', 'ptsDuplicate'],
      ['pts-stop', 'ptsStopBonus'],
      ['pts-empty', 'ptsEmpty']
    ].forEach(([elId, ruleKey]) => {
      $(elId)?.addEventListener('change', (e) => {
        if (!isHost()) return;
        const num = parseInt(e.target.value, 10);
        if (!Number.isFinite(num)) return;
        updateRules({ scoringMode: 'custom', [ruleKey]: num });
      });
    });

    $('btn-start-game')?.addEventListener('click', () => {
      if (!state.room?.rules.categories.length) {
        showToast('Activa al menos 1 tema para iniciar.');
        return;
      }
      showLoading('Iniciando ronda…');
      sendWS({ type: 'start_game' });
    });

    // Unified HUD drawers (info, players, chat) & confirm-leave across Play, Voting & Results
    document.querySelectorAll('[data-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSound('tick');
        renderPlayDrawer(btn.dataset.drawer);
      });
    });
    document.querySelectorAll('[data-leave-room]').forEach((btn) => {
      btn.addEventListener('click', requestLeaveRoom);
    });
    $('btn-stop')?.addEventListener('click', () => sendWS({ type: 'trigger_stop', answers: state.answers }));

    // Voting, Results, Game Over
    $('btn-confirm-vote')?.addEventListener('click', () => {
      playSound('tick');
      sendWS({ type: 'confirm_category_vote' });
    });
    $('btn-ready-next')?.addEventListener('click', () => {
      playSound('tick');
      sendWS({ type: 'ready_next_round' });
    });
    $('btn-play-again')?.addEventListener('click', () => sendWS({ type: 'play_again' }));
    $('btn-back-home')?.addEventListener('click', leaveCurrentRoom);
  }

  async function init() {
    const bootStart = performance.now();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    try {
      const res = await fetch('/api/presets');
      const data = await res.json();
      state.suggestedCategories = data.suggestedCategories || [];
      state.defaultCategories = data.defaultCategories || [];
      state.avatars = data.avatars || [];
      state.avatarPacks = data.avatarPacks || [];
      state.avatarVariants = data.avatarVariants || [];
      state.allLetters = data.allLetters || [];
      state.defaultExcludedLetters = data.defaultExcludedLetters || [];
    } catch {
      showToast('Error al cargar datos del servidor.');
    }

    loadProfile();
    renderAvatarPicker();
    bindEvents();
    fetchPublicRooms();

    // Auto-refresh public rooms every 5s when viewing Public Rooms
    setInterval(() => {
      if (views.rooms?.classList.contains('active')) {
        fetchPublicRooms();
      }
    }, 5000);

    // Direct invite link ?room=CODE -> auto-join room immediately!
    const params = new URLSearchParams(location.search);
    const inviteCode = (params.get('room') || '').trim().toUpperCase().slice(0, 5);
    if (inviteCode.length >= 4) {
      if ($('join-code-input')) $('join-code-input').value = inviteCode;
      history.replaceState({}, '', location.pathname);
      readProfile();
      connectWS(() => {
        sendWS({
          type: 'join_room',
          code: inviteCode,
          name: state.playerName,
          avatarId: state.selectedAvatar,
          avatarVariant: state.selectedVariant,
          rank: getPlayerRankBadge()
        });
      }, `Entrando a sala ${inviteCode}…`);
    } else {
      // Auto-rejoin active room if page was suspended, reloaded, or returned from background
      const sess = loadRoomSession();
      if (sess?.code && sess?.playerId) {
        connectWS(() => {
          sendWS({
            type: 'rejoin_room',
            code: sess.code,
            playerId: sess.playerId,
            name: state.playerName
          });
        }, 'Reconectando partida…');
      } else {
        const elapsed = performance.now() - bootStart;
        setTimeout(hideLoading, Math.max(0, 620 - elapsed));
      }
    }

    // Auto-reconnect on mobile return from home screen / WhatsApp / network drop
    const triggerReconnectIfNeeded = (label) => {
      if (userLeftExplicitly) return;
      const sess = loadRoomSession();
      if (state.room || sess) {
        if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
          reconnectAttempts = 0;
          attemptAutoReconnect(label);
        }
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerReconnectIfNeeded('Reconectando partida…');
      }
    });
    window.addEventListener('pageshow', () => {
      triggerReconnectIfNeeded('Reconectando partida…');
    });
    window.addEventListener('online', () => {
      triggerReconnectIfNeeded('Conexión restaurada · Reconectando partida…');
    });
  }

  init();
})();
