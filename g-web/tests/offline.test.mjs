import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { offlineFetch, SAVED_AT_HEADER, OFFLINE_EVENT } from '../src/lib/offline.ts';

const day = '/api/core/schedule?group=A&date=2026-12-22';
let entries;
let events;
let cache;
const keyOf = (input) => typeof input === 'string' ? input : input.url;
const json = (body, status = 200) => Response.json(body, { status });
const disconnected = async () => { throw new TypeError('Network unavailable'); };

beforeEach(() => {
  entries = new Map();
  events = [];
  cache = {
    match: async (key) => entries.get(keyOf(key))?.clone(),
    put: async (key, response) => entries.set(keyOf(key), response.clone()),
    delete: async (key) => entries.delete(keyOf(key)),
    keys: async () => [...entries.keys()].map((key) => new Request(key)),
  };
  globalThis.window = {
    location: { origin: 'https://example.test', pathname: '/' },
    caches: { open: async () => cache },
    dispatchEvent: (event) => events.push(event),
  };
});

test('a saved day survives a new request without network and retains its timestamp', async () => {
  globalThis.fetch = async () => json({ group: 'A', pairs: [{ pairNumber: 1 }] });
  const first = await offlineFetch(day);
  const savedAt = first.headers.get(SAVED_AT_HEADER);
  globalThis.fetch = disconnected;
  const saved = await offlineFetch(day);
  assert.equal(saved.headers.get(SAVED_AT_HEADER), savedAt);
  assert.deepEqual(await saved.json(), { group: 'A', pairs: [{ pairNumber: 1 }] });
  assert.equal(events.at(-1).type, OFFLINE_EVENT);
  assert.equal(events.at(-1).detail.savedAt, savedAt);
});

test('different groups and dates cannot receive another saved day', async () => {
  globalThis.fetch = async () => json({ group: 'A' });
  await offlineFetch(day);
  globalThis.fetch = disconnected;
  await assert.rejects(offlineFetch(day.replace('group=A', 'group=B')), /Сохранённых данных/);
  await assert.rejects(offlineFetch(day.replace('12-22', '12-23')), /Сохранённых данных/);
});

test('query parameter ordering does not affect a saved request', async () => {
  globalThis.fetch = async () => json({ group: 'A' });
  await offlineFetch(day);
  globalThis.fetch = disconnected;
  assert.equal((await offlineFetch('/api/core/schedule?date=2026-12-22&group=A')).status, 200);
});

test('server recovery replaces the old copy', async () => {
  globalThis.fetch = async () => json({ version: 1 });
  await offlineFetch(day);
  globalThis.fetch = async () => json({ version: 2 });
  await offlineFetch(day);
  assert.equal(events.at(-1).detail.savedAt, null);
  globalThis.fetch = disconnected;
  assert.deepEqual(await (await offlineFetch(day)).json(), { version: 2 });
});

test('404 and validation, permission and rate-limit errors are not replaced with old data', async () => {
  for (const status of [400, 401, 403, 404, 429]) {
    globalThis.fetch = async () => json({ version: 1 });
    await offlineFetch(day);
    globalThis.fetch = async () => json({ error: 'Unavailable' }, status);
    assert.equal((await offlineFetch(day)).status, status);
    assert.equal(entries.size, 0);
  }
});

test('temporary gateway failures can use a saved copy', async () => {
  globalThis.fetch = async () => json({ group: 'A' });
  await offlineFetch(day);
  for (const status of [502, 503, 504]) {
    globalThis.fetch = async () => json({ error: 'Gateway unavailable' }, status);
    assert.equal((await offlineFetch(day)).status, 200);
  }
});

test('account, absence and cross-origin data, and mutations are never cached', async () => {
  globalThis.fetch = async () => json({ private: true });
  for (const path of ['/api/core/auth/me', '/api/core/absences', 'https://other.test/api/core/schedule']) {
    await offlineFetch(path);
  }
  await offlineFetch(day, { method: 'POST' });
  assert.equal(entries.size, 0);
});

test('an aborted request never falls back to saved data', async () => {
  globalThis.fetch = async () => json({ group: 'A' });
  await offlineFetch(day);
  const controller = new AbortController();
  controller.abort();
  globalThis.fetch = async () => { throw new DOMException('Aborted', 'AbortError'); };
  await assert.rejects(offlineFetch(day, { signal: controller.signal }), { name: 'AbortError' });
});

test('expired copies are removed', async () => {
  const key = 'https://example.test/api/core/schedule?date=2026-12-22&group=A';
  entries.set(key, new Response('{}', { headers: { [SAVED_AT_HEADER]: '2000-01-01T00:00:00Z' } }));
  globalThis.fetch = disconnected;
  await assert.rejects(offlineFetch(day), /Сохранённых данных/);
  assert.equal(entries.size, 0);
});

test('unavailable browser storage does not break online requests', async () => {
  window.caches.open = async () => { throw new Error('Storage disabled'); };
  globalThis.fetch = async () => json({ group: 'A' });
  assert.deepEqual(await (await offlineFetch(day)).json(), { group: 'A' });
});

test('cache size is bounded', async () => {
  globalThis.fetch = async () => json({ pairs: [] });
  for (let group = 0; group < 125; group++) await offlineFetch(`/api/core/schedule?group=${group}&date=2026-12-22`);
  assert.equal(entries.size, 120);
});
