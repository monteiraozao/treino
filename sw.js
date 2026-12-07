// =====================================================================
// Service worker: guarda a app em cache para funcionar offline.
// IMPORTANTE: ao publicar alterações, sobe a versão (v4 → v5...).
// =====================================================================
const CACHE = 'treino-v5';
const IMG_CACHE = 'treino-imagens-v1'; // imagens dos exercícios (não muda com as versões)

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './library.js',
  './extras.js',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE && k !== IMG_CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Imagens da free-exercise-db: cache primeiro (depois da 1.ª vez funcionam offline)
  if (url.hostname === 'raw.githubusercontent.com') {
    event.respondWith(caches.open(IMG_CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }
      catch (e) { return new Response('', { status: 504 }); }
    }));
    return;
  }

  // Ficheiros da app: responde com a cache e atualiza em segundo plano
  event.respondWith(caches.open(CACHE).then(async (c) => {
    const cached = await c.match(req, { ignoreSearch: true });
    const network = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => cached);
    return cached || network;
  }));
});
