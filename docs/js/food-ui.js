// Pieces shared by the Food tab and cooking mode: picking a food, choosing how much, and entering your own.
import { html, useState, useEffect, useRef, Icon, Sheet, Stepper, SaveBar, Macros, n0, toast } from './ui.js';
import { db, putFood } from './store.js';
import { list, loadFoods, searchFoods, sayFor } from './foods.js';
import { measures, makeItem, keepFood, perServing, scale, scaleItems } from './nutrition.js';
import { ScanSheet } from './scan.js';
import { uid } from './model.js';

export { Macros, n0 };

/** Foods you've logged, newest first, each once, with the amount you had last time. */
export function recentFoods(max = 30) {
  const seen = new Set(), out = [];
  for (let i = db.eaten.length - 1; i >= 0 && out.length < max; i--) { const x = db.eaten[i], k = x.food?.key; if (k && !seen.has(k)) { seen.add(k); out.push(x); } }
  return out;
}
const stepFor = m => m.unit === 'g' ? 10 : m.unit === 'each' || m.per <= 20 ? 1 : 0.5;

const SayField = ({ value, onChange }) => html`<label class="field">Nickname to say while cooking<input class="text" maxlength="40" placeholder="Like “greek yogurt”" value=${value} onInput=${e => onChange(e.target.value)} /></label><p class="soft small">Use everyday words. Brand names are hard for it to hear.</p>`;
const savedFood = f => db.foods.find(x => x.key === f.key);
/** A food's nickname: the saved one, or a guess for a food without one. Gives [text, set, whether it was changed by hand]. */
function useSay(food) {
  const own = savedFood(food), [say, setSay] = useState(own?.say ?? food.say ?? (own ? '' : sayFor(food.name))), typed = useRef(false);
  useEffect(() => { if (!own && !food.say) loadFoods().then(() => { if (!typed.current) setSay(sayFor(food.name)); }).catch(() => {}); }, []);
  return [say, v => { typed.current = true; setSay(v); }, typed];
}
const withSay = (food, say) => { const f = keepFood(food); return say.trim() ? { ...f, say: say.trim() } : f; };
/** Remember a nickname typed by hand. The food is saved along with it. True when something changed. */
async function nickname(food, say) {
  const own = savedFood(food); if ((own?.say || '') === say.trim() && (own || !say.trim())) return false;
  await putFood(withSay(own || food, say)); return true;
}

/** onSave(item, nickname, whether the nickname is new). onLater(nickname) saves the food without using it. children: extra rows. */
export function AmountSheet({ food, item, verb = 'Add', onSave, onClose, onDelete, onLater, kept, children }) {
  const [say, setSay, typed] = useSay(food);
  const done = async () => { if (!(amount > 0)) return toast('Enter an amount first'); const fresh = typed.current && await nickname(food, say); onSave(it, say, fresh); };
  const ms = measures(food), before = item || db.eaten.findLast(x => x.food?.key === food.key);
  const first = before && (ms.find(m => m.unit === before.unit) || (before.grams && before.amount ? { unit: before.unit, label: before.unit, per: before.grams / before.amount } : null));
  const [unit, setUnit] = useState((first || ms[0]).unit), all = first && !ms.includes(first) ? [first, ...ms] : ms, m = all.find(x => x.unit === unit);
  const [amount, setAmount] = useState(first ? Math.round(before.amount * 100) / 100 : m.unit === 'g' ? 100 : 1);
  const it = makeItem(food, amount, unit, m.per);
  const swap = u => { const to = all.find(x => x.unit === u), grams = amount * m.per; setUnit(u); setAmount(u === 'g' ? Math.max(1, Math.round(grams)) : Math.max(0.25, Math.round(grams / to.per * 4) / 4)); };
  return html`<${Sheet} title=${food.name} onClose=${onClose}>
    ${food.usda && html`<p class="soft small">USDA: ${food.usda}</p>`}
    <${Stepper} label=${`Amount, ${m.label}`} name="Amount" decimal step=${stepFor(m)} min=${0} max=${5000} value=${amount} onChange=${setAmount} />
    ${all.length > 1 && html`<div class="chips" role="group" aria-label="Measure in">${all.map(x => html`<button aria-pressed=${x.unit === unit} onClick=${() => swap(x.unit)}>${x.label}</button>`)}</div>`}
    <${Macros} m=${it} />
    <${SayField} value=${say} onChange=${setSay} />${children}
    ${onLater && html`<button class="btn" onClick=${() => onLater(say)}><${Icon} n="star" />Just save it</button>`}
    ${kept && html`<p class="soft small">This is one of your saved foods.</p>`}
    ${onDelete && html`<button class="btn plain bad" onClick=${onDelete}>Delete</button>`}
    <${SaveBar} onClick=${done}>${verb}</${SaveBar}></${Sheet}>`;
}

