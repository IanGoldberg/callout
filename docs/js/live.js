// The screens you see during a workout, and the summary after it.
import { html, useState, useEffect, useRef, Icon, IconBtn, Stepper, Sheet, clock, toast } from './ui.js';
import { run, start, close, restoreSound, audio } from './runner.js';
import { fmtW, fmtSecs, loadOf, withRest, expand } from './model.js';
import { ExerciseNote, Picker, RestSheet, RestRow } from './edit.js';
import { findExercise } from './library.js';
import { db, putSession, putWorkout, getWorkout, noteFor } from './store.js';
import { volume, working } from './stats.js';
import { lookOf, Glyph } from './look.js';

export const setText = l => l.kind === 'time' ? `${fmtSecs(l.secs)}${l.weight ? ` · ${fmtW(l.weight)} lb` : ''}` : l.weight ? `${fmtW(l.weight)} × ${l.reps}` : `${l.reps} reps`;
/** "Set 2 of 3", or "Warm-up 1 of 2" */
const setName = (warm, n) => `${warm ? 'Warm-up' : 'Set'} ${n}`;
const soFar = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
const PR = { weight: 'Heaviest yet', e1rm: 'New record', reps: 'Most reps', time: 'Longest yet' };
export const Rec = ({ pr }) => pr && html`<span class="rec"><${Icon} n="star" />${PR[pr]}</span>`;
const target = s => s.kind === 'time' ? fmtSecs(s.target) : s.hi ? `${s.target}-${s.hi}` : String(s.target);

export function SetEditor({ log, title, onSave, onDelete, onClose, inc }) {
  const [v, set] = useState({ weight: log.weight, reps: log.reps, secs: log.secs });
  const put = p => set(x => ({ ...x, ...p }));
  return html`<${Sheet} title=${title || log.name} onClose=${onClose}>
    ${log.kind === 'time' ? html`<${Stepper} label="Seconds" value=${v.secs} step=${5} min=${1} max=${3600} onChange=${secs => put({ secs })} />` : null}
    <${Stepper} label=${log.load === 'pair' ? 'Pounds in each hand' : 'Pounds'} decimal step=${inc} value=${v.weight} onChange=${weight => put({ weight })} />
    ${log.kind === 'reps' ? html`<${Stepper} label=${log.perSide ? 'Reps each side' : 'Reps'} value=${v.reps} max=${300} onChange=${reps => put({ reps })} />` : null}
    <button class="btn go" onClick=${() => { onSave(log.kind === 'time' ? { weight: v.weight, secs: v.secs } : { weight: v.weight, reps: v.reps }); onClose(); }}>Save set</button>
    ${onDelete && html`<button class="btn plain bad" onClick=${() => { onDelete(); onClose(); }}>Delete set</button>`}</${Sheet}>`;
}

function Mic({ s }) {
  if (!s.voice || s.s.paused && !s.voice) return null;
  const a = s.ask, hot = !!a?.listening;
  const text = a ? (a.heard && hot ? a.heard : hot ? 'Listening' : 'Coach is asking') : s.s.paused ? 'Say “ready”' : s.phase === 'work' ? (s.step?.kind === 'time' ? null : 'Say “done”') : 'Say “ready” to start early';
  const talking = audio.isSpeaking();
  return text && html`<div class=${`mic ${hot && !talking ? 'hot' : ''} ${talking ? '' : 'on'}`} style=${`--lv:${Math.min(1, run.level * 12).toFixed(2)}`} aria-live="off"><${Icon} n="mic" /><span>${talking && !a ? 'Coach is talking' : text}</span><u></u></div>`;
}

