// Pieces shared by the Meals tab and cooking mode: picking a food, choosing how much, and entering your own.
import { html, useState, useEffect, useRef, Icon, Sheet, Stepper, SaveBar, toast } from './ui.js';
import { db, putFood, removeFood } from './store.js';
import { list, loadFoods, searchFoods, sayFor } from './foods.js';
import { measures, makeItem, keepFood } from './nutrition.js';
import { ScanSheet } from './scan.js';
import { uid } from './model.js';

export const n0 = n => Math.round(n).toLocaleString('en-US');
export const Macros = ({ m }) => html`<div class="macros num"><div><b>${n0(m.p)} g</b><span>protein</span></div><div><b>${n0(m.kcal)}</b><span>calories</span></div><div><b>${n0(m.c)} g</b><span>carbs</span></div><div><b>${n0(m.f)} g</b><span>fat</span></div></div>`;

/** Foods you've logged, newest first, each once, with the amount you had last time. */
export function recentFoods(max = 30) {
  const seen = new Set(), out = [];
  for (let i = db.eaten.length - 1; i >= 0 && out.length < max; i--) { const x = db.eaten[i], k = x.food?.key; if (k && !seen.has(k)) { seen.add(k); out.push(x); } }
  return out;
}
const stepFor = m => m.unit === 'g' ? 10 : m.unit === 'each' || m.per <= 20 ? 1 : 0.5;

