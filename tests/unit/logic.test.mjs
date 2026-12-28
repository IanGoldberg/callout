import test from 'node:test'; import assert from 'node:assert/strict';
import { parseResult, parseCommand, tokenize } from '../../docs/js/speech.js';
import { parseWorkoutText, expand, toText, cleanWorkout, describe } from '../../docs/js/model.js';
import { suggest, recordFor, bests, progress, week } from '../../docs/js/stats.js';
import { STARTERS } from '../../docs/js/starters.js';
import { findExercise, EXERCISES, searchExercises } from '../../docs/js/library.js';
import { num, dur, allPhrases } from '../../docs/js/phrases.js';

const c = { weight: 35, reps: 10 };
for (const [said, w, r, ctx] of [
  ['thirty five for ten', 35, 10], ['one thirty five for eight', 135, 8], ['a hundred and five for six', 105, 6], ['one hundred for five', 100, 5],
  ['one oh five for five', 105, 5], ['two twenty five for three', 225, 3], ['twenty seven and a half for nine', 27.5, 9], ['twenty seven point five for nine', 27.5, 9],
  ['ten reps at fifty', 10 && 50, 10], ['ten reps fifty pounds', 50, 10], ['fifty pounds ten reps', 50, 10], ['eight at forty', 40, 8],
  ['same', 35, 10], ['same for eight', 35, 8], ['same weight eight reps', 35, 8], ['twelve', 35, 12], ['twelve reps', 35, 12], ['forty pounds', 40, 10], ['forty', 40, 10],
  ['thirty five four ten', 35, 10], ['thirty five ten', 35, 10], ['ten by five', 10, 5], ['twenty five', 0, 25, { weight: 0, reps: 20, noWeight: true }], ['fifty', 0, 50, { reps: 10, noWeight: true }],
  ['bodyweight for twelve', 0, 12], ['35 for 10', 35, 10], ['eight thirty five', 8, 35], ['zero', 35, 0], ['twenty for twenty', 20, 20], ['one ten for six', 110, 6],
]) test(`heard "${said}"`, () => assert.deepEqual(parseResult(said, ctx || c), { weight: w, reps: r }));
test('nothing usable', () => { assert.equal(parseResult('for', c), null); assert.equal(parseResult('', c), null); });
test('commands', () => { for (const [s, k] of [["i'm done", 'done'], ['more rest', 'morerest'], ['skip rest', 'skip'], ['ready', 'go'], ['fix that', 'fix'], ['pause', 'pause'], ['thirty', null]]) assert.equal(parseCommand(s), k); });

const one = l => { const w = parseWorkoutText(l); assert.equal(w.length, 1, l); return w[0].blocks[0]; };
for (const [line, name, rounds, target, extra] of [
  ['Bench press 4x8 @ 135, rest 90s', 'Dumbbell bench press', 4, 8, { weight: 135, rest: 90 }],
  ['3 x 10-12 goblet squat 40lb', 'Goblet squat', 3, 10, { hi: 12, weight: 40 }],
  ['Plank 3x45s', 'Plank', 3, 45, { kind: 'time' }], ['Plank 3 x 1 min', 'Plank', 3, 60, { kind: 'time' }], ['Plank - 3 sets of 45 seconds', 'Plank', 3, 45, { kind: 'time' }],
  ['4 sets of 8 bench press', 'Dumbbell bench press', 4, 8], ['Bench press: 4 sets, 8 reps, 135 lbs', 'Dumbbell bench press', 4, 8, { weight: 135 }],
  ['1. DB Row 3x10 each side', 'Dumbbell row', 3, 10, { perSide: true }], ['- Curls 3×12 @25', 'Dumbbell curl', 3, 12, { weight: 25 }], ['Bulgarian split squats 3x8/leg', 'Bulgarian split squat', 3, 8, { perSide: true }],
  ['Squat 3x12,10,8', 'Dumbbell squat', 3, [12, 10, 8]], ['Pushups 20 reps', 'Push-up', 3, 20], ['RDL 3x8 rest 2 min', 'Romanian deadlift', 3, 8, { rest: 120 }], ['Zottman curl 3x10 20 lbs', 'Zottman curl', 3, 10, { weight: 20 }],
  ['Kettlebell swings 5 x 15 (24kg)', 'Kettlebell swing', 5, 15, { weight: 53 }], ['Lateral raise 15 reps x 3 sets', 'Lateral raise', 3, 15], ['Hammer curls - 3 x 10 - 60 sec rest', 'Hammer curl', 3, 10, { rest: 60 }],
  ['A1. Bench press 3x8', 'Dumbbell bench press', 3, 8], ['3x10 Lunges per leg', 'Reverse lunge', 3, 10, { perSide: true }], ['Overhead press 3 sets x 8 reps', 'Overhead press', 3, 8], ['Side plank 3x30s each side, 30s rest', 'Side plank', 3, 30, { perSide: true, rest: 30 }],
]) test(`paste "${line}"`, () => { const b = one(line), i = b.items[0]; assert.equal(i.name, name); assert.equal(b.rounds, rounds); assert.deepEqual(i.target, target); for (const [k, v] of Object.entries(extra || {})) assert.equal(k === 'rest' ? b.rest : i[k], v, k); });

