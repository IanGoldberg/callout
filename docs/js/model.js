// Workouts: their shape, reading them from pasted text, and turning them into a list of steps.
// workout = { id, name, blocks: [{ rounds, rest, items: [item] }] }
// item    = { name, kind: 'reps'|'time', target: number|number[], hi?, perSide?, weight? }
// One item in a block is straight sets, two is a superset, three or more is a circuit.
import { findExercise, guessExercise } from './library.js';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const TRANSITION = 10;

export function infoFor(name) { return findExercise(name); }
/** pair = weight is per dumbbell, one = a single weight, bw = no weight asked */
export function loadOf(item) {
  if (item.load) return item.load;
  const e = findExercise(item.name);
  if (e) return e.load === 'bw' && item.weight > 0 ? 'one' : e.load;
  return item.kind === 'time' && !item.weight ? 'bw' : 'one';
}
export const targetAt = (item, round) => Array.isArray(item.target) ? item.target[Math.min(round, item.target.length - 1)] : item.target;

export function newItem(name, over = {}) {
  const e = findExercise(name);
  const kind = over.kind || e?.kind || 'reps';
  return { name: e?.name || tidy(name), kind, target: kind === 'time' ? 30 : 10, ...(e?.perSide ? { perSide: true } : {}), ...over };
}
export const newBlock = (item, over = {}) => ({ rounds: 3, rest: 90, items: [item], ...over });
const tidy = s => { s = s.trim().replace(/\s+/g, ' '); return s ? s[0].toUpperCase() + s.slice(1) : s; };

const clampInt = (v, lo, hi, d) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
/** Clean anything that came from outside (a link, a backup) into a safe workout, or return null. */
export function cleanWorkout(w) {
  if (!w || typeof w !== 'object' || !Array.isArray(w.blocks)) return null;
  const blocks = w.blocks.slice(0, 40).map(b => {
    if (!b || !Array.isArray(b.items)) return null;
    const items = b.items.slice(0, 12).map(i => {
      if (!i || typeof i.name !== 'string' || !i.name.trim()) return null;
      const kind = i.kind === 'time' ? 'time' : 'reps', max = kind === 'time' ? 3600 : 300;
      const one = v => clampInt(v, 1, max, kind === 'time' ? 30 : 10);
      const out = { name: tidy(i.name).slice(0, 60), kind, target: Array.isArray(i.target) && i.target.length ? i.target.slice(0, 20).map(one) : one(i.target) };
      if (i.hi && !Array.isArray(out.target) && one(i.hi) > out.target) out.hi = one(i.hi);
      if (i.perSide) out.perSide = true;
      if (Number.isFinite(i.rest)) out.rest = clampInt(i.rest, 0, 900, TRANSITION);
      const warm = (Array.isArray(i.warm) ? i.warm : []).slice(0, 5).filter(Boolean).map(x => ({ weight: Number(x.weight) > 0 && Number(x.weight) < 1000 ? Math.round(Number(x.weight) * 4) / 4 : 0, target: one(x.target) }));
      if (warm.length) { out.warm = warm; if (Number.isFinite(i.warmRest)) out.warmRest = clampInt(i.warmRest, 0, 900, 45); }
      const wt = Number(i.weight); if (wt > 0 && wt < 1000) out.weight = Math.round(wt * 4) / 4;
      if (['pair', 'one', 'bw'].includes(i.load)) out.load = i.load;
      return out;
    }).filter(Boolean);
    if (items.length) delete items.at(-1).rest; // the block's rest follows the last one
    return items.length ? { rounds: clampInt(b.rounds, 1, 20, 3), rest: clampInt(b.rest, 0, 900, 60), items } : null;
  }).filter(Boolean);
  if (!blocks.length) return null;
  return { id: typeof w.id === 'string' ? w.id : uid(), name: (typeof w.name === 'string' && tidy(w.name) || 'Workout').slice(0, 60), blocks, ...(Number.isInteger(w.color) && w.color >= 0 && w.color < 8 ? { color: w.color } : {}), ...(typeof w.icon === 'string' && /^[a-z]{2,10}$/.test(w.icon) ? { icon: w.icon } : {}), ...(w.note ? { note: String(w.note).slice(0, 300) } : {}) };
}

/* ---------- Reading pasted text ---------- */
const secs = (n, u) => Math.round(parseFloat(n) * (/^m/i.test(u || '') ? 60 : 1));
const T = '(\\d+(?:\\.\\d+)?)\\s*(seconds?|secs?|s|minutes?|mins?|m)\\b';

