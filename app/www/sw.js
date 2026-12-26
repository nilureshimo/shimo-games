// Service worker mínimo: deixa o app ser instalado na tela inicial.
// Sempre busca da rede (o jogo é ao vivo); se a rede falhar, usa o que tiver guardado.
const CACHE = 'shimo-games-v5';
// relativos: funciona tanto no servidor (/) quanto no site fixo (/shimo-games/)
const BASE = ['./', 'css/app.css', 'js/app.js', 'manifest.webmanifest', 'img/icone-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // só guarda os arquivos do próprio site; API, tempo real e o gist vão direto pra rede
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/') || url.pathname.endsWith('/ws')) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && url.origin === location.origin) {
      const copia = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copia));
    }
    return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('./'))));
});
