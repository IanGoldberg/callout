// Small shared pieces of the interface.
import { html, useState, useEffect, useRef } from './preact.js';
export { html, useState, useEffect, useRef };

const P = {
  both: 'M12 4.500a7.500 7.500 0 100 15 7.500 7.500 0 000-15zM8.500 12.200l2.500 2.500 4.500-5', half: 'M12 4.500a7.500 7.500 0 100 15 7.500 7.500 0 000-15zM12 5v14M10 6v12M8 7.500v9M6.200 9.500v5',
  search: 'M10.500 4.500a6 6 0 100 12 6 6 0 000-12zM15 15l5 5',
  moon: 'M19 14.500A7.500 7.500 0 019.500 5a7.500 7.500 0 109.500 9.500z', cal: 'M5 6h14v14H5zM5 10.500h14M9 3.500V8M15 3.500V8',
  fork: 'M7 3v6a2.500 2.500 0 005 0V3M9.500 3v18M17 21v-7h-2.500V8c0-3 1-5 2.500-5z', scan: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.500 9v6M16 9v6',
  note: 'M6 4h12v11l-5 5H6zM13 20v-5h5M9 8.500h6M9 12h4', flame: 'M12 3c1 4 5 5.500 5 10.500a5 5 0 01-10 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 1-2 0-6 1-9z', clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 7.500V12l3 2', back: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', play: 'M8 5l11 7-11 7z', pause: 'M9 5v14M15 5v14', share: 'M12 15V4M8 7.5L12 3.5l4 4M6 12v7.5h12V12',
  more: 'M5 12h.01M12 12h.01M19 12h.01', dumb: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12', chart: 'M5 19V11M12 19V5M19 19v-6', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  mic: 'M12 4a2.5 2.5 0 00-2.5 2.5v5a2.5 2.5 0 005 0v-5A2.5 2.5 0 0012 4zM6 11.5a6 6 0 0012 0M12 17.5V21', trash: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7', list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8L7 19l1.1-5.5L4 9.700l5.600-.7z', link: 'M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700l-1 1M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1-1', edit: 'M5 19l1-4L16 5l3 3L9 18z', copy: 'M9 9h10v10H9zM5 15V5h10',
};
export const Icon = ({ n }) => html`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d=${P[n]} /></svg>`;
export const IconBtn = ({ n, label, ...p }) => html`<button type="button" class="ic" aria-label=${label} ...${p}><${Icon} n=${n} /></button>`;

export function Stepper({ label, value, onChange, step = 1, min = 0, max = 999, decimal, name }) {
  const [draft, setDraft] = useState(null);
  const fix = v => Math.min(max, Math.max(min, Math.round(v * 4) / 4));
  const hold = useRef(0), now = useRef(value); now.current = value;
  const bump = d => { const v = fix(d > 0 ? Math.floor(now.current / step + 1e-6) * step + step : Math.ceil(now.current / step - 1e-6) * step - step); now.current = v; setDraft(null); onChange(v); };
  const stop = () => { clearTimeout(hold.current); clearInterval(hold.current); };
  useEffect(() => stop, []);
  const press = d => ({
    onClick: e => { if (e.detail === 0 || !hold.held) bump(d); hold.held = false; },
    onPointerDown: () => { hold.held = false; stop(); hold.current = setTimeout(() => { hold.held = true; bump(d); hold.current = setInterval(() => bump(d), 110); }, 450); },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: e => e.preventDefault(),
  });
  const done = () => { if (draft === null) return; const v = parseFloat(draft.replace(',', '.')); setDraft(null); if (Number.isFinite(v)) onChange(fix(v)); };
  return html`<div class="step" role="group" aria-label=${name || label}><span>${label}</span><div>
    <button type="button" aria-label=${`Less ${name || label}`} ...${press(-1)}><${Icon} n="minus" /></button>
    <input aria-label=${name || label} inputmode=${decimal ? 'decimal' : 'numeric'} value=${draft ?? String(value)} onFocus=${e => { setDraft(''); e.target.placeholder = String(value); }}
      onInput=${e => setDraft(e.target.value)} onBlur=${done} onKeyDown=${e => e.key === 'Enter' && e.target.blur()} />
    <button type="button" aria-label=${`More ${name || label}`} ...${press(1)}><${Icon} n="plus" /></button></div></div>`;
}

