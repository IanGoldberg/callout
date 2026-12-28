// A workout packed into a link. The workout travels in the link itself; nothing is uploaded.
import { cleanWorkout, uid } from './model.js';
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u, t) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(t)).arrayBuffer());

export async function encode(w) {
  const { id, ...rest } = w;
  return b64(await pipe(new TextEncoder().encode(JSON.stringify(rest)), new CompressionStream('deflate-raw')));
}
export async function decode(code) {
  try {
    if (code.length > 20000) return null;
    const raw = await pipe(un64(code), new DecompressionStream('deflate-raw'));
    if (raw.length > 200000) return null;
    const w = cleanWorkout(JSON.parse(new TextDecoder().decode(raw)));
    return w && { ...w, id: uid() };
  } catch { return null; }
}
export const linkFor = async w => `${location.origin}${location.pathname}#/get/${await encode(w)}`;
export const codeIn = text => text.match(/#\/get\/([A-Za-z0-9_-]+)/)?.[1] || null;
