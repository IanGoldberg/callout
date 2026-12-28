// Barcode scanning and package lookups. Pictures never leave the phone; only the barcode number is sent, to Open Food Facts.
import { html, useState, useEffect, useRef, Icon, Sheet } from './ui.js';
import { db } from './store.js';

let reader = null;
async function readCode(image) {
  reader ||= import('../zxing/reader.js').then(m => { m.prepareZXingModule({ overrides: { locateFile: (p, base) => p.endsWith('.wasm') ? new URL('../zxing/zxing_reader.wasm', import.meta.url).href : base + p } }); return m; }).catch(e => { reader = null; throw e; });
  const m = await reader;
  const hits = await m.readBarcodes(image, { formats: ['EAN13', 'UPCA', 'EAN8', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 });
  return hits.find(h => h.isValid !== false && /^\d{8,14}$/.test(h.text))?.text || null;
}
/** 012345678905 and 0012345678905 are the same product */
export const plainCode = c => c.replace(/\D/g, '').replace(/^0+/, '');

const n = v => Number.isFinite(+v) && +v >= 0 ? +v : null;
const r1 = v => Math.round((n(v) ?? 0) * 10) / 10;
/** Open Food Facts' answer as one of our foods. Null when the product has no usable nutrition. */
export function fromPackage(code, product) {
  const u = product?.nutriments || {}, brand = product?.brands?.split(',')[0]?.trim() || '', title = product?.product_name?.trim() || '';
  const name = (title.toLowerCase().startsWith(brand.toLowerCase()) ? title : `${brand} ${title}`).trim().slice(0, 80);
  const kcal = n(u['energy-kcal_100g']) ?? (n(u.energy_100g) !== null ? u.energy_100g / 4.184 : null);
  if (!name || kcal === null || kcal > 950) return null;
  const g = n(product.serving_quantity);
  return { key: `b${plainCode(code)}`, barcode: plainCode(code), name, kcal: Math.round(kcal), p: r1(u.proteins_100g), c: r1(u.carbohydrates_100g), f: r1(u.fat_100g), portions: g > 0 && g < 2000 ? [['1 serving', Math.round(g * 10) / 10]] : [] };
}
export async function lookUp(code) {
  const mine = db.foods.find(f => f.barcode === plainCode(code));
  if (mine) return mine;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,serving_quantity,nutriments`, { signal: stop.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('lookup');
    return fromPackage(code, (await r.json()).product);
  } finally { clearTimeout(timer); }
}

export function ScanSheet({ onFood, onMissing, onClose }) {
  const video = useRef(), [state, setState] = useState('starting'), [typed, setTyped] = useState(''), done = useRef(false), [last, setLast] = useState('');
  const find = async code => {
    if (done.current) return; done.current = true; setLast(code); setState('looking');
    try { const f = await lookUp(code); if (f) onFood(f); else onMissing(plainCode(code)); }
    catch { done.current = false; setState('offline'); }
  };
  useEffect(() => {
    let stream, stopped = false, timer; const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true });
    const look = async () => {
      const v = video.current;
      if (stopped) return;
      if (!done.current && v?.videoWidth) {
        // The strip in the middle of the picture, where the frame is drawn
        const w = Math.min(1280, v.videoWidth), k = w / v.videoWidth, h = Math.round(v.videoHeight * k * 0.6);
        canvas.width = w; canvas.height = h; c.drawImage(v, 0, v.videoHeight * 0.2, v.videoWidth, v.videoHeight * 0.6, 0, 0, w, h);
        try { const code = await readCode(c.getImageData(0, 0, w, h)); if (code && !stopped) { navigator.vibrate?.(40); find(code); } } catch (e) { console.warn(e); if (!stopped && !done.current) return setState('broken'); }
      }
      timer = setTimeout(look, 160);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (stopped) return stream.getTracks().forEach(t => t.stop());
        video.current.srcObject = stream; await video.current.play().catch(() => {}); setState(s => s === 'starting' ? 'scanning' : s); look();
      } catch { if (!stopped) setState('nocamera'); }
    })();
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, []);
  const say = { starting: 'Starting the camera', scanning: 'Point at the barcode', looking: 'Looking it up', offline: "Couldn't reach the package list. Check your connection and scan again.", nocamera: "The camera isn't available. Type the number under the bars instead.", broken: "The scanner couldn't start. Type the number under the bars instead." }[state];
  return html`<${Sheet} title="Scan a barcode" onClose=${onClose}>
    ${state !== 'nocamera' && state !== 'broken' && html`<div class="cam"><video ref=${video} playsinline muted autoplay></video><i></i></div>`}
    <p role="status" style="font-weight:600">${say}</p>
    ${state === 'offline' && html`<button class="btn go" onClick=${() => find(last)}>Try again</button>`}
    <form class="two" style="grid-template-columns:1fr auto" onSubmit=${e => { e.preventDefault(); if (/^\d{8,14}$/.test(typed)) { done.current = false; find(typed); } }}><input class="text" inputmode="numeric" aria-label="Barcode number" placeholder="Or type the number" value=${typed} onInput=${e => setTyped(e.target.value.replace(/\D/g, ''))} /><button class="btn" disabled=${!/^\d{8,14}$/.test(typed)}><${Icon} n="right" /><span class="hide">Look it up</span></button></form>
    <p class="soft small">Package data comes from Open Food Facts, which volunteers fill in. Check it against the label.</p></${Sheet}>`;
}
