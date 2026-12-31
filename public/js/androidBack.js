// =========================================================
// STOPIX — Android / Mobile Back Button Handler (public/js/androidBack.js)
// Prevents accidental app exit mid-match by intercepting popstate:
// 1) Closes any open modal first
// 2) Prompts leave confirmation if inside an active room
// 3) Returns cleanly to Home if browsing Rooms
// =========================================================
import { state, views } from './store.js';
import { showView } from './ui.js';
import { requestLeaveRoom } from './network.js';

export function initAndroidBackHandler() {
  if (typeof window === 'undefined' || !window.history || !window.history.pushState) return;

  // Seed a guard state so the first Back press inside the app is intercepted
  try {
    window.history.replaceState({ stopixGuard: 1 }, '', window.location.href);
    window.history.pushState({ stopixGuard: 2 }, '', window.location.href);
  } catch {
    return;
  }

  window.addEventListener('popstate', () => {
    // 1. If any modal is open, close the topmost open modal and restore guard
    const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)'));
    if (openModals.length > 0) {
      openModals[openModals.length - 1].classList.add('hidden');
      window.history.pushState({ stopixGuard: 2 }, '', window.location.href);
      return;
    }

    // 2. If inside an active room (lobby, playing, drawing, voting, results, gameover), confirm leave
    if (state.room) {
      window.history.pushState({ stopixGuard: 2 }, '', window.location.href);
      requestLeaveRoom();
      return;
    }

    // 3. If browsing Rooms or Private view, return cleanly to Home
    if (views.rooms?.classList.contains('active') || views.private?.classList.contains('active')) {
      showView('home');
      window.history.pushState({ stopixGuard: 2 }, '', window.location.href);
    }
  });
}
