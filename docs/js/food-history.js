// Food history: a month at a time, each day colored by how close it came to the goals.
import { html, Icon } from './ui.js';
import { db } from './store.js';
import { byDay, dayKey, dayStart, goalsOn, grade, score, shiftDay, total } from './nutrition.js';
import { FoodCalendar, FoodDay } from './calendar.js';

export const goalsFor = key => goalsOn(db.goalLog, db.goals, key);
const open = key => key >= dayKey(Date.now());
/** Which goals a day reached: { p, kcal, open }, or null without goals. */
export const scoreOn = (key, food) => score(total(food), goalsFor(key), open(key));
export const gradeOn = (key, food) => grade(total(food), goalsFor(key));

/** The week around a day, in the same colors. */
export function FoodWeek({ day, onPick }) {
  const days = byDay(db.eaten), today = dayKey(Date.now()), first = shiftDay(day, -((new Date(dayStart(day)).getDay() + 6) % 7));
  return html`<div class="days fdays" role="group" aria-label="This week">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => html`<i>${x}</i>`)}${Array.from({ length: 7 }, (_, i) => { const k = shiftDay(first, i), food = days.get(k), date = new Date(dayStart(k)); return html`<${FoodDay} key=${k} n=${date.getDate()} name=${date.toLocaleDateString('en-US', { weekday: 'long' })} food=${food} grade=${food && gradeOn(k, food)} now=${k === day} future=${k > today} onPick=${() => onPick(k)} />`; })}</div>`;
}

export function FoodHistory({ entry }) {
  const today = dayKey(Date.now());
  if (!db.eaten.length) return html`<div class="note"><p>Log what you eat and each day shows up here, colored by how close you came to your goals.</p></div>`;
  const month = [...byDay(db.eaten)].filter(([k]) => k < today && k >= shiftDay(today, -30)).map(([k, food]) => scoreOn(k, food)), hits = k => month.filter(s => s?.[k]).length;
  return html`${!db.goals ? html`<a class="note row" href="#/goals"><span class="t"><b>Set your daily goals</b><span class="s">Then each day gets a color</span></span><${Icon} n="right" /></a>`
    : month.length ? html`<div class="stats" style="grid-template-columns:1fr 1fr">${[['p', 'days hit protein'], ['kcal', 'days hit calories']].map(([k, t]) => html`<div><b class="num">${hits(k)} of ${month.length}</b><span>${t}<span class="hide"> in the last 30 days</span></span></div>`)}</div>` : null}
    <${FoodCalendar} sessions=${db.sessions} eaten=${db.eaten} scoreOn=${db.goals && scoreOn} gradeOn=${db.goals && gradeOn} goalsFor=${goalsFor} entry=${entry} />
    <a class="btn" href="#/trends">Averages and weight</a>`;
}
