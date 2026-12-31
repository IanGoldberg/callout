// Cooking mode: listens while you cook and writes down ingredients as you say them.
import { html, useState, useEffect, useRef, Icon, IconBtn, Sheet, Stepper, Toggle, toast, go } from './ui.js';
import { db, setCook, setting, eat, putEaten, putMeal } from './store.js';
import { list, loadFoods } from './foods.js';
import { vocabulary, grammar, Listener } from './kitchen.js';
import { makeItem, total, amountText, scale, scaleItems, levels, goalsOn, dayKey } from './nutrition.js';
import { audio as A, fetchVoice, voiceReady } from './runner.js';
import { uid } from './model.js';
import { AmountSheet, FoodPicker, AddIngredient, SaveFood, Macros, n0 } from './food-ui.js';

export const kit = { stage: null, progress: 0, level: 0, heard: '', need: null, size: null, flash: null, why: null, subs: new Set() };
const tell = () => kit.subs.forEach(f => f());
let L = null, ear = null, ticker = 0, lock = null, retry = 0, quiet = 0;

/** "Rice (dry)" is said as "rice" */
const bare = name => name.replace(/ \((raw|dry)\)$/, '');
const planned = () => (db.cook?.mine || []).map(m => ({ food: m.food, say: [(db.foods.find(f => f.key === m.food.key) || m).say || '', bare(m.food.name), ...(m.names || [])].filter(Boolean) }));
/** Every food name to listen for: the everyday list, your saved foods, and what this dish needs. */
export function ears() {
  const common = new Map(list.names);
  for (const f of db.foods) for (const n of [bare(f.name), f.say]) if (n) common.set(n.toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim(), f);
  common.delete('');
  return vocabulary(planned(), common);
}

const same = (a, b) => a.food?.key === b.food?.key && a.unit === b.unit && Math.abs(a.amount - b.amount) < 0.001;
const change = p => { setCook({ ...db.cook, ...p, ...(p.items || p.maybe ? { dirty: true } : {}) }); tell(); };
/** The last thing said or picked. What a logged meal already had (was) can't be undone by voice. */
const latest = () => db.cook.items.findLast(x => !x.was);
/** A logged meal opened in cook mode, with nothing changed yet. */
const untouched = c => !!c?.entry && !c.dirty;
export const addItem = (item, extra = {}) => change({ items: [...db.cook.items, { ...item, id: uid(), at: Date.now(), ...extra }] });
export const editItem = (id, p) => change({ items: db.cook.items.map(x => x.id === id ? { ...x, ...p } : x) });
export const removeItem = id => change({ items: db.cook.items.filter(x => x.id !== id) });
const flash = (kind, item, text) => { kit.flash = { kind, item, text, at: Date.now() }; };

async function speak(text) { if (!db.settings.sayBack) return; L?.deafen(true); await A.say([text]); quiet = Date.now() + 250; }

