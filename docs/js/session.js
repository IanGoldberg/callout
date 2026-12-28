// Runs a workout: what happens when, what the coach says, what the answers mean.
// All outside contact goes through `io`, so the whole thing can be tested with a fake clock.
//
// io = { now(), say(parts) -> Promise<bool>, hush(), speaking(), beep(kind), listen(grammar, cb) -> bool, unlisten(), save(state), change() }
import { expand } from './model.js';
import { working, bests, addBest, recordFor, suggest, lastTime } from './stats.js';
import { num, dur } from './phrases.js';
import { judge, parseWeight, parseCommand } from './speech.js';
import { findExercise } from './library.js';

const wait = (io, ms) => io.wait ? io.wait(ms) : new Promise(r => setTimeout(r, ms));
const REC = { weight: 'Heaviest yet.', e1rm: 'New record.', reps: 'Most reps yet.', time: 'Longest yet.' };

export class Session {
  constructor({ workout, settings, sessions, io, saved, noteFor = () => '' }) {
    Object.assign(this, { settings, sessions, io, noteFor });
    this.voice = settings.logging === 'voice';
    this.fired = new Set(); this.token = 0; this.ask = null; this.lastTick = io.now();
    if (saved) {
      this.s = structuredClone(saved);
    } else {
      const steps = expand(workout);
      for (const st of steps) if (!st.warm) {
        st.planned = st.weight;
        const g = settings.suggest ? suggest(sessions, st, settings.inc) : null;
        const last = lastTime(sessions, st.name)?.sets.filter(x => x.weight > 0).at(-1)?.weight;
        if (st.load !== 'bw') { st.weight = g?.weight || last || st.weight || 0; st.why = g?.why || null; }
      }
      // A warm-up with no weight picked gets a light one: half of the first working set, then a little more each time
      for (const st of steps) if (st.warm && !st.weight && st.load !== 'bw') {
        const top = steps.find(x => x.key === st.key && !x.warm).weight, inc = settings.inc;
        if (top) st.weight = Math.max(inc, Math.floor(top * Math.min(.8, .5 + .15 * st.round) / inc) * inc);
      }
      this.s = {
        id: `s${io.now().toString(36)}`, workoutId: workout.id, name: workout.name, start: io.now(),
        steps, i: 0, phase: 'rest', at: io.now(), len: settings.setup, first: true, paused: null, logs: [], edited: false,
      };
    }
    this.bests = new Map();
  }

  get step() { return this.s.steps[this.s.i] || null; }
  get phase() { return this.s.phase; }
  elapsed() { return ((this.s.paused ?? this.io.now()) - this.s.at) / 1000; }
  remaining() { return this.s.len == null ? null : this.s.len - this.elapsed(); }
  /** Seconds a timed set lasts, both sides included */
  workLen(st = this.step) { return st.kind === 'time' ? st.target * (st.perSide ? 2 : 1) : this.settings.pace ? st.target * this.settings.pace * (st.perSide ? 2 : 1) : null; }
  /** Which set of its exercise a log is: { n, of } */
  setNumber(log) {
    const like = x => x.key === log.key && !x.warm === !log.warm, steps = this.s.steps.filter(like);
    return { n: (log.round ?? this.s.logs.filter(like).indexOf(log)) + 1, of: Math.max(steps[0]?.rounds || 1, (log.round ?? 0) + 1) };
  }
  lastLog() { return this.s.logs.at(-1) || null; }
  setsLeft() { return Math.max(0, this.s.steps.length - this.s.i); }

  changed() { this.io.change(); }
  persist() { this.io.save(this.s); this.changed(); }

  /* ---- starting and coming back ---- */
  begin() {
    this.enter('rest', this.s.len);
    this.intro(["Let's get to work.", 'First up.']);
  }
  resumeSaved() {
    this.enter('rest', 6);
    if (!this.step) return this.finishing();
    this.pause(true);
    this.talk(['Welcome back. Say ready when you want to go.']);
  }

  enter(phase, len) {
    this.token++; this.fired.clear();
    Object.assign(this.s, { phase, len, at: this.io.now(), paused: null });
    this.lastTick = this.io.now();
    this.persist(); this.hear();
  }

  /** Speak, unless something newer has happened since */
  async talk(parts) { return this.io.say(parts); }

