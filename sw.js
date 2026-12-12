/* ==========================================================================
   Mr. Impostor — Service Worker (Offline Cache-First, Versioned)
   Bump CACHE_VERSION whenever you update any app file.
   ========================================================================== */

const CACHE_VERSION = "mr-impostor-v9";
const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./words.js",
  "./app.js",
  "./js/utils.js",
  "./js/storage.js",
  "./js/sound.js",
  "./js/timer.js",
  "./js/wordBank.js",
  "./js/presets.js",
  "./js/changelog.js",
  "./js/gameEngine.js",
  "./js/overlay.js",
  "./js/setupView.js",
  "./js/wordsView.js",
  "./js/gameView.js",
  "./js/app.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  // Do NOT call skipWaiting() automatically — wait until the user taps Refresh
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => {
          if (event.request.mode === "navigate") {
            return caches.match("./index.html");
          }
          return new Response("Offline", { status: 503, statusText: "Offline" });
        });
    })
  );
});
