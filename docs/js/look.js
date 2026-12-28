// Each workout's colour and icon, the same everywhere it shows up.
import { html } from './preact.js';
import { getWorkout } from './store.js';
import { STARTERS } from './starters.js';
import { findExercise } from './library.js';

export const COLOR_NAMES = ['Blue', 'Orange', 'Teal', 'Yellow', 'Pink', 'Green', 'Violet', 'Red'];
/** key: [name read out by screen readers, drawing on a 24 by 24 grid] */
export const ICONS = {
  full: ['Dumbbell', 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12'],
  barbell: ['Barbell', 'M2 12h20M5 9v6M8 6v12M16 6v12M19 9v6'],
  kb: ['Kettlebell', 'M8.500 9.500C7 6 9 3.500 12 3.500S17 6 15.500 9.500M8.500 9.500a6.500 6.500 0 107 0z'],
  plate: ['Weight plate', 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM12 3v3.500M12 17.500V21M3 12h3.500M17.500 12H21'],
  push: ['Push', 'M4 5h16M12 20V9M7 13.500L12 8.500l5 5'],
  pull: ['Pull', 'M4 19h16M12 4v11M7 10.500l5 5 5-5'],
  legs: ['Leg', 'M8 3l7 7.500-5 6.500v4h6.500'],
  arms: ['Arm', 'M6 3.500h4.500l1 4-2.500 1.500v3.500c1.500-2 4-2.500 6-2 3 .7 5 3 5 5.500 0 3-3 4.500-7 4.500-3.500 0-6-.7-8-2z'],
  core: ['Target', 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 9a3 3 0 100 6 3 3 0 000-6z'],
  cardio: ['Lightning', 'M13 3L5 13.500h6L10 21l9-11h-6.500z'],
  run: ['Runner', 'M15 3.500a1.500 1.500 0 100 3 1.500 1.500 0 000-3zM5 11l3.500-3L13 9l-3 5 4 3v4.500M10 14l-2 3.500H4M13 9l2.500 3H19'],
  heart: ['Heart', 'M12 20S4 15 4 9.500A4.300 4.300 0 0112 7.500a4.300 4.300 0 018 2C20 15 12 20 12 20z'],
  pulse: ['Heartbeat', 'M2.500 12.500H7L9.500 6l4.500 12 2.500-5.500h5'],
  flame: ['Flame', 'M12 3c.5 4 6 6 6 11.500a6 6 0 01-12 0C6 12 7.500 10 8.500 9c.2 2 1 3 2 3.500C12 10 12.500 6.500 12 3z'],
  timer: ['Stopwatch', 'M12 6.500a7.250 7.250 0 100 14.500 7.250 7.250 0 000-14.500zM12 10v4l2.500 1.500M9.500 3h5M12 3v3.500'],
  mountain: ['Mountain', 'M2.500 19L9.500 6.500l4 7 2-3L21.500 19zM7.500 10l2 1.500 2-1.500'],
  rocket: ['Rocket', 'M12 2.500c3.500 2.500 4.500 6.500 4 11.500H8c-.5-5 .5-9 4-11.500zM8 10.500L5 14v4l3.500-2M16 10.500l3 3.500v4l-3.500-2M10.500 18l1.500 3.500 1.500-3.500M12 7.500v1'],
  shield: ['Shield', 'M12 3l7.500 2.500V11c0 5-3 8-7.500 10-4.500-2-7.500-5-7.500-10V5.500zM8.500 11.500l2.500 2.500 4.500-4.500'],
  trophy: ['Trophy', 'M7.500 4h9v5.500a4.500 4.500 0 01-9 0zM7.500 5.500H4c0 3.500 1.500 5 4 5M16.500 5.500H20c0 3.500-1.500 5-4 5M12 14v3.500M8 20.500h8M9.500 20.500c0-2 1-3 2.500-3s2.500 1 2.500 3'],
  crown: ['Crown', 'M4 18.500L3 7.500l5 4 4-6.500 4 6.500 5-4-1 11z'],
  star: ['Star', 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z'],
  sun: ['Sun', 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400'],
  moon: ['Moon', 'M20 14.500A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z'],
  home: ['House', 'M3.500 11.500L12 4l8.500 7.500M6 9.500V20h12V9.500M10 20v-5.500h4V20'],
};
const GROUP = { Chest: 'push', Shoulders: 'push', Triceps: 'push', Back: 'pull', Biceps: 'pull', Quads: 'legs', Hamstrings: 'legs', Glutes: 'legs', Calves: 'legs', Core: 'core', Cardio: 'cardio' };

const TITLES = [[/\bpush/i, 'push'], [/\bpull/i, 'pull'], [/\b(legs?|lower|glutes?|quads?)\b/i, 'legs'], [/\b(core|abs?)\b/i, 'core'], [/\b(arms?|biceps?|triceps?)\b/i, 'arms'], [/\bkettlebells?\b/i, 'kb'], [/\b(cardio|hiit|conditioning)\b/i, 'cardio'], [/\b(run|running|sprints?)\b/i, 'run'], [/\bfull[- ]?body\b/i, 'full']];
/** Until you pick one: what the title says, or else what the workout is mostly made of */
function iconFor(names, title) {
  const said = TITLES.filter(([re]) => re.test(title)); if (said.length === 1) return said[0][1];
  const n = {}, known = names.map(findExercise).filter(Boolean); let kb = 0;
  for (const e of known) { if (e.equip.includes('kb')) kb++; const g = GROUP[e.muscles[0]]; if (g) n[g] = (n[g] || 0) + 1; }
  if (kb && kb >= known.length / 2) return 'kb';
  const [top] = Object.entries(n).sort((a, b) => b[1] - a[1]);
  if (!top || top[1] <= known.length / 2) return 'full';
  return top[0];
}
const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 8;
const starter = id => STARTERS.findIndex(w => w.id === id);
/** Works for a workout, and for a finished session (which has sets instead of blocks) */
export function lookOf(x) {
  const id = x.blocks ? x.id : x.workoutId, w = x.blocks ? x : getWorkout(id) || STARTERS[starter(id)], s = starter(id);
  const names = w ? w.blocks.flatMap(b => b.items.map(i => i.name)) : [...new Set(x.sets.map(i => i.name))];
  return { color: w?.color ?? (s >= 0 ? s % 8 : hash(x.name || '')), icon: Object.hasOwn(ICONS, w?.icon || '') ? w.icon : iconFor(names, x.name || '') };
}
export const Glyph = ({ n }) => html`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d=${ICONS[n][1]} /></svg>`;
export const Tile = ({ of }) => { const l = lookOf(of); return html`<span class=${`tile c${l.color}`}><${Glyph} n=${l.icon} /></span>`; };
