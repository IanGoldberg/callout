import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { setFoods, list, searchFoods, sayFor, toGrams } from '../../docs/js/foods.js';
import { vocabulary, understand, Listener, grammar } from '../../docs/js/kitchen.js';
import { makeItem, measures, amountText, total, perServing, suggestGoals, proteinStreak, recent, dayKey, dayStart, shiftDay, cleanFood, cleanItem, cleanMeal } from '../../docs/js/nutrition.js';
import { fromPackage, plainCode } from '../../docs/js/scan.js';
import { months } from '../../docs/js/calendar.js';
setFoods(JSON.parse(fs.readFileSync(new URL('../../docs/data/foods.json', import.meta.url))));
const food = n => list.names.get(n), vocab = vocabulary([], list.names);
const words = t => t.split(' ').map((word, i) => ({ word, start: i * 0.3, end: i * 0.3 + 0.28, conf: 1 }));
const hears = (t, l = new Listener(vocab), tuned = t) => l.hear(words(t), words(tuned)).map(e => `${e.type} ${e.amount ?? ''}${e.unit ?? ''} ${e.name ?? ''}`.trim());

test('kitchen talk becomes ingredients', () => {
  for (const [said, want] of [['two hundred grams of chicken breast', 'add 200g chicken breast'], ['chicken breast two hundred grams', 'add 200g chicken breast'], ['one fifty grams of rice', 'add 150g rice'], ['two tablespoons of olive oil', 'add 2tbsp olive oil'], ['half a cup of milk', 'add 0.5cup milk'], ['one and a half cups of flour', 'add 1.5cup flour'], ['okay so eighty five grams of onion going in', 'add 85g onion'], ['two cloves of garlic', 'add 2clove garlic']]) assert.deepEqual(hears(said), [want], said);
  assert.match(hears('three eggs')[0], /^add 3(each)? egg/);
});
test('small talk is left alone', () => {
  for (const t of ['did you see the game last night', 'she lost twenty pounds this year', 'it says bake at four hundred degrees for half an hour', 'how many grams of protein are in chicken', 'we need milk eggs and bread from the store', 'the rent went up a hundred and fifty bucks', 'i could eat an entire pound of bacon right now', 'can you grab two onions from the pantry for me', 'i used to hate mushrooms when i was a kid', 'be there in ten minutes']) assert.deepEqual(hears(t).filter(x => !/^(maybe|need)/.test(x)), [], t);
});
test('corrections, and a weight said before its food', () => {
  const l = new Listener(vocab);
  assert.deepEqual(hears('two hundred grams of rice', l), ['add 200g rice']); assert.match(hears('make that one hundred fifty grams', l)[0], /^amend 150g/); assert.deepEqual(hears('scratch that', l), ['undo']);
  assert.match(hears('two hundred grams', new Listener(vocab))[0], /^need 200g/);
});
test('your own ingredients are heard by the name you gave them', () => {
  const sauce = { key: 'm1', name: 'Marinara', kcal: 50, p: 1, c: 8, f: 1, portions: [] }, v = vocabulary([{ food: sauce, say: ['red sauce'] }], list.names), e = new Listener(v).hear(words('ninety grams of red sauce'), words('ninety grams of red sauce'));
  assert.deepEqual([e[0].type, e[0].amount, e[0].food.key], ['add', 90, 'm1']); assert.ok(grammar(v).some(x => x.includes('red sauce'))); assert.ok(!grammar(v).some(x => /zucchinis|orzo/.test(x)));
});
test('typed sentences', () => { assert.deepEqual(understand('3 eggs', vocab).items.map(x => [x.amount, x.food.name]), [[3, 'Egg']]); });

