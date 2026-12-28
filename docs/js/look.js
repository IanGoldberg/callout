// Each workout's colour and icon, the same everywhere it shows up.
import { html } from './preact.js';
import { getWorkout } from './store.js';
import { STARTERS } from './starters.js';
import { findExercise } from './library.js';

export const COLOR_NAMES = ['Blue', 'Orange', 'Teal', 'Yellow', 'Pink', 'Green', 'Violet', 'Red'];
const ICONS = {
  push: 'M4 5h16M12 20V9M7 13.500L12 8.500l5 5', pull: 'M4 19h16M12 4v11M7 10.500l5 5 5-5',
  legs: 'M8 3l7 7.500-5 6.500v4h6.500', core: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 9a3 3 0 100 6 3 3 0 000-6z',
  arms: 'M4 18c2-1 3-4 3-8l3-5 3 2-2 4c5-1 9 1 9 4s-4 5-9 5-7-1-7-2z', cardio: 'M13 3L5 13.500h6L10 21l9-11h-6.500z',
  kb: 'M8.500 9.500C7 6 9 3.500 12 3.500S17 6 15.500 9.500M8.500 9.500a6.500 6.500 0 107 0z', full: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
};
const GROUP = { Chest: 'push', Shoulders: 'push', Triceps: 'push', Back: 'pull', Biceps: 'pull', Quads: 'legs', Hamstrings: 'legs', Glutes: 'legs', Calves: 'legs', Core: 'core', Cardio: 'cardio' };

/** The icon says what the workout is mostly made of */
function iconFor(names) {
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
  return { color: w?.color ?? (s >= 0 ? s % 8 : hash(x.name || '')), icon: iconFor(names) };
}
export const Glyph = ({ n }) => html`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d=${ICONS[n]} /></svg>`;
export const Tile = ({ of }) => { const l = lookOf(of); return html`<span class=${`tile c${l.color}`}><${Glyph} n=${l.icon} /></span>`; };