  /** The first working set straight after its own warm-ups */
  warmedUp(st) { const p = this.s.steps[this.s.i - 1]; return !st.warm && !!p?.warm && p.key === st.key; }
  isNew(st) { const p = this.s.steps[this.s.i - 1]; return !p || p.key !== st.key || p.name !== st.name; }
  targetWords(st) { return st.kind === 'time' ? dur(st.target) : [st.target <= 50 ? `${st.target} reps` : [...num(st.target), 'reps']]; }

  /** "Goblet squat. 3 sets of 10. Last time you did 40 for 10. Try 45 pounds." */
  introParts(st, lead = []) {
    const out = [...lead], note = this.noteFor(st.name);
    const notes = note && st.round === 0 && !this.warmedUp(st) ? ['Your note.', note] : [];
    if (st.warm) return [...out, `${st.name}.`, st.rounds === 1 ? '1 warm-up set' : `${st.rounds} warm-up sets`, ...this.warmWords(st), ...notes];
    const inGroup = st.group > 1;
    const first = inGroup && this.s.steps.findIndex(x => x.block === st.block && !x.warm && x.round === 0) === this.s.i;
    if (first) out.push(st.group === 2 ? 'Superset.' : 'Circuit.', st.rounds === 1 ? '1 round' : `${st.rounds} rounds`);
    out.push(`${st.name}.`);
    if (inGroup) out.push(this.targetWords(st));
    else if (st.kind === 'time') out.push(st.rounds === 1 ? '1 set' : `${st.rounds} sets`, dur(st.target));
    else out.push(st.rounds === 1 ? '1 set' : `${st.rounds} sets`, st.target <= 50 ? `of ${st.target}` : ['for', num(st.target)]);
    if (st.perSide) out.push('each side');
    const last = lastTime(this.sessions, st.name);
    if (last) {
      const top = last.sets.reduce((a, b) => (b.weight || 0) > (a.weight || 0) ? b : a, last.sets[0]);
      if (st.kind === 'time') { if (top.secs) out.push('Last time you held', dur(top.secs)); }
      else if (top.weight > 0 && top.reps && top.reps <= 60) out.push('Last time you did', num(top.weight), `for ${top.reps}`);
      else if (top.reps && st.load === 'bw') out.push('Last time you did', num(top.reps));
    }
    if (st.load !== 'bw' && st.weight) {
      out.push(st.why === 'same' && last ? 'Stay at' : 'Try', num(st.weight), 'pounds', ...(st.load === 'pair' ? ['per hand'] : []));
    }
    const cue = this.settings.cues && findExercise(st.name)?.cues[0];
    if (cue) out.push(cue);
    return [...out, ...notes];
  }
  warmWords(st) { return st.kind === 'time' ? [dur(st.target)] : st.weight ? [num(st.weight), 'pounds', st.target <= 60 ? `for ${st.target}` : ['for', num(st.target)]] : [this.targetWords(st)]; }
  async intro(lead) {
    const st = this.step, t = this.token;
    const parts = this.introParts(st, lead);
    if (this.voice && this.s.first) parts.push('Say ready to start early.');
    await this.talk(parts);
    if (t === this.token) this.hear();
  }

  /** What to say about the coming set, once the last one is dealt with */
  nextParts(resting) {
    const st = this.step; if (!st) return [];
    if (this.warmedUp(st)) return this.introParts(st, ['Now your working sets.']);
    if (st.warm && !this.isNew(st)) return ['Rest.', `Warm-up set ${st.round + 1}.`, ...this.warmWords(st)];
    if (this.isNew(st)) {
      if (st.group > 1 && st.round > 0) return [...(resting ? ['Rest.'] : []), st.round === st.rounds - 1 && this.s.steps[this.s.i - 1]?.round !== st.round ? 'Last round.' : 'Next up.', `${st.name}.`, this.targetWords(st)];
      return this.introParts(st, ['Next up.']);
    }
    return ['Rest.', ...(st.rest !== undefined && this.s.len >= 20 ? [dur(this.s.len)] : [])];
  }

