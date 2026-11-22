/* Bhakti Tube service worker — caches the app shell, fonts and thumbnails.
 * Videos themselves always stream from YouTube (they can't be cached). */
const VERSION = 'bt-v13';
const SHELL = [
  './', './index.html', './styles.css', './app.js', './pooja.js', './videos.js', './feeds.js', './config.js', './manifest.webmanifest',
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

  // App files (same origin): NETWORK FIRST, so a new version shows on the very next open.
  // The saved copy is only used when there is no internet.
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((cc) => cc.put(req, c)); } return r; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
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
