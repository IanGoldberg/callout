// The workout schedule: a week that repeats, plus changes to single days. The arithmetic has no browser parts.
import { dayKey, dayStart, shiftDay } from './nutrition.js';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const REST = 'rest';
/** plan = { days: [workout id or null, Monday first], changes: { 'YYYY-MM-DD': workout id or 'rest' } } */
export const emptyPlan = () => ({ days: Array(7).fill(null), changes: {} });
const weekday = key => (new Date(dayStart(key)).getDay() + 6) % 7;

/** A schedule counts once it holds a workout that still exists. */
export const hasPlan = (plan, find) => !!plan && [...plan.days, ...Object.values(plan.changes)].some(id => id && id !== REST && find(id));
/** What a day holds: { workout (null on a rest day), changed }. A deleted workout leaves a rest day. */
export function onDay(plan, key, find) {
  const changed = !!plan && key in plan.changes, id = changed ? plan.changes[key] : plan?.days[weekday(key)];
  return { workout: (id && id !== REST && find(id)) || null, changed };
}
/** The first workout after a day, looking two weeks ahead: { key, workout } or null */
export function nextAfter(plan, key, find) {
  for (let i = 1; i <= 14; i++) { const k = shiftDay(key, i), { workout } = onDay(plan, k, find); if (workout) return { key: k, workout }; }
  return null;
}
export const setWeekday = (plan, i, id) => { const p = plan || emptyPlan(); return { ...p, days: p.days.map((x, j) => j === i ? id : x) }; };
/** Change one date. id: a workout, 'rest', or null to go back to the weekly plan. Changes to past days are dropped. */
export function setDate(plan, key, id, now = Date.now()) {
  const p = plan || emptyPlan(), t = dayKey(now), changes = Object.fromEntries(Object.entries(p.changes).filter(([k]) => k >= t && k !== key));
  if (id && id !== (p.days[weekday(key)] || REST)) changes[key] = id;
  return { ...p, changes };
}
/** Editing a starter workout saves it as your own, so the schedule moves over to that copy. */
export const swapWorkout = (plan, from, to) => plan && { days: plan.days.map(x => x === from ? to : x), changes: Object.fromEntries(Object.entries(plan.changes).map(([k, x]) => [k, x === from ? to : x])) };
export function cleanPlan(p) {
  if (!p || !Array.isArray(p.days)) return null;
  const id = x => typeof x === 'string' && x && x.length <= 60 ? x : null;
  return { days: Array.from({ length: 7 }, (_, i) => id(p.days[i])), changes: Object.fromEntries(Object.entries(p.changes || {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && id(v)).slice(0, 60)) };
}
/** "today", "tomorrow", "Thursday", "Thursday, Jan 7" */
export function dayName(key, now = Date.now()) {
  const t = dayKey(now), n = [0, 1, 2, 3, 4, 5, 6].find(i => shiftDay(t, i) === key), d = new Date(dayStart(key));
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : d.toLocaleDateString('en-US', n === undefined ? { weekday: 'long', month: 'short', day: 'numeric' } : { weekday: 'long' });
}
