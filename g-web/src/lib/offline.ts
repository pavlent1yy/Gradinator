export const OFFLINE_CACHE = 'gradinator-schedule-v1';
export const SAVED_AT_HEADER = 'X-Gradinator-Saved-At';
export const OFFLINE_EVENT = 'gradinator:offline-data';
const MAX_ENTRIES = 120;
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const PUBLIC_PATHS = new Set([
  '/api/core/schedule', '/api/core/schedule/week', '/api/core/schedule/dates',
  '/api/core/schedule/groups', '/api/core/schedule/groups/departments',
  '/api/core/schedule/teachers', '/api/core/schedule/subjects', '/api/core/schedule/rooms',
  '/api/core/schedule/search', '/api/core/schedule/free-rooms', '/api/core/schedule/current-weektype',
]);

export type OfflineData = { key: string; pathname: string; savedAt: string | null };

function notify(key: string, savedAt: string | null) {
  window.dispatchEvent(new CustomEvent<OfflineData>(OFFLINE_EVENT, {
    detail: { key, pathname: window.location.pathname, savedAt },
  }));
}

export async function offlineFetch(input: string, init?: RequestInit): Promise<Response> {
  if (typeof window === 'undefined') return fetch(input, init);
  const url = new URL(input, window.location.origin);
  if (url.origin !== window.location.origin || !PUBLIC_PATHS.has(url.pathname)
    || (init?.method && init.method !== 'GET')) return fetch(input, init);
  url.searchParams.sort();
  const key = url.toString();
  const cache = await window.caches?.open(OFFLINE_CACHE).catch(() => undefined);
  let response: Response;
  try {
    response = await fetch(input, { ...init, cache: 'no-store' });
  } catch (error) {
    if (init?.signal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw error;
    return fallback();
  }
  if ([502, 503, 504].includes(response.status)) return fallback(response);
  if (!response.ok) {
    await cache?.delete(key).catch(() => false);
    notify(key, null);
    return response;
  }
  notify(key, null);
  if (!response.headers.get('Content-Type')?.includes('application/json')) return response;
  const headers = new Headers(response.headers);
  headers.set(SAVED_AT_HEADER, new Date().toISOString());
  const saved = new Response(response.body, { status: response.status, headers });
  if (cache) {
    try {
      await cache.delete(key);
      await cache.put(key, saved.clone());
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).map((entry) => cache.delete(entry)));
    } catch {}
  }
  return saved;

  async function fallback(failed?: Response): Promise<Response> {
    const saved = await cache?.match(key).catch(() => undefined);
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const savedAt = saved?.headers.get(SAVED_AT_HEADER);
    const age = savedAt ? Date.now() - Date.parse(savedAt) : NaN;
    if (saved && Number.isFinite(age) && age >= 0 && age < MAX_AGE) {
      notify(key, savedAt!);
      return saved;
    }
    if (saved) await cache?.delete(key).catch(() => false);
    if (failed) return failed;
    throw new Error('Нет связи. Сохранённых данных для этого дня или запроса нет.');
  }
}
