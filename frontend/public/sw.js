const CACHE = 'colegio-sin-conexion-v2';
const OFFLINE_PAGE = '/sin-conexion.html';
const UNAVAILABLE = new Set([502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_PAGE, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    (async () => {
      const offline = async (response) => (await caches.match(OFFLINE_PAGE)) || response || Response.error();
      try {
        const preloaded = await event.preloadResponse;
        const response = preloaded || (await fetch(event.request));
        return UNAVAILABLE.has(response.status) ? offline(response) : response;
      } catch {
        return offline();
      }
    })(),
  );
});
