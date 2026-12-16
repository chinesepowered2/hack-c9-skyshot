/* global self, caches, fetch, URL, Response */

const PRECACHE_VERSION = '__SKYSHOT_VERSION__';
const PRECACHE_MANIFEST = [];
const CACHE_PREFIX = 'skyshot-';
const CACHE_NAME = CACHE_PREFIX + PRECACHE_VERSION;
const OFFLINE_RESPONSE = new Response('Offline', {
  status: 503,
  statusText: 'Offline',
  headers: { 'Content-Type': 'text/plain' },
});

function precacheUrls() {
  return PRECACHE_MANIFEST.map((entry) => entry.url);
}

function navigationFallback(request) {
  const url = new URL(request.url);
  const path = url.pathname;
  const isBoard =
    path.endsWith('/board/') || path.endsWith('/board') || path.endsWith('/board/index.html');
  const fallbackPath = isBoard ? './board/index.html' : './index.html';
  const fallbackUrl = new URL(fallbackPath, self.location.href).href;
  return caches.match(fallbackUrl, { ignoreVary: true });
}

function cacheResponse(request, response) {
  if (!response.ok) {
    return;
  }
  const copy = response.clone();
  caches
    .open(CACHE_NAME)
    .then((cache) => cache.put(request, copy))
    .catch(() => undefined);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(precacheUrls()))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          cacheResponse(request, response);
          return response;
        })
        .catch(() =>
          navigationFallback(request).then((fallback) => fallback ?? OFFLINE_RESPONSE),
        ),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      if (cached !== undefined) {
        return cached;
      }
      return fetch(request)
        .then((response) => {
          cacheResponse(request, response);
          return response;
        })
        .catch(() => OFFLINE_RESPONSE);
    }),
  );
});
