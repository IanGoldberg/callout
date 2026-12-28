// Connects a Session to the real phone: sound, microphone, screen lock and storage.
import * as A from './audio.js';
import { Session } from './session.js';
import { db, setActive, putSession, noteFor } from './store.js';
import { toast } from './ui.js';

const FILES = ['../vosk/model-en-small.tar.gz', '../vosk/vosk.wasm', '../vosk/vosk.worker.js'].map(p => new URL(p, import.meta.url).href);
export const VOICE_CACHE = 'callout-voice-1';
let L = null; // the speech module is only loaded when voice logging is on

export async function voiceReady() { try { return !!(await caches.match(FILES[0])); } catch { return false; } }
/** Download the voice engine once and keep it for offline use. progress(0..1) */
export async function fetchVoice(progress = () => {}) {
  if (!('caches' in window)) return;
  const c = await caches.open(VOICE_CACHE);
  for (const [i, url] of FILES.entries()) {
    if (await c.match(url)) continue;
    const r = await fetch(url);
    if (!r.ok) throw new Error('download');
    if (i || !r.body) { await c.put(url, r); continue; }
    const total = +r.headers.get('content-length') || 41e6, reader = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(.99, got / total)); }
    await c.put(url, new Response(new Blob(parts), { headers: { 'content-type': 'application/gzip' } }));
  }
  progress(1);
}

export const run = { session: null, stage: null, progress: 0, level: 0, notice: null, sound: true, subs: new Set() };
const tell = () => run.subs.forEach(f => f());
let micRetry = 0, ticker = 0, lock = null, mode = null, ambientBeeps = null;

async function keepAwake() { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed right now; tried again when the app comes back */ } }

A.onSpeaking(on => {
  if (!L) return;
  clearTimeout(ambientBeeps);
  if (on) L.mute(true); else ambientBeeps = setTimeout(() => !A.isSpeaking() && L.mute(false), 120);
});

const io = {
  now: () => Date.now(), say: p => A.say(p), hush: () => A.hush(), speaking: () => A.isSpeaking(), beep: k => A.beep(k),
  listen: (g, cb, expected) => { mode = g; return !!L?.micLive() && L.listen(g, r => { try { cb(r); } catch (e) { console.error(e); } }, expected); },
  unlisten: () => { mode = null; L?.stopListening(); },
  save: s => setActive(structuredClone(s)), change: () => tell(), done: () => queueMicrotask(finish),
};

/** Must be called straight from a tap, so the phone lets the app make sound. */
export async function start({ workout, saved, tapOnly }) {
  A.unlock();
  const settings = { ...db.settings, ...(tapOnly ? { logging: 'tap' } : {}) };
  A.setBase(settings.silentOk ? 'playback' : 'ambient');
  Object.assign(run, { stage: 'loading', progress: 0, session: null, notice: null, retry: { workout, saved } }); tell();
  const mine = run.id = Symbol();
  const live = () => run.id === mine;
  try { await A.loadVoice(settings.coach); } catch { try { await A.loadVoice(settings.coach === 'nora' ? 'max' : 'nora'); } catch { /* the phone's own voice takes over */ } }
  if (!live()) return;
  if (settings.logging === 'voice') {
    try {
      L = await import('./listen.js');
      if (!L.supported()) throw new Error('unsupported');
      await L.openMic(settings.mic);
      if (!live()) return L.closeMic();
      if (!L.isLoaded()) {
        if (!(await voiceReady())) { run.stage = 'download'; tell(); await fetchVoice(p => { run.progress = p; if (live()) tell(); }); }
        if (!live()) return L.closeMic();
        run.stage = 'loading'; tell();
        await L.load();
      }
      if (!live()) return L.closeMic();
    } catch (e) {
      if (!live()) return;
      L?.closeMic(); console.warn(e);
      run.stage = 'novoice';
      run.why = e.name === 'NotAllowedError' ? 'mic' : e.message === 'unsupported' ? 'unsupported' : navigator.onLine ? 'engine' : 'offline';
      return tell();
    }
  }
  await A.unlock();
  if (!live()) return;
  run.sound = A.isRunning();
  run.session = new Session({ workout, settings, sessions: db.sessions, io, saved, noteFor });
  run.stage = 'live'; keepAwake();
  clearInterval(ticker); ticker = setInterval(tick, 100);
  if (saved) run.session.resumeSaved(); else run.session.begin();
  tell();
}

function tick() {
  const s = run.session; if (!s) return;
  s.tick();
  // A call or Siri can take the microphone away without telling the page
  if (s.voice && L && !L.micLive() && !document.hidden && Date.now() > micRetry) { micRetry = Date.now() + 4000; wake(); }
  run.level = L?.getLevel() || 0;
  run.sound = A.isRunning();
  tell();
}

function finish() {
  clearInterval(ticker);
  if (run.stage !== 'live') return;
  L?.closeMic(); lock?.release?.().catch(() => {}); lock = null;
  A.setSession(null);
  const r = run.session.result();
  setActive(null);
  if (r.sets.length) putSession(r);
  run.stage = r.sets.length ? 'done' : null; run.result = r.sets.length ? r : null;
  if (!r.sets.length) run.session = null;
  tell();
}

export function close() { run.id = null; clearInterval(ticker); L?.closeMic(); A.hush(); lock?.release?.().catch(() => {}); lock = null; Object.assign(run, { session: null, stage: null, result: null }); tell(); }

/** After a call, a lock or a switch to another app, sound and the microphone may have been taken away. */
async function wake() {
  if (run.stage !== 'live') return;
  keepAwake(); await A.unlock();
  const s = run.session;
  if (s?.voice && L && !L.micLive()) {
    try { await L.openMic(s.settings.mic); s.hear(); } catch { s.voice = false; toast('The microphone is off, so tap to log your sets.'); }
  }
  run.sound = A.isRunning(); tell();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
export const restoreSound = () => { A.unlock().then(wake); };
export { A as audio };
