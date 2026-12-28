// The Meals tab: today's food, adding food, saved meals, goals and trends.
import { html, useState, useEffect, Icon, IconBtn, Sheet, Stepper, Seg, SaveBar, toast, copy, go, when } from './ui.js';
import { db, eat, putEaten, removeEaten, putFood, removeFood, putMeal, removeMeal, weighIn, removeWeighIn, setGoals, setting } from './store.js';
import { list, loadFoods } from './foods.js';
import { vocabulary, understand } from './kitchen.js';
import { dayKey, dayStart, shiftDay, total, scale, amountText, makeItem, perServing, suggestGoals, ACTIVITY, proteinStreak, recent } from './nutrition.js';
import { AmountSheet, CustomFood, FoodPicker, FoodRow, Macros, n0, recentFoods, useFoodSearch, SaveFood, bank, inBank } from './food-ui.js';
import { ScanSheet } from './scan.js';
import { newCook } from './cook.js';
import { Chart } from './chart.js';
import { mealLink, decodeMeal, mealCodeIn } from './share.js';
import { uid } from './model.js';

const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** Food added to an earlier day lands at noon, today's at the current time. */
const stamp = day => day === dayKey(Date.now()) ? Date.now() : dayStart(day) + 12 * 36e5;
const onDay = day => db.eaten.filter(x => dayKey(x.at) === day).sort((a, b) => a.at - b.at);
const Up = ({ to = '/meals', children }) => html`<div class="bar"><${IconBtn} n="back" label="Back" onClick=${() => go(to)} /><div>${children}</div></div>`;
const plain = ({ id, at, mealId, items, ...x }) => x;

function Goal({ label, now, goal, unit = '' }) {
  const k = goal ? Math.min(1, now / goal) : 0;
  return html`<div class="goal"><span>${label}</span><b class="num">${n0(now)}${unit}</b>${goal ? html`<span class="num">of ${n0(goal)}${unit}</span><i role="img" aria-label=${`${Math.round(now / goal * 100)}% of your ${label.toLowerCase()} goal`}><u style=${`width:${k * 100}%`}></u></i>` : null}</div>`;
}

