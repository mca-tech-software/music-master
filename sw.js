/* Music Master Service Worker — v30 (Flat-Root, Android Chrome, Offline & Auto-Update Ready) */
const CACHE_NAME = 'music-master-cache-v30';
const PRECACHE_URLS = [
  './',
  './app.js',
  './apple-touch-icon-precomposed.png',
  './apple-touch-icon.png',
  './audio.js',
  './circle.html',
  './circle.js',
  './deck-flashcards.js',
  './decks.js',
  './flashcards.js',
  './guitar.js',
  './harmony.js',
  './icon-152.png',
  './icon-167.png',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon.svg',
  './index.html',
  './jazz.js',
  './manifest.json',
  './piano.js',
  './reverse.js',
  './slash.js',
  './styles.css',
  './theme.js',
  './theory.js',
  './vocal.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith('music-master-cache-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Always bypass cache for live GitHub version-check probes
  if (url.searchParams.has('update_check') || req.cache === 'no-store') {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  const isHtml = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html') ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('/');

  if (isHtml) {
    // Network-first for HTML so new GitHub Pages deploys always load fresh
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Static assets: cache-first with network fallback & background cache refresh
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(req).then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      }).catch(() => cached);

      return cached || networkFetch;
    })
  );
});