// "Lateral raise 12" is a set of 12; "Day 2" and "Garage 20" are titles
const trailingOk = s => /^ [-*•]/.test(s) || !!findExercise(s.replace(/[\d\s,~-]+$/, ''));

function parseLine(raw) {
  let s = ` ${raw} `.replace(/[×✕]/g, 'x').replace(/[–—]/g, '-').replace(/\s+/g, ' ');
  const found = { any: false };
  const take = (re, fn) => { const m = s.match(re); if (!m) return false; if (fn(m) === false) return false; s = s.slice(0, m.index) + ' ~ ' + s.slice(m.index + m[0].length); return true; };

  // Rest
  const rest = m => { found.rest = m[1].includes(':') ? m[1].split(':').reduce((a, b) => a * 60 + +b, 0) : secs(m[1], m[2]); };
  take(/\brest(?:ing)?(?: for| of|:)? (\d+:\d\d)()/i, rest) || take(new RegExp(`\\brest(?:ing)?(?: for| of|:| period)? ?${T}`, 'i'), rest)
    || take(new RegExp(`${T} ?(?:of )?rest\\b`, 'i'), rest) || take(/\brest:? (\d+)()\b/i, rest);

  // Each side
  if (take(/\(?(?:\b(?:per|each|on each|every|\/) ?(?:side|leg|arm|hand)\b|\/ ?(?:side|leg|arm)\b|\be\/s\b|\b(?:ea|each)\b\.?)\)?/i, m => { if (/hand/i.test(m[0])) return false; })) found.perSide = true;
  take(/\b(?:per|each) hand\b/i, () => {});

  // Weight, before sets so "135 lbs" is not mistaken for reps
  const wt = m => { found.weight = parseFloat(m[1]) * (/k/i.test(m[2] || '') ? 2.20462 : 1); found.weight = Math.round(found.weight * 2) / 2; };
  take(/(?:@|\bat|\bwith|\busing)? ?(\d+(?:\.\d+)?) ?(lbs?|pounds?|#|kgs?|kilos?)(?![a-z])\.?(?: (?:db|dbs|dumbbells?|kb|kettlebell)\b)?/i, wt) || take(/@ ?(\d+(?:\.\d+)?)()\b(?! ?(?:s|sec|min|rpe|%))/i, wt);
  take(/@? ?(?:rpe|rir) ?\d+(?:\.\d)?|\d+ ?% ?(?:1rm)?/i, () => {});

  const setReps = (a, b) => {
    found.any = true; found.rounds = +a;
    const m = b.replace(/ /g, '');
    if (/[,/]/.test(m)) { found.target = m.split(/[,/]/).map(Number); if (found.target.length === 1) found.target = found.target[0]; }
    else if (m.includes('-')) { const [lo, hi] = m.split('-').map(Number); found.target = Math.min(lo, hi); found.hi = Math.max(lo, hi); }
    else found.target = +m;
    // "3x10 - 50" and "3x10, 50" are ten reps with 50 pounds, not a range or a list
    if (found.weight === undefined && found.hi > found.target * 2 && / - /.test(b)) { found.weight = found.hi; delete found.hi; }
    if (found.weight === undefined && Array.isArray(found.target) && found.target.length === 2 && found.rounds > 2 && found.target[1] > found.target[0] * 2) [found.target, found.weight] = found.target;
  };
  const N = '(\\d{1,3}(?: ?- ?\\d{1,3}(?!\\d|\\.\\d)|(?: ?[,/] ?\\d{1,3}\\b(?! ?(?:sets|x)))+)?)';
  const timed = m => { found.any = true; found.rounds = +m[1]; found.kind = 'time'; found.target = secs(m[2], m[3]); };
  take(new RegExp(`\\b(\\d{1,2}) ?(?:x|sets?(?: of| x|,)?|rounds?(?: of)?) ?${T}`, 'i'), timed)
    || take(new RegExp(`\\b(\\d{1,2}) ?(?:x|\\*) ?${N}(?: ?reps?\\b)?`, 'i'), m => setReps(m[1], m[2]))
    || take(new RegExp(`\\b(\\d{1,2}) ?(?:sets?|rounds?)(?: of|,| x|:)* ?${N}(?: ?reps?\\b)?`, 'i'), m => setReps(m[1], m[2]))
    || take(/\b(\d{1,3}) reps?(?:,| x| for)? (\d{1,2}) (?:sets?|rounds?)\b/i, m => setReps(m[2], m[1]));
  if (!found.any) {
    take(/\b(\d{1,2}) ?(?:sets?|rounds?)\b/i, m => { found.any = true; found.rounds = +m[1]; });
    take(new RegExp(T, 'i'), m => { found.any = true; found.kind = 'time'; found.target = secs(m[1], m[2]); })
      || take(/\b(?:x ?)?(\d{1,3})(?: ?- ?(\d{1,3}))? ?(?:reps?|x)\b/i, m => { found.any = true; found.target = +m[1]; if (m[2]) found.hi = +m[2]; })
      || take(/\bx ?(\d{1,3})\b/i, m => { found.any = true; found.target = +m[1]; })
      || (trailingOk(s) && take(/ (\d{1,3})(?: ?- ?(\d{1,3}))?[ ,~]*$/, m => { found.any = true; found.target = +m[1]; if (m[2]) found.hi = +m[2]; }))
      || take(/^ (?:[-*•] ?)?(\d{1,3}) (?=[a-z])/i, m => { found.any = true; found.target = +m[1]; });
  } else if (found.target === undefined) {
    take(/\b(\d{1,3}) ?reps?\b/i, m => { found.target = +m[1]; });
  }
  // A bare number right after the reps is the weight: "3x10-12 - 50"
  if (found.target !== undefined && found.weight === undefined && found.kind !== 'time') take(/~[\s,:|-]+(\d{1,3}(?:\.\d+)?)(?=[\s,~-]*$)/, m => { found.weight = +m[1]; });
  if (/\b(amrap|to failure|max reps|failure)\b/i.test(s)) { found.any = true; s = s.replace(/\b(?:x ?)?(amrap|to failure|max reps|failure)\b/i, ' '); }

  // What is left is the name
  let name = s.replace(/^\s*(?:[-*•·]+|\(?\d{1,2}[.)](?!\d)|[A-Z]\d{0,2}[.):]|[A-Z]\d\b)\s*/, ' ');
  name = name.replace(/\([^)]*\)/g, ' ').split('~').map(x => x.replace(/^[\s,:;@|.\-x]+|[\s,:;@|.\-]+$/g, '').replace(/^(?:of|for|at|with|then)\b|\b(?:of|for|at|with|then|sets|reps)$/gi, '').trim())
    .filter(x => /[a-z]{2}/i.test(x)).sort((a, b) => (findExercise(b) ? 1 : 0) - (findExercise(a) ? 1 : 0) || b.length - a.length)[0] || '';
  found.name = tidy(name);
  found.tag = raw.match(/^\s*(?:[-*•]\s*)?([A-Z])\d[.):\s]/)?.[1] || null;
  return found;
}

