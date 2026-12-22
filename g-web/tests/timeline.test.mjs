import assert from 'node:assert/strict';
import test from 'node:test';
import { timelineState, formatBellTime } from '../src/lib/timeline.ts';
import { todayIso } from '../src/lib/date.ts';

const at = (time) => `2026-12-21T${time}:00+03:00`;
const now = (time) => Date.parse(at(time));
const split = { pairNumber: 2, timing: { campus: 'М', profile: 'am', zone: 'Europe/Moscow', segments: [
  { start: at('11:00'), end: at('11:45') }, { start: at('12:25'), end: at('13:10') },
] } };

test('a split pair becomes a break at the exact boundary, then resumes', () => {
  assert.equal(timelineState([split], now('11:44')).label, 'Сейчас 2-я пара');
  assert.equal(timelineState([split], now('11:45')).label, 'Перерыв внутри 2-й пары');
  assert.match(timelineState([split], now('12:00')).detail, /12:25/);
  assert.equal(timelineState([split], now('12:25')).label, 'Сейчас 2-я пара');
  assert.equal(timelineState([split], now('13:10')).label, 'На сегодня всё');
});

test('progress counts teaching time rather than the internal break', () => {
  assert.equal(timelineState([split], now('12:25')).progress, 50);
  assert.equal(timelineState([split], now('11:00')).progress, 0);
});

test('the first actual lesson determines the start of the day', () => {
  assert.equal(timelineState([split], now('08:00')).label, 'Далее 2-я пара');
  assert.equal(timelineState([{ ...split, cancelled: true }], now('11:30')), null);
  assert.equal(timelineState([{ pairNumber: 1 }], now('11:30')), null);
});

test('incomplete timing never claims the entire day is over', () => {
  const state = timelineState([split, { pairNumber: 5 }], now('14:00'));
  assert.equal(state.incomplete, true);
  assert.equal(state.label, 'Пары с указанным временем закончились');
  assert.equal(timelineState([split, { pairNumber: 1 }], now('10:30')).label,
    'Ближайшая пара с указанным временем: 2-я');
});

test('simultaneous teacher lessons are not silently discarded', () => {
  const other = { pairNumber: 3, timing: { ...split.timing, segments: [{ start: at('11:15'), end: at('12:00') }] } };
  const state = timelineState([split, other], now('11:30'));
  assert.equal(state.label, 'Сейчас пары: 2, 3');
  assert.equal(state.progress, null);
});

test('times are formatted in the provided zone rather than the device zone', () => {
  assert.equal(formatBellTime('2026-12-21T08:00:00Z', 'Europe/Moscow'), '11:00');
  assert.equal(todayIso(new Date('2026-12-21T21:30:00Z')), '2026-12-22');
});
