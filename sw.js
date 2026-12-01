// =====================================================================
// Service worker: um pequeno script que corre "por trás" da página e
// interceta os pedidos de rede. Guardamos os ficheiros da app numa cache,
// por isso ela abre mesmo sem internet (no ginásio, por exemplo).
//
// IMPORTANTE: sempre que mudares algum ficheiro e publicares, aumenta a
// versão abaixo (v1 → v2). Assim o telemóvel descarrega a versão nova.
// =====================================================================
const CACHE = 'treino-v1';

// Caminhos relativos ("./") para funcionar em https://utilizador.github.io/nome-do-repo/
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './data.js',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

// 1. Instalação: guarda todos os ficheiros na cache
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

// 2. Ativação: apaga caches de versões antigas
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// 3. Pedidos: responde logo com a cache e, em segundo plano, vai buscar
//    a versão mais recente à rede para a próxima vez ("stale-while-revalidate").
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(event.request, { ignoreSearch: true });
      const network = fetch(event.request)
        .then((res) => { if (res.ok) cache.put(event.request, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    })
  );
});
