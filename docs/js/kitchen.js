// Cooking mode's ears: turns kitchen talk into ingredients, and leaves the rest alone. Pure functions, no browser APIs.
import { toGrams } from './foods.js';

const UNIT = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TEEN = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const MEASURE = {
  g: ['gram', 'grams', 'g', 'graham', 'grahams', "gram's"], kg: ['kilo', 'kilos', 'kilogram', 'kilograms', 'kg'], oz: ['ounce', 'ounces', 'oz'], lb: ['pound', 'pounds', 'lb', 'lbs'],
  cup: ['cup', 'cups'], tbsp: ['tablespoon', 'tablespoons', 'tbsp'], tsp: ['teaspoon', 'teaspoons', 'tsp'], ml: ['milliliter', 'milliliters', 'ml'], l: ['liter', 'liters'],
  can: ['can', 'cans'], slice: ['slice', 'slices'], clove: ['clove', 'cloves'], stick: ['stick', 'sticks'], piece: ['piece', 'pieces'], bunch: ['bunch', 'bunches'], pinch: ['pinch', 'pinches', 'dash'], package: ['package', 'packages', 'pack'],
};
const UNITS = new Map(Object.entries(MEASURE).flatMap(([k, a]) => a.map(w => [w, k])));
const STRONG = new Set(['g', 'kg', 'oz', 'lb', 'cup', 'tbsp', 'tsp', 'ml', 'l']);

/** Read a number starting at word i. Returns { n, to } or null. */
export function number(w, i) {
  const start = i; let n = null;
  const two = j => { // up to 99, from word j
    if (w[j] in TENS) return w[j + 1] in UNIT && UNIT[w[j + 1]] ? [TENS[w[j]] + UNIT[w[j + 1]], j + 2] : [TENS[w[j]], j + 1];
    if (w[j] in TEEN) return [TEEN[w[j]], j + 1];
    return null;
  };
  const hears = { to: 2, too: 2, for: 4 }; // "to hundred grams"
  if (/^\d+(\.\d+)?$/.test(w[i] || '')) { n = parseFloat(w[i]); i++; }
  else if (w[i] === 'half') return { n: 0.5, to: i + 1 };
  else if (w[i] === 'quarter' || w[i] === 'third') return { n: w[i] === 'third' ? 1 / 3 : 0.25, to: i + 1 };
  else if ((w[i] === 'a' || w[i] === 'an') && /^(half|quarter|third)$/.test(w[i + 1] || '')) return number(w, i + 1);
  else if (w[i] === 'a' && w[i + 1] === 'couple') return { n: 2, to: i + (w[i + 2] === 'of' ? 3 : 2) };
  else if (w[i] === 'a' && w[i + 1] === 'dozen') return { n: 12, to: i + 2 };
  else {
    const t = two(i), lead = w[i] in UNIT ? UNIT[w[i]] : w[i] in hears && w[i + 1] === 'hundred' ? hears[w[i]] : /^an?$/.test(w[i] || '') ? 1 : null;
    if (t) { [n, i] = t; }
    else if (lead !== null) {
      i++; n = lead;
      if (lead && !/^an?$/.test(w[start]) && w[i] !== 'hundred') {
        const r = two(i);
        if (r) { n = lead * 100 + r[0]; i = r[1]; }                                            // "one fifty"
        else if (/^(oh|o)$/.test(w[i] || '') && w[i + 1] in UNIT) { n = lead * 100 + UNIT[w[i + 1]]; i += 2; } // "two oh five"
      }
    } else if (w[i] === 'hundred') { n = 1; }
    else return null;
    if (w[i] === 'thousand') { n *= 1000; i++; const r = number(w, w[i] === 'and' ? i + 1 : i); if (r && r.n < 1000 && !/^an?$/.test(w[i])) { n += r.n; i = r.to; } }
    else if (w[i] === 'hundred') {
      n *= 100; i++;
      const j = w[i] === 'and' ? i + 1 : i, r = two(j);
      if (r) { n += r[0]; i = r[1]; } else if (w[j] in UNIT && !(w[j] === 'one' && w[j + 1] === 'and')) { n += UNIT[w[j]]; i = j + 1; }
    }
  }
  if (w[i] === 'point' && w[i + 1] in UNIT) { let d = ''; i++; while (w[i] in UNIT) d += UNIT[w[i++]]; n += parseFloat(`0.${d}`); }
  else if (w[i] === 'and' && /^(a|one|three)$/.test(w[i + 1] || '') && /^(half|quarters?|third)$/.test(w[i + 2] || '')) { n += (w[i + 1] === 'three' ? 3 : 1) * (w[i + 2] === 'half' ? 0.5 : w[i + 2] === 'third' ? 1 / 3 : 0.25); i += 3; }
  else if (n <= 3 && /^(quarters?|thirds?)$/.test(w[i] || '')) { n *= /^q/.test(w[i]) ? 0.25 : 1 / 3; i++; }
  return { n, to: i };
}

