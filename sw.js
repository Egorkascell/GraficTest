const CACHE_NAME = 'grafic-5b-v6.2';
const NETWORK_TIMEOUT_MS = 2500;
const ASSETS = [
  './',
  './index.html',
  './style.css?v=6.2',
  './core.js?v=6.2',
  './app.js?v=6.2',
  './manifest.json',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { signal: controller.signal })
    .finally(() => clearTimeout(timerId));
}

function updateCacheInBackground(request, cacheKey) {
  return fetchWithTimeout(request, NETWORK_TIMEOUT_MS)
    .then((response) => {
      if (response && response.status === 200 && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
      }
      return response;
    })
    .catch(() => null);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        const bgFetch = updateCacheInBackground(event.request, './index.html');
        if (cached) {
          event.waitUntil(bgFetch);
          return cached;
        }
        return bgFetch.then((res) => res || caches.match('./index.html'));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const bgFetch = updateCacheInBackground(event.request, event.request);
      if (cached) {
        event.waitUntil(bgFetch);
        return cached;
      }
      return bgFetch.then((res) => res || Response.error());
    })
  );
});