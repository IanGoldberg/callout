// Setting the schedule: every week, or just one day.
import { html, useState, Icon, IconBtn, Seg, Sheet, toast, go } from './ui.js';
import { db, setPlan, getWorkout } from './store.js';
import { STARTERS } from './starters.js';
import { Tile } from './look.js';
import { equipmentOf } from './model.js';
import { dayKey, shiftDay } from './nutrition.js';
import { DAYS, REST, onDay, hasPlan, setWeekday, setDate, dayName } from './schedule.js';

export const find = id => getWorkout(id) || STARTERS.find(w => w.id === id);
export const planOn = key => onDay(db.plan, key, find);
export const planned = () => hasPlan(db.plan, find);
const title = s => s[0].toUpperCase() + s.slice(1);
const RestTile = () => html`<span class="tile none"><${Icon} n="moon" /></span>`;

/** Pick what a day holds. back: shows a way to undo a one-day change. */
function Pick({ name, note, current, back, onPick, onClose }) {
  const mine = db.workouts, starters = STARTERS.filter(w => w.id === current || equipmentOf(w).every(e => db.settings.equipment.includes(e)));
  const Row = w => html`<li><button class="row" aria-pressed=${w.id === current} onClick=${() => onPick(w.id)}><${Tile} of=${w} /><span class="t"><b>${w.name}</b></span>${w.id === current && html`<${Icon} n="check" />`}</button></li>`;
  return html`<${Sheet} title=${name} onClose=${onClose}>${note && html`<p class="soft">${note}</p>`}
    ${back && html`<button class="btn" onClick=${() => onPick(null)}>Back to the weekly plan</button>`}
    <ul class="list"><li><button class="row" aria-pressed=${current === REST} onClick=${() => onPick(REST)}><${RestTile} /><span class="t"><b>Rest day</b></span>${current === REST && html`<${Icon} n="check" />`}</button></li>${mine.map(Row)}</ul>
    ${starters.length ? html`<section class="sec"><h3>Starter workouts</h3><ul class="list">${starters.map(Row)}</ul></section>` : null}</${Sheet}>`;
}
/** Change one date and leave the weekly plan alone. */
export function PickDay({ date, onClose }) {
  const { workout, changed } = planOn(date);
  return html`<${Pick} name=${title(dayName(date))} note="Only this day changes. Your weekly plan stays the same." current=${workout?.id || REST} back=${changed} onClose=${onClose} onPick=${id => { setPlan(setDate(db.plan, date, id)); onClose(); toast(id ? 'Changed for this day only' : 'Back to the weekly plan'); }} />`;
}

export function Schedule() {
  const [tab, setTab] = useState('week'), [pick, setPick] = useState(null), today = dayKey(Date.now()), dates = Array.from({ length: 14 }, (_, i) => shiftDay(today, i));
  const Row = ({ day, workout, changed, onClick }) => html`<li><button class="row" onClick=${onClick}>${workout ? html`<${Tile} of=${workout} />` : html`<${RestTile} />`}<span class="t"><b>${title(day)}</b><span class="s">${workout ? workout.name : 'Rest day'}${changed ? ' · changed' : ''}</span></span><${Icon} n="right" /></button></li>`;
  const everyWeek = i => find(db.plan?.days[i]) || null;
  return html`<main class="page sub"><div class="bar"><${IconBtn} n="back" label="Back" onClick=${() => go('/')} /></div><h1>Schedule</h1>
    <${Seg} label="Change" value=${tab} onChange=${setTab} options=${[['week', 'Every week'], ['day', 'Just one day']]} />
    <p class="soft">${tab === 'week' ? 'Pick a workout for each day. It repeats every week.' : 'Swap or skip a single day. The rest of your plan stays put.'}</p>
    <ul class="list">${tab === 'week' ? DAYS.map((d, i) => html`<${Row} key=${d} day=${d} workout=${everyWeek(i)} onClick=${() => setPick({ i })} />`) : dates.map(k => html`<${Row} key=${k} day=${dayName(k)} ...${planOn(k)} onClick=${() => setPick({ k })} />`)}</ul></main>
    ${pick?.k && html`<${PickDay} date=${pick.k} onClose=${() => setPick(null)} />`}
    ${pick && !pick.k && html`<${Pick} name=${`Every ${DAYS[pick.i]}`} current=${everyWeek(pick.i)?.id || REST} onClose=${() => setPick(null)} onPick=${id => { setPlan(setWeekday(db.plan, pick.i, id === REST ? null : id)); setPick(null); }} />`}`;
}
