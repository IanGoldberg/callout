// Every workout ever done, month by month, newest first.
import { html, useState, Icon, Sheet, go, when } from './ui.js';
import { lookOf, Glyph, Tile } from './look.js';
import { dayKey as foodDay, byDay as foodByDay, total } from './nutrition.js';

const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
/** Months from now back to the first session: [{ name, blanks, count, days: [{ n, date, sessions, today, future }] }] */
export function months(sessions, now = Date.now(), eaten = []) {
  const byDay = new Map(), out = [], end = new Date(now); let first = now;
  for (const s of [...sessions].sort((a, b) => a.start - b.start)) { const k = dayKey(new Date(s.start)); byDay.set(k, [...(byDay.get(k) || []), s]); first = Math.min(first, s.start); }
  const food = foodByDay(eaten); for (const x of eaten) first = Math.min(first, x.at);
  const stop = new Date(first);
  for (let y = end.getFullYear(), m = end.getMonth(); y > stop.getFullYear() || (y === stop.getFullYear() && m >= stop.getMonth()); m ? m-- : (y--, m = 11)) {
    const days = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => { const date = new Date(y, m, i + 1); return { n: i + 1, date, sessions: byDay.get(dayKey(date)) || [], food: food.get(foodDay(date)) || null, today: dayKey(date) === dayKey(end), future: date > end }; });
    out.push({ key: `${y}-${m}`, name: new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), blanks: (new Date(y, m, 1).getDay() + 6) % 7, count: days.reduce((a, d) => a + d.sessions.length, 0), days });
  }
  return out;
}

function Day({ d, onPick }) {
  if (!d.sessions.length && d.food) return html`<button class=${`day fed ${d.today ? 'now' : ''}`} aria-label=${`${d.date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}: meals`} onClick=${() => onPick(d)}>${d.n}<u></u></button>`;
  if (!d.sessions.length) return html`<span class=${`day ${d.today ? 'now' : ''} ${d.future ? 'later' : ''}`}>${d.n}</span>`;
  const looks = d.sessions.map(lookOf), many = d.sessions.length > 1;
  const label = `${d.date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}: ${d.sessions.map(s => s.name).join(', ')}`;
  return html`<button class=${`day on c${looks[0].color} ${d.today ? 'now' : ''}`} aria-label=${label} onClick=${() => onPick(d)}><span>${d.n}</span>${many ? html`<b>${`×${d.sessions.length}`}</b>` : html`<${Glyph} n=${looks[0].icon} />`}${d.food && html`<u></u>`}</button>`;
}

export function Calendar({ sessions, eaten = [] }) {
  const all = months(sessions, Date.now(), eaten), [shown, setShown] = useState(12), [pick, setPick] = useState(null);
  const names = new Map(); for (const s of [...sessions].sort((a, b) => b.start - a.start)) { const k = s.workoutId || s.name; names.has(k) ? names.get(k).n++ : names.set(k, { s, n: 1 }); }
  const key = [...names.values()].sort((a, b) => b.n - a.n), open = d => !d.sessions.length ? go(`/meals/${foodDay(d.date)}`) : d.sessions.length === 1 && !d.food ? go(`/log/${d.sessions[0].id}`) : setPick(d);
  return html`<div class="legend">${key.slice(0, 8).map(({ s, n }) => html`<span><${Tile} of=${s} />${s.name}<b class="num">${n}</b></span>`)}</div>
    ${all.slice(0, shown).map(m => html`<section class="month" key=${m.key} aria-label=${m.name}><div class="head"><h2>${m.name}</h2><span class="soft">${m.count ? `${m.count} ${m.count === 1 ? 'workout' : 'workouts'}` : 'No workouts'}</span></div>
      <div class="days"><i>M</i><i>T</i><i>W</i><i>T</i><i>F</i><i>S</i><i>S</i>${Array.from({ length: m.blanks }, () => html`<s></s>`)}${m.days.map(d => html`<${Day} d=${d} onPick=${open} />`)}</div></section>`)}
    ${all.length > shown && html`<button class="btn" onClick=${() => setShown(shown + 12)}>Show earlier months</button>`}
    ${pick && html`<${Sheet} title=${when(pick.date.getTime())} onClose=${() => setPick(null)}><ul class="list">${pick.sessions.map(s => html`<li><a class="row" href=${`#/log/${s.id}`}><${Tile} of=${s} /><span class="t"><b>${s.name}</b><span class="s">${new Date(s.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span></span><${Icon} n="right" /></a></li>`)}${pick.food && html`<li><a class="row" href=${`#/meals/${foodDay(pick.date)}`}><span class="tile none"><${Icon} n="fork" /></span><span class="t"><b>Meals</b><span class="s num">${Math.round(total(pick.food).kcal).toLocaleString('en-US')} cal · ${Math.round(total(pick.food).p)} g protein</span></span><${Icon} n="right" /></a></li>`}</ul></${Sheet}>`}`;
}
