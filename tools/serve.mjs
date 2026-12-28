// Tiny static server for local use and tests. Serves docs/ under /repcheck/ like GitHub Pages does.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = new URL('../docs/', import.meta.url).pathname;
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json', gz: 'application/gzip' };
export function serve(port = 0) {
  const s = http.createServer((q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (!p.startsWith('/repcheck/')) { r.writeHead(302, { location: '/repcheck/' }); return r.end(); }
    p = path.join(root, p.slice(9)); if (p.endsWith('/')) p += 'index.html';
    if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(p).pipe(r);
  });
  return new Promise(res => s.listen(port, '127.0.0.1', () => res({ url: `http://127.0.0.1:${s.address().port}/repcheck/`, close: () => s.close() })));
}
if (import.meta.url === `file://${process.argv[1]}`) serve(8080).then(s => console.log(s.url));
