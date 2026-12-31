// Saved foods and saved meals: one list, and the pages to view and build a meal.
import { html, useState, useEffect, Icon, IconBtn, Sheet, Stepper, Seg, SaveBar, toast, copy, go } from './ui.js';
import { db, eat, putFood, removeFood, putMeal, removeMeal } from './store.js';
import { loadFoods } from './foods.js';
import { dayKey, dayStart, scale, scaleItems, amountText, perServing } from './nutrition.js';
import { AmountSheet, AddIngredient, CustomFood, FoodPicker, Macros, n0, SaveFood, inBank } from './food-ui.js';
import { ScanSheet } from './scan.js';
import { newCook } from './cook.js';
import { mealLink, decodeMeal, mealCodeIn } from './share.js';
import { uid } from './model.js';

const Up = ({ to = '/saved', label = 'Back', onClick, children }) => html`<div class="bar"><${IconBtn} n="back" label=${label} onClick=${onClick || (() => go(to))} /><div>${children}</div></div>`;
export const FoodTabs = ({ at }) => html`<${Seg} label="Show" value=${at} onChange=${v => go(v === 'today' ? '/meals' : `/${v}`)} options=${[['today', 'Today'], ['saved', 'Saved'], ['days', 'History']]} />`;
/** Food added to an earlier day lands at noon, today's at the current time. */
export const stamp = day => day === dayKey(Date.now()) ? Date.now() : dayStart(day) + 12 * 36e5;
export const logMeal = (m, day, servings = 1) => eat([{ name: m.name, amount: servings, unit: 'serving', grams: m.items.reduce((a, x) => a + x.grams, 0) / m.servings * servings, ...scale(perServing(m), servings), mealId: m.id, made: m.servings, items: scaleItems(m.items, 1 / m.servings) }], stamp(day));
const byName = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
const has = (text, q) => q.toLowerCase().split(/\s+/).every(w => text.toLowerCase().includes(w));

/** One saved food: its numbers, and everything you can do with it. */
function FoodCard({ food, onUse, onEdit, onClose }) {
  const gone = () => { removeFood(food.key); onClose(); toast(`${food.name} deleted`, () => putFood(food)); }, inMeals = db.saved.filter(m => m.items.some(x => x.food?.key === food.key));
  return html`<${Sheet} title=${food.name} onClose=${onClose}><p class="soft">${food.noGrams ? 'In one serving' : 'In 100 grams'}</p><${Macros} m=${food} />
    ${food.say && html`<p>Nickname: <b>“${food.say}”</b></p>`}${inMeals.length ? html`<p class="soft">Used in ${inMeals.map(m => m.name).join(', ')}.</p>` : null}
    <div class="two"><button class="btn" onClick=${onEdit}><${Icon} n="edit" />Edit</button><button class="btn bad" onClick=${gone}><${Icon} n="trash" />Delete</button></div>
    <${SaveBar} onClick=${onUse}>Add to today</${SaveBar}></${Sheet}>`;
}

