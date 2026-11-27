/* Service worker: la app funciona sin conexión. Sube CACHE al publicar cambios. */
const CACHE = 'rutinapp-v8';
const ASSETS = ['./', 'index.html', 'css/style.css', 'js/logic.js', 'js/app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'img/ejercicios/abs.svg',
  'img/ejercicios/arnold.svg',
  'img/ejercicios/banca.svg',
  'img/ejercicios/cardio.svg',
  'img/ejercicios/cerrado.svg',
  'img/ejercicios/concentrado.svg',
  'img/ejercicios/curl_barra.svg',
  'img/ejercicios/curl_inverso.svg',
  'img/ejercicios/estira.svg',
  'img/ejercicios/ext_triceps.svg',
  'img/ejercicios/flexiones.svg',
  'img/ejercicios/fondos.svg',
  'img/ejercicios/generico_barra.svg',
  'img/ejercicios/generico_cardio.svg',
  'img/ejercicios/generico_cuerpo.svg',
  'img/ejercicios/generico_mancuernas.svg',
  'img/ejercicios/hip.svg',
  'img/ejercicios/inc_barra.svg',
  'img/ejercicios/inc_mancuernas.svg',
  'img/ejercicios/laterales.svg',
  'img/ejercicios/martillo.svg',
  'img/ejercicios/militar.svg',
  'img/ejercicios/pajaros.svg',
  'img/ejercicios/patadas.svg',
  'img/ejercicios/pdr.svg',
  'img/ejercicios/piernas_elev.svg',
  'img/ejercicios/plancha.svg',
  'img/ejercicios/pullover.svg',
  'img/ejercicios/remo_barra.svg',
  'img/ejercicios/remo_inclinado.svg',
  'img/ejercicios/remo_mano.svg',
  'img/ejercicios/sentadilla.svg',
  'img/ejercicios/talones.svg',
  'img/ejercicios/zancadas.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Red primero (siempre la última versión) y caché como respaldo sin conexión.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // Apps Script no se intercepta
  e.respondWith(
    fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match('index.html')))
  );
});