/**
 * Read one or more workouts from loose text. Returns [workout].
 * A line with no numbers that is not a known exercise is a workout title.
 */
export function parseWorkoutText(text) {
  const out = []; let w = null, group = null, defRest = null, blank = true, lastTag = null;
  const start = name => { w = { id: uid(), name: name || 'My workout', blocks: [] }; out.push(w); group = null; defRest = null; lastTag = null; };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) { blank = true; if (group?.items.length) group = null; lastTag = null; continue; }
    const wm = line.match(/^[-*•\s]*warm[- ]?up(?: sets?)?:? +(.+?)(?:,? +rest (\d+) ?s)?$/i), into = (group?.items.length ? group : w?.blocks.at(-1))?.items.at(-1);
    const warm = wm && into && wm[1].split(/ *, */).map(x => x.match(/^(\d{1,3}) ?(?:reps?|s|secs?)?(?: ?@ ?(\d+(?:\.\d+)?) ?(?:lbs?|pounds?)?)?$/i));
    if (warm?.every(Boolean)) { into.warm = warm.map(m => ({ target: +m[1], weight: +(m[2] || 0) })); if (wm[2]) into.warmRest = +wm[2]; continue; }
    const bare = line.replace(/^#+\s*/, '').replace(/^\*+|\*+$/g, '').replace(/:\s*$/, '').trim();
    // Group header: "Superset", "Circuit, 3 rounds, rest 60s", "4 rounds:"
    const head = bare.match(/^(super ?set|giant set|circuit|tri-?set|emom|finisher circuit)\b(.*)$/i) || (/^\d{1,2} ?rounds?\b(?! of \d)/i.test(bare) && !/[a-z]{3}/i.test(bare.replace(/\b(rounds?|rest|seconds?|secs?|minutes?|mins?|between|for|of|each|x|the|following)\b/gi, '')) ? [bare, '', bare] : null);
    if (head && !(head[1] && /[x×]\s?\d/.test(bare) && /[+&]/.test(bare))) {
      if (!w) start();
      const r = head[2].match(/(\d{1,2}) ?(?:rounds?|sets?|x)|x ?(\d{1,2})/i), p = parseLine(head[2]);
      group = { rounds: +(r?.[1] || r?.[2] || 3), rest: p.rest ?? defRest ?? 60, items: [], fixed: !!r };
      w.blocks.push(group); blank = false; lastTag = null; continue;
    }
    const p = parseLine(bare);
    if (!p.any && p.rest !== undefined && !/[a-z]{3}/i.test(p.name.replace(/between|sets?|all|exercises?|rounds?/gi, ''))) {
      const b = w?.blocks.at(-1); if (b) { b.rest = p.rest; delete b.items.at(-1)?.rest; } else defRest = p.rest; continue;
    }
    if (!p.any && !findExercise(p.name) && !(w?.blocks.length && !blank && guessExercise(p.name))) {
      if (/^(warm[- ]?up|cool[- ]?down|main( set)?|finisher|accessor(y|ies)|strength|notes?)$/i.test(bare)) { group = null; continue; }
      const name = tidy(bare).slice(0, 60);
      if (/[a-z]/i.test(name) && name.split(' ').length <= 8) start(name);
      blank = false; continue;
    }
    if (!p.name) continue;
    if (!w) start();
    const names = p.name.split(/\s*(?:\+|&| superset(?:ted)? with | into )\s*/i).filter(Boolean);
    const items = names.map(n => ({ n, e: guessExercise(n) })).map(({ n, e }) => newItem(e?.name || n, clean({ typed: e ? tidy(n) : undefined,
      kind: p.kind, target: p.target, hi: p.hi, weight: p.weight || undefined, perSide: p.perSide || undefined,
    })));
    for (const it of items) if (it.kind === 'reps' && findExercise(it.name)?.kind === 'time' && p.target === undefined) it.kind = 'time';
    if (group) {
      if (p.rounds && !group.fixed) { group.rounds = p.rounds; group.fixed = true; }
      group.items.push(...items); setRestAfter(group, p.rest);
    } else if (p.tag && p.tag === lastTag && w.blocks.length) {
      const b = w.blocks.at(-1); keepRest(b); b.items.push(...items); setRestAfter(b, p.rest);
    } else {
      w.blocks.push({ rounds: p.rounds || (Array.isArray(p.target) ? p.target.length : 3), rest: p.rest ?? defRest ?? 90, items, said: p.rest !== undefined });
    }
    lastTag = p.tag; blank = false;
  }
  for (const b of out.flatMap(x => x.blocks)) b.rest = b.items.at(-1)?.rest ?? b.rest;
  // `typed` marks a corrected spelling, so the preview can show it. It is never saved.
  return out.map(x => {
    const src = x.blocks.filter(b => b.items.length), c = cleanWorkout(x);
    c?.blocks.forEach((b, i) => b.items.forEach((it, j) => { if (src[i].items[j].typed) it.typed = src[i].items[j].typed; }));
    return c;
  }).filter(Boolean);
}
// In a group, a rest written beside an exercise belongs to that exercise; the last one sets the rest between rounds
function setRestAfter(b, rest) { if (rest !== undefined) b.items.at(-1).rest = rest; }
function keepRest(b) { if (b.items.length === 1 && b.said) b.items[0].rest = b.rest; }
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/* ---------- Steps, time, words ---------- */
/** Rest between two exercises of a superset or circuit */
export const switchRest = (b, it) => it.rest ?? Math.min(TRANSITION, b.rest || TRANSITION);
/** A copy of the workout with a new rest after one exercise. key = "block.item" */
export function withRest(w, key, secs) {
  const [bi, ii] = key.split('.').map(Number);
  return { ...w, blocks: w.blocks.map((b, i) => i !== bi ? b : ii >= b.items.length - 1 ? { ...b, rest: secs } : { ...b, items: b.items.map((it, j) => j === ii ? { ...it, rest: secs } : it) }) };
}
/** The same rest after every exercise */
export const withAllRest = (w, secs) => ({ ...w, blocks: w.blocks.map(b => ({ ...b, rest: secs, items: b.items.map(({ rest, ...it }) => it) })) });
export const warmRest = (b, it) => it.warmRest ?? Math.min(45, b.rest || 45);
export const describeWarm = it => it.warm.map(x => `${x.weight ? `${fmtW(x.weight)} × ` : ''}${it.kind === 'time' ? fmtSecs(x.target) : x.weight ? x.target : `${x.target} reps`}`).join(', ');
/** Every set in order. rest = seconds after it. */
export function expand(workout) {
  const steps = [];
  workout.blocks.forEach((b, bi) => {
    // Warm-up sets come first, all of an exercise's together
    b.items.forEach((it, ii) => (it.warm || []).forEach((x, r) => steps.push({
      key: `${bi}.${ii}`, block: bi, warm: true, round: r, rounds: it.warm.length, group: b.items.length,
      name: it.name, kind: it.kind, target: x.target, hi: null, perSide: !!it.perSide, weight: x.weight || 0, load: loadOf(it), rest: warmRest(b, it),
    })));
    for (let r = 0; r < b.rounds; r++) b.items.forEach((it, ii) => {
      const lastItem = ii === b.items.length - 1;
      steps.push({
        key: `${bi}.${ii}`, block: bi, round: r, rounds: b.rounds, group: b.items.length,
        name: it.name, kind: it.kind, target: targetAt(it, r), hi: it.hi || null, perSide: !!it.perSide,
        weight: it.weight || 0, load: loadOf(it), rest: lastItem ? b.rest : switchRest(b, it),
      });
    });
  });
  return steps;
}