test('paste a full program', () => {
  const ws = parseWorkoutText(`Push Day\n\nBench press 4x8 @ 50\nrest 2 min\n\nSuperset, 3 rounds, rest 60s\n- Lateral raise 12\n- Curl + Skull crusher 10 reps\n\nPull Day:\nA1. Row 3x10\nA2. Rear delt fly 3x12\nB1. Shrugs 3x15\nPushups\n4 rounds:\nBurpees 10\nPlank 30s`);
  assert.deepEqual(ws.map(w => w.name), ['Push Day', 'Pull Day']);
  assert.equal(ws[0].blocks[0].rest, 120); assert.deepEqual(ws[0].blocks[1].items.map(i => i.name), ['Lateral raise', 'Dumbbell curl', 'Skull crusher']); assert.equal(ws[0].blocks[1].items[0].target, 12);
  assert.deepEqual(ws[1].blocks.map(b => b.items.length), [2, 1, 1, 2]); assert.equal(ws[1].blocks[3].rounds, 4);
});
test('nonsense gives nothing', () => { assert.equal(parseWorkoutText('hello there').length, 0); assert.equal(parseWorkoutText('').length, 0); });
test('starters are complete, known and recorded', () => {
  assert.equal(STARTERS.length, 9); const said = new Set(allPhrases());
  for (const w of STARTERS) { assert.ok(w.note, w.name); for (const b of w.blocks) for (const i of b.items) { assert.ok(findExercise(i.name), i.name); assert.ok(said.has(`${i.name}.`)); } }
  assert.equal(STARTERS[0].blocks.length, 5); assert.equal(STARTERS[7].blocks[0].items[0].kind, 'time');
});
test('text round trip', () => { for (const w of STARTERS) { const b = parseWorkoutText(toText(w))[0]; assert.deepEqual(b.blocks, w.blocks, w.name); } });
test('expand supersets', () => { const s = expand(STARTERS[0]).filter(x => x.group === 2); assert.deepEqual(s.slice(0, 2).map(x => [x.name, x.rest]), [['Lateral raise', 10], ['Dumbbell curl', 60]]); assert.equal(s.length, 6); });
test('clean rejects junk', () => { assert.equal(cleanWorkout({ blocks: [{ items: [{}] }] }), null); const w = cleanWorkout({ blocks: [{ rounds: 9999, rest: -4, items: [{ name: 'x', target: 'q', weight: 1e9 }] }] }); assert.deepEqual([w.blocks[0].rounds, w.blocks[0].rest, w.blocks[0].items[0].target, w.blocks[0].items[0].weight], [20, 0, 10, undefined]); });
test('no two exercises share an alias', () => { const m = new Map(); for (const e of EXERCISES) for (const a of [e.name, ...e.aliases]) { const k = a.toLowerCase(); assert.ok(!m.has(k) || m.get(k) === e.id, `${k}: ${m.get(k)} / ${e.id}`); m.set(k, e.id); } });
test('search puts what you own first', () => { assert.equal(searchExercises('swing', ['db'])[0].name.includes('swing'), true); assert.equal(searchExercises('press', ['kb'])[0].equip.includes('kb'), true); });

