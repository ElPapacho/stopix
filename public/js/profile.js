// =========================================================
// STOPIX — Local Profile, Progression, Ranks & Color Unlock Modal
// =========================================================
import {
  state,
  $,
  PROFILE_KEY,
  STATS_KEY,
  VARIANT_UNLOCK_MATCHES,
  RANK_TIERS
} from './store.js';
import { applySoundVolume, playSound } from './audio.js';
import { getAvatar, getVariant, renderAvatarImg } from './avatarSprites.js';
import { applyTheme, openModal, closeModal, showToast, shareTextOrCopy } from './ui.js';
import { detectDefaultLang, applyLanguage, tAvatarName, tVariantName } from './i18nClient.js';

export function saveProfile() {
  try {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({
        playerName: state.playerName,
        selectedAvatar: state.selectedAvatar,
        selectedVariant: state.selectedVariant,
        selectedPack: state.selectedPack,
        soundEnabled: state.soundEnabled,
        soundVolume: state.soundVolume,
        theme: state.currentTheme,
        lang: state.currentLang
      })
    );
  } catch {
    // ignore storage quota/private mode errors
  }
}

export function readProfile() {
  const name = ($('player-name')?.value || '').trim();
  state.playerName = name || 'Jugador 1';
  saveProfile();
}

export function loadLocalStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state.localStats = {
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

export function saveLocalStats() {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(state.localStats));
  } catch {
    // ignore
  }
}

export function getPlayerLevel() {
  const m = state.localStats.matchesPlayed || 0;
  const w = state.localStats.wins || 0;
  return 1 + Math.floor((m + w * 2) / 2);
}

export function getPlayerRank() {
  const m = state.localStats.matchesPlayed || 0;
  return RANK_TIERS.find((r) => m >= r.min) || RANK_TIERS[RANK_TIERS.length - 1];
}

export function getPlayerRankBadge() {
  return `Nv. ${getPlayerLevel()} · ${getPlayerRank().label}`;
}

export function getAvatarMatchCount(avatarId) {
  return Number((state.localStats.avatarMatches && state.localStats.avatarMatches[avatarId]) || 0);
}

export function getVariantReq(variantId) {
  return VARIANT_UNLOCK_MATCHES[variantId] ?? 0;
}

export function isVariantUnlocked(avatarId, variantId) {
  return getAvatarMatchCount(avatarId) >= getVariantReq(variantId);
}

export function getNextLockedVariant(avatarId) {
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

export function updateHomeRankUI() {
  const el = $('home-rank-pill');
  if (!el) return;
  const badge = getPlayerRankBadge();
  const m = state.localStats.matchesPlayed || 0;
  const w = state.localStats.wins || 0;
  el.textContent = w > 0 ? `${badge} · ${m} partidas · ${w} 🏆` : `${badge} · ${m} partidas`;
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      applyTheme('dark');
      applySoundVolume(80);
      applyLanguage(detectDefaultLang());
    } else {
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
    }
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

export function showColorUnlockModal(avatarId, variantId, reqMatches) {
  const av = getAvatar(avatarId);
  const v = getVariant(variantId);
  const avName = tAvatarName(av);
  const vName = tVariantName(v);
  state.lastUnlockedInfo = { avatarId, variantId, avName, vName, reqMatches };

  const prev = $('unlock-avatar-preview');
  if (prev) prev.innerHTML = renderAvatarImg(avatarId, variantId, 'avatar-sprite');
  if ($('unlock-variant-title')) $('unlock-variant-title').textContent = `${vName} · ${avName}`;
  if ($('unlock-variant-desc')) {
    $('unlock-variant-desc').textContent = `¡Completaste ${reqMatches} partidas con ${avName} y desbloqueaste el color ${vName}!`;
  }
  playSound('win');
  openModal('modal-unlock');
}

export function recordLocalMatchFinished() {
  if (!state.room || !state.playerId) return;
  const sorted = [...state.room.players].sort((a, b) => b.score - a.score);
  const topScore = sorted.length ? sorted[0].score : 0;
  const me = sorted.find((p) => p.id === state.playerId);
  const myRankIdx = sorted.findIndex((p) => p.id === state.playerId);

  const avId = state.selectedAvatar || 'kairo';
  const prevCount = getAvatarMatchCount(avId);
  const nextCount = prevCount + 1;

  state.localStats.matchesPlayed = (state.localStats.matchesPlayed || 0) + 1;
  if (me && me.score === topScore && topScore > 0) {
    state.localStats.wins = (state.localStats.wins || 0) + 1;
  }
  if (myRankIdx >= 0 && myRankIdx < 3) {
    state.localStats.podiums = (state.localStats.podiums || 0) + 1;
  }
  state.localStats.avatarMatches[avId] = nextCount;
  saveLocalStats();
  updateHomeRankUI();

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

export function initProfileAndUnlockModal({ renderAvatarPicker }) {
  $('player-name')?.addEventListener('input', () => {
    const val = ($('player-name').value || '').trim();
    state.playerName = val || 'Jugador 1';
    saveProfile();
  });

  $('btn-unlock-equip')?.addEventListener('click', () => {
    playSound('tick');
    if (state.lastUnlockedInfo) {
      state.selectedAvatar = state.lastUnlockedInfo.avatarId;
      state.selectedVariant = state.lastUnlockedInfo.variantId;
      saveProfile();
      renderAvatarPicker();
      showToast(`⚡ ¡Equipaste ${state.lastUnlockedInfo.vName} en ${state.lastUnlockedInfo.avName}!`);
    }
    closeModal('modal-unlock');
  });

  $('btn-unlock-share')?.addEventListener('click', () => {
    playSound('tick');
    if (!state.lastUnlockedInfo) return;
    const text = `🎨 ¡Desbloqueé el color ${state.lastUnlockedInfo.vName} para ${state.lastUnlockedInfo.avName} en STOPIX tras completar ${state.lastUnlockedInfo.reqMatches} partidas! 🔥 Únete a jugar:`;
    shareTextOrCopy('Nuevo color desbloqueado en STOPIX', text);
  });
}