  /* ---- work ---- */
  startWork() {
    const st = this.step; if (!st) return this.finishing();
    this.io.hush();
    if (this.ask) this.giveUp(true);
    const first = this.s.first;
    this.s.first = false;
    this.enter('work', this.workLen(st));
    this.tipOff = !(first && this.voice && st.kind === 'reps' && !this.settings.pace);
    this.io.beep('go');
  }

  endWork(early) {
    const st = this.step; if (!st || this.phase !== 'work') return;
    const el = Math.round(this.elapsed());
    this.io.hush();
    const log = {
      name: st.name, kind: st.kind, load: st.load, perSide: st.perSide, weight: st.load === 'bw' ? 0 : st.weight,
      reps: st.kind === 'reps' ? st.target : 0, secs: st.kind === 'time' ? (early ? Math.min(st.target, Math.max(1, Math.round(el / (st.perSide ? 2 : 1)))) : st.target) : el,
      key: st.key, ...(st.warm ? { warm: true } : {}), round: st.round, target: st.target, hi: st.hi, at: this.io.now(),
    };
    this.s.logs.push(log);
    this.s.i++;
    const more = !!this.step;
    this.enter(more ? 'rest' : 'finishing', more ? Math.max(st.rest, 5) : null);
    if (!early || st.kind === 'time') this.io.beep('end');
    if (st.kind === 'reps' && this.voice && !st.warm) this.askFor(log); // warm-ups are written down as planned
    else { this.scoreLast(); this.afterLog(st.kind === 'time' && more ? [] : ['Nice work.']); }
  }

  /* ---- asking for weight and reps ---- */
  async askFor(log, again) {
    const t = this.token, a = this.ask = { log, tries: 0, before: null, need: null, reps: null };
    this.changed();
    const live = () => this.ask === a && t === this.token;
    const ctx = () => ({ weight: log.weight, reps: log.reps, noWeight: log.load === 'bw' });
    await wait(this.io, again ? 0 : 250);
    if (!live()) return;
    let prompt = again ? 'Okay, what was it?' : log.load === 'bw' ? 'How many reps?' : 'Weight and reps?';
    // Silence is asked about twice, a doubtful answer up to three times
    for (let quiet = 0; quiet < 2 && a.tries < 3; a.tries++) {
      await this.talk([prompt]);
      if (!live() || this.s.paused) return;
      const got = await this.hearAnswer(a, live, ctx(), a.tries ? 7000 : 9000);
      if (!live()) return;
      if (got === 'handled') return;
      if (got) {
        Object.assign(log, { weight: log.load === 'bw' && !got.weight ? 0 : got.weight, reps: got.reps, check: false });
        this.ask = null; this.settle(log);
        const words = [...(log.weight ? [num(log.weight), log.reps <= 60 && log.reps ? `for ${log.reps}` : ['for', num(log.reps)]] : [log.reps === 1 ? '1 rep' : log.reps <= 50 && log.reps ? `${log.reps} reps` : [...num(log.reps), 'reps']])];
        return this.afterLog(words, log);
      }
      if (a.said) { a.said = false; prompt = a.need === 'weight' ? 'What weight?' : 'Sorry, one more time?'; } else { quiet++; prompt = 'Sorry, one more time?'; }
    }
    this.giveUp();
    this.afterLog(["I'll put down the plan for now. You can fix it on screen."], log);
  }

  hearAnswer(a, live, ctx, ms) {
    return new Promise(resolve => {
      let over = false;
      const end = v => { if (!over) { over = true; a.end = null; this.changed(); resolve(v); } };
      a.end = end; a.listening = true;
      const ok = this.io.listen('answer', ({ text, final, words }) => {
        if (over || !live()) return;
        a.heard = text; this.changed();
        if (!final) { a.extend = this.io.now(); return; }
        const cmd = parseCommand(text);
        if (cmd === 'pause') { this.pause(); return end('handled'); }
        if (cmd === 'skip') { this.dropLog(a.log); return end('handled'); }
        a.said = true;
        if (cmd === 'repeat') return end(null);
        if (a.need === 'weight') {
          const w = parseWeight(text, ctx);
          if (w !== null) return end({ weight: w, reps: a.reps });
        }
        const v = judge(text, words, ctx, a.before);
        if (v.ok) return end(v.result);
        a.before = v.result; a.need = v.need || null; a.reps = v.need ? v.result.reps : null;
        end(null);
      }, ctx);
      if (!ok) return end(null);
      const from = this.io.now();
      const poll = async () => {
        while (!over) { await wait(this.io, 250); if (!live()) return end(null); if (this.io.now() - Math.max(from + ms - 2500, a.extend || 0) > 2500) return end(null); }
      };
      poll();
    }).finally(() => { a.listening = false; });
  }

