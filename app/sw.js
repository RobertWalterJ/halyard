/* Halyard service worker.

   Strategy: network-first with a cache fallback, plus a full precache at install.
   Cache-first would be marginally faster, but it pins whatever was cached the
   first time — you would keep running old code until the cache name changed.
   Network-first means the app is always current when the server is reachable
   and still works completely offline when it is not. */
const CACHE = 'halyard-v16';

// Deliberately NOT listing data/packs/*.json here. The sub-national packs are
// several megabytes and most people will never switch them on; precaching them
// would make every install pay for all of them. The fetch handler below caches
// each pack the first time it is actually used, so it works offline after that.
// cache.addAll() is all or nothing, so only the small core goes through it.
// The big data files (flag-svgs.json is about 2 MB) are filled in one at a
// time afterwards, and a failure there never blocks the install.
const CORE = [
  '.',
  'index.html',
  'styles.css',
  'app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];
const REST = [
  'data/flags.json',
  'data/flag-svgs.json',
  'data/map.json',
  'fonts/bricolage-latin.woff2',
  'fonts/bricolage-latin-ext.woff2',
  'fonts/instrument-latin.woff2',
  'fonts/instrument-latin-ext.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE).then(() => REST.reduce(
        (p, u) => p.then(() => c.add(u).catch(() => {})), Promise.resolve())))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('halyard-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }))
          .then((hit) => hit || caches.open(CACHE).then((c) => c.match('index.html')))
      )
  );
});
