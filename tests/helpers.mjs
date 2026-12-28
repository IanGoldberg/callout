import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { serve } from '../tools/serve.mjs';
const exe = process.env.CHROME || ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/usr/bin/google-chrome'].find(f => fs.existsSync(f));
/** A phone-sized browser on a local copy of the site. */
export async function phone(opts = {}) {
  const site = await serve();
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(opts.args || [])] });
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['microphone', 'clipboard-read', 'clipboard-write'], serviceWorkers: opts.sw ? 'allow' : 'block', ...opts.context });
  const page = await context.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return { site, browser, context, page, errors, close: async () => { await browser.close(); site.close(); } };
}

/** Skip the welcome screens and load some saved data before the app starts. */
export async function seed(p, { settings = {}, workouts = [], sessions = [], active = null } = {}) {
  await p.page.goto(p.site.url + 'manifest.webmanifest');
  await p.page.evaluate(d => new Promise((res, rej) => {
    const r = indexedDB.open('callout', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = rej;
    r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); for (const k in d) t.objectStore('kv').put(d[k], k); t.oncomplete = () => { r.result.close(); res(); }; };
  }), { settings: { onboarded: true, ...settings }, workouts, sessions, active });
  await p.page.goto(p.site.url);
  await p.page.waitForSelector('h1');
}
export const saved = (p, key) => p.page.evaluate(k => new Promise(res => { const r = indexedDB.open('callout', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => { r.result.close(); res(q.result); }; }; }), key);

/** Replace the microphone with a speaker we control, so recorded speech goes through the real recognizer. */
export async function fakeMic(p) {
  await p.context.addInitScript(() => {
    let ac, dest;
    navigator.mediaDevices.getUserMedia = async () => { ac ||= new AudioContext(); await ac.resume(); dest = ac.createMediaStreamDestination(); const o = ac.createConstantSource(); o.offset.value = 0; o.connect(dest); o.start(); return dest.stream; };
    window.speak = async b64 => { const b = await ac.decodeAudioData(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); const s = ac.createBufferSource(); s.buffer = b; s.connect(dest); s.start(); return b.duration; };
  });
  return name => p.page.evaluate(b => window.speak(b), fs.readFileSync(name.startsWith('/') ? name : new URL(`./fixtures/${name}.wav`, import.meta.url)).toString('base64'));
}

export const DAY = 864e5;
export function history(n = 8) {
  const out = [], set = (name, weight, reps, load = 'one', pr) => ({ name, kind: 'reps', weight, reps, secs: 30, load, perSide: false, ...(pr ? { pr } : {}) });
  for (let i = 0; i < n; i++) { const start = Date.now() - (n - i) * 3 * DAY + 36e5; out.push({ id: `h${i}`, workoutId: 'w1', name: 'Garage day', start, end: start + 33 * 6e4, sets: [set('Goblet squat', 35 + i * 2.5, 10, 'one', i === n - 1 ? 'weight' : null), set('Goblet squat', 35 + i * 2.5, 9), set('Dumbbell bench press', 40, 8 + i % 3, 'pair'), { name: 'Plank', kind: 'time', weight: 0, reps: 0, secs: 30 + i * 4, load: 'bw', perSide: false }] }); }
  return out;
}
export const GARAGE = { id: 'w1', name: 'Garage day', blocks: [{ rounds: 2, rest: 30, items: [{ name: 'Goblet squat', kind: 'reps', target: 8, hi: 12 }] }, { rounds: 2, rest: 30, items: [{ name: 'Dumbbell bench press', kind: 'reps', target: 8, weight: 40 }, { name: 'Plank', kind: 'time', target: 20 }] }] };
