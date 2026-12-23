// Increment VERSION whenever any app-shell file changes. A new worker waits until old tabs close.
const VERSION = 'v1.1.0';
const PREFIX = `fretboard:${self.registration.scope}:`;
const CACHE = PREFIX + VERSION;
const ASSETS = ['./', './index.html', './styles.css', './music.js', './app.js', './chords.js', './chord-app.js', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'];
const urlOf = path => new URL(path, self.registration.scope).href;
const SHELL_URLS = new Set(ASSETS.map(urlOf));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(urlOf))));
  // No skipWaiting: avoids mixing an old running app with newly deployed modules.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.href.startsWith(scope.href)) return;
  if (request.mode === 'navigate') {
    // This is a single-page, buildless app. Serve the matching cached shell online and offline.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return await cache.match(urlOf('./index.html')) || fetch(request);
    })());
    return;
  }
  if (SHELL_URLS.has(url.href)) event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(request) || fetch(request);
  })());
});