function Plan({ s, onClose, setSwap, setRest }) {
  const [edit, setEdit] = useState(null), [end, setEnd] = useState(false);
  const groups = []; const add = (key, name) => groups.find(g => g.key === key && g.name === name) || (groups.push({ key, name, logs: [], left: 0 }), groups.at(-1));
  for (const l of s.s.logs) add(l.key, l.name).logs.push(l);
  for (const x of s.s.steps.slice(s.s.i)) { const g = add(x.key, x.name); g.left++; if (!x.warm) g.rest = x.rest; }
  if (edit) return html`<${SetEditor} log=${edit} title=${`${edit.name}, ${setName(edit.warm, s.setNumber(edit).n).toLowerCase()}`} inc=${s.settings.inc} onClose=${() => setEdit(null)} onSave=${p => s.editLog(edit, p)} onDelete=${() => s.removeLog(edit)} />`;
  if (end) return html`<${Sheet} title="End workout?" onClose=${() => setEnd(false)}>
    <p>${s.s.logs.length ? `Your ${s.s.logs.length} finished ${s.s.logs.length === 1 ? 'set' : 'sets'} will be saved.` : 'No sets finished yet, so nothing will be saved.'}</p>
    <button class="btn go" onClick=${() => { onClose(); s.stop(); }}>End workout</button><button class="btn" onClick=${() => setEnd(false)}>Keep going</button></${Sheet}>`;
  const act = f => () => { f(); onClose(); };
  return html`<${Sheet} title="This workout" onClose=${onClose}>
    ${s.step && html`<div class="sec"><h3>${s.step.name}</h3><div class="two">
      <button class="btn" onClick=${() => { onClose(); setSwap(true); }}>Swap</button><button class="btn" onClick=${act(() => { s.addSet(); toast('One more set added'); })}>Add a set</button>
      <button class="btn" onClick=${act(() => s.skipSet())}>Skip set</button><button class="btn" onClick=${act(() => s.skipExercise())}>Skip exercise</button></div>
      <${ExerciseNote} name=${s.step.name} /><${HowTo} name=${s.step.name} /></div>`}
    <ul class="list">${groups.map(g => html`<li class="row" style="align-items:flex-start"><div class="t"><b>${g.name}</b>
      <div class="chips" style="margin-top:8px">${g.logs.map(l => html`<button onClick=${() => setEdit(l)} aria-label=${`Edit ${l.warm ? 'warm-up ' : ''}${setText(l)}`}>${l.warm ? 'Warm-up ' : ''}${setText(l)}${l.pr ? ' ★' : ''}${l.check ? ' ?' : ''}</button>`)}</div>
      ${g.left ? html`<span class="s" style="margin-top:6px">${g.left} ${g.left === 1 ? 'set' : 'sets'} to go</span><${RestRow} label="Rest" name=${g.name} secs=${g.rest ?? 0} onClick=${() => { onClose(); setRest({ key: g.key, name: g.name, secs: g.rest }); }} />` : null}</div></li>`)}</ul>
    <button class="btn bad" onClick=${() => setEnd(true)}>End workout</button></${Sheet}>`;
}

export function HowTo({ name }) {
  const e = findExercise(name); if (!e) return null;
  return html`<ol class="how">${e.steps.map(x => html`<li>${x}</li>`)}</ol>`;
}

function LogCard({ s }) {
  const last = s.lastLog(), [pick, setPick] = useState(null);
  useEffect(() => setPick(null), [last]);
  if (!last) return null;
  const l = s.s.logs.includes(pick) ? pick : last, { n, of } = s.setNumber(l);
  const done = s.s.logs.filter(x => x.key === l.key && x.name === l.name && !x.warm === !l.warm), inc = s.settings.inc;
  return html`<section class="log" aria-label="Log your set"><div class="lt"><div><span class="fade">${l === last ? 'You just did' : 'Changing an earlier set'}</span><b>${l.name}</b></div><div class="setn"><b>${setName(l.warm, n)}</b><span class="fade">of ${of}</span></div></div>
    ${l.pr ? html`<span class="rec" style="color:inherit"><${Icon} n="star" />${PR[l.pr]}</span>` : l.check ? html`<span style="font-weight:600">Not heard clearly. Is this right?</span>` : null}
    ${l.kind === 'time' ? html`<div class="two"><${Stepper} label="Seconds" value=${l.secs} step=${5} min=${1} max=${3600} onChange=${secs => s.editLog(l, { secs })} />${l.load !== 'bw' && html`<${Stepper} label="Pounds" decimal step=${inc} value=${l.weight} onChange=${weight => s.editLog(l, { weight })} />`}</div>`
    : html`<div class=${l.load === 'bw' ? '' : 'two'}>${l.load !== 'bw' && html`<${Stepper} label=${l.load === 'pair' ? 'Pounds each hand' : 'Pounds'} name="pounds" decimal step=${inc} value=${l.weight} onChange=${weight => s.editLog(l, { weight })} />`}
      <${Stepper} label=${l.perSide ? 'Reps each side' : 'Reps'} name="reps" value=${l.reps} max=${300} onChange=${reps => s.editLog(l, { reps })} /></div>`}
    ${done.length > 1 && html`<div class="sets" role="group" aria-label="Sets of this exercise">${done.map(x => { const k = s.setNumber(x).n; return html`<button aria-pressed=${x === l} aria-label=${`${setName(l.warm, k)} ${setText(x)}`} onClick=${() => setPick(x === last ? null : x)}><span>${setName(l.warm, k)}</span>${' '}<b class="num">${setText(x)}</b></button>`; })}</div>`}</section>`;
}

