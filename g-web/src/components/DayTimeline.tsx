'use client';

import { useState } from 'react';
import { todayIso } from '../lib/date';
import { timelineState, type TimelineItem } from '../lib/timeline';
import useClock from '../hooks/useClock';
import styles from './Timeline.module.css';
import DayTrack from './DayTrack';

export default function DayTimeline({ date, items }: { date: string; items: TimelineItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const now = useClock();
  const state = now && date === todayIso(new Date(now)) ? timelineState(items, now) : null;
  if (!items.some((item) => !item.cancelled && item.timing?.segments.length)) return null;
  return (
    <section className={styles.timeline} data-timeline="" data-expanded={expanded} aria-label="Таймлайн дня" onClick={() => setExpanded(!expanded)}>
      <button type="button" className={styles.toggle} aria-expanded={expanded}>
        <span>
          <strong>{state?.label ?? 'Учебный день'}</strong>
          {state?.detail && <small>{state.detail}</small>}
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <DayTrack date={date} items={items} now={now} />
    </section>
  );
}