test('every everyday food has sensible numbers, and raw or dry weights say so', () => {
  assert.ok(list.common.length > 250); for (const f of list.common) { assert.ok(f.kcal >= 0 && f.kcal <= 902 && f.p + f.c + f.f <= 102, f.name); assert.ok(f.kcal < 20 || Math.abs(f.p * 4 + f.c * 4 + f.f * 9 - f.kcal) < Math.max(75, f.kcal * 0.4) || /cinnamon|chili powder|wine|beer|vodka|vinegar|extract|cocoa|yeast|liquor|rum|whiskey|soy sauce/i.test(f.names.join()), `${f.name} ${f.kcal} vs ${f.p}/${f.c}/${f.f}`); }
  assert.equal(food('rice').name, 'Rice (dry)'); assert.equal(food('chicken breast').name, 'Chicken breast (raw)'); assert.equal(food('onion').name, 'Onion'); assert.equal(food('rice').cooked, food('cooked rice')); assert.ok(food('rice').kcal > 2.5 * food('cooked rice').kcal);
});
test('search finds the plain food first', () => { for (const [q, n] of [['egg', 'Egg'], ['chicken breast', 'Chicken breast (raw)'], ['banana', 'Banana'], ['olive oil', 'Olive oil'], ['cooked rice', 'Cooked rice']]) assert.equal(searchFoods(q)[0].name, n); assert.equal(searchFoods('zzzz').length, 0); assert.equal(searchFoods('egg b', [{ key: 'm', name: 'Egg bites', kcal: 1, p: 0, c: 0, f: 0 }])[0].key, 'm'); });
test('amounts', () => {
  assert.equal(toGrams(food('egg'), 2, 'each'), 100); assert.ok(Math.abs(toGrams(food('olive oil'), 1, 'tbsp') - 13.5) < 0.6); assert.equal(toGrams(food('rice'), 1, 'lb'), 453.6);
  const x = makeItem(food('chicken breast'), 200, 'g'); assert.equal(Math.round(x.kcal), Math.round(food('chicken breast').kcal * 2)); assert.equal(makeItem({ name: 'x', kcal: 1, p: 0, c: 0, f: 0, portions: [] }, 1, 'cup'), null);
  assert.deepEqual([amountText({ amount: 1.5, unit: 'cup' }), amountText({ amount: 3, unit: 'each' }), amountText({ amount: 200, unit: 'g' }), amountText({ amount: 1, unit: 'serving' })], ['1½ cups', '3', '200 g', '1 serving']);
  for (const f of list.common) assert.ok(measures(f).length, f.name);
});
test('goals, streaks and averages', () => {
  const g = suggestGoals({ sex: 'm', age: 32, inches: 70, lb: 180, activity: 1.45, aim: 'keep' }); assert.deepEqual([g.kcal, g.p], [2550, 145]); assert.ok(Math.abs(g.p * 4 + g.c * 4 + g.f * 9 - g.kcal) < 40);
  assert.ok(suggestGoals({ sex: 'f', age: 70, inches: 58, lb: 90, activity: 1.3, aim: 'lose' }).kcal >= 1300);
  const now = new Date(2026, 2, 10, 15).getTime(), t = dayKey(now), at = (n, p) => ({ at: dayStart(shiftDay(t, -n)) + 36e5, kcal: 2000, p, c: 0, f: 0 }); // crosses the March clock change
  const log = [at(0, 50), at(1, 150), at(2, 75), at(2, 75), at(3, 150), at(5, 150), at(6, 150), at(7, 150), at(8, 150)];
  assert.deepEqual(proteinStreak(log, 150, now), { days: 3, best: 4, today: false }); assert.equal(proteinStreak([...log, at(0, 100)], 150, now).days, 4); assert.equal(proteinStreak(log, 0, now).days, 0);
  const r = recent(log, 7, now); assert.equal(r.days.length, 7); assert.equal(r.count, 5); assert.equal(Math.round(r.average.p), 150); assert.equal(recent([], 7, now).average, null);
});
test('packages from Open Food Facts', () => {
  const p = { product_name: 'Greek Yogurt', brands: 'Fage, Total', serving_quantity: 170, nutriments: { 'energy-kcal_100g': 57, proteins_100g: 10, carbohydrates_100g: 3, fat_100g: 0 } }, f = fromPackage('0012345678905', p);
  assert.deepEqual([f.name, f.barcode, f.kcal, f.p, f.portions], ['Fage Greek Yogurt', '12345678905', 57, 10, [['1 serving', 170]]]);
  assert.equal(fromPackage('1', { product_name: 'Fage yogurt', brands: 'Fage', nutriments: { energy_100g: 418.4 } }).name, 'Fage yogurt'); assert.equal(fromPackage('1', { product_name: 'X', nutriments: { energy_100g: 418.4 } }).kcal, 100);
  assert.equal(fromPackage('1', { product_name: 'X', nutriments: {} }), null); assert.equal(fromPackage('1', undefined), null); assert.equal(plainCode('0012345678905'), plainCode('012345678905'));
});
test('damaged saved data is dropped, good data survives', () => {
  assert.equal(cleanItem(null), null); assert.equal(cleanItem({ name: 3 }), null); assert.equal(cleanFood({}), null); assert.equal(cleanMeal({ name: 'x', items: [{}] }), null);
  const it = makeItem(food('egg'), 2, 'each'), m = cleanMeal({ id: 'a', name: 'Eggs', servings: 2, items: [it, { bad: 1 }] }); assert.deepEqual(m.items, [it]); assert.equal(Math.round(perServing(m).p), Math.round(total([it]).p / 2));
  const logged = cleanItem({ ...it, name: 'Meal', items: [it] }); assert.equal(logged.items.length, 1); assert.equal(cleanItem({ ...it, kcal: 'lots', p: -4 }).kcal, 0);
});
test('calendar shows days that only have food', () => { const now = new Date(2026, 5, 20).getTime(), m = months([], now, [{ at: new Date(2026, 3, 2, 9).getTime(), kcal: 1, p: 1, c: 0, f: 0 }]); const d = m.flatMap(x => x.days || []).filter(x => x.food); assert.equal(d.length, 1); assert.equal(d[0].n, 2); });
test('a short name to say for a package', () => { for (const [n, s] of [['Fage Total 0% Greek Yogurt', 'greek yogurt'], ['Kirkland Signature Organic Peanut Butter', 'peanut butter'], ['Zzyx 3000', '']]) assert.equal(sayFor(n), s); });
test('a saved food shows once in search', () => { const f = list.common.find(x => x.names[0] === 'banana'); assert.equal(searchFoods('banana', [{ ...f }]).filter(x => x.key === f.key).length, 1); });

