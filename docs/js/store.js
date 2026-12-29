// Saved data. Held in memory, written to IndexedDB on every change. Stays on this phone.
import { cleanWorkout, uid } from './model.js';
import { findExercise, norm } from './library.js';
import { cleanFood, cleanItem, cleanMeal, refresh, logGoals, dayKey } from './nutrition.js';
import { cleanPlan } from './schedule.js';

export const DEFAULTS = {
  coach: 'nora', logging: 'voice', mic: 'natural', silentOk: false, setup: 20, pace: 0, inc: 5, suggest: true, cues: true,
  equipment: ['db', 'bench'], onboarded: false, sayBack: false, profile: null, lastBackup: 0, backupAsk: 0,
};
// eaten = the food log, foods = your own and scanned foods, saved = meals and recipes, body = weigh-ins, goals = daily goals, cook = a meal being cooked
const FOOD = { eaten: [], foods: [], saved: [], body: [], goals: null, goalLog: [], cook: null };
// plan = the workout schedule, see schedule.js
export const db = { ...FOOD, plan: null, notes: {}, workouts: [], sessions: [], settings: { ...DEFAULTS }, active: null };
const subs = new Set();
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };
const tell = () => subs.forEach(f => f());

let conn = null, failed = false;
const open = () => conn ||= new Promise((res, rej) => {
  // 'callout' was the app's first name. Kept, because renaming it would hide everyone's saved workouts.
  const r = indexedDB.open('callout', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { r.result.onclose = () => { conn = null; }; res(r.result); };
  r.onerror = () => { conn = null; rej(r.error); };
});
async function tx(mode, fn) {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction('kv', mode), q = fn(t.objectStore('kv'));
    t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error);
  });
}
let onFail = () => {};
export const onSaveError = f => { onFail = f; };
export async function save(key) {
  tell();
  const value = structuredClone(db[key]);
  try { await tx('readwrite', s => s.put(value, key)); failed = false; }
  catch (e) {
    conn = null; // iPhones sometimes drop the connection after a long time in the background
    try { await tx('readwrite', s => s.put(value, key)); } catch { if (!failed) { failed = true; onFail(e); } }
  }
}
export async function loadAll() {
  for (const k of ['workouts', 'sessions', 'settings', 'active', 'notes', 'plan', ...Object.keys(FOOD)]) {
    const v = await tx('readonly', s => s.get(k));
    if (v != null) db[k] = k === 'settings' ? { ...DEFAULTS, ...v } : v;
  }
  // Workouts saved before colours existed get one each
  if (db.workouts.some(w => w.color === undefined)) { for (const w of [...db.workouts].reverse()) if (w.color === undefined) db.workouts = db.workouts.map(x => x === w ? { ...w, color: freeColor() } : x); save('workouts'); }
  navigator.storage?.persist?.().catch(() => {});
}

export const setting = (k, v) => { db.settings = { ...db.settings, [k]: v }; return save('settings'); };
export const getWorkout = id => db.workouts.find(w => w.id === id);
/** The colour used least so far, so workouts stay easy to tell apart */
const freeColor = () => { const n = Array(8).fill(0); for (const w of db.workouts) if (w.color !== undefined) n[w.color]++; return n.indexOf(Math.min(...n)); };
const noteKey = name => findExercise(name)?.id || norm(name);
/** Your own reminder for an exercise, the same in every workout */
export const noteFor = name => db.notes[noteKey(name)] || '';
export const setNote = (name, text) => { const { [noteKey(name)]: _, ...rest } = db.notes, t = text.trim().slice(0, 160); db.notes = t ? { ...rest, [noteKey(name)]: t } : rest; return save('notes'); };
export function putWorkout(w) {
  if (w.color === undefined) w = { ...w, color: freeColor() };
  const i = db.workouts.findIndex(x => x.id === w.id);
  db.workouts = i < 0 ? [w, ...db.workouts] : db.workouts.map(x => x.id === w.id ? w : x);
  return save('workouts');
}
export const removeWorkout = id => { db.workouts = db.workouts.filter(w => w.id !== id); return save('workouts'); };
export function putSession(s) {
  const i = db.sessions.findIndex(x => x.id === s.id);
  db.sessions = i < 0 ? [...db.sessions, s] : db.sessions.map(x => x.id === s.id ? s : x);
  return save('sessions');
}
export const removeSession = id => { db.sessions = db.sessions.filter(s => s.id !== id); return save('sessions'); };
export const setActive = a => { db.active = a; return save('active'); };

export const backup = () => JSON.stringify({ app: 'repcheck', version: 1, at: Date.now(), workouts: db.workouts, sessions: db.sessions, notes: db.notes, plan: db.plan, eaten: db.eaten, foods: db.foods, saved: db.saved, body: db.body, goals: db.goals, goalLog: db.goalLog }, null, 1);