export function Meals({ day }) {
  const today = dayKey(Date.now()), k = /^\d{4}-\d\d-\d\d$/.test(day || '') ? day : today, items = onDay(k), t = total(items), g = db.goals, streak = proteinStreak(db.eaten, g?.p);
  const [open, setOpen] = useState(null), [save, setSave] = useState(false), to = d => go(d === today ? '/meals' : `/meals/${d}`);
  return html`<main class="page"><div class="head"><h1>${k === today ? 'Meals' : when(dayStart(k))}</h1><div style="display:flex"><${IconBtn} n="back" label="Day before" onClick=${() => to(shiftDay(k, -1))} /><${IconBtn} n="right" label="Day after" disabled=${k >= today} onClick=${() => to(shiftDay(k, 1))} /></div></div>
    <section class="day-card"><div class="goals"><${Goal} label="Protein" now=${t.p} goal=${g?.p} unit=" g" /><${Goal} label="Calories" now=${t.kcal} goal=${g?.kcal} /></div>
      <div class="foot num"><span>Carbs ${n0(t.c)}${g?.c ? ` of ${n0(g.c)}` : ''} g</span><span>Fat ${n0(t.f)}${g?.f ? ` of ${n0(g.f)}` : ''} g</span>${streak.days > 0 && html`<span class="streak"><${Icon} n="flame" />${streak.days} ${streak.days === 1 ? 'day' : 'days'}</span>`}</div></section>
    ${!g && html`<button class="note" style="text-align:left;flex-direction:row;align-items:center" onClick=${() => go('/goals')}><span style="flex:1"><b>Set your daily goals</b><br /><span class="soft">Get a suggestion, or type your own.</span></span><${Icon} n="right" /></button>`}
    <div class="two"><a class="btn go" href=${`#/add/${k}`}><${Icon} n="plus" />Add food</a><a class="btn" href="#/cook"><${Icon} n="mic" />Cook</a></div>
    ${db.cook?.items.length ? html`<a class="note row" href="#/cook"><span class="t"><b>Meal in progress</b><span class="s">${db.cook.items.length} ${db.cook.items.length === 1 ? 'ingredient' : 'ingredients'} so far</span></span><${Icon} n="right" /></a>` : null}
    ${items.length ? html`<section class="sec"><ul class="list">${items.map(x => html`<li key=${x.id}><button class="row" onClick=${() => setOpen(x)}><span class="t"><b>${x.name}</b><span class="s num">${time(x.at)} · ${amountText(x)} · ${n0(x.kcal)} cal</span></span><span class="val num" aria-label=${`${n0(x.p)} grams of protein`}>${n0(x.p)} g</span></button></li>`)}</ul><button class="btn plain" onClick=${() => setSave(true)}>Save these as a meal</button></section>`
      : html`<p class="soft" style="text-align:center">Nothing logged ${k === today ? 'yet today' : 'on this day'}.</p>`}
    <nav class="list" aria-label="More for meals">${[['/foods', 'My foods', db.foods.length ? `${db.foods.length} saved for later` : 'Scan or search now, use while cooking'], ['/saved', 'Saved meals', db.saved.length ? `${db.saved.length} saved` : 'One-tap meals and recipes'], ['/trends', 'Averages and weight', 'Your week at a glance'], ['/goals', 'Daily goals', g ? `${n0(g.p)} g protein, ${n0(g.kcal)} cal` : 'Not set']].map(([p, a, b]) => html`<a class="row" href=${`#${p}`}><span class="t"><b>${a}</b><span class="s num">${b}</span></span><${Icon} n="right" /></a>`)}</nav></main>
    ${open && html`<${Entry} x=${open} onClose=${() => setOpen(null)} />`}
    ${save && html`<${Choose} title="Save as a meal" verb="Save meal" named items=${items} onClose=${() => setSave(false)} onDone=${(xs, name) => { putMeal({ id: uid(), name, servings: 1, items: xs.flatMap(x => x.items || [plain(x)]) }); setSave(false); toast('Saved to your meals'); }} />`}`;
}

export function Entry({ x, onClose }) {
  const [n, setN] = useState(x.amount), done = p => { putEaten({ ...x, ...p }); onClose(); }, del = () => { removeEaten(x.id); onClose(); toast('Deleted'); };
  if (x.food) return html`<${AmountSheet} food=${x.food} item=${x} verb="Save" onClose=${onClose} onDelete=${del} onSave=${it => done(it)} />`;
  const m = scale(x, n / x.amount);
  return html`<${Sheet} title=${x.name} onClose=${onClose}><${Stepper} label="Servings" decimal step=${0.5} min=${0.25} max=${50} value=${n} onChange=${setN} /><${Macros} m=${m} />
    ${x.items?.length ? html`<section class="sec"><h3>In one serving</h3><ul class="list">${x.items.map(i => html`<li class="row"><span class="t"><b>${i.name}</b><span class="s num">${amountText(i)}</span></span><span class="num soft">${n0(i.kcal)} cal</span></li>`)}</ul></section>` : null}
    <button class="btn plain bad" onClick=${del}>Delete</button><${SaveBar} onClick=${() => done({ ...m, amount: n, grams: x.grams * n / x.amount })}>Save</${SaveBar}></${Sheet}>`;
}

/** Tick entries from a list, to copy them or save them as a meal. */
function Choose({ title, verb, items, named, onDone, onClose }) {
  const [off, setOff] = useState(new Set()), [name, setName] = useState(''), on = items.filter(x => !off.has(x.id));
  const flip = id => setOff(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return html`<${Sheet} title=${title} onClose=${onClose}>${named && html`<label class="field">Name<input class="text" maxlength="60" placeholder="Like “Usual breakfast”" value=${name} onInput=${e => setName(e.target.value)} /></label>`}
    <div class="list">${items.map(x => html`<button class="row" role="checkbox" aria-checked=${!off.has(x.id)} onClick=${() => flip(x.id)}><span class="box">${!off.has(x.id) && html`<${Icon} n="check" />`}</span><span class="t"><b>${x.name}</b><span class="s num">${amountText(x)} · ${n0(x.kcal)} cal</span></span></button>`)}</div>
    <${SaveBar} onClick=${() => !on.length ? toast('Pick at least one') : named && !name.trim() ? toast('Give it a name first') : onDone(on, name.trim())}>${verb}</${SaveBar}></${Sheet}>`;
}

const logMeal = (m, day, servings = 1) => { const one = perServing(m); return eat([{ name: m.name, amount: servings, unit: 'serving', grams: m.items.reduce((a, x) => a + x.grams, 0) / m.servings * servings, ...scale(one, servings), mealId: m.id, items: m.items.map(x => ({ ...x, amount: x.amount / m.servings, grams: x.grams / m.servings, ...scale(x, 1 / m.servings) })) }], stamp(day)); };

export function AddFood({ day }) {
  const k = /^\d{4}-\d\d-\d\d$/.test(day || '') ? day : dayKey(Date.now()), home = k === dayKey(Date.now()) ? '/meals' : `/meals/${k}`;
  const [q, setQ] = useState(''), [sub, setSub] = useState(null), hits = useFoodSearch(q);
  const said = list.ready && /\d|\b(a|an|half|one|two|three|four|five|six|seven|eight|nine|ten|\w+teen|\w+ty|hundred)\b/i.test(q) ? readSentence(q) : [];
  const add = async (items, msg) => { await eat(items, stamp(k)); toast(msg || `${items[0].name} added`); go(home); };
  const before = onDay(shiftDay(k, -1)), meals = db.saved.filter(m => !q || m.name.toLowerCase().includes(q.toLowerCase())).reverse();
  return html`<main class="page sub"><${Up} to=${home} /><h1>Add food</h1>
    <input class="text" type="search" aria-label="Search foods, or type what you ate" placeholder="Search, or “3 eggs and 2 toast”" value=${q} onInput=${e => setQ(e.target.value)} />
    ${!q && html`<div class="quick"><button onClick=${() => setSub({ scan: true })}><${Icon} n="scan" />Scan</button><button onClick=${() => go('/cook')}><${Icon} n="mic" />Say it</button><button onClick=${() => setSub({ form: true })}><${Icon} n="edit" />Label</button><button disabled=${!before.length} onClick=${() => setSub({ copy: true })}><${Icon} n="copy" />${k === dayKey(Date.now()) ? 'Yesterday' : 'Day before'}</button></div>`}
    ${said.length ? html`<section class="sec"><h2>Add this</h2><ul class="list">${said.map(x => html`<li class="row"><span class="t"><b>${x.name}</b><span class="s num">${amountText(x)} · ${n0(x.p)} g protein</span></span><span class="val num">${n0(x.kcal)} cal</span></li>`)}</ul><button class="btn go" onClick=${() => add(said, said.length > 1 ? `${said.length} foods added` : null)}>${said.length > 1 ? `Add all ${said.length}` : 'Add it'}</button></section>` : null}
    ${meals.length ? html`<section class="sec"><h2>Saved meals</h2><ul class="list">${meals.slice(0, q ? 10 : 5).map(m => { const s = perServing(m); return html`<li class="row"><a class="t" style="color:inherit;text-decoration:none" href=${`#/meal/${m.id}`}><b>${m.name}</b><span class="s num">${n0(s.kcal)} cal · ${n0(s.p)} g protein</span></a><button class="keep" aria-label=${`Add ${m.name}`} onClick=${async () => { await logMeal(m, k); toast(`${m.name} added`); go(home); }}>Add</button></li>`; })}</ul></section>` : null}
    ${q ? hits.length ? html`<section class="sec"><h2>Foods</h2><ul class="list">${hits.map(f => html`<${FoodRow} f=${f} onPick=${food => setSub({ food })} />`)}</ul></section>` : !said.length && html`<p class="soft">Nothing called “${q}”. Try a plainer name, scan it, or enter its label.</p>`
      : recentFoods().length ? html`<section class="sec"><h2>Recent</h2><ul class="list">${recentFoods().map(x => html`<li class="row"><button class="t" style="text-align:left" onClick=${() => setSub({ food: x.food })}><b>${x.name}</b><span class="s num">${amountText(x)} · ${n0(x.kcal)} cal</span></button><button class="keep" aria-label=${`Add ${amountText(x)} ${x.name}`} onClick=${() => add([plain(x)])}>Add</button></li>`)}</ul></section>` : null}</main>
    ${sub?.food && html`<${AmountSheet} food=${sub.food} onClose=${() => setSub(null)} verb=${home === '/meals' ? 'Add to today' : 'Add to this day'} onSave=${async it => { if (sub.food.barcode && !inBank(sub.food)) await putFood(sub.food); add([it]); }} onLater=${sub.made || !inBank(sub.food) ? () => { if (sub.made) { setSub(null); toast('Saved to My foods'); } else { setSub(null); bank(sub.food, save => setSub({ save })); } } : null} kept=${!sub.made && inBank(sub.food)} />`}
    ${sub?.save && html`<${SaveFood} food=${sub.save} onClose=${() => setSub(null)} onSave=${() => { setSub(null); toast('Saved to My foods'); }} />`}
    ${sub?.scan && html`<${ScanSheet} onClose=${() => setSub(null)} onFood=${f => setSub({ food: f })} onMissing=${barcode => setSub({ form: true, barcode })} />`}
    ${sub?.form && html`<${CustomFood} barcode=${sub.barcode} name=${q} onClose=${() => setSub(null)} onSave=${food => setSub({ food, made: true })} />`}
    ${sub?.copy && html`<${Choose} title="Copy from the day before" verb="Add these" items=${before} onClose=${() => setSub(null)} onDone=${xs => add(xs.map(({ id, at, ...x }) => x), xs.length > 1 ? `${xs.length} foods added` : null)} />`}`;
}
/** "3 eggs and 200 g rice" -> log entries. This is food on a plate, so meat and rice count as cooked. */
export function readSentence(q) {
  const names = new Map(list.names); for (const f of db.foods) { names.set(f.name.toLowerCase(), f); if (f.say) names.set(f.say.toLowerCase(), f); }
  const vocab = vocabulary([], names), out = [];
  for (const part of q.toLowerCase().split(/,| and (?!a (?:half|quarter)\b)| plus |\+|&/)) { const r = understand(part, vocab); for (const x of [...r.items, ...r.maybe]) { const it = (x.food.cooked && makeItem(x.food.cooked, x.amount, x.unit)) || makeItem(x.food, x.amount, x.unit); if (it) out.push(it); } }
  return out;
}

export function Saved() {
  const [paste, setPaste] = useState(false), [t, setT] = useState('');
  const take = async () => { const c = mealCodeIn(t), m = c && await decodeMeal(c); if (!m) return toast("That doesn't look like a RepCheck meal link"); await putMeal(m); setPaste(false); go(`/meal/${m.id}`); };
  return html`<main class="page sub"><${Up} /><h1>Saved meals</h1>
    ${db.saved.length ? html`<ul class="list">${[...db.saved].reverse().map(m => { const s = perServing(m); return html`<li><a class="row" href=${`#/meal/${m.id}`}><span class="t"><b>${m.name}</b><span class="s num">${n0(s.kcal)} cal · ${n0(s.p)} g protein${m.servings !== 1 ? ` · makes ${m.servings}` : ''}</span></span><${Icon} n="right" /></a></li>`; })}</ul>` : html`<p class="soft">Save a meal after cooking it, from a day you logged, or build one here.</p>`}
    <div class="two"><button class="btn" onClick=${async () => { const id = uid(); await putMeal({ id, name: 'New meal', servings: 1, items: [] }); go(`/meal/${id}`); }}>Build one</button><button class="btn" onClick=${() => setPaste(true)}>Paste a link</button></div></main>
    ${paste && html`<${Sheet} title="Paste a meal link" onClose=${() => setPaste(false)}><input class="text" aria-label="Meal link" placeholder="https://" value=${t} onInput=${e => setT(e.target.value)} /><button class="btn go" onClick=${take}>Add meal</button></${Sheet}>`}`;
}

/** The foods you keep for later: scanned, searched or typed in. Nothing here counts as eaten. */
export function MyFoods() {
  const [sub, setSub] = useState(null), shut = () => setSub(null), saved = () => { shut(); toast('Saved to My foods'); }, own = f => f.key[0] === 'm' || f.barcode;
  const take = f => { if (inBank(f)) { setSub({ edit: f }); return; } shut(); bank(f, save => setSub({ save })); };
  useEffect(() => { loadFoods().catch(() => {}); }, []);
  return html`<main class="page sub"><div class="bar"><${IconBtn} n="back" label="Back" onClick=${() => history.length > 1 ? history.back() : go('/meals')} /></div><div><h1>My foods</h1><p class="soft" style="margin-top:10px">Keep foods here for later. Nothing is logged until you add it to a day. While you cook, just say the name.</p></div>
    <div class="quick three"><button onClick=${() => setSub({ scan: true })}><${Icon} n="scan" />Scan</button><button onClick=${() => setSub({ find: true })}><${Icon} n="search" />Search</button><button onClick=${() => setSub({ form: true })}><${Icon} n="edit" />Label</button></div>
    ${db.foods.length ? html`<ul class="list">${[...db.foods].reverse().map(f => html`<li key=${f.key}><button class="row" onClick=${() => setSub({ edit: f })}><span class="t"><b>${f.name}</b><span class="s num">${f.say ? `Say “${f.say}” · ` : ''}${n0(f.kcal)} cal, ${n0(f.p)} g protein ${f.noGrams ? 'a serving' : 'in 100 g'}</span></span><${Icon} n="edit" /></button></li>`)}</ul>` : null}</main>
    ${sub?.scan && html`<${ScanSheet} onClose=${shut} onFood=${take} onMissing=${barcode => setSub({ form: true, barcode })} />`}
    ${sub?.find && html`<${FoodPicker} title="Add to My foods" fresh onClose=${shut} onPick=${take} />`}
    ${sub?.form && html`<${CustomFood} barcode=${sub.barcode} onClose=${shut} onSave=${saved} />`}
    ${sub?.save && html`<${SaveFood} food=${sub.save} onClose=${shut} onSave=${saved} />`}
    ${sub?.edit && (own(sub.edit) ? html`<${CustomFood} edit=${sub.edit} onClose=${shut} onSave=${saved} />` : html`<${SaveFood} food=${sub.edit} onClose=${shut} onSave=${saved} />`)}`;
}

export function MealView({ id }) {
  const m = db.saved.find(x => x.id === id), [open, setOpen] = useState(null), [n, setN] = useState(1), [add, setAdd] = useState(null), [del, setDel] = useState(false), [name, setName] = useState(m?.name === 'New meal' && !m.items.length ? '' : m?.name || '');
  if (!m) return html`<main class="page sub"><${Up} to="/saved" /><h1>Not here any more</h1></main>`;
  const put = p => putMeal({ ...m, ...p }), edit = (i, it) => { put({ items: m.items.map((x, j) => j === i ? it : x).filter(Boolean) }); setOpen(null); };
  const share = async () => { const url = await mealLink(m); try { if (navigator.share) return await navigator.share({ title: m.name, url }); } catch (e) { if (e.name === 'AbortError') return; } toast(await copy(url) ? 'Link copied' : 'Could not copy the link'); };
  const cook = async () => { if (db.cook?.items.length) { toast('Finish the meal in progress first'); return go('/cook'); } await newCook({ from: m.id, name: m.name, servings: m.servings, mine: m.items.filter(x => x.food).map(x => ({ food: x.food, say: '', names: [] })) }); go('/cook'); };
  return html`<main class="page sub act"><${Up} to="/saved">${m.items.length ? html`<${IconBtn} n="share" label="Share meal" onClick=${share} />` : null}<${IconBtn} n="trash" label="Delete meal" onClick=${() => setDel(true)} /></${Up}>
    <h1 class="hide">${m.name}</h1><label class="field">Name<input class="text" maxlength="60" placeholder="Like “Chicken and rice”" value=${name} onInput=${e => setName(e.target.value)} onBlur=${() => name.trim() && name.trim() !== m.name && put({ name: name.trim() })} /></label>
    ${m.items.length ? html`<section class="sec"><h2>One serving</h2><${Macros} m=${perServing(m)} /></section>` : null}
    <section class="sec"><h2>Ingredients</h2>${m.items.length ? html`<ul class="list">${m.items.map((x, i) => html`<li><button class="row" onClick=${() => setOpen(i)}><span class="t"><b>${x.name}</b><span class="s num">${amountText(x)}</span></span><span class="val num">${n0(x.kcal)} cal</span></button></li>`)}</ul>` : html`<p class="soft">Add what goes in it.</p>`}<button class="btn" onClick=${() => setAdd({})}><${Icon} n="plus" />Add an ingredient</button></section>
    ${m.items.length ? html`<div class="two"><${Stepper} label="Servings it makes" name="Servings it makes" decimal step=${1} min=${0.5} max=${50} value=${m.servings} onChange=${servings => put({ servings })} /><${Stepper} label="You're having" name="Servings you're having" decimal step=${0.5} min=${0.25} max=${50} value=${n} onChange=${setN} /></div><button class="btn" onClick=${cook}><${Icon} n="mic" />Cook it and weigh as you go</button>` : null}
    <div class="dock"><button class="btn go xl" disabled=${!m.items.length} onClick=${async () => { await logMeal(m, dayKey(Date.now()), n); toast('Added to today'); go('/meals'); }}>Add to today</button></div></main>
    ${open !== null && m.items[open]?.food && html`<${AmountSheet} food=${m.items[open].food} item=${m.items[open]} verb="Save" onClose=${() => setOpen(null)} onSave=${it => edit(open, it)} onDelete=${() => edit(open, null)} />`}
    ${open !== null && m.items[open] && !m.items[open].food && html`<${Sheet} title=${m.items[open].name} onClose=${() => setOpen(null)}><button class="btn bad" onClick=${() => edit(open, null)}>Remove it</button></${Sheet}>`}
    ${add && !add.food && html`<${FoodPicker} title="Add an ingredient" onClose=${() => setAdd(null)} onPick=${food => setAdd({ food })} />`}
    ${add?.food && html`<${AmountSheet} food=${add.food} onClose=${() => setAdd(null)} onSave=${it => { put({ items: [...m.items, it] }); setAdd(null); }} />`}
    ${del && html`<${Sheet} title=${`Delete ${m.name}?`} onClose=${() => setDel(false)}><p>Days you already logged keep it.</p><button class="btn bad" onClick=${() => { removeMeal(id); go('/saved'); toast('Deleted'); }}>Delete</button><button class="btn" onClick=${() => setDel(false)}>Keep it</button></${Sheet}>`}`;
}

export function GetMeal({ code, phone }) {
  const [m, setM] = useState(undefined);
  useEffect(() => { decodeMeal(code).then(setM); }, [code]);
  if (m === undefined) return null;
  if (!m) return html`<main class="page sub"><${Up} /><h1>This link is broken</h1><p>Ask for it to be sent again. Copying the whole link usually fixes it.</p></main>`;
  return html`<main class="page sub act"><${Up} /><div><p class="soft">Someone sent you a meal</p><h1>${m.name}</h1></div><${Macros} m=${perServing(m)} /><p class="soft">In one serving. Makes ${m.servings}.</p>
    ${phone && html`<div class="note"><b>Using RepCheck from your Home Screen?</b><p>Copy this meal, open RepCheck from your Home Screen, go to Meals, then Saved meals, and tap Paste a link.</p><button class="btn" onClick=${async () => toast(await copy(location.href) ? 'Copied. Now open RepCheck and paste.' : 'Could not copy')}>Copy meal</button></div>`}
    <ul class="list">${m.items.map(x => html`<li class="row"><span class="t"><b>${x.name}</b><span class="s num">${amountText(x)}</span></span><span class="num soft">${n0(x.kcal)} cal</span></li>`)}</ul>
    <div class="dock"><button class=${`btn xl ${phone ? '' : 'go'}`} onClick=${async () => { await putMeal(m); go(`/meal/${m.id}`); }}>${phone ? 'Add it in this browser' : 'Save meal'}</button></div></main>`;
}

export function Goals() {
  const last = [...db.body].sort((a, b) => a.id < b.id ? -1 : 1).at(-1)?.lb, [p, setP] = useState({ sex: 'm', age: 30, inches: 70, lb: last || 175, activity: 1.45, aim: 'keep', ...(db.settings.profile || {}), ...(last ? { lb: last } : {}) });
  const [g, setG] = useState(db.goals || null), [ask, setAsk] = useState(!db.goals), put = x => setP(v => ({ ...v, ...x })), idea = suggestGoals(p);
  return html`<main class="page sub act"><${Up} /><h1>Daily goals</h1>
    ${ask ? html`<section class="sec"><${Seg} label="Sex, for the formula" value=${p.sex} onChange=${sex => put({ sex })} options=${[['m', 'Male'], ['f', 'Female']]} />
        <div class="two"><${Stepper} label="Age" value=${p.age} min=${18} max=${99} onChange=${age => put({ age })} /><${Stepper} label="Weight, lb" decimal value=${p.lb} min=${80} max=${500} onChange=${lb => put({ lb })} /><${Stepper} label="Height, feet" value=${Math.floor(p.inches / 12)} min=${4} max=${7} onChange=${f => put({ inches: f * 12 + p.inches % 12 })} /><${Stepper} label="and inches" value=${p.inches % 12} max=${11} onChange=${i => put({ inches: Math.floor(p.inches / 12) * 12 + i })} /></div></section>
      <section class="sec"><h2>A normal day</h2><${Seg} label="Activity" value=${p.activity} onChange=${activity => put({ activity })} options=${ACTIVITY} /></section>
      <section class="sec"><h2>You want to</h2><${Seg} label="Aim" value=${p.aim} onChange=${aim => put({ aim })} options=${[['lose', 'Lose fat'], ['keep', 'Stay the same'], ['gain', 'Gain muscle']]} /></section>
      <section class="sec"><h2>Suggestion</h2><${Macros} m=${idea} /><p class="soft small">An estimate from a standard formula. Adjust it after a couple of weeks if your weight isn't moving the way you want.</p></section>
      <button class="btn plain" onClick=${() => { setG(g || idea); setAsk(false); }}>Type my own instead</button>
      <div class="dock"><button class="btn go xl" onClick=${() => { setting('profile', p); setG(idea); setAsk(false); }}>Use these</button></div>`
    : html`<${Stepper} label="Protein, grams" value=${g.p} step=${5} max=${500} onChange=${v => setG({ ...g, p: v })} /><${Stepper} label="Calories" value=${g.kcal} step=${50} min=${1000} max=${8000} onChange=${v => setG({ ...g, kcal: v })} /><div class="two"><${Stepper} label="Carbs, grams" value=${g.c} step=${5} max=${1200} onChange=${v => setG({ ...g, c: v })} /><${Stepper} label="Fat, grams" value=${g.f} step=${5} max=${400} onChange=${v => setG({ ...g, f: v })} /></div>
      <button class="btn plain" onClick=${() => setAsk(true)}>Get a suggestion</button>
      <div class="dock"><button class="btn go xl" onClick=${() => { setGoals(g); go('/meals'); toast('Goals saved'); }}>Save goals</button></div>`}</main>`;
}

export function Trends() {
  const r = recent(db.eaten), g = db.goals, s = proteinStreak(db.eaten, g?.p), body = [...db.body].sort((a, b) => a.id < b.id ? -1 : 1), today = dayKey(Date.now());
  const [lb, setLb] = useState(body.at(-1)?.lb || db.settings.profile?.lb || 175), top = Math.max(g?.p || 0, ...r.days.map(d => d.p), 1);
  const short = k => new Date(dayStart(k)).toLocaleDateString('en-US', { weekday: 'narrow' });
  return html`<main class="page sub"><${Up} /><h1>Averages and weight</h1>
    <section class="sec"><h2>Last 7 days</h2>${r.average ? html`<${Macros} m=${r.average} /><p class="soft small">Average of the ${r.count} finished ${r.count === 1 ? 'day' : 'days'} you logged.</p>` : html`<p class="soft">Your averages show up after your first full day.</p>`}
      <div class="bars" role="img" aria-label=${`Protein each day: ${r.days.map(d => `${n0(d.p)} g`).join(', ')}`}><div class="soft small">Protein each day${g ? `, goal ${n0(g.p)} g` : ''}</div><div class="cols">${g ? html`<hr style=${`bottom:${g.p / top * 100}%`} />` : null}${r.days.map(d => html`<i class=${g && d.p >= g.p - 0.5 ? 'hit' : ''} style=${`height:${Math.max(d.logged ? 3 : 0, d.p / top * 100)}%`}></i>`)}</div><div class="cols names num">${r.days.map(d => html`<span class=${d.today ? 'now' : ''}><b>${d.logged ? n0(d.p) : '–'}</b>${short(d.key)}</span>`)}</div></div></section>
    ${g ? html`<div class="stats" style="grid-template-columns:1fr 1fr"><div><b class="num">${s.days}</b><span>${s.days === 1 ? 'day' : 'days'} in a row at your protein goal</span></div><div><b class="num">${s.best}</b><span>longest run</span></div></div>` : null}
    <section class="sec"><h2>Body weight</h2>${body.length > 1 ? html`<${Chart} metric="lb" points=${body.map(b => ({ at: dayStart(b.id) + 12 * 36e5, v: b.lb }))} />` : null}
      <${Stepper} label="Today, lb" decimal step=${0.5} min=${50} max=${700} value=${lb} onChange=${setLb} /><button class="btn" onClick=${() => { weighIn(today, lb); toast('Weight saved'); }}>${body.at(-1)?.id === today ? "Update today's weight" : "Save today's weight"}</button>
      ${body.length ? html`<ul class="list">${[...body].reverse().slice(0, 10).map(b => html`<li class="row"><span class="t"><b class="num">${b.lb} lb</b><span class="s">${when(dayStart(b.id))}</span></span><${IconBtn} n="trash" label=${`Delete ${b.lb} lb, ${when(dayStart(b.id))}`} onClick=${() => removeWeighIn(b.id)} /></li>`)}</ul>` : null}</section></main>`;
}