export function AmountSheet({ food, item, verb = 'Add', onSave, onClose, onDelete, onLater, kept }) {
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
    ${onLater && html`<button class="btn" onClick=${onLater}><${Icon} n="star" />Just save it for later</button>`}
    ${kept && html`<p class="soft small">Already in My foods, ready for cooking.</p>`}
    ${onDelete && html`<button class="btn plain bad" onClick=${onDelete}>Delete</button>`}
    <${SaveBar} onClick=${() => amount > 0 ? onSave(it) : toast('Enter an amount first')}>${verb}</${SaveBar}></${Sheet}>`;
}

/** Your own food, from its label. */
export function CustomFood({ barcode, name = '', edit, onSave, onClose }) {
  const g = edit?.portions?.[0]?.[1] || 0, k = edit ? (edit.noGrams ? 1 : (g || 100) / 100) : 0, r = x => edit ? String(Math.round(x * k * 10) / 10) : '';
  const [v, set] = useState({ name: edit?.name || name, say: edit?.say || '', g: edit && !edit.noGrams ? String(g || 100) : '', kcal: r(edit?.kcal), p: r(edit?.p), c: r(edit?.c), f: r(edit?.f) });
  const num = s => parseFloat(String(s).replace(',', '.')) || 0, ok = v.name.trim() && v.kcal !== '';
  const F = ({ id, label, text, hint }) => html`<label class="field">${label}<input class="text" inputmode=${text ? 'text' : 'decimal'} maxlength=${text ? 60 : 7} placeholder=${hint || ''} value=${v[id]} onInput=${e => set(x => ({ ...x, [id]: e.target.value }))} /></label>`;
  const save = async () => {
    const grams = num(v.g), per = grams ? 100 / grams : 1, r1 = n => Math.round(n * per * 100) / 100;
    if (grams && (num(v.kcal) > grams * 9.5 || num(v.p) + num(v.c) + num(v.f) > grams * 1.1)) return toast("Those numbers don't fit in that serving. Check the label again.");
    const food = { key: edit?.key || (barcode ? `b${barcode}` : `m${uid()}`), name: v.name.trim(), kcal: r1(num(v.kcal)), p: r1(num(v.p)), c: r1(num(v.c)), f: r1(num(v.f)), portions: [['1 serving', grams || 100]], ...(grams ? {} : { noGrams: true }), ...(barcode || edit?.barcode ? { barcode: barcode || edit.barcode } : {}), ...(v.say.trim() ? { say: v.say.trim() } : {}) };
    await putFood(food); onSave(food);
  };
  return html`<${Sheet} title=${edit ? 'Edit food' : 'Enter from the label'} onClose=${onClose}>
    ${barcode && !edit && html`<p>This package isn't in the free list yet. Enter it once and the barcode will work from then on.</p>`}
    ${F({ id: 'name', label: 'Name', text: true })}
    ${F({ id: 'g', label: 'Serving size in grams (optional)', hint: 'Needed to log it by weight' })}
    <div class="two">${F({ id: 'kcal', label: 'Calories' })}${F({ id: 'p', label: 'Protein, g' })}${F({ id: 'c', label: 'Carbs, g' })}${F({ id: 'f', label: 'Fat, g' })}</div>
    ${F({ id: 'say', label: "What you'll call it while cooking (optional)", text: true, hint: 'Like “the red sauce”' })}
    ${edit && html`<button class="btn plain bad" onClick=${() => { removeFood(edit.key); onClose(); toast('Removed from My foods'); }}>Remove from My foods</button>`}
    <${SaveBar} onClick=${() => ok ? save() : toast('Add a name and the calories')}>Save food</${SaveBar}></${Sheet}>`;
}

export const inBank = f => db.foods.some(x => x.key === f.key);
/** Everyday foods are already heard by their own name, so they need no questions. */
const everyday = f => f.key[0] === 'c';
/** Keep a food in My foods without logging it. ask(food) opens SaveFood when it could use a short name. */
export function bank(food, ask) {
  if (!everyday(food)) return ask(food);
  putFood(keepFood(food)); toast('Saved to My foods');
}
/** Save a food for later, with the name you'll say for it while cooking. */
export function SaveFood({ food, onSave, onClose }) {
  const had = inBank(food), [say, setSay] = useState(food.say ?? (had ? '' : sayFor(food.name))), typed = useRef(false);
  useEffect(() => { if (!had && !food.say) loadFoods().then(() => { if (!typed.current) setSay(sayFor(food.name)); }).catch(() => {}); }, []);
  const save = async () => { const f = keepFood(food), kept = say.trim() ? { ...f, say: say.trim() } : f; await putFood(kept); onSave(kept); };
  return html`<${Sheet} title=${food.name} onClose=${onClose}><p class="soft">${food.noGrams ? 'In one serving' : 'In 100 grams'}</p><${Macros} m=${food} />
    ${everyday(food) ? null : html`<label class="field">What you'll call it while cooking<input class="text" maxlength="40" placeholder="Like “greek yogurt”" value=${say} onInput=${e => { typed.current = true; setSay(e.target.value); }} /></label><p class="soft small">Use everyday words. Brand names are hard for it to hear.</p>`}
    ${had && html`<button class="btn plain bad" onClick=${() => { removeFood(food.key); onClose(); toast('Removed from My foods'); }}>Remove from My foods</button>`}
    <${SaveBar} onClick=${everyday(food) && had ? onClose : save}>${everyday(food) && had ? 'Done' : had ? 'Save' : 'Save to My foods'}</${SaveBar}></${Sheet}>`;
}

/** Search the food list, your own foods and packages. */
export function useFoodSearch(q) {
  const [ready, setReady] = useState(list.ready);
  useEffect(() => { loadFoods().then(() => setReady(true)).catch(() => toast('Connect to the internet once to get the food list')); }, []);
  return ready ? searchFoods(q, db.foods) : db.foods.filter(f => q && f.name.toLowerCase().includes(q.toLowerCase()));
}
export const FoodRow = ({ f, onPick }) => html`<li><button class="row" onClick=${() => onPick(f)}><span class="t"><b>${f.name}</b><span class="s num">${f.noGrams ? `${n0(f.kcal)} cal, ${n0(f.p)} g protein a serving` : `${n0(f.kcal)} cal, ${n0(f.p)} g protein in 100 g`}</span></span><${Icon} n="plus" /></button></li>`;

/** many: stay open to pick more. fresh: hide what's already in My foods and hand scans straight back. */
export function FoodPicker({ title, onPick, onClose, many, fresh }) {
  const [q, setQ] = useState(''), [sub, setSub] = useState(null), box = useRef(), hits = useFoodSearch(q);
  const pick = f => { onPick(f); if (many) { toast(`${f.name} added`); setQ(''); setSub(null); } };
  useEffect(() => { box.current?.focus(); }, []);
  if (sub?.scan) return html`<${ScanSheet} onClose=${() => setSub(null)} onFood=${async f => { if (many && !inBank(f)) return setSub({ save: f }); if (!inBank(f)) await putFood(f); pick(f); }} onMissing=${barcode => setSub({ barcode, form: true })} />`;
  if (sub?.save) return html`<${SaveFood} food=${sub.save} onClose=${() => setSub(null)} onSave=${pick} />`;
  if (sub?.form) return html`<${CustomFood} barcode=${sub.barcode} name=${q} onClose=${() => setSub(null)} onSave=${pick} />`;
  const own = fresh ? [] : [...db.foods].reverse(), recent = recentFoods(20).map(x => x.food).filter(f => !inBank(f)), found = fresh ? hits.filter(f => !inBank(f)) : hits;
  const List = (name, foods) => foods.length ? html`<section class="sec">${name && html`<h3>${name}</h3>`}<ul class="list">${foods.slice(0, 40).map(f => html`<${FoodRow} f=${f} onPick=${pick} />`)}</ul></section>` : null;
  return html`<${Sheet} title=${title} onClose=${onClose} tall><input ref=${box} class="text" type="search" aria-label="Search foods" placeholder="Search foods" value=${q} onInput=${e => setQ(e.target.value)} />
    ${!fresh && html`<div class="two"><button class="btn" onClick=${() => setSub({ scan: true })}><${Icon} n="scan" />Scan</button><button class="btn" onClick=${() => setSub({ form: true })}><${Icon} n="edit" />Enter label</button></div>`}
    ${!q ? [List('My foods', own), List('Recent', recent)] : found.length ? List('', found) : html`<p class="soft">${fresh && hits.length ? 'Already in My foods.' : `Nothing called “${q}”. Try a plainer name, or enter its label.`}</p>`}</${Sheet}>`;
}
export { keepFood };