test('goals keep their history, and days are scored by the goals of the time', async () => {
  const n = await import('../../docs/js/nutrition.js'), old = { kcal: 2000, p: 100, c: 0, f: 0 }, now = { kcal: 3000, p: 200, c: 0, f: 0 };
  let log = n.logGoals([], null, old, '2026-05-01'); assert.deepEqual(n.goalsOn(log, old, '2026-01-01').p, 100);
  log = n.logGoals([], old, now, '2026-05-01'); assert.equal(n.goalsOn(log, now, '2026-04-30').p, 100); assert.equal(n.goalsOn(log, now, '2026-05-01').p, 200);
  log = n.logGoals(log, now, { ...now, p: 150 }, '2026-05-01'); assert.equal(log.length, 2); assert.equal(n.goalsOn(log, now, '2026-06-01').p, 150); assert.equal(n.goalsOn([], now, '2026-01-01').p, 200); assert.equal(n.goalsOn([], null, '2026-01-01'), null);
  const s = (kcal, p) => { const x = n.score({ kcal, p }, old); return [x.p, x.kcal]; };
  assert.deepEqual([s(1800, 100), s(2200, 99), s(1799, 180), s(2201, 0)], [[true, true], [false, true], [true, false], [false, false]]); assert.equal(n.score({ kcal: 1, p: 1 }, null), null);
});
test('a corrected food keeps the amount and changes the numbers', async () => {
  const { refresh, makeItem, scaleItems } = await import('../../docs/js/nutrition.js'), f = { key: 'm1', name: 'Bar', kcal: 400, p: 40, c: 40, f: 10, portions: [['1 serving', 50]] };
  const a = makeItem(f, 2, 'serving'), b = refresh(a, { ...f, name: 'Big bar', kcal: 500, portions: [['1 serving', 60]] }); assert.deepEqual([b.name, b.amount, b.unit, b.grams, b.kcal], ['Big bar', 2, 'serving', 120, 600]);
  assert.equal(refresh(makeItem(f, 80, 'g'), { ...f, kcal: 100 }).kcal, 80); assert.equal(scaleItems([a], 0.5)[0].grams, 50);
});

