// The coach's voice and the timer sounds.
let ac = null, out = null;
let pack = null, packName = null, packLoading = null;
let cache = new Map();
let turn = 0, live = [], speaking = false, quietAt = 0, base = 'ambient';
const listeners = new Set();

export function ctx() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    out = ac.createDynamicsCompressor();
    out.threshold.value = -14; out.ratio.value = 4;
    const g = ac.createGain(); g.gain.value = 1.5;
    out.connect(g); g.connect(ac.destination);
  }
  return ac;
}

/** iPhones only. 'ambient' plays over music but obeys the silent switch; 'playback' ignores it but stops music. */
export function setBase(type) { base = type; if (navigator.audioSession?.type !== 'play-and-record') setSession(null); }
export function setSession(type) { try { if (navigator.audioSession) navigator.audioSession.type = type || base; } catch {} }

/** Must run inside a tap the first time. Safe to call again after an interruption. */
export async function unlock() {
  const c = ctx();
  if (c.state !== 'running') await Promise.race([c.resume().catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
  return c.state === 'running';
}
export const isRunning = () => ac?.state === 'running';

export function onSpeaking(fn) { listeners.add(fn); return () => listeners.delete(fn); }
/** When the coach's last word ended, on the performance.now() clock */
export const quietSince = () => quietAt;
function setSpeaking(v) { if (!v && speaking) quietAt = performance.now(); if (v !== speaking) { speaking = v; listeners.forEach(f => f(v)); } }
export const isSpeaking = () => speaking;

export async function loadVoice(name) {
  if (packName === name && pack) return;
  if (packLoading?.name === name) return packLoading.p;
  const p = (async () => {
    const url = f => new URL(`../audio/${name}.${f}`, import.meta.url).href;
    const [index, bin] = await Promise.all([
      fetch(url('json')).then(r => { if (!r.ok) throw new Error('Coach voice missing'); return r.json(); }),
      fetch(url('bin')).then(r => { if (!r.ok) throw new Error('Coach voice missing'); return r.arrayBuffer(); }),
    ]);
    if (packLoading?.name !== name) return;
    pack = { index, bin }; packName = name; cache = new Map(); packLoading = null;
  })().catch(e => { if (packLoading?.name === name) packLoading = null; throw e; });
  packLoading = { name, p };
  return p;
}

const lookup = t => pack?.index[t] ? t : pack?.index[t.replace(/\.$/, '')] ? t.replace(/\.$/, '') : pack?.index[`${t}.`] ? `${t}.` : null;

async function clip(key) {
  if (cache.has(key)) return cache.get(key);
  const [off, len] = pack.index[key];
  const buf = await ctx().decodeAudioData(pack.bin.slice(off, off + len));
  cache.set(key, buf);
  return buf;
}

function phoneVoice(text, mine) {
  return new Promise(resolve => {
    const synth = window.speechSynthesis;
    if (!synth) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = 1.05;
    const wantMale = packName === 'max';
    const voices = synth.getVoices().filter(v => v.lang.startsWith('en-US') || v.lang === 'en_US');
    const pick = voices.find(v => (wantMale ? /aaron|evan|nathan|alex/i : /samantha|ava|allison|zoe|joelle/i).test(v.name));
    if (pick) u.voice = pick;
    const limit = setTimeout(done, 1500 + text.length * 110);
    function done() { clearTimeout(limit); resolve(); }
    u.onend = done; u.onerror = done;
    if (mine !== turn) return done();
    synth.speak(u);
  });
}

/**
 * Speak a list of phrases. A new call replaces whatever is being said.
 * Resolves true when finished, false when cut off.
 */
export async function say(parts) {
  const mine = ++turn;
  halt();
  parts = parts.flat(3).filter(Boolean).map(String);
  if (!parts.length) return true;
  setSpeaking(true);
  try {
    const c = ctx();
    let at = c.currentTime + 0.03;
    const items = await Promise.all(parts.map(async p => {
      const key = lookup(p);
      try { return key ? { buf: await clip(key), end: /[.?!]$/.test(p) } : { text: p }; } catch { return { text: p }; }
    }));
    if (mine !== turn) return false;
    at = Math.max(at, c.currentTime + 0.03);
    for (const [i, it] of items.entries()) {
      if (it.buf) {
        const s = c.createBufferSource(); s.buffer = it.buf; s.connect(out); s.start(at); live.push(s);
        at += it.buf.duration + (i === items.length - 1 ? 0 : it.end ? 0.22 : 0.02);
      } else {
        await wait((at - c.currentTime) * 1000);
        if (mine !== turn) return false;
        await phoneVoice(it.text, mine);
        if (mine !== turn) return false;
        at = c.currentTime + 0.08;
      }
    }
    await wait((at - c.currentTime) * 1000);
    return mine === turn;
  } finally { if (mine === turn) { live = []; setSpeaking(false); } }
}

const wait = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));
function halt() { for (const s of live) try { s.stop(); } catch {} live = []; if (window.speechSynthesis?.speaking) speechSynthesis.cancel(); }
export function hush() { turn++; halt(); setSpeaking(false); }

/** Short timer sounds: tick, go, end, ok */
export function beep(kind) {
  const c = ctx(); if (c.state !== 'running') return;
  const notes = { tick: [[660, 0, .09]], go: [[990, 0, .32]], end: [[880, 0, .12], [660, .14, .22]], ok: [[784, 0, .07], [1047, .08, .12]], switch: [[660, 0, .1], [990, .12, .16]] }[kind];
  for (const [f, t, d] of notes) {
    const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + t + .01;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.5, at + .008); g.gain.setValueAtTime(.5, at + d - .03); g.gain.linearRampToValueAtTime(0, at + d);
    o.connect(g); g.connect(out); o.start(at); o.stop(at + d + .02);
  }
}
