// The Food tab: a day's food, adding to it, goals and trends. Saved foods and meals are in saved.js.
import { html, useState, Icon, IconBtn, Sheet, Stepper, Seg, SaveBar, toast, go, when } from './ui.js';
import { db, eat, putEaten, removeEaten, putMeal, weighIn, removeWeighIn, setGoals, setting } from './store.js';
import { list } from './foods.js';
import { dayKey, dayStart, shiftDay, total, scale, scaleItems, amountText, perServing, suggestGoals, ACTIVITY, proteinStreak, recent, goalsOn } from './nutrition.js';
import { AmountSheet, AddIngredient, CustomFood, FoodRow, Macros, MealAmount, n0, recentFoods, useFoodSearch, inBank, keepSay } from './food-ui.js';
import { FoodTabs, logMeal, stamp } from './saved.js';
import { ScanSheet } from './scan.js';
import { readSentence, SaySheet } from './say.js';
import { audio } from './runner.js';
import { scoreOn, FoodWeek, FoodHistory } from './food-history.js';
import { WorkNote } from './calendar.js';
import { cookEntry } from './cook.js';
import { Chart } from './chart.js';
import { uid } from './model.js';

const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const onDay = day => db.eaten.filter(x => dayKey(x.at) === day).sort((a, b) => a.at - b.at);
const Up = ({ to = '/meals', children }) => html`<div class="bar"><${IconBtn} n="back" label="Back" onClick=${() => go(to)} /><div>${children}</div></div>`;
/** The protein goal that counted on a day. */
const proteinOn = k => goalsOn(db.goalLog, db.goals, k)?.p;
const plain = ({ id, at, mealId, items, ...x }) => x;

function Goal({ label, now, goal, hit, unit = '' }) {
  const k = goal ? Math.min(1, now / goal) : 0;
  return html`<div class="goal"><span>${label}</span><b class="num">${n0(now)}${unit}</b>${goal ? html`<span class="num of">${hit && html`<${Icon} n="check" /><span class="hide">Goal reached, </span>`}of ${n0(goal)}${unit}</span><i role="img" aria-label=${`${Math.round(now / goal * 100)}% of your ${label.toLowerCase()} goal`}><u style=${`width:${k * 100}%`}></u></i>` : null}</div>`;
}

