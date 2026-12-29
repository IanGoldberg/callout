// Every workout ever done, month by month, newest first.
import { html, useState, Icon, Marks, Sheet, when } from './ui.js';
import { lookOf, Glyph, Tile } from './look.js';
import { dayKey as foodDay, byDay as foodByDay, total, amountText } from './nutrition.js';

const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
/** Months from now back to the first session: [{ name, blanks, count, days: [{ n, date, sessions, today, future }] }] */
export function months(sessions, now = Date.now(), eaten = [], planOn = null) {
  const byDay = new Map(), out = [], end = new Date(now); let first = now;
  for (const s of [...sessions].sort((a, b) => a.start - b.start)) { const k = dayKey(new Date(s.start)); byDay.set(k, [...(byDay.get(k) || []), s]); first = Math.min(first, s.start); }
  const food = foodByDay(eaten); for (const x of eaten) first = Math.min(first, x.at);
  const stop = new Date(first);
  for (let y = end.getFullYear(), m = end.getMonth(); y > stop.getFullYear() || (y === stop.getFullYear() && m >= stop.getMonth()); m ? m-- : (y--, m = 11)) {
    const days = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => { const date = new Date(y, m, i + 1); const key = foodDay(date), ahead = key >= foodDay(end) && planOn?.(key).workout, did = byDay.get(dayKey(date)) || []; return { n: i + 1, date, plan: ahead && !did.some(s => s.workoutId === ahead.id) ? ahead : null, sessions: byDay.get(dayKey(date)) || [], food: food.get(foodDay(date)) || null, today: dayKey(date) === dayKey(end), future: date > end }; });
    out.push({ key: `${y}-${m}`, name: new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), blanks: (new Date(y, m, 1).getDay() + 6) % 7, count: days.reduce((a, d) => a + d.sessions.length, 0), days });
  }
  return out;
}

const dateName = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
/** Both goals, one goal, or just food. */
const mark = s => !s || (!s.p && !s.kcal) ? 'fork' : s.p && s.kcal ? 'both' : 'half';
const SAYS = { fork: 'meals', half: 'one goal reached', both: 'both goals reached' };
function Day({ d, score, onPick }) {
  const n = d.sessions.length, now = d.today ? 'now' : '';
  if (!n && !d.food && !d.plan) return html`<span class=${`day ${now} ${d.future ? 'later' : ''}`}>${d.n}</span>`;
  const looks = d.sessions.map(lookOf), label = `${dateName(d.date)}: ${[...d.sessions.map(s => s.name), ...(d.food ? [SAYS[mark(score)]] : []), ...(d.plan ? [`${d.plan.name} planned`] : [])].join(', ')}`;
  return html`<button class=${`day ${n ? `on c${looks[0].color}` : d.plan ? `plan c${lookOf(d.plan).color}` : 'fed'} ${now}`} aria-label=${label} onClick=${() => onPick(d)}><span>${d.n}</span><em>${n > 1 ? html`<b>${`×${n}`}</b>` : n ? html`<${Glyph} n=${looks[0].icon} />` : d.plan ? html`<${Glyph} n=${lookOf(d.plan).icon} />` : null}${d.food && html`<${Icon} n=${mark(score)} />`}</em></button>`;
}