const MyNote = ({ name }) => { const t = noteFor(name); return t && html`<div class="mynote"><${Icon} n="note" /><span>${t}</span></div>`; };

/** While lifting: what the last set was saved as, one tap from fixing it */
function LastSet({ s }) {
  const [open, setOpen] = useState(false), l = s.lastLog(); if (!l) return null;
  const { n } = s.setNumber(l), same = s.step?.key === l.key, which = setName(l.warm, n), what = same ? which : `${l.name}, ${which.toLowerCase()}`;
  return html`<button class="lastset" onClick=${() => setOpen(true)}><${Icon} n="check" /><span>${what}: <b class="num">${setText(l)}</b></span><u>Edit</u></button>
    ${open && html`<${SetEditor} log=${l} title=${`${l.name}, ${which.toLowerCase()}`} inc=${s.settings.inc} onClose=${() => setOpen(false)} onSave=${p => s.editLog(l, p)} />`}`;
}

/** Change a rest during a workout, and keep it for next time if this is one of your workouts */
function LiveRest({ s, at, onClose }) {
  const w = getWorkout(s.s.workoutId), same = w && !at.warm && expand(w).some(x => x.key === at.key && (x.name === at.name || s.s.swaps?.[at.key]));
  const save = (secs, keep) => { s.setRest(at.key, secs, at.warm); if (same && keep) putWorkout(withRest(w, at.key, secs)); };
  return html`<${RestSheet} title=${`Rest after ${at.name}`} value=${at.secs} onClose=${onClose} onSave=${save} option=${same ? { title: 'Keep for next time', sub: `Saves it in ${w.name}`, on: true } : null} />`;
}

/** Empties as the time runs out */
const Ring = ({ part, children }) => html`<div class="ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" /><circle class="fill" cx="50" cy="50" r="47" pathLength="1" style=${`stroke-dashoffset:${1 - Math.max(0, Math.min(1, part))}`} /></svg>${children}</div>`;

/** A short celebration, once for each set that beats a record */
function Record({ s }) {
  const seen = useRef(null), [show, setShow] = useState(null);
  const l = s.s.logs.findLast(x => x.pr);
  seen.current ||= new Set(s.s.logs.filter(x => x.pr).map(x => x.at));
  useEffect(() => { if (l && !seen.current.has(l.at)) { seen.current.add(l.at); setShow(l); } }, [l?.at, l?.pr]);
  useEffect(() => { if (!show) return; const t = setTimeout(() => setShow(null), 3200); return () => clearTimeout(t); }, [show]);
  return html`<div class="record" role="status">${show && html`<div class="badge" key=${show.at}><${Icon} n="star" /><div><b>${PR[show.pr] || 'New record'}</b><span>${show.name} ${setText(show)}</span></div></div>${Array.from({ length: 22 }, (_, i) => html`<i key=${`${show.at}${i}`} class=${`c${i % 8}`} style=${`--a:${(i * 137) % 360}deg;--d:${110 + (i * 53) % 120}px;--s:${(i % 5) * 30}ms`}></i>`)}`}</div>`;
}

