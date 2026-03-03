const CACHE_NAME = 'attack-disk-v6';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './resources/Sprite/1-PeilungRad_reworked.png',
  './resources/Sprite/2-KursRad_reworked.png',
  './resources/Sprite/3-LageRad_reworked_with_arrow.png',
  './resources/Sprite/5-Arrow_reworked.png',
  './resources/Sprite/4-Arrow_reworked.png',
  './resources/Sprite/Klammer_reworked_with_arrow.png',
  './resources/Sprite/5-Back-LageRad_reworked.png',
  './resources/Sprite/6-Rueck-Strecke.png',
  './resources/Sprite/7-Rueck-Zeit.png',
  './resources/Sprite/switch_time.png',
  './resources/Sprite/switch_angle.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }

      return fetch(request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
        }
        return networkResponse;
      });
    })
  );
});
