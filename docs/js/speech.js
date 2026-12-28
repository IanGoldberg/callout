// Turns what the recognizer heard into numbers and commands. Pure functions, no browser APIs.
const UNIT = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TEEN = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** Words -> [{n}, {k}] where n is a number and k a keyword. */
export function tokenize(text) {
  const words = text.toLowerCase().replace(/(\d+(?:\.\d+)?)/g, ' $1 ').replace(/[^a-z0-9. ']/g, ' ').split(/\s+/).filter(Boolean);
  const out = [];
  let cur = null, last = '', lead = null;
  const flush = () => {
    if (cur === null) return;
    // "eight thirty five" with no separator is 8 and 35, not 835
    if (lead !== null && cur > 400) out.push({ n: lead }, { n: cur - lead * 100 });
    else out.push({ n: cur });
    cur = null; last = ''; lead = null;
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^\d/.test(w)) { flush(); out.push({ n: parseFloat(w) }); continue; }
    if (w in UNIT) {
      if (cur !== null && (last === 'tens' || last === 'hundred')) { cur += UNIT[w]; last = 'unit2'; }
      else { flush(); cur = UNIT[w]; last = 'unit'; }
    } else if (w in TEEN || w in TENS) {
      const v = TEEN[w] ?? TENS[w];
      if (cur !== null && last === 'hundred') cur += v;
      else if (cur !== null && last === 'unit' && cur > 0) { lead = cur; cur = cur * 100 + v; }
      else { flush(); cur = v; }
      last = w in TEEN ? 'teen' : 'tens';
    } else if (w === 'hundred') { cur = (cur || 1) * 100; last = 'hundred'; }
    else if (w === 'oh' || w === 'o') { if (cur !== null && last === 'unit') { lead = null; cur *= 100; last = 'hundred'; } }
    else if (w === 'point' && cur !== null) { const d = UNIT[words[i + 1]]; if (d !== undefined) { cur += d / 10; i++; last = 'dec'; } }
    else if (w === 'half') { if (cur !== null) { cur += 0.5; last = 'dec'; } }
    else if (w === 'and' || w === 'a') { /* part of a number, keep going */ }
    else { flush(); out.push({ k: w }); }
  }
  flush();
  return out;
}

const REP_WORDS = new Set(['reps', 'rep', 'times', 'seconds']);
const LB_WORDS = new Set(['pounds', 'pound', 'lbs', 'lb']);

/**
 * Read a spoken set result.
 * ctx: { weight, reps, noWeight } = what the app expects (used for "same" and to judge a lone number)
 * Returns { weight, reps } or null when nothing usable was heard.
 */
export function parseResult(text, ctx = {}) {
  let t = tokenize(text).filter(x => x.n !== undefined || x.k !== '[unk]' && x.k !== 'unk');
  const same = t.some(x => x.k === 'same');
  const body = t.some(x => x.k === 'bodyweight');
  // "for" is easily heard as "four": 35 four 10
  const nums = t.filter(x => x.n !== undefined);
  if (nums.length === 3 && nums[1].n === 4) { nums[1].k = 'for'; delete nums[1].n; }
  let weight, reps;
  const plain = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i].n === undefined) continue;
    const next = t[i + 1]?.k, prev = t[i - 1]?.k;
    if (REP_WORDS.has(next)) reps ??= t[i].n;
    else if (LB_WORDS.has(next)) weight ??= t[i].n;
    else if (prev === 'at' || prev === 'with') weight ??= t[i].n;
    else if (next === 'at' || next === 'with') reps ??= t[i].n;
    else plain.push(t[i].n);
  }
  for (const n of plain) {
    if (weight !== undefined && reps === undefined) reps = n;
    else if (reps !== undefined && weight === undefined) weight = n;
    else if (weight === undefined && reps === undefined) {
      if (plain.length >= 2 && !same) weight = n;
      else if (ctx.noWeight || same) reps = n;
      else {
        // One bare number: normally reps, unless it only makes sense as a weight
        const r = ctx.reps || 10, w = ctx.weight || 0;
        if (n > 30 && n > r * 2 && Math.abs(n - w) < Math.abs(n - r)) weight = n; else reps = n;
      }
    }
  }
  if (body) weight = 0;
  if (weight === undefined && reps === undefined && !same) return null;
  if (reps !== undefined && reps % 1) return null;
  if (reps > 300 || weight > 900) return null;
  return {
    weight: weight ?? ctx.weight ?? 0,
    reps: reps ?? ctx.reps ?? 0,
  };
}

