'use client';

import Skeleton from '../../components/Skeleton';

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
      <header className="section-title">
        <span>Даты · Все группы</span>
        <h1>{group ? `Расписание ${group}` : 'Архив расписания'}</h1>
        <p className="page-hint">Здесь собраны даты за последние 90 дней и на 30 дней вперёд. Выбери день, чтобы проверить, есть ли пары у твоей группы.</p>
      </header>
      {!group && <div className="status-card">Сначала выбери группу.</div>}
      {error ? (
        <div className="status-card status-card--error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={retry}>Попробовать ещё раз</button>
        </div>
      ) : dates === null ? (
        <Skeleton grid />
      ) : dates.length === 0 ? (
        <div className="status-card">Сохранённых дат пока нет. Загляни позже.</div>
      ) : (
        <div className={styles.grid} aria-label="Даты расписания">
          {dates.map((value) => (
            <button
              key={value}
              type="button"
              className={`btn ${value === date ? 'btn-primary' : 'btn-ghost'} ${styles.date}`}
              aria-current={value === date ? 'date' : undefined}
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
