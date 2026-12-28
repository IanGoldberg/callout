// The food list, portions and matching. Pure functions, except loadFoods.
// A food is { key, name, kcal, p, c, f, portions: [[text, grams]] } per 100 g.
export const VOLUME = { cup: 1, tbsp: 1 / 16, tsp: 1 / 48, floz: 1 / 8, ml: 1 / 236.6, l: 1000 / 236.6 };
export const WEIGHT = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 };

export const list = { foods: [], common: [], names: new Map(), ready: false };
let loading = null;
const lower = s => s.toLowerCase();
const words = s => lower(s).replace(/[^a-z0-9%]+/g, ' ').trim().split(' ').filter(Boolean);

/** Meat is listed by its raw weight, and rice, pasta and grains by their dry weight. The name says so, because cooking changes the weight a lot. */
const weighed = usda => /^(chicken|turkey|beef|pork|lamb|fish|crustaceans|mollusks|sausage)\b.*\braw\b/i.test(usda) ? ' (raw)' : /^(rice|quinoa|couscous|cereals|pasta|noodles|lentils)\b.*\b(raw|dry|uncooked)\b/i.test(usda) ? ' (dry)' : '';

export function setFoods(data) {
  list.foods = data.foods.map(([name, kcal, p, c, f, portions]) => ({ key: `u${name}`, name, kcal, p, c, f, portions }));
  list.common = data.common.map(([names, i]) => ({ ...list.foods[i], key: `c${names[0]}`, name: names[0][0].toUpperCase() + names[0].slice(1) + weighed(list.foods[i].name), usda: list.foods[i].name, names }));
  list.names = new Map(list.common.flatMap(f => f.names.map(n => [n, f])));
  for (const f of list.common) { const c = f.names.map(n => list.names.get(`cooked ${n}`)).find(Boolean); if (c) f.cooked = c; }
  list.search = [...list.common.map(f => ({ f, w: words(f.names.join(' ')), common: true })), ...list.foods.map(f => ({ f, w: words(f.name) }))];
  list.ready = true;
}
export function loadFoods() {
  if (list.ready) return Promise.resolve();
  return loading ||= fetch(new URL('../data/foods.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('foods'); return r.json(); }).then(setFoods).catch(e => { loading = null; throw e; });
}

const stem = w => w.length > 3 ? w.replace(/(oes|ies|es|s)$/, m => m === 'ies' ? 'y' : m === 'oes' ? 'o' : m === 'es' ? 'e' : '') : w;
/** Every word typed must start a word of the food's name. Everyday foods come first, then the plainest names. */
export function searchFoods(q, own = [], max = 40) {
  const ws = words(q).map(stem);
  if (!ws.length) return [];
  const score = (w, bonus) => {
    let s = bonus;
    for (const x of ws) {
      let best = -1;
      for (let i = 0; i < w.length; i++) { const y = w[i]; if (y.startsWith(x)) best = Math.max(best, (stem(y) === x ? 6 : 2) + Math.max(0, 4 - i)); }
      if (best < 0) return -1;
      s += best;
    }
    return s - w.length * 0.35 - (w.includes('raw') || w.includes('nfs') ? -1 : 0);
  };
  const hits = [];
  for (const f of own) { const s = score(words(f.name), 30); if (s > 0) hits.push([s, f]); }
  const mine = new Set(own.map(f => f.key));
  for (const { f, w, common } of list.search || []) { if (mine.has(f.key)) continue; const s = score(w, common ? 12 : 0); if (s >= 0) hits.push([common && f.names.includes(lower(q).trim()) ? s + 20 : s, f]); }
  return hits.sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x[1]);
}

/** A short name to say for a package: "Fage Total Greek Yogurt" -> "greek yogurt". Empty when nothing in it is an everyday food. */
export function sayFor(name) {
  const w = lower(name).replace(/[^a-z' ]+/g, ' ').trim().split(/\s+/);
  for (let n = Math.min(4, w.length); n; n--) for (let i = w.length - n; i >= 0; i--) { const t = w.slice(i, i + n).join(' '); if (list.names.has(t)) return t; }
  return '';
}

const fraction = t => { const m = t.match(/^(\d+)\/(\d+)\s/); return m ? m[1] / m[2] : parseFloat(t) || 1; };
const VOL_WORDS = { cup: /\bcups?\b/, tbsp: /\b(tbsp|tablespoons?)\b/, tsp: /\b(tsp|teaspoons?)\b/, floz: /\bfl\.? oz\b/ };
/** Grams in one cup of a food, from whichever spoon or cup size the food list knows. Null when it has none. */
export function cupGrams(food) {
  for (const u of ['cup', 'tbsp', 'floz', 'tsp']) {
    const hit = (food.portions || []).find(([t]) => VOL_WORDS[u].test(lower(t)) && !/whipped|puree|melted|mashed|packet/i.test(t)) || (food.portions || []).find(([t]) => VOL_WORDS[u].test(lower(t)));
    if (hit) return hit[1] / fraction(hit[0]) / VOLUME[u];
  }
  return null;
}
const NOT_ONE = /\b(cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|lbs?|cans?|packages?|package|bunch|servings?|nlea|cubic|head|pint|quart|bag|box|container|crumbs|roast|packets?|unit|stick|pat|bar|enchilada|grams|dash)\b/;
/** Grams in "one" of something you can count: an egg, a banana, a clove. Null when it is not that kind of food. */
export function eachGrams(food) {
  const ones = (food.portions || []).filter(([t]) => fraction(t) >= 1 && !NOT_ONE.test(lower(t)));
  // A carton of eggs in the US is nearly always large ones
  const pick = (/^eggs?\b/i.test(food.name) && ones.find(([t]) => /\blarge\b/i.test(t))) || ones.find(([t]) => /\bmedium\b/i.test(t)) || ones.find(([t]) => /^1 /.test(t)) || ones[0];
  return pick ? pick[1] / fraction(pick[0]) : null;
}

/** An amount of a food in grams, or null when there is no way to know. */
export function toGrams(food, amount, unit) {
  if (unit in WEIGHT) return amount * WEIGHT[unit];
  if (unit in VOLUME) { const c = cupGrams(food); return c ? amount * c * VOLUME[unit] : null; }
  if (unit === 'pinch') return amount * 0.4;
  if (!unit || unit === 'each') { const e = eachGrams(food); return e ? amount * e : null; }
  const hit = (food.portions || []).find(([t]) => new RegExp(`\\b${unit}s?\\b`, 'i').test(t));
  if (hit) return amount * hit[1] / fraction(hit[0]);
  return unit === 'piece' ? toGrams(food, amount, 'each') : null;
}
export const macros = (food, grams) => ({ kcal: food.kcal * grams / 100, p: food.p * grams / 100, c: food.c * grams / 100, f: food.f * grams / 100 });