  giveUp(quiet) { const a = this.ask; if (!a) return; this.ask = null; a.log.check = true; a.end?.(null); this.settle(a.log); if (!quiet) this.changed(); }

  dropLog(log) {
    this.s.logs = this.s.logs.filter(l => l !== log); this.ask = null; this.persist();
    this.afterLog(['Skipped.']);
  }

  /** Change the rest after an exercise, for the set just done and the ones to come */
  setRest(key, secs, warm = false) {
    const like = x => x?.key === key && !x.warm === !warm;
    for (const st of this.s.steps) if (like(st)) st.rest = secs;
    if (this.phase === 'rest' && !this.s.first && like(this.s.steps[this.s.i - 1])) {
      this.s.len = Math.max(secs, this.elapsed() + 3.2); this.fired.clear();
    }
    this.persist();
  }

  /** Records and carrying the weight forward to the next sets of the same exercise */
  settle(log) {
    const latest = !log.warm && this.s.logs.findLast(l => l.key === log.key) === log; // fixing an older set leaves the plan alone
    if (latest) for (const st of this.s.steps.slice(this.s.i)) if (st.key === log.key && st.name === log.name && log.weight) { st.weight = log.weight; st.why = null; }
    this.scoreAll(); this.persist();
  }
  scoreLast() { this.scoreAll(); this.persist(); }
  scoreAll() {
    const seen = new Map();
    for (const l of this.s.logs) {
      if (l.warm) { l.pr = null; continue; }
      if (!seen.has(l.name)) seen.set(l.name, { ...(this.bests.get(l.name) || this.bests.set(l.name, bests(this.sessions, l.name)).get(l.name)) });
      const b = seen.get(l.name), had = b.count;
      l.pr = b.fresh ? null : recordFor(b, l);
      if (!had) b.fresh = true; // nothing to beat the first time
      addBest(b, l);
    }
  }

  async afterLog(lead, log) {
    const t = this.token;
    if (log?.pr) this.io.beep('ok');
    const parts = [...lead, ...(log?.pr ? [REC[log.pr]] : [])];
    if (this.phase === 'finishing') { await this.talk(parts); if (t === this.token) this.finishing(); return; }
    await this.talk([...parts, ...this.nextParts(true)]);
    if (t === this.token) this.hear();
  }

  /** Change a logged set by hand */
  editLog(log, patch) {
    Object.assign(log, patch, { check: false });
    if (this.ask?.log === log) { const a = this.ask; this.ask = null; this.io.hush(); a.end?.(null); this.settle(log); this.afterLog([]); }
    else this.settle(log);
  }
  confirmLog() { const a = this.ask; if (a) this.editLog(a.log, {}); }
  removeLog(log) { if (this.ask?.log === log) return this.dropLog(log); this.s.logs = this.s.logs.filter(l => l !== log); this.scoreAll(); this.persist(); }

  finishing() {
    if (this.phase === 'done') return;
    if (this.ask) return;
    if (this.phase !== 'finishing') this.enter('finishing', null);
    this.io.unlisten();
    const n = working(this.s.logs).length, prs = this.s.logs.filter(l => l.pr).length;
    this.s.phase = 'done'; this.s.end = this.s.logs.at(-1)?.at || this.io.now(); this.persist(); this.io.done?.();
    if (n) this.talk(["That's the workout. Great job.", 'You finished', n === 1 ? '1 set' : n <= 12 ? `${n} sets` : [num(n), 'sets'], ...(prs ? ['and set', prs === 1 ? '1 new record.' : [num(prs), 'new records.']] : [])]);
  }
  /** Stop early and keep what was done */
  stop() { this.token++; this.io.hush(); if (this.ask) this.giveUp(true); this.s.steps.length = Math.min(this.s.steps.length, this.s.i); this.finishing(); }

