'use client';

import Skeleton from '../../components/Skeleton';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthContext } from '../providers/AuthProvider';
import { useScheduleContext } from '../providers/ScheduleProvider';
import * as api from '../../lib/api';
import type { Absence, AbsenceStats, AbsenceType } from '../../lib/api';
import { formatDateLong, formatDateShort, formatDayName, isDayOff, toIsoDate } from '../../lib/date';
import { joinList, pickSlot } from '../../lib/schedule';
import type { Schedule } from '../../types/schedule';
import DateNav from '../../components/DateNav';
import ProfileCard from '../../components/ProfileCard';
import SubjectText, { isCancelled, stripAlert } from '../../components/SubjectText';

const FALLBACK_PAIRS = [0, 1, 2, 3, 4, 5, 6];

const PERIODS: { key: keyof AbsenceStats; label: string }[] = [
  { key: 'week', label: 'Неделя' },
  { key: 'month', label: 'Месяц' },
  { key: 'semester', label: 'Семестр' },
  { key: 'total', label: 'Всё время' }
];

type Row = {
  pairNumber: number;
  subject: string | null;
  subjects?: string[];
  cancelled?: boolean;
  hasChanges?: boolean;
};

function daysAgoIso(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toIsoDate(d);
}

export default function AbsencesPage() {
  const router = useRouter();
  const { user, initializing } = useAuthContext();
  const { date, setDate, prevDate, nextDate, goToday } = useScheduleContext();

  const [loadedSchedule, setLoadedSchedule] = useState<{ key: string; data: Schedule | null } | null>(null);
  const [dayAbsences, setDayAbsences] = useState<Absence[]>([]);
  const [history, setHistory] = useState<Absence[]>([]);
  const [stats, setStats] = useState<AbsenceStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const group = user?.group ?? null;
  const today = toIsoDate(new Date());
  const isFuture = date > today;
  const dayOff = isDayOff(date);
  const scheduleKey = group && !dayOff ? `${group}|${date}` : null;
  const scheduleLoaded = scheduleKey !== null && loadedSchedule?.key === scheduleKey;
  const schedule = scheduleLoaded ? loadedSchedule.data : null;
  const scheduleMissing = scheduleLoaded && schedule === null;

  const reloadSummary = useCallback(async () => {
    const [s, h] = await Promise.all([
      api.fetchAbsenceStats(),
      api.fetchAbsences(daysAgoIso(120), today)
    ]);
    setStats(s);
    setHistory(h);
  }, [today]);

  const reloadDay = useCallback(async () => {
    setDayAbsences(await api.fetchAbsences(date, date));
  }, [date]);

  useEffect(() => {
    if (!user) return;
    Promise.all([api.fetchAbsenceStats(), api.fetchAbsences(daysAgoIso(120), today)])
      .then(([s, h]) => {
        setStats(s);
        setHistory(h);
      })
      .catch((e) => setMessage(e.message));
  }, [user, today]);

  useEffect(() => {
    if (!user) return;
    api.fetchAbsences(date, date)
      .then(setDayAbsences)
      .catch((e) => setMessage(e.message));
  }, [user, date]);

  useEffect(() => {
    if (!scheduleKey || !group) return;

    const controller = new AbortController();

    api.fetchSchedule(group, date, controller.signal)
      .then((data) => setLoadedSchedule({ key: scheduleKey, data: 'error' in data ? null : data }))
      .catch((e) => {
        if (e?.name !== 'AbortError') setLoadedSchedule({ key: scheduleKey, data: null });
      });

    return () => controller.abort();
  }, [scheduleKey, group, date]);

  const rows = useMemo<Row[]>(() => {
    const byNumber = new Map<number, Row>();

    schedule?.pairs?.forEach((pair) => {
      const slot = pickSlot(pair, schedule.weekType);
      if (slot) byNumber.set(pair.pairNumber, {
        pairNumber: pair.pairNumber,
        subject: joinList(slot.subjects.map((t) => stripAlert(t).text), '') || null,
        subjects: slot.subjects,
        cancelled: isCancelled(slot.subjects),
        hasChanges: !!pair.hasChanges
      });
    });

    if (!schedule && scheduleMissing && !dayOff) {
      FALLBACK_PAIRS.forEach((n) => byNumber.set(n, { pairNumber: n, subject: null }));
    }

    dayAbsences.forEach((a) => {
      if (!byNumber.has(a.pairNumber)) byNumber.set(a.pairNumber, { pairNumber: a.pairNumber, subject: a.subject });
    });

    return [...byNumber.values()].sort((a, b) => a.pairNumber - b.pairNumber);
  }, [schedule, scheduleMissing, dayOff, dayAbsences]);

  const markByPair = useMemo(
    () => new Map(dayAbsences.map((a) => [a.pairNumber, a])),
    [dayAbsences]
  );

  const historyByDate = useMemo(() => {
    const map = new Map<string, Absence[]>();
    history.forEach((a) => map.set(a.date, [...(map.get(a.date) ?? []), a]));
    return [...map.entries()];
  }, [history]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await Promise.all([reloadDay(), reloadSummary()]);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Произошла ошибка');
    } finally {
      setBusy(false);
    }
  }

  async function setPairState(row: Row, type: AbsenceType | null) {
    const existing = markByPair.get(row.pairNumber);
    if ((existing?.type ?? null) === type) return;

    const previous = dayAbsences;
    const others = dayAbsences.filter((a) => a.pairNumber !== row.pairNumber);
    setMessage(null);
    setDayAbsences(type
      ? [...others, {
          id: existing?.id ?? -row.pairNumber - 1,
          date,
          pairNumber: row.pairNumber,
          type,
          subject: row.subject,
          hours: type === 'MISSED' ? 2 : 1
        }]
      : others);

    try {
      if (type) {
        await api.markAbsence(date, row.pairNumber, type, row.subject);
      } else {
        await api.unmarkAbsence(date, row.pairNumber);
      }
      reloadSummary().catch(() => null);
    } catch (e) {
      setDayAbsences(previous);
      setMessage(e instanceof Error ? e.message : 'Произошла ошибка');
    }
  }

  if (initializing) {
    return <Skeleton />;
  }

  if (!user) {
    return (
      <section className="auth-panel guest-absences" aria-labelledby="guest-title">
        <h1 id="guest-title" className="auth-title">Пропуски</h1>
        <p className="auth-lead">
          Здесь ты отмечаешь пропущенные пары и опоздания, а сайт считает часы за неделю, месяц, семестр
          и всё время. Отметки видны только тебе.
        </p>
        <ul className="guest-points">
          <li>Отметить пару, опоздание или весь день — в один клик</li>
          <li>Пропуски видны прямо в расписании недели</li>
          <li>Здесь же профиль: группа, пароль, выход</li>
        </ul>
        <div className="auth-actions">
          <button type="button" className="btn btn-primary" onClick={() => router.push('/login')}>Войти</button>
          <button type="button" className="btn btn-ghost" onClick={() => router.push('/register')}>Зарегистрироваться</button>
        </div>
      </section>
    );
  }

  return (
    <div className="page">
      <ProfileCard />
      <h1 id="absences-title" className="auth-title absences-title">Мои пропуски</h1>
      <div className="absences-layout">
        <section className="absences" aria-labelledby="absences-title">

          <div className="day-bar">
            <div className="day-bar-title">
              <span className="day-bar-weekday">{formatDayName(date)}</span>
              <span className="day-bar-date">{formatDateLong(date)}</span>
            </div>
            <DateNav compact dateIso={date} onPrev={prevDate} onNext={nextDate} onPick={setDate} onToday={goToday} />
          </div>

          {message && <div className="status-card status-card--error" role="alert">{message}</div>}

          {!group ? (
            <div className="status-card">
              Укажи группу в <a href="#profile">профиле выше</a> — тогда появятся пары.
            </div>
          ) : isFuture ? (
            <div className="status-card">Будущие даты отметить нельзя.</div>
          ) : dayOff && dayAbsences.length === 0 ? (
            <div className="status-card">Воскресенье, пар нет.</div>
          ) : scheduleKey && !scheduleLoaded ? (
            <Skeleton />
          ) : (
            <>
              {scheduleMissing && (
                <div className="status-card status-card--warn">
                  Расписания на этот день нет, пары показаны по номерам.
                </div>
              )}

              {rows.length === 0 && !scheduleMissing && (
                <div className="status-card">Пар в этот день нет.</div>
              )}

              <div className="schedule">
                {rows.map((row) => {
                  const state = markByPair.get(row.pairNumber)?.type ?? null;
                  return (
                    <article key={row.pairNumber} className={`pair absence-pair${state ? ` absence-pair--${state.toLowerCase()}` : ''}${row.cancelled ? ' absence-pair--cancelled' : ''}${row.hasChanges && !row.cancelled && !state ? ' pair--changed' : ''}`}>
                      <div className="pair-num">{row.pairNumber}</div>
                      <div className="pair-body">
                        <h3 className="subject">
                          {row.subjects
                            ? <SubjectText subjects={row.subjects} hasChanges={row.hasChanges} fallback={`Пара ${row.pairNumber}`} />
                            : (row.subject ?? `Пара ${row.pairNumber}`)}
                        </h3>
                        {row.cancelled && !state ? (
                          <p className="absence-cancelled-note"></p>
                        ) : (
                        <div className="absence-toggle" role="group" aria-label={`Пара ${row.pairNumber}`}>
                          <button type="button" aria-pressed={state === null} onClick={() => setPairState(row, null)}>Был</button>
                          <button type="button" aria-pressed={state === 'LATE'} onClick={() => setPairState(row, 'LATE')}>Опоздал</button>
                          <button type="button" aria-pressed={state === 'MISSED'} onClick={() => setPairState(row, 'MISSED')}>Пропустил</button>
                        </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="auth-actions">
                {schedule && rows.length > 0 && (
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(() => api.markAbsenceDay(date))}>
                    Пропустил весь день
                  </button>
                )}
                {dayAbsences.length > 0 && (
                  <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(() => api.clearAbsenceDay(date))}>
                    Очистить день
                  </button>
                )}
              </div>
            </>
          )}

          <h2 className="absence-subtitle">Последние отметки</h2>
          {historyByDate.length === 0 ? (
            <div className="status-card">Отметок пока нет.</div>
          ) : (
            <ul className="absence-history">
              {historyByDate.map(([day, items]) => (
                <li key={day}>
                  <button type="button" className="absence-history-item" onClick={() => setDate(day)}>
                    <span className="mono">{formatDateShort(day)}</span>
                    <span>
                      {items.filter((a) => a.type === 'MISSED').length} пр. · {items.filter((a) => a.type === 'LATE').length} опозд.
                    </span>
                    <strong>{items.reduce((sum, a) => sum + a.hours, 0)} ч</strong>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="absences-aside" aria-label="Статистика">
          <div className="absence-stats">
            {PERIODS.map(({ key, label }) => {
              const period = stats?.[key];
              return (
                <div key={key} className="absence-stat">
                  <div className="absence-stat-label">{label}</div>
                  <div className="absence-stat-hours">{period ? period.hours : '—'}<span> ч</span></div>
                  <div className="absence-stat-meta mono">
                    {period ? `${period.missedPairs} пар · ${period.lates} опозд.` : ''}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="absence-hint">Пропущенная пара — 2 часа, опоздание — 1 час.</p>
        </aside>
      </div>
    </div>
  );
}
