// =====================================================================
// Service worker: guarda a app em cache para funcionar offline.
// IMPORTANTE: ao publicar alterações, sobe a versão (v10 → v11...).
// =====================================================================
const CACHE = 'treino-v11';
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
  // cache: 'reload' obriga a ir à rede: sem isto o browser podia encher a
  // cache nova com os ficheiros ANTIGOS da sua cache HTTP (era o que acontecia).
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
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

  // Ficheiros da app: rede primeiro (versão mais recente); cache só sem rede
  event.respondWith(caches.open(CACHE).then(async (c) => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) c.put(req, res.clone());
      return res;
    } catch (e) {
      return (await c.match(req, { ignoreSearch: true })) || Response.error();
    }
  }));
});
