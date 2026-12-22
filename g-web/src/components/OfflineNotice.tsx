'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { OFFLINE_EVENT, type OfflineData } from '../lib/offline';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

export default function OfflineNotice() {
  const pathname = usePathname();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const [records, setRecords] = useState<Record<string, OfflineData>>({});

  useEffect(() => {
    const update = (event: Event) => {
      const detail = (event as CustomEvent<OfflineData>).detail;
      setRecords((previous) => {
        const next = Object.fromEntries(Object.entries(previous).filter(([, value]) => value.pathname === detail.pathname));
        if (detail.savedAt) next[detail.key] = detail;
        else delete next[detail.key];
        return next;
      });
    };
    window.addEventListener(OFFLINE_EVENT, update);
    return () => window.removeEventListener(OFFLINE_EVENT, update);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const savedAt = Object.values(records)
    .filter((record) => record.pathname === pathname && record.savedAt)
    .map((record) => record.savedAt!)
    .sort()[0];
  if (online && !savedAt) return null;

  return (
    <div className="status-card status-card--warn" role="status">
      {savedAt
        ? <>Сохранённые данные от {new Date(savedAt).toLocaleString('ru-RU')}. Свежие замены сейчас недоступны.</>
        : 'Нет сети. Доступны ранее сохранённые дни. Новые даты и действия с аккаунтом требуют подключения.'}
      {' '}<button type="button" className="btn btn-ghost btn-sm" onClick={() => window.location.reload()}>Проверить связь</button>
    </div>
  );
}
