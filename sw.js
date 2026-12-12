/* Music Master Service Worker — v37 (Flat-Root, Offline & Strictly Opt-In Updates) */
const CACHE_NAME = 'music-master-cache-v37';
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
  './notes-trainer.js',
  './piano.js',
  './styles.css',
  './theme.js',
  './theory.js',
  './vocal.js'
];

self.addEventListener('install', (event) => {
  // Precache v37 without calling skipWaiting() so running apps NEVER auto-upgrade without user consent.
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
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

  // Always bypass cache for live GitHub version checks or user-initiated update reloads
  if (url.searchParams.has('update_check') || url.searchParams.has('updated') || req.cache === 'no-store') {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  // Strictly cache-first for all app files (including index.html) so the installed build
  // stays locked until the user explicitly chooses "Update Now" in the banner or Settings.
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            cache.put(req, res.clone());
          }
          return res;
        }).catch(() => cache.match('./index.html'));
      })
    )
  );
});