export function Saved() {
  const [q, setQ] = useState(''), [sub, setSub] = useState(null), [all, setAll] = useState(false), [t, setT] = useState(''), shut = () => setSub(null), kept = () => { shut(); toast('Saved to your foods'); };
  useEffect(() => { loadFoods().catch(() => {}); }, []);
  const foods = db.foods.filter(f => has(`${f.name} ${f.say || ''}`, q)).sort(byName), meals = db.saved.filter(m => m.items.length && has(`${m.name} ${m.items.map(x => x.name).join(' ')}`, q)).sort(byName), few = all || q ? meals : meals.slice(0, 6);
  const take = f => { if (inBank(f)) return setSub({ food: db.foods.find(x => x.key === f.key) }); setSub({ save: f }); };
  const paste = async () => { const c = mealCodeIn(t), m = c && await decodeMeal(c); if (!m) return toast("That doesn't look like a RepCheck meal link"); await putMeal(m); go(`/meal/${m.id}`); };
  const own = f => f.key[0] === 'm' || f.barcode, empty = !db.foods.length && !db.saved.length;
  return html`<main class="page"><div class="head"><h1>Food</h1><button class="btn newbtn" onClick=${() => setSub({ menu: true })}><${Icon} n="plus" />New</button></div><${FoodTabs} at="saved" />
    ${empty ? html`<div class="note"><b>Keep what you use often</b><p>Save foods by scanning or searching, and put them together into meals. Nothing here counts as eaten until you add it to a day.</p></div>`
      : html`<input class="text" type="search" aria-label="Search saved foods and meals" placeholder="Search saved foods and meals" value=${q} onInput=${e => setQ(e.target.value)} />`}
    ${q && !foods.length && !meals.length ? html`<p class="soft">Nothing saved matches “${q}”.</p>` : null}
    ${meals.length || (!q && !empty) ? html`<section class="sec"><div class="head"><h2>Meals</h2><span class="soft num">${meals.length || ''}</span></div>${meals.length ? html`<ul class="list">${few.map(m => { const s = perServing(m); return html`<li key=${m.id}><a class="row" href=${`#/meal/${m.id}`}><span class="t"><b>${m.name}</b><span class="s num">${n0(s.kcal)} cal, ${n0(s.p)} g protein a serving</span></span><${Icon} n="right" /></a></li>`; })}</ul>` : html`<button class="btn" onClick=${() => go('/build')}>Build your first meal</button>`}
      ${few.length < meals.length && html`<button class="btn plain" onClick=${() => setAll(true)}>Show all ${meals.length} meals</button>`}</section>` : null}
    ${foods.length || (!q && !empty) ? html`<section class="sec"><div class="head"><h2>Foods</h2><span class="soft num">${foods.length || ''}</span></div>${foods.length ? html`<ul class="list">${foods.map(f => html`<li key=${f.key}><button class="row" onClick=${() => setSub({ food: f })}><span class="t"><b>${f.name}</b><span class="s num">${n0(f.kcal)} cal, ${n0(f.p)} g protein ${f.noGrams ? 'a serving' : 'in 100 g'}</span>${f.say && html`<span class="s">Say “${f.say}”</span>`}</span><${Icon} n="right" /></button></li>`)}</ul>` : html`<button class="btn" onClick=${() => setSub({ menu: true })}>Save your first food</button>`}</section>` : null}</main>
    ${sub?.menu && html`<${Sheet} title="New" onClose=${shut}><section class="sec"><h3>Food</h3><div class="quick three"><button onClick=${() => setSub({ scan: true })}><${Icon} n="scan" />Scan</button><button onClick=${() => setSub({ find: true })}><${Icon} n="search" />Search</button><button onClick=${() => setSub({ form: true })}><${Icon} n="edit" />Label</button></div></section>
      <section class="sec"><h3>Meal</h3><button class="btn" onClick=${() => go('/build')}>Build a meal</button><button class="btn" onClick=${() => setSub({ paste: true })}>Paste a meal link</button></section></${Sheet}>`}
    ${sub?.food && html`<${FoodCard} food=${sub.food} onClose=${shut} onUse=${() => setSub({ use: sub.food })} onEdit=${() => setSub({ edit: sub.food })} />`}
    ${sub?.use && html`<${AmountSheet} food=${sub.use} verb="Add to today" onClose=${shut} onSave=${async it => { await eat([it], Date.now()); shut(); toast(`${it.name} added to today`); }} />`}
    ${sub?.edit && (own(sub.edit) ? html`<${CustomFood} edit=${sub.edit} onClose=${shut} onSave=${() => { shut(); toast('Saved'); }} />` : html`<${SaveFood} food=${sub.edit} onClose=${shut} onSave=${() => { shut(); toast('Saved'); }} />`)}
    ${sub?.scan && html`<${ScanSheet} onClose=${shut} onFood=${take} onMissing=${barcode => setSub({ form: true, barcode })} />`}
    ${sub?.find && html`<${FoodPicker} title="Save a food" fresh onClose=${shut} onPick=${take} />`}
    ${sub?.form && html`<${CustomFood} barcode=${sub.barcode} onClose=${shut} onSave=${kept} />`}
    ${sub?.save && html`<${SaveFood} food=${sub.save} onClose=${shut} onSave=${kept} />`}
    ${sub?.paste && html`<${Sheet} title="Paste a meal link" onClose=${shut}><input class="text" aria-label="Meal link" placeholder="https://" value=${t} onInput=${e => setT(e.target.value)} /><button class="btn go" onClick=${paste}>Add meal</button></${Sheet}>`}`;
}