const numOr = (v, d, max) => Number.isFinite(+v) && +v >= 0 && +v <= max ? +v : d;
function cleanSession(s) {
  if (!s || !Array.isArray(s.sets) || !Number.isFinite(s.start)) return null;
  const sets = s.sets.filter(x => x && typeof x.name === 'string' && x.name).map(x => ({
    name: x.name.slice(0, 60), kind: x.kind === 'time' ? 'time' : 'reps', weight: numOr(x.weight, 0, 2000), reps: numOr(x.reps, 0, 1000), secs: numOr(x.secs, 0, 7200),
    load: ['pair', 'one', 'bw'].includes(x.load) ? x.load : 'one', perSide: !!x.perSide, ...(x.warm ? { warm: true } : {}), ...(x.pr ? { pr: String(x.pr).slice(0, 8) } : {}),
  }));
  return sets.length ? { id: typeof s.id === 'string' ? s.id : uid(), workoutId: typeof s.workoutId === 'string' ? s.workoutId : null, name: String(s.name || 'Workout').slice(0, 60), start: s.start, end: numOr(s.end, s.start, 1e14), sets } : null;
}
/** Adds what is missing; never deletes or overwrites what is already here. */
export async function restore(text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error("That file isn't a RepCheck backup."); }
  if (!['repcheck', 'callout'].includes(d?.app)) throw new Error("That file isn't a RepCheck backup.");
  const have = new Set(db.workouts.map(w => w.id)), haveS = new Set(db.sessions.map(s => s.id));
  const ws = (d.workouts || []).map(cleanWorkout).filter(w => w && !have.has(w.id));
  const ss = (d.sessions || []).map(cleanSession).filter(s => s && !haveS.has(s.id));
  db.workouts = [...db.workouts, ...ws]; db.sessions = [...db.sessions, ...ss];
  const notes = Object.entries(d.notes || {}).filter(([k, v]) => typeof v === 'string' && k.length < 80).map(([k, v]) => [k, v.slice(0, 160)]);
  db.notes = { ...Object.fromEntries(notes), ...db.notes };
  await save('workouts'); await save('sessions'); await save('notes');
  const plan = cleanPlan(d.plan); if (!db.plan && plan) { db.plan = plan; await save('plan'); }
  const add = async (key, clean) => {
    const have = new Set(db[key].map(x => x.id || x.key)), n = (Array.isArray(d[key]) ? d[key] : []).map(clean).filter(x => x && !have.has(x.id || x.key));
    if (n.length) { db[key] = [...db[key], ...n]; await save(key); } return n.length;
  };
  const eaten = await add('eaten', x => { const i = cleanItem(x); return i && typeof x.id === 'string' && Number.isFinite(x.at) ? { ...i, id: x.id, at: x.at } : null; });
  const saved = await add('saved', x => { const m = cleanMeal(x); return m?.id ? m : null; });
  await add('foods', cleanFood);
  await add('body', x => x && /^\d{4}-\d\d-\d\d$/.test(x.id) && x.lb > 0 && x.lb < 1500 ? { id: x.id, lb: +x.lb } : null);
  const goal = g => ({ kcal: numOr(g.kcal, 2000, 20000), p: numOr(g.p, 0, 1000), c: numOr(g.c, 0, 2000), f: numOr(g.f, 0, 1000) });
  if (!db.goals && d.goals && d.goals.kcal > 0) {
    db.goals = goal(d.goals); await save('goals');
    db.goalLog = (Array.isArray(d.goalLog) ? d.goalLog : []).filter(g => /^\d{4}-\d\d-\d\d$/.test(g?.from) && g.kcal > 0).map(g => ({ from: g.from, ...goal(g) })).sort((a, b) => a.from < b.from ? -1 : 1); await save('goalLog');
  }
  return { workouts: ws.length, sessions: ss.length, eaten, saved };
}

const put = (key, x, id = 'id') => { const l = db[key], i = l.findIndex(y => y[id] === x[id]); db[key] = i < 0 ? [...l, x] : l.map(y => y[id] === x[id] ? x : y); return save(key); };
const drop = (key, v, id = 'id') => { db[key] = db[key].filter(x => x[id] !== v); return save(key); };
export const eat = (items, at) => { db.eaten = [...db.eaten, ...items.map(x => ({ ...x, id: uid(), at }))]; return save('eaten'); };
export const putEaten = x => put('eaten', x);
export const removeEaten = id => drop('eaten', id);
/** Save a food. Saved meals and the dish being cooked follow a correction; days already logged stay as they were. */
export async function putFood(f) {
  const uses = x => x.food?.key === f.key, fix = items => items.map(x => uses(x) ? refresh(x, f) : x);
  if (db.foods.some(x => x.key === f.key)) {
    if (db.saved.some(m => m.items.some(uses))) { db.saved = db.saved.map(m => m.items.some(uses) ? { ...m, items: fix(m.items) } : m); await save('saved'); }
    if (db.cook?.items.some(uses)) await setCook({ ...db.cook, items: fix(db.cook.items) });
  }
  return put('foods', f, 'key');
}
export const removeFood = key => drop('foods', key, 'key');
export const putMeal = m => put('saved', m);
export const removeMeal = id => drop('saved', id);
export const weighIn = (id, lb) => put('body', { id, lb });
export const removeWeighIn = id => drop('body', id);
export const setPlan = p => { db.plan = p; return save('plan'); };
export const setGoals = g => { db.goalLog = logGoals(db.goalLog, db.goals, g, dayKey(Date.now())); db.goals = g; save('goalLog'); return save('goals'); };
export const setCook = c => { db.cook = c; return save('cook'); };
