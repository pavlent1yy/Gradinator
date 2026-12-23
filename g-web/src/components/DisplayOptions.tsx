'use client';

import { useEffect, useId, useRef } from 'react';
import Link from 'next/link';
import useTimelineOptions from '../hooks/useTimelineOptions';
import ThemeSwitcher from './ThemeSwitcher';

const options = [
  ['timeline', 'Таймлайн дня'],
  ['times', 'Время пар'],
  ['teachers', 'Фамилии преподавателей'],
  ['updated', 'Время обновления'],
  ['hints', 'Подсказки на страницах'],
];

export default function DisplayOptions() {
  const { options: timeline, save } = useTimelineOptions();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    for (const input of dialog.current!.querySelectorAll<HTMLInputElement>('input[data-visibility]')) {
      try { input.checked = localStorage.getItem('gradinator.hide.' + input.name) !== '1'; } catch {}
      document.documentElement.classList.toggle('hide-' + input.name, !input.checked);
    }
  }, []);

  return (
    <>
      <button type="button" className="icon-btn" aria-label="Настроить интерфейс" title="Настроить интерфейс" onClick={() => dialog.current?.showModal()}>
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
          <path d="M3 7h4m4 0h10M3 17h10m4 0h4" /><circle cx="9" cy="7" r="2" /><circle cx="15" cy="17" r="2" />
        </svg>
      </button>
      <dialog ref={dialog} className="display-options" aria-labelledby={titleId}>
        <header className="options-header">
          <h2 id={titleId}>Настроить интерфейс</h2>
          <button type="button" className="options-close" aria-label="Закрыть настройки" onClick={() => dialog.current?.close()}>×</button>
        </header>
        <div className="options-body">
        <div className="settings-theme"><ThemeSwitcher /></div>
        {options.map(([name, label]) => (
          <label key={name}>
            <input type="checkbox" data-visibility="" name={name} defaultChecked onChange={(event) => {
              const hidden = !event.currentTarget.checked;
              document.documentElement.classList.toggle('hide-' + name, hidden);
              try { localStorage.setItem('gradinator.hide.' + name, hidden ? '1' : '0'); } catch {}
            }} />
            {label}
          </label>
        ))}
        <fieldset className="timeline-options">
          <legend>Шкала дня</legend>
          <label><input type="checkbox" checked={timeline.showFree} onChange={(event) => save({ ...timeline, showFree: event.target.checked })} />Время до и после учёбы</label>
          <div className="timeline-bounds">
            <label>С <input type="time" required value={timeline.start} max={timeline.end} onChange={(event) => {
              const start = event.target.value;
              if (start && start < timeline.end) save({ ...timeline, start });
            }} /></label>
            <label>До <input type="time" required value={timeline.end} min={timeline.start} onChange={(event) => {
              const end = event.target.value;
              if (end && end > timeline.start) save({ ...timeline, end });
            }} /></label>
          </div>
          <small>Без времени вне учёбы шкала идёт от первой до последней пары в выбранных границах.</small>
        </fieldset>
        <p>Настройки сохраняются на этом устройстве.</p>
        <Link href="/help" onClick={() => dialog.current?.close()}>Как пользоваться сайтом</Link>
        </div>
        <form method="dialog" className="options-footer"><button className="btn btn-primary">Готово</button></form>
      </dialog>
    </>
  );
}
