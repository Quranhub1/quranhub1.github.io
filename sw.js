const CACHE_NAME = 'quranhub-shell-v24';
const DATA_CACHE = 'quranhub-data-v16';
const AUDIO_CACHE = 'quranhub-audio-v16';

// Cache the first-party application shell and its page modules for offline use.
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon.svg',
  '/css/styles.css',
  '/js/core.js',
  '/js/quran.js',
  '/js/libraries.js',
  '/js/audio.js',
  '/js/app.js',
  '/js/pwa.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        const promises = PRECACHE_URLS.map((url) =>
          fetch(url).then((response) => {
            if (response && response.ok) {
              return cache.put(url, response.clone());
            }
            console.warn('[QuranHub SW] install: skipped non-ok response for', url);
          }).catch((error) => {
            console.warn('[QuranHub SW] install: failed to cache', url, error);
          })
        );
        return Promise.all(promises);
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const whitelist = [CACHE_NAME, DATA_CACHE, AUDIO_CACHE, 'quranhub-data-v14', 'quranhub-audio-v14', 'quranhub-data-v15', 'quranhub-audio-v15'];
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => !whitelist.includes(key)).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  } catch (err) {
    return new Response('This resource has not been saved for offline use yet.', {
      status: 503,
      statusText: 'Offline'
    });
  }
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(cacheName);
      await cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await caches.match(request);
    if (cached) return cached;
    return new Response(JSON.stringify({
      offline: true,
      message: 'This content has not been opened and saved on this device yet.'
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request).then((response) => {
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => cached || new Response('Offline', { status: 503, statusText: 'Offline' }));
  return cached || fetchPromise;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Protected audio is served by Android's native WebView / service-worker
  // request interceptor. Do not call fetch(request) from inside this worker:
  // appassets.androidplatform.net is a virtual WebView origin, not a network
  // server, so that fetch rejects before the native local-file handler can serve
  // the MP3. Also keep audio out of Cache Storage because Range requests matter.
  if (url.origin === self.location.origin && url.pathname.startsWith('/offline-audio/')) {
    return;
  }

  if (url.origin === 'https://audio.qurancdn.com') {
    event.respondWith(cacheFirst(request, AUDIO_CACHE));
    return;
  }
  if (
    url.origin === 'https://api.quran.com' ||
    url.origin === 'https://ummahapi.com' ||
    url.origin === 'https://api.islamic.app' ||
    url.origin === 'https://public.api.ihsandeen.com'
  ) {
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }
  if (
    url.origin === self.location.origin ||
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com' ||
    url.origin === 'https://cdnjs.cloudflare.com'
  ) {
    event.respondWith(staleWhileRevalidate(request, CACHE_NAME));
    return;
  }
  event.respondWith(fetch(request).catch(() =>
    caches.match(request).then((cached) => cached || new Response('Offline', { status: 503 }))
  ));
});
