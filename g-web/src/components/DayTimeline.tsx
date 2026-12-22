'use client';

import { todayIso } from '../lib/date';
import { timelineState, type TimelineItem } from '../lib/timeline';
import useClock from '../hooks/useClock';
import styles from './Timeline.module.css';

export default function DayTimeline({ date, items }: { date: string; items: TimelineItem[] }) {
  const now = useClock();
  if (!now || date !== todayIso(new Date(now))) return null;
  const state = timelineState(items, now);
  if (!state) return null;
  return (
    <section className={`status-card ${styles.timeline}`} aria-label="Таймлайн дня">
      <strong>{state.label}</strong>
      {state.detail && <span>{state.detail}</span>}
      {state.progress !== null && <progress className={styles.progress} value={state.progress} max={100} aria-label="Прошедшая часть пары" />}
      {state.incomplete && <small>Время указано не для всех пар.</small>}
    </section>
  );
}