  /** The finished record that goes in the log */
  result() {
    return {
      id: this.s.id, workoutId: this.s.workoutId, name: this.s.name, start: this.s.start, end: this.s.end || this.io.now(),
      sets: this.s.logs.map(({ warm, name, kind, load, perSide, weight, reps, secs, pr, check }) => ({ name, kind, load, perSide, weight, reps, secs, ...(warm ? { warm } : {}), ...(pr ? { pr } : {}), ...(check ? { check } : {}) })),
    };
  }

  /* ---- listening for commands ---- */
  hear() {
    if (!this.voice || this.ask) return;
    const g = this.s.paused ? 'paused' : this.phase === 'work' ? 'work' : this.phase === 'rest' ? 'rest' : null;
    if (!g) return this.io.unlisten();
    this.io.listen(g, ({ text, final }) => {
      if (this.ask) return;
      const c = parseCommand(text);
      // "done" acts at once, without waiting for the pause after it
      if (!final && !(c === 'done' && this.phase === 'work' && this.elapsed() > 2)) return;
      if (c) this.command(c);
    });
  }

  command(c) {
    if (this.s.paused) { if (c === 'resume' || c === 'go') this.resume(); return; }
    if (c === 'pause') return this.pause();
    if (this.phase === 'work') {
      if (c === 'done') return this.endWork(true);
      if (c === 'skip') return this.skipSet();
      if (c === 'repeat') return this.talk([`${this.step.name}.`, this.targetWords(this.step)]);
    } else if (this.phase === 'rest') {
      if (c === 'go' || c === 'skip') return this.startSoon();
      if (c === 'morerest') return this.addRest(30, true);
      if (c === 'fix') return this.fix();
      if (c === 'repeat') return this.talk(this.introParts(this.step));
    }
  }

  fix() { const l = this.lastLog(); if (l && l.kind === 'reps') this.askFor(l, true); }
  startSoon() { if (this.phase !== 'rest') return; this.io.hush(); if (this.ask) this.giveUp(true); this.s.len = this.elapsed() + 3.2; this.fired.clear(); this.fired.add('ten'); this.changed(); }
  addRest(n, aloud) { if (this.phase !== 'rest') return; this.s.len += n; this.fired.clear(); this.persist(); if (aloud) this.talk(['Thirty more seconds.']); }

  pause(quiet) {
    if (this.s.paused || !['work', 'rest'].includes(this.phase)) return;
    this.s.paused = this.io.now();
    if (this.ask) this.giveUp(true);
    this.io.hush(); this.persist(); this.hear();
    if (!quiet) this.talk(['Paused.']);
  }
  resume() {
    if (!this.s.paused) return;
    this.s.at += this.io.now() - this.s.paused; this.s.paused = null; this.lastTick = this.io.now();
    // Give a moment to get back in position before a timed set carries on
    if (this.phase === 'rest' && this.remaining() < 5) { this.s.len = this.elapsed() + 5; this.fired.clear(); }
    this.persist(); this.hear(); this.talk(["And we're back."]);
  }

  /* ---- changing the plan mid-workout ---- */
  skipSet() {
    if (!this.step) return;
    const was = this.phase; this.io.hush(); if (this.ask) this.giveUp(true);
    this.s.i++;
    if (!this.step) return this.finishing();
    this.enter('rest', was === 'work' ? 15 : Math.max(8, this.remaining() || 0));
    this.afterLog(['Skipped.']);
  }
  skipExercise() {
    const st = this.step; if (!st) return;
    this.io.hush(); if (this.ask) this.giveUp(true);
    this.s.steps = [...this.s.steps.slice(0, this.s.i), ...this.s.steps.slice(this.s.i).filter(x => x.key !== st.key)];
    if (!this.step) return this.finishing();
    this.enter('rest', 15); this.afterLog(['Skipped.']);
  }
  addSet() {
    const st = this.step || this.s.steps.at(-1), at = this.s.steps.findLastIndex(x => x.key === st.key && !x.warm);
    this.s.steps.splice(at + 1, 0, { ...this.s.steps[at], round: this.s.steps[at].round + 1 });
    for (const x of this.s.steps) if (x.key === st.key && !x.warm) x.rounds++;
    this.persist();
  }
  swap(item) {
    const st = this.step; if (!st) return;
    const key = st.key;
    this.s.steps = this.s.steps.filter((x, i) => i < this.s.i || x.key !== key || !x.warm); // its warm-ups were for the other exercise
    for (let i = this.s.i; i < this.s.steps.length; i++) {
      const x = this.s.steps[i]; if (x.key !== key) continue;
      const g = this.settings.suggest ? suggest(this.sessions, { ...x, name: item.name, load: item.load, kind: item.kind }, this.settings.inc) : null;
      const target = item.kind === x.kind ? x.target : item.kind === 'time' ? 30 : 10;
      this.s.steps[i] = { ...x, name: item.name, load: item.load, kind: item.kind, perSide: !!item.perSide, target, hi: item.kind === x.kind ? x.hi : null, weight: g?.weight || lastTime(this.sessions, item.name)?.sets.at(-1)?.weight || 0, why: g?.why || null };
    }
    this.s.swaps = { ...this.s.swaps, [key]: { name: item.name, kind: item.kind, perSide: !!item.perSide } };
    this.io.hush(); if (this.ask) this.giveUp(true);
    this.enter('rest', 20); this.intro([]);
  }

