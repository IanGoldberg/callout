import test from 'node:test'; import assert from 'node:assert/strict';
import { Session } from '../../docs/js/session.js';
import { parseWorkoutText } from '../../docs/js/model.js';
import { DEFAULTS } from '../../docs/js/store.js';
import { allPhrases } from '../../docs/js/phrases.js';
const RECORDED = new Set(allPhrases());

/** A whole workout on a fake clock. `person` answers questions and says "done". */
function rig(text, { settings = {}, sessions = [], answers = [], workSecs = 20 } = {}) {
  let t = 1e12, talkUntil = 0, turn = 0, cb = null, mode = null; const said = [], sleepers = [], beeps = [];
  const sleep = ms => new Promise(r => sleepers.push([t + ms, r]));
  const io = {
    now: () => t, wait: sleep, speaking: () => t < talkUntil, beep: k => beeps.push([t, k]), save: () => {}, change: () => {},
    hush: () => { turn++; talkUntil = 0; },
    say: async parts => { const p = parts.flat(3).filter(Boolean).map(String); if (!p.length) return true; said.push([t, p.join(' ')]); for (const x of p) assert.ok(RECORDED.has(x) || RECORDED.has(x + '.') , `not recorded: ${x}`); const m = ++turn; talkUntil = t + p.length * 700; await sleep(p.length * 700); return m === turn; },
    listen: (m, f) => { mode = m; cb = f; return true; }, unlisten: () => { cb = null; mode = null; },
  };
  const box = {}; box.s = new Session({ workout: parseWorkoutText(text)[0], settings: { ...DEFAULTS, ...settings }, sessions, io });
  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  const run = async (until, max = 7200) => {
    const end = t + max * 1000; let lastAnswer = 0;
    while (t < end && !until()) {
      t += 100; for (const x of sleepers.splice(0)) x[0] <= t ? x[1]() : sleepers.push(x); await flush();
      box.s.tick(); await flush();
      if (t >= talkUntil && cb && !box.s.s.paused) {
        if (mode === 'answer' && box.s.ask?.listening && t - lastAnswer > 1500) { lastAnswer = t; const a = answers.length ? answers.shift() : 'same'; if (a) cb({ text: a, final: true }); await flush(); }
        else if (mode === 'work' && box.s.step?.kind === 'reps' && box.s.phase === 'work' && box.s.elapsed() > workSecs) { cb({ text: 'done', final: false }); await flush(); }
      }
    }
    assert.ok(until(), `stuck in ${box.s.phase} at step ${box.s.s.i} after ${max}s`);
  };
  return Object.assign(box, { said, beeps, run, say: async (text, final = true) => { cb?.({ text, final }); await flush(); }, mode: () => mode, now: () => t, jump: ms => { t += ms; } });
}
const lines = r => r.said.map(x => x[1]);
const done = r => () => r.s.phase === 'done';

