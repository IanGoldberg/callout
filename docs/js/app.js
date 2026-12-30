import { h, render } from './preact.js';
import { html, useState, useEffect, Icon, IconBtn, Seg, Stepper, Toggle, Sheet, Toaster, toast, copy, go, when } from './ui.js';
import { db, loadAll, subscribe, setting, getWorkout, putWorkout, removeWorkout, removeSession, backup, restore, onSaveError, setActive, setPlan, noteFor } from './store.js';
import { STARTERS } from './starters.js';
import { describe, blockLabel, estimateMinutes, equipmentOf, fmtSecs, uid, toText, fmtW, expand, describeWarm, switchRest, withRest, withAllRest } from './model.js';
import { EQUIP_LABEL, findExercise } from './library.js';
import { linkFor, decode } from './share.js';
import { week, exerciseList, progress, bests, suggest, historyOf, working } from './stats.js';
import { run, start, audio, fetchVoice, voiceReady } from './runner.js';
import { Live, SessionSets, SessionStats, HowTo, setText, Rec } from './live.js';
import { ExerciseNote, Editor, Paste, RestSheet, RestRow, restLabel, ALL_REST } from './edit.js';
import { Chart } from './chart.js';
import { Calendar } from './calendar.js';
import { Tile, Glyph, lookOf } from './look.js';
import { Meals, FoodPast, Entry, AddFood, Goals, Trends } from './meals.js';
import { Saved, MealView, MealEdit, GetMeal } from './saved.js';
import { scoreOn, gradeOn, goalsFor } from './food-history.js';
import { UPDATED } from './version.js';
import { Schedule, PickDay, find, planOn, planned } from './schedule-ui.js';
import { nextAfter, swapWorkout, dayName } from './schedule.js';
import { dayKey, dayStart } from './nutrition.js';
import { CookPlan, CookScreen, kit } from './cook.js';

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isPhone = /iPhone|iPad|Android/i.test(navigator.userAgent), isApple = /iPhone|iPad/i.test(navigator.userAgent);
const today = new Map(); // changes made "just for today"
const lastDone = id => db.sessions.reduce((t, s) => s.workoutId === id ? Math.max(t, s.start) : t, 0);
const fits = w => equipmentOf(w).every(e => db.settings.equipment.includes(e));
const soon = t => when(t).replace(/^(Today|Yesterday)$/, x => x.toLowerCase());
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const mins = w => `${estimateMinutes(w, db.settings.setup)} min`;
const gear = w => equipmentOf(w).map(e => EQUIP_LABEL[e].toLowerCase()).join(', ') || 'no equipment';

const Tabs = ({ at }) => html`<nav class="tabs"><div>${[['', 'Workouts', 'dumb'], ['meals', 'Food', 'fork'], ['calendar', 'Calendar', 'cal'], ['settings', 'Settings', 'gear']].map(([p, t, i]) => html`<a href=${`#/${p}`} aria-current=${at === p ? 'page' : null}><${Icon} n=${i} />${t}</a>`)}</div></nav>`;
const Up = ({ to, children }) => html`<div class="bar"><${IconBtn} n="back" label="Back" onClick=${() => go(to)} /><div>${children}</div></div>`;

