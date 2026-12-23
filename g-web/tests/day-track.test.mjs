import assert from 'node:assert/strict';
import test from 'node:test';
import { dayTrack } from '../src/lib/day-track.ts';

const date = '2026-12-22';
const at = (time) => `${date}T${time}:00+03:00`;
const item = (pairNumber, ranges) => ({ pairNumber, timing: { segments: ranges.map(([start, end]) => ({ start: at(start), end: at(end) })) } });

test('a 13-hour day has grey margins, blue lessons and a green internal break', () => {
  const model = dayTrack(date, [item(2, [['11:00', '11:45'], ['12:25', '13:10']])]);
  assert.equal(model.end - model.start, 13 * 60 * 60_000);
  assert.deepEqual(model.slices.map((slice) => slice.kind), ['free', 'lesson', 'break', 'lesson', 'free']);
  assert.equal(model.lessonMinutes, 90);
  assert.equal(model.breakMinutes, 40);
  assert.equal(model.freeMinutes, 650);
  assert.equal(model.markers.length, 1);
  assert.deepEqual(model.markers[0].pairs, [2]);
});

test('cancelled pairs disappear while gaps between remaining pairs stay green', () => {
  const model = dayTrack(date, [item(1, [['09:20', '10:50']]), { ...item(2, [['11:00', '12:30']]), cancelled: true }, item(3, [['13:20', '14:50']])]);
  assert.equal(model.lessonMinutes, 180);
  assert.equal(model.breakMinutes, 150);
  assert.deepEqual(model.markers.flatMap((marker) => marker.pairs), [1, 3]);
});

test('overlapping teacher lessons do not double count occupied time', () => {
  const model = dayTrack(date, [item(1, [['09:00', '10:00']]), item(2, [['09:30', '10:30']])]);
  assert.equal(model.lessonMinutes, 90);
  assert(model.slices.some((slice) => slice.pairs.join() === '1,2'));
  assert.equal(model.lessonMinutes + model.breakMinutes + model.freeMinutes, 780);
});

test('markers preserve separate lessons with the same pair number', () => {
  const model = dayTrack(date, [item(1, [['09:00', '10:00']]), item(1, [['10:30', '11:30']])]);
  assert.equal(model.markers.length, 2);
});

test('zero pair starts at the beginning of the scale', () => {
  const model = dayTrack(date, [item(0, [['08:00', '09:10']])]);
  assert.equal(model.slices[0].kind, 'lesson');
  assert.equal(model.markers[0].at, model.start);
  assert.deepEqual(model.markers[0].pairs, [0]);
});

test('intervals are clipped to 08:00–21:00 without gaps or overlaps', () => {
  const model = dayTrack(date, [item(0, [['07:30', '08:30']]), item(7, [['20:30', '21:30']])]);
  assert.equal(model.lessonMinutes, 60);
  assert.equal(model.slices[0].start, model.start);
  assert.equal(model.slices.at(-1).end, model.end);
  for (let index = 1; index < model.slices.length; index++) assert.equal(model.slices[index - 1].end, model.slices[index].start);
});

test('unknown times remain explicitly incomplete', () => {
  const model = dayTrack(date, [{ pairNumber: 1 }]);
  assert.equal(model.incomplete, true);
  assert.equal(model.hasLessons, false);
  assert.equal(model.lessonMinutes, 0);
});


test('custom bounds clip lessons and keep totals within the selected window', () => {
  const model = dayTrack(date, [item(1, [['09:20', '10:50']])], { start: '10:00', end: '12:00', showFree: true });
  assert.equal(model.start, Date.parse(at('10:00')));
  assert.equal(model.end, Date.parse(at('12:00')));
  assert.equal(model.lessonMinutes, 50);
  assert.equal(model.freeMinutes, 70);
});

test('hiding free time trims margins and preserves internal breaks', () => {
  const model = dayTrack(date, [item(2, [['11:00', '11:45'], ['12:25', '13:10']])], { start: '08:00', end: '21:00', showFree: false });
  assert.equal(model.start, Date.parse(at('11:00')));
  assert.equal(model.end, Date.parse(at('13:10')));
  assert.equal(model.freeMinutes, 0);
  assert.equal(model.breakMinutes, 40);
  assert.deepEqual(model.slices.map(s => s.kind), ['lesson', 'break', 'lesson']);
});

test('reversed or equal bounds are rejected', () => {
  assert.equal(dayTrack(date, [], { start: '21:00', end: '08:00', showFree: true }), null);
  assert.equal(dayTrack(date, [], { start: '08:00', end: '08:00', showFree: false }), null);
});