export function Meals({ day }) {
  const today = dayKey(Date.now()), k = /^\d{4}-\d\d-\d\d$/.test(day || '') ? day : today, items = onDay(k), t = total(items), g = goalsOn(db.goalLog, db.goals, k), hit = scoreOn(k, items), streak = proteinStreak(db.eaten, proteinOn);
  const [open, setOpen] = useState(null), [save, setSave] = useState(false), to = d => go(d === today ? '/meals' : `/meals/${d}`);
  return html`<main class="page"><h1>Food</h1><${FoodTabs} at="today" />${db.eaten.length ? html`<${FoodWeek} day=${k} onPick=${to} />` : null}
    <div class="daynav"><${IconBtn} n="back" label="Day before" onClick=${() => to(shiftDay(k, -1))} /><h2>${when(dayStart(k))}</h2><${IconBtn} n="right" label="Day after" disabled=${k >= today} onClick=${() => to(shiftDay(k, 1))} /></div>
    <section class="day-card"><div class="goals"><${Goal} label="Protein" now=${t.p} goal=${g?.p} hit=${hit?.p} unit=" g" /><${Goal} label="Calories" now=${t.kcal} goal=${g?.kcal} hit=${hit?.kcal} /></div>
      <div class="foot num"><span>Carbs ${n0(t.c)}${g?.c ? ` of ${n0(g.c)}` : ''} g</span><span>Fat ${n0(t.f)}${g?.f ? ` of ${n0(g.f)}` : ''} g</span>${streak.days > 0 && html`<span class="streak"><${Icon} n="flame" />${streak.days} ${streak.days === 1 ? 'day' : 'days'}</span>`}</div></section>
    ${!g && html`<button class="note" style="text-align:left;flex-direction:row;align-items:center" onClick=${() => go('/goals')}><span style="flex:1"><b>Set your daily goals</b><br /><span class="soft">Get a suggestion, or type your own.</span></span><${Icon} n="right" /></button>`}
    <div class="two"><a class="btn go" href=${`#/add/${k}`}><${Icon} n="plus" />Add food</a><a class="btn" href="#/cook"><${Icon} n="mic" />Cook</a></div>
    ${db.cook?.items.length ? html`<a class="note row" href="#/cook"><span class="t"><b>Meal in progress</b><span class="s">${db.cook.items.length} ${db.cook.items.length === 1 ? 'ingredient' : 'ingredients'} so far</span></span><${Icon} n="right" /></a>` : null}
    ${items.length ? html`<section class="sec"><ul class="list">${items.map(x => html`<li key=${x.id}><button class="row" onClick=${() => setOpen(x)}><span class="t"><b>${x.name}</b><span class="s num">${time(x.at)} · ${amountText(x)} · ${n0(x.kcal)} cal</span></span><span class="val num" aria-label=${`${n0(x.p)} grams of protein`}>${n0(x.p)} g</span></button></li>`)}</ul><button class="btn plain" onClick=${() => setSave(true)}>Save these as a meal</button></section>`
      : html`<p class="soft" style="text-align:center">Nothing logged ${k === today ? 'yet today' : 'on this day'}.</p>`}
    <${WorkNote} sessions=${db.sessions} day=${k} />
    <nav class="list" aria-label="More about your food">${[['/trends', 'Averages and weight', 'Your week at a glance'], ['/goals', 'Daily goals', db.goals ? `${n0(db.goals.p)} g protein, ${n0(db.goals.kcal)} cal` : 'Not set']].map(([p, a, b]) => html`<a class="row" href=${`#${p}`}><span class="t"><b>${a}</b><span class="s num">${b}</span></span><${Icon} n="right" /></a>`)}</nav></main>
    ${open && html`<${Entry} x=${open} onClose=${() => setOpen(null)} />`}
    ${save && html`<${Choose} title="Save as a meal" verb="Save meal" named items=${items} onClose=${() => setSave(false)} onDone=${(xs, name) => { putMeal({ id: uid(), name, servings: 1, items: xs.flatMap(x => x.items ? scaleItems(x.items, x.amount) : [plain(x)]) }); setSave(false); toast('Saved to your meals'); }} />`}`;
}

export const FoodPast = () => html`<main class="page"><h1>Food</h1><${FoodTabs} at="days" /><${FoodHistory} entry=${Entry} /></main>`;

/** The day something was eaten. Picking another day moves it there, at the same time of day. */
const DayField = ({ value, onChange }) => html`<label class="field">Day<input class="text" type="date" max=${dayKey(Date.now())} value=${value} onInput=${e => e.target.value && onChange(e.target.value)} /></label>`;

/** One thing you logged: change the amount, the day, or what went into it. */
export function Entry({ x, onClose }) {
  const [n, setN] = useState(x.amount), [day, setDay] = useState(dayKey(x.at)), [items, setItems] = useState(x.items), [open, setOpen] = useState(null), [add, setAdd] = useState(false);
  const from = dayKey(x.at), at = Math.min(Date.now(), dayStart(day) + (x.at - dayStart(from)));
  const done = p => { putEaten({ ...x, ...p, at: day === from ? x.at : at }); onClose(); if (day !== from) toast(`Moved to ${when(at).replace(/^(Today|Yesterday)$/, t => t.toLowerCase())}`); };
  const del = () => { removeEaten(x.id); onClose(); toast(`${x.name} deleted`, () => putEaten(x)); };
  if (x.food) return html`<${AmountSheet} food=${x.food} item=${x} verb="Save" onClose=${onClose} onDelete=${del} onSave=${done} kept=${inBank(x.food)} onLater=${inBank(x.food) ? null : say => keepSay(x.food, say)}><${DayField} value=${day} onChange=${setDay} /></${AmountSheet}>`;
  const edit = (i, it) => { setItems(l => l.map((y, j) => j === i ? it : y).filter(Boolean)); setOpen(null); }, changed = items !== x.items, i = open !== null && items[open], m = changed ? scale(total(items), n) : scale(x, n / x.amount);
  if (i?.food) return html`<${AmountSheet} food=${i.food} item=${i} verb="Done" onClose=${() => setOpen(null)} onSave=${it => edit(open, it)} onDelete=${() => edit(open, null)} />`;
  if (add) return html`<${AddIngredient} verb="Add to this meal" onClose=${() => setAdd(false)} onItems=${more => { setItems(l => [...l, ...more]); setAdd(false); }} />`;
  const cook = () => { if (db.cook?.items.length) { toast('Finish the meal in progress first'); return go('/cook'); } onClose(); cookEntry({ ...x, amount: n, items, at: day === from ? x.at : at }); };
  const save = () => items && !items.length ? toast('Add a food, or delete the meal') : done({ ...m, amount: n, items, grams: changed ? items.reduce((a, y) => a + y.grams, 0) * n : x.grams * n / x.amount });
  return html`<${Sheet} title=${x.name} onClose=${onClose}><${Stepper} label="Servings" decimal step=${0.5} min=${0.25} max=${50} value=${n} onChange=${setN} /><${Macros} m=${m} /><${DayField} value=${day} onChange=${setDay} />
    ${items ? html`<section class="sec"><h3>In one serving</h3><ul class="list">${items.map((y, j) => html`<li><button class="row" onClick=${() => y.food ? setOpen(j) : edit(j, null)}><span class="t"><b>${y.name}</b><span class="s num">${amountText(y)}</span></span><span class="num soft">${n0(y.kcal)} cal</span><${Icon} n=${y.food ? 'right' : 'x'} /></button></li>`)}</ul><h3>Add more</h3><div class="two"><button class="btn" onClick=${() => setAdd(true)}><${Icon} n="plus" />Pick a food</button><button class="btn" onClick=${cook}><${Icon} n="mic" />Cook mode</button></div>${changed && html`<p class="soft small">Only this entry changes. The saved meal stays the same.</p>`}</section>` : null}
    <button class="btn plain bad" onClick=${del}>Delete</button><${SaveBar} onClick=${save}>Save</${SaveBar}></${Sheet}>`;
}

/** Tick entries from a list, to copy them or save them as a meal. */
function Choose({ title, verb, items, named, onDone, onClose }) {
  const [off, setOff] = useState(new Set()), [name, setName] = useState(''), on = items.filter(x => !off.has(x.id));
  const flip = id => setOff(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return html`<${Sheet} title=${title} onClose=${onClose}>${named && html`<label class="field">Name<input class="text" maxlength="60" placeholder="Like “Usual breakfast”" value=${name} onInput=${e => setName(e.target.value)} /></label>`}
    <div class="list">${items.map(x => html`<button class="row" role="checkbox" aria-checked=${!off.has(x.id)} onClick=${() => flip(x.id)}><span class="box">${!off.has(x.id) && html`<${Icon} n="check" />`}</span><span class="t"><b>${x.name}</b><span class="s num">${amountText(x)} · ${n0(x.kcal)} cal</span></span></button>`)}</div>
    <${SaveBar} onClick=${() => !on.length ? toast('Pick at least one') : named && !name.trim() ? toast('Give it a name first') : onDone(on, name.trim())}>${verb}</${SaveBar}></${Sheet}>`;
}

export function AddFood({ day }) {
  const k = /^\d{4}-\d\d-\d\d$/.test(day || '') ? day : dayKey(Date.now()), home = k === dayKey(Date.now()) ? '/meals' : `/meals/${k}`;
  const [q, setQ] = useState(''), [sub, setSub] = useState(null), hits = useFoodSearch(q);
  const said = list.ready && /\d|\b(a|an|half|one|two|three|four|five|six|seven|eight|nine|ten|\w+teen|\w+ty|hundred)\b/i.test(q) ? readSentence(q) : [];
  const add = async (items, msg) => { await eat(items, stamp(k)); toast(msg || `${items[0].name} added`); go(home); };
  const before = onDay(shiftDay(k, -1)), meals = db.saved.filter(m => m.items.length && (!q || m.name.toLowerCase().includes(q.toLowerCase()))).reverse(), foods = [...db.foods].reverse(), verb = home === '/meals' ? 'Add to today' : 'Add to this day';
  return html`<main class="page sub"><${Up} to=${home} /><h1>Add food</h1>
    <input class="text" type="search" aria-label="Search foods, or type what you ate" placeholder="Search, or “3 eggs and 2 toast”" value=${q} onInput=${e => setQ(e.target.value)} />
    ${!q && html`<div class="quick"><button onClick=${() => setSub({ scan: true })}><${Icon} n="scan" />Scan</button><button onClick=${() => { audio.unlock(); setSub({ say: true }); }}><${Icon} n="mic" />Say it</button><button onClick=${() => setSub({ form: true })}><${Icon} n="edit" />Label</button><button disabled=${!before.length} onClick=${() => setSub({ copy: true })}><${Icon} n="copy" />${k === dayKey(Date.now()) ? 'Yesterday' : 'Day before'}</button></div>`}
    ${said.length ? html`<section class="sec"><h2>Add this</h2><ul class="list">${said.map(x => html`<li class="row"><span class="t"><b>${x.name}</b><span class="s num">${amountText(x)} · ${n0(x.p)} g protein</span></span><span class="val num">${n0(x.kcal)} cal</span></li>`)}</ul><button class="btn go" onClick=${() => add(said, said.length > 1 ? `${said.length} foods added` : null)}>${said.length > 1 ? `Add all ${said.length}` : 'Add it'}</button></section>` : null}
    ${meals.length ? html`<section class="sec"><h2>Saved meals</h2><ul class="list">${meals.slice(0, q ? 10 : 5).map(m => { const s = perServing(m); return html`<li class="row"><button class="t" style="text-align:left" onClick=${() => setSub({ meal: m })}><b>${m.name}</b><span class="s num">${n0(s.kcal)} cal · ${n0(s.p)} g protein</span></button><button class="keep" aria-label=${`Add ${m.name}`} onClick=${async () => { await logMeal(m, k); toast(`${m.name} added`); go(home); }}>Add</button></li>`; })}</ul></section>` : null}
    ${q ? hits.length ? html`<section class="sec"><h2>Foods</h2><ul class="list">${hits.map(f => html`<${FoodRow} f=${f} onPick=${food => setSub({ food })} />`)}</ul></section>` : !said.length && html`<p class="soft">Nothing called “${q}”. Try a plainer name, scan it, or enter its label.</p>`
      : html`${foods.length ? html`<section class="sec"><div class="head"><h2>Saved foods</h2>${foods.length > 4 && html`<a class="more" href="#/saved">See all ${foods.length}</a>`}</div><ul class="list">${foods.slice(0, 4).map(f => html`<${FoodRow} f=${f} onPick=${food => setSub({ food })} />`)}</ul></section>` : null}${recentFoods().length ? html`<section class="sec"><h2>Recent</h2><ul class="list">${recentFoods().map(x => html`<li class="row"><button class="t" style="text-align:left" onClick=${() => setSub({ food: x.food })}><b>${x.name}</b><span class="s num">${amountText(x)} · ${n0(x.kcal)} cal</span></button><button class="keep" aria-label=${`Add ${amountText(x)} ${x.name}`} onClick=${() => add([plain(x)])}>Add</button></li>`)}</ul></section>` : null}`}</main>
    ${sub?.say && html`<${SaySheet} verb=${verb} onClose=${() => setSub(null)} onAdd=${items => add(items, items.length > 1 ? `${items.length} foods added` : null)} />`}
    ${sub?.meal && html`<${MealAmount} meal=${sub.meal} verb=${verb} onClose=${() => setSub(null)} onAdd=${async n => { await logMeal(sub.meal, k, n); toast(`${sub.meal.name} added`); go(home); }} />`}
    ${sub?.food && html`<${AmountSheet} food=${sub.food} onClose=${() => setSub(null)} verb=${verb} onSave=${async (it, say) => { if (sub.food.barcode && !inBank(sub.food)) await keepSay(sub.food, say, true); add([it]); }} onLater=${sub.made || !inBank(sub.food) ? say => { setSub(null); keepSay(sub.food, say); } : null} kept=${!sub.made && inBank(sub.food)} />`}
    ${sub?.scan && html`<${ScanSheet} onClose=${() => setSub(null)} onFood=${f => setSub({ food: f })} onMissing=${barcode => setSub({ form: true, barcode })} />`}
    ${sub?.form && html`<${CustomFood} barcode=${sub.barcode} name=${q} onClose=${() => setSub(null)} onSave=${food => setSub({ food, made: true })} />`}
    ${sub?.copy && html`<${Choose} title="Copy from the day before" verb="Add these" items=${before} onClose=${() => setSub(null)} onDone=${xs => add(xs.map(({ id, at, ...x }) => x), xs.length > 1 ? `${xs.length} foods added` : null)} />`}`;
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
  const r = recent(db.eaten), g = db.goals, s = proteinStreak(db.eaten, proteinOn), body = [...db.body].sort((a, b) => a.id < b.id ? -1 : 1), today = dayKey(Date.now());
  const [lb, setLb] = useState(body.at(-1)?.lb || db.settings.profile?.lb || 175), top = Math.max(g?.p || 0, ...r.days.map(d => d.p), 1);
  const short = k => new Date(dayStart(k)).toLocaleDateString('en-US', { weekday: 'narrow' });
  return html`<main class="page sub"><${Up} /><h1>Averages and weight</h1>
    <section class="sec"><h2>Last 7 days</h2>${r.average ? html`<${Macros} m=${r.average} /><p class="soft small">Average of the ${r.count} finished ${r.count === 1 ? 'day' : 'days'} you logged.</p>` : html`<p class="soft">Your averages show up after your first full day.</p>`}
      <div class="bars" role="img" aria-label=${`Protein each day: ${r.days.map(d => `${n0(d.p)} g`).join(', ')}`}><div class="soft small">Protein each day${g ? `, goal ${n0(g.p)} g` : ''}</div><div class="cols">${g ? html`<hr style=${`bottom:${g.p / top * 100}%`} />` : null}${r.days.map(d => html`<i class=${d.p > 0 && d.p >= proteinOn(d.key) - 0.5 ? 'hit' : ''} style=${`height:${Math.max(d.logged ? 3 : 0, d.p / top * 100)}%`}></i>`)}</div><div class="cols names num">${r.days.map(d => html`<span class=${d.today ? 'now' : ''}><b>${d.logged ? n0(d.p) : '–'}</b>${short(d.key)}</span>`)}</div></div></section>
    ${g ? html`<div class="stats" style="grid-template-columns:1fr 1fr"><div><b class="num">${s.days}</b><span>${s.days === 1 ? 'day' : 'days'} in a row at your protein goal</span></div><div><b class="num">${s.best}</b><span>longest run</span></div></div>` : null}
    <section class="sec"><h2>Body weight</h2>${body.length > 1 ? html`<${Chart} metric="lb" points=${body.map(b => ({ at: dayStart(b.id) + 12 * 36e5, v: b.lb }))} />` : null}
      <${Stepper} label="Today, lb" decimal step=${0.5} min=${50} max=${700} value=${lb} onChange=${setLb} /><button class="btn" onClick=${() => { weighIn(today, lb); toast('Weight saved'); }}>${body.at(-1)?.id === today ? "Update today's weight" : "Save today's weight"}</button>
      ${body.length ? html`<ul class="list">${[...body].reverse().slice(0, 10).map(b => html`<li class="row"><span class="t"><b class="num">${b.lb} lb</b><span class="s">${when(dayStart(b.id))}</span></span><${IconBtn} n="trash" label=${`Delete ${b.lb} lb, ${when(dayStart(b.id))}`} onClick=${() => removeWeighIn(b.id)} /></li>`)}</ul>` : null}</section></main>`;
}
