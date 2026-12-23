'use client';

import Skeleton from '../../components/Skeleton';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useScheduleContext } from '../providers/ScheduleProvider';
import PageToolbar from '../../components/PageToolbar';
import Combo from '../../components/Combo';
import ShareButton from '../../components/ShareButton';
import LessonMeta from '../../components/LessonMeta';
import SubjectText, { isCancelled } from '../../components/SubjectText';
import LessonTime from '../../components/LessonTime';
import DayTimeline from '../../components/DayTimeline';
import { fetchDictionary, searchSchedule, type SearchHit } from '../../lib/api';
import { addDaysIso, formatDateLong, formatDayName, weekStartIso } from '../../lib/date';
import styles from './page.module.css';

type Day = { date: string; hits: SearchHit[]; error: string | null };
const TEACHER_KEY = 'gradinator.selectedTeacher';

export default function TeachersPage() {
  const router = useRouter();
  const { date, setDate, setGroup } = useScheduleContext();
  const [teacher, setTeacher] = useState('');
  const [teachers, setTeachers] = useState<string[]>([]);
  const [dictionaryError, setDictionaryError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [week, setWeek] = useState(false);
  const [loaded, setLoaded] = useState<{ key: string; days: Day[] } | null>(null);

  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      let saved = '';
      try { saved = localStorage.getItem(TEACHER_KEY) ?? ''; } catch {}
      setTeacher(params.get('teacher')?.slice(0, 200) ?? saved);
      setWeek(params.get('view') === 'week');
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  useEffect(() => {
    let active = true;
    fetchDictionary('teachers')
      .then((values) => { if (active) setTeachers(values); })
      .catch(() => { if (active) setDictionaryError(true); });
    return () => { active = false; };
  }, [attempt]);

  const select = (value: string, weekView = week) => {
    setTeacher(value);
    setWeek(weekView);
    const url = new URL(window.location.href);
    url.searchParams.set('teacher', value);
    url.searchParams.set('view', weekView ? 'week' : 'day');
    window.history.replaceState(null, '', url);
    try { localStorage.setItem(TEACHER_KEY, value); } catch {}
  };

  const start = week ? weekStartIso(date) : date;
  const key = teacher ? `${teacher}|${start}|${week}|${attempt}` : '';

  useEffect(() => {
    if (!teacher) return;
    const controller = new AbortController();
    Promise.all(Array.from({ length: week ? 6 : 1 }, (_, index) => {
      const day = addDaysIso(start, index);
      return searchSchedule(teacher, 'TEACHER', day, controller.signal, true)
        .then((hits): Day => ({ date: day, hits, error: null }))
        .catch((e): Day => ({ date: day, hits: [], error: e.message }));
    })).then((days) => {
      if (!controller.signal.aborted) setLoaded({ key, days });
    });
    return () => controller.abort();
  }, [teacher, start, week, key]);

  const current = loaded?.key === key ? loaded.days : null;

  const retry = () => {
    setDictionaryError(false);
    setAttempt((value) => value + 1);
  };

  return (
    <div className="page">
      <PageToolbar showGroupPicker={false} showDate={!week}>
        <Combo label="Выбрать преподавателя" tab="Преподаватель" searchable options={teachers} value={teacher} onChange={(value) => select(value)} />
        <div className={styles.period} role="group" aria-label="Период расписания">
          <button type="button" className={`chip${!week ? ' is-active' : ''}`} aria-pressed={!week} onClick={() => select(teacher, false)}>День</button>
          <button type="button" className={`chip${week ? ' is-active' : ''}`} aria-pressed={week} onClick={() => select(teacher, true)}>Неделя</button>
        </div>
        {week && <div className="week-nav">
          <button type="button" className="date-btn" aria-label="Предыдущая неделя" onClick={() => setDate(addDaysIso(start, -7))}>‹</button>
          <span>{formatDateLong(start)} — {formatDateLong(addDaysIso(start, 5))}</span>
          <button type="button" className="date-btn" aria-label="Следующая неделя" onClick={() => setDate(addDaysIso(start, 7))}>›</button>
        </div>}
        <ShareButton pathname="/teachers" params={{ teacher, date, view: week ? 'week' : 'day' }} title={`Расписание: ${teacher}`} disabled={!teacher} />
      </PageToolbar>
      <header className="section-title">
        <span>Преподавателям · {week ? 'Неделя' : 'День'}</span>
        <h1>{teacher || 'Расписание преподавателя'}</h1>
      </header>
      {dictionaryError && <div className="status-card status-card--error" role="alert">Не удалось загрузить список преподавателей. <button type="button" className="btn btn-ghost btn-sm" onClick={retry}>Повторить</button></div>}
      {!teacher && <div className="status-card page-hint">Начни вводить фамилию в поле сверху. Здесь появятся пары всех групп.</div>}
      {teacher && !current && <Skeleton grid={week} />}
      <div className={week ? 'week-grid' : 'schedule'}>
        {current?.map((day) => (
          <section key={day.date} className={week ? 'week-day' : styles.list}>
            <header className={week ? 'week-day-head' : styles.day}>
              <span>{formatDayName(day.date)}</span>{' '}
              <time dateTime={day.date}>{formatDateLong(day.date)}</time>
            </header>
            {day.error && <div className="status-card status-card--error" role="alert">{day.error} <button type="button" className="btn btn-ghost btn-sm" onClick={retry}>Повторить</button></div>}
            {!day.error && !day.hits.length && <p className="week-empty">В загруженном расписании пары не найдены.</p>}
            {!week && !day.error && <DayTimeline date={day.date} items={day.hits.map((hit) => ({
              pairNumber: hit.pairNumber, timing: hit.timing, cancelled: isCancelled(hit.subjects),
            }))} />}
            {day.hits.map((hit) => (
              <article key={`${hit.group}|${hit.pairNumber}`} className={`${week ? 'week-pair' : 'pair'}${hit.hasChanges ? ' pair--changed' : ''}`}>
                <div className={week ? 'week-pair-num' : 'pair-num'}>{hit.pairNumber}</div>
                {!week && !isCancelled(hit.subjects) && <LessonTime vertical timing={hit.timing} />}
                <div className={week ? undefined : 'pair-body'}>
                  <button type="button" className={`search-hit-group mono ${styles.group}`} onClick={() => {
                    setGroup(hit.group);
                    setDate(day.date);
                    router.push('/');
                  }} title="Открыть расписание группы">{hit.group}</button>
                  <div className={week ? 'week-pair-subject' : 'subject'}><SubjectText subjects={hit.subjects} hasChanges={hit.hasChanges} /></div>
                  <LessonMeta rooms={hit.rooms} teachers={hit.teachers} week={week} />
                  {week && !isCancelled(hit.subjects) && <LessonTime timing={hit.timing} />}
                </div>
              </article>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
