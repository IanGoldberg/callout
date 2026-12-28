// On-device speech recognition. Nothing the microphone hears leaves the phone.
import { VoskClient } from '../vosk/vosk.wasm.js';
import { GRAMMARS } from './speech.js';
import { ctx, unlock, setSession } from './audio.js';

const MODEL_URL = new URL('../vosk/model-en-small.tar.gz', import.meta.url).href;
const WORKER_URL = new URL('../vosk/vosk.worker.js', import.meta.url).href;
const WASM_URL = new URL('../vosk/vosk.wasm', import.meta.url).href;

let client = null, loading = null;
let stream = null, source = null, node = null, recog = null;
let handler = null, mode = null, muted = false, level = 0;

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

/** Ask for the microphone and start feeding the recognizer. */
export async function openMic() {
  if (stream?.getAudioTracks()[0]?.readyState === 'live') return;
  closeMic();
  setSession('play-and-record');
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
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
    if (recog && !muted) recog.acceptWaveformFloat(data, ac.sampleRate);
  };
}

export function closeMic() {
  stopListening();
  try { node?.disconnect(); source?.disconnect(); } catch {}
  stream?.getTracks().forEach(t => t.stop());
  if (stream) setSession(null);
  stream = source = node = null; level = 0;
}

export const micLive = () => stream?.getAudioTracks()[0]?.readyState === 'live';

/** Listen with one of the GRAMMARS. cb({ text, final }) */
export function listen(which, cb) {
  handler = cb;
  if (!client?.ready || !stream) return false;
  if (recog && mode === which) return true;
  recog?.remove();
  mode = which;
  const r = recog = new client.KaldiRecognizer(ctx().sampleRate, JSON.stringify(GRAMMARS[which]));
  const clean = t => (t || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
  r.on('result', m => { const text = clean(m.result.text); if (r === recog && text && !muted) handler?.({ text, final: true }); });
  r.on('partialresult', m => { const text = clean(m.result.partial); if (r === recog && text && !muted) handler?.({ text, final: false }); });
  return true;
}

export function stopListening() { recog?.remove(); recog = null; mode = null; handler = null; }

/** The coach's own voice must not be heard as an answer. Muting also drops half-heard speech. */
export function mute(on) {
  if (muted === on) return;
  muted = on;
  if (on && recog && client?.ready) { const m = mode, h = handler; recog.remove(); recog = null; mode = null; listen(m, h); }
}