  /* ---- the clock: call about ten times a second ---- */
  tick() {
    const now = this.io.now(), gap = now - this.lastTick; this.lastTick = now;
    if (this.s.paused || !['work', 'rest'].includes(this.phase)) return;
    // The phone was locked or the app was in the background
    if (gap > 4000 && (this.phase === 'work' ? this.s.len != null : this.remaining() < 6)) {
      if (this.phase === 'work') this.s.at += gap; else { this.s.len = this.elapsed() + 6; this.fired.clear(); }
      this.pause(true);
      this.talk(['Welcome back. Say ready when you want to go.']);
      return this.changed();
    }
    const left = this.remaining(), once = (k, f) => { if (!this.fired.has(k)) { this.fired.add(k); f(); } };
    if (this.phase === 'rest') {
      // Never cut off an answer or the introduction of the next exercise
      if (left < 5 && !this.fired.has('t3') && (this.ask || this.io.speaking())) { this.s.len = this.elapsed() + 5; return; }
      if (left <= 10 && this.s.len >= 30 && !this.ask) once('ten', () => { if (!this.io.speaking()) this.talk(['Ten seconds.', this.setName()]); });
      for (const n of [3, 2, 1]) if (left <= n && left > n - 1) once(`t${n}`, () => this.io.beep('tick'));
      if (left <= 0) this.startWork();
    } else {
      const st = this.step, el = this.elapsed();
      if (st.kind === 'time' || this.settings.pace) {
        const half = this.s.len / 2;
        if (st.perSide && el >= half) once('switch', () => { this.io.beep('switch'); this.talk(['Switch sides.']); });
        if (st.kind === 'time') {
          if (!st.perSide && st.target >= 30 && el >= half) once('half', () => this.talk(['Halfway.']));
          if (st.target >= 30 && !st.perSide && left <= 10) once('ten', () => this.talk(['Ten seconds.']));
          for (const n of [3, 2, 1]) if (left <= n && left > n - 1) once(`t${n}`, () => this.io.beep('tick'));
          if (el >= 4 && el < half - 4) once('cue', () => this.cue());
        } else {
          const rep = Math.floor(el / this.settings.pace), side = rep % st.target;
          if (rep >= 1 && rep <= st.target * (st.perSide ? 2 : 1) && !(st.perSide && rep === st.target)) once(`r${rep}`, () => this.talk([String(side || st.target)]));
        }
        if (left <= 0) this.endWork(false);
      } else {
        if (el >= 3) once('cue', () => { if (!this.tipOff) { this.tipOff = true; this.talk(['Say done when you finish.']); } else this.cue(); });
      }
    }
  }
  setName() { const st = this.step; return st.warm ? `Warm-up set ${st.round + 1}.` : this.isNew(st) ? `${st.name}.` : st.round === st.rounds - 1 ? 'Last set.' : `Set ${st.round + 1}.`; }
  cue() {
    if (!this.settings.cues) return;
    const st = this.step, c = findExercise(st.name)?.cues; if (!c) return;
    this.talk([!st.warm && st.round === st.rounds - 1 && st.rounds > 2 ? 'Finish strong.' : c[(st.round + 1) % c.length]]);
  }
}
