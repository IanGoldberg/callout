import test from 'node:test'; import assert from 'node:assert/strict';
import { phone, seed, saved, fakeMic, GARAGE } from '../helpers.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = { id: 'v', name: 'Voice', blocks: [{ rounds: 3, rest: 15, items: [{ name: 'Goblet squat', kind: 'reps', target: 10, weight: 30 }] }, { rounds: 1, rest: 10, items: [{ name: 'Push-up', kind: 'reps', target: 10 }] }] };

test('a workout done entirely by voice, through the real recognizer', { timeout: 200000 }, async () => {
  const p = await phone(), say = await fakeMic(p), { page } = p; page.setDefaultTimeout(40000);
  try {
    await seed(p, { settings: { setup: 5 }, workouts: [W] });
    await page.goto(p.site.url + '#/w/v'); await page.getByText('Start workout').click();
    const listening = () => page.waitForSelector('.mic.hot'), work = () => page.waitForSelector('.live.work');
    const waitQuiet = () => page.waitForSelector('.mic.on');
    await page.waitForSelector('.live.rest .huge'); await waitQuiet(); await sleep(400);
    await say('ready'); await page.waitForSelector('.live.work', { timeout: 6000 }); // well before the countdown would have ended on its own
    const answers = [['35for10', '35 × 10'], ['27half9', '27.5 × 9'], ['same', '27.5 × 10']];
    for (const [a] of answers) { await work(); await sleep(6500); await waitQuiet(); await sleep(400); await say('done'); await listening(); await sleep(250); await say(a); await page.waitForFunction(() => !document.querySelector('.mic.hot')); }
    await work(); await sleep(6500); await waitQuiet(); await sleep(400); await say('done'); await listening(); await sleep(250); await say('twelve');
    await page.getByText('Good work.').waitFor();
    const s = (await saved(p, 'sessions'))[0];
    assert.deepEqual(s.sets.map(x => [x.weight, x.reps, !!x.check]), [[35, 10, false], [27.5, 9, false], [27.5, 10, false], [0, 12, false]]);
    assert.equal(await saved(p, 'active'), null); assert.deepEqual(p.errors, []);
  } finally { await p.close(); }
});

test('no microphone: explains, then the coach carries on with tapping', { timeout: 60000 }, async () => {
  const p = await phone(); const { page } = p; page.setDefaultTimeout(20000);
  try {
    await p.context.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
    await seed(p, { settings: { setup: 5 }, workouts: [GARAGE] });
    await page.getByRole('button', { name: 'Start' }).click(); await page.getByText("The microphone isn't allowed").waitFor(); await page.getByRole('button', { name: 'Tap to log' }).click();
    await page.waitForSelector('.live.work'); await page.getByRole('button', { name: 'Done', exact: true }).click(); await page.getByLabel('More reps').waitFor(); assert.equal(await page.locator('.mic').count(), 0);
  } finally { await p.close(); }
});

test('works with no connection once it has been used', { timeout: 150000 }, async () => {
  const p = await phone({ sw: true }); const { page } = p; page.setDefaultTimeout(40000);
  try {
    await seed(p, { settings: { setup: 5 }, workouts: [GARAGE] });
    await page.waitForFunction(() => navigator.serviceWorker.controller); 
    await page.getByRole('button', { name: 'Start' }).click(); await page.waitForSelector('.live .huge'); await page.getByLabel('Workout plan').click(); await page.getByText('End workout').click(); await page.locator('.sheet .btn.go').click(); await page.getByRole('button', { name: 'Start' }).waitFor();
    p.site.close(); await p.context.setOffline(true); await page.reload(); await page.getByRole('heading', { name: 'Workouts', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Start' }).click(); await page.waitForSelector('.live .mic'); await page.waitForSelector('.live.work');
    const st = await page.evaluate(async () => ({ v: (await import('./js/audio.js')).isRunning(), l: (await import('./js/listen.js')).isLoaded() })); assert.deepEqual(st, { v: true, l: true });
  } finally { await p.close(); }
});
