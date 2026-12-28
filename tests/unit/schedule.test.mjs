import test from 'node:test'; import assert from 'node:assert/strict';
import { emptyPlan, onDay, nextAfter, setWeekday, setDate, swapWorkout, cleanPlan, hasPlan, dayName, REST } from '../../docs/js/schedule.js';
import { months } from '../../docs/js/calendar.js';
const all = { push: { id: 'push', name: 'Push' }, legs: { id: 'legs', name: 'Legs' } }, find = id => all[id], now = new Date(2026, 11, 28, 15).getTime(); // a Monday
const plan = setWeekday(setWeekday(null, 0, 'push'), 3, 'legs'), name = (p, k) => onDay(p, k, find).workout?.name || null;
test('a week repeats, across the new year', () => { for (const [k, n] of [['2026-12-28', 'Push'], ['2026-12-29', null], ['2026-12-31', 'Legs'], ['2027-01-04', 'Push'], ['2027-03-18', 'Legs']]) assert.equal(name(plan, k), n, k); assert.equal(nextAfter(plan, '2026-12-28', find).key, '2026-12-31'); assert.equal(nextAfter(plan, '2026-12-31', find).key, '2027-01-04'); assert.equal(nextAfter(emptyPlan(), '2026-12-28', find), null); });
test('one day changes, the week stays', () => {
  const p = setDate(setDate(plan, '2026-12-28', REST, now), '2026-12-29', 'push', now); assert.deepEqual([name(p, '2026-12-28'), name(p, '2026-12-29'), name(p, '2027-01-04'), name(p, '2027-01-05')], [null, 'Push', 'Push', null]); assert.ok(onDay(p, '2026-12-28', find).changed);
  const back = setDate(p, '2026-12-28', null, now); assert.equal(name(back, '2026-12-28'), 'Push'); assert.equal(onDay(back, '2026-12-28', find).changed, false); assert.deepEqual(setDate(plan, '2026-12-28', 'push', now).changes, {}); assert.deepEqual(Object.keys(setDate(p, '2027-01-08', 'legs', now + 7 * 864e5).changes), ['2027-01-08']);
});
test('deleted and renamed workouts, damaged data', () => { assert.equal(name(setWeekday(null, 0, 'gone'), '2026-12-28'), null); assert.equal(hasPlan(setWeekday(null, 0, 'gone'), find), false); assert.equal(hasPlan(null, find), false); assert.ok(hasPlan(plan, find)); assert.equal(name(swapWorkout(plan, 'push', 'legs'), '2026-12-28'), 'Legs'); assert.equal(cleanPlan({}), null); assert.deepEqual(cleanPlan({ days: ['a', 3], changes: { x: 'a', '2026-01-01': 'b' } }), { days: ['a', null, null, null, null, null, null], changes: { '2026-01-01': 'b' } }); });
test('names and calendar', () => {
  assert.deepEqual(['2026-12-28', '2026-12-29', '2026-12-31', '2027-01-04'].map(k => dayName(k, now)), ['today', 'tomorrow', 'Thursday', 'Monday, Jan 4']);
  const days = months([{ id: 's', workoutId: 'push', start: now }], now, [], k => onDay(plan, k, find))[0].days; assert.deepEqual(days.filter(d => d.plan).map(d => d.n), [31]);
});
