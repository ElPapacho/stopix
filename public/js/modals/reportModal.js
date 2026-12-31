// =========================================================
// STOPIX — Dedicated Report Confirmation Modal (public/js/modals/reportModal.js)
// =========================================================
import { $ } from '../store.js';
import { openModal, closeModal } from '../ui.js';
import { playSound } from '../audio.js';
import { sendWS } from '../network.js';
import { t } from '../i18nClient.js';

let pendingReport = null;

function triggerFlagAnim(btnEl) {
  if (!btnEl) return;
  btnEl.classList.remove('flag-pop');
  void btnEl.offsetWidth;
  btnEl.classList.add('flag-pop');
}

export function openReportConfirmModal({ targetId = '', targetIds = null, targetName = '', source = 'chat', btnEl = null }) {
  triggerFlagAnim(btnEl);
  playSound('tick');

  pendingReport = {
    targetId,
    targetIds: Array.isArray(targetIds) && targetIds.length ? targetIds : null,
    source,
    btnEl
  };

  const msgEl = $('confirm-report-msg');
  if (msgEl) {
    if (targetName) {
      const tpl = t(
        'report_modal_msg',
        '¿Seguro que quieres reportar a {name} por sabotear la partida o conducta inapropiada?'
      );
      msgEl.textContent = tpl.replace('{name}', targetName);
    } else {
      msgEl.textContent = t(
        'report_modal_msg_anon',
        '¿Seguro que quieres reportar a este jugador por sabotear la partida o conducta inapropiada?'
      );
    }
  }

  openModal('modal-confirm-report');
}

export function initReportModal() {
  $('btn-confirm-report-yes')?.addEventListener('click', () => {
    if (!pendingReport) {
      closeModal('modal-confirm-report');
      return;
    }
    const { targetId, targetIds, source, btnEl } = pendingReport;
    pendingReport = null;
    closeModal('modal-confirm-report');
    playSound('stop');
    if (btnEl) {
      btnEl.classList.add('reported');
      triggerFlagAnim(btnEl);
    }
    const payload = { type: 'report_player', source };
    if (targetIds) payload.targetIds = targetIds;
    else if (targetId) payload.targetId = targetId;
    sendWS(payload);
  });
}
