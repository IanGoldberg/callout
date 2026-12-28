// One line, one exercise, over time. Touch or hover to read a point; the sessions listed below it are the table view.
import { html, useState, when } from './ui.js';
import { setText } from './live.js';
import { fmtSecs } from './model.js';
const LABEL = { e1rm: 'Estimated one-rep max', secs: 'Longest hold', reps: 'Most reps in a set', lb: 'Body weight' };

export function Chart({ points, metric }) {
  const pts = points.slice(-30), [at, setAt] = useState(null), W = 340, H = 170, L = 38, R = 12, T = 12, B = 24;
  const t0 = pts[0].at, t1 = pts.at(-1).at, vs = pts.map(p => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  const raw = Math.max(hi - lo, metric === 'reps' ? 3 : 6) / 3, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw);
  lo = Math.max(0, Math.floor((lo - step * .2) / step) * step); hi = Math.ceil((hi + step * .1) / step) * step;
  const X = t => L + 5 + (t - t0) / (t1 - t0 || 1) * (W - L - R - 10), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const ticks = []; for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  const i = at ?? pts.length - 1, p = pts[i], show = v => metric === 'secs' ? fmtSecs(Math.round(v)) : metric === 'lb' ? Math.round(v * 10) / 10 : Math.round(v);
  const move = e => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; let b = 0; pts.forEach((q, j) => { if (Math.abs(X(q.at) - x) < Math.abs(X(pts[b].at) - x)) b = j; }); setAt(b); };
  const key = e => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); setAt(Math.min(pts.length - 1, Math.max(0, i + d))); } };
  const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return html`<figure class="chart" style="margin:0"><div class="tip"><span><span class="soft small">${LABEL[metric]}</span><br /><b class="num">${show(p.v)}${metric === 'e1rm' || metric === 'lb' ? ' lb' : ''}</b></span><span class="soft small num" style="text-align:right">${when(p.at)}<br />${p.top ? setText(p.top) : ''}</span></div>
    <svg viewBox=${`0 0 ${W} ${H}`} role="img" tabindex="0" aria-label=${`${LABEL[metric]}: from ${show(vs[0])} to ${show(vs.at(-1))} over ${pts.length} ${metric === 'lb' ? 'weigh-ins' : 'sessions'}`} onPointerMove=${move} onPointerDown=${move} onPointerLeave=${() => setAt(null)} onKeyDown=${key}>
      ${ticks.map(v => html`<g><line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="var(--line)" /><text x=${L - 8} y=${Y(v) + 4} text-anchor="end">${metric === 'secs' ? Math.round(v) : Math.round(v * 10) / 10}</text></g>`)}
      <text x=${L} y=${H - 5}>${day(t0)}</text>${day(t0) !== day(t1) && html`<text x=${W - R} y=${H - 5} text-anchor="end">${day(t1)}</text>`}
      ${at !== null && html`<line x1=${X(p.at)} x2=${X(p.at)} y1=${T} y2=${H - B} stroke="var(--soft)" />`}
      <polyline points=${pts.map(q => `${X(q.at)},${Y(q.v)}`).join(' ')} fill="none" stroke="var(--go)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      ${pts.map((q, j) => (pts.length <= 14 || j === i) && html`<circle cx=${X(q.at)} cy=${Y(q.v)} r=${j === i ? 6 : 4} fill="var(--go)" stroke="var(--card)" stroke-width="2" />`)}</svg></figure>`;
}
