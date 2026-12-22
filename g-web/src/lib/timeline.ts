import type { BellTiming } from '../types/schedule';

export type TimelineItem = { pairNumber: number; timing?: BellTiming | null; cancelled?: boolean };
export type TimelineState = { label: string; detail: string; progress: number | null; incomplete: boolean };

export function formatBellTime(value: string, zone = 'Europe/Moscow') {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

export function timelineState(items: TimelineItem[], now: number): TimelineState | null {
  const relevant = items.filter((item) => !item.cancelled);
  const timed = relevant.flatMap((item) => {
    const segments = item.timing?.segments.map((segment) => ({
      start: Date.parse(segment.start), end: Date.parse(segment.end),
    })) ?? [];
    return segments.length && segments.every((segment) => Number.isFinite(segment.start) && segment.end > segment.start)
      ? [{ ...item, segments }] : [];
  });
  if (!timed.length) return null;
  const incomplete = timed.length < relevant.length;
  const active = timed.filter((item) => item.segments.some((segment) => now >= segment.start && now < segment.end));
  const minutes = (until: number) => Math.max(1, Math.ceil((until - now) / 60_000));
  if (active.length) {
    const pair = active[0];
    const current = pair.segments.find((segment) => now >= segment.start && now < segment.end)!;
    const total = pair.segments.reduce((sum, segment) => sum + segment.end - segment.start, 0);
    const elapsed = pair.segments.reduce((sum, segment) => sum + Math.max(0, Math.min(now, segment.end) - segment.start), 0);
    const numbers = [...new Set(active.map((item) => item.pairNumber))];
    return {
      label: numbers.length === 1 ? `Сейчас ${numbers[0]}-я пара` : `Сейчас пары: ${numbers.join(', ')}`,
      detail: active.length > 1 ? `До ближайшего окончания — ${Math.min(...active.flatMap((item) => item.segments.filter((segment) => segment.start <= now && now < segment.end).map((segment) => minutes(segment.end))))} мин`
        : `${current.end < pair.segments.at(-1)!.end ? 'До перерыва' : 'До конца пары'} — ${minutes(current.end)} мин`,
      progress: active.length === 1 ? Math.min(100, Math.max(0, elapsed / total * 100)) : null,
      incomplete,
    };
  }
  const next = timed.flatMap((item) => item.segments.filter((segment) => segment.start > now)
    .map((segment) => ({ item, segment }))).sort((a, b) => a.segment.start - b.segment.start)[0];
  if (!next) return { label: incomplete ? 'Пары с указанным временем закончились' : 'На сегодня всё', detail: '', progress: null, incomplete };
  const internal = next.item.segments[0].start < now;
  const begun = timed.some((item) => item.segments[0].start <= now);
  return {
    label: internal ? `Перерыв внутри ${next.item.pairNumber}-й пары`
      : incomplete ? `Ближайшая пара с указанным временем: ${next.item.pairNumber}-я`
      : begun ? `Перерыв перед ${next.item.pairNumber}-й парой` : `Далее ${next.item.pairNumber}-я пара`,
    detail: `${internal ? 'Продолжение' : 'Начало'} в ${formatBellTime(new Date(next.segment.start).toISOString(), next.item.timing!.zone)} · через ${minutes(next.segment.start)} мин`,
    progress: null,
    incomplete,
  };
}
