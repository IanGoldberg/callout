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

const NUMBERS = [...Object.keys(UNIT), ...Object.keys(TEEN), ...Object.keys(TENS), 'hundred', 'oh', 'point', 'half', 'and a half'];
const COMMON = [];
{
  // Whole phrases teach the recognizer the usual shape of an answer
  const say = n => {
    const t = Object.entries(TENS).find(([, v]) => v === Math.floor(n / 10) * 10)?.[0];
    if (n < 10) return Object.keys(UNIT)[n];
    if (n < 20) return Object.keys(TEEN)[n - 10];
    return n % 10 ? `${t} ${Object.keys(UNIT)[n % 10]}` : t;
  };
  for (let w = 5; w <= 95; w += 5) for (const r of [5, 6, 8, 10, 12]) COMMON.push(`${say(w)} for ${say(r)}`);
  for (let r = 1; r <= 30; r++) COMMON.push(`${say(r)} reps`, `for ${say(r)}`);
  for (let w = 5; w <= 95; w += 5) COMMON.push(`${say(w)} pounds`, `one ${say(w)}`);
}

export const GRAMMARS = {
  answer: [...COMMON, ...NUMBERS, 'for', 'at', 'by', 'pounds', 'reps', 'same', 'same weight', 'same again', 'bodyweight', 'skip', 'pause', 'repeat', '[unk]'],
  work: ['done', "i'm done", 'finished', 'all done', 'pause', 'skip', 'repeat', '[unk]'],
  rest: ['ready', "i'm ready", 'go', 'start', 'next', 'skip', 'skip rest', 'pause', 'repeat', 'more rest', 'more time', 'fix that', 'change that', 'wrong', '[unk]'],
  paused: ['resume', 'continue', 'ready', 'go', '[unk]'],
};
