// The arithmetic behind the Food tab. Pure functions.
import { toGrams, macros, cupGrams, eachGrams, VOLUME, WEIGHT } from './foods.js';

const pad = n => String(n).padStart(2, '0');
export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const dayStart = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
export const shiftDay = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); };

export const NONE = { kcal: 0, p: 0, c: 0, f: 0 };
export const total = list => list.reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f }), NONE);
export const scale = (m, k) => ({ kcal: m.kcal * k, p: m.p * k, c: m.c * k, f: m.f * k });

export const UNIT_NAME = { g: 'g', kg: 'kg', oz: 'oz', lb: 'lb', cup: 'cup', tbsp: 'tbsp', tsp: 'tsp', floz: 'fl oz', ml: 'ml', l: 'liter' };
const PLURAL = new Set(['cup', 'liter', 'serving', 'slice', 'clove', 'can', 'stick', 'piece', 'package', 'bunch']);
const FR = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];
export function fmtN(n) {
  const w = Math.floor(n + 1e-6), hit = FR.find(([v]) => Math.abs(n - w - v) < 0.02);
  return hit ? `${w || ''}${hit[1]}` : String(Math.round(n * 10) / 10);
}
/** "200 g", "1½ cups", "3" */
export function amountText({ amount, unit }) {
  if (!unit || unit === 'each') return fmtN(amount);
  const u = UNIT_NAME[unit] || unit;
  return `${unit === 'g' ? Math.round(amount) : fmtN(amount)} ${u}${amount > 1 && PLURAL.has(u) ? (u === 'bunch' ? 'es' : 's') : ''}`;
}

/** The part of a food worth keeping with a log entry, so old entries never change when the food list does. */
export const keepFood = f => ({ key: f.key, name: f.name, kcal: f.kcal, p: f.p, c: f.c, f: f.f, portions: f.portions || [], ...(f.barcode ? { barcode: f.barcode } : {}), ...(f.noGrams ? { noGrams: true } : {}) });
/** An amount of a food as a log entry. Null when the amount can't be turned into grams. */
export function makeItem(food, amount, unit, per) {
  const grams = per ? amount * per : toGrams(food, amount, unit);
  if (grams === null || !Number.isFinite(grams)) return null;
  return { name: food.name, amount, unit: unit || 'each', grams, ...macros(food, grams), food: keepFood(food) };
}

/** Ways to measure a food: [{ unit, label, per: grams in one }] */
export function measures(food) {
  if (food.noGrams) return [{ unit: 'serving', label: 'servings', per: 100 }];
  const out = [], seen = new Set(), add = (unit, label, per) => { if (per > 0 && !seen.has(label) && !(unit === label && out.some(x => Math.abs(x.per - per) < 0.01))) { seen.add(label); out.push({ unit, label, per }); } };
  const serving = (food.portions || []).find(([t]) => /^1 serving$/i.test(t));
  if (serving) add('serving', 'servings', serving[1]);
  const each = eachGrams(food); if (each && !serving) add('each', 'whole', each);
  add('g', 'grams', 1); add('oz', 'ounces', WEIGHT.oz);
  const c = cupGrams(food);
  if (c) for (const [u, l] of [['cup', 'cups'], ['tbsp', 'tablespoons'], ['tsp', 'teaspoons']]) add(u, l, c * VOLUME[u]);
  for (const [t, g] of food.portions || []) {
    const m = t.match(/^(\d+\/\d+|[\d.]+)\s+(.*)$/), n = m ? (m[1].includes('/') ? m[1].split('/').reduce((a, b) => a / b) : +m[1]) : 1, name = (m ? m[2] : t).slice(0, 32);
    if (out.length < 11 && !/^(oz|lb|cups?|tbsp|tsp|tablespoons?|teaspoons?|serving|fl oz)$/i.test(name)) add(name, name, g / n);
  }
  return out;
}