test('days get a shade by how close they came, and calories over the goal get their own', async () => {
  const { grade } = await import('../../docs/js/nutrition.js'), g = { kcal: 2000, p: 100, c: 0, f: 0 }, at = (kcal, p) => { const x = grade({ kcal, p }, g); return `${x.p}/${x.kcal}`; };
  assert.deepEqual([at(2000, 100), at(2200, 300), at(1700, 80), at(1000, 50), at(999, 49), at(2300, 0), at(2401, 0)], ['hit/hit', 'hit/hit', 'near/near', 'low/low', 'far/far', 'far/over', 'far/high']); assert.equal(grade({ kcal: 1, p: 1 }, null), null);
});
test('a food said on its own waits for an amount', async () => {
  const { Listener, vocabulary } = await import('../../docs/js/kitchen.js'), chicken = { key: 'c1', name: 'Chicken', portions: [] }, egg = { key: 'c2', name: 'Egg', portions: [['1 large', 50]] };
  const v = vocabulary([], new Map([['chicken', chicken], ['eggs', egg]])), say = (l, t, at) => l.hear(t.split(' ').map((word, i) => ({ word, start: at + i * 0.3, end: at + i * 0.3 + 0.28 }))).map(e => [e.type, e.food?.name, e.amount, e.unit].filter(x => x !== undefined).join(' '));
  let l = new Listener(v); assert.deepEqual([say(l, 'chicken', 0), say(l, 'two hundred grams', 30)], [['food Chicken'], ['add Chicken 200 g']]);
  l = new Listener(v); assert.deepEqual([say(l, 'eggs', 0), say(l, 'three', 5)], [['food Egg'], ['add Egg 3 each']]);
  l = new Listener(v); say(l, 'chicken', 0); assert.deepEqual(say(l, 'two hundred grams', 60), ['need 200 g'], 'too long ago'); assert.deepEqual(say(new Listener(v), 'i really love chicken', 0), []); assert.deepEqual(say(new Listener(v), 'three', 0), []);
});
test('amounts to compare suit the food', async () => {
  const { levels } = await import('../../docs/js/nutrition.js'), f = (kcal, portions, more) => ({ key: 'x', name: 'X', kcal, p: 1, c: 1, f: 1, portions, ...more }), show = (...a) => levels(...a).map(x => `${x.amount} ${x.unit}`).join();
  assert.equal(show(f(120, [['4 oz', 113]])), '100 g,150 g,200 g,250 g'); assert.equal(show(f(884, [['1 tablespoon', 13.5], ['1 cup', 216]])), '0.5 tbsp,1 tbsp,2 tbsp,3 tbsp'); assert.equal(show(f(143, [['1 large', 50]])), '1 each,2 each,3 each,4 each'); assert.equal(show(f(120, []), 'oz'), '4 oz,6 oz,8 oz,10 oz'); assert.equal(levels(f(200, [['1 serving', 100]], { noGrams: true }))[1].kcal, 400);
});
