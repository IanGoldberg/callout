// Everything the recorded coach can say. The app speaks lists of these phrases;
// anything not in this list (a custom exercise name) falls back to the phone's own voice.
import { EXERCISES } from './library.js';

export const MAX_NUM = 200;

/** 135 -> ["135"], 215 -> ["200", "15"], 37.5 -> ["37", "and a half"] */
export function num(n) {
  const out = [];
  const whole = Math.floor(n);
  if (whole <= MAX_NUM) out.push(String(whole));
  else {
    out.push(`${Math.floor(whole / 100) * 100}`);
    if (whole % 100) out.push(String(whole % 100));
  }
  if (n % 1) out.push('and a half');
  return out;
}

/** Seconds as speech: 90 -> "90 seconds", 120 -> "2 minutes", 150 -> "2 minutes", "30 seconds" */
export function dur(s) {
  s = Math.round(s);
  if (s <= 90 || (s < 120 && s % 60)) return s <= 60 && s % 60 === 0 && s ? ['1 minute'] : [...num(s), 'seconds'];
  const m = Math.floor(s / 60), r = s % 60;
  return [...(m === 1 ? ['1 minute'] : [...num(m), 'minutes']), ...(r ? [...num(r), 'seconds'] : [])];
}

export const FIXED = [
  'and a half', 'seconds', 'minutes', '1 minute', 'pounds', 'per hand', 'for', 'reps', 'each side',
  "Let's get to work.", 'Get set.', 'First up.', 'Next up.', 'Last set.', 'Last round.', 'Superset.', 'Circuit.',
  'Go.', 'Rest.', 'Halfway.', 'Switch sides.', 'Ten seconds.', 'Time.', 'Nice work.', 'Strong.', "That's it.", 'Good set.',
  'Weight and reps?', 'How many reps?', 'What weight?', 'Got it.', 'Same again.', "Sorry, one more time?",
  "I'll put down the plan for now. You can fix it on screen.", 'Okay, what was it?', 'Fixed.',
  'Last time you did', 'Last time you held', 'Try', 'Stay at', 'You hit every rep last time.',
  'New record.', 'Heaviest yet.', 'Most reps yet.', 'Longest yet.',
  'Paused.', "And we're back.", 'Skipped.', 'Thirty more seconds.', 'Going back.', 'Say done when you finish.', 'Say ready to start early.',
  'Almost there.', 'Two to go.', 'Last one.', 'Finish strong.', 'Keep breathing.',
  "That's the workout. Great job.", 'You finished', 'sets', 'and set', 'new records.', '1 new record.',
  'Now your working sets.', 'Your note.',
  'Welcome back. Say ready when you want to go.',
  "Hi, I'm your coach. I'll call out every set, count your rest, and write down your numbers.",
  "Sound check. If you can hear me, you're all set.",
  'Tell me what you lifted. For example, thirty five for ten.',
];

export function allPhrases() {
  const s = new Set(FIXED);
  for (let i = 0; i <= MAX_NUM; i++) s.add(String(i));
  for (let i = 300; i <= 900; i += 100) s.add(String(i));
  for (let i = 1; i <= 60; i++) s.add(`for ${i}`);
  for (let i = 1; i <= 12; i++) { s.add(i === 1 ? '1 set' : `${i} sets`); s.add(i === 1 ? '1 round' : `${i} rounds`); s.add(`Set ${i}.`); s.add(`Round ${i}.`); }
  for (let i = 1; i <= 5; i++) { s.add(i === 1 ? '1 warm-up set' : `${i} warm-up sets`); s.add(`Warm-up set ${i}.`); }
  for (let i = 1; i <= 50; i++) s.add(`of ${i}`);
  for (let i = 1; i <= 50; i++) s.add(i === 1 ? '1 rep' : `${i} reps`);
  for (const e of EXERCISES) { s.add(`${e.name}.`); for (const c of e.cues) s.add(c); }
  return [...s];
}