export function estimateMinutes(workout, setup = 15) {
  const s = expand(workout);
  let t = setup;
  s.forEach((x, i) => { t += (x.kind === 'time' ? x.target : x.target * 3.2) * (x.perSide ? 2 : 1); if (i < s.length - 1) t += Math.max(x.rest, 8); });
  return Math.max(1, Math.round(t / 60));
}

export const fmtSecs = s => s >= 60 ? (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`) : `${s} sec`;
export const fmtW = n => String(Math.round(n * 100) / 100);
export function describe(item, rounds) {
  const t = item.kind === 'time' ? (Array.isArray(item.target) ? item.target.map(fmtSecs).join(', ') : fmtSecs(item.target))
    : Array.isArray(item.target) ? item.target.join(', ') : item.hi ? `${item.target}-${item.hi}` : item.target;
  return `${rounds ? `${rounds} × ` : ''}${t}${!rounds && item.kind !== 'time' ? ' reps' : ''}${item.perSide ? ' each side' : ''}${item.weight ? ` · ${fmtW(item.weight)} lb` : ''}`;
}
export const blockLabel = b => b.items.length === 1 ? null : b.items.length === 2 ? 'Superset' : 'Circuit';

/** Workout back to text that parseWorkoutText can read. */
export function toText(w) {
  const L = [w.name, ''];
  for (const b of w.blocks) {
    const line = (it, r) => {
      const t = it.kind === 'time' ? `${it.target}s` : Array.isArray(it.target) ? it.target.join(',') : it.hi ? `${it.target}-${it.hi}` : it.target;
      return `${it.name} ${r ? `${r}x${t}` : it.kind === 'time' ? t : `${t} reps`}${it.perSide ? ' each side' : ''}${it.weight ? ` @ ${fmtW(it.weight)} lb` : ''}`;
    };
    const warm = it => it.warm ? [`  Warm-up ${it.warm.map(x => `${x.target}${it.kind === 'time' ? 's' : ''}${x.weight ? ` @ ${fmtW(x.weight)} lb` : ''}`).join(', ')}${it.warmRest !== undefined ? `, rest ${it.warmRest}s` : ''}`] : [];
    if (b.items.length > 1) {
      L.push(`${blockLabel(b)}, ${b.rounds} rounds, rest ${b.rest}s`);
      b.items.forEach((i, k) => L.push(`- ${line(i)}${i.rest !== undefined && k < b.items.length - 1 ? `, rest ${i.rest}s` : ''}`, ...warm(i)));
      L.push('');
    } else L.push(`${line(b.items[0], b.rounds)}, rest ${b.rest}s`, ...warm(b.items[0]));
  }
  return L.join('\n').trim();
}

export function equipmentOf(w) {
  const s = new Set();
  for (const b of w.blocks) for (const i of b.items) for (const e of findExercise(i.name)?.equip || []) if (e !== 'bw') s.add(e);
  return [...s];
}
