const CACHE_NAME = 'strikechat-wakeup-v1';
const SPLASH_URL = '/splash.html';
const ICON_URL = '/assets/aistudio/Orange_S_Chat_App_Icon_6f8377dd.png';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll([SPLASH_URL, ICON_URL]))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('strikechat-wakeup-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.mode !== 'navigate') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === SPLASH_URL) return;

  event.respondWith(
    (async () => {
      try {
        const res = await fetch(req);
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          const cached = await caches.match(SPLASH_URL);
          if (cached) return cached;
        }
        return res;
      } catch {
        const cached = await caches.match(SPLASH_URL);
        if (cached) return cached;
        return new Response('StrikeChat is waking up. Please refresh in a moment.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })()
  );
});