const COMMANDS = [
  ['fix', /\b(fix|change) (that|it)\b|\bwrong\b|\bthat's not right\b/],
  ['morerest', /\bmore (rest|time)\b/],
  ['pause', /\b(pause|stop|hold on)\b/],
  ['resume', /\b(resume|continue)\b/],
  ['skip', /\bskip\b/],
  ['repeat', /\brepeat\b|\bsay again\b|\bsay that again\b/],
  ['done', /\b(done|finished)\b/],
  ['go', /\b(ready|go|start|next)\b/],
];

export function parseCommand(text) {
  for (const [name, re] of COMMANDS) if (re.test(text)) return name;
  return null;
}

/** 35 -> "thirty five", 27.5 -> "twenty seven and a half", 135 -> "one thirty five" */
export function spell(n) {
  const w = Math.floor(n);
  const small = x => x < 10 ? Object.keys(UNIT)[x] : x < 20 ? Object.keys(TEEN)[x - 10]
    : Object.keys(TENS)[Math.floor(x / 10) - 2] + (x % 10 ? ` ${Object.keys(UNIT)[x % 10]}` : '');
  const h = Math.floor(w / 100), r = w % 100;
  const t = h ? (r ? `${small(h)} ${r < 10 ? 'oh ' : ''}${small(r)}` : `${small(h)} hundred`) : small(w);
  return n % 1 ? `${t} and a half` : t;
}

// Kettlebells and light dumbbells that are not multiples of 2.5
const ODD_WEIGHTS = new Set([1, 2, 3, 4, 6, 7, 8, 9, 12, 16, 18, 24, 26, 28, 32, 36, 44, 53, 62, 97, 106]);

const uniq = a => [...new Set(a)];
const near = (n, step, k) => Array.from({ length: 2 * k + 1 }, (_, i) => n + (i - k) * step).filter(x => x > 0);

/**
 * The answers worth listening for. The recognizer learns which words follow which from this list,
 * so it holds whole answers rather than loose words. Answers close to the plan are repeated to make them likelier.
 */
export function answerGrammar({ weight = 0, reps = 10, noWeight = false, only = null } = {}) {
  const out = [], push = (t, times = 1) => { for (let i = 0; i < times; i++) out.push(t); };
  const allReps = Array.from({ length: 30 }, (_, i) => i + 1);
  for (const r of allReps) { push(spell(r)); push(r === 1 ? 'one rep' : `${spell(r)} reps`); }
  for (const r of near(reps, 1, 4)) { push(spell(r), 2); push(`${spell(r)} reps`, 2); }
  push('same', 4); push('same again', 2); push('same weight');
  if (!noWeight) {
    const weights = uniq([...Array.from({ length: 40 }, (_, i) => (i + 1) * 2.5), ...Array.from({ length: 20 }, (_, i) => 105 + i * 5), 8, 12, 16, 18, 24, 26, 28, 32, 35, 36, 44, 53, 62, 70]);
    weights.forEach((w, i) => { for (const r of [5, 6, 8, 10, 12, 15].concat(1 + (i * 7) % 20)) push(`${spell(w)} for ${spell(r)}`); push(`${spell(w)} pounds`); push(spell(w)); });
    for (const r of allReps) push(`five for ${spell(r)}`);
    const likely = weight ? uniq([...near(weight, 5, 3), ...near(weight, 2.5, 3)]) : [];
    for (const w of likely) { for (const r of near(reps, 1, 4)) push(`${spell(w)} for ${spell(r)}`, 2); push(`${spell(w)} pounds`, 2); push(spell(w), 2); }
    for (const r of near(reps, 1, 3)) { push(`same for ${spell(r)}`); for (const w of likely.slice(0, 7)) push(`${spell(r)} at ${spell(w)}`); }
    push('point five'); push('bodyweight');
  }
  push('skip'); push('pause'); push('repeat'); push('[unk]', 3);
  return out;
}

/** The answer to "What weight?". Null when it was not a single believable weight. */
export function parseWeight(text, ctx = {}) {
  const t = tokenize(text), n = t.filter(x => x.n !== undefined);
  if (t.some(x => x.k === 'same')) return ctx.weight || 0;
  if (t.some(x => x.k === 'bodyweight')) return 0;
  return n.length === 1 && !t.some(x => REP_WORDS.has(x.k)) && n[0].n > 0 && n[0].n <= 900 ? n[0].n : null;
}

/**
 * Decide what to do with an answer: use it, or ask again.
 * words = [{ word, conf }] from the recognizer; before = the last answer that was turned down.
 * Returns { ok, result, need } where need is 'weight' when only the reps were heard.
 */
export function judge(text, words, ctx, before) {
  const heard = text.replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
  const no = why => ({ ok: false, why, result: null });
  const nums = tokenize(heard).filter(x => x.n !== undefined).map(x => x.n);
  if (nums.length > 2 && !(nums.length === 3 && nums[1] === 4)) return no('jumbled');
  const result = parseResult(heard, ctx);
  if (!result) return no('nothing');
  // "for twelve": the weight in front was lost
  if (/^(for|at|by|pounds|and|a|half|point)\b/.test(heard) && !ctx.noWeight) return { ok: false, why: 'cut', need: 'weight', result };
  const again = before && before.weight === result.weight && before.reps === result.reps;
  if (again) return { ok: true, result };
  const conf = (words || []).filter(w => w.word !== '[unk]' && w.conf !== undefined).map(w => w.conf);
  if (conf.length && Math.min(...conf) < 0.5) return { ...no('unsure'), result };
  const w = result.weight, r = result.reps;
  if (ctx.weight > 0 && w > 0 && (w > Math.max(ctx.weight * 1.75, ctx.weight + 10) || w < ctx.weight * 0.5)) return { ...no('unlikely weight'), result };
  // Weights come in steps; 118 or 23 is almost always a mishearing
  if (w > 0 && w !== ctx.weight && w % 2.5 && !ODD_WEIGHTS.has(w)) return { ...no('unlikely weight'), result };
  if (ctx.reps > 0 && (r > Math.max(ctx.reps * 2.5, ctx.reps + 8) || r < ctx.reps * 0.35)) return { ...no('unlikely reps'), result };
  return { ok: true, result };
}

export const GRAMMARS = {
  work: ['done', "i'm done", 'finished', 'all done', 'pause', 'skip', 'repeat', '[unk]'],
  rest: ['ready', "i'm ready", 'go', 'start', 'next', 'skip', 'skip rest', 'pause', 'repeat', 'more rest', 'more time', 'fix that', 'change that', 'wrong', '[unk]'],
  paused: ['resume', 'continue', 'ready', 'go', '[unk]'],
};
