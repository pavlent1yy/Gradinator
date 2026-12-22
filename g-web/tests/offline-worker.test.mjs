import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');

function worker(network) {
  const origin = 'https://example.test';
  const handlers = {};
  const stores = new Map();
  const absolute = (key) => new URL(typeof key === 'string' || key instanceof URL ? key : key.url, origin).href;
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        match: async (key) => entries.get(absolute(key))?.clone(),
        put: async (key, response) => entries.set(absolute(key), response.clone()),
        keys: async () => [...entries.keys()].map((key) => new Request(key)),
        delete: async (key) => entries.delete(absolute(key)),
      };
    },
  };
  vm.runInNewContext(source, {
    URL, Request, Response, caches,
    fetch: (...args) => network.current(...args),
    self: { location: { origin }, clients: { claim: async () => {} }, addEventListener: (type, handler) => { handlers[type] = handler; } },
  });
  return {
    stores,
    install: () => { let pending; handlers.install({ waitUntil: (promise) => { pending = promise; } }); return pending; },
    request: (path, mode = 'navigate', method = 'GET', headers = {}) => {
      let response;
      handlers.fetch({ request: { url: `${origin}${path}`, mode, method, headers: new Headers(headers) }, respondWith: (promise) => { response = promise; } });
      return response;
    },
  };
}

function fixture(input) {
  const path = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, 'https://example.test').pathname;
  if (path.endsWith('.css')) return new Response('body{font-family:test}@font-face{src:url(../media/test.woff2)}', { headers: { 'Content-Type': 'text/css' } });
  if (path.startsWith('/_next/static/')) return new Response('asset');
  return new Response(`<html><head><link href="/_next/static/css/main.css" rel="stylesheet"></head><body>${path}<script src="/_next/static/chunks/app.js"></script></body></html>`, { headers: { 'Content-Type': 'text/html' } });
}

test('installation saves pages, scripts, styles and fonts for an offline restart', async () => {
  const network = { current: async (input) => fixture(input) };
  const app = worker(network);
  await app.install();
  network.current = async () => { throw new Error('Offline'); };
  for (const page of ['/', '/week', '/teachers', '/dates', '/search', '/rooms']) {
    const response = await app.request(`${page}?date=2026-12-22&group=A`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<html>/);
  }
  for (const path of ['/_next/static/chunks/app.js', '/_next/static/css/main.css', '/_next/static/media/test.woff2']) {
    assert.equal((await app.request(path, 'cors')).status, 200);
  }
});

test('the worker leaves all APIs, private pages and mutations to the network', () => {
  const app = worker({ current: async () => fixture('/') });
  for (const path of ['/api/core/schedule', '/api/core/auth/me', '/api/core/absences', '/profile', '/login', '/oauth2/authorization/google']) {
    assert.equal(app.request(path), undefined);
  }
  assert.equal(app.request('/', 'navigate', 'POST'), undefined);
});

test('failed installation does not pretend the application is cached', async () => {
  const app = worker({ current: async () => new Response('Unavailable', { status: 503 }) });
  await assert.rejects(app.install(), /Page unavailable/);
});

test('RSC data cannot overwrite the HTML used for an offline reload', async () => {
  const network = { current: async (input) => fixture(input) };
  const app = worker(network);
  await app.install();
  network.current = async () => new Response('flight payload', { headers: { 'Content-Type': 'text/x-component' } });
  await app.request('/?_rsc=123', 'cors', 'GET', { RSC: '1' });
  network.current = async () => { throw new Error('Offline'); };
  assert.match(await (await app.request('/?date=2026-12-22')).text(), /<html>/);
  assert.equal(await (await app.request('/?_rsc=123', 'cors', 'GET', { RSC: '1' })).text(), 'flight payload');
});
