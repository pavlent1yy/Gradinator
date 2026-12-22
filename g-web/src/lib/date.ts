const RU_DAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const RU_MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const RU_MONTH_SHORT = ['янв.', 'фев.', 'мар.', 'апр.', 'май', 'июн.', 'июл.', 'авг.', 'сен.', 'окт.', 'ноя.', 'дек.'];

export function todayIso(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Local calendar date → YYYY-MM-DD (no UTC shift). */
export function toIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseIsoDate(iso?: string): Date | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Воскресенье: g-api отдаёт пустой день, что показывать решает UI. */
export function isDayOff(iso?: string) {
  const d = parseIsoDate(iso);
  return d ? d.getDay() === 0 : false;
}

export function formatDayName(iso?: string, fallback?: string) {
  const d = parseIsoDate(iso);
  if (d) return RU_DAYS[d.getDay()];
  return fallback || '—';
}

export function formatDateLong(iso?: string) {
  const d = parseIsoDate(iso);
  if (!d) return '—';
  return `${d.getDate()} ${RU_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateShort(iso?: string) {
  const d = parseIsoDate(iso);
  if (!d) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  return `${dd} ${RU_MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function weekTypeLabel(weekType?: string | null) {
  if (weekType === 'DENOMINATOR') return 'Знаменатель';
  if (weekType === 'NUMERATOR') return 'Числитель';
  return '—';
}

export function addDaysIso(iso: string, delta: number) {
  const d = parseIsoDate(iso) ?? new Date();
  d.setDate(d.getDate() + delta);
  return toIsoDate(d);
}

export function weekStartIso(iso: string) {
  const d = parseIsoDate(iso) ?? new Date();
  const shift = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - shift);
  return toIsoDate(d);
}
