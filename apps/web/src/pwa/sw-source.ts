/** Build-time source only. No financial/API response is ever added to this cache. */
export function serviceWorkerSource(version: string, paths: string[]) {
  return `
const CACHE = ${JSON.stringify('financeiro-public-' + version)};
const ALLOWED = new Set(${JSON.stringify(paths)});
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...ALLOWED].map(path => new Request(path, {cache:'reload', credentials:'omit'})))));
  // Intentionally no skipWaiting: all previous clients must close normally.
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('financeiro-public-') && key !== CACHE).map(key => caches.delete(key)))));
  // No clients.claim, forced navigation, or reload of an open operation.
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('authorization')) return;
  if (request.mode === 'navigate' && /^(\\/(app|demo)(\\/|$)|\\/(entrar|comecar)?$)/.test(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (await caches.open(CACHE)).match('/offline.html')));
    return;
  }
  if (url.search || !ALLOWED.has(url.pathname)) return;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.pathname)) || fetch(request)));
});
// No push, notification, sync, periodicSync, command queue or financial storage.
`;
}
