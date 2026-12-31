// =========================================================
// STOPIX — Avatar Picker Modal (6 Packs + Per-Character Color Unlocks)
// =========================================================
import { state, $, escapeHtml } from '../store.js';
import { playSound } from '../audio.js';
import { getAvatar, getVariant, renderAvatarImg } from '../avatarSprites.js';
import { openModal, showToast } from '../ui.js';
import { tAvatarName, tPackName, tVariantName } from '../i18nClient.js';
import {
  saveProfile,
  getAvatarMatchCount,
  getVariantReq,
  isVariantUnlocked,
  getNextLockedVariant
} from '../profile.js';

export function renderAvatarPicker() {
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

export function initAvatarModal() {
  $('btn-open-avatar-modal')?.addEventListener('click', () => {
    renderAvatarPicker();
    openModal('modal-avatar');
  });
}
