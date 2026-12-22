'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import PageToolbar from '../../components/PageToolbar';
import { useScheduleContext } from '../providers/ScheduleProvider';
import { fetchAvailableDates } from '../../lib/api';
import { formatDateLong, formatDayName } from '../../lib/date';
import styles from './page.module.css';

export default function DatesPage() {
  const router = useRouter();
  const { group, date, setDate } = useScheduleContext();
  const [dates, setDates] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchAvailableDates(controller.signal)
      .then(setDates)
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = () => {
    setError(null);
    setDates(null);
    setAttempt((value) => value + 1);
  };

  const openDate = (value: string) => {
    setDate(value);
    router.push('/');
  };

  return (
    <div className="page">
      <PageToolbar showDate={false} />
      <h1>Доступные даты</h1>
      <p>Сохранённое расписание за последние 90 дней и на 30 дней вперёд. Выбери дату, чтобы открыть день для своей группы.</p>
      <p>Список общий для всех групп. На отдельную дату расписания твоей группы может не быть.</p>
      {!group && <div className="status-card">Сначала выбери группу.</div>}
      {error ? (
        <div className="status-card status-card--error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={retry}>Попробовать ещё раз</button>
        </div>
      ) : dates === null ? (
        <div className="status-card" role="status">Загрузка дат…</div>
      ) : dates.length === 0 ? (
        <div className="status-card">Сохранённых дат пока нет. Загляни позже.</div>
      ) : (
        <div className={styles.grid} aria-label="Даты расписания">
          {dates.map((value) => (
            <button
              key={value}
              type="button"
              className={`btn ${value === date ? 'btn-primary' : 'btn-ghost'} ${styles.date}`}
              disabled={!group}
              onClick={() => openDate(value)}
              aria-label={`Открыть расписание ${group}: ${formatDateLong(value)}`}
            >
              <time dateTime={value}>{formatDateLong(value)}</time>
              <span>{formatDayName(value)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