/** Your own food, from its label. */
/** onDish: also offer to put it straight into the dish. */
export function CustomFood({ barcode, name = '', edit, onSave, onDish, onClose }) {
  const g = edit?.portions?.[0]?.[1] || 0, k = edit ? (edit.noGrams ? 1 : (g || 100) / 100) : 0, r = x => edit ? String(Math.round(x * k * 10) / 10) : '';
  const [v, set] = useState({ name: edit?.name || name, say: edit?.say || '', g: edit && !edit.noGrams ? String(g || 100) : '', kcal: r(edit?.kcal), p: r(edit?.p), c: r(edit?.c), f: r(edit?.f) });
  const num = s => parseFloat(String(s).replace(',', '.')) || 0, ok = v.name.trim() && v.kcal !== '';
  const F = ({ id, label, text, hint }) => html`<label class="field">${label}<input class="text" inputmode=${text ? 'text' : 'decimal'} maxlength=${text ? 60 : 7} placeholder=${hint || ''} value=${v[id]} onInput=${e => set(x => ({ ...x, [id]: e.target.value }))} /></label>`;
  const save = async done => {
    if (!ok) return toast('Add a name and the calories');
    const grams = num(v.g), per = grams ? 100 / grams : 1, r1 = n => Math.round(n * per * 100) / 100;
    if (grams && (num(v.kcal) > grams * 9.5 || num(v.p) + num(v.c) + num(v.f) > grams * 1.1)) return toast("Those numbers don't fit in that serving. Check the label again.");
    const food = { key: edit?.key || (barcode ? `b${barcode}` : `m${uid()}`), name: v.name.trim(), kcal: r1(num(v.kcal)), p: r1(num(v.p)), c: r1(num(v.c)), f: r1(num(v.f)), portions: [['1 serving', grams || 100]], ...(grams ? {} : { noGrams: true }), ...(barcode || edit?.barcode ? { barcode: barcode || edit.barcode } : {}), ...(v.say.trim() ? { say: v.say.trim() } : {}) };
    await putFood(food); done(food);
  };
  return html`<${Sheet} title=${edit ? 'Edit food' : 'Enter from the label'} onClose=${onClose}>
    ${barcode && !edit && html`<p>This package isn't in the free list yet. Enter it once and the barcode will work from then on.</p>`}
    ${F({ id: 'name', label: 'Name', text: true })}
    ${F({ id: 'g', label: 'Serving size in grams (optional)', hint: 'Needed to log it by weight' })}
    <div class="two">${F({ id: 'kcal', label: 'Calories' })}${F({ id: 'p', label: 'Protein, g' })}${F({ id: 'c', label: 'Carbs, g' })}${F({ id: 'f', label: 'Fat, g' })}</div>
    ${F({ id: 'say', label: "Nickname to say while cooking (optional)", text: true, hint: 'Like “the red sauce”' })}
    ${onDish && html`<button class="btn" onClick=${() => save(onSave)}><${Icon} n="star" />Just save it</button>`}
    <${SaveBar} onClick=${() => save(onDish || onSave)}>${onDish ? 'Add to this dish' : 'Save food'}</${SaveBar}></${Sheet}>`;
}

/** Save a food with its nickname, without logging it. */
export async function keepSay(food, say, quiet) { await putFood(withSay(food, say)); if (!quiet) toast('Saved to your foods'); }
export const inBank = f => db.foods.some(x => x.key === f.key);
/** Save a food, with the name you'll say for it while cooking. onDish: also offer to put it straight into the dish. */
export function SaveFood({ food, onSave, onDish, onClose }) {
  const had = inBank(food), [say, setSay, typed] = useSay(food);
  const save = async () => { const f = withSay(food, say); await putFood(f); onSave(f); };
  const dish = async () => { const f = withSay(food, say); if (f.barcode || typed.current) await putFood(f); onDish({ ...food, ...f }); };
  return html`<${Sheet} title=${food.name} onClose=${onClose}><p class="soft">${food.noGrams ? 'In one serving' : 'In 100 grams'}</p><${Macros} m=${food} />
    <${SayField} value=${say} onChange=${setSay} />
    ${onDish && !had && html`<button class="btn" onClick=${save}><${Icon} n="star" />Just save it</button>`}
    <${SaveBar} onClick=${onDish ? dish : save}>${onDish ? 'Add to this dish' : had ? 'Save' : 'Save to your foods'}</${SaveBar}></${Sheet}>`;
}

/** Search the food list, your own foods and packages. */
export function useFoodSearch(q) {
  const [ready, setReady] = useState(list.ready);
  useEffect(() => { loadFoods().then(() => setReady(true)).catch(() => toast('Connect to the internet once to get the food list')); }, []);
  return ready ? searchFoods(q, db.foods) : db.foods.filter(f => q && f.name.toLowerCase().includes(q.toLowerCase()));
}
export const FoodRow = ({ f, onPick }) => html`<li><button class="row" onClick=${() => onPick(f)}><span class="t"><b>${f.name}</b><span class="s num">${f.noGrams ? `${n0(f.kcal)} cal, ${n0(f.p)} g protein a serving` : `${n0(f.kcal)} cal, ${n0(f.p)} g protein in 100 g`}</span></span><${Icon} n="plus" /></button></li>`;

export const MealRow = ({ m, onPick }) => { const x = perServing(m); return html`<li><button class="row" onClick=${() => onPick(m)}><span class="t"><b>${m.name}</b><span class="s num">${n0(x.kcal)} cal, ${n0(x.p)} g protein a serving</span></span><${Icon} n="plus" /></button></li>`; };

/**
 * Find a food: saved ones first, then the food list, a scan or a label.
 * onPick(food, made) gets it; made means it was just typed in from a label, so it's already saved.
 * onMeal: also list saved meals. dish: stay open to pick more, and let new foods be saved instead. fresh: only foods that aren't saved yet.
 */
export function FoodPicker({ title, onPick, onMeal, onClose, dish, fresh }) {
  const [q, setQ] = useState(''), [sub, setSub] = useState(null), box = useRef(), hits = useFoodSearch(q), back = () => setSub(null);
  const used = f => { onPick(f); toast(`${f.name} added`); setQ(''); back(); }, kept = () => { toast('Saved to your foods'); setQ(''); back(); };
  const pick = f => !dish ? onPick(f) : savedFood(f)?.say ? used(savedFood(f)) : setSub({ save: f });
  useEffect(() => { box.current?.focus(); }, []);
  if (sub?.scan) return html`<${ScanSheet} onClose=${back} onFood=${pick} onMissing=${barcode => setSub({ barcode, form: true })} />`;
  if (sub?.save) return html`<${SaveFood} food=${sub.save} onClose=${back} onSave=${kept} onDish=${used} />`;
  if (sub?.form) return html`<${CustomFood} barcode=${sub.barcode} name=${q} onClose=${back} onSave=${dish ? kept : f => onPick(f, true)} onDish=${dish && used} />`;
  const own = fresh ? [] : [...db.foods].reverse(), recent = recentFoods(20).map(x => x.food).filter(f => !inBank(f)), found = fresh ? hits.filter(f => !inBank(f)) : hits;
  const meals = onMeal ? db.saved.filter(m => m.items.length && m.name.toLowerCase().includes(q.trim().toLowerCase())).reverse().slice(0, 5) : [];
  const List = (name, rows) => rows.length ? html`<section class="sec">${name && html`<h3>${name}</h3>`}<ul class="list">${rows}</ul></section>` : null, foods = l => l.slice(0, 40).map(f => html`<${FoodRow} f=${f} onPick=${pick} />`), mealRows = meals.map(m => html`<${MealRow} m=${m} onPick=${onMeal} />`);
  return html`<${Sheet} title=${title} onClose=${onClose} tall><input ref=${box} class="text" type="search" aria-label="Search foods" placeholder=${onMeal ? 'Search foods and meals' : 'Search foods'} value=${q} onInput=${e => setQ(e.target.value)} />
    ${!fresh && html`<div class="two"><button class="btn" onClick=${() => setSub({ scan: true })}><${Icon} n="scan" />Scan</button><button class="btn" onClick=${() => setSub({ form: true })}><${Icon} n="edit" />Enter label</button></div>`}
    ${!q ? [List('Your foods', foods(own)), List('Your meals', mealRows), List('Recent', foods(recent))] : found.length || meals.length ? [List(found.length ? 'Your meals' : '', mealRows), List(meals.length ? 'Foods' : '', foods(found))] : html`<p class="soft">${fresh && hits.length ? 'Already in your foods.' : `Nothing called “${q}”. Try a plainer name, or enter its label.`}</p>`}</${Sheet}>`;
}

/** How many servings of a saved meal. */
export function MealAmount({ meal, verb, onAdd, onClose }) {
  const [n, setN] = useState(1);
  return html`<${Sheet} title=${meal.name} onClose=${onClose}><${Stepper} label="Servings" decimal step=${0.5} min=${0.25} max=${50} value=${n} onChange=${setN} /><${Macros} m=${scale(perServing(meal), n)} />
    <p class="soft">${meal.items.map(x => x.name).join(', ')}</p><${SaveBar} onClick=${() => onAdd(n)}>${verb}</${SaveBar}></${Sheet}>`;
}

/**
 * Pick a food or saved meal, then how much. onItems(items, food) gets ingredients to add.
 * preset: an amount that's already known. cooking: foods can also be saved without going in the dish.
 */
export function AddIngredient({ title = 'Add an ingredient', verb, preset, cooking, onItems, onClose }) {
  const [at, setAt] = useState(null), back = () => setAt(null);
  if (at?.meal) return html`<${MealAmount} meal=${at.meal} verb=${verb} onClose=${back} onAdd=${n => onItems(scaleItems(at.meal.items, n / at.meal.servings))} />`;
  if (at?.food) {
    const f = at.food, kept = inBank(f);
    const add = async (it, say) => { if (f.barcode && !inBank(f)) await putFood(withSay(f, say)); onItems([it], withSay(f, say)); };
    const later = async say => { if (!kept) await putFood(withSay(f, say)); toast('Saved to your foods'); onClose(); };
    return html`<${AmountSheet} food=${f} item=${at.item} verb=${verb} kept=${kept && !at.made} onLater=${cooking && (at.made || !kept) ? later : null} onClose=${back} onSave=${add} />`;
  }
  const pick = (food, made) => { setAt({ food, made, item: preset && makeItem(food, preset.amount, preset.unit) }); };
  return html`<${FoodPicker} title=${title} onPick=${pick} onMeal=${preset ? null : meal => setAt({ meal })} onClose=${onClose} />`;
}
export { keepFood };
