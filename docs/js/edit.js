// Making and changing workouts.
import { html, useState, useEffect, useRef, Icon, IconBtn, Stepper, Seg, Sheet, Toggle, NoteField, SaveBar, toast, go } from './ui.js';
import { newItem, newBlock, describe, switchRest, warmRest, describeWarm, blockLabel, uid, parseWorkoutText, fmtSecs, loadOf, expand, withRest, withAllRest } from './model.js';
import { searchExercises, findExercise, EQUIP_LABEL, MUSCLES } from './library.js';
import { db, putWorkout, noteFor, setNote } from './store.js';
import { COLOR_NAMES, ICONS, lookOf, Glyph } from './look.js';
import { codeIn, decode } from './share.js';

export function Picker({ title = 'Add exercise', onPick, onClose }) {
  const [q, setQ] = useState(''), [m, setM] = useState('');
  let list = searchExercises(q, db.settings.equipment); if (m) list = list.filter(e => e.muscles.includes(m));
  const mine = new Set(['bw', ...db.settings.equipment]), exact = q.trim() && findExercise(q);
  const custom = html`<button class="row" onClick=${() => onPick(newItem(q))}><${Icon} n="plus" /><span class="t"><b>Add “${q.trim()}”</b><span class="s">Your own exercise</span></span></button>`;
  return html`<${Sheet} title=${title} onClose=${onClose} tall><input class="text" type="search" placeholder="Search, or type your own" aria-label="Search exercises" value=${q} onInput=${e => setQ(e.target.value)} autocomplete="off" autocapitalize="off" />
    <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;margin:0 -18px;padding:2px 18px;flex:none">${MUSCLES.map(x => html`<button style="flex:none" aria-pressed=${m === x} onClick=${() => setM(m === x ? '' : x)}>${x}</button>`)}</div>
    <div class="list" style="flex:none">${list.map(e => html`<button class="row" key=${e.id} onClick=${() => onPick(newItem(e.name))}><span class="t"><b>${e.name}</b><span class="s">${e.muscles.join(', ')}${e.equip.every(x => mine.has(x)) ? '' : ` · needs ${e.equip.filter(x => !mine.has(x)).map(x => EQUIP_LABEL[x].toLowerCase()).join(' and ')}`}</span></span><${Icon} n="plus" /></button>`)}
    ${q.trim().length > 1 && !exact ? custom : null}</div>
    ${!list.length && q.trim().length < 2 ? html`<p class="soft">Nothing here yet.</p>` : null}</${Sheet}>`;
}

const PRESETS = [30, 45, 60, 90, 120, 180];
/** Pick a rest. onSave(seconds, on) where on is the state of the optional switch: { title, sub, on } */
export function RestSheet({ title, value, onSave, onClose, option }) {
  const [v, set] = useState(value), [on, setOn] = useState(!!option?.on);
  return html`<${Sheet} title=${title} onClose=${onClose}>
    <div class="chips three">${PRESETS.map(x => html`<button aria-pressed=${v === x} onClick=${() => set(x)}>${fmtSecs(x)}</button>`)}</div>
    <${Stepper} label="Rest, seconds" name="rest seconds" value=${v} step=${5} min=${0} max=${900} onChange=${set} />
    ${option && html`<div class="list"><${Toggle} title=${option.title} sub=${option.sub} on=${on} onChange=${setOn} /></div>`}
    <button class="btn go" onClick=${() => { onSave(v, on); onClose(); }}>Save rest</button></${Sheet}>`;
}
export const ALL_REST = { title: 'Use it for every exercise', sub: 'The same rest through the whole workout' };
/** What the rest after an exercise is called: its place in a superset decides */
export const restLabel = (b, i) => b.items.length === 1 ? 'Rest between sets' : i < b.items.length - 1 ? `Rest before ${b.items[i + 1].name}` : 'Rest between rounds';
export const RestRow = ({ label, name, secs, onClick }) => html`<button class="restrow" aria-label=${`${label} ${fmtSecs(secs)}, ${name}. Change`} onClick=${onClick}><${Icon} n="clock" /><span>${label}</span>${' '}<b class="num">${fmtSecs(secs)}</b><${Icon} n="edit" /></button>`;

