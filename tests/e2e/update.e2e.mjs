import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { phone, seed } from '../helpers.mjs';
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.html': 'text/html' };
test('a new version installs itself on opening, but not over something in progress', { timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repcheck-')); fs.cpSync(new URL('../../docs', import.meta.url), dir, { recursive: true, filter: f => !/\/vosk\/model/.test(f) });
  const site = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f.endsWith('/') ? f + 'index.html' : f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || (f.endsWith('/') ? 'text/html' : 'application/octet-stream') }); r.end(b); }); });
  await new Promise(r => site.listen(0, r)); const url = `http://localhost:${site.address().port}/`;
  const release = n => { fs.writeFileSync(path.join(dir, 'js/version.js'), `export const UPDATED = 'release ${n}';`); const f = path.join(dir, 'sw.js'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/repcheck-[^']+/, `repcheck-r${n}`)); };
  const p = await phone({ sw: true }), at = { ...p, site: { url } };
  try {
    release(1); await seed(at, {}); await p.page.waitForFunction(() => navigator.serviceWorker.controller); await p.page.close(); release(2);
    const open = async hash => { const page = await p.context.newPage(); await page.goto(url + hash); return page; };
    let page = await open('#/settings'); await page.getByText('release 2').waitFor({ timeout: 20000 }); await page.close(); release(3);
    page = await open('#/build'); await page.getByLabel('Name').fill('Half-typed'); await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration()).waiting, null, { timeout: 20000 }); await page.waitForTimeout(800); assert.equal(await page.getByLabel('Name').inputValue(), 'Half-typed', 'nothing typed is lost');
  } finally { await p.close(); site.close(); fs.rmSync(dir, { recursive: true }); }
});
