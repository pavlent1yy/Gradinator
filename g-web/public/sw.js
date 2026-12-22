const SHELL_CACHE = 'gradinator-shell-v2';
const FLIGHT_CACHE = 'gradinator-flight-v2';
const PAGES = ['/', '/week', '/teachers', '/dates', '/search', '/rooms'];

async function saveAsset(cache, input) {
  const url = new URL(input, self.location.origin);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/_next/static/')) return;
  if (await cache.match(url)) return;
  const response = await fetch(url, { cache: 'reload' });
  if (!response.ok) throw new Error('Asset unavailable');
  await cache.put(url, response.clone());
  if (url.pathname.endsWith('.css')) {
    const css = await response.text();
    await Promise.all([...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)]
      .map((match) => saveAsset(cache, new URL(match[1], url))));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    for (const page of PAGES) {
      const response = await fetch(page, { cache: 'reload', credentials: 'omit' });
      if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html')) throw new Error('Page unavailable');
      await cache.put(page, response.clone());
      const html = await response.text();
      const assets = new Set([...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map((match) => match[1]));
      await Promise.all([...assets].map((asset) => saveAsset(cache, asset)));
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if ((key.startsWith('gradinator-shell-') && key !== SHELL_CACHE)
        || (key.startsWith('gradinator-flight-') && key !== FLIGHT_CACHE)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function networkFirst(request, cacheName, key) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) {
      try {
        await cache.put(key, response.clone());
        const keys = await cache.keys();
        const limit = cacheName === FLIGHT_CACHE ? 60 : 160;
        await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((entry) => cache.delete(entry)));
      } catch {}
      return response;
    }
    if (response.status < 500) return response;
    return (await cache.match(key)) ?? response;
  } catch {
    const saved = await cache.match(key);
    if (saved) return saved;
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      return (await cache.match(request)) ?? networkFirst(request, SHELL_CACHE, request);
    })());
  } else if (PAGES.includes(url.pathname)) {
    if (request.mode === 'navigate') {
      event.respondWith(networkFirst(request, SHELL_CACHE, new Request(`${url.origin}${url.pathname}`)));
    } else if (request.headers.get('RSC') === '1') {
      event.respondWith(networkFirst(request, FLIGHT_CACHE, request));
    }
  }
});