export const Seg = ({ value, onChange, options, label }) => html`<div class="seg" role="group" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" aria-pressed=${v === value} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;
/** One optional line with its own Save button. Leaving the screen keeps what was typed, so a note is never lost. */
export function NoteField({ label, value, onSave, placeholder }) {
  const [t, set] = useState(value), [saved, setSaved] = useState(value), now = useRef(); now.current = { t, saved };
  const keep = () => { onSave(t); setSaved(t); toast(t.trim() ? 'Note saved' : 'Note removed'); };
  useEffect(() => () => { const n = now.current; if (n.t.trim() !== n.saved.trim()) onSave(n.t); }, []);
  return html`<div class="sec"><label class="field">${label}<input class="text" maxlength="160" placeholder=${placeholder} value=${t} onInput=${e => set(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter') { e.target.blur(); keep(); } }} /></label>
    ${t.trim() !== saved.trim() && html`<button class="btn go" onClick=${keep}>Save note</button>`}</div>`;
}
/** The button that keeps a panel's changes. Stays in view however long the panel is. */
export const SaveBar = ({ children, onClick }) => html`<div class="savebar"><button class="btn go" onClick=${onClick}>${children}</button></div>`;
export const Toggle = ({ on, onChange, title, sub }) => html`<button type="button" class="row" role="switch" aria-checked=${!!on} onClick=${() => onChange(!on)}><span class="t"><b>${title}</b>${sub && html`<span class="s">${sub}</span>`}</span><span class="sw"></span></button>`;

export function Sheet({ title, onClose, children, tall }) {
  const box = useRef();
  useEffect(() => {
    const before = document.activeElement, y = document.body.style.overflow; document.body.style.overflow = 'hidden'; box.current.focus({ preventScroll: true });
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', key);
    return () => { document.body.style.overflow = y; document.removeEventListener('keydown', key); before?.focus?.({ preventScroll: true }); };
  }, []);
  return html`<div class="veil" onClick=${e => e.target === e.currentTarget && onClose()}><div class=${`sheet ${tall ? 'tall' : ''}`} role="dialog" aria-modal="true" aria-label=${title} tabindex="-1" ref=${box} style="outline:0">
    <div class="head"><h2>${title}</h2><${IconBtn} n="x" label="Close" onClick=${onClose} /></div>${children}</div></div>`;
}

let show = () => {};
/** undo: puts back what was just removed. Shows an Undo button next to the message. */
export const toast = (text, undo) => show({ text, undo });
export function Toaster() {
  const [t, set] = useState(null);
  useEffect(() => { let id; show = m => { clearTimeout(id); set(m); id = setTimeout(() => set(null), m.undo ? 7000 : 3200); }; }, []);
  return t && html`<div class=${`toast ${t.undo ? 'withundo' : ''}`} role="status"><span>${t.text}</span>${t.undo && html`<button onClick=${() => { t.undo(); set(null); }}>Undo</button>`}</div>`;
}

/** Which daily goals a day reached. score: { p, kcal, open } or null without goals. A day that isn't over yet has no misses. */
export const Marks = ({ score }) => score && html`<span class="marks">${[['p', 'Protein'], ['kcal', 'Calories']].map(([k, t]) => score[k] || !score.open ? html`<span class=${score[k] ? 'hit' : ''}><${Icon} n=${score[k] ? 'check' : 'x'} />${t}<span class="hide">${score[k] ? ' goal reached' : ' goal missed'}</span></span>` : null)}</span>`;

export const n0 = n => Math.round(n).toLocaleString('en-US');
export const Macros = ({ m }) => html`<div class="macros num"><div><b>${n0(m.p)} g</b><span>protein</span></div><div><b>${n0(m.kcal)}</b><span>calories</span></div><div><b>${n0(m.c)} g</b><span>carbs</span></div><div><b>${n0(m.f)} g</b><span>fat</span></div></div>`;

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
export const go = h => { location.hash = h; };
export const back = to => { if (history.length > 1 && sessionStorage.getItem('moved')) history.back(); else location.replace(`#${to}`); };

const D = 864e5, mid = t => new Date(t).setHours(0, 0, 0, 0);
export function when(t) {
  const d = Math.round((mid(Date.now()) - mid(t)) / D);
  if (d === 0) return 'Today'; if (d === 1) return 'Yesterday'; if (d < 7) return new Date(t).toLocaleDateString('en-US', { weekday: 'long' });
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
export const clock = s => { s = Math.max(0, Math.ceil(s)); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s); };
