const CACHE = 'fitilho-__BUILD_VERSION__';
const STATIC = path => path.startsWith('/assets/') || path.startsWith('/icons/') || path === '/manifest.webmanifest';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch('/', {cache: 'reload'});
    if (!response.ok) throw new Error('Não foi possível preparar o aplicativo.');
    const html = await response.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"?#]+)"/g)].map(match => match[1]);
    await cache.put('/', response);
    await cache.addAll([...new Set([...assets, '/manifest.webmanifest', '/icons/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png'])]);
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(key => key.startsWith('fitilho-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') void self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('/')) || Response.error()));
    return;
  }
  if (!STATIC(url.pathname)) return;
  const cache = caches.open(CACHE);
  const network = fetch(request).then(async response => {
    if (response.ok) await (await cache).put(request, response.clone());
    return response;
  });
  event.waitUntil(network.catch(() => undefined));
  event.respondWith(cache.then(async store => (await store.match(request, {ignoreSearch: true, ignoreVary: true})) || await network.catch(() => Response.error())));
});
