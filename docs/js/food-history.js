// Food history: every logged day, and which daily goals it reached.
import { html, useState, Icon, Marks, n0, when } from './ui.js';
import { db } from './store.js';
import { byDay, dayKey, dayStart, goalsOn, score, shiftDay, total } from './nutrition.js';

/** Which goals a day reached: { p, kcal, open }, or null without goals. */
export const scoreOn = (key, food) => score(total(food), goalsOn(db.goalLog, db.goals, key), key >= dayKey(Date.now()));

export function FoodDays() {
  const [n, setN] = useState(30), today = dayKey(Date.now()), days = [...byDay(db.eaten)].sort((a, b) => a[0] < b[0] ? 1 : -1).map(([key, food]) => ({ key, sum: total(food), score: scoreOn(key, food) }));
  if (!days.length) return html`<div class="note"><p>Log what you eat and each day shows up here, with the goals you reached.</p></div>`;
  const month = days.filter(d => d.key < today && d.key >= shiftDay(today, -30)), hits = k => month.filter(d => d.score?.[k]).length;
  return html`${!db.goals ? html`<a class="note row" href="#/goals"><span class="t"><b>Set your daily goals</b><span class="s">Then you can see which days reached them</span></span><${Icon} n="right" /></a>`
    : month.length ? html`<section class="sec"><h2>Last 30 days</h2><div class="stats" style="grid-template-columns:1fr 1fr">${[['p', 'reached your protein goal'], ['kcal', 'within 10% of your calorie goal']].map(([k, t]) => html`<div><b class="num">${hits(k)} of ${month.length}</b><span>days ${t}</span></div>`)}</div></section>` : null}
    <ul class="list">${days.slice(0, n).map(d => html`<li key=${d.key}><a class="row" href=${`#/meals/${d.key}`}><span class="t"><b>${when(dayStart(d.key))}</b><span class="s num">${n0(d.sum.p)} g protein · ${n0(d.sum.kcal)} cal${d.key === today ? ' so far' : ''}</span><${Marks} score=${d.score} /></span><${Icon} n="right" /></a></li>`)}</ul>
    ${days.length > n && html`<button class="btn" onClick=${() => setN(n + 60)}>Show earlier days</button>`}
    <a class="btn" href="#/trends">Averages and weight</a>`;
}
