// Keeps the app working with no internet. Entries themselves are stored in the page (localStorage).
const CACHE = 'bb-tasklog-v5';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './reminders.ics',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function saveCopy(req, res) {
  if (res && res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Only this app's own files. Calls to Google Apps Script go straight to the network.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // The page itself: try the network first (so updates show on the first open),
  // fall back to the saved copy after 4 seconds or when offline.
  if (req.mode === 'navigate') {
    event.respondWith(new Promise((resolve) => {
      let done = false;
      const fallback = () => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || caches.match('./index.html'))
        .then((hit) => { if (!done && hit) { done = true; resolve(hit); } });
      const timer = setTimeout(fallback, 4000);
      fetch(req).then((res) => {
        clearTimeout(timer);
        saveCopy(req, res);
        if (!done) { done = true; resolve(res); }
      }).catch(() => { clearTimeout(timer); fallback().then(() => { if (!done) { done = true; resolve(Response.error()); } }); });
    }));
    return;
  }

  // Icons and other files: saved copy first, refreshed in the background.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req).then((res) => saveCopy(req, res)).catch(() => cached);
      return cached || network;
    })
  );
});
