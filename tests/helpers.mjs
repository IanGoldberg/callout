import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { serve } from '../tools/serve.mjs';
const exe = process.env.CHROME || ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/usr/bin/google-chrome'].find(f => fs.existsSync(f));
/** A phone-sized browser on a local copy of the site. */
export async function phone(opts = {}) {
  const site = await serve();
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(opts.args || [])] });
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['microphone', 'clipboard-read', 'clipboard-write'], serviceWorkers: opts.sw ? 'allow' : 'block', ...opts.context });
  const page = await context.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return { site, browser, context, page, errors, close: async () => { await browser.close(); site.close(); } };
}
