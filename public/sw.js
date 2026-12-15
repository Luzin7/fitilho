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

function safePushUrl(value) {
  if (typeof value !== 'string' || !/^\/(?!\/)/.test(value)) return '/?tab=clubes';
  try {
    const url = new URL(value, self.location.origin);
    if (url.origin === self.location.origin) return url.pathname + url.search + url.hash;
  } catch {}
  return '/?tab=clubes';
}
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch {}
  const title = typeof payload.title === 'string' ? payload.title : 'Fitilho';
  const body = typeof payload.body === 'string' ? payload.body : 'Nova atividade no seu clube.';
  const tag = typeof payload.tag === 'string' ? payload.tag : 'fitilho-club';
  const clubId = typeof payload.clubId === 'string' ? payload.clubId : null;
  const url = safePushUrl(payload.url);
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag, data: { url, clubId },
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = safePushUrl(event.notification.data?.url);
  const clubId = typeof event.notification.data?.clubId === 'string' ? event.notification.data.clubId : null;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = clients.find(item => {
      try { return new URL(item.url).origin === self.location.origin; } catch { return false; }
    });
    if (!client) return self.clients.openWindow(url);
    client.postMessage({ type: 'FITILHO_OPEN_CLUB', clubId, url });
    return client.focus();
  })());
});
