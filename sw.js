const CACHE_NAME = 'grafic-5b-v6.0';
const NETWORK_TIMEOUT_MS = 2500;
const ASSETS = [
  './',
  './index.html',
  './style.css?v=6.0',
  './core.js?v=6.0',
  './app.js?v=6.0',
  './manifest.json',
  './icon.svg'
];

function fetchWithTimeout(request, ms = NETWORK_TIMEOUT_MS) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), ms);
  return fetch(request, { signal: controller.signal })
    .finally(() => clearTimeout(timerId));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isNavigate = event.request.mode === 'navigate';
  const cacheKey = isNavigate ? './index.html' : event.request;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(cacheKey, { ignoreSearch: isNavigate }).then((cached) => {
        const networkPromise = fetchWithTimeout(event.request, NETWORK_TIMEOUT_MS)
          .then((response) => {
            if (response && response.status === 200 && (response.type === 'basic' || response.type === 'default')) {
              cache.put(cacheKey, response.clone());
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        return networkPromise.then((netResponse) => {
          if (netResponse) return netResponse;
          if (isNavigate) {
            return cache.match('./index.html');
          }
          return new Response('', { status: 504, statusText: 'Gateway Timeout' });
        });
      })
    )
  );
});