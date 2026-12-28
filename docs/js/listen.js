// On-device speech recognition. Nothing the microphone hears leaves the phone.
import { VoskClient } from '../vosk/vosk.wasm.js';
import { GRAMMARS, answerGrammar } from './speech.js';
import { ctx, unlock, setSession, quietSince } from './audio.js';

const MODEL_URL = new URL('../vosk/model-en-small.tar.gz', import.meta.url).href;
const WORKER_URL = new URL('../vosk/vosk.worker.js', import.meta.url).href;
const WASM_URL = new URL('../vosk/vosk.wasm', import.meta.url).href;

let client = null, loading = null;
let stream = null, source = null, node = null, recog = null;
let handler = null, mode = null, expect = null, muted = false, level = 0;
let recent = []; // the last second of sound, so an answer that starts early is not cut off

export const supported = () => !!(navigator.mediaDevices?.getUserMedia && window.WebAssembly && window.Worker);
export const isLoaded = () => !!client?.ready;
export const isListening = () => !!(stream && recog && !muted);
export const getLevel = () => level;

/** Load the recognizer once. Rejects if it cannot start, and can be tried again. */
export function load() {
  if (client?.ready) return Promise.resolve();
  return loading ||= new Promise((resolve, reject) => {
    const c = new VoskClient({ modelUrl: MODEL_URL, workerUrl: WORKER_URL, wasmUrl: WASM_URL, logLevel: -1 });
    const fail = e => { clearTimeout(timer); loading = null; try { c.terminate(); } catch {} reject(e); };
    const timer = setTimeout(() => fail(new Error('The voice engine took too long to start')), 120000);
    c.worker.addEventListener('error', e => fail(new Error(e.message || 'The voice engine could not start')));
    c.on('error', m => fail(new Error(m.error || 'The voice engine could not start')));
    c.on('load', m => {
      if (!m.result) return fail(new Error('The voice engine could not load'));
      clearTimeout(timer); client = c; loading = null; resolve();
    });
  });
}

/**
 * Ask for the microphone and start feeding the recognizer.
 * 'natural' is the plain microphone. 'processed' adds the phone's call-style clean-up, which can swallow
 * the first word right after the coach speaks. Neither hears the coach, because listening stops while they talk.
 */
export async function openMic(kind = 'natural') {
  if (stream?.getAudioTracks()[0]?.readyState === 'live') return;
  closeMic();
  setSession('play-and-record');
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: kind === 'processed', noiseSuppression: kind === 'processed', autoGainControl: true, channelCount: 1 },
  });
  await unlock();
  const ac = ctx();
  await ac.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url).href);
  source = ac.createMediaStreamSource(stream);
  node = new AudioWorkletNode(ac, 'mic', { numberOfInputs: 1, numberOfOutputs: 1 });
  const silent = ac.createGain(); silent.gain.value = 0;
  source.connect(node); node.connect(silent); silent.connect(ac.destination);
  node.port.onmessage = ({ data }) => {
    let sum = 0; for (let i = 0; i < data.length; i += 8) sum += data[i] * data[i];
    level = Math.sqrt(sum / (data.length / 8));
    const now = performance.now();
    recent.push([now, data]); while (recent.length && now - recent[0][0] > 1200) recent.shift();
    tap?.(data, ac.sampleRate);
    if (recog && !muted) recog.acceptWaveformFloat(data, ac.sampleRate);
  };
}

export function closeMic() {
  stopListening();
  try { node?.disconnect(); source?.disconnect(); } catch {}
  stream?.getTracks().forEach(t => t.stop());
  if (stream) setSession(null);
  stream = source = node = null; level = 0; recent = [];
}

let tap = null;
function catchUp() {
  const rate = ctx().sampleRate, from = quietSince() + 80 + (ctx().outputLatency || 0) * 1000;
  for (const [at, data] of recent) if (at - data.length / rate * 1000 >= from) recog.acceptWaveformFloat(data, rate);
}
/** Lets the voice check keep a copy of the sound */
export const onSound = f => { tap = f; };
export const micInfo = () => ({ ...stream?.getAudioTracks()[0]?.getSettings(), rate: ctx().sampleRate });
export const micLive = () => stream?.getAudioTracks()[0]?.readyState === 'live';

/** Listen for an 'answer' near what is expected, or for one of the GRAMMARS. cb({ text, final, words }) */
export function listen(which, cb, expected = null) {
  handler = cb;
  if (!client?.ready || !stream) return false;
  const want = JSON.stringify(expected);
  if (recog && mode === which && want === expect) return true;
  recog?.remove();
  mode = which; expect = want;
  const r = recog = new client.KaldiRecognizer(ctx().sampleRate, JSON.stringify(which === 'answer' ? answerGrammar(expected || {}) : GRAMMARS[which]));
  r.setWords(true);
  // The recognizer needs a moment of quiet before the first word
  r.acceptWaveformFloat(new Float32Array(Math.round(ctx().sampleRate * 0.3)), ctx().sampleRate);
  const clean = t => (t || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
  r.on('result', m => { const text = clean(m.result.text); if (r === recog && text && !muted) handler?.({ text, final: true, words: m.result.result }); });
  r.on('partialresult', m => { const text = clean(m.result.partial); if (r === recog && text && !muted) handler?.({ text, final: false }); });
  // Listening can also start just after the coach has finished
  if (!muted && which === 'answer' && performance.now() - quietSince() < 1000) catchUp();
  return true;
}

export function stopListening() { recog?.remove(); recog = null; mode = null; expect = null; handler = null; }

/**
 * The coach's own voice must not be heard as an answer. Muting also drops half-heard speech.
 * Unmuting hands over everything since the coach's last word, so a quick answer keeps its first word.
 */
export function mute(on) {
  if (muted === on) return;
  muted = on;
  if (!recog || !client?.ready) return;
  if (on) { const m = mode, h = handler, e = JSON.parse(expect); recog.remove(); recog = null; mode = null; listen(m, h, e); }
  else catchUp();
}