/** Act on what the listener understood. Exported so tests can drive it without a microphone. */
export function act(events) {
  if (!db.cook) return;
  for (const e of events) {
    const sizing = kit.size;
    if (e.type !== 'food') kit.size = null;
    if (e.type === 'add' || e.type === 'maybe') {
      const item = makeItem(e.food, e.amount, e.unit);
      if (!item) { change({ maybe: [...db.cook.maybe, { id: uid(), food: e.food, name: e.food.name, amount: e.amount, unit: e.unit }].slice(-6) }); A.beep('switch'); continue; }
      if (e.type === 'maybe') { if (!db.cook.maybe.some(x => same(x, item))) { change({ maybe: [...db.cook.maybe, { ...item, id: uid() }].slice(-6) }); A.beep('tick'); } continue; }
      kit.need = null;
      // Said twice to be sure it was heard: count it once
      const again = db.cook.items.find(x => same(x, item) && Date.now() - x.at < 10000);
      if (!again) addItem(item, e.check ? { check: true } : {});
      flash('add', item); A.beep('ok'); speak(`${amountText(item)} ${bare(item.name)}`);
    } else if (e.type === 'need') { kit.need = { ...e, at: Date.now() }; A.beep('switch'); }
    else if (e.type === 'food') { kit.size = { food: e.food, at: Date.now() }; kit.need = null; A.beep('tick'); }
    else if (e.type === 'undo') {
      if (sizing) continue;
      if (kit.need) { kit.need = null; continue; }
      const last = latest(); if (!last) continue;
      removeItem(last.id); flash('undo', last, 'Removed'); A.beep('end'); speak(`Removed ${bare(last.name)}`);
    } else if (e.type === 'remove') {
      const hit = db.cook.items.findLast(x => x.food?.key === e.food.key || x.name.toLowerCase().includes(e.name)); if (!hit) continue;
      removeItem(hit.id); flash('undo', hit, 'Removed'); A.beep('end'); speak(`Removed ${bare(hit.name)}`);
    } else if (e.type === 'amend') {
      const last = latest(); if (!last?.food) continue;
      const item = makeItem(last.food, e.amount, e.unit || (e.amount >= 10 && last.unit === 'each' ? 'g' : last.unit)); if (!item) continue;
      editItem(last.id, { ...item, check: false }); flash('add', item); A.beep('ok'); speak(`${amountText(item)} ${bare(item.name)}`);
    } else if (e.type === 'pause') pause();
  }
  tell();
}

/** Get the food list, the microphone and the voice engine ready. live() turns false when the person has moved on; then this gives null. */
export async function openEars({ live, onDownload, onLoad = () => {} }) {
  await loadFoods();
  L = await import('./listen.js');
  if (!L.supported()) throw new Error('unsupported');
  const gone = () => { if (live()) return false; L.closeMic(); return true; };
  await L.openMic(db.settings.mic);
  if (gone()) return null;
  if (!L.isLoaded()) {
    if (!(await voiceReady())) { onDownload(0); await fetchVoice(p => live() && onDownload(p)); }
    if (gone()) return null;
    onLoad(); await L.load();
  }
  return gone() ? null : L;
}
export const closeEars = () => { L?.closeMic(); A.setSession(null); };
export const whyNot = e => e.name === 'NotAllowedError' ? 'mic' : e.message === 'unsupported' ? 'unsupported' : navigator.onLine ? 'engine' : 'offline';

async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* asked again when the app comes back */ } }
function listen() {
  ear = new Listener(ears());
  L.deafen(false);
  return L.listenKitchen(grammar(ear.vocab), ({ plain, tuned }) => { try { kit.heard = plain.map(w => w.word).join(' '); act(ear.hear(plain, tuned)); } catch (e) { console.error(e); } }, t => { kit.heard = t; });
}

