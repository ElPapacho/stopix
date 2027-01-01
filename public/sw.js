const CACHE_NAME = 'stopix-v71';
const AVATAR_CACHE = 'stopix-avatars-v3';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/css/base.css?v=71',
  '/css/home.css?v=71',
  '/css/rooms.css?v=71',
  '/css/lobby.css?v=71',
  '/css/game.css?v=71',
  '/css/draw.css?v=71',
  '/css/modals.css?v=71',
  '/css/light-theme.css?v=71',
  '/i18n.js?v=71',
  '/js/main.js?v=71',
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
  '/icons/pwa-192.png',
  '/icons/pwa-512.png',
  '/icons/icon-192.png?v=5',
  '/icons/icon-512.png?v=5'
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

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;

  // Cache-first for pixel avatar sprites & icons so 20-player rooms load instantly on mobile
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

  // Network-first for HTML/CSS/JS with dedicated offline screen fallback on failed navigations
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === 'navigate') {
            return caches.match('/offline.html') || caches.match('/index.html');
          }
          return caches.match('/index.html');
        })
      )
  );
});
