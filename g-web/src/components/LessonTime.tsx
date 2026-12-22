'use client';

import type { BellTiming } from '../types/schedule';
import { formatBellTime } from '../lib/timeline';
import useClock from '../hooks/useClock';
import styles from './Timeline.module.css';

export default function LessonTime({ timing }: { timing?: BellTiming | null }) {
  const now = useClock();
  if (!timing?.segments.length) return null;
  const active = timing.segments.some((segment) => now >= Date.parse(segment.start) && now < Date.parse(segment.end));
  return (
    <div className={`${styles.time}${active ? ` ${styles.active}` : ''}`} title={`Корпус ${timing.campus} · ${timing.zone}`}>
      {timing.segments.map((segment, index) => (
        <span key={segment.start}>
          {index > 0 && <span aria-label="перерыв внутри пары"> / </span>}
          <time dateTime={segment.start}>{formatBellTime(segment.start, timing.zone)}</time>
          {'–'}<time dateTime={segment.end}>{formatBellTime(segment.end, timing.zone)}</time>
        </span>
      ))}
      {timing.zone === 'Europe/Moscow' && <span className={styles.zone}> МСК</span>}
      {active && <span> · сейчас</span>}
    </div>
  );
}
