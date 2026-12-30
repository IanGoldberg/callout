// "Say it": a small panel that listens for what you ate. Separate from cooking mode, which listens for a whole dish.
import { html, useState, useEffect, useRef, Icon, IconBtn, Sheet, SaveBar, Macros, n0 } from './ui.js';
import { db } from './store.js';
import { list } from './foods.js';
import { vocabulary, grammar, understand, Listener } from './kitchen.js';
import { makeItem, amountText, total } from './nutrition.js';
import { openEars, closeEars, ears, whyNot, WHY } from './cook.js';
import { AmountSheet } from './food-ui.js';
import { uid } from './model.js';

/** Food on a plate: meat, rice and pasta count as cooked. */
const plate = ({ food, amount, unit }) => (food.cooked && makeItem(food.cooked, amount, unit)) || makeItem(food, amount, unit);
const one = food => { const f = food.cooked || food; return makeItem(f, 1, 'serving') || makeItem(f, 1, 'each') || makeItem(f, 1, 'cup') || makeItem(f, 100, 'g'); };
const words = q => q.toLowerCase().replace(/\b(so |okay |and )?i (just |also )?(had|ate|drank)\b|\b(for|at) (breakfast|lunch|dinner)\b|\bthis morning\b/g, ' ').replace(/\b(bowl|glass|mug)( of)?\b/g, 'cup of').replace(/\bsome\b/g, ' ').replace(/ +/g, ' ').trim();
/** "3 eggs and 200 g rice" -> log entries. bare: also take a food said without an amount, as one of it. */
export function readSentence(q, bare) {
  const names = new Map(list.names); for (const f of db.foods) { names.set(f.name.toLowerCase(), f); if (f.say) names.set(f.say.toLowerCase(), f); }
  const vocab = vocabulary([], names), out = [];
  for (const part of words(q).split(/,| and (?!a (?:half|quarter)\b)| plus |\+|&/)) {
    const r = understand(part, vocab), found = [...r.items, ...r.maybe].map(plate).filter(Boolean);
    if (found.length) out.push(...found); else if (bare && r.food) out.push({ ...one(r.food.food), guess: true });
  }
  return out.filter(Boolean);
}
/** Change the list of foods to match what was just said. */
export function hearFoods(items, events, text) {
  const cmd = events.find(e => ['undo', 'remove', 'amend'].includes(e.type)), last = items.at(-1);
  if (cmd?.type === 'undo') return items.slice(0, -1);
  if (cmd?.type === 'remove') { const hit = items.findLast(x => x.food.key === cmd.food.key || x.name.toLowerCase().includes(cmd.name)); return items.filter(x => x !== hit); }
  if (cmd?.type === 'amend') { const it = last && makeItem(last.food, cmd.amount, cmd.unit || last.unit); return it ? [...items.slice(0, -1), { ...it, id: last.id }] : items; }
  const heard = events.filter(e => e.type === 'add' || e.type === 'maybe').map(plate).filter(Boolean), read = readSentence(text, true);
  // "Chicken." "Two hundred grams." The first was only a guess at the amount
  if (last?.guess && heard.length === 1 && heard[0].food.key === last.food.key) return [...items.slice(0, -1), { ...heard[0], id: last.id }];
  return [...items, ...(read.length > heard.length ? read : heard).map(x => ({ ...x, id: uid() }))];
}

export function SaySheet({ verb, onAdd, onClose }) {
  const [stage, setStage] = useState('loading'), [got, setGot] = useState(0), [items, setItems] = useState([]), [heard, setHeard] = useState(''), [why, setWhy] = useState('engine'), [edit, setEdit] = useState(null), [again, setAgain] = useState(0), mic = useRef(null);
  useEffect(() => {
    let live = true; setStage('loading');
    (async () => {
      try {
        const L = await openEars({ live: () => live, onDownload: p => { setGot(p); setStage('download'); }, onLoad: () => setStage('loading') });
        if (!L) return;
        const ear = new Listener(ears()); mic.current = L; L.deafen(false);
        L.listenKitchen(grammar(ear.vocab), ({ plain, tuned }) => { const text = plain.map(w => w.word).join(' '), events = ear.hear(plain, tuned); setHeard(text); setItems(l => hearFoods(l, events, text)); }, setHeard);
        setStage('live');
      } catch (e) { if (!live) return; console.warn(e); closeEars(); setWhy(whyNot(e)); setStage('no'); }
    })();
    // A call or another app can take the microphone away
    const seen = () => { if (!document.hidden && mic.current && !mic.current.micLive()) setAgain(n => n + 1); };
    document.addEventListener('visibilitychange', seen);
    return () => { live = false; mic.current = null; document.removeEventListener('visibilitychange', seen); closeEars(); };
  }, [again]);
  const say = { loading: 'Getting ready to listen', download: `Getting the voice engine, ${Math.round(got * 100)}% of 45 MB. This happens once.`, live: 'Listening', no: WHY[why][0] }[stage];
  if (edit) return html`<${AmountSheet} food=${edit.food} item=${edit} verb="Save" onClose=${() => setEdit(null)} onSave=${(it, say, fresh) => { setItems(l => l.map(x => x.id === edit.id ? { ...it, id: x.id } : x)); setEdit(null); if (fresh) setAgain(n => n + 1); }} onDelete=${() => { setItems(l => l.filter(x => x.id !== edit.id)); setEdit(null); }} />`;
  return html`<${Sheet} title="Say what you ate" onClose=${onClose}>
    <div class=${`saying ${stage === 'live' ? 'on' : ''}`} role="status"><${Icon} n="mic" /><b>${say}</b></div>
    ${stage === 'no' ? html`<p>${why === 'mic' ? 'Allow it for RepCheck in your phone settings, then try again.' : why === 'offline' ? WHY.offline[1] : 'You can type what you ate in the search box instead.'}</p><button class="btn" onClick=${() => setAgain(n => n + 1)}>Try again</button>`
      : html`<p class="soft saidline" aria-hidden="true">${heard ? `“${heard.split(' ').slice(-12).join(' ')}”` : items.length ? '' : 'Try “two eggs and a banana”'}</p>`}
    ${items.length ? html`<ul class="list">${items.map(x => html`<li class="row" key=${x.id}><button class="t" style="text-align:left" onClick=${() => setEdit(x)}><b>${x.name}</b><span class="s num">${amountText(x)} · ${n0(x.kcal)} cal</span></button><${IconBtn} n="x" label=${`Remove ${x.name}`} onClick=${() => setItems(l => l.filter(y => y !== x))} /></li>`)}</ul><${Macros} m=${total(items)} />
      <p class="soft small">Tap a food to change the amount, or keep talking.</p><${SaveBar} onClick=${() => onAdd(items.map(({ id, guess, ...x }) => x))}>${verb}</${SaveBar}>` : null}</${Sheet}>`;
}