export function Live() {
  const [, force] = useState(0), [plan, setPlan] = useState(false), [swap, setSwap] = useState(false), [rest, setRest] = useState(null);
  useEffect(() => { const f = () => force(n => n + 1); run.subs.add(f); return () => run.subs.delete(f); }, []);
  const s = run.session, st = s?.step;
  if (run.stage === 'done') return html`<${Summary} />`;
  if (run.stage !== 'live' || !s) return html`<${Loading} />`;
  const paused = !!s.s.paused, work = s.phase === 'work';
  const total = s.s.steps.length, left = s.remaining();
  const top = html`<div class="segs" role="img" aria-label=${`${s.s.i} of ${total} sets done`}>${s.s.steps.map((_, i) => html`<i class=${i < s.s.i ? 'd' : ''}></i>`)}</div>
    <div class="top"><span style="width:64px"><${IconBtn} n="list" label="Workout plan" onClick=${() => setPlan(true)} /></span><span class="mid num">${paused ? 'Paused' : `${total - s.s.i} ${total - s.s.i === 1 ? 'set' : 'sets'} left`}</span>
    <span class="num fade" style="width:64px;text-align:right;padding-right:8px" aria-label="Time so far">${soFar(Math.floor((Date.now() - s.s.start) / 1000))}</span></div>`;
  const scene = paused ? 'p' : `${s.phase}${s.s.i}`;
  let body, acts;
  if (work && st) {
    const timed = st.kind === 'time';
    const half = s.s.len / 2, side = st.perSide && s.s.len != null ? (s.elapsed() < half ? 1 : 2) : 0;
    const shown = timed ? (side === 1 ? left - half : left) : null;
    body = html`<div class="now" key=${scene}><h1 class="name">${st.name}</h1><div class="fade" style="font-weight:600">${setName(st.warm, st.round + 1)} of ${st.rounds}${side ? ` · side ${side}` : st.perSide ? ' · each side' : ''}</div><${MyNote} name=${st.name} />
      ${timed ? html`<${Ring} part=${side ? shown / half : left / s.s.len}><div class="huge" role="timer">${clock(shown)}</div></${Ring}>${st.weight ? html`<div class="meta">${fmtW(st.weight)} lb</div>` : null}`
      : html`<div class="pairs" style=${`--ch:${Math.max(3, (st.weight ? fmtW(st.weight).length + 0.4 : 0) + target(st).length)}`}>${st.weight ? html`<div><span class="huge">${fmtW(st.weight)}</span><span>${st.load === 'pair' ? 'lb each hand' : 'pounds'}</span></div>` : null}<div><span class="huge">${target(st)}</span><span>reps</span></div></div>
        <div class="meta num" style="margin-top:8px">${clock(Math.floor(s.elapsed()))}${s.elapsed() < 60 ? 's' : ''}</div>`}
      <${Mic} s=${s} /></div><${LastSet} s=${s} />`;
    acts = html`<div class="acts"><button aria-label="Pause" onClick=${() => paused ? s.resume() : s.pause()}><${Icon} n=${paused ? 'play' : 'pause'} /></button>
      <button class="main" onClick=${() => paused ? s.resume() : s.endWork(true)}>${paused ? 'Resume' : 'Done'}</button><button aria-label="Skip this set" onClick=${() => s.skipSet()}>Skip</button></div>`;
  } else if (st) {
    const fresh = s.s.first || !s.lastLog();
    const again = !s.isNew(st), prev = s.s.steps[s.s.i - 1];
    body = html`<div class="now" key=${scene}>${fresh ? html`<div class="fade" style="font-weight:600">First up</div><h1 class="name">${st.name}</h1><div class="meta">${st.warm ? 'Warm-up ' : ''}${st.rounds} × ${target(st)}${st.perSide ? ' each side' : ''}${st.weight ? ` · ${fmtW(st.weight)} lb` : ''}</div><${MyNote} name=${st.name} />` :  null}
      <${Ring} part=${left / s.s.len}><div class="huge" role="timer">${clock(left)}</div>${!fresh && html`<button class="restbtn" aria-label=${`Rest ${fmtSecs(prev.rest)}. Change`} onClick=${() => setRest({ key: prev.key, name: prev.name, secs: prev.rest, warm: prev.warm })}><span class="meta">Rest</span>${' '}<span class="num">${fmtSecs(prev.rest)}</span><${Icon} n="edit" /></button>`}</${Ring}><${Mic} s=${s} /></div>
      ${!fresh && html`<${LogCard} s=${s} /><div class="up"><div><span class="fade">Up next</span><b>${st.name}</b></div><div style="text-align:right"><span class="fade">${st.warm || again ? `${setName(st.warm, st.round + 1)} of ${st.rounds}` : st.group > 1 ? `Round ${st.round + 1} of ${st.rounds}` : `${st.rounds} sets`}</span><b class="num">${st.weight ? `${fmtW(st.weight)} × ` : ''}${target(st)}</b></div></div>`}`;
    acts = html`<div class="acts"><button aria-label=${paused ? 'Resume' : 'Pause'} onClick=${() => paused ? s.resume() : s.pause()}><${Icon} n=${paused ? 'play' : 'pause'} /></button>
      <button class="main" onClick=${() => paused ? s.resume() : s.startSoon()}>${paused ? 'Resume' : 'Start set'}</button><button aria-label="+30s of rest" onClick=${() => s.addRest(30)}>+30s</button></div>`;
  } else {
    body = html`<div class="now" key=${scene}><h1 class="name">Last set done</h1><${Mic} s=${s} /></div><${LogCard} s=${s} />`;
    acts = html`<div class="acts" style="grid-template-columns:1fr"><button class="main" onClick=${() => { if (s.ask) s.confirmLog(); s.finishing(); }}>Finish</button></div>`;
  }
  return html`<main class=${`live ${paused ? 'paused' : work ? 'work' : 'rest'} ${!work && s.lastLog() ? 'restlog' : ''}`}>${top}${body}${acts}<${Record} s=${s} />
    ${!run.sound && html`<button class="soundoff" onClick=${restoreSound}>Tap to turn the coach's sound back on</button>`}</main>
    ${plan && html`<${Plan} s=${s} onClose=${() => setPlan(false)} setSwap=${setSwap} setRest=${setRest} />`}
    ${rest && html`<${LiveRest} s=${s} at=${rest} onClose=${() => setRest(null)} />`}
    ${swap && html`<${Picker} title="Swap for" onClose=${() => setSwap(false)} onPick=${it => { s.swap({ ...it, load: loadOf(it) }); setSwap(false); }} />`}`;
}

function Loading() {
  const again = o => start({ ...run.retry, ...o });
  const [msg, sub] = { mic: ["The microphone isn't allowed", 'To answer by voice, allow the microphone for this app in your phone settings, then try again. You can also tap to log.'], offline: ["You're offline", 'The voice engine needs to download once. Connect and try again, or tap to log for now.'],
    unsupported: ["This browser can't listen", 'You can still get the full coach and tap to log your sets.'], engine: ["The voice engine didn't start", 'Try again, or tap to log for now.'] }[run.why] || [];
  if (run.stage === 'novoice') return html`<main class="live"><div class="load"><h1>${msg}</h1><p>${sub}</p><button class="btn go xl" onClick=${() => again({ tapOnly: true })}>Tap to log</button>${run.why !== 'unsupported' && html`<button class="btn" onClick=${() => again()}>Try again</button>`}<button class="btn plain" style="color:inherit" onClick=${close}>Cancel</button></div></main>`;
  return html`<main class="live"><div class="load"><h1>${run.stage === 'download' ? 'Getting the voice engine' : 'Getting ready'}</h1>
    ${run.stage === 'download' ? html`<p>About 45 MB, one time only. After this it works offline.</p><div class="prog" role="progressbar" aria-valuenow=${Math.round(run.progress * 100)}><i style=${`width:${run.progress * 100}%`}></i></div><button class="btn" onClick=${() => again({ tapOnly: true })}>Tap to log instead</button>` : null}
    <button class="btn plain" style="color:inherit" onClick=${close}>Cancel</button></div></main>`;
}

export function SessionSets({ session, inc }) {
  const [edit, setEdit] = useState(null);
  const groups = []; session.sets.forEach((l, i) => { const g = groups.find(x => x.name === l.name); (g || (groups.push({ name: l.name, sets: [] }), groups.at(-1))).sets.push([l, i]); });
  const write = sets => putSession({ ...session, sets });
  return html`<div class="sec">${groups.map(g => html`<section class="note"><h2>${g.name}</h2><div class="chips">${g.sets.map(([l, i]) => html`<button onClick=${() => setEdit(i)} aria-label=${`Edit ${l.warm ? 'warm-up ' : ''}${setText(l)}`}>${l.warm ? 'Warm-up ' : ''}${setText(l)}</button>`)}</div>
      ${g.sets.some(([l]) => l.pr) && html`<${Rec} pr=${g.sets.findLast(([l]) => l.pr)[0].pr} />`}${g.sets.some(([l]) => l.check) && html`<span class="chk">${g.sets.filter(([l]) => l.check).length === 1 ? 'One set' : 'Some sets'} not heard, using the plan. Tap to fix.</span>`}</section>`)}
    ${edit !== null && session.sets[edit] && html`<${SetEditor} log=${session.sets[edit]} inc=${inc} onClose=${() => setEdit(null)}
      onSave=${p => write(session.sets.map((x, i) => i === edit ? (({ check, ...r }) => ({ ...r, ...p }))(x) : x))} onDelete=${session.sets.length > 1 ? () => write(session.sets.filter((_, i) => i !== edit)) : null} />`}</div>`;
}
export function SessionStats({ session }) {
  const v = Math.round(volume(session.sets)), m = Math.max(1, Math.round((session.end - session.start) / 60000)), prs = session.sets.filter(x => x.pr).length;
  return html`<div class="stats"><div><b class="num">${m}</b><span>${m === 1 ? 'minute' : 'minutes'}</span></div><div><b class="num">${working(session.sets).length}</b><span>${working(session.sets).length === 1 ? 'set' : 'sets'}</span></div>${prs ? html`<div><b class="num">${prs}</b><span>${prs === 1 ? 'record' : 'records'}</span></div>` : html`<div><b class="num">${v.toLocaleString('en-US')}</b><span>pounds lifted</span></div>`}</div>`;
}

/** Everything worth bragging about on one card, sized for a screenshot */
function Finish({ r }) {
  const v = Math.round(volume(r.sets)), m = Math.max(1, Math.round((r.end - r.start) / 60000)), n = working(r.sets).length, prs = r.sets.filter(x => x.pr).length;
  const best = new Map(); for (const l of working(r.sets)) { const b = best.get(l.name); if (!b || (l.pr && !b.pr) || (!l.pr === !b.pr && (l.weight - b.weight || l.reps - b.reps || l.secs - b.secs) > 0)) best.set(l.name, l); }
  const top = [...best.values()], one = (k, w) => `${w}${k === 1 ? '' : 's'}`;
  return html`<section class="finish"><${Glyph} n=${lookOf(r).icon} /><p>${new Date(r.start).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p><h1>Good work.</h1><h2>${r.name}</h2>
    <div class="big"><b class="num">${v ? v.toLocaleString('en-US') : n}</b><span>${v ? 'pounds lifted' : `${one(n, 'set')} done`}</span></div>
    <div class="stats">${v ? html`<div><b class="num">${n}</b><span>${one(n, 'set')}</span></div>` : null}<div><b class="num">${m}</b><span>${one(m, 'minute')}</span></div><div class=${prs ? 'hot' : ''}><b class="num">${prs}</b><span>${one(prs, 'record')}</span></div></div>
    <ul>${top.slice(0, 6).map(l => html`<li><span>${l.name}</span>${l.pr && html`<${Icon} n="star" />`}<b class="num">${setText(l)}</b></li>`)}</ul>${top.length > 6 && html`<p>and ${top.length - 6} more</p>`}
    <div class="brand">RepCheck</div></section>`;
}

function Summary() {
  const r = db.sessions.find(x => x.id === run.result.id) || run.result, w = getWorkout(r.workoutId), swaps = run.session?.s.swaps;
  const [kept, setKept] = useState(false);
  const keep = () => {
    putWorkout({ ...w, blocks: w.blocks.map((b, bi) => ({ ...b, items: b.items.map((it, ii) => { const x = swaps[`${bi}.${ii}`]; if (!x) return it; const { weight, load, perSide, hi, ...rest } = it; return { ...rest, name: x.name, kind: x.kind, ...(x.perSide ? { perSide: true } : {}), target: x.kind === it.kind ? it.target : x.kind === 'time' ? 30 : 10, ...(x.kind === it.kind && hi ? { hi } : {}) }; }) })) });
    setKept(true); toast('Workout updated');
  };
  return html`<main class="page act" style="min-height:100dvh"><${Finish} r=${r} />
    ${swaps && w && !kept && html`<div class="note"><b>Keep the swap in ${w.name}?</b><p class="soft">${Object.values(swaps).map(x => x.name).join(', ')} would replace the original.</p><button class="btn" onClick=${keep}>Keep it</button></div>`}
    <${SessionSets} session=${r} inc=${db.settings.inc} />
    <div class="dock"><button class="btn go xl" onClick=${close}>Done</button></div></main>`;
}
