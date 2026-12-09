/**
 * Movie Night Android — Service Worker (GitHub Pages Relative Paths)
 */
const CACHE_NAME = "movie-night-android-v6";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=6",
  "./storage.js?v=6",
  "./importer.js?v=6",
  "./app.js?v=6",
  "./manifest.json?v=6",
  "./icon-192.png?v=6",
  "./icon-512.png?v=6",
  "./icon-maskable-512.png?v=6"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match("./index.html")))
  );
});
