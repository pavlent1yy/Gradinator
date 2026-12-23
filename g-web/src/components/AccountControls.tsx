'use client';

import Link from 'next/link';
import { useAuthContext } from '../app/providers/AuthProvider';
import DisplayOptions from './DisplayOptions';

export default function AccountControls() {
  const { user, initializing } = useAuthContext();
  return (
    <div className="account-controls">
      <DisplayOptions />
      {!initializing && (user ? (
        <Link className="user-badge" href="/profile" title="Профиль">
          <span className="user-avatar">{user.email.split('@')[0].slice(0, 2).toUpperCase()}</span>
          <span className="user-badge-text">
            <span className="user-badge-email">{user.email}</span>
            <span className="user-badge-group">{user.group ?? 'без группы'}</span>
          </span>
        </Link>
      ) : (
        <Link className="account-link" href="/login" aria-label="Войти" title="Войти">
          <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></svg>
        </Link>
      ))}
    </div>
  );
}
