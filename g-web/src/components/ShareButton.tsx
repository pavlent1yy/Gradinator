'use client';

import { useState, useSyncExternalStore } from 'react';
import { scheduleLink } from '../lib/schedule-link';
import styles from './ShareButton.module.css';

type Props = {
  pathname: string;
  params: Record<string, string>;
  title: string;
  disabled?: boolean;
};

const subscribe = () => () => {};

export default function ShareButton({ pathname, params, title, disabled }: Props) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [message, setMessage] = useState('');
  const [manualLink, setManualLink] = useState('');
  const [sharedSelection, setSharedSelection] = useState('');
  const selection = `${pathname}?${new URLSearchParams(params)}`;

  const share = async () => {
    if (!hydrated || disabled) return;
    const url = scheduleLink(window.location.origin, pathname, params);
    setMessage('');
    setManualLink('');
    setSharedSelection(selection);
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Ссылка скопирована');
    } catch {
      setMessage('Скопируй ссылку:');
      setManualLink(url);
    }
  };

  return (
    <div className={`toolbar-share ${styles.share}`}>
      <button type="button" className="icon-btn" aria-label="Поделиться расписанием" title="Поделиться" disabled={!hydrated || disabled} onClick={share}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
        </svg>
      </button>
      <span role="status">{sharedSelection === selection ? message : ''}</span>
      {manualLink && sharedSelection === selection && <input aria-label="Ссылка на расписание" className={`field-input ${styles.link}`} readOnly value={manualLink} onFocus={(e) => e.target.select()} />}
    </div>
  );
}
