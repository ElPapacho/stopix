// =========================================================
// STOPIX — Android / Mobile Back Button Handler (public/js/androidBack.js)
// Maps hardware/gesture Back to the exact in-app Back action:
// 1) Closes any open modal first
// 2) Game Over -> returns cleanly to Home (leaveCurrentRoom)
// 3) Active room (lobby/play/draw/voting/results) -> prompts leave confirmation
// 4) Rooms / Private views -> returns cleanly to Home
// 5) Home -> opens exit confirmation modal ("¿Salir de STOPIX?")
// =========================================================
import { state, $, views } from './store.js';
import { showView, openModal, closeModal } from './ui.js';
import { requestLeaveRoom, leaveCurrentRoom } from './network.js';

let guardArmed = false;
let allowExit = false;

function armBackGuard() {
  if (allowExit) return;
  if (typeof window === 'undefined' || !window.history || !window.history.pushState) return;
  if (guardArmed && window.history.state && window.history.state.stopixGuard === 2) return;
  try {
    const cleanUrl = window.location.pathname + window.location.search;
    if (!window.history.state || !window.history.state.stopixGuard) {
      window.history.replaceState({ stopixGuard: 1 }, '', cleanUrl);
    }
    window.history.pushState({ stopixGuard: 2 }, '', cleanUrl);
    guardArmed = true;
  } catch {
    // ignore restricted history environments
  }
}

export function initAndroidBackHandler() {
  if (typeof window === 'undefined' || !window.history || !window.history.pushState) return;

  // Expose hook so showView() and openModal() re-arm inside user gestures
  window.__stopixArmBackGuard = armBackGuard;

  // Confirm exit from Home modal
  $('btn-confirm-exit-yes')?.addEventListener('click', () => {
    allowExit = true;
    closeModal('modal-confirm-exit');
    try {
      window.close();
    } catch {
      // ignore if browser blocks window.close()
    }
    try {
      window.history.go(-2);
    } catch {
      window.history.back();
    }
  });

  // Initial seed + re-arm on first/any real user gesture (required by Chrome Android's
  // History Manipulation Intervention so Back never skips our guard state!)
  armBackGuard();
  const gestureArm = () => {
    if (allowExit) return;
    guardArmed = false;
    armBackGuard();
  };
  document.addEventListener('pointerdown', gestureArm, { passive: true, capture: true });
  document.addEventListener('click', gestureArm, { passive: true, capture: true });

  window.addEventListener('popstate', () => {
    if (allowExit) return;
    guardArmed = false;

    // 1. If any modal is open, close the topmost open modal (same as tapping X / Cancel)
    const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)'));
    if (openModals.length > 0) {
      openModals[openModals.length - 1].classList.add('hidden');
      armBackGuard();
      return;
    }

    // 2. If on Game Over podium, behave like "Volver al Inicio"
    if (views.gameover?.classList.contains('active')) {
      leaveCurrentRoom();
      armBackGuard();
      return;
    }

    // 3. If inside an active room (lobby, playing, drawing, voting, results), behave like in-app "←"
    if (state.room) {
      armBackGuard();
      requestLeaveRoom();
      return;
    }

    // 4. If browsing Rooms or Private Room screen, behave like in-app "←" back to Home
    if (views.rooms?.classList.contains('active') || views.private?.classList.contains('active')) {
      showView('home');
      armBackGuard();
      return;
    }

    // 5. On Home screen: open confirmation modal asking if they really want to exit
    armBackGuard();
    openModal('modal-confirm-exit');
  });
}
