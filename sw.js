/* Service worker: permite usar la app sin conexión (p. ej. en el mercadillo). */
const CACHE = 'vinkla-v1';
const ASSETS = [
  './',
  'index.html',
  'css/styles.css',
  'manifest.webmanifest',
  'icons/icon.svg',
  'js/store.js',
  'js/ui.js',
  'js/app.js',
  'js/views/inicio.js',
  'js/views/stock.js',
  'js/views/ventas.js',
  'js/views/presupuestos.js',
  'js/views/mercadillo.js',
  'js/views/tpv.js',
  'js/views/ajustes.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

/* Red primero (para recibir actualizaciones) y caché si no hay conexión */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
