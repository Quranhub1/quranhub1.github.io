var CACHE_NAME = 'quranhub-shell-v4';
var DATA_CACHE = 'quranhub-data-v4';
var AUDIO_CACHE = 'quranhub-audio-v4';

var PRECACHE_URLS = ['/', '/index.html', '/manifest.json', '/compat.js'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(PRECACHE_URLS);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  var whitelist = [CACHE_NAME, DATA_CACHE, AUDIO_CACHE];
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (whitelist.indexOf(key) === -1) {
          return caches.delete(key);
        }
        return Promise.resolve(false);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function cacheFirst(request, cacheName) {
  return caches.match(request).then(function (cached) {
    if (cached) return cached;

    return fetch(request).then(function (response) {
      if (response && response.ok) {
        return caches.open(cacheName).then(function (cache) {
          cache.put(request, response.clone());
          return response;
        });
      }
      return response;
    }).catch(function () {
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    });
  });
}

function networkFirst(request, cacheName) {
  return fetch(request).then(function (response) {
    if (response && response.ok) {
      return caches.open(cacheName).then(function (cache) {
        cache.put(request, response.clone());
        return response;
      });
    }
    return response;
  }).catch(function (error) {
    return caches.match(request).then(function (cached) {
      if (cached) return cached;
      throw error;
    });
  });
}

function staleWhileRevalidate(request, cacheName) {
  return caches.open(cacheName).then(function (cache) {
    return cache.match(request).then(function (cached) {
      var fetchPromise = fetch(request).then(function (response) {
        if (response && response.ok) cache.put(request, response.clone());
        return response;
      }).catch(function () { return cached; });
      return cached || fetchPromise;
    });
  });
}

function injectCompat(response) {
  if (!response) return response;
  return response.clone().text().then(function (html) {
    if (html.indexOf('/compat.js') !== -1 || html.indexOf('</body>') === -1) return response;
    html = html.replace('</body>', '<script src="/compat.js"></script></body>');
    var headers = new Headers(response.headers);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    return new Response(html, {
      status: response.status,
      statusText: response.statusText,
      headers: headers
    });
  }).catch(function () { return response; });
}

function navigationResponse(request) {
  return fetch(request).then(function (response) {
    if (!response || !response.ok) return response;
    return injectCompat(response).then(function (appResponse) {
      return caches.open(CACHE_NAME).then(function (cache) {
        cache.put(request, appResponse.clone());
        cache.put('/index.html', appResponse.clone());
        return appResponse;
      });
    });
  }).catch(function (error) {
    return caches.match(request).then(function (cached) {
      if (cached) return injectCompat(cached);
      return caches.match('/index.html').then(function (shell) {
        if (shell) return injectCompat(shell);
        throw error;
      });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url;

  if (request.method !== 'GET') return;

  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }

  if (url.origin === 'https://audio.qurancdn.com') {
    event.respondWith(cacheFirst(request, AUDIO_CACHE));
    return;
  }

  if (
    url.origin === 'https://api.quran.com' ||
    url.origin === 'https://ummahapi.com' ||
    url.origin === 'https://api.islamic.app'
  ) {
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }

  if (url.origin === self.location.origin && request.mode === 'navigate') {
    event.respondWith(navigationResponse(request));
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

  event.respondWith(
    fetch(request).catch(function () {
      return caches.match(request).then(function (cached) {
        return cached || caches.match('/index.html');
      });
    })
  );
});
