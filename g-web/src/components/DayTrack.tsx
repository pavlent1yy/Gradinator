'use client';

import { useState } from 'react';
import { dayTrack, durationLabel, type DaySlice } from '../lib/day-track';
import { formatBellTime, type TimelineItem } from '../lib/timeline';
import styles from './DayTrack.module.css';

type Props = { date: string; items: TimelineItem[]; now: number };

function sliceLabel(slice: DaySlice) {
  const kind = slice.kind === 'lesson' ? `Пара ${slice.pairs.join(' / ')}` : slice.kind === 'break' ? 'Перерыв / окно' : 'Вне учёбы';
  return `${formatBellTime(new Date(slice.start).toISOString())}–${formatBellTime(new Date(slice.end).toISOString())} · ${kind}`;
}

export default function DayTrack({ date, items, now }: Props) {
  const [hover, setHover] = useState<{ percent: number; label: string } | null>(null);
  const model = dayTrack(date, items);
  if (!model) return null;
  const percent = (value: number) => (value - model.start) / (model.end - model.start) * 100;
  const cursorVisible = now >= model.start && now <= model.end;
  const hourMarks = Array.from({ length: 14 }, (_, index) => index + 8);
  const summary = `Учёба ${durationLabel(model.lessonMinutes)}, перемены ${durationLabel(model.breakMinutes)}, вне учёбы ${durationLabel(model.freeMinutes)}`;
  const point = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const timestamp = model.start + ratio * (model.end - model.start);
    const slice = model.slices.find((item) => timestamp >= item.start && timestamp < item.end) ?? model.slices.at(-1)!;
    setHover({ percent: ratio * 100, label: `${formatBellTime(new Date(timestamp).toISOString())} · ${sliceLabel(slice)}` });
  };

  return (
    <div className={styles.root}>
      <div className={styles.scale}>
        {model.markers.map((marker) => <span key={marker.at} className={styles.number} style={{ left: `${percent(marker.at)}%` }} title={`Начало пары ${marker.pairs.join(' / ')}`}>
          {marker.pairs.join('/')}
        </span>)}
        <div
          className={styles.track}
          role="img"
          aria-label={`День с 08:00 до 21:00. ${summary}`}
          onPointerMove={point}
          onPointerLeave={() => setHover(null)}
        >
          <div className={styles.clipped}>
            {model.slices.map((slice) => <span key={slice.start} className={`${styles.slice} ${styles[slice.kind]}`} style={{ left: `${percent(slice.start)}%`, width: `${percent(slice.end) - percent(slice.start)}%` }} aria-hidden="true" title={sliceLabel(slice)} />)}
          </div>
          {cursorVisible && <span className={styles.cursor} style={{ left: `${percent(now)}%` }} aria-hidden="true" title={`Текущее время ${formatBellTime(new Date(now).toISOString())}`} />}
          {hover && <span className={styles.tooltip} style={{ left: `clamp(0px, calc(${hover.percent}% - 160px), max(0px, calc(100% - 320px)))` }}>{hover.label}</span>}
        </div>
        <div className={styles.hours} aria-hidden="true">
          {hourMarks.map((hour) => <span key={hour} className={`${styles.hour}${hour % 2 !== 0 && hour !== 21 ? ` ${styles.minor}` : ''}${hour === 20 ? ` ${styles.nearEnd}` : ''}`} style={{ left: `${(hour - 8) / 13 * 100}%` }}>{String(hour).padStart(2, '0')}:00</span>)}
        </div>
      </div>
      {model.hasLessons && <div className={styles.legend}>
        <span><i className={styles.lesson} aria-hidden="true" />Учёба <strong>{durationLabel(model.lessonMinutes)}</strong></span>
        <span><i className={styles.break} aria-hidden="true" />Перемены <strong>{durationLabel(model.breakMinutes)}</strong></span>
        <span><i className={styles.free} aria-hidden="true" />Вне учёбы <strong>{durationLabel(model.freeMinutes)}</strong></span>
      </div>}
      {!model.hasLessons ? <small className={styles.note}>Время занятий не определено. Пустая шкала не означает свободный день.</small>
        : model.incomplete && <small className={styles.note}>На шкале только пары с известным временем.</small>}
    </div>
  );
}
