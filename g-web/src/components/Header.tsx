'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuthContext } from '../app/providers/AuthProvider';
import { useScheduleContext } from '../app/providers/ScheduleProvider';
import { fetchCurrentWeekType } from '../lib/api';
import { restoreTheme } from '../lib/theme';
import DisplayOptions from './DisplayOptions';
import ThemeSwitcher from './ThemeSwitcher';
import { formatDateLong, formatDayName, weekTypeLabel } from '../lib/date';

const SECTIONS = [
  { href: '/', label: 'Расписание', short: 'День', icon: 'M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M8 15h4' },
  { href: '/week', label: 'Неделя', short: 'Неделя', icon: 'M3 5h18v15H3z M9 5v15m6-15v15M3 10h18' },
  { href: '/teachers', label: 'Преподавателям', short: 'Преподы', icon: 'M3 4h18v12h-8M8 20v-3a4 4 0 0 0-8 0v3M4 8a2 2 0 1 0 0 4 2 2 0 1 0 0-4M10 13l5-5' },
  { href: '/dates', label: 'Даты' },
  { href: '/search', label: 'Поиск', short: 'Поиск', icon: 'M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14M15 15l6 6' },
  { href: '/rooms', label: 'Аудитории' },
  { href: '/absences', label: 'Пропуски', short: 'Пропуски', icon: 'M5 4h14v17H5z M9 3h6v4H9z M9 11l6 6m0-6-6 6' },
  { href: '/help', label: 'Помощь' },
];

function initialsFromEmail(email: string) {
  const name = email.split('@')[0] || email;
  return name.slice(0, 2).toUpperCase();
}

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, initializing } = useAuthContext();
  const { date, schedule } = useScheduleContext();
  const [currentWeekType, setCurrentWeekType] = useState<string | null>(null);
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const menuOpen = menuOpenAt === pathname;
  const currentSection = SECTIONS.find((s) => !s.short && s.href === pathname)?.label ?? 'Ещё';

  useEffect(restoreTheme, []);

  useEffect(() => {
    fetchCurrentWeekType().then(setCurrentWeekType);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setMenuOpenAt(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpenAt(null);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const weekLabel = weekTypeLabel(pathname === '/' ? (schedule?.weekType ?? currentWeekType) : currentWeekType);

  const navLink = (href: string, label: string) => (
    <Link href={href} className={`nav-link${pathname === href ? ' is-active' : ''}`}>
      {label}
    </Link>
  );

  return (
    <header className="masthead">
      <span className="clamp-rivet clamp-rivet--left" aria-hidden="true" />
      <span className="clamp-rivet clamp-rivet--right" aria-hidden="true" />
      <span className="clamp-spring" aria-hidden="true" />
      <Link href="/" className="logo" aria-label="GradInator, на главную">GradInator</Link>

      <div className="mast-date">
        <div className="date-stamp">
          <div className="day">{formatDayName(date, schedule?.day)}</div>
          <div className="date mono">{formatDateLong(date)}</div>
        </div>
        {weekLabel !== '—' && <div className="week-badge" title="Тип текущей недели">{weekLabel}</div>}
      </div>

      <div className={`nav-wrap${menuOpen ? ' is-open' : ''}`} ref={navRef}>
        <button
          type="button"
          className="nav-burger"
          aria-expanded={menuOpen}
          aria-controls="main-nav"
          onClick={() => setMenuOpenAt(menuOpen ? null : pathname)}
        >
          <span>{currentSection}</span>
          <svg className="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
        <nav className="main-nav" id="main-nav" aria-label="Основная навигация">
          {SECTIONS.map((s) => (
            <Link key={s.href} href={s.href} className={`nav-link${s.short ? ' mobile-primary' : ''}${pathname === s.href ? ' is-active' : ''}`} onClick={() => setMenuOpenAt(null)}>
              {s.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mast-user">
        <DisplayOptions />
        <ThemeSwitcher />
        {!initializing && !user && (
          <>
            {navLink('/login', 'Вход')}
            <Link href="/register" className="btn btn-primary btn-sm">Регистрация</Link>
          </>
        )}

        {!initializing && user && (
          <>
            <button
              type="button"
              className={`user-badge${pathname === '/absences' ? ' is-active' : ''}`}
              onClick={() => router.push('/absences#profile')}
              title="Профиль и пропуски"
            >
              <span className="user-avatar">{initialsFromEmail(user.email)}</span>
              <span className="user-badge-text">
                <span className="user-badge-email">{user.email}</span>
                <span className="user-badge-group">{user.group ?? 'без группы'}</span>
              </span>
            </button>
          </>
        )}
      </div>
    </header>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const bar = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const primary = ['/search', '/teachers', '/', '/week'];

  useEffect(() => {
    const nav = bar.current!;
    let previous = window.scrollY;
    nav.classList.remove('is-retracted');
    const scroll = () => {
      setOpenAt(null);
      const y = Math.max(0, window.scrollY);
      if (y > 8 && Math.abs(y - previous) < 8) return;
      nav.classList.toggle('is-retracted', y > 60 && y > previous);
      previous = y;
    };
    window.addEventListener('scroll', scroll, { passive: true });
    return () => window.removeEventListener('scroll', scroll);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node) && !toggle.current?.contains(event.target as Node)) setOpenAt(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenAt(null);
        toggle.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <>
    <nav ref={bar} className="mobile-nav" aria-label="Быстрый переход">
      <button className="mobile-nav-handle" type="button" aria-label="Показать навигацию" onClick={() => bar.current?.classList.remove('is-retracted')} />
      {primary.map((href) => SECTIONS.find((s) => s.href === href)!).map(({ href, label, short, icon }) => (
        <Link key={href} href={href} aria-label={label} aria-current={pathname === href ? 'page' : undefined}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={icon} />
          </svg>
          {short}
        </Link>
      ))}
      <button className={`mobile-more${!primary.includes(pathname) ? ' is-active' : ''}`} type="button" ref={toggle} aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpenAt(open ? null : pathname)}>
        <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        Ещё
      </button>
    </nav>
    <div ref={menu} id="mobile-menu" className={`mobile-menu${open ? ' is-open' : ''}`} inert={!open} aria-hidden={!open}>
      <div>
        <header><h2 id="mobile-menu-title">Ещё</h2><button type="button" aria-label="Закрыть меню" onClick={() => setOpenAt(null)}>×</button></header>
        <nav aria-label="Другие разделы">
          {SECTIONS.filter((s) => !primary.includes(s.href)).map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} onClick={() => setOpenAt(null)}>{label}</Link>
          ))}
        </nav>
      </div>
    </div>
    </>
  );
}
