const cacheName = 'rahma-public-v3';
const publicPaths = ['/', '/account.html', '/style.css', '/print-refresh.css', '/app.js', '/services.json', '/logo.svg', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'].map(file => new URL('.' + file, self.registration.scope).pathname);
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(publicPaths))));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith('rahma-public-') && key !== cacheName) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !publicPaths.includes(url.pathname)) return;
  event.respondWith(fetch(event.request).catch(async () => {
    const cached = await (await caches.open(cacheName)).match(url.pathname);
    return cached || Response.error();
  }));
});