/** How a word sounds, roughly: "votes" and "oats" end up one letter apart. */
export function sound(s) {
  return s.toLowerCase().replace(/[^a-z]/g, '').replace(/ph/g, 'f').replace(/igh/g, 'i').replace(/ck|q/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/[cx]/g, 'k').replace(/z/g, 's').replace(/wh/g, 'w').replace(/kn/g, 'n')
    .replace(/e$/, '').replace(/[aeiouy]+/g, 'a').replace(/(.)\1+/g, '$1');
}
export function alike(a, b) {
  if (a === b) return 1;
  const m = a.length, n = b.length; if (!m || !n) return 0;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return 1 - prev[n] / Math.max(m, n);
}

const tidy = s => s.toLowerCase().replace(/\[unk\]/g, ' ').replace(/[^a-z0-9.' ]/g, ' ').replace(/(\d)([a-z])/g, '$1 $2').split(/\s+/).filter(Boolean).map(x => x.replace(/\.$/, ''));
/**
 * The names to listen for. mine = foods picked for this meal, [{ say: [names], food }]; common = Map name -> food.
 */
export function vocabulary(mine, common) {
  const names = new Map();
  for (const [n, food] of common) names.set(n, { food, name: n, mine: false });
  for (const m of mine) for (const s of m.say) { const n = tidy(s).join(' '); if (n) names.set(n, { food: m.food, name: n, mine: true }); }
  const sounds = [...names.values()].map(v => ({ v, s: sound(v.name), k: v.name.split(' ').length }));
  return { names, sounds, longest: Math.max(1, ...sounds.map(x => x.k)) };
}

const DESCRIBE = new Set('of the some my this that more raw fresh frozen chopped diced sliced minced shredded grated crushed peeled boneless skinless dry plain extra virgin large medium small big whole organic kosher ground up'.split(' '));
const singular = x => x.replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/([^s])s$/, '$1');

/** Find a food at word i, reading forward. Returns { v, from, to, sure } or null. */
function foodAt(w, i, vocab, near) {
  for (let skip = 0; skip <= 3; skip++) {
    const at = i + skip;
    for (let k = Math.min(vocab.longest, w.length - at); k > 0; k--) {
      const t = w.slice(at, at + k).join(' '), v = vocab.names.get(t) || vocab.names.get(singular(t));
      if (v) return { v, from: at, to: at + k, sure: true };
    }
    if (!DESCRIBE.has(w[at])) break;
  }
  if (!near) return null;
  // Nothing spelled the same, so go by sound. Only where an amount already says "this is an ingredient".
  let best = null;
  while (DESCRIBE.has(w[i])) i++;
  for (let k = Math.min(4, w.length - i); k > 0; k--) {
    const s = sound(w.slice(i, i + k).join(''));
    if (s.length < 2) continue;
    for (const x of vocab.sounds) {
      if (Math.abs(x.k - k) > 1) continue;
      const a = alike(s, x.s) + (x.v.mine ? 0.12 : 0) - (x.s.length < 4 && !x.v.mine ? 0.08 : 0);
      if (a >= 0.74 && (!best || a > best.a)) best = { a, v: x.v, from: i, to: i + k, sure: a >= 0.86 };
    }
  }
  return best;
}
/** Find a food that ends just before word i: "chicken breast, two hundred grams". */
function foodBefore(w, i, vocab, floor) {
  let end = i;
  while (end > floor && /^(is|was|at|that's|it's|about|like|um|uh|are|weighs|the)$/.test(w[end - 1])) end--;
  for (let k = Math.min(vocab.longest, end - floor); k > 0; k--) {
    const t = w.slice(end - k, end).join(' '), v = vocab.names.get(t) || vocab.names.get(singular(t));
    if (v) return { v, from: end - k, to: end, sure: true };
  }
  return null;
}

const FILLER = new Set(`a an and okay ok so then that's that this is it's it i'm i i've i'll we we've we're got get going gonna to put putting in into add adding added here here's there there's the now um uh er hmm alright all right let's let me plus another also
  with of some more just about like exactly on for next up yeah yep well go goes going at total be will have throw throwing toss using use used do doing measure measured weighs weigh weighed weight comes came out as my grab grabbing need by one please add log pour pouring`.split(/\s+/));
// Talk about food rather than cooking with it
const TALK = /\b(dollars?|bucks|cents|minutes?|hours?|seconds?|degrees?|percent|o'clock|a day|per day|every day|days?|weeks?|yesterday|tomorrow|tonight|last (night|time|week|year)|remember|recipe|calls for|says?|said|told|should|would|could|might|wants?|wanted|needs?|needed|buy|bought|sale|store|ate|eat|eating|had|trying|maybe|don't|didn't|doesn't|never|if|because|when|how|why|who|where|what|which|you|your|he|she|his|her|they|them|lose|gain|or|not|without|instead|enough|left|almost|than|since|lost|sister|brother)\b/;

const command = (w, vocab) => {
  const t = w.join(' ');
  if (w.length > 7) return null;
  if (/\b(stop|pause|quit) (listening|cooking)\b/.test(t)) return { type: 'pause' };
  if (/\bundo\b|\bscratch (that|it)\b|^(on|i'm|and|under|i|hey) do that$|\b(delete|remove|cancel|erase) (that|it|the last one|last)\b|\btake (that|it) (off|on|out|back)\b/.test(t)) return { type: 'undo' };
  const fix = t.match(/\b(make (?:that|it)|change (?:that|it) to|actually|i mean|sorry|no)\b/);
  if (fix) {
    const at = t.slice(0, fix.index + fix[0].length).split(' ').length;
    const n = number(w, at);
    if (n && n.n > 0) { const u = UNITS.get(w[n.to]), rest = w.slice(u ? n.to + 1 : n.to); if (!rest.some(x => !FILLER.has(x) && x !== 'instead') && (u || /make|change/.test(fix[0]))) return { type: 'amend', amount: n.n, unit: u || null }; }
  }
  const del = t.match(/\b(?:remove|delete|take out) (?:the )?(.+)$/);
  if (del) { const f = foodAt(del[1].split(' '), 0, vocab, true); if (f) return { type: 'remove', food: f.v.food, name: f.v.name }; }
  return null;
};

/**
 * One stretch of speech without a pause.
 * Returns { command } or { items, maybe, amount, food }:
 *   items  = ingredients to log; maybe = sounded like one, but could be talk, so ask
 *   amount / food = half an ingredient, waiting for the other half
 */
export function understand(text, vocab) {
  const w = tidy(text).map((x, i, all) => x === 'the' && ['tablespoon', 'tablespoons', 'teaspoon', 'cup', 'pound', 'ounce'].includes(all[i + 1]) ? 'a' : x === 'have' && /^an?$/.test(all[i + 1] || '') && UNITS.has(all[i + 2]) ? 'half' : x), out = { items: [], maybe: [], amount: null, food: null };
  if (!w.length) return out;
  const cmd = command(w, vocab);
  if (cmd) return { ...out, command: cmd };
  const used = new Array(w.length).fill(false), found = []; let floor = 0;
  const take = (a, b) => { for (let i = a; i < b; i++) used[i] = true; };
  for (let i = 0; i < w.length; i++) {
    const num = number(w, i);
    if (!num || !(num.n > 0) || num.n > 5000) continue;
    let at = num.to, unit = UNITS.get(w[at]) || null;
    if (!unit && /^(large|medium|small|big|whole)$/.test(w[at] || '') && UNITS.get(w[at + 1])) { at++; unit = UNITS.get(w[at]); }
    if (!unit && num.n < 1 && w[at] === 'of' && /^an?$/.test(w[at + 1])) { at += 2; unit = UNITS.get(w[at]) || null; if (!unit) at = num.to; } // "three quarters of a cup"
    if (!unit && num.n < 1 && /^an?$/.test(w[at] || '') && UNITS.get(w[at + 1])) { at++; unit = UNITS.get(w[at]); } // "half a cup"
    const article = /^an?$/.test(w[i]) && num.to === i + 1;
    if (article && !unit && !vocab.names.has(w[i + 1])) continue;
    let end = unit ? at + 1 : num.to, amount = num.n;
    // "a pound and a half"
    if (unit && w[end] === 'and' && w[end + 1] === 'a' && /^(half|quarter)$/.test(w[end + 2] || '')) { amount += w[end + 2] === 'half' ? 0.5 : 0.25; end += 3; }
    if (!unit && w[end] === 'of') continue; // "one of the eggs"
    const strong = STRONG.has(unit) || (unit && unit !== 'can' && unit !== 'piece');
    const after = foodAt(w, end, vocab, !!unit), before = foodBefore(w, i, vocab, floor);
    const joined = w[end] === 'of' || (after && after.from === end);
    let f = after;
    if (before && (!after || (w[end] !== 'of' && !(joined && !found.length && !/^(and|plus)$/.test(w[i - 1] || ''))))) f = before;
    if (before && after && w[end] !== 'of' && unit) f = before;
    if (f === before && before && !unit && amount < 10) { floor = end; continue; }
    if (!f) {
      if (unit) found.push({ amount, unit, strong, from: i, to: end, unknown: w[end] === 'of' ? w.slice(end + 1, end + 4).filter(x => !FILLER.has(x)).join(' ') : '' });
      take(i, end); i = end - 1; floor = end; continue;
    }
    found.push({ amount, unit, strong, food: f.v.food, name: f.v.name, mine: f.v.mine, sure: f.sure, front: f === before, from: Math.min(i, f.from), to: Math.max(end, f.to) });
    take(Math.min(i, f.from), Math.max(end, f.to)); floor = Math.max(end, f.to); i = floor - 1;
  }
  const spare = w.filter((x, i) => !used[i] && !FILLER.has(x)), talk = TALK.test(w.filter((_, i) => !used[i]).join(' '));
  const whole = found.filter(x => x.food);
  for (const x of whole) {
    let unit = x.unit;
    if (!unit) {
      if (x.amount >= 20 || (x.front && x.amount >= 10)) { unit = 'g'; x.strong = x.mine; x.bare = true; } // "chicken breast, two thirty"
      else if (toGrams(x.food, 1, 'each')) unit = 'each';
      else continue;
    }
    const item = { food: x.food, name: x.name, amount: x.amount, unit, sure: x.sure, ...(x.bare ? { bare: true } : {}) };
    if (x.strong) (!talk && spare.length <= 2 && x.sure ? out.items : out.maybe).push(item);
    else if (!talk && spare.length <= (x.mine ? 1 : 0)) (x.sure ? out.items : out.maybe).push(item);
  }
  if (!whole.length && !talk && spare.length <= 1) {
    const u = found.find(x => STRONG.has(x.unit));
    if (u) out.amount = { amount: u.amount, unit: u.unit };
  } else if (!whole.length && !talk) {
    const u = found.find(x => STRONG.has(x.unit) && x.unknown);
    if (u && spare.length <= 3) { out.amount = { amount: u.amount, unit: u.unit, unknown: u.unknown }; }
  }
  if (!found.length && !talk && w.length <= 6) {
    for (let i = 0; i < w.length; i++) { const f = foodAt(w, i, vocab, false); if (f && !w.some((x, j) => (j < f.from || j >= f.to) && !FILLER.has(x) && !DESCRIBE.has(x))) { out.food = f.v; break; } }
  }
  return out;
}

/** Cut words [{ word, start, end }] at each real pause, so an ingredient is judged apart from the chat before it. */
export function phrases(ws, gap = 0.45) {
  const out = [];
  ws.forEach((x, i) => { if (!i || x.start - ws[i - 1].end >= gap) out.push([]); out.at(-1).push(x); });
  return out;
}
const textOf = ws => ws.map(x => x.word).join(' ');
const mid = x => (x.start + x.end) / 2;

/**
 * Compare two hearings of the same phrase.
 * plain = every word the recognizer knows: good at telling talk from ingredients, poor at food names in a noisy kitchen.
 * tuned = only amounts and foods: good at ingredients, but it turns any chat into food.
 * So the tuned one says what the ingredient is, and the plain one says whether there was an ingredient at all.
 */
export function agree(plain, tuned, vocab) {
  const p = understand(textOf(plain), vocab), t = understand(textOf(tuned), vocab), none = { items: [], maybe: [], amount: null, food: null };
  if (p.command) return p;
  if (t.command && plain.length <= 7 && alike(sound(textOf(plain)), sound(textOf(tuned))) >= 0.55) return t;
  const chat = textOf(plain), heard = [...t.items, ...t.maybe];
  // A food on its own: the plain hearing often misspells a nickname, so take the tuned one when it sounds the same
  if (!heard.length && t.food && !t.amount && !p.food && !p.amount && !p.items.length && !p.maybe.length && plain.length <= 4 && !TALK.test(chat) && alike(sound(chat.replace(/ /g, '')), sound(t.food.name.replace(/ /g, ''))) >= (t.food.mine ? 0.55 : 0.7)) return { ...none, food: t.food };
  if (!heard.length) return p.items.length || p.maybe.length ? p : t.amount && !p.amount && !TALK.test(chat) && plain.some(x => UNITS.has(x.word)) && plain.length <= 8 ? { ...none, amount: t.amount } : p;
  const out = { ...none, items: [], maybe: [] };
  for (const x of heard) {
    // Where the tuned hearing put this ingredient
    const names = x.name.split(' '), at = tuned.findIndex((_, i) => names.every((n, k) => tuned[i + k]?.word === n));
    if (at < 0) { (p.items.some(y => y.food === x.food) ? out.items : out.maybe).push(x); continue; }
    const amt = tuned.filter(w => w.word in UNIT || w.word in TEEN || w.word in TENS || UNITS.has(w.word) || /^(hundred|half|quarter|a)$/.test(w.word));
    const from = Math.min(tuned[at].start, amt[0]?.start ?? 1e9) - 0.08, to = Math.max(tuned[at + names.length - 1].end, amt.at(-1)?.end ?? 0) + 0.08;
    const inside = plain.filter(w => mid(w) >= from && mid(w) <= to), outside = plain.filter(w => !(mid(w) >= from && mid(w) <= to));
    const foodPlain = plain.filter(w => mid(w) >= tuned[at].start - 0.1 && mid(w) <= tuned[at + names.length - 1].end + 0.1 && !UNITS.has(w.word) && w.word !== 'of');
    const likeFood = alike(sound(textOf(foodPlain).replace(/ /g, '')), sound(x.name.replace(/ /g, '')));
    const spare = heard.length > 1 ? [] : outside.filter(w => !FILLER.has(w.word));
    const weighed = STRONG.has(x.unit) || !['each', 'g'].includes(x.unit) ? plain.some(w => UNITS.has(w.word) || [...UNITS.keys()].some(u => u.length > 3 && alike(sound(u), sound(w.word)) >= 0.75)) : true;
    const talk = TALK.test(textOf(outside)) || (likeFood < 0.6 && TALK.test(textOf(foodPlain))) || inside.some(w => /^(minutes?|hours?|dollars?|bucks|degrees?|percent|people|miles|points|million|thousand)$/.test(w.word));
    const same = p.items.concat(p.maybe).find(y => y.food === x.food), pa = same || p.amount, conf = Math.min(...names.map((_, k) => tuned[at + k].conf ?? 1));
    const differ = !!pa && pa.unit === x.unit && pa.amount !== x.amount;
    // "so thirty eight" can come back as "two thirty eight", and a swallowed "eight" as "a"
    const amount = differ && (x.amount === 1 || (x.amount > 100 && x.amount % 100 === pa.amount)) ? pa.amount : x.amount;
    const item = { ...x, amount, check: differ || (!same && conf < 0.6) };
    if (talk && !(same && p.items.includes(same))) { if (same && weighed) out.maybe.push(item); continue; }
    if ((!weighed || x.bare) && !same) continue;
    // Foods picked for this meal win over ones that only sound like them: feta over pita
    if (!vocab.names.get(x.name)?.mine) {
      const said = sound(textOf(foodPlain)), near = vocab.sounds.filter(y => y.v.mine).map(y => [y.v.name.startsWith(`${x.name} `) ? 2 : alike(y.s, sound(x.name)) + alike(y.s, said), y.v]).sort((a, b) => b[0] - a[0])[0];
      if (near && near[0] >= 1.1) Object.assign(item, { food: near[1].food, name: near[1].name, check: true });
    }
    if (STRONG.has(x.unit) || x.unit !== 'each') {
      if (spare.length <= 2 && (same || likeFood >= 0.4 || (likeFood >= 0.3 && conf >= 0.9))) out.items.push(item);
      else if (spare.length <= 5 && (same || likeFood >= 0.25)) out.maybe.push(item);
      else if (spare.length <= 1) out.amount = { amount: x.amount, unit: x.unit };
    } else if (!spare.length && (same || (likeFood >= 0.6 && x.amount >= 1 && plain.some(w => w.word in UNIT || w.word in TEEN)))) out.items.push(item);
  }
  return out;
}

const CHOOSE = 45; // a food said on its own waits longer: its amounts are on the screen
const HOLD = 9; // seconds to wait for the other half of an ingredient
/** Remembers half an ingredient across a pause: "chicken breast" ... "two hundred and thirty grams". */
/** A number and nothing else that matters, or null. */
function justNumber(text) {
  const w = tidy(text); if (w.length > 6) return null;
  for (let i = 0; i < w.length; i++) { const n = number(w, i); if (n && n.n > 0 && !/^an?$/.test(w[i])) return [...w.slice(0, i), ...w.slice(n.to)].every(x => FILLER.has(x)) ? n.n : null; }
  return null;
}
export class Listener {
  constructor(vocab) { this.vocab = vocab; this.half = null; }
  /**
   * plain and tuned are the two recognizers' words over the same stretch of sound, with times in seconds.
   * Returns a list of { type: 'add' | 'maybe' | 'need' | 'undo' | 'amend' | 'remove' | 'pause' | 'food', ... }
   * 'food' is a food said on its own: it isn't added until an amount follows.
   */
  hear(plain, tuned = []) {
    const out = [];
    for (const ph of phrases(plain)) {
      const a = ph[0].start - 0.3, b = ph.at(-1).end + 0.3, now = ph[0].start;
      const r = tuned.length ? agree(ph, tuned.filter(w => mid(w) > a && mid(w) < b), this.vocab) : understand(textOf(ph), this.vocab);
      if (this.half && now - this.half.at > (this.half.food ? CHOOSE : HOLD)) this.half = null;
      // "Eggs." "Three."
      const bare = this.half?.food && !r.command && !r.amount && !r.items.length && !r.maybe.length && justNumber(textOf(ph));
      if (bare) { const f = this.half.food, unit = bare < 20 && (f.food.noGrams || toGrams(f.food, 1, 'each')) ? 'each' : bare >= 20 ? 'g' : null; if (unit) { out.push({ type: 'add', food: f.food, name: f.name, amount: bare, unit, sure: true }); this.half = null; continue; } }
      if (r.command) { out.push(r.command); this.half = null; continue; }
      for (const x of r.items) out.push({ type: 'add', ...x });
      for (const x of r.maybe) out.push({ type: 'maybe', ...x });
      if (r.items.length || r.maybe.length) { this.half = null; continue; }
      if (r.amount && this.half?.food) { out.push({ type: 'add', food: this.half.food.food, name: this.half.food.name, ...r.amount, sure: true }); this.half = null; }
      else if (r.food && this.half?.amount) { out.push({ type: 'add', food: r.food.food, name: r.food.name, ...this.half.amount, sure: true }); this.half = null; }
      else if (r.amount) { this.half = { amount: r.amount, at: ph.at(-1).end }; out.push({ type: 'need', ...r.amount }); }
      else if (r.food) { this.half = { food: r.food, at: ph.at(-1).end }; out.push({ type: 'food', food: r.food.food, name: r.food.name }); }
    }
    return out;
  }
}

const SMALL = [...Object.keys(UNIT), ...Object.keys(TEEN)];
const spoken = x => x < 20 ? SMALL[x] : Object.keys(TENS)[Math.floor(x / 10) - 2] + (x % 10 ? ` ${SMALL[x % 10]}` : '');
/** What the tuned recognizer listens for. It learns which words follow which from these phrases. */
/** Words the voice engine has never learned, so it would only complain about them. */
const UNKNOWN = /\b(sriracha|siracha|orzo|jicama|cannellini|zucchinis)\b/;
export function grammar(vocab) {
  const o = [], names = [...vocab.names.values()].filter(v => !UNKNOWN.test(v.name)), hundreds = SMALL.slice(1, 10);
  for (let n = 1; n < 100; n++) {
    o.push(`${spoken(n)} grams of`, `${spoken(n)} grams`);
    hundreds.forEach((h, k) => { if ((n + k) % 3 === 0 || n % 5 === 0) o.push(`${h} hundred ${spoken(n)} grams of`, `${h} hundred and ${spoken(n)} grams of`); });
    if (n > 9) for (const h of ['one', 'two', 'three', 'four']) o.push(`${h} ${spoken(n)} grams of`);
  }
  for (const h of hundreds) o.push(`${h} hundred grams of`, `${h} hundred grams`);
  for (const u of ['ounces', 'ounce', 'pounds', 'pound', 'cup', 'cups', 'tablespoon', 'tablespoons', 'teaspoon', 'teaspoons', 'can', 'slices', 'cloves'])
    for (const a of ['one', 'two', 'three', 'four', 'six', 'eight', 'a', 'half a', 'a quarter', 'one and a half', 'one point five', 'a half', 'three quarters']) o.push(`${a} ${u} of`);
  names.forEach((v, i) => {
    const n = v.name;
    for (let k = 0; k < (v.mine ? 4 : 1); k++) o.push(`grams of ${n}`, `grams of ${n}`, `grams ${n}`, n, `ounces of ${n}`, `pound of ${n}`, `cup of ${n}`, `cups of ${n}`, `tablespoons of ${n}`, `teaspoon of ${n}`);
    o.push(`${n} ${spoken(20 + i % 79)} grams`, `${n} ${hundreds[i % 5]} hundred`);
  });
  for (const x of ['okay', 'so', 'and', 'adding', 'here', 'going in', 'two eggs', 'three eggs', 'four eggs', "i've got", "that's", 'undo that', 'undo that', 'scratch that', 'scratch that', 'take that off', 'make that', 'make that two hundred grams', 'make that one fifty grams']) o.push(x);
  for (let i = 0; i < 60; i++) o.push('[unk]');
  return o;
}
