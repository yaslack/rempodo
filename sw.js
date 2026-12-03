const CACHE_NAME = 'rempodo-v9';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './ui.css',
  './manifest.webmanifest',
  './icon.svg',
  './apple-touch-icon.png',
  './app-icon-192.png',
  './app-icon-512.png',
  './fonts/nunito-latin-wght-normal.woff2',
  './data/pedi.js',
  './data/pedi-25.js',
  './data/illus-manifest.js',
  './js/icons.js',
  './js/fsrs.js',
  './js/store.js',
  './js/fx.js',
  './js/deck.js',
  './js/learn.js',
  './js/outliner.js',
  './js/queue.js',
  './js/occlusion.js',
  './js/jury.js',
  './js/app.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(CORE_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const isImage = /\.(webp|jpg|jpeg|png|svg|woff2)$/i.test(url.pathname);

  if (isImage) {
    // Cache-first for static images
    e.respondWith(
      caches.match(e.request).then((cached) => cached || fetch(e.request).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
        }
        return res;
      }))
    );
    return;
  }

  // Network-first for HTML/CSS/JS so updates appear immediately on mobile!
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
