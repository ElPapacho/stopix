// =========================================================
// STOPIX — PWA Install Modal & Offline Play Store Modal
// =========================================================
import { state, $ } from '../store.js';
import { playSound } from '../audio.js';
import { showView, openModal, closeModal, showToast } from '../ui.js';
import { t } from '../i18nClient.js';

export function initPwaAndOfflineModals({ fetchPublicRooms }) {
  $('btn-open-offline')?.addEventListener('click', () => openModal('modal-offline'));

  // PWA Web App Install ("Descargar App") — uses early-captured prompt from <head>
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone && $('btn-install-app')) {
    $('btn-install-app').classList.add('hidden');
  }
  if (window.__stopixInstallPrompt) {
    state.deferredInstallPrompt = window.__stopixInstallPrompt;
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    window.__stopixInstallPrompt = e;
  });
  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    window.__stopixInstallPrompt = null;
    $('btn-install-app')?.classList.add('hidden');
    showToast('✅ ¡STOPIX instalada en tu pantalla de inicio!');
  });
  $('btn-install-app')?.addEventListener('click', async () => {
    playSound('tick');
    const promptEv = state.deferredInstallPrompt || window.__stopixInstallPrompt;
    if (promptEv) {
      promptEv.prompt();
      const choice = await promptEv.userChoice.catch(() => null);
      if (choice && choice.outcome === 'accepted') {
        state.deferredInstallPrompt = null;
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

  $('btn-scan-local')?.addEventListener('click', () => {
    closeModal('modal-offline');
    showView('rooms');
    fetchPublicRooms();
    showToast('Buscando salas en la red actual…');
  });
}
