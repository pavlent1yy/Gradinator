import assert from 'node:assert/strict';
import test from 'node:test';
import { readScheduleSelection, scheduleLink } from '../src/lib/schedule-link.ts';

test('shared group and date survive URL encoding', () => {
  const link = scheduleLink('https://example.test', '/', { group: 'ИС1-33', date: '2026-12-22' });
  assert.deepEqual(readScheduleSelection(new URL(link).search), { group: 'ИС1-33', date: '2026-12-22' });
});

test('invalid dates are ignored without discarding the group', () => {
  for (const date of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-1-01', 'today', '']) {
    assert.deepEqual(readScheduleSelection(`?group=A&date=${date}`), { group: 'A', date: null });
  }
  assert.equal(readScheduleSelection('?date=2028-02-29').date, '2028-02-29');
});

test('empty or oversized groups are ignored', () => {
  assert.equal(readScheduleSelection('?group=%20%20').group, null);
  assert.equal(readScheduleSelection(`?group=${'a'.repeat(31)}`).group, null);
});

test('sharing preserves the week route and only specified parameters', () => {
  const link = new URL(scheduleLink('https://example.test', '/week', { group: 'A', date: '2026-12-22' }));
  assert.equal(link.pathname, '/week');
  assert.deepEqual([...link.searchParams.keys()], ['group', 'date']);
});

test('teacher links preserve punctuation, spaces and view', () => {
  const params = { teacher: 'Семёнов И. И.', date: '2026-12-22', view: 'week' };
  const link = new URL(scheduleLink('https://example.test', '/teachers', params));
  assert.equal(link.pathname, '/teachers');
  assert.deepEqual(Object.fromEntries(link.searchParams), params);
});
