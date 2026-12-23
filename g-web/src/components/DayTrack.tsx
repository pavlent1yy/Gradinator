'use client';

import useTimelineOptions from '../hooks/useTimelineOptions';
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
  const { options } = useTimelineOptions();
  const model = dayTrack(date, items, options);
  if (!model) return null;
  const percent = (value: number) => (value - model.start) / (model.end - model.start) * 100;
  const cursorVisible = now >= model.start && now <= model.end;
  const hour = 60 * 60_000;
  const hourMarks = [model.start];
  for (let at = Math.ceil(model.start / hour) * hour; at < model.end; at += hour) {
    if (at - hourMarks.at(-1)! >= hour) hourMarks.push(at);
  }
  if (hourMarks.length > 1 && model.end - hourMarks.at(-1)! < hour / 2) hourMarks.pop();
  hourMarks.push(model.end);
  const startLabel = formatBellTime(new Date(model.start).toISOString());
  const endLabel = formatBellTime(new Date(model.end).toISOString());
  const summary = `Учёба ${durationLabel(model.lessonMinutes)}, перемены ${durationLabel(model.breakMinutes)}${options.showFree ? `, вне учёбы ${durationLabel(model.freeMinutes)}` : ''}`;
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
          aria-label={`День с ${startLabel} до ${endLabel}. ${summary}`}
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
          {hourMarks.map((at, index) => <span key={at} className={`${styles.hour}${index % 2 !== 0 && index !== hourMarks.length - 1 ? ` ${styles.minor}` : ''}`} style={{ left: `${percent(at)}%` }}>{formatBellTime(new Date(at).toISOString())}</span>)}
        </div>
      </div>
      {model.hasLessons && <div className={styles.legend}>
        <span><i className={styles.lesson} aria-hidden="true" />Учёба <strong>{durationLabel(model.lessonMinutes)}</strong></span>
        <span><i className={styles.break} aria-hidden="true" />Перемены <strong>{durationLabel(model.breakMinutes)}</strong></span>
        {options.showFree && <span><i className={styles.free} aria-hidden="true" />Вне учёбы <strong>{durationLabel(model.freeMinutes)}</strong></span>}
      </div>}
      {!model.hasLessons ? <small className={styles.note}>Время занятий не определено. Пустая шкала не означает свободный день.</small>
        : model.incomplete && <small className={styles.note}>На шкале только пары с известным временем.</small>}
    </div>
  );
}
