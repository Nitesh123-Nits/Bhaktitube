/* Bhakti Tube service worker — caches the app shell, fonts and thumbnails.
 * Videos themselves always stream from YouTube (they can't be cached). */
const VERSION = 'bt-v1';
const SHELL = [
  './', './index.html', './styles.css', './app.js', './videos.js', './feeds.js', './config.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bt-') && !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App shell (same origin): stale-while-revalidate so updates arrive on the next open.
  if (url.origin === location.origin) {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const hit = await c.match(req, { ignoreSearch: true });
        const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // Fonts + thumbnails: cache-first runtime cache.
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || url.hostname === 'i.ytimg.com') {
    e.respondWith(
      caches.open(VERSION + '-rt').then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try { const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }
        catch { return hit || Response.error(); }
      })
    );
  }
  // Everything else (YouTube player, video streams): network only.
});