const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), whole = n => Math.round(n).toLocaleString('en-US');
/** Everything done and eaten on one day. */
function DaySheet({ d, score, onMeal, onChange, onClose }) {
  const t = d.food && total(d.food);
  return html`<${Sheet} title=${d.future ? d.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : when(d.date.getTime())} onClose=${onClose}>
    ${d.sessions.length ? html`<section class="sec"><h3>${d.sessions.length === 1 ? 'Workout' : 'Workouts'}</h3><ul class="list">${d.sessions.map(s => html`<li><a class="row" href=${`#/log/${s.id}`}><${Tile} of=${s} /><span class="t"><b>${s.name}</b><span class="s">${clock(s.start)} · ${s.sets.length} ${s.sets.length === 1 ? 'set' : 'sets'}</span></span><${Icon} n="right" /></a></li>`)}</ul></section>` : null}
    ${d.plan && html`<section class="sec"><h3>Planned</h3><ul class="list"><li><a class="row" href=${`#/w/${d.plan.id}`}><${Tile} of=${d.plan} /><span class="t"><b>${d.plan.name}</b></span><${Icon} n="right" /></a></li></ul><button class="btn" onClick=${onChange}>Change this day</button></section>`}
    ${d.food && html`<section class="sec"><div class="head"><h3>Meals</h3><span class="soft num">${whole(t.kcal)} cal · ${whole(t.p)} g protein</span></div><${Marks} score=${score} /><ul class="list">${[...d.food].sort((a, b) => a.at - b.at).map(x => html`<li key=${x.id}><button class="row" onClick=${() => onMeal(x)}><span class="t"><b>${x.name}</b><span class="s num">${clock(x.at)} · ${amountText(x)} · ${whole(x.kcal)} cal</span></span><${Icon} n="right" /></button></li>`)}</ul><a class="btn" href=${`#/meals/${foodDay(d.date)}`}>Open this day</a></section>`}</${Sheet}>`;
}

/** entry: the panel that shows one meal, passed in so this file stays free of the Food tab. */
export function Calendar({ sessions, eaten = [], entry, planOn, picker, scoreOn }) {
  const all = months(sessions, Date.now(), eaten, planOn), [shown, setShown] = useState(12), [pick, setPick] = useState(null), [meal, setMeal] = useState(null), [change, setChange] = useState(false);
  // Looked up again each time, so an edited or deleted meal shows right away
  const score = d => d.food && scoreOn ? scoreOn(foodDay(d.date), d.food) : null, day = pick && all.flatMap(m => m.days).find(d => +d.date === pick);
  const names = new Map(); for (const s of [...sessions].sort((a, b) => b.start - a.start)) { const k = s.workoutId || s.name; names.has(k) ? names.get(k).n++ : names.set(k, { s, n: 1 }); }
  const key = [...names.values()].sort((a, b) => b.n - a.n);
  return html`<div class="legend">${key.slice(0, 8).map(({ s, n }) => html`<span><${Tile} of=${s} />${s.name}<b class="num">${n}</b></span>`)}${eaten.length ? html`<span><span class="tile none"><${Icon} n="fork" /></span>Food</span>${scoreOn && [['half', 'One goal'], ['both', 'Both goals']].map(([i, t]) => html`<span><span class="tile none"><${Icon} n=${i} /></span>${t}</span>`)}` : null}</div>
    ${all.slice(0, shown).map(m => html`<section class="month" key=${m.key} aria-label=${m.name}><div class="head"><h2>${m.name}</h2><span class="soft">${m.count ? `${m.count} ${m.count === 1 ? 'workout' : 'workouts'}` : 'No workouts'}</span></div>
      <div class="days"><i>M</i><i>T</i><i>W</i><i>T</i><i>F</i><i>S</i><i>S</i>${Array.from({ length: m.blanks }, () => html`<s></s>`)}${m.days.map(d => html`<${Day} d=${d} score=${score(d)} onPick=${d => setPick(+d.date)} />`)}</div></section>`)}
    ${all.length > shown && html`<button class="btn" onClick=${() => setShown(shown + 12)}>Show earlier months</button>`}
    ${change ? html`<${picker} date=${foodDay(day.date)} onClose=${() => setChange(false)} />` : meal ? html`<${entry} x=${meal} onClose=${() => setMeal(null)} />` : day && (day.sessions.length || day.food || day.plan) ? html`<${DaySheet} d=${day} score=${score(day)} onMeal=${setMeal} onChange=${() => setChange(true)} onClose=${() => setPick(null)} />` : null}`;
}