export const ACTIVITY = [[1.3, 'Mostly sitting'], [1.45, 'On my feet some'], [1.65, 'Very active']];
/** Daily goals from the Mifflin-St Jeor estimate. profile: { sex, age, inches, lb, activity, aim } */
export function suggestGoals({ sex, age, inches, lb, activity, aim }) {
  const rest = 10 * lb / 2.2046 + 6.25 * inches * 2.54 - 5 * age + (sex === 'f' ? -161 : 5);
  const round = (n, s) => Math.round(n / s) * s;
  const kcal = Math.max(sex === 'f' ? 1300 : 1600, round(rest * activity + (aim === 'lose' ? -400 : aim === 'gain' ? 250 : 0), 50));
  const p = Math.min(round(lb * 0.8, 5), round(kcal * 0.35 / 4, 5)), f = round(kcal * 0.28 / 9, 5);
  return { kcal, p, f, c: Math.max(0, round((kcal - p * 4 - f * 9) / 4, 5)) };
}

/** Ingredients for a different number of servings. */
export const scaleItems = (items, k) => items.map(x => ({ ...x, amount: x.amount * k, grams: x.grams * k, ...scale(x, k) }));
/** The same amount of a food whose numbers were corrected. */
export function refresh(item, food) {
  const per = item.unit === 'serving' || item.unit === 'each' ? measures(food).find(m => m.unit === item.unit)?.per : null;
  return { ...item, ...makeItem(food, item.amount, item.unit, per || item.grams / item.amount) };
}

/** Goals are kept with the day they started, so changing them never rewrites the past. log: [{ from: day, kcal, p, c, f }], oldest first */
export function logGoals(log, before, goals, day) {
  const start = log.length || !before ? log : [{ from: '0000-00-00', ...before }];
  return [...start.filter(x => x.from !== day), { from: day, ...goals }].sort((a, b) => a.from < b.from ? -1 : 1);
}
/** The goals that counted on a day. Days before the first goals use those first ones. */
export const goalsOn = (log, now, day) => log.findLast(x => x.from <= day) || log[0] || now || null;
/** Protein counts when it's reached, calories within 10% either way. */
export function score(sum, goals, open = false) { return goals ? { p: goals.p > 0 && sum.p >= goals.p - 0.5, kcal: Math.abs(sum.kcal - goals.kcal) <= goals.kcal * 0.1 + 0.5, open } : null; }

/** How close a day came, as a shade. Protein: far, low, near, hit. Calories the same while under, then over and high. Null without goals. */
export function grade(sum, goals) {
  const s = score(sum, goals); if (!s) return null;
  const under = (x, goal) => x >= goal * 0.8 ? 'near' : x >= goal * 0.5 ? 'low' : 'far';
  return { p: s.p ? 'hit' : goals.p > 0 ? under(sum.p, goals.p) : null, kcal: s.kcal ? 'hit' : sum.kcal < goals.kcal ? under(sum.kcal, goals.kcal) : sum.kcal <= goals.kcal * 1.2 ? 'over' : 'high' };
}

/** A few sensible amounts of a food to compare before adding it. unit: the one used last time, if any. */
export function levels(food, unit) {
  const first = (food.portions || []).slice(0, 2).map(x => x[0]).join(' '), has = u => makeItem(food, 1, u), counts = [1, 2, 3, 4], one = has('each'), light = food.kcal < 60;
  const pick = food.noGrams ? ['serving', counts] : unit === 'oz' ? ['oz', [4, 6, 8, 10]] : unit === 'g' ? null : /tbsp|tablespoon/.test(first) && has('tbsp') ? ['tbsp', [0.5, 1, 2, 3]] : /tsp/.test(first) && food.kcal < 400 && !/clove/.test(JSON.stringify(food.portions)) && has('tsp') ? ['tsp', [0.5, 1, 2, 3]]
    : /\d clove/.test((food.portions || []).map(x => x[0]).join()) ? ['clove', counts] : /^1 slice/.test(first) ? ['slice', counts] : one && one.grams >= 25 && one.grams <= 220 && !/raw/.test(food.name) && !/spear|stalk|oz$/.test(first) ? ['each', counts] : /^1 cup$/.test(food.portions?.[0]?.[0] || '') && food.kcal < 80 ? ['cup', [0.5, 1, 1.5, 2]] : null;
  const [u, ns] = pick || ['g', food.kcal >= 500 ? [15, 30, 45, 60] : food.kcal >= 250 ? [50, 75, 100, 150] : light ? [50, 100, 150, 200] : [100, 150, 200, 250]];
  return ns.map(n => food.noGrams ? makeItem(food, n, 'serving', 100) : makeItem(food, n, u)).filter(Boolean);
}