const S = (start, ...sets) => ({ id: String(start), start, sets: sets.map(([weight, reps]) => ({ name: 'Goblet squat', kind: 'reps', weight, reps, load: 'one' })) });
const st = { name: 'Goblet squat', kind: 'reps', target: 8, hi: 10, rounds: 3, load: 'one' };
test('suggest', () => {
  assert.equal(suggest([], st), null);
  assert.deepEqual(suggest([S(1, [40, 10], [40, 10], [40, 10])], st), { weight: 45, why: 'up' });
  assert.deepEqual(suggest([S(1, [40, 10], [40, 9], [40, 8])], st), { weight: 40, why: 'same' });
  assert.deepEqual(suggest([S(1, [50, 5], [50, 4], [50, 4]), S(2, [50, 5], [50, 5], [50, 4])], st), { weight: 45, why: 'down' });
});
test('records', () => {
  const b = bests([S(1, [40, 10])], 'goblet squat'); const r = (weight, reps) => recordFor(b, { kind: 'reps', weight, reps });
  assert.equal(r(45, 5), 'weight'); assert.equal(r(40, 12), 'e1rm'); assert.equal(r(40, 10), null); assert.equal(r(45, 0), null); assert.equal(recordFor(bests([], 'x'), { kind: 'reps', weight: 40, reps: 1 }), null);
});
test('progress and week', () => { const p = progress([S(2, [45, 8]), S(1, [40, 10], [40, 8])], 'Goblet squat'); assert.equal(p.metric, 'e1rm'); assert.deepEqual(p.points.map(x => x.top.weight), [40, 45]); assert.equal(week([], Date.now()).filter(d => d.today).length, 1); });
test('numbers are all recorded', () => { const said = new Set(allPhrases()); for (let n = 0; n < 999; n += .5) for (const p of num(n)) assert.ok(said.has(p), `${n}: ${p}`); for (let s = 5; s <= 900; s++) for (const p of dur(s)) assert.ok(said.has(p), `${s}s: ${p}`); });
import { judge, answerGrammar, parseWeight, spell } from '../../docs/js/speech.js';
import { withRest } from '../../docs/js/model.js';
const J = (t, ctx, before) => judge(t, null, ctx, before);
test('Ian\'s first voice check: nothing wrong is saved', () => {
  const at = (weight, reps) => ({ weight, reps });
  for (const [heard, w, r] of [['for twelve', 20, 12], ['eighty for eight', 25, 8], ['twenty seven one nine for nine', 25, 9], ['two reps', 25, 15], ['one eighteen one for six', 40, 6], ['a half for fifteen', 12.5, 15], ['pounds for eight reps', 60, 8], ['one and a half for fifteen', 12.5, 15], ['one eighteen for six', 100, 6]])
    assert.equal(J(heard, at(w, r)).ok, false, heard);
  for (const [heard, w, r] of [['thirty five for ten', 35, 10], ['forty two and a half for six', 40, 8], ['same', 25, 10], ['fifty three for eight', 44, 8], ['one hundred for five', 95, 5], ['twelve', 35, 10]]) assert.equal(J(heard, at(w, r)).ok, true, heard);
  assert.equal(J('for twelve', at(20, 12)).need, 'weight');
});
test('an unlikely answer is believed the second time', () => { const c = { weight: 25, reps: 10 }, a = J('eighty for eight', c); assert.equal(J('eighty for eight', c, a.result).ok, true); });
test('a word it was not sure about is asked again', () => assert.equal(judge('thirty for ten', [{ word: 'thirty', conf: .4 }, { word: 'for', conf: 1 }, { word: 'ten', conf: 1 }], { weight: 30, reps: 10 }).ok, false));
test('what weight', () => { assert.equal(parseWeight('twenty'), 20); assert.equal(parseWeight('twenty seven and a half pounds'), 27.5); assert.equal(parseWeight('same', { weight: 30 }), 30); assert.equal(parseWeight('ten reps'), null); });
test('every weight it listens for reads back as itself', () => { for (let n = 1; n <= 300; n += .5) assert.equal(tokenize(spell(n))[0].n, n, spell(n)); assert.ok(answerGrammar({ weight: 27.5, reps: 9 }).includes('twenty seven and a half for nine')); });
test('rest for each exercise in a group', () => {
  const w = parseWorkoutText('Superset, 2 rounds, rest 60s\n- Lateral raise 12, rest 20s\n- Dumbbell curl 10')[0]; assert.deepEqual(expand(w).map(s => s.rest), [20, 60, 20, 60].map((x, i) => i % 2 ? w.blocks[0].rest : 20)); assert.equal(w.blocks[0].rest, 60);
  const t = parseWorkoutText('A1. Row 3x10 rest 15s\nA2. Rear delt fly 3x12 rest 75s')[0].blocks[0]; assert.deepEqual([t.items[0].rest, t.rest, t.items[1].rest], [15, 75, undefined]);
  const x = withRest(w, '0.0', 45); assert.deepEqual(expand(x).slice(0, 2).map(s => s.rest), [45, 60]); assert.equal(withRest(w, '0.1', 90).blocks[0].rest, 90); assert.deepEqual(parseWorkoutText(toText(x))[0].blocks, x.blocks);
});
import { months } from '../../docs/js/calendar.js';
import { suggest as sug, progress as prog, bests as bst, volume as vol } from '../../docs/js/stats.js';
test('warm-up sets: order, text and back, and they never count', () => {
  const w = parseWorkoutText('Goblet squat 3x10 @ 50, rest 90s\nWarm-up: 10 @ 20 lb, 6 reps @ 35, rest 30s\nSuperset, 2 rounds, rest 60s\n- Lateral raise 12\n  Warm-up 12 @ 5\n- Push-up 10')[0];
  assert.deepEqual(w.blocks[0].items[0].warm, [{ weight: 20, target: 10 }, { weight: 35, target: 6 }]);
  assert.deepEqual(expand(w).map(s => [s.name[0], !!s.warm, s.target, s.rest]), [['G', true, 10, 30], ['G', true, 6, 30], ['G', false, 10, 90], ['G', false, 10, 90], ['G', false, 10, 90], ['L', true, 12, 45], ['L', false, 12, 10], ['P', false, 10, 60], ['L', false, 12, 10], ['P', false, 10, 60]]);
  assert.deepEqual(parseWorkoutText(toText(w))[0].blocks, w.blocks);
  const set = (weight, reps, warm) => ({ name: 'Goblet squat', kind: 'reps', weight, reps, secs: 0, load: 'one', ...(warm ? { warm } : {}) });
  const ss = [{ id: 'a', start: 1, sets: [set(90, 20, true), set(50, 10), set(50, 10)] }, { id: 'b', start: 2, sets: [set(90, 20, true)] }];
  assert.equal(bst(ss, 'Goblet squat').weight, 50); assert.equal(prog(ss, 'Goblet squat').points.length, 1); assert.equal(sug(ss, { name: 'Goblet squat', kind: 'reps', target: 10, rounds: 2 }).weight, 55); assert.equal(vol(ss[0].sets), 1000);
});
test('calendar goes back to the very first workout', () => {
  const at = (y, m, d, id) => ({ id, name: 'Push', start: new Date(y, m, d, 23, 30).getTime(), sets: [] }), now = new Date(2026, 11, 28, 9).getTime();
  const m = months([at(2024, 1, 29, 'a'), at(2026, 11, 28, 'b'), at(2026, 11, 28, 'c')], now);
  assert.equal(m.length, 35); assert.equal(m[0].name, 'December 2026'); assert.equal(m[0].blanks, 1); assert.equal(m[0].days[27].sessions.length, 2); assert.ok(m[0].days[27].today && m[0].days[28].future); const f = m.at(-1); assert.equal(f.name, 'February 2024'); assert.equal(f.days.length, 29); assert.equal(f.days[28].sessions[0].id, 'a');
  assert.equal(months([], now).length, 1);
});
import { guessExercise, EXERCISES as EX } from '../../docs/js/library.js';
test('typos in pasted names', () => {
  for (const [t, n] of [['bnech press', 'Dumbbell bench press'], ['incline dumbel press', 'Incline dumbbell press'], ['Goblet sqaut', 'Goblet squat'], ['gobet squats', 'Goblet squat'], ['Lateral rasies', 'Lateral raise'], ['romanain deadlift', 'Romanian deadlift'], ['hip trust', 'Hip thrust'], ['DB bech press', 'Dumbbell bench press']]) assert.equal(guessExercise(t)?.name, n, t);
  for (const t of ['Zottman curl', 'Hack squat', 'Leg press', 'Cable fly', 'Band row', 'Preacher curl', 'Landmine press', 'Box jump', 'Sled push', 'Battle ropes', 'Pec deck', 'Lat pulldown', 'Wall sit', 'Bear crawl', 'Leg extension', 'Chest dip', 'Tricep dip', 'Good girl', 'Full body', 'Wrist curl', 'Face pull', 'Pistol squat', 'Sissy squat', 'Nordic curl', 'Farmers walk']) { const g = guessExercise(t); assert.equal(g, null, `${t} became ${g?.name}`); }
  for (const e of EX) assert.equal(guessExercise(e.name), null);
});
test('bare weights in pasted text', () => {
  const i = t => { const b = parseWorkoutText(t)[0].blocks[0]; return [b.items[0].name, b.rounds, b.items[0].target, b.items[0].hi, b.items[0].weight, b.rest]; };
  assert.deepEqual(i('DB bench press - 3 x 10-12 - 50'), ['Dumbbell bench press', 3, 10, 12, 50, 90]); assert.deepEqual(i('Goblet squat 3x10 - 50'), ['Goblet squat', 3, 10, undefined, 50, 90]); assert.deepEqual(i('Goblet squat 3x10, 45, rest 60s'), ['Goblet squat', 3, 10, undefined, 45, 60]);
  assert.deepEqual(i('Goblet squat 3 x 8 - 12'), ['Goblet squat', 3, 8, 12, undefined, 90]); assert.deepEqual(i('Goblet squat 3x12,10,8').slice(0, 5), ['Goblet squat', 3, [12, 10, 8], undefined, undefined]); assert.deepEqual(i('Goblet squat 4 sets of 8 - 37.5'), ['Goblet squat', 4, 8, undefined, 37.5, 90]);
  assert.equal(parseWorkoutText('Push\nbnech press 3x8')[0].blocks[0].items[0].typed, 'Bnech press');
});
import { lookOf, ICONS } from '../../docs/js/look.js';
test('workout icons: from the name, from the exercises, or picked', () => {
  const w = (name, ex = 'Plank 3x30s') => parseWorkoutText(`${name}\n${ex}`)[0], icon = x => lookOf(x).icon;
  assert.deepEqual(['Push day', 'Pull', 'Leg day', 'Arms', 'Kettlebell fun', 'Monday'].map(n => icon(w(n))), ['push', 'pull', 'legs', 'arms', 'kb', 'core']);
  assert.equal(icon(w('Push and pull', 'Goblet squat 3x10')), 'legs'); assert.equal(icon({ ...w('Push'), icon: 'trophy' }), 'trophy'); assert.equal(icon({ ...w('Push'), icon: 'constructor' }), 'push');
  assert.equal(cleanWorkout({ ...w('Push'), icon: 'crown' }).icon, 'crown'); assert.equal(cleanWorkout({ ...w('Push'), icon: '<b>' }).icon, undefined);
});