const Ingredients = ({ items, onOpen }) => html`<ul class="list">${items.map((x, i) => { const inner = html`<span class="t"><b>${x.name}</b><span class="s num">${amountText(x)}</span></span><span class="val num">${n0(x.kcal)} cal</span>`; return html`<li>${onOpen ? html`<button class="row" onClick=${() => onOpen(i)}>${inner}</button>` : html`<div class="row">${inner}</div>`}</li>`; })}</ul>`;

/** A saved meal: its numbers, and what you can do with it. */
export function MealView({ id }) {
  const m = db.saved.find(x => x.id === id), [n, setN] = useState(1);
  if (!m) return html`<main class="page sub"><${Up} /><h1>Not here any more</h1></main>`;
  const share = async () => { const url = await mealLink(m); try { if (navigator.share) return await navigator.share({ title: m.name, url }); } catch (e) { if (e.name === 'AbortError') return; } toast(await copy(url) ? 'Link copied' : 'Could not copy the link'); };
  const cook = async () => { if (db.cook?.items.length) { toast('Finish the meal in progress first'); return go('/cook'); } await newCook({ from: m.id, name: m.name, servings: m.servings, mine: m.items.filter(x => x.food).map(x => ({ food: x.food, say: db.foods.find(f => f.key === x.food.key)?.say || '', names: [] })) }); go('/cook'); };
  const gone = () => { removeMeal(id); go('/saved'); toast(`${m.name} deleted`, () => putMeal(m)); };
  return html`<main class="page sub act"><${Up}><${IconBtn} n="share" label="Share meal" onClick=${share} /></${Up}><h1>${m.name}</h1>
    <section class="sec"><h2>One serving</h2><${Macros} m=${perServing(m)} /></section>
    <section class="sec"><div class="head"><h2>Ingredients</h2><span class="soft">Makes ${m.servings} ${m.servings === 1 ? 'serving' : 'servings'}</span></div><${Ingredients} items=${m.items} /></section>
    <button class="btn" onClick=${cook}><${Icon} n="mic" />Cook it and weigh as you go</button>
    <div class="two"><button class="btn" onClick=${() => go(`/build/${id}`)}><${Icon} n="edit" />Edit</button><button class="btn bad" onClick=${gone}><${Icon} n="trash" />Delete</button></div>
    <${Stepper} label="Servings you're having" decimal step=${0.5} min=${0.25} max=${50} value=${n} onChange=${setN} />
    <div class="dock"><button class="btn go xl" onClick=${async () => { await logMeal(m, dayKey(Date.now()), n); toast('Added to today'); go('/meals'); }}>Add to today</button></div></main>`;
}

