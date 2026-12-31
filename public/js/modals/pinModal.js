// =========================================================
// STOPIX — Private Room 4-Digit PIN Modals (Create / Edit / Enter)
// =========================================================
import { state, $, isHost } from '../store.js';
import { openModal, closeModal, showToast } from '../ui.js';
import { readProfile, getPlayerRankBadge } from '../profile.js';
import { connectWS, sendWS, loadRoomSession } from '../network.js';

export function openPrivatePinModal(mode = 'create') {
  state.pinModalMode = mode;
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
    if (descEl) {
      descEl.textContent = currentPin
        ? `Contraseña actual: ${currentPin}. Ingresa 4 dígitos nuevos para cambiarla o quítala abajo.`
        : 'Agrega una contraseña numérica de 4 dígitos para proteger esta sala privada.';
    }
    if (withLabel) withLabel.textContent = 'GUARDAR CONTRASEÑA';
    if (withoutBtn) withoutBtn.textContent = currentPin ? 'Quitar contraseña' : 'Mantener sin contraseña';
    if (inp) inp.value = currentPin;
  }
  openModal('modal-private-pin');
  if (inp) setTimeout(() => inp.focus(), 60);
}

export function openEnterPinModal(code, wrongPin = false) {
  state.pendingPinJoinCode = code || '';
  const errEl = $('enter-pin-error');
  const descEl = $('enter-pin-desc');
  const inp = $('enter-pin-input');
  if (descEl) descEl.textContent = `Ingresa la contraseña de 4 dígitos para entrar a la sala ${state.pendingPinJoinCode}.`;
  if (errEl) errEl.classList.toggle('hidden', !wrongPin);
  if (inp) {
    inp.value = '';
    setTimeout(() => inp.focus(), 60);
  }
  openModal('modal-enter-pin');
}

export function initPinModals({ createOnlineRoom }) {
  // Numeric-only 4-digit filter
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
    if (state.pinModalMode === 'create') {
      createOnlineRoom(false, pinVal);
    } else if (isHost() && state.room) {
      sendWS({ type: 'update_room_meta', pin: pinVal });
      showToast(`🔑 Contraseña ${pinVal} guardada`);
    }
  });

  $('btn-pin-without')?.addEventListener('click', () => {
    closeModal('modal-private-pin');
    if (state.pinModalMode === 'create') {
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
    if (!state.pendingPinJoinCode) return;
    closeModal('modal-enter-pin');
    readProfile();
    const sess = loadRoomSession();
    const savedPid = sess && sess.code === state.pendingPinJoinCode ? sess.playerId : undefined;
    connectWS(() => {
      sendWS({
        type: 'join_room',
        code: state.pendingPinJoinCode,
        pin: pinVal,
        playerId: savedPid,
        name: state.playerName,
        avatarId: state.selectedAvatar,
        avatarVariant: state.selectedVariant,
        rank: getPlayerRankBadge()
      });
    }, `Verificando clave de ${state.pendingPinJoinCode}…`);
  };

  $('btn-submit-enter-pin')?.addEventListener('click', submitEnterPin);
  $('enter-pin-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitEnterPin();
    }
  });
}