test('straight sets, all by voice', async () => {
  const r = rig('Goblet squat 3x10 @ 40, rest 60s\nPlank 2x30s, rest 30s', { answers: ['forty for ten', 'forty five for nine', 'same'] }); r.s.begin(); await r.run(done(r));
  assert.deepEqual(r.s.s.logs.map(l => l.kind === 'time' ? l.secs : [l.weight, l.reps]), [[40, 10], [45, 9], [45, 10], 30, 30]);
  const L = lines(r); assert.match(L[0], /First up\. Goblet squat\. 3 sets of 10 Try 40 pounds/); assert.ok(L.some(x => x.startsWith('45 for 9'))); assert.match(L.at(-1), /Great job\. You finished 5 sets/);
  assert.equal(r.beeps.filter(b => b[1] === 'go').length, 5); assert.equal(r.beeps.filter(b => b[1] === 'tick').length >= 15, true);
});
test('rest keeps the time asked for', async () => {
  const r = rig('Goblet squat 2x10 @ 40, rest 60s'); r.s.begin(); await r.run(() => r.s.phase === 'rest' && r.s.s.i === 1); const a = r.now(); await r.run(() => r.s.phase === 'work'); assert.ok(Math.abs(r.now() - a - 60000) < 300);
});
test('superset order and rests', async () => {
  const r = rig('Superset, 2 rounds, rest 60s\n- Lateral raise 12\n- Dumbbell curl 10'); r.s.begin(); await r.run(done(r));
  assert.deepEqual(r.s.s.logs.map(l => l.name), ['Lateral raise', 'Dumbbell curl', 'Lateral raise', 'Dumbbell curl']); assert.ok(lines(r).some(x => /Superset\. 2 rounds Lateral raise/.test(x))); assert.ok(lines(r).some(x => x.includes('Last round.')));
});
test('no answer: asks again, then keeps the plan and moves on', async () => {
  const r = rig('Goblet squat 2x10 @ 40, rest 30s', { answers: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, 'fifty for five'] }); r.s.begin(); await r.run(() => r.s.phase === 'work' && r.s.s.i === 1);
  const l = r.s.s.logs[0]; assert.deepEqual([l.weight, l.reps, l.check], [40, 10, true]); assert.ok(lines(r).includes('Sorry, one more time?')); await r.run(done(r));
});
test('garbled answer is asked again', async () => { const r = rig('Goblet squat 1x10 @ 40', { answers: ['for', 'forty for eight'] }); r.s.begin(); await r.run(done(r)); assert.equal(r.s.s.logs[0].reps, 8); });
test('bodyweight asks only for reps', async () => { const r = rig('Push-up 1x15', { answers: ['twenty two'] }); r.s.begin(); await r.run(done(r)); assert.ok(lines(r).includes('How many reps?')); assert.deepEqual([r.s.s.logs[0].weight, r.s.s.logs[0].reps], [0, 22]); assert.ok(lines(r).some(x => x.startsWith('22 reps'))); });
test('commands: pause, resume, more rest, fix, skip', async () => {
  const r = rig('Goblet squat 3x10 @ 40, rest 90s', { answers: ['forty for ten', 'forty for nine'] }); r.s.begin(); await r.run(() => r.s.s.i === 1 && !r.s.ask && r.mode() === 'rest');
  await r.say('pause'); assert.ok(r.s.s.paused); const left = r.s.remaining(); r.jump(3e5); r.s.tick(); assert.equal(r.s.remaining(), left); await r.say('ready'); assert.equal(r.s.s.paused, null); assert.ok(Math.abs(r.s.remaining() - left) < .2);
  await r.say('more rest'); assert.ok(r.s.remaining() > left + 29);
  await r.say('fix that'); await r.run(() => !r.s.ask && r.mode() === 'rest'); assert.equal(r.s.s.logs[0].reps, 9);
  await r.say('ready'); await r.run(() => r.s.phase === 'work', 5); await r.say('skip'); assert.equal(r.s.s.i, 2); assert.equal(r.s.s.logs.length, 1); await r.run(done(r));
});
test('phone locked during a timed set pauses it', async () => {
  const r = rig('Plank 1x60s'); r.s.begin(); await r.run(() => r.s.phase === 'work' && r.s.elapsed() > 20); r.jump(60000); r.s.tick(); assert.ok(r.s.s.paused); assert.ok(r.s.elapsed() < 21); r.s.resume(); await r.run(done(r)); assert.equal(r.s.s.logs[0].secs, 60);
});
test('phone locked through a rest waits for you', async () => { const r = rig('Goblet squat 2x10 @ 40, rest 60s'); r.s.begin(); await r.run(() => r.s.phase === 'rest' && r.s.s.i === 1 && !r.s.ask); r.jump(200000); r.s.tick(); assert.ok(r.s.s.paused); r.s.resume(); await r.run(done(r)); assert.equal(r.s.s.logs.length, 2); });
test('counting reps out loud ends the set by itself', async () => { const r = rig('Goblet squat 1x8 @ 40', { settings: { pace: 3 }, workSecs: 999 }); r.s.begin(); await r.run(done(r)); const L = lines(r); for (const n of ['1', '4', '7']) assert.ok(L.includes(n)); assert.equal(r.s.s.logs.length, 1); });
test('tap logging never asks', async () => {
  const r = rig('Goblet squat 2x10 @ 40, rest 30s', { settings: { logging: 'tap' } }); r.s.begin(); await r.run(() => r.s.phase === 'work'); r.s.endWork(true); assert.equal(r.s.ask, null); r.s.editLog(r.s.lastLog(), { weight: 50, reps: 7 }); assert.equal(r.s.step.weight, 50); await r.run(() => r.s.phase === 'work'); r.s.endWork(true); await r.run(done(r));
  assert.deepEqual(r.s.s.logs.map(l => [l.weight, l.reps, !!l.check]), [[50, 7, false], [50, 10, false]]); assert.ok(!lines(r).some(x => /reps\?/.test(x)));
});
test('records and suggestion against history', async () => {
  const old = [{ id: 'a', start: 1, sets: [1, 2, 3].map(() => ({ name: 'Goblet squat', kind: 'reps', load: 'one', weight: 40, reps: 10 })) }];
  const r = rig('Goblet squat 2x10', { sessions: old, answers: ['same', 'forty five for ten'] }); r.s.begin(); await r.run(done(r)); const L = lines(r);
  assert.match(L[0], /Last time you did 40 for 10 Try 45 pounds/); assert.equal(r.s.s.logs[0].pr, 'weight'); assert.equal(r.s.s.logs[1].pr, null); assert.match(L.at(-1), /1 new record/);
});
test('first time doing an exercise is not a record', async () => { const r = rig('Goblet squat 2x10 @ 40', { answers: ['forty for ten', 'fifty for ten'] }); r.s.begin(); await r.run(done(r)); assert.deepEqual(r.s.s.logs.map(l => l.pr), [null, null]); });
test('per side timed set switches once', async () => { const r = rig('Side plank 1x30s each side'); r.s.begin(); await r.run(done(r)); assert.equal(lines(r).filter(x => x === 'Switch sides.').length, 1); assert.equal(r.s.s.logs[0].secs, 30); });
test('swap, add set, skip exercise, stop early', async () => {
  const r = rig('Goblet squat 3x10 @ 40, rest 30s\nPush-up 2x10\nPlank 2x30s'); r.s.begin(); await r.run(() => r.s.s.i === 1 && !r.s.ask); r.s.swap({ name: 'Dumbbell squat', kind: 'reps', load: 'pair' }); assert.equal(r.s.step.name, 'Dumbbell squat'); r.s.addSet(); assert.equal(r.s.s.steps.filter(x => x.key === '0.0').length, 4);
  r.s.skipExercise(); assert.equal(r.s.step.name, 'Push-up'); await r.run(() => r.s.s.i === 2 && !r.s.ask); r.s.stop(); assert.equal(r.s.phase, 'done'); assert.equal(r.s.result().sets.length, 2);
});
test('stopping during the question still saves the set', async () => { const r = rig('Goblet squat 3x10 @ 40', { answers: [null, null] }); r.s.begin(); await r.run(() => r.s.ask); r.s.stop(); assert.equal(r.s.phase, 'done'); assert.equal(r.s.result().sets.length, 1); });
test('picks up where it left off after a restart', async () => {
  const r = rig('Goblet squat 3x10 @ 40, rest 30s'); r.s.begin(); await r.run(() => r.s.s.i === 1 && !r.s.ask); const saved = structuredClone(r.s.s);
  const s2 = new Session({ settings: DEFAULTS, sessions: [], io: r.s.io, saved }); r.s = s2; s2.resumeSaved(); assert.ok(s2.s.paused); s2.resume(); await r.run(() => s2.phase === 'done'); assert.equal(s2.s.logs.length, 3);
});
test('every starter can be finished by voice', async () => { const { STARTERS } = await import('../../docs/js/starters.js'); const { toText, expand } = await import('../../docs/js/model.js'); for (const w of STARTERS) { const r = rig(toText(w)); r.s.begin(); await r.run(done(r)); assert.equal(r.s.s.logs.length, expand(w).length, w.name); } });
test('lost weight: asks only for the weight', async () => { const r = rig('Goblet squat 1x10 @ 20', { answers: ['for twelve', 'twenty five'] }); r.s.begin(); await r.run(done(r)); assert.ok(lines(r).includes('What weight?')); assert.deepEqual([r.s.s.logs[0].weight, r.s.s.logs[0].reps, r.s.s.logs[0].check], [25, 12, false]); });
test('unlikely number: asks again, then takes the correction', async () => { const r = rig('Goblet squat 1x8 @ 50', { answers: ['one eighteen for eight', 'fifty for eight'] }); r.s.begin(); await r.run(done(r)); assert.ok(lines(r).includes('Sorry, one more time?')); assert.equal(r.s.s.logs[0].weight, 50); });
test('unlikely but true: believed when repeated', async () => { const r = rig('Goblet squat 1x8 @ 20', { answers: ['sixty for eight', 'sixty for eight'] }); r.s.begin(); await r.run(done(r)); assert.deepEqual([r.s.s.logs[0].weight, r.s.s.logs[0].check], [60, false]); });
test('changing rest during a workout', async () => {
  const r = rig('Goblet squat 3x10 @ 40, rest 60s\nPush-up 2x10, rest 30s'); r.s.begin(); await r.run(() => r.s.s.i === 1 && !r.s.ask); const a = r.s.s.at; r.s.setRest('0.0', 100); await r.run(() => r.s.phase === 'work'); assert.ok(Math.abs(r.now() - a - 100000) < 300);
  assert.deepEqual(r.s.s.steps.map(x => x.rest), [100, 100, 100, 30, 30]); await r.run(() => r.s.s.i === 2 && !r.s.ask); r.s.setRest('0.0', 5); assert.ok(r.s.remaining() <= 5); await r.run(done(r));
});
test('set numbers, and fixing an older set', async () => {
  const r = rig('Goblet squat 3x10 @ 40, rest 30s', { settings: { logging: 'tap' } }); r.s.begin(); await r.run(() => r.s.phase === 'work'); r.s.endWork(true); await r.run(() => r.s.phase === 'work'); r.s.endWork(true);
  const [a, b] = r.s.s.logs; assert.deepEqual([r.s.setNumber(a), r.s.setNumber(b)], [{ n: 1, of: 3 }, { n: 2, of: 3 }]);
  r.s.editLog(b, { weight: 45 }); r.s.editLog(a, { weight: 35 }); assert.equal(r.s.step.weight, 45); r.s.addSet(); assert.equal(r.s.setNumber(a).of, 4);
});
test('warm-ups by voice: announced, not asked about, no effect on the working weight', async () => {
  const r = rig('Goblet squat 2x10 @ 50, rest 30s\nWarm-up 10 @ 20, 6 @ 35', { answers: ['fifty for ten', 'fifty for nine'] }); r.s.begin(); await r.run(done(r));
  const t = lines(r).join(' | '); assert.match(t, /Goblet squat\. 2 warm-up sets 20 pounds for 10/); assert.match(t, /Rest\. Warm-up set 2\. 35 pounds for 6/); assert.match(t, /Now your working sets\. Goblet squat\. 2 sets/); assert.match(t, /You finished 2 sets/);
  assert.equal(lines(r).filter(x => x === 'Weight and reps?').length, 2); assert.deepEqual(r.s.result().sets.map(x => [x.weight, x.reps, !!x.warm]), [[20, 10, true], [35, 6, true], [50, 10, false], [50, 9, false]]);
});
test('warm-ups: blank weight, rest, set numbers, swap', async () => {
  const r = rig('Goblet squat 2x10 @ 50, rest 60s\nWarm-up 10, 8\nPush-up 2x10', { settings: { logging: 'tap' } }); assert.deepEqual(r.s.s.steps.slice(0, 2).map(x => x.weight), [25, 30]);
  r.s.begin(); await r.run(() => r.s.phase === 'work'); r.s.endWork(true); assert.deepEqual(r.s.setNumber(r.s.lastLog()), { n: 1, of: 2 }); r.s.setRest('0.0', 20, true); assert.deepEqual(r.s.s.steps.map(x => x.rest).slice(0, 4), [20, 20, 60, 60]);
  r.s.editLog(r.s.lastLog(), { weight: 15 }); assert.equal(r.s.s.steps[1].weight, 30); r.s.addSet(); assert.equal(r.s.s.steps.filter(x => x.key === '0.0' && !x.warm).length, 3); r.s.swap({ name: 'Hip thrust', kind: 'reps', load: 'one' }); assert.ok(!r.s.step.warm);
});
test('a note is read out once, when the exercise comes up', async () => {
  const r = rig('Goblet squat 2x10 @ 50, rest 30s\nWarm-up 10 @ 20', { settings: { logging: 'tap' } }), said = []; r.s.noteFor = n => n === 'Goblet squat' ? 'Heels on the plate' : ''; r.s.io.say = async p => { said.push(p.flat(3).join(' ')); return true; };
  r.s.begin(); for (let i = 0; i < 3; i++) { await r.run(() => r.s.phase === 'work'); r.s.endWork(true); } assert.equal(said.join(' ').match(/Your note\. Heels on the plate/g).length, 1);
});
