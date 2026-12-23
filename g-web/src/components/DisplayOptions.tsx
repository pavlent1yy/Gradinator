'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import ThemeSwitcher from './ThemeSwitcher';

const options = [
  ['timeline', 'Таймлайн дня'],
  ['times', 'Время пар'],
  ['teachers', 'Фамилии преподавателей'],
  ['updated', 'Время обновления'],
  ['hints', 'Подсказки на страницах'],
];

export default function DisplayOptions() {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    for (const input of dialog.current!.querySelectorAll('input')) {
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
      <dialog ref={dialog} className="display-options" aria-labelledby="options-title">
        <h2 id="options-title">Настроить интерфейс</h2>
        <div className="mobile-theme"><ThemeSwitcher /></div>
        {options.map(([name, label]) => (
          <label key={name}>
            <input type="checkbox" name={name} defaultChecked onChange={(event) => {
              const hidden = !event.currentTarget.checked;
              document.documentElement.classList.toggle('hide-' + name, hidden);
              try { localStorage.setItem('gradinator.hide.' + name, hidden ? '1' : '0'); } catch {}
            }} />
            {label}
          </label>
        ))}
        <p>Настройки сохраняются на этом устройстве.</p>
        <Link href="/help" onClick={() => dialog.current?.close()}>Как пользоваться сайтом</Link>
        <form method="dialog"><button className="btn btn-primary">Готово</button></form>
      </dialog>
    </>
  );
}
