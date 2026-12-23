'use client';

import Skeleton from '../components/Skeleton';

import { useMemo } from 'react';
import { useScheduleContext } from './providers/ScheduleProvider';
import { isDayOff, weekTypeLabel } from '../lib/date';
import { pickSlot } from '../lib/schedule';
import LessonMeta from '../components/LessonMeta';
import PageToolbar from '../components/PageToolbar';
import SubjectText, { isCancelled } from '../components/SubjectText';
import LessonTime from '../components/LessonTime';
import DayTimeline from '../components/DayTimeline';

export default function Page() {
  const { schedule, loading, error, warning, date, nextDate } = useScheduleContext();

  const dayOff = isDayOff(date);
  const weekType = schedule?.weekType;
  const weekLabel = weekTypeLabel(weekType).toLowerCase();

  const visiblePairs = useMemo(() => {
    if (!schedule?.pairs) return [];
    return schedule.pairs
      .slice()
      .sort((a, b) => (a.pairNumber || 0) - (b.pairNumber || 0))
      .map((pair) => ({ pair, slot: pickSlot(pair, weekType) }))
      .filter((item) => item.slot);
  }, [schedule, weekType]);

  return (
    <div className="page">
      <PageToolbar showRefresh />
      {!loading && !error && !warning && <DayTimeline date={date} items={visiblePairs.map(({ pair, slot }) => ({
        pairNumber: pair.pairNumber, timing: slot?.timing, cancelled: isCancelled(slot?.subjects),
      }))} />}
      <section className="schedule" id="schedule" aria-label="Расписание">
        {warning && (
          <div className="status-card status-card--warn" role="status">
            {warning}
          </div>
        )}

        {error && (
          <div className="status-card status-card--error" role="alert">
            Ошибка: {error}
          </div>
        )}

        {!schedule && !error && !warning && (
          loading || !date ? <Skeleton /> : <div className="status-card" role="status">Нет данных</div>
        )}

        {visiblePairs.map(({ pair, slot }) => (
          <article key={pair.pairNumber} className={`pair${pair.hasChanges && !isCancelled(slot?.subjects) ? ' pair--changed' : ''}${isCancelled(slot?.subjects) ? ' pair--cancelled' : ''}`}>
            <div className="pair-num">{pair.pairNumber ?? '—'}</div>
            {!isCancelled(slot?.subjects) && <LessonTime vertical timing={slot?.timing} />}
            <div className="pair-body">
              <div className="entry">
                <h3 className="subject">
                  <SubjectText subjects={slot?.subjects} hasChanges={pair.hasChanges} />
                </h3>
                <LessonMeta rooms={slot?.rooms} teachers={slot?.teachers} />
              </div>
            </div>
          </article>
        ))}

        {schedule && !loading && visiblePairs.length === 0 && !warning && !error && (
          dayOff ? (
            <div className="status-card" role="status">
              Воскресенье, пар нет.{' '}
              <button type="button" className="btn btn-ghost" onClick={nextDate}>
                Расписание на понедельник
              </button>
            </div>
          ) : (
            <div className="status-card" role="status">
              На этой неделе ({weekLabel}) занятий нет.
            </div>
          )
        )}
      </section>
    </div>
  );
}
