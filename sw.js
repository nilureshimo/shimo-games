// Kill switch do service worker do site jogável antigo.
//
// O Shimo Games agora é aplicativo: este endereço só mostra a página de
// download. Navegadores que instalaram o PWA antigo ainda têm o service
// worker velho guardado e podem servir o jogo do cache (ou uma página
// quebrada). Este arquivo substitui aquele service worker: apaga todos
// os caches, se desregistra e recarrega as abas abertas, que passam a
// carregar a página de download direto da rede.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.map((nome) => caches.delete(nome)));
    await self.registration.unregister();
    const abas = await self.clients.matchAll({ type: 'window' });
    for (const aba of abas) aba.navigate(aba.url);
  })());
});