export function byDay(meals) { const m = new Map(); for (const x of meals) { const k = dayKey(x.at); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } return m; }
/** Days in a row that reached the protein goal. goal: grams, or a function that gives them for a day. Today only counts once it's reached, and never breaks the run. */
export function proteinStreak(meals, goal, now = Date.now()) {
  if (!goal) return { days: 0, best: 0, today: false };
  const days = byDay(meals), hit = k => { const g = typeof goal === 'function' ? goal(k) : goal; return days.has(k) && g > 0 && total(days.get(k)).p >= g - 0.5; }, t = dayKey(now), today = hit(t);
  let n = today ? 1 : 0; for (let k = shiftDay(t, -1); hit(k); k = shiftDay(k, -1)) n++;
  let best = 0, run = 0, prev = null;
  for (const k of [...days.keys()].filter(hit).sort()) { run = prev && shiftDay(prev, 1) === k ? run + 1 : 1; prev = k; best = Math.max(best, run); }
  return { days: n, best, today };
}
/** The last n days, oldest first, and the average of the ones with food logged (today left out until the day is over). */
export function recent(meals, n = 7, now = Date.now()) {
  const map = byDay(meals), t = dayKey(now), days = [];
  for (let i = n - 1; i >= 0; i--) { const k = shiftDay(t, -i), l = map.get(k); days.push({ key: k, logged: !!l, today: !i, ...total(l || []) }); }
  const full = days.filter(d => d.logged && !d.today);
  return { days, count: full.length, average: full.length ? scale(total(full), 1 / full.length) : null };
}

const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const num = (v, max) => Number.isFinite(+v) && +v >= 0 && +v <= max ? +v : 0;
/** Tidy up data from a backup or a link, so a damaged file can't break the app. */
export function cleanFood(f) {
  if (!f || !str(f.name, 90)) return null;
  const portions = Array.isArray(f.portions) ? f.portions.filter(p => Array.isArray(p) && typeof p[0] === 'string' && num(p[1], 20000) > 0).slice(0, 8).map(p => [p[0].slice(0, 48), +p[1]]) : [];
  return { key: str(f.key, 200) || `x${str(f.name, 40)}`, name: str(f.name, 90), kcal: num(f.kcal, 1000), p: num(f.p, 100), c: num(f.c, 100), f: num(f.f, 100), portions, ...(str(f.barcode, 20) ? { barcode: str(f.barcode, 20) } : {}), ...(str(f.say, 40) ? { say: str(f.say, 40) } : {}), ...(f.noGrams ? { noGrams: true } : {}) };
}
export function cleanItem(x, inner) {
  if (!x || !str(x.name, 90)) return null;
  const food = cleanFood(x.food);
  return { name: str(x.name, 90), amount: num(x.amount, 20000) || 1, unit: str(x.unit, 40) || 'serving', grams: num(x.grams, 100000), kcal: num(x.kcal, 50000), p: num(x.p, 5000), c: num(x.c, 5000), f: num(x.f, 5000), ...(food ? { food } : {}), ...(!inner && Array.isArray(x.items) ? { items: x.items.slice(0, 80).map(i => cleanItem(i, true)).filter(Boolean) } : {}), ...(str(x.mealId, 40) ? { mealId: str(x.mealId, 40) } : {}), ...(num(x.made, 100) ? { made: num(x.made, 100) } : {}) };
}
export function cleanMeal(m) {
  const items = Array.isArray(m?.items) ? m.items.slice(0, 80).map(x => cleanItem(x, true)).filter(Boolean) : [];
  return m && items.length ? { id: str(m.id, 40), name: str(m.name, 60) || 'Meal', servings: Math.max(0.25, num(m.servings, 100) || 1), items } : null;
}
export const perServing = m => scale(total(m.items), 1 / m.servings);
