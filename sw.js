const CACHE_VERSION = 'v15';
const CACHE_NAME = 'quranhub-shell-' + CACHE_VERSION;
const DATA_CACHE = 'quranhub-data-' + CACHE_VERSION;
const AUDIO_CACHE = 'quranhub-audio-' + CACHE_VERSION;
const LEGACY_DATA_CACHE = 'quranhub-data-v14';
const LEGACY_AUDIO_CACHE = 'quranhub-audio-v14';

function appPath(path) {
  return new URL(path, self.registration.scope).pathname;
}

const PRECACHE_URLS = [
  appPath('./'),
  appPath('./index.html'),
  appPath('./manifest.json'),
  appPath('./icon.svg')
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const whitelist = [CACHE_NAME, DATA_CACHE, AUDIO_CACHE, LEGACY_DATA_CACHE, LEGACY_AUDIO_CACHE];
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => !whitelist.includes(key)).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await caches.match(request);
  if (cached) {
    if (cacheName !== CACHE_NAME) await cache.put(request, cached.clone());
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok) await cache.put(request, response.clone());
  return response;
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) {
      await cache.put(request, cached.clone());
      return cached;
    }
    throw error;
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request).then((response) => {
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => cached);
  return cached || fetchPromise;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const audioHost = url.hostname === 'audio.qurancdn.com' ||
    url.hostname === 'download.quranicaudio.com';

  if (audioHost) {
    event.respondWith(cacheFirst(request, AUDIO_CACHE));
    return;
  }

  if (
    url.hostname === 'api.quran.com' ||
    url.hostname === 'ummahapi.com' ||
    url.hostname === 'api.islamic.app' ||
    url.hostname === 'public.api.ihsandeen.com'
  ) {
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }

  if (sameOrigin) {
    event.respondWith(staleWhileRevalidate(request, CACHE_NAME));
    return;
  }

  // Do not let the service worker turn arbitrary third-party page resources
  // into an implicit dependency of the installed app.
  event.respondWith(fetch(request).catch(() => new Response('Offline', {
    status: 503,
    statusText: 'Offline'
  })));
});
