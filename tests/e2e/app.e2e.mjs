import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { phone, seed, saved, history, GARAGE } from '../helpers.mjs';
const tap = { settings: { logging: 'tap', setup: 5 }, workouts: [GARAGE], sessions: history() };
const run = (name, fn, o) => test(name, { timeout: 100000 }, async () => { const p = await phone(o); p.page.setDefaultTimeout(12000); try { await fn(p, p.page); assert.deepEqual(p.errors, []); } finally { await p.close(); } });
const btn = (page, name) => page.getByRole('button', { name, exact: true });

run('first visit to first workout', async (p, page) => {
  await page.goto(p.site.url); await btn(page, 'Kettlebell').click(); await btn(page, 'Max').click(); await btn(page, 'Next').click(); await btn(page, 'By tapping').click(); await btn(page, "Let's go").click();
  await btn(page, 'Saved').click(); await page.getByText('Kettlebell basics').first().waitFor(); const s = await saved(p, 'settings'); assert.deepEqual([s.coach, s.logging, s.onboarded, s.equipment], ['max', 'tap', true, ['db', 'bench', 'kb']]);
  await page.reload(); await page.getByRole('heading', { name: 'Workouts', exact: true }).waitFor();
});

run('tap through a workout, survive a reload, finish with a record', async (p, page) => {
  await seed(p, tap); await btn(page, 'Start').click(); await page.waitForSelector('.live.work', { timeout: 30000 }); assert.match(await page.textContent('.live'), /52\.5/);
  await btn(page, 'Done').click(); await page.getByLabel('More pounds').click(); await page.getByLabel('More reps').click(); assert.match(await page.textContent('.live .up'), /55/);
  await page.reload(); await page.getByText('Pick up where you left off').click(); await page.locator('.acts .main').click(); await btn(page, 'Start set').click(); await page.waitForSelector('.live.work'); await btn(page, 'Done').click();
  for (let i = 0; i < 2; i++) { await btn(page, 'Start set').click(); await page.waitForSelector('.live.work'); await btn(page, 'Done').click(); await btn(page, 'Start set').click(); await page.waitForSelector('.live.work'); if (i) await page.getByText('Good work.').waitFor({ timeout: 40000 }); else await btn(page, 'Done').click(); }
  assert.match(await page.textContent('.stats'), /record/); const s = (await saved(p, 'sessions')).at(-1); assert.equal(s.sets.length, 6); assert.deepEqual([s.sets[0].weight, s.sets[0].reps, s.sets[0].pr, s.sets[1].weight], [55, 9, 'weight', 55]); assert.equal(s.sets[5].secs, 20);
  await page.getByRole('button', { name: 'Edit 55 × 9' }).click(); await page.getByLabel('More Reps').click(); await btn(page, 'Save set').click(); await page.getByRole('button', { name: 'Edit 55 × 10' }).waitFor(); await btn(page, 'Done').click(); await page.getByRole('heading', { name: 'Workouts', exact: true }).waitFor();
});

