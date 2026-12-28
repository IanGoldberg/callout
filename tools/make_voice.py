"""Record the coach. Turns phrases.json into one audio pack per voice.

Usage: python make_voice.py phrases.json kokoro.onnx voices.bin out_dir voice_id pack_name
If the pack already exists, only phrases it lacks are recorded and added.
A pack is all clips joined as MP3 bytes plus a JSON index of [offset, length] by phrase.
"""
import io, json, os, re, subprocess, sys
import numpy as np
from kokoro_onnx import Kokoro
import onnxruntime as ort

phrases, model, voices, out, voice, name = sys.argv[1:7]
opts = ort.SessionOptions(); opts.intra_op_num_threads = 2
k = Kokoro.from_session(ort.InferenceSession(model, opts, providers=["CPUExecutionProvider"]), voices)

SAY = {"0": "zero", "Superset.": "Super set.", "Romanian deadlift.": "Romanian dead lift."}

def spoken(t):
    t = SAY.get(t, t)
    return t if re.search(r"[.?!]$", t) else t + ","

def trim(a, sr):
    loud = np.where(np.abs(a) > 0.012)[0]
    if not len(loud): return a
    s, e = max(0, loud[0] - int(.02 * sr)), min(len(a), loud[-1] + int(.06 * sr))
    a = a[s:e].copy(); f = int(.008 * sr)
    a[:f] *= np.linspace(0, 1, f); a[-f:] *= np.linspace(1, 0, f)
    return a

blob, index = io.BytesIO(), {}
if os.path.exists(f"{out}/{name}.json"):
    index = json.load(open(f"{out}/{name}.json")); blob.write(open(f"{out}/{name}.bin", "rb").read())
for i, p in enumerate(json.load(open(phrases))):
    if p in index: continue
    a, sr = k.create(spoken(p), voice=voice, speed=1.08, lang="en-us")
    a = trim(np.asarray(a, dtype=np.float32), sr)
    rms = np.sqrt(np.mean(a[np.abs(a) > 0.01] ** 2)) if len(a) else 1
    a = np.clip(np.tanh(a * min(0.16 / max(rms, 1e-4), 8) * 1.1), -.98, .98)
    mp3 = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-",
                          "-c:a", "libmp3lame", "-b:a", "48k", "-write_xing", "0", "-f", "mp3", "-"],
                         input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    index[p] = [blob.tell(), len(mp3), round(len(a) / sr, 3)]
    blob.write(mp3)
    if i % 100 == 0: print(name, i, flush=True)
open(f"{out}/{name}.bin", "wb").write(blob.getvalue())
json.dump(index, open(f"{out}/{name}.json", "w"), separators=(",", ":"))
print(name, "done", blob.tell())
