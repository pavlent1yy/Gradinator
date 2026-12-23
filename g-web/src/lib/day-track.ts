import type { TimelineItem } from './timeline';

export type DaySlice = { start: number; end: number; kind: 'lesson' | 'break' | 'free'; pairs: number[] };
export type DayTrackModel = {
  start: number; end: number; slices: DaySlice[];
  markers: { at: number; pairs: number[] }[];
  lessonMinutes: number; breakMinutes: number; freeMinutes: number;
  incomplete: boolean; hasLessons: boolean;
};

export function dayTrack(date: string, items: TimelineItem[], options = { start: '08:00', end: '21:00', showFree: true }): DayTrackModel | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  let start = Date.parse(`${date}T${options.start}:00+03:00`);
  let end = Date.parse(`${date}T${options.end}:00+03:00`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const relevant = items.filter((item) => !item.cancelled);
  const lessons = relevant.flatMap((item, source) => (item.timing?.segments ?? []).flatMap((segment) => {
    const from = Math.max(start, Date.parse(segment.start));
    const to = Math.min(end, Date.parse(segment.end));
    return Number.isFinite(from) && Number.isFinite(to) && to > from
      ? [{ start: from, end: to, pair: item.pairNumber, source }] : [];
  }));
  const first = Math.min(...lessons.map((item) => item.start));
  const last = Math.max(...lessons.map((item) => item.end));
  if (!options.showFree && lessons.length) {
    start = first;
    end = last;
  }
  const boundaries = [...new Set([start, end, ...lessons.flatMap((item) => [item.start, item.end])])].sort((a, b) => a - b);
  const slices: DaySlice[] = [];
  for (let index = 0; index < boundaries.length - 1; index++) {
    const from = boundaries[index];
    const to = boundaries[index + 1];
    const pairs = [...new Set(lessons.filter((item) => item.start < to && item.end > from).map((item) => item.pair))].sort((a, b) => a - b);
    const kind = pairs.length ? 'lesson' : from >= first && to <= last ? 'break' : 'free';
    const previous = slices.at(-1);
    if (previous && previous.kind === kind && previous.pairs.join() === pairs.join()) previous.end = to;
    else slices.push({ start: from, end: to, kind, pairs });
  }
  const starts = new Map<number, Set<number>>();
  for (const [source, item] of relevant.entries()) {
    const visible = lessons.filter((lesson) => lesson.source === source);
    if (!visible.length) continue;
    const at = Math.min(...visible.map((lesson) => lesson.start));
    const numbers = starts.get(at) ?? new Set<number>();
    numbers.add(item.pairNumber);
    starts.set(at, numbers);
  }
  const minutes = (kind: DaySlice['kind']) => slices.filter((slice) => slice.kind === kind).reduce((sum, slice) => sum + (slice.end - slice.start) / 60_000, 0);
  return {
    start, end, slices,
    markers: [...starts].sort(([a], [b]) => a - b).map(([at, pairs]) => ({ at, pairs: [...pairs].sort((a, b) => a - b) })),
    lessonMinutes: minutes('lesson'), breakMinutes: minutes('break'), freeMinutes: minutes('free'),
    incomplete: relevant.some((item) => !item.timing?.segments.length), hasLessons: lessons.length > 0,
  };
}

export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return [hours ? `${hours} ч` : '', rest ? `${rest} мин` : ''].filter(Boolean).join(' ') || '0 мин';
}