/** Must be called straight from a tap, so the phone lets the app use sound and the microphone. */
export async function startCooking() {
  A.unlock(); A.setBase('ambient');
  Object.assign(kit, { stage: 'loading', progress: 0, heard: '', need: null, size: null, flash: null, why: null }); tell();
  const mine = kit.run = Symbol(), live = () => kit.run === mine;
  try {
    if (!(await openEars({ live, onDownload: p => { kit.stage = 'download'; kit.progress = p; tell(); }, onLoad: () => { kit.stage = 'loading'; tell(); } }))) return;
    listen();
    if (!db.cook.start) change({ start: Date.now() });
    kit.stage = 'live'; awake(); clearInterval(ticker); ticker = setInterval(tick, 120);
  } catch (e) {
    if (!live()) return;
    console.warn(e); L?.closeMic(); kit.stage = 'novoice';
    kit.why = whyNot(e);
  }
  tell();
}
function tick() {
  if (kit.stage !== 'live') return;
  kit.level = L.getLevel();
  if (quiet && Date.now() > quiet && !A.isSpeaking()) { quiet = 0; L.deafen(false); }
  if (kit.need && Date.now() - kit.need.at > 20000) kit.need = null;
  if (kit.size && Date.now() - kit.size.at > 45000) kit.size = null;
  // A call or Siri can take the microphone away without telling the page
  if (!L.micLive() && !document.hidden && Date.now() > retry) { retry = Date.now() + 4000; wake(); }
  tell();
}
async function wake() {
  if (kit.stage !== 'live') return;
  awake(); await A.unlock();
  if (!L.micLive()) { try { await L.openMic(db.settings.mic); listen(); } catch { pause(); toast('The microphone is off. Tap Listen to turn it back on.'); } }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
const hush = () => { clearInterval(ticker); L?.closeMic(); lock?.release?.().catch(() => {}); lock = null; A.setSession(null); };
export function pause() { hush(); kit.stage = 'paused'; kit.level = 0; tell(); }
/** Stop listening and look over the list. */
export function review() { kit.run = null; hush(); kit.stage = 'review'; tell(); }
function leave(discard) { kit.run = null; hush(); kit.stage = null; if (discard) setCook(null); tell(); }

/** Start listening again with new words, after a food was saved or named mid-cook. */
const learn = () => { if (kit.stage === 'live') { kit.size = null; listen(); } };
/** Close the card that compares amounts. An amount said later no longer belongs to it. */
const noSize = () => { kit.size = null; if (ear) ear.half = null; tell(); };
/** Ingredients picked by hand. A food with its own spoken name is listened for from now on. */
function pickItems(items, food) {
  change({ items: [...db.cook.items, ...items.map(x => ({ ...x, id: uid(), at: Date.now() }))] });
  if (food?.say) change({ mine: [...db.cook.mine.filter(x => x.food.key !== food.key), { food, say: food.say, names: [] }] });
  learn();
}
const throwOut = () => { const c = db.cook; leave(true); if (c?.items.length) toast(c.entry ? 'Changes dropped' : 'Thrown out', () => setCook(c)); };

export const newCook = (from = {}) => setCook({ id: uid(), start: 0, mine: [], items: [], maybe: [], name: '', ...from });

/** Open a logged meal in cook mode. x: the entry, with items for one serving. Finishing updates that entry. Must be called straight from a tap. */
export function cookEntry(x) {
  const made = x.made || db.saved.find(m => m.id === x.mealId)?.servings || x.amount || 1;
  newCook({ entry: x.id, at: x.at, from: x.mealId, name: x.name, servings: made, had: x.amount, items: scaleItems(x.items || [], made).map(i => ({ ...i, id: uid(), at: 0, was: true })), mine: (x.items || []).filter(i => i.food).map(i => ({ food: i.food, say: '', names: [] })) });
  return startCooking();
}

/** Pick ingredients beforehand, then start listening. */
export function CookPlan() {
  const [pick, setPick] = useState(false), [name, setName] = useState(null);
  useEffect(() => { loadFoods().catch(() => toast('Connect to the internet once to get the food list')); }, []);
  const c = db.cook, mine = c?.mine || [], begin = () => { if (!db.cook) newCook(); startCooking(); };
  const add = f => { if (!db.cook) newCook(); const m = { food: f, say: f.say || '', names: f.names || [] }; if (!db.cook.mine.some(x => x.food.key === f.key)) setCook({ ...db.cook, mine: [...db.cook.mine, m] }); };
  const nick = m => (db.foods.find(f => f.key === m.food.key) || m).say;
  return html`<main class="page sub act"><div class="bar"><${IconBtn} n="back" label="Back" onClick=${() => go('/meals')} /></div>
    <div><h1>Cook</h1><p style="margin-top:10px">Say what goes in while you cook, and RepCheck adds it up. It ignores the rest of the conversation.</p></div>
    ${c?.items.length ? html`<div class="note"><b>You have a meal in progress</b><p class="soft">${c.items.length} ${c.items.length === 1 ? 'ingredient' : 'ingredients'}, ${n0(total(c.items).kcal)} cal</p><div class="two"><button class="btn" onClick=${review}>Finish it</button><button class="btn bad" onClick=${throwOut}>${c.entry ? 'Drop the changes' : 'Throw it out'}</button></div></div>` : null}
    <section class="sec"><div class="head"><h2>Ingredients</h2><span class="soft">optional</span></div><p class="soft">Common foods work without a list. Adding yours first makes it better at hearing them.</p>
      ${mine.length ? html`<ul class="list">${mine.map(m => html`<li class="row"><button class="t" style="text-align:left" onClick=${() => setName(m.food)}><b>${m.food.name}</b><span class="s">${n0(m.food.kcal)} cal, ${n0(m.food.p)} g protein ${m.food.noGrams ? 'a serving' : 'in 100 g'}</span>${nick(m) && html`<span class="s">Say “${nick(m)}”</span>`}</button><${IconBtn} n="x" label=${`Remove ${m.food.name}`} onClick=${() => setCook({ ...db.cook, mine: mine.filter(x => x !== m) })} /></li>`)}</ul>` : null}
      <button class="btn" onClick=${() => setPick(true)}><${Icon} n="plus" />Add an ingredient</button></section>
    <a class="note row" href="#/saved"><${Icon} n="star" /><span class="t"><b>Saved foods</b><span class="s">${db.foods.length ? `${db.foods.length} saved. It knows these too.` : 'Scan or search foods ahead of time'}</span></span><${Icon} n="right" /></a>
    <section class="sec"><h2>What to say</h2><ul class="note"><li><b>“200 grams of chicken breast”</b></li><li><b>“Two tablespoons of olive oil”</b></li><li><b>“Three eggs”</b></li><li><b>“Undo that”</b> or <b>“make that 150 grams”</b></li></ul></section>
    <div class="list"><${Toggle} title="Say it back" sub="Reads out each ingredient. It can't hear you while it talks." on=${db.settings.sayBack} onChange=${v => setting('sayBack', v)} /></div>
    <p class="soft small">Keep RepCheck open and your phone plugged in for long cooks. Music on this phone pauses while it listens. Nothing you say leaves your phone.</p>
    <div class="dock"><button class="btn go xl" onClick=${begin}><${Icon} n="mic" />Start listening</button></div></main>
    ${pick && html`<${FoodPicker} title="Add an ingredient" dish onPick=${add} onClose=${() => setPick(false)} />`}
    ${name && html`<${SaveFood} food=${name} onClose=${() => setName(null)} onSave=${() => { setName(null); toast('Nickname saved'); }} />`}`;
}

export const WHY = { mic: ["The microphone isn't allowed", 'Allow it for RepCheck in your phone settings, then try again. You can still add ingredients by tapping.'], offline: ["You're offline", 'The voice engine needs one download (45 MB). After that it works anywhere.'], unsupported: ["This browser can't listen", 'You can still add ingredients by tapping.'], engine: ["The voice engine didn't start", 'Close other apps and try again, or add ingredients by tapping.'] };

function Row({ x, onEdit }) {
  return html`<li><button class="row" onClick=${() => onEdit(x)}><span class="t"><b>${x.name}</b><span class="s num">${amountText(x)}${x.check ? ' · check this' : ''}</span></span><span class="val num">${n0(x.kcal)} cal</span></button></li>`;
}

/** A food said on its own: what a few amounts of it would add, before anything is added. */
function Sizes({ food }) {
  const used = [...db.eaten, ...db.cook.items].findLast(x => x.food?.key === food.key), rows = levels(food, used?.unit), top = Math.max(...rows.map(x => food.p >= 1 ? x.p : x.kcal), 0.1);
  const today = dayKey(db.cook.at || Date.now()), g = goalsOn(db.goalLog, db.goals, today), sum = g && total([...db.eaten.filter(x => dayKey(x.at) === today && x.id !== db.cook.entry), ...db.cook.items]), p = g && g.p - sum.p, kcal = g && g.kcal - sum.kcal;
  return html`<div class="name">${bare(food.name)}</div><p class="fade">How much? Say an amount or tap one.</p>
    <div class="sizes">${rows.map(x => html`<button onClick=${() => { addItem(x); flash('add', x); A.beep('ok'); noSize(); }}><b class="num">${amountText(x)}${x.unit !== 'g' && !food.noGrams && html`<small>${n0(x.grams)} g</small>`}</b><i><u style=${`width:${(food.p >= 1 ? x.p : x.kcal) / top * 100}%`}></u></i><span class="num">${n0(x.p)} g protein</span><span class="num">${n0(x.kcal)} cal</span></button>`)}</div>
    ${g && html`<p class="fade left">Left after this dish: ${p > 0 ? `${n0(p)} g protein` : 'protein goal reached'}, ${kcal >= 0 ? `${n0(kcal)} cal` : `${n0(-kcal)} cal over`}</p>`}
    <button class="restbtn" onClick=${noSize}>Not now</button>`;
}

export function CookScreen() {
  const [, force] = useState(0), [edit, setEdit] = useState(null), [pick, setPick] = useState(null), [ask, setAsk] = useState(null), [end, setEnd] = useState(false);
  useEffect(() => { const f = () => force(n => n + 1); kit.subs.add(f); return () => kit.subs.delete(f); }, []);
  const c = db.cook;
  if (!c) return null;
  const sheets = html`${edit && html`<${AmountSheet} food=${edit.food} item=${edit} verb="Save" onClose=${() => setEdit(null)} onSave=${(it, say, fresh) => { editItem(edit.id, { ...it, check: false }); setEdit(null); if (fresh) learn(); }} onDelete=${() => { removeItem(edit.id); setEdit(null); }} />`}
    ${pick && html`<${AddIngredient} title=${pick.amount ? `${amountText(pick)} of what?` : 'Add an ingredient'} verb="Add to this dish" cooking preset=${pick.amount ? pick : null} onClose=${() => { setPick(null); learn(); }} onItems=${(items, food) => { pickItems(items, food); setPick(null); }} />`}
    ${ask && html`<${AmountSheet} food=${ask} verb="Add to this dish" onClose=${() => setAsk(null)} onSave=${(it, say, fresh) => { addItem(it); setAsk(null); if (fresh) learn(); }} />`}`;
  if (kit.stage === 'review') return html`<${Review} c=${c} setEdit=${setEdit} setPick=${setPick} setAsk=${setAsk} />${sheets}`;
  if (kit.stage === 'loading' || kit.stage === 'download') return html`<div class="live cook"><div class="load"><h1>${kit.stage === 'download' ? 'Getting the voice engine' : 'Getting ready to listen'}</h1><p>${kit.stage === 'download' ? 'One 45 MB download, then it works offline.' : 'Allow the microphone if your phone asks.'}</p><div class="prog"><i style=${`width:${kit.stage === 'download' ? Math.round(kit.progress * 100) : 100}%`}></i></div></div><button class="btn" style="background:var(--sunk)" onClick=${() => leave(untouched(c))}>Cancel</button></div>`;
  if (kit.stage === 'novoice') return html`<div class="live cook"><div class="load"><h1>${WHY[kit.why][0]}</h1><p>${WHY[kit.why][1]}</p><button class="btn go" onClick=${startCooking}>Try again</button><button class="btn" style="background:var(--sunk)" onClick=${review}>Add by tapping</button><button class="btn" style="background:none" onClick=${() => leave(untouched(c))}>Not now</button></div></div>`;
  const on = kit.stage === 'live', sum = total(c.items), fl = kit.flash && Date.now() - kit.flash.at < 6000 ? kit.flash : null, last = latest(), show = fl?.item || last;
  return html`<div class="live cook ${on ? '' : 'paused'}">
    <div class="top"><${IconBtn} n="x" label="Stop cooking" onClick=${() => !untouched(c) && (c.items.length || c.maybe.length) ? setEnd(true) : leave(true)} /><div class=${`mic ${on ? 'on' : ''}`} style=${`--lv:${Math.min(1, kit.level * 12).toFixed(2)}`}><${Icon} n="mic" /><span>${on ? 'Listening' : 'Not listening'}</span><u></u></div><${IconBtn} n="plus" label="Add an ingredient" onClick=${() => setPick({})} /></div>
    <div class=${`now ${kit.size ? 'sizing' : ''}`} key=${kit.size ? kit.size.food.key : show?.id || show?.name || 'none'}>${kit.size ? html`<${Sizes} food=${kit.size.food} />` : kit.need ? html`<div class="fade">Heard</div><div class="big">${amountText(kit.need)}</div><div class="name">of what?</div><button class="restbtn" onClick=${() => { setPick({ amount: kit.need.amount, unit: kit.need.unit }); kit.need = null; }}>Pick the food</button>`
      : show ? html`<div class="fade" role="status">${fl?.kind === 'undo' ? 'Removed' : 'Added'}</div><div class="big num" style=${fl?.kind === 'undo' ? 'text-decoration:line-through' : ''}>${amountText(show)}</div><div class="name">${show.name}</div>`
      : html`<div class="name">${on ? 'Say an ingredient' : 'Paused'}</div><p class="fade">${on ? '“200 grams of chicken breast”, or just “chicken breast” to compare amounts' : 'Tap Listen when you start again.'}</p>`}
      ${on && !kit.size && html`<p class="heard fade" aria-hidden="true">${kit.heard.split(' ').slice(-9).join(' ')}</p>`}</div>
    ${c.maybe.length ? html`<div class="ask"><span class="t"><small>Did you add this?</small><b>${amountText(c.maybe.at(-1))} ${c.maybe.at(-1).name}</b></span><button onClick=${() => { const { id, ...m } = c.maybe.at(-1); change({ maybe: c.maybe.slice(0, -1) }); if (m.grams) addItem(m); else setAsk(m.food); }}>Yes</button><button onClick=${() => change({ maybe: c.maybe.slice(0, -1) })}>No</button></div>` : null}
    <div class="cooked"><div class="cols4"><span></span><em>protein</em><em>cal</em></div><ul>${[...c.items].reverse().map(x => html`<li key=${x.id}><button class="cols4" onClick=${() => setEdit(x)}><span>${x.name}<small class="num">${amountText(x)}${x.check ? ' ?' : ''}</small></span><b class="num">${n0(x.p)} g</b><b class="num">${n0(x.kcal)}</b></button></li>`)}</ul>
      <div class="cols4 all"><span>Total</span><b class="num">${n0(sum.p)} g</b><b class="num">${n0(sum.kcal)}</b></div></div>
    <div class="acts"><button aria-label=${on ? 'Pause listening' : 'Listen'} onClick=${on ? pause : startCooking}>${on ? html`<${Icon} n="pause" />` : 'Listen'}</button><button class="main" onClick=${review}>Done</button><button disabled=${!last} onClick=${() => act([{ type: 'undo' }])}>Undo</button></div>
    ${end && html`<div class="plainsheet"><${Sheet} title="Stop cooking?" onClose=${() => setEnd(false)}><button class="btn go" onClick=${() => { setEnd(false); review(); }}>Look over the list</button><button class="btn" onClick=${() => { setEnd(false); leave(false); go('/meals'); }}>Keep it for later</button><button class="btn bad" onClick=${throwOut}>${c.entry ? 'Drop the changes' : 'Throw it out'}</button></${Sheet}></div>`}
    <div class="plainsheet">${sheets}</div></div>`;
}

function Review({ c, setEdit, setPick, setAsk }) {
  const [made, setMade] = useState(c.servings || 1), [had, setHad] = useState(c.had || 1), [keep, setKeep] = useState(!!c.name && !c.entry), old = c.entry && db.eaten.find(x => x.id === c.entry), inSaved = c.entry && db.saved.some(m => m.id === c.from), sum = total(c.items), mine = scale(sum, had / made);
  const [name, setName] = useState(c.name || '');
  const log = () => {
    const title = name.trim() || 'Home-cooked meal', items = c.items.map(({ id, at, check, was, ...x }) => x), id = c.from || uid();
    if (keep) putMeal({ id, name: title, servings: made, items });
    const meal = { name: title, amount: had, unit: 'serving', grams: total(items.map(x => ({ ...x, kcal: x.grams, p: 0, c: 0, f: 0 }))).kcal * had / made, ...mine, made, items: scaleItems(items, 1 / made), ...(keep || inSaved ? { mealId: id } : {}) };
    if (c.entry) { const { mealId, ...was } = old || {}; if (old) putEaten({ ...was, ...meal, at: c.at }); else eat([meal], c.at); const day = dayKey(c.at); leave(true); go(day === dayKey(Date.now()) ? '/meals' : `/meals/${day}`); return toast('Meal updated'); }
    if (had > 0) eat([meal], Date.now());
    leave(true); go('/meals'); toast(had > 0 ? 'Added to today' : 'Saved to your meals');
  };
  return html`<main class="page sub act"><div class="bar"><${IconBtn} n="back" label="Back to cooking" onClick=${() => { kit.stage = 'paused'; tell(); }} /></div><h1>Look it over</h1>
    ${c.maybe.length ? html`<section class="sec"><h2>Did you add these?</h2><ul class="list">${c.maybe.map(m => html`<li class="row"><span class="t"><b>${m.name}</b><span class="s">${amountText(m)}</span></span><button class="keep" aria-label=${`Add ${m.name}`} onClick=${() => { const { id, ...x } = m; change({ maybe: c.maybe.filter(y => y !== m) }); if (x.grams) addItem(x); else setAsk(x.food); }}>Add</button><button class="keep" aria-label=${`No, not ${m.name}`} onClick=${() => change({ maybe: c.maybe.filter(y => y !== m) })}>No</button></li>`)}</ul></section>` : null}
    <section class="sec"><h2>Ingredients</h2>${c.items.length ? html`<ul class="list">${c.items.map(x => html`<${Row} x=${x} onEdit=${setEdit} />`)}</ul>` : html`<p class="soft">Nothing yet.</p>`}<button class="btn" onClick=${() => setPick({})}><${Icon} n="plus" />Add an ingredient</button></section>
    ${c.items.length ? html`<section class="sec"><div class="two"><${Stepper} label="Servings it makes" name="Servings it makes" decimal step=${1} min=${0.5} max=${50} value=${made} onChange=${setMade} /><${Stepper} label="You're having" name="Servings you're having" decimal step=${0.5} min=${c.entry ? 0.25 : 0} max=${50} value=${had} onChange=${setHad} /></div><${Macros} m=${mine} /></section>
    <section class="sec"><label class="field">Name<input class="text" maxlength="60" placeholder="Like “Chicken and rice”" value=${name} onInput=${e => setName(e.target.value)} /></label><div class="list"><${Toggle} title=${inSaved ? 'Update the saved meal too' : 'Save this meal'} sub=${inSaved ? 'Next time it starts with these ingredients' : 'Log it again later in one tap'} on=${keep} onChange=${setKeep} /></div></section>` : null}
    <div class="dock"><button class="btn go xl" disabled=${!c.items.length || (!had && !keep)} onClick=${log}>${c.entry ? 'Save changes' : had > 0 ? 'Add to today' : 'Save meal'}</button></div></main>`;
}