/** Build a new meal or change one. Nothing is kept until Save. */
export function MealEdit({ id }) {
  const old = db.saved.find(x => x.id === id), [m, setM] = useState(old || { name: '', servings: 1, items: [] }), [open, setOpen] = useState(null), [add, setAdd] = useState(false), [ask, setAsk] = useState(false);
  if (id && !old) return html`<main class="page sub"><${Up} /><h1>Not here any more</h1></main>`;
  const put = p => setM(v => ({ ...v, ...p })), to = old ? `/meal/${id}` : '/saved', changed = old ? m !== old : m.name.trim() || m.items.length;
  const edit = (i, it) => { put({ items: m.items.map((x, j) => j === i ? it : x).filter(Boolean) }); setOpen(null); }, x = open !== null && m.items[open];
  const save = async () => { if (!m.name.trim()) return toast('Give it a name first'); if (!m.items.length) return toast('Add at least one food'); const n = { ...m, name: m.name.trim(), id: old?.id || uid() }; await putMeal(n); go(`/meal/${n.id}`); toast('Meal saved'); };
  return html`<main class="page sub act"><${Up} onClick=${() => changed ? setAsk(true) : go(to)} /><h1>${old ? 'Edit meal' : 'New meal'}</h1>
    <label class="field">Name<input class="text" maxlength="60" placeholder="Like “Chicken and rice”" value=${m.name} onInput=${e => put({ name: e.target.value })} /></label>
    <section class="sec"><h2>Foods in it</h2>${m.items.length ? html`<${Ingredients} items=${m.items} onOpen=${setOpen} />` : html`<p class="soft">Add everything that goes in, with the amounts for the whole meal.</p>`}<button class="btn" onClick=${() => setAdd(true)}><${Icon} n="plus" />Add a food</button></section>
    <${Stepper} label="Servings it makes" decimal step=${1} min=${0.5} max=${50} value=${m.servings} onChange=${servings => put({ servings })} />
    ${m.items.length ? html`<section class="sec"><h2>One serving</h2><${Macros} m=${perServing(m)} /></section>` : null}
    <div class="dock"><button class="btn go xl" onClick=${save}>Save meal</button></div></main>
    ${x && x.food && html`<${AmountSheet} food=${x.food} item=${x} verb="Done" onClose=${() => setOpen(null)} onSave=${it => edit(open, it)} onDelete=${() => edit(open, null)} />`}
    ${x && !x.food && html`<${Sheet} title=${x.name} onClose=${() => setOpen(null)}><button class="btn bad" onClick=${() => edit(open, null)}>Remove it</button></${Sheet}>`}
    ${add && html`<${AddIngredient} title="Add a food" verb="Add to this meal" onClose=${() => setAdd(false)} onItems=${items => { put({ items: [...m.items, ...items] }); setAdd(false); }} />`}
    ${ask && html`<${Sheet} title="Leave without saving?" onClose=${() => setAsk(false)}><button class="btn go" onClick=${() => { setAsk(false); save(); }}>Save meal</button><button class="btn bad" onClick=${() => go(to)}>Leave without saving</button></${Sheet}>`}`;
}

export function GetMeal({ code, phone }) {
  const [m, setM] = useState(undefined);
  useEffect(() => { decodeMeal(code).then(setM); }, [code]);
  if (m === undefined) return null;
  if (!m) return html`<main class="page sub"><${Up} to="/meals" /><h1>This link is broken</h1><p>Ask for it to be sent again. Copying the whole link usually fixes it.</p></main>`;
  return html`<main class="page sub act"><${Up} to="/meals" /><div><p class="soft">Someone sent you a meal</p><h1>${m.name}</h1></div><${Macros} m=${perServing(m)} /><p class="soft">In one serving. Makes ${m.servings}.</p>
    ${phone && html`<div class="note"><b>Using RepCheck from your Home Screen?</b><p>Copy this meal, open RepCheck from your Home Screen, go to Food, then Saved, tap New, and choose Paste a meal link.</p><button class="btn" onClick=${async () => toast(await copy(location.href) ? 'Copied. Now open RepCheck and paste.' : 'Could not copy')}>Copy meal</button></div>`}
    <${Ingredients} items=${m.items} />
    <div class="dock"><button class=${`btn xl ${phone ? '' : 'go'}`} onClick=${async () => { await putMeal(m); go(`/meal/${m.id}`); }}>${phone ? 'Add it in this browser' : 'Save meal'}</button></div></main>`;
}
