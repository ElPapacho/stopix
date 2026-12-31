const CACHE_NAME = 'stopix-v34';
const AVATAR_CACHE = 'stopix-avatars-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/styles.css?v=31',
  '/i18n.js?v=32',
  '/app.js?v=34',
  '/manifest.json?v=3',
  '/icons/icon-192.png?v=3',
  '/icons/icon-512.png?v=3',
  '/icons/icon-maskable-512.png?v=3'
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
        keys.filter((k) => k !== CACHE_NAME && k !== AVATAR_CACHE).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/') || url.pathname === '/health' || url.pathname === '/stats') {
    return;
  }

  // Cache-first for pixel avatars & icons so 20-player rooms load instantaneously with zero broken images
  if (url.pathname.startsWith('/avatars/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.open(AVATAR_CACHE).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((resp) => {
            if (resp && resp.ok) {
              cache.put(event.request, resp.clone());
            }
            return resp;
          });
        })
      )
    );
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
