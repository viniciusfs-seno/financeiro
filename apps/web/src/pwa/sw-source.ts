/** Build-time source only. No financial/API response is ever added to this cache. */
export function serviceWorkerSource(version: string, paths: string[], digests: Record<string,string>) {
  return `
const CACHE = ${JSON.stringify('financeiro-public-' + version)};
const ALLOWED = new Set(${JSON.stringify(paths)});
const DIGESTS = ${JSON.stringify(digests)};
async function verified(path, response) {
  if (!response || !response.ok || response.redirected || !['basic','default'].includes(response.type)) return false;
  if (response.url && response.url !== new URL(path, self.location.origin).href) return false;
  const bytes = await response.clone().arrayBuffer();
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2,'0')).join('');
  return digest === DIGESTS[path];
}
async function cached(path) {
  try {
    const cache = await caches.open(CACHE), response = await cache.match(path);
    if (await verified(path, response)) return response;
    if (response) await cache.delete(path);
  } catch { /* Unavailable public storage never authorizes an unverified body. */ }
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    try {
      // Validate the entire build before persisting any response. A URL alone
      // does not prove that a server returned a public asset (or even an asset).
      const responses = [];
      for (const path of ALLOWED) {
        const request = new Request(path, {cache:'reload', credentials:'omit', redirect:'error'});
        const response = await fetch(request);
        if (!await verified(path, response)) throw new Error('Public build integrity unavailable');
        responses.push([request,response]);
      }
      const cache = await caches.open(CACHE);
      for (const [request,response] of responses) await cache.put(request,response);
    } catch (error) {await caches.delete(CACHE); throw error;}
  })());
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
    event.respondWith(fetch(request).catch(async () => (await cached('/offline.html')) || new Response('Conexão indisponível. Nenhum registro está disponível offline.', {status:503, headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})));
    return;
  }
  if (url.search || !ALLOWED.has(url.pathname)) return;
  event.respondWith(cached(url.pathname).then(response => response || fetch(request)));
});
// No push, notification, sync, periodicSync, command queue or financial storage.
`;
}
