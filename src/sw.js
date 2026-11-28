/* eslint-disable no-restricted-globals */
// Chess বাংলা — Offline-First PWA Service Worker
// Precaches the compiled Vite app bundle, core game logic, board assets,
// and Web Worker chess engine plus static shell routes.

const CACHE_VERSION = 'v3';
const CORE_CACHE = `chess-bangla-core-${CACHE_VERSION}`;
const RUNTIME_CACHE = `chess-bangla-runtime-${CACHE_VERSION}`;
const FONTS_CACHE = `chess-bangla-fonts-${CACHE_VERSION}`;

const ACTIVE_CACHES = new Set([CORE_CACHE, RUNTIME_CACHE, FONTS_CACHE]);

const INJECTED_MANIFEST = self.__WB_MANIFEST || [];

const PRECACHE_URLS = Array.from(
  new Set([
    '/',
    '/index.html',
    '/play',
    '/learn',
    '/puzzles',
    '/progress',
    '/settings',
    '/about',
    '/offline.html',
    '/manifest.webmanifest',
    '/app-icon.png',
    '/favicon-32x32.png',
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    '/pwa-maskable-512x512.png',
    '/apple-touch-icon.png',
    ...INJECTED_MANIFEST.map((entry) => {
      const raw = typeof entry === 'string' ? entry : entry.url;
      return raw.startsWith('/') ? raw : `/${raw}`;
    }),
  ])
);

const CORE_ASSET_PATTERN =
  /\/(assets\/|src\/lib\/chess\/|src\/components\/chess\/|src\/data\/|node_modules\/\.vite\/)|(\.(js|mjs|css|wasm|svg|png|jpg|jpeg|webp|woff2?|webmanifest)$)/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CORE_CACHE).then(async (cache) => {
      // Cache each core URL resiliently so one missing optional route never blocks install
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          try {
            const req = new Request(url, { cache: 'reload' });
            const res = await fetch(req);
            if (res && res.ok) {
              await cache.put(url, res);
            }
          } catch {
            // Ignore individual fetch errors during dev/offline install
          }
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !ACTIVE_CACHES.has(key)).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request, { ignoreSearch: false });
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response && (response.status === 200 || response.type === 'opaque')) {
    const cache = await caches.open(cacheName);
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.status === 200) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }

  const fresh = await networkPromise;
  if (fresh) {
    return fresh;
  }

  return new Response('', { status: 504, statusText: 'Offline asset unavailable' });
}

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(CORE_CACHE);
      cache.put(request, response.clone());
      // Keep root shell fresh for any offline SPA route fallback
      const url = new URL(request.url);
      if (url.pathname === '/') {
        cache.put('/', response.clone());
      }
    }
    return response;
  } catch {
    const exactMatch = await caches.match(request);
    if (exactMatch) return exactMatch;

    const url = new URL(request.url);
    const pathMatch = await caches.match(url.pathname);
    if (pathMatch) return pathMatch;

    const rootShell = (await caches.match('/')) || (await caches.match('/index.html'));
    if (rootShell) return rootShell;

    const offlinePage = await caches.match('/offline.html');
    if (offlinePage) return offlinePage;

    return new Response('Offline — Chess বাংলা', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cache Google Fonts stylesheets & font files for crisp offline Bangla/Latin rendering
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(cacheFirst(request, FONTS_CACHE));
    return;
  }

  // Only handle same-origin requests beyond fonts
  if (url.origin !== self.location.origin) return;

  // Live API, Vite dev endpoints/modules, and WebRTC/billing endpoints stay network-only
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // Navigation requests (/, /play, /learn, /puzzles, etc.)
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Core game logic, board assets, chess engine Web Worker, styles, and icons
  if (CORE_ASSET_PATTERN.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, CORE_CACHE));
    return;
  }

  // Remaining static same-origin assets
  event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
});
