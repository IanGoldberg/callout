// Everything worked out from the log: last time, records, suggestions, progress.
import { norm } from './library.js';

export const same = (a, b) => norm(a) === norm(b);
/** The sets that count. Warm-ups are kept in the log but never become records, progress or suggestions. */
export const working = sets => sets.filter(x => !x.warm);
export const e1rm = (w, r) => r <= 0 || w <= 0 ? 0 : r === 1 ? w : w * (1 + Math.min(r, 15) / 30);

/** Sessions containing this exercise, newest first: [{ start, sets }] */
export function historyOf(sessions, name) {
  const key = norm(name);
  return sessions.map(s => ({ id: s.id, start: s.start, sets: s.sets.filter(x => !x.warm && norm(x.name) === key) }))
    .filter(s => s.sets.length).sort((a, b) => b.start - a.start);
}
export const lastTime = (sessions, name) => historyOf(sessions, name)[0] || null;

export function bests(sessions, name) {
  const b = { weight: 0, e1rm: 0, reps: 0, secs: 0, count: 0 };
  for (const h of historyOf(sessions, name)) for (const s of h.sets) addBest(b, s);
  return b;
}
export function addBest(b, s) {
  b.count++;
  if (s.reps > 0) b.weight = Math.max(b.weight, s.weight || 0);
  if (s.kind === 'time') b.secs = Math.max(b.secs, s.secs || 0);
  else if (s.weight > 0) b.e1rm = Math.max(b.e1rm, e1rm(s.weight, s.reps));
  else b.reps = Math.max(b.reps, s.reps || 0);
}

/** Which record a set breaks, given the bests before it. Null the first time an exercise is done. */
export function recordFor(before, set) {
  if (!before.count) return null;
  if (set.kind === 'time') return before.secs > 0 && !set.weight && set.secs > before.secs ? 'time' : null;
  if (!set.reps) return null;
  if (set.weight > 0) {
    if (before.weight > 0 && set.weight > before.weight) return 'weight';
    return before.e1rm > 0 && e1rm(set.weight, set.reps) > before.e1rm + 0.01 ? 'e1rm' : null;
  }
  return before.weight === 0 && before.reps > 0 && set.reps > before.reps ? 'reps' : null;
}

/**
 * What to use today. Hit the top of the range on every set: go up one step.
 * Well short on most sets two sessions running: come down about ten percent. Otherwise repeat.
 */
export function suggest(sessions, step, inc = 5) {
  const h = historyOf(sessions, step.name).filter(x => x.sets.some(s => s.kind !== 'time' && s.weight > 0));
  if (!h.length || step.kind === 'time' || step.load === 'bw') return null;
  const top = step.hi || step.target;
  const work = h[0].sets.filter(s => s.weight > 0), max = Math.max(...work.map(s => s.weight));
  const main = work.filter(s => s.weight === max);
  if (main.every(s => s.reps >= top) && main.length >= Math.min(2, step.rounds || 1)) return { weight: max + inc, why: 'up' };
  const missed = x => { const m = Math.max(...x.sets.map(s => s.weight)), t = x.sets.filter(s => s.weight === m); return m >= max && t.filter(s => s.reps <= step.target - 3).length > t.length / 2; };
  if (h[1] && missed(h[0]) && missed(h[1])) return { weight: Math.max(inc, Math.round(max * 0.9 / inc) * inc), why: 'down' };
  return { weight: max, why: 'same' };
}

export const volume = sets => working(sets).reduce((v, s) => v + (s.kind === 'time' ? 0 : (s.weight || 0) * (s.reps || 0) * (s.load === 'pair' ? 2 : 1) * (s.perSide ? 2 : 1)), 0);

/** Points for the progress chart, oldest first. */
export function progress(sessions, name) {
  const h = historyOf(sessions, name).reverse();
  const weighted = h.some(x => x.sets.some(s => s.kind !== 'time' && s.weight > 0));
  const timed = !weighted && h.some(x => x.sets.some(s => s.kind === 'time'));
  const metric = weighted ? 'e1rm' : timed ? 'secs' : 'reps';
  const points = h.map(x => {
    let top = null, v = 0;
    for (const s of x.sets) { const n = metric === 'e1rm' ? e1rm(s.weight, s.reps) : metric === 'secs' ? s.secs || 0 : s.reps || 0; if (n > v) { v = n; top = s; } }
    return { at: x.start, v: Math.round(v * 10) / 10, top, id: x.id };
  }).filter(p => p.top);
  return { metric, points };
}

export function exerciseList(sessions) {
  const m = new Map();
  for (const s of [...sessions].sort((a, b) => a.start - b.start)) for (const x of working(s.sets)) {
    const k = norm(x.name), e = m.get(k) || { name: x.name, sessions: new Set(), last: 0 };
    e.sessions.add(s.id); e.last = s.start; e.name = x.name; m.set(k, e);
  }
  return [...m.values()].map(e => ({ ...e, sessions: e.sessions.size })).sort((a, b) => b.last - a.last || b.sessions - a.sessions);
}

const day = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
export function week(sessions, now = Date.now()) {
  const d = day(now), mon = (d.getDay() + 6) % 7; d.setDate(d.getDate() - mon);
  const done = new Map(sessions.map(s => [day(s.start).getTime(), s]));
  return Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return { t: x.getTime(), done: done.get(x.getTime()) || null, today: x.getTime() === day(now).getTime(), label: 'MTWTFSS'[i] }; });
}
