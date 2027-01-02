// Keeps what has been loaded, so that the editor works without a network afterwards.
const CACHE = 'latex-editor-1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('latex-editor-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

/** Files whose name changes with their content never have to be asked for again. */
const isFixed = (path) => /\/tex\/releases\/|\/assets\//.test(path);

/** Removes the TeX system that the site used before. */
async function forgetOld(cache, response) {
  const { release } = await response.json();
  for (const { url } of await cache.keys()) if (url.includes('/tex/releases/') && !url.includes(`/${release}/`)) await cache.delete(url);
}

async function answer(request) {
  const cache = await caches.open(CACHE);
  const url = new URL(request.url);
  const range = request.headers.get('range');
  // A part of a file is kept as a file of its own: the cache accepts only whole answers.
  const key = url.origin + url.pathname + (range ? `?${range}` : '');
  const stored = await cache.match(key);
  const back = () => (range ? new Response(stored.body, { status: 206, headers: stored.headers }) : stored);
  if (stored && isFixed(url.pathname)) return back();
  try {
    const response = await fetch(request);
    if (response.status === (range ? 206 : 200)) {
      const copy = response.clone();
      if (url.pathname.endsWith('/tex/current.json')) forgetOld(cache, response.clone()).catch(() => {});
      cache.put(key, range ? new Response(copy.body, { headers: copy.headers }) : copy).catch(() => {});
    }
    return response;
  } catch (error) {
    if (stored) return back();
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method === 'GET' && request.url.startsWith(self.registration.scope)) event.respondWith(answer(request));
});
