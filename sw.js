// Radar do Golo — Service Worker
// Cache estático + notificações push

const CACHE_NAME = 'radar-golo-v2';
const STATIC_ASSETS = [
  '/analista-desporto/',
  '/analista-desporto/index.html',
  '/analista-desporto/manifest.webmanifest',
];

// Padrões para cache aggressivo (1 ano)
const CACHE_PATTERNS = [
  /\.(?:js|css|png|svg|webp|woff2?)$/,
  /\/icons\/clubs\//,
  /\/jogadores\/.*\.json$/,
];

// Padrões para cache curto (1 minuto)
const SHORT_CACHE_PATTERNS = [
  /\/historico\/.*\.csv$/,
  /\/dados\/.*\.csv$/,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

function shouldCacheLong(request) {
  const url = new URL(request.url);
  // Não cachear módulos ES (imports) que têm query string ou são módulos ES
  if (url.search.includes('v=') || request.headers.get('Accept')?.includes('module')) {
    return false;
  }
  return CACHE_PATTERNS.some((pattern) => pattern.test(url.pathname));
}

function shouldCacheShort(request) {
  const url = new URL(request.url);
  return SHORT_CACHE_PATTERNS.some((pattern) => pattern.test(url.pathname));
}

async function cacheFirstLong(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    return new Response('Offline', { status: 503 });
  }
}

async function cacheFirstShort(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    const age = Date.now() - (cached.headers.get('sw-cached-at') ? parseInt(cached.headers.get('sw-cached-at')) : 0);
    if (age < 60000) return cached; // 1 minuto
  }

  try {
    const response = await fetch(request);
    if (response.ok) {
      const headers = new Headers(response.headers);
      headers.set('sw-cached-at', Date.now().toString());
      const newResponse = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
      cache.put(request, newResponse.clone());
    }
    return response;
  } catch (e) {
    return cached || new Response('Offline', { status: 503 });
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    const cached = await cache.match(request);
    return cached || new Response('Offline', { status: 503 });
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Skip non-GET
  if (request.method !== 'GET') return;

  // Skip cross-origin (except known APIs we want to cache)
  if (url.origin !== location.origin) {
    // Allow caching for known CDN/API domains
    const allowedOrigins = [
      'https://fonts.googleapis.com',
      'https://fonts.gstatic.com',
      'https://cdn.jsdelivr.net',
      'https://site.api.espn.com',
      'https://site.web.api.espn.com',
      'https://sports.bzzoiro.com',
      'https://www.thesportsdb.com',
      'https://raw.githubusercontent.com',
    ];
    if (!allowedOrigins.some((o) => url.origin === o.replace('https://', ''))) {
      return; // Let browser handle cross-origin
    }
  }

  if (shouldCacheLong(request)) {
    event.respondWith(cacheFirstLong(request));
  } else if (shouldCacheShort(request)) {
    event.respondWith(cacheFirstShort(request));
  } else if (request.destination === 'document' || request.destination === '') {
    event.respondWith(networkFirst(request));
  }
  // Other requests (API calls, etc.) pass through
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch (_) {
    data = { title: 'Radar do Golo', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Radar do Golo', {
      body: data.body || '',
      tag: data.tag || undefined,
      icon: '/analista-desporto/maskable_icon_x192.png',
      badge: '/analista-desporto/maskable_icon_x192.png',
      data: { url: data.url || './' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});

// Background sync for offline actions (future)
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-favorites') {
    event.waitUntil(syncFavorites());
  }
});

async function syncFavorites() {
  // Placeholder for future offline favorites sync
  console.log('Background sync: favorites');
}