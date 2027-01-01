const CACHE_NAME = 'stopix-v72';
const AVATAR_CACHE = 'stopix-avatars-v3';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/css/base.css?v=72',
  '/css/home.css?v=72',
  '/css/rooms.css?v=72',
  '/css/lobby.css?v=72',
  '/css/game.css?v=72',
  '/css/draw.css?v=72',
  '/css/modals.css?v=72',
  '/css/light-theme.css?v=72',
  '/i18n.js?v=72',
  '/js/main.js?v=72',
  '/js/store.js',
  '/js/audio.js',
  '/js/avatarSprites.js',
  '/js/ui.js',
  '/js/i18nClient.js',
  '/js/profile.js',
  '/js/network.js',
  '/js/androidBack.js',
  '/js/modals/avatarModal.js',
  '/js/modals/pinModal.js',
  '/js/modals/pwaOffline.js',
  '/js/modals/playDrawer.js',
  '/js/modals/reportModal.js',
  '/js/views/rooms.js',
  '/js/views/lobby.js',
  '/js/views/play.js',
  '/js/views/draw.js',
  '/js/views/voting.js',
  '/js/views/results.js',
  '/manifest.json?v=7',
  '/icons/pwa-192.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== AVATAR_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

function fetchWithTimeout(req, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    fetch(req)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;

  // 1. Cache-first for pixel avatar sprites & icons (instant on weak Wi-Fi)
  if (url.pathname.startsWith('/avatars/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.open(AVATAR_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  // 2. Cache-first for CSS, JS & static assets (busted cleanly via CACHE_NAME + ?v=NN)
  const isAsset =
    url.pathname.startsWith('/css/') ||
    url.pathname.startsWith('/js/') ||
    url.pathname === '/i18n.js' ||
    url.pathname === '/manifest.json';

  if (isAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  // 3. HTML navigations: Network-first with fast 2.5s timeout fallback to cache
  //    so weak/flaky Wi-Fi opens the game immediately instead of hanging!
  event.respondWith(
    fetchWithTimeout(req, 2500)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === 'navigate') {
            return caches.match('/index.html').then((idx) => idx || caches.match('/offline.html'));
          }
          return caches.match('/index.html');
        })
      )
  );
});