export const ExerciseNote = ({ name }) => html`<${NoteField} key=${name} label="Your note (optional)" placeholder="Like “bench on notch 3”" value=${noteFor(name)} onSave=${t => setNote(name, t)} />`;

/** Lighter sets before the real ones, each with its own weight and reps */
function WarmUps({ block, item, put }) {
  const warm = item.warm || [], time = item.kind === 'time', load = loadOf(item), inc = db.settings.inc;
  const change = (i, p) => put({ warm: warm.map((x, j) => j === i ? { ...x, ...p } : x) });
  const add = () => { const k = warm.length, part = Math.min(.8, .5 + .15 * k); put({ warm: [...warm, { weight: item.weight ? Math.max(inc, Math.floor(item.weight * part / inc) * inc) : 0, target: time ? 15 : Math.max(3, 10 - 3 * k) }] }); };
  return html`<section class="sec"><h3>Warm-up sets</h3>${!warm.length && html`<p class="soft">Lighter sets before the real ones. They don't count toward records or progress.</p>`}
    ${warm.map((x, i) => html`<div class="warm" role="group" aria-label=${`Warm-up ${i + 1}`}><div class="wh"><b>Warm-up ${i + 1}</b><${IconBtn} n="trash" label=${`Remove warm-up ${i + 1}`} onClick=${() => { const left = warm.filter((_, j) => j !== i); put(left.length ? { warm: left } : { warm: undefined, warmRest: undefined }); }} /></div>
      <div class=${load === 'bw' ? '' : 'two'}>${load !== 'bw' && html`<${Stepper} label=${load === 'pair' ? 'Pounds, each hand' : 'Pounds'} name=${`warm-up ${i + 1} pounds`} decimal step=${inc} value=${x.weight} onChange=${weight => change(i, { weight })} />`}<${Stepper} label=${time ? 'Seconds' : 'Reps'} name=${`warm-up ${i + 1} ${time ? 'seconds' : 'reps'}`} step=${time ? 5 : 1} min=${1} max=${time ? 3600 : 300} value=${x.target} onChange=${target => change(i, { target })} /></div></div>`)}
    ${load !== 'bw' && warm.some(x => !x.weight) ? html`<p class="soft">Leave a warm-up at 0 pounds and the app picks a light weight for you.</p>` : null}
    ${warm.length ? html`<${Stepper} label="Rest after a warm-up, seconds" name="warm-up rest seconds" step=${5} min=${0} max=${900} value=${warmRest(block, item)} onChange=${v => put({ warmRest: v })} />` : null}
    ${warm.length < 5 && html`<button class="btn" onClick=${add}><${Icon} n="plus" />Add warm-up set</button>`}</section>`;
}

function ItemSheet({ block, at, item, onChange, onBlock, onRemove, onDone, onClose }) {
  const [swap, setSwap] = useState(false), [note, setNoteText] = useState(null);
  const list = Array.isArray(item.target), load = loadOf(item), time = item.kind === 'time';
  if (swap) return html`<${Picker} title="Change exercise" onClose=${() => setSwap(false)} onPick=${n => { onChange({ ...n, ...(item.rest !== undefined ? { rest: item.rest } : {}), target: n.kind === item.kind ? item.target : n.target, ...(item.hi && n.kind === item.kind ? { hi: item.hi } : {}) }); setSwap(false); }} />`;
  const put = p => { const n = { ...item, ...p }; for (const k in n) if (n[k] === undefined) delete n[k]; onChange(n); };
  return html`<${Sheet} title=${item.name} onClose=${onClose}>
    <${Seg} label="Measured in" value=${item.kind} onChange=${k => k !== item.kind && put({ kind: k, target: k === 'time' ? 30 : 10, hi: undefined })} options=${[['reps', 'Reps'], ['time', 'Time']]} />
    <div class="two"><${Stepper} label=${block.items.length > 1 ? 'Rounds' : 'Sets'} value=${block.rounds} min=${1} max=${20} onChange=${rounds => onBlock({ rounds })} />
      ${time ? html`<${Stepper} label="Seconds" value=${list ? item.target[0] : item.target} step=${5} min=${5} max=${3600} onChange=${target => put({ target })} />` : list ? null : html`<${Stepper} label=${item.hi ? 'Reps, from' : 'Reps'} value=${item.target} min=${1} max=${300} onChange=${t => put({ target: t, hi: item.hi && item.hi > t ? item.hi : item.hi ? t + 1 : undefined })} />`}</div>
    ${list && !time && html`<div class="sec"><b>Reps for each set</b><div class="two">${Array.from({ length: block.rounds }, (_, i) => html`<${Stepper} label=${`Set ${i + 1}`} value=${item.target[Math.min(i, item.target.length - 1)]} min=${1} max=${300} onChange=${v => put({ target: Array.from({ length: block.rounds }, (_, j) => j === i ? v : item.target[Math.min(j, item.target.length - 1)]) })} />`)}</div></div>`}
    ${!time && !list && html`<div class="list"><${Toggle} title="Rep range" sub="Go up in weight once you reach the top" on=${!!item.hi} onChange=${v => put({ hi: v ? item.target + 2 : undefined })} /></div>`}
    ${item.hi ? html`<${Stepper} label="Reps, up to" value=${item.hi} min=${item.target + 1} max=${300} onChange=${hi => put({ hi })} />` : null}
    ${load !== 'bw' || item.weight ? html`<${Stepper} label=${load === 'pair' ? 'Starting pounds, each hand (0 = decide later)' : 'Starting pounds (0 = decide later)'} name="starting pounds" decimal step=${db.settings.inc} value=${item.weight || 0} onChange=${w => put({ weight: w || undefined })} />` : null}
    <${Stepper} label=${`${restLabel(block, at)}, seconds`} name="rest seconds" value=${at < block.items.length - 1 ? switchRest(block, item) : block.rest} step=${5} min=${0} max=${900} onChange=${rest => at < block.items.length - 1 ? put({ rest }) : onBlock({ rest })} />
    <div class="list"><${Toggle} title="Each side" sub="Done once per arm or leg" on=${item.perSide} onChange=${v => put({ perSide: v || undefined })} /></div>
    <${WarmUps} block=${block} item=${item} put=${put} />
    <label class="field">Your note (optional)<input class="text" maxlength="160" placeholder="Like “bench on notch 3”" value=${note ?? noteFor(item.name)} onInput=${e => setNoteText(e.target.value)} /></label>
    <button class="btn" onClick=${() => setSwap(true)}>Change exercise</button>
    <button class="btn plain bad" onClick=${onRemove}>Remove exercise</button>
    <${SaveBar} onClick=${() => { if (note !== null) setNote(item.name, note); onDone(); }}>Done</${SaveBar}></${Sheet}>`;
}

export function Editor({ initial, isNew, onDone, onCancel, todayOk }) {
  const [w, setW] = useState(() => structuredClone(initial)), [pick, setPick] = useState(null), [open, setOpen] = useState(null), [leave, setLeave] = useState(false), [rest, setRest] = useState(null), [style, setStyle] = useState(false);
  const first = useRef(JSON.stringify(initial)), dirty = JSON.stringify(w) !== first.current;
  const blocks = fn => setW(x => ({ ...x, blocks: fn(structuredClone(x.blocks)).filter(b => b.items.length) }));
  // In a panel, Done keeps the changes and the X puts things back as they were
  const before = useRef(null), openItem = at => { before.current = w; setOpen(at); }, openStyle = () => { before.current = w; setStyle(true); };
  const undo = () => { setW(before.current); setOpen(null); setStyle(false); };
  const add = it => { if (pick === 'new') blocks(b => [...b, newBlock(it, it.kind === 'time' ? { rest: 45 } : {})]); else blocks(b => { b[pick].items.push(it); return b; }); setPick(null); toast(`${it.name} added`); };
  const done = today => { if (!w.blocks.length) return toast('Add an exercise first'); onDone({ ...w, name: w.name.trim() || 'My workout' }, today); };
  const look = isNew && w.color === undefined ? { ...lookOf(w), color: null } : lookOf(w);
  const o = open && w.blocks[open[0]]?.items[open[1]];
  return html`<main class="page sub act"><div class="bar"><${IconBtn} n="x" label="Cancel" onClick=${() => dirty ? setLeave(true) : onCancel()} /><h1 style="font:600 18px/1 Barlow,sans-serif">${isNew ? 'New workout' : 'Edit workout'}</h1><span style="width:48px"></span></div>
    <label class="field">Name<input class="text" value=${w.name} maxlength="60" placeholder="My workout" onInput=${e => setW({ ...w, name: e.target.value })} /></label>
    <button class="row lookrow" onClick=${openStyle}><span class=${`tile ${look.color === null ? 'none' : `c${look.color}`}`}><${Glyph} n=${look.icon} /></span><span class="t"><b>Color and icon</b></span><${Icon} n="right" /></button>
    ${w.blocks.map((b, i) => html`<section class="block">${b.items.length > 1 && html`<div class="tag"><span>${blockLabel(b)}</span><span>${b.rounds} rounds</span></div>`}
      ${b.items.map((it, j) => html`<button class="row" onClick=${() => openItem([i, j])}><span class="t"><b>${it.name}</b><span class="s num">${describe(it, b.items.length > 1 ? 0 : b.rounds)}</span>${it.warm && html`<span class="s num">Warm-up: ${describeWarm(it)}</span>`}</span><${Icon} n="right" /></button>
        <${RestRow} label=${restLabel(b, j)} name=${it.name} secs=${j < b.items.length - 1 ? switchRest(b, it) : b.rest} onClick=${() => setRest([i, j])} />`)}
      <div class="foot"><button aria-label=${`Move ${b.items[0].name} up`} disabled=${!i} onClick=${() => blocks(x => { [x[i - 1], x[i]] = [x[i], x[i - 1]]; return x; })}><${Icon} n="up" /></button><button aria-label=${`Move ${b.items[0].name} down`} disabled=${i === w.blocks.length - 1} onClick=${() => blocks(x => { [x[i + 1], x[i]] = [x[i], x[i + 1]]; return x; })}><${Icon} n="down" /></button>
        ${b.items.length > 1 ? html`<button onClick=${() => blocks(x => { x.splice(i, 1, ...b.items.map(({ rest, ...it }) => ({ rounds: b.rounds, rest: rest ?? b.rest, items: [it] }))); return x; })}>Split apart</button>` : null}<button onClick=${() => setPick(i)}>${b.items.length > 1 ? 'Add' : 'Make superset'}</button></div></section>`)}
    <button class="btn" onClick=${() => setPick('new')}><${Icon} n="plus" />Add exercise</button>
    <div class="dock">${todayOk ? html`<div class="two"><button class="btn" onClick=${() => done(true)}>Just for today</button><button class="btn go" onClick=${() => done(false)}>Save</button></div>` : html`<button class="btn go xl" onClick=${() => done(false)}>Save workout</button>`}</div></main>
    ${pick !== null && html`<${Picker} title=${pick === 'new' ? 'Add exercise' : 'Pair with'} onClose=${() => setPick(null)} onPick=${add} />`}
    ${o && html`<${ItemSheet} block=${w.blocks[open[0]]} at=${open[1]} item=${o} onDone=${() => setOpen(null)} onClose=${undo} onChange=${n => blocks(b => { b[open[0]].items[open[1]] = n; return b; })} onBlock=${p => blocks(b => { Object.assign(b[open[0]], p); return b; })} onRemove=${() => { blocks(b => { b[open[0]].items.splice(open[1], 1); return b; }); setOpen(null); }} />`}
    ${rest && html`<${RestSheet} title=${w.blocks[rest[0]].items[rest[1]].name} value=${expand(w).find(s => !s.warm && s.key === rest.join('.')).rest} option=${ALL_REST} onClose=${() => setRest(null)} onSave=${(v, all) => setW(x => all ? withAllRest(x, v) : withRest(x, rest.join('.'), v))} />`}
    ${style && html`<${Sheet} title="Color and icon" onClose=${undo}>
    <div class="field"><span>Color</span><div class="colors" role="group" aria-label="Color">${COLOR_NAMES.map((n, i) => html`<button type="button" class=${`c${i}`} aria-label=${n} aria-pressed=${look.color === i} onClick=${() => setW({ ...w, color: i })}>${look.color === i && html`<${Glyph} n=${look.icon} />`}</button>`)}</div></div>
    <div class="field"><span>Icon</span><div class="icons" role="group" aria-label="Icon">${Object.entries(ICONS).map(([k, [n]]) => html`<button type="button" aria-label=${n} aria-pressed=${look.icon === k} class=${look.color === null ? '' : `c${look.color}`} onClick=${() => setW({ ...w, icon: k })}><${Glyph} n=${k} /></button>`)}</div></div>
    <${SaveBar} onClick=${() => setStyle(false)}>Done</${SaveBar}></${Sheet}>`}
    ${leave && html`<${Sheet} title="Discard changes?" onClose=${() => setLeave(false)}><button class="btn bad" onClick=${onCancel}>Discard</button><button class="btn" onClick=${() => setLeave(false)}>Keep editing</button></${Sheet}>`}`;
}

const EXAMPLE = `Push day

Bench press 4x8 @ 50, rest 90s
Overhead press 3x10

Superset, 3 rounds, rest 60s
- Lateral raise 12
- Curls 10`;
export function Paste({ onClose }) {
  const [t, setT] = useState(''), [found, setFound] = useState([]);
  useEffect(() => { let on = true; const c = codeIn(t); if (c) decode(c).then(w => on && setFound(w ? [w] : [])); else setFound(parseWorkoutText(t)); return () => { on = false; }; }, [t]);
  const keep = (wi, bi, ii) => setFound(f => f.map((w, a) => a !== wi ? w : { ...w, blocks: w.blocks.map((b, c) => c !== bi ? b : { ...b, items: b.items.map(({ typed, ...it }, d) => d !== ii ? { ...it, ...(typed ? { typed } : {}) } : { ...it, name: typed }) }) }));
  const plain = w => ({ ...w, id: uid(), blocks: w.blocks.map(b => ({ ...b, items: b.items.map(({ typed, ...it }) => it) })) });
  const save = async () => { for (const w of [...found].reverse()) await putWorkout(plain(w)); onClose(); if (found.length === 1) go(`/w/${db.workouts[0].id}`); else toast(`${found.length} workouts added`); };
  const clip = async () => { try { const x = await navigator.clipboard.readText(); if (x) setT(x); else toast('Nothing copied yet'); } catch { toast('Press and hold in the box, then tap Paste'); } };
  return html`<${Sheet} title="Paste a workout" onClose=${onClose} tall><p class="soft">Paste from your notes, or a RepCheck link someone sent you. One exercise per line.</p>
    <textarea aria-label="Workout text" placeholder=${EXAMPLE} value=${t} onInput=${e => setT(e.target.value)} autocapitalize="sentences" style="flex:none"></textarea>
    ${!t && html`<button class="btn" onClick=${clip}><${Icon} n="copy" />Paste from clipboard</button>`}
    ${t.trim() && !found.length ? html`<p class="chk" role="status">No exercises found yet. Try a line like “Goblet squat 3x10”.</p>` : null}
    ${found.map((w, wi) => html`<section class="block"><div class="tag"><span>${w.name}</span><span>${w.blocks.length} ${w.blocks.length === 1 ? 'part' : 'parts'}</span></div>${w.blocks.map((b, bi) => b.items.map((it, ii) => html`<div class="row" style="min-height:56px"><span class="t"><b>${it.name}</b><span class="s num">${blockLabel(b) ? `${blockLabel(b)} · ` : ''}${describe(it, b.rounds)}${findExercise(it.name) ? '' : ' · your own exercise'}</span>${it.typed && html`<span class="s fixed">Corrected from “${it.typed}”</span>`}</span>${it.typed && html`<button class="keep" aria-label=${`Keep mine: ${it.typed}`} onClick=${() => keep(wi, bi, ii)}>Keep mine</button>`}</div>`))}</section>`)}
    ${found.length ? html`<button class="btn go xl" style="flex:none" onClick=${save}>${found.length === 1 ? 'Add workout' : `Add ${found.length} workouts`}</button>` : null}</${Sheet}>`;
}
