'use client';

import type { BellTiming } from '../types/schedule';
import { formatBellTime } from '../lib/timeline';
import useClock from '../hooks/useClock';
import styles from './Timeline.module.css';

export default function LessonTime({ timing, vertical = false }: { timing?: BellTiming | null; vertical?: boolean }) {
  const now = useClock();
  if (!timing?.segments.length) return null;
  const active = timing.segments.some((segment) => now >= Date.parse(segment.start) && now < Date.parse(segment.end));
  return (
    <div data-lesson-time="" className={`${styles.time}${vertical ? ` ${styles.vertical}` : ''}${active ? ` ${styles.active}` : ''}`} title={`Корпус ${timing.campus}`}>
      {timing.segments.map((segment, index) => (
        <span key={segment.start}>
          {!vertical && index > 0 && <span aria-label="перерыв внутри пары"> / </span>}
          <time dateTime={segment.start}>{formatBellTime(segment.start, timing.zone)}</time>
          {vertical ? <i aria-hidden="true" /> : '–'}<time dateTime={segment.end}>{formatBellTime(segment.end, timing.zone)}</time>
        </span>
      ))}
      {active && <span className={styles.current}> · сейчас</span>}
    </div>
  );
}