run('build, superset, reorder, swap for today, share and paste', async (p, page) => {
  await seed(p, { settings: tap.settings }); await page.getByRole('button', { name: 'Build' }).click(); await page.getByLabel('Name').fill('My day');
  const add = async n => { await btn(page, 'Add exercise').click(); await page.getByLabel('Search exercises').fill(n); await page.locator('.sheet .list button').first().click(); };
  await add('goblet'); await add('Zottman curl'); await page.locator('.block').nth(0).getByText('Make superset').click(); await page.getByLabel('Search exercises').fill('push-up'); await page.locator('.sheet .list button').first().click();
  await page.getByLabel('Move Zottman curl up').click(); await page.getByText('Zottman curl').click(); await page.getByLabel('More Sets').click(); await page.getByLabel('starting pounds', { exact: true }).last().fill('22.5'); await btn(page, 'Done').click(); await btn(page, 'Save workout').click();
  await page.getByRole('heading', { name: 'My day' }).waitFor(); let w = (await saved(p, 'workouts'))[0];
  assert.deepEqual(w.blocks.map(b => [b.rounds, b.items.map(i => i.name)]), [[4, ['Zottman curl']], [3, ['Goblet squat', w.blocks[1].items[1].name]]]); assert.equal(w.blocks[0].items[0].weight, 22.5); assert.match(w.blocks[1].items[1].name, /push-up/i);
  await page.getByLabel('Edit workout').click(); await page.getByText('Zottman curl').click(); await btn(page, 'Remove exercise').click(); await btn(page, 'Just for today').click(); await page.getByText('Changed for today only').waitFor(); assert.equal((await saved(p, 'workouts'))[0].blocks.length, 2); await btn(page, 'Undo changes').click();
  await page.evaluate(() => { navigator.share = undefined; }); await page.getByLabel('Share workout').click(); await page.getByText('Link copied').waitFor(); const link = await page.evaluate(() => navigator.clipboard.readText()); assert.match(link, /#\/get\//);
  await page.goto('about:blank'); await page.goto(link); await page.getByRole('heading', { name: 'My day' }).waitFor(); await btn(page, 'Add to my workouts').click(); await page.getByText('Start workout').waitFor(); assert.equal((await saved(p, 'workouts')).length, 2);
  await page.goto(p.site.url + '#/workouts'); await btn(page, 'New').click(); await page.getByText('Paste text or a link').click(); await btn(page, 'Paste from clipboard').click(); await btn(page, 'Add workout').click(); await page.getByText('Start workout').waitFor(); assert.equal((await saved(p, 'workouts')).length, 3);
  await page.goto(p.site.url + '#/get/garbage'); await page.getByText('This link is broken').waitFor();
});

run('backup and restore', async (p, page) => {
  await seed(p, tap); await page.goto(p.site.url + '#/settings'); const [d] = await Promise.all([page.waitForEvent('download'), btn(page, 'Save backup').click()]); const f = '/tmp/repcheck-backup.json'; await d.saveAs(f);
  await seed(p, { settings: tap.settings }); await page.goto(p.site.url + '#/settings'); await page.setInputFiles('input[type=file]', f); await page.getByText('Added 1 workout and 8 sessions').waitFor(); await page.setInputFiles('input[type=file]', f); await page.getByText('Added 0 workouts and 0 sessions').waitFor();
  fs.writeFileSync('/tmp/bad.json', '{"a":1}'); await page.setInputFiles('input[type=file]', '/tmp/bad.json'); await page.getByText("isn't a RepCheck backup").waitFor(); assert.equal((await saved(p, 'sessions')).length, 8);
});

run('history: chart, edit, delete', async (p, page) => {
  await seed(p, tap); await page.goto(p.site.url + '#/ex/Goblet%20squat'); await page.locator('.chart svg').focus(); await page.keyboard.press('ArrowLeft'); assert.match(await page.textContent('.chart .tip'), /50 × 10/);
  await page.goto(p.site.url + '#/log/h7'); await page.getByLabel('Delete session').click(); await btn(page, 'Delete').click(); await page.getByRole('heading', { name: 'Workouts', exact: true }).waitFor(); assert.equal((await saved(p, 'sessions')).length, 7);
});

run('swap mid-workout, keep it afterwards', async (p, page) => {
  await seed(p, tap); await btn(page, 'Start').click(); await page.waitForSelector('.live .huge'); await page.getByLabel('Workout plan').click(); await btn(page, 'Swap').click(); await page.getByLabel('Search exercises').fill('hip thrust'); await page.locator('.sheet .list button').first().click();
  await page.locator('.live').getByText('Hip thrust').first().waitFor(); await btn(page, 'Start set').click(); await page.waitForSelector('.live.work'); await btn(page, 'Done').click(); await page.getByLabel('Workout plan').click(); await btn(page, 'End workout').click(); await page.locator('.sheet .btn.go').click(); await btn(page, 'Keep it').click(); await page.waitForTimeout(200);
  assert.equal((await saved(p, 'workouts'))[0].blocks[0].items[0].name, 'Hip thrust');
});

run('rest: change one, change all, change it mid-workout', async (p, page) => {
  await seed(p, tap); await page.goto(p.site.url + '#/w/w1'); const rests = async () => (await saved(p, 'workouts'))[0].blocks.map(b => [b.rest, ...b.items.map(i => i.rest ?? null)]);
  const set = async (label, preset, all) => { await page.getByRole('button', { name: label }).click(); await btn(page, preset).click(); if (all) await page.getByRole('switch').click(); await btn(page, 'Save rest').click(); await page.waitForTimeout(150); };
  await set(/Rest between sets .*Goblet/, '1:30', false); assert.deepEqual(await rests(), [[90, null], [30, null, null]]);
  await set(/Rest before Plank/, '45 sec'); assert.deepEqual(await rests(), [[90, null], [30, 45, null]]); await set(/Rest between rounds/, '2 min'); assert.deepEqual(await rests(), [[90, null], [120, 45, null]]);
  await set(/Rest between sets/, '1 min', true); assert.deepEqual(await rests(), [[60, null], [60, null, null]]);
  await btn(page, 'Start workout').click(); await page.waitForSelector('.live.work', { timeout: 30000 }); await btn(page, 'Done').click(); await page.locator('.restbtn').click(); await btn(page, '3 min').click(); await btn(page, 'Save rest').click(); await page.waitForTimeout(200);
  assert.match(await page.textContent('.live .huge'), /2:5\d|3:00/); assert.equal((await rests())[0][0], 180); const a = await saved(p, 'active'); assert.deepEqual(a.steps.map(x => x.rest), [180, 180, 10, 60, 10, 60]);
  await page.goto('about:blank'); await seed(p, { settings: tap.settings }); await btn(page, 'Saved').click(); await page.locator('.list a').first().click(); await page.locator('.restrow').first().click(); await btn(page, '3 min').click(); await btn(page, 'Save rest').click(); await page.getByText('Saved to your workouts').waitFor(); assert.equal((await saved(p, 'workouts')).length, 1);
});

run('it is clear which set is being logged', async (p, page) => {
  await seed(p, tap); await btn(page, 'Start').click(); await page.waitForSelector('.live.work', { timeout: 30000 }); await btn(page, 'Done').click();
  const card = page.getByRole('region', { name: 'Log your set' }); assert.match(await card.textContent(), /You just didGoblet squat.*Set 1of 2/); assert.match(await page.textContent('.live .up'), /Up nextGoblet squatSet 2 of 2/);
  await btn(page, 'Start set').click(); await page.waitForSelector('.live.work'); await page.locator('.lastset').click(); await page.getByRole('dialog', { name: 'Goblet squat, set 1' }).getByLabel('More Reps').click(); await btn(page, 'Save set').click(); assert.match(await page.textContent('.lastset'), /Set 1: 52\.5 × 9/);
  await btn(page, 'Done').click(); assert.match(await card.textContent(), /Set 2of 2/); await page.getByRole('button', { name: /^Set 1 / }).click(); assert.match(await card.textContent(), /earlier set.*Set 1of 2/); await card.getByLabel('More reps').click();
  const a = await saved(p, 'active'); assert.deepEqual(a.logs.map(l => l.reps), [10, 8]);
});

run('warm-ups and a note, from the editor to the finish', async (p, page) => {
  await seed(p, tap); await page.goto(p.site.url + '#/edit/w1'); await page.getByText('Goblet squat', { exact: true }).click(); await btn(page, 'Add warm-up set').click(); await btn(page, 'Add warm-up set').click(); await page.getByLabel('Remove warm-up 2').click();
  await page.getByLabel('More warm-up 1 pounds').click(); await page.getByLabel('Less warm-up 1 reps').click(); await page.getByLabel('Your note (optional)').fill('Heels on the plates'); await btn(page, 'Done').click(); await btn(page, 'Color and icon').click(); await btn(page, 'Pink').click(); await btn(page, 'Flame').click(); await btn(page, 'Done').click(); await btn(page, 'Save').click();
  await page.getByText('Warm-up: 5 × 9').waitFor(); await page.getByText('Heels on the plates').waitFor(); const w = (await saved(p, 'workouts'))[0]; assert.deepEqual([w.color, w.icon, w.blocks[0].items[0].warm], [4, 'flame', [{ weight: 5, target: 9 }]]);
  await btn(page, 'Start workout').click(); await page.waitForSelector('.live.work', { timeout: 40000 }); assert.match(await page.textContent('.live'), /Warm-up 1 of 1.*Heels on the plates/); await btn(page, 'Done').click(); assert.match(await page.textContent('.live .log'), /Warm-up 1of 1/); assert.match(await page.textContent('.live .up'), /Set 1 of 2|2 sets/);
  await btn(page, 'Start set').click(); await page.waitForSelector('.live.work'); await btn(page, 'Done').click(); await page.getByLabel('More pounds').click(); await page.locator('.badge').waitFor(); assert.match(await page.textContent('.badge'), /Heaviest yet/); await page.locator('.badge').waitFor({ state: 'detached' });
  await page.getByLabel('Workout plan').click(); await btn(page, 'End workout').click(); await page.locator('.sheet .btn.go').click(); await page.locator('.finish').waitFor(); assert.match(await page.textContent('.finish'), /Good work\..*Garage day.*1set.*1record/); const s = (await saved(p, 'sessions')).at(-1); assert.deepEqual(s.sets.map(x => !!x.warm), [true, false]);
});

run('paste with typos: corrected, shown, and yours can be kept', async (p, page) => {
  await seed(p, { settings: tap.settings }); await page.goto(p.site.url + '#/workouts'); await btn(page, 'New').click(); await page.getByText('Paste text or a link').click(); await page.getByLabel('Workout text').fill('Push\nbnech press 3x8 - 50\nincline dumbel press 3x10');
  await page.getByText('Corrected from “Bnech press”').waitFor(); await page.getByRole('button', { name: 'Keep mine: Incline dumbel press' }).click(); await btn(page, 'Add workout').click(); await page.getByText('Start workout').waitFor();
  assert.deepEqual((await saved(p, 'workouts'))[0].blocks.map(b => b.items[0]), [{ name: 'Dumbbell bench press', kind: 'reps', target: 8, weight: 50 }, { name: 'Incline dumbel press', kind: 'reps', target: 10 }]);
});

run('panels: Done keeps changes, the X drops them', async (p, page) => {
  await seed(p, tap); await page.goto(p.site.url + '#/edit/w1'); const row = page.getByText('Goblet squat', { exact: true }), reps = page.locator('.block .s').first();
  await row.click(); await page.getByLabel('More Sets').click(); await page.getByLabel('Your note (optional)').fill('nope'); await page.getByLabel('Close').click(); assert.match(await reps.textContent(), /^2 ×/); assert.equal(await saved(p, 'notes'), undefined);
  await row.click(); await page.getByLabel('More Sets').click(); const bar = await page.locator('.savebar').boundingBox(); assert.ok(Math.abs(bar.y + bar.height - 852) < 1, 'Done sits at the bottom, always in view'); await btn(page, 'Done').click(); assert.match(await reps.textContent(), /^3 ×/);
  await btn(page, 'Color and icon').click(); await btn(page, 'Crown').click(); await page.getByLabel('Close').click(); await btn(page, 'Save').click(); await page.getByText('Start workout').waitFor(); const w = (await saved(p, 'workouts'))[0]; assert.deepEqual([w.icon, w.blocks[0].rounds], [undefined, 3]);
  await page.goto(p.site.url + '#/ex/Goblet%20squat'); await page.getByLabel('Your note (optional)').fill('Heels up'); await btn(page, 'Save note').click(); await page.getByText('Note saved').waitFor(); assert.equal(await btn(page, 'Save note').count(), 0); assert.deepEqual(Object.values(await saved(p, 'notes')), ['Heels up']);
});

run('calendar shows every past workout', async (p, page) => {
  const old = { ...history(1)[0], id: 'old', start: new Date(2023, 4, 9, 18).getTime(), end: new Date(2023, 4, 9, 19).getTime() }; await seed(p, { ...tap, sessions: [old, ...history()] });
  await page.goto(p.site.url + '#/calendar'); while (await btn(page, 'Show earlier months').count()) await btn(page, 'Show earlier months').click();
  await page.getByRole('button', { name: 'May 9: Garage day' }).click(); await page.locator('.sheet').getByRole('link', { name: /Garage day/ }).click(); await page.getByRole('heading', { name: 'Garage day' }).waitFor(); assert.match(page.url(), /log\/old/);
});

for (const [scheme, width, height] of [['light', 393, 852], ['dark', 320, 568]]) run(`every screen is accessible and fits, ${scheme} ${width}px`, async (p, page) => {
  await seed(p, tap); const axe = fs.readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
  const check = async n => { await page.waitForTimeout(350); await page.evaluate(axe); const r = await page.evaluate(() => axe.run(document, { rules: { region: { enabled: false } } })); assert.deepEqual(r.violations.map(v => `${n}: ${v.id} ${v.nodes.map(x => x.target + ' ' + (x.any[0]?.message || '')).slice(0, 3)}`), []); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(o <= 0, `${n} is ${o}px too wide`); const small = await page.evaluate(() => [...document.querySelectorAll('button,a')].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.height < 44 || r.width < (b.matches('.day') ? 34 : 44)); }).map(b => b.textContent || b.ariaLabel)); assert.deepEqual(small, [], `${n}: small targets`); };
  for (const h of ['#/', '#/workouts', '#/w/w1', '#/edit/w1', '#/new', '#/history', '#/log/h7', '#/ex/Goblet%20squat', '#/settings']) { await page.goto(p.site.url + h); await check(h); }
  await page.goto(p.site.url + '#/calendar'); await check('calendar');
  await page.goto(p.site.url + '#/edit/w1'); await btn(page, 'Color and icon').click(); await check('look'); await btn(page, 'Done').click(); await page.getByText('Goblet squat', { exact: true }).click(); await btn(page, 'Add warm-up set').click(); await check('item'); await page.goto(p.site.url + '#/'); await btn(page, 'Start').click(); await page.waitForSelector('.live .huge'); await check('ready'); await page.waitForSelector('.live.work', { timeout: 30000 }); await check('work'); await btn(page, 'Done').click(); await check('rest'); await page.locator('.restbtn').click(); await check('rest sheet'); await page.getByLabel('Close').click(); await btn(page, 'Start set').click(); await page.waitForSelector('.live.work'); await check('work 2'); await btn(page, 'Done').click(); await check('rest 2'); const fits = await page.evaluate(() => { const b = document.querySelector('.acts').getBoundingClientRect(); return b.bottom <= innerHeight + 1; }); assert.ok(fits, 'the main button is off screen'); await page.getByLabel('Workout plan').click(); await check('plan'); await btn(page, 'End workout').click(); await page.locator('.sheet .btn.go').click(); await page.locator('.finish').waitFor(); await page.waitForTimeout(400); await check('finish');
}, { context: { colorScheme: scheme, viewport: { width, height } } });
