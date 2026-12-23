'use client';

import { useSyncExternalStore } from 'react';

const KEY = 'gradinator.timeline';
const EVENT = 'gradinator:timeline';
const defaults = { start: '08:00', end: '21:00', showFree: true };

function subscribe(update: () => void) {
  window.addEventListener('storage', update);
  window.addEventListener(EVENT, update);
  return () => {
    window.removeEventListener('storage', update);
    window.removeEventListener(EVENT, update);
  };
}

function read() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export default function useTimelineOptions() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  let options = defaults;
  try {
    const value = JSON.parse(raw ?? 'null');
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (value && time.test(value.start) && time.test(value.end) && value.start < value.end && typeof value.showFree === 'boolean') options = value;
  } catch {}
  const save = (next: typeof defaults) => {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
    window.dispatchEvent(new Event(EVENT));
  };
  return { options, save };
}