/** The orange card on a day the schedule covers. */
function TodayCard({ onChange }) {
  const now = Date.now(), key = dayKey(now), { workout: w } = planOn(key), next = nextAfter(db.plan, key, find), done = w && db.sessions.some(s => s.workoutId === w.id && dayKey(s.start) === key);
  const after = next && html`<p>Next: ${next.workout.name}, ${dayName(next.key, now)}</p>`, plan = html`<a class="btn" style="color:inherit;text-decoration:none" href="#/schedule">Schedule</a>`;
  const box = (icon, over, name, under, buttons) => html`<section class="next" aria-label="Today">${icon}<div><p>${over}</p><h2>${name}</h2>${under}</div>${buttons}</section>`;
  if (done) return box(html`<${Icon} n="check" />`, 'Done for today', w.name, after, plan);
  if (!w) return box(html`<${Icon} n="moon" />`, 'Today', 'Rest day', after, html`<div class="two">${plan}<button class="btn" onClick=${onChange}>Train today</button></div>`);
  return box(html`<${Glyph} n=${lookOf(w).icon} />`, "Today's workout", w.name, html`<p>${mins(w)} · ${plural(w.blocks.flatMap(b => b.items).length, 'exercise')} · ${gear(w)}</p>`,
    html`<div class="two"><a class="btn" style="color:inherit;text-decoration:none" href=${`#/w/${w.id}`}>See plan</a><button class="btn go" onClick=${() => { start({ workout: today.get(w.id) || w }); today.delete(w.id); }}><${Icon} n="play" />Start</button></div><button class="btn plain" onClick=${onChange}>Change today</button>`);
}

const WorkTabs = ({ at }) => html`<${Seg} label="Show" value=${at} onChange=${v => go(v)} options=${[['/', 'Today'], ['/workouts', 'Saved'], ['/history', 'History']]} />`;
function Home({ saved }) {
  const [add, setAdd] = useState(null), scheduled = planned(), last = [...db.sessions].sort((a, b) => b.start - a.start)[0];
  const a = db.active, mine = db.workouts, starters = STARTERS.filter(fits);
  // Your own workouts come round in turn: the one you did longest ago is next
  const pool = mine.length ? mine : starters.filter(w => lastDone(w.id));
  const next = pool.length ? [...pool].sort((x, y) => lastDone(x.id) - lastDone(y.id))[0] : starters[0];
  const Row = w => html`<li><a class="row" href=${`#/w/${w.id}`}><${Tile} of=${w} /><span class="t"><b>${w.name}</b><span class="s">${mins(w)} · ${lastDone(w.id) ? when(lastDone(w.id)) : gear(w)}</span></span><${Icon} n="right" /></a></li>`;
  return html`<main class="page">${saved ? html`<div class="head"><h1>Workouts</h1><button class="btn newbtn" onClick=${() => setAdd('menu')}><${Icon} n="plus" />New</button></div>` : html`<h1>Workouts</h1>`}<${WorkTabs} at=${saved ? '/workouts' : '/'} />
    ${saved ? html`<section class="sec"><h2>Your workouts</h2>${mine.length ? html`<ul class="list">${mine.map(Row)}</ul>` : html`<div class="note"><p>Paste a workout from your notes, or build one.</p><div class="two"><button class="btn" onClick=${() => setAdd('paste')}>Paste</button><button class="btn" onClick=${() => go('/new')}>Build</button></div></div>`}</section>
    ${starters.length ? html`<section class="sec"><h2>Starter workouts</h2><ul class="list">${starters.map(Row)}</ul></section>` : null}` : html`<div class="week" role="img" aria-label=${`${week(db.sessions).filter(d => d.done).length} workout days this week`}>${week(db.sessions).map(d => { const w = scheduled && !d.done && d.t >= dayStart(dayKey(Date.now())) && planOn(dayKey(d.t)).workout, l = d.done ? lookOf(d.done) : w ? lookOf(w) : null; return html`<div class=${`${d.done ? 'on' : ''} ${d.today ? 'now' : ''}`}><i class=${l ? `c${l.color} ${w ? 'plan' : ''}` : ''}>${l && html`<${Glyph} n=${l.icon} />`}</i>${d.label}</div>`; })}</div>
    ${a ? html`<section class="next"><${Glyph} n=${lookOf({ workoutId: a.workoutId, name: a.name, sets: a.steps }).icon} /><div><p>In progress</p><h2>${a.name}</h2><p>${a.logs.length} of ${a.steps.length} sets done</p></div><button class="btn go xl" onClick=${() => start({ saved: a })}><${Icon} n="play" />Pick up where you left off</button>
        <button class="btn plain" onClick=${() => finishActive(a)}>${a.logs.length ? 'End and save it' : 'Discard it'}</button></section>`
      : scheduled ? html`<${TodayCard} onChange=${() => setAdd('today')} />` : next && html`<section class="next"><${Glyph} n=${lookOf(next).icon} /><div><p>${lastDone(next.id) ? `Next up · last done ${soon(lastDone(next.id))}` : db.sessions.length ? 'Next up' : 'Start here'}</p><h2>${next.name}</h2><p>${mins(next)} · ${plural(next.blocks.flatMap(b => b.items).length, 'exercise')} · ${gear(next)}</p></div>
        <div class="two"><a class="btn" style="color:inherit;text-decoration:none" href=${`#/w/${next.id}`}>See plan</a><button class="btn go" onClick=${() => start({ workout: next })}><${Icon} n="play" />Start</button></div></section>`}
    <a class="note row" href="#/schedule"><${Icon} n="cal" /><span class="t"><b>${scheduled ? 'Weekly schedule' : 'Plan your week'}</b><span class="s">${scheduled ? `${plural(db.plan.days.filter(id => id && find(id)).length, 'workout')} a week` : 'Pick which workout goes on which day'}</span></span><${Icon} n="right" /></a>
    ${last ? html`<section class="sec"><h2>Last workout</h2><ul class="list"><li><a class="row" href=${`#/log/${last.id}`}><${Tile} of=${last} /><span class="t"><b>${last.name}</b><span class="s">${when(last.start)} · ${plural(working(last.sets).length, 'set')}</span></span><${Icon} n="right" /></a></li></ul></section>` : !mine.length ? html`<div class="note"><p>Have your own workout? Paste it from your notes, or build it.</p><div class="two"><button class="btn" onClick=${() => setAdd('paste')}>Paste</button><button class="btn" onClick=${() => go('/new')}>Build</button></div></div>` : null}`}
    </main><${Tabs} at="" />
    ${add === 'menu' && html`<${Sheet} title="Add a workout" onClose=${() => setAdd(null)}><button class="btn go" onClick=${() => setAdd('paste')}>Paste text or a link</button><button class="btn" onClick=${() => go('/new')}>Build it step by step</button></${Sheet}>`}
    ${add === 'today' && html`<${PickDay} date=${dayKey(Date.now())} onClose=${() => setAdd(null)} />`}
    ${add === 'paste' && html`<${Paste} onClose=${() => setAdd(null)} />`}`;
}
async function finishActive(a) {
  if (a.logs.length) { const { putSession } = await import('./store.js'); await putSession({ id: a.id, workoutId: a.workoutId, name: a.name, start: a.start, end: a.logs.at(-1).at, sets: a.logs.map(({ key, round, target, hi, at, ...l }) => l) }); toast('Saved to your history'); }
  setActive(null);
}

const Blocks = ({ w, onRest }) => html`${w.blocks.map((b, bi) => html`<section class="block">${b.items.length > 1 && html`<div class="tag"><span>${blockLabel(b)}</span><span>${b.rounds} rounds</span></div>`}
  ${b.items.map((it, ii) => { const secs = ii < b.items.length - 1 ? switchRest(b, it) : b.rest, st = { ...expand({ blocks: [{ ...b, items: [it] }] }).find(x => !x.warm) }, g = db.settings.suggest && suggest(db.sessions, st, db.settings.inc), last = historyOf(db.sessions, it.name)[0];
    return html`<a class="row" href=${`#/ex/${encodeURIComponent(it.name)}`}><span class="t"><b>${it.name}</b><span class="s num">${describe({ ...it, weight: 0 }, b.items.length > 1 ? 0 : b.rounds)}${onRest ? '' : ` · rest ${fmtSecs(secs)}`}</span>${it.warm && html`<span class="s num">Warm-up: ${describeWarm(it)}</span>`}${last && html`<span class="s num">Last: ${last.sets.map(setText).slice(0, 5).join(', ')}</span>`}${noteFor(it.name) && html`<span class="s mine">${noteFor(it.name)}</span>`}</span>${(g?.weight || it.weight) ? html`<span class="val num">${fmtW(g?.weight || it.weight)} lb</span>` : null}</a>${onRest && html`<${RestRow} label=${restLabel(b, ii)} name=${it.name} secs=${secs} onClick=${() => onRest(`${bi}.${ii}`, it.name, secs)} />`}`; })}</section>`)}`;

function WorkoutView({ id }) {
  const base = find(id), w = today.get(id) || base, [menu, setMenu] = useState(null), [rest, setRest] = useState(null);
  if (!w) return html`<${Missing} />`;
  const starter = id.startsWith('starter-');
  const saveRest = async (secs, all) => {
    const n = all ? withAllRest(w, secs) : withRest(w, rest.key, secs);
    if (today.has(id)) { today.set(id, n); return setMenu(null); }
    if (!starter) return putWorkout(n);
    const { note, ...own } = n; own.id = uid(); own.color = lookOf(base).color; await putWorkout(own); if (db.plan) setPlan(swapWorkout(db.plan, id, own.id)); go(`/w/${own.id}`); toast('Saved to your workouts');
  };
  const share = async () => { const url = await linkFor(base); try { if (navigator.share) return await navigator.share({ title: base.name, url }); } catch (e) { if (e.name === 'AbortError') return; } toast(await copy(url) ? 'Link copied' : 'Could not copy the link'); };
  return html`<main class="page sub act"><${Up} to="/"><${IconBtn} n="share" label="Share workout" onClick=${share} /><${IconBtn} n="edit" label="Edit workout" onClick=${() => go(`/edit/${id}`)} />${!starter && html`<${IconBtn} n="more" label="More" onClick=${() => setMenu('m')} />`}</${Up}>
    <div><h1>${w.name}</h1><p class="soft" style="margin-top:8px">${mins(w)} · ${expand(w).filter(x => !x.warm).length} sets · ${gear(w)}</p>${w.note && html`<p style="margin-top:10px">${w.note}</p>`}</div>
    ${today.has(id) && html`<div class="note"><b>Changed for today only</b><button class="btn" onClick=${() => { today.delete(id); setMenu(null); toast('Back to the original'); }}>Undo changes</button></div>`}
    <${Blocks} w=${w} onRest=${(key, name, secs) => setRest({ key, name, secs })} />
    <div class="dock"><button class="btn go xl" disabled=${!!db.active} onClick=${() => { start({ workout: w }); today.delete(id); }}><${Icon} n="play" />${db.active ? 'Finish your other workout first' : 'Start workout'}</button></div></main>
    ${rest && html`<${RestSheet} title=${rest.name} value=${rest.secs} option=${ALL_REST} onClose=${() => setRest(null)} onSave=${saveRest} />`}
    ${menu === 'm' && html`<${Sheet} title=${w.name} onClose=${() => setMenu(null)}><button class="btn" onClick=${() => { putWorkout({ ...structuredClone(base), color: undefined, id: uid(), name: `${base.name} copy`.slice(0, 60) }); setMenu(null); go('/'); toast('Copied'); }}>Make a copy</button>
      <button class="btn" onClick=${async () => { toast(await copy(toText(base)) ? 'Copied as text' : 'Could not copy'); setMenu(null); }}>Copy as text</button><button class="btn bad" onClick=${() => setMenu('d')}>Delete workout</button></${Sheet}>`}
    ${menu === 'd' && html`<${Sheet} title="Delete ${w.name}?" onClose=${() => setMenu(null)}><p>Your past sessions stay in your history.</p><button class="btn bad" onClick=${() => { removeWorkout(id); go('/'); toast('Deleted'); }}>Delete</button><button class="btn" onClick=${() => setMenu(null)}>Keep it</button></${Sheet}>`}`;
}

function EditView({ id }) {
  const isNew = !id, starter = id?.startsWith('starter-'), base = isNew ? { id: uid(), name: '', blocks: [] } : find(id);
  if (!base) return html`<${Missing} />`;
  const save = async (w, onlyToday) => {
    if (onlyToday) { today.set(id, w); return go(`/w/${id}`); }
    const { note, ...rest } = w, n = { ...rest, id: starter ? uid() : w.id, ...(starter ? { color: w.color ?? lookOf(base).color } : note ? { note } : {}) };
    today.delete(id); await putWorkout(n); if (starter) { if (db.plan) setPlan(swapWorkout(db.plan, id, n.id)); toast('Saved to your workouts'); } go(`/w/${n.id}`);
  };
  return html`<${Editor} initial=${today.get(id) || base} isNew=${isNew} todayOk=${!isNew} onDone=${save} onCancel=${() => go(isNew ? '/' : `/w/${id}`)} />`;
}

function GetView({ code }) {
  const [w, setW] = useState(undefined);
  useEffect(() => { decode(code).then(x => setW(x || null)); }, [code]);
  if (w === undefined) return null;
  if (!w) return html`<main class="page sub"><${Up} to="/" /><h1>This link is broken</h1><p>Ask for it to be sent again. Copying the whole link usually fixes it.</p></main>`;
  const add = async () => { await putWorkout(w); go(`/w/${w.id}`); };
  const move = isPhone && !standalone();
  return html`<main class="page sub act"><${Up} to="/" /><div><p class="soft">Someone sent you a workout</p><h1>${w.name}</h1></div>
    ${move && html`<div class="note"><b>Using RepCheck from your Home Screen?</b><p>Copy this workout, open RepCheck from your Home Screen, tap the plus, and paste.</p><button class="btn" onClick=${async () => toast(await copy(location.href) ? 'Copied. Now open RepCheck and paste.' : 'Could not copy')}>Copy workout</button></div>`}
    <${Blocks} w=${w} /><div class="dock"><button class=${`btn xl ${move ? '' : 'go'}`} onClick=${add}>${move ? 'Add it in this browser' : 'Add to my workouts'}</button></div></main>`;
}

function History() {
  const [tab, setTab] = useState(sessionStorage.getItem('htab') === 'ex' ? 'ex' : 'log'), [n, setN] = useState(30);
  const pick = t => { sessionStorage.setItem('htab', t); setTab(t); }, ss = [...db.sessions].sort((a, b) => b.start - a.start);
  return html`<main class="page"><h1>Workouts</h1><${WorkTabs} at="/history" />
    ${!ss.length ? html`<div class="note"><p>Finish a workout and it shows up here, with your records and progress.</p></div>` : html`<div class="chips twoup" role="group" aria-label="Show">${[['log', 'Workouts'], ['ex', 'Exercises']].map(([v, t]) => html`<button aria-pressed=${v === tab} onClick=${() => pick(v)}>${t}</button>`)}</div>
    ${tab === 'log' ? html`<ul class="list">${ss.slice(0, n).map(s => html`<li><a class="row" href=${`#/log/${s.id}`}><${Tile} of=${s} /><span class="t"><b>${s.name}</b><span class="s">${when(s.start)} · ${working(s.sets).length} ${working(s.sets).length === 1 ? 'set' : 'sets'} · ${Math.max(1, Math.round((s.end - s.start) / 60000))} min</span></span>${s.sets.some(x => x.pr) && html`<span class="rec"><${Icon} n="star" />${s.sets.filter(x => x.pr).length}</span>`}<${Icon} n="right" /></a></li>`)}</ul>${ss.length > n && html`<button class="btn" onClick=${() => setN(n + 30)}>Show more</button>`}`
      : html`<ul class="list">${exerciseList(db.sessions).map(e => { const b = bests(db.sessions, e.name); return html`<li><a class="row" href=${`#/ex/${encodeURIComponent(e.name)}`}><span class="t"><b>${e.name}</b><span class="s">${when(e.last)} · ${e.sessions} ${e.sessions === 1 ? 'session' : 'sessions'}</span></span><span class="val num">${b.weight ? `${fmtW(b.weight)} lb` : b.secs ? fmtSecs(b.secs) : `${b.reps} reps`}</span><${Icon} n="right" /></a></li>`; })}</ul>`}`}
    </main><${Tabs} at="" />`;
}
/** Workouts and food together, month by month. */
function Both() {
  return html`<main class="page"><h1>Calendar</h1>${!db.sessions.length && !db.eaten.length && !planned() ? html`<div class="note"><p>Your workouts and food show up here, day by day.</p></div>` : html`<${Calendar} sessions=${db.sessions} eaten=${db.eaten} scoreOn=${db.goals ? scoreOn : null} gradeOn=${db.goals ? gradeOn : null} goalsFor=${goalsFor} entry=${Entry} planOn=${planned() ? planOn : null} picker=${PickDay} />`}</main><${Tabs} at="calendar" />`;
}
function LogView({ id }) {
  const s = db.sessions.find(x => x.id === id), [del, setDel] = useState(false);
  if (!s) return html`<${Missing} to="/history" />`;
  return html`<main class="page sub"><${Up} to="/history"><${IconBtn} n="trash" label="Delete session" onClick=${() => setDel(true)} /></${Up}><div><p class="soft">${new Date(s.start).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p><h1>${s.name}</h1></div>
    <${SessionStats} session=${s} /><${SessionSets} session=${s} inc=${db.settings.inc} /></main>
    ${del && html`<${Sheet} title="Delete this session?" onClose=${() => setDel(false)}><p>Its sets will be gone from your history and progress.</p><button class="btn bad" onClick=${() => { removeSession(id); go('/history'); toast('Deleted'); }}>Delete</button><button class="btn" onClick=${() => setDel(false)}>Keep it</button></${Sheet}>`}`;
}

function ExerciseView({ name }) {
  const e = findExercise(name), hs = historyOf(db.sessions, name), p = progress(db.sessions, name), b = bests(db.sessions, name);
  return html`<main class="page sub"><div class="bar"><${IconBtn} n="back" label="Back" onClick=${() => history.length > 1 ? history.back() : go('/history')} /></div><div><h1>${e?.name || name}</h1>${e && html`<p class="soft" style="margin-top:8px">${e.muscles.join(', ')} · ${e.equip.map(x => EQUIP_LABEL[x].toLowerCase()).join(', ')}</p>`}</div>
    ${hs.length ? html`<div class="stats">${b.weight ? html`<div><b class="num">${fmtW(b.weight)}</b><span>heaviest, lb</span></div><div><b class="num">${Math.round(b.e1rm)}</b><span>est. one-rep max</span></div>` : b.secs ? html`<div><b class="num">${fmtSecs(b.secs)}</b><span>longest</span></div>` : html`<div><b class="num">${b.reps}</b><span>most reps</span></div>`}<div><b class="num">${hs.length}</b><span>${hs.length === 1 ? 'session' : 'sessions'}</span></div></div>` : null}
    ${p.points.length > 1 ? html`<${Chart} points=${p.points} metric=${p.metric} />` : null}
    ${e && html`<section class="note"><h2>How to do it</h2><${HowTo} name=${name} /><p class="soft">${e.cues.join(' ')}</p><a class="btn" style="color:inherit;text-decoration:none" target="_blank" rel="noopener noreferrer" href=${`https://www.youtube.com/results?search_query=${encodeURIComponent(`how to ${e.name} form`)}`}>Watch videos on YouTube</a></section>`}
    <${ExerciseNote} name=${e?.name || name} />
    ${hs.length ? html`<section class="sec"><h2>Past sessions</h2><ul class="list">${hs.slice(0, 40).map(h => html`<li><a class="row" href=${`#/log/${h.id}`}><span class="t"><b>${when(h.start)}</b><span class="s num">${h.sets.map(setText).join(', ')}</span>${h.sets.some(s => s.pr) && html`<${Rec} pr=${h.sets.findLast(s => s.pr).pr} />`}</span><${Icon} n="right" /></a></li>`)}</ul></section>` : html`<p class="soft">You haven't logged this one yet.</p>`}</main>`;
}

const COACHES = [['nora', 'Nora'], ['max', 'Max']];
async function hearCoach(name) {
  audio.unlock(); audio.setBase(db.settings.silentOk ? 'playback' : 'ambient');
  try { await audio.loadVoice(name); audio.say(["Hi, I'm your coach. I'll call out every set, count your rest, and write down your numbers."]); } catch { toast('Connect to the internet to get this voice'); }
}
const Equipment = () => html`<div class="chips">${['db', 'bench', 'kb'].map(k => { const on = db.settings.equipment.includes(k); return html`<button aria-pressed=${on} onClick=${() => setting('equipment', on ? db.settings.equipment.filter(x => x !== k) : [...db.settings.equipment, k])}>${EQUIP_LABEL[k]}</button>`; })}</div>`;
const Logging = () => html`<${Seg} label="How to log sets" value=${db.settings.logging} onChange=${v => setting('logging', v)} options=${[['voice', 'By voice'], ['tap', 'By tapping']]} />
  <p class="soft">${db.settings.logging === 'voice' ? 'Say your weight and reps after each set. Your phone pauses its own music while it listens, so play music from something else.' : 'Tap your numbers during the rest. The coach still talks, over your music.'}</p>`;

async function saveBackup() {
  const name = `repcheck-backup-${new Date().toISOString().slice(0, 10)}.json`, file = new File([backup()], name, { type: 'application/json' });
  try {
    if (isPhone && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    setting('lastBackup', Date.now());
  } catch (e) { if (e.name !== 'AbortError') toast('The backup could not be saved'); }
}

function Settings() {
  const s = db.settings, [got, setGot] = useState(null), [p, setP] = useState(null);
  useEffect(() => { voiceReady().then(setGot); }, [p]);
  const pull = async () => { setP(0); try { await fetchVoice(setP); toast('Ready to use offline'); } catch { toast('Download stopped. Try again when you have a connection.'); } setP(null); };
  const load = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const r = await restore(await f.text()); toast(`Added ${r.workouts} ${r.workouts === 1 ? 'workout' : 'workouts'} ${r.eaten ?  `${r.sessions} ${r.sessions === 1 ? 'session' : 'sessions'} and ${r.eaten} ${r.eaten === 1 ? 'food entry' : 'food entries'}` : `and ${r.sessions} ${r.sessions === 1 ? 'session' : 'sessions'}`}`); } catch (x) { toast(x.message); } };
  return html`<main class="page"><h1>Settings</h1>
    <section class="sec"><h2>Coach's voice</h2><${Seg} label="Coach" value=${s.coach} onChange=${v => { setting('coach', v); hearCoach(v); }} options=${COACHES} /></section>
    <section class="sec"><h2>Logging your sets</h2><${Logging} />
      ${s.logging === 'voice' && got === false ? html`<button class="btn" disabled=${p !== null} onClick=${pull}>${p === null ? 'Download the voice engine (45 MB)' : `Downloading ${Math.round(p * 100)}%`}</button>` : null}
      ${s.logging === 'tap' && isApple ? html`<div class="list"><${Toggle} title="Coach talks in silent mode" sub="This pauses your music" on=${s.silentOk} onChange=${v => { setting('silentOk', v); audio.setBase(v ? 'playback' : 'ambient'); }} /></div>` : null}</section>
    <section class="sec"><h2>During a workout</h2><div class="list"><${Toggle} title="Form tips" sub="Short reminders while you lift" on=${s.cues} onChange=${v => setting('cues', v)} /><${Toggle} title="Suggest weights" sub="Goes up when you hit all your reps" on=${s.suggest} onChange=${v => setting('suggest', v)} /></div>
      <p style="font-weight:600;margin-top:6px">Count my reps out loud</p><${Seg} label="Count reps" value=${s.pace} onChange=${v => setting('pace', v)} options=${[[0, 'Off'], [2, 'Fast'], [3, 'Medium'], [4, 'Slow']]} /><p class="soft">${s.pace ? `One rep every ${s.pace} seconds. The set ends by itself.` : 'You end each set yourself.'}</p>
      <div class="two"><${Stepper} label="Get-ready seconds" value=${s.setup} step=${5} min=${5} max=${120} onChange=${v => setting('setup', v)} /><${Stepper} label="Weight step, lb" decimal value=${s.inc} step=${s.inc < 5 ? 0.5 : 2.5} min=${1} max=${25} onChange=${v => setting('inc', v)} /></div></section>
    <section class="sec"><h2>Your equipment</h2><${Equipment} /></section>
    <section class="sec"><h2>Your data</h2><p class="soft">Your workouts and meals stay on this phone. Save a backup now and then, in case you lose it or get a new one.${s.lastBackup ? ` Last backup: ${soon(s.lastBackup)}.` : ''}</p><div class="two"><button class="btn" onClick=${saveBackup}>Save backup</button><label class="btn" style="cursor:pointer">Restore<input type="file" accept=".json,application/json" hidden onChange=${load} /></label></div></section>
    <section class="sec"><h2>Something off?</h2><a class="btn" style="color:inherit;text-decoration:none" href="check.html">Run the voice check</a><p class="soft small">This version is from ${UPDATED}.</p></section>
    </main><${Tabs} at="settings" />`;
}

function Welcome() {
  const install = isPhone && !standalone(), [i, setI] = useState(install ? 0 : 1), next = () => { setI(i + 1); scrollTo(0, 0); };
  if (i === 0) return html`<main class="page act"><h1 style="font-size:54px;padding-top:24px">Put RepCheck on your Home Screen</h1><p>It opens full screen, works offline, and keeps your log safe.</p>
    <ol class="how note">${(isApple ? ['Open this page in Safari', 'Tap the Share button, then “Add to Home Screen”', 'Open RepCheck from your Home Screen'] : ['Open the browser menu', 'Tap “Add to Home screen” or “Install app”', 'Open RepCheck from your Home screen']).map(x => html`<li>${x}</li>`)}</ol>
    <div class="dock"><button class="btn" onClick=${next}>Use it in the browser for now</button></div></main>`;
  if (i === 1) return html`<main class="page act"><h1 style="font-size:54px;padding-top:24px">Your coach, out loud</h1><p>RepCheck talks you through every set, times your rest, and writes down your weight and reps when you say them.</p>
    <section class="sec"><h2>What do you have at home?</h2><${Equipment} /></section><section class="sec"><h2>Pick a coach</h2><${Seg} label="Coach" value=${db.settings.coach} onChange=${v => { setting('coach', v); hearCoach(v); }} options=${COACHES} /><button class="btn" onClick=${() => hearCoach(db.settings.coach)}><${Icon} n="play" />Hear ${db.settings.coach === 'nora' ? 'Nora' : 'Max'}</button></section>
    <div class="dock"><button class="btn go xl" onClick=${next}>Next</button></div></main>`;
  return html`<main class="page act"><h1 style="font-size:54px;padding-top:24px">How do you want to log sets?</h1><${Logging} />
    ${db.settings.logging === 'voice' ? html`<ul class="note"><li><b>After a set:</b> “35 for 10”, “12 reps”, or “same”</li><li><b>While lifting:</b> “done”, “pause”, “skip”</li><li><b>While resting:</b> “ready”, “more rest”, “fix that”</li></ul><p class="soft">The first workout downloads a 45 MB voice engine. What you say never leaves your phone.</p>` : null}
    <div class="dock"><button class="btn go xl" onClick=${() => { setting('onboarded', true); scrollTo(0, 0); }}>Let's go</button></div></main>`;
}

const SavedWorkouts = () => html`<${Home} saved />`;
const Missing = ({ to = '/' }) => html`<main class="page sub"><${Up} to=${to} /><h1>Not here any more</h1><button class="btn" onClick=${() => go(to)}>Go back</button></main>`;

function App() {
  const [, force] = useState(0), [path, setPath] = useState(location.hash.slice(1) || '/'), [stage, setStage] = useState(null), [cooking, setCooking] = useState(null), [fresh, setFresh] = useState(null);
  useEffect(() => {
    const a = subscribe(() => force(n => n + 1)), hash = () => { setPath(location.hash.slice(1) || '/'); scrollTo(0, 0); }, f = () => setStage(run.stage), k = () => setCooking(kit.stage);
    addEventListener('hashchange', hash); run.subs.add(f); kit.subs.add(k); window.__update = w => setFresh(() => w);
    return () => { a(); removeEventListener('hashchange', hash); run.subs.delete(f); kit.subs.delete(k); };
  }, []);
  if (stage) return html`<${Live} /><${Toaster} />`;
  if (cooking && db.cook) return html`<${CookScreen} /><${Toaster} />`;
  const [, a, b] = path.match(/^\/([a-z]*)\/?(.*)$/) || [, '', ''];
  let arg = b; try { arg = decodeURIComponent(b); } catch {}
  const V = { '': Home, workouts: SavedWorkouts, history: History, calendar: Both, settings: Settings, new: EditView, cook: CookPlan, build: MealEdit, schedule: Schedule, goals: Goals, trends: Trends };
  const page = a === 'getmeal' ? html`<${GetMeal} code=${b} phone=${isPhone && !standalone()} />` : a === 'get' ? html`<${GetView} code=${b} />` : !db.settings.onboarded ? html`<${Welcome} />` : a === 'w' ? html`<${WorkoutView} key=${arg} id=${arg} />` : a === 'edit' ? html`<${EditView} key=${arg} id=${arg} />` : a === 'log' ? html`<${LogView} id=${arg} />` : a === 'meals' ? html`<${Meals} key=${arg} day=${arg} /><${Tabs} at="meals" />` : a === 'add' ? html`<${AddFood} key=${arg} day=${arg} />` : a === 'days' ? html`<${FoodPast} /><${Tabs} at="meals" />` : a === 'saved' || a === 'foods' ? html`<${Saved} /><${Tabs} at="meals" />` : a === 'build' && b ? html`<${MealEdit} key=${arg} id=${arg} />` : a === 'meal' ? html`<${MealView} key=${arg} id=${arg} />` : a === 'ex' ? html`<${ExerciseView} name=${arg} />` : V[a] ? h(V[a], { key: a }) : html`<${Missing} />`;
  return html`${page}${fresh && ['', 'meals', 'saved', 'workouts', 'history', 'days', 'calendar', 'settings'].includes(a) && html`<div class="toast" style="bottom:auto;top:calc(12px + var(--top));padding:6px 6px 6px 18px;display:flex;align-items:center;justify-content:space-between">A new version is ready<button style="min-height:44px;padding:0 16px;color:inherit;font-weight:700;text-decoration:underline" onClick=${() => fresh.postMessage('now')}>Update</button></div>`}<${Toaster} />`;
}

onSaveError(() => toast("Your phone wouldn't save that. Free up some space, then try again."));
loadAll().catch(() => setTimeout(() => toast('Saved data could not be opened. Close and reopen RepCheck.'), 300)).finally(() => render(html`<${App} />`, document.getElementById('app')));

if ('serviceWorker' in navigator) addEventListener('load', async () => {
  try {
    const had = !!navigator.serviceWorker.controller;
    const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    // A new version goes in by itself when nothing is under way: right after opening, or once the app is put away
    let ready = null, touched = false; const main = /^#?\/?(meals|saved|workouts|history|days|calendar|settings)?$/;
    const swap = () => { if (ready && !run.stage && !kit.stage && main.test(location.hash) && !document.querySelector('.sheet') && (document.hidden || !touched)) ready.postMessage('now'); };
    addEventListener('pointerdown', () => { touched = true; }, true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) touched = false; swap(); });
    const offer = w => { if (!w || !navigator.serviceWorker.controller) return; ready = w; window.__update?.(w); swap(); };
    offer(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => w.state === 'installed' && offer(w)); });
    let once; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; location.reload(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !run.stage && !kit.stage) r.update().catch(() => {}); });
  } catch { /* works without it, just not offline */ }
});
