// Pictures of the live site the new one is compared with (package storefront-0, output 2 —
// docs/superpowers/plans/2026-12-28-storefront-0.md): each screen in Arabic and English at 390, 820 and 1440.
//
//   node tools/storefront/shots.mjs --out docs/storefront/old-site [--only home,product] [--base https://…]
//
// Two pictures a screen: `<screen>-<lang>-<width>.webp` is what opens first (at twice the pixels), `…-full.webp` the whole
// page. Opens pages only. A cart, the checkout and the thank-you page need something written to WooCommerce first
// (pages.mjs `needs`); without it the cart is taken empty and the other two are listed as missing. Requests to the ad and
// analytics hosts are blocked, so a picture is not counted as a visit.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { SITE, gridOf, isTracker, matrix } from './pages.mjs';

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const out = arg('out'), only = (arg('only', '') || '').split(',').filter(Boolean), base = arg('base', SITE);
if (!out) { console.error('shots: --out <folder> is required'); process.exit(2); }
mkdirSync(out, { recursive: true });
const FULL_MAX = 16000; // WebP stops at 16,383 pixels a side
const sandboxChromium = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(sandboxChromium) ? { executablePath: sandboxChromium } : {});

/** PNG bytes → WebP, drawn in a blank page (no image library needed). */
async function webp(png, quality) {
  const page = await browser.newPage();
  try {
    const b64 = await page.evaluate(async ([data, q]) => {
      const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
      const c = new OffscreenCanvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0);
      const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer());
      let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768));
      return btoa(s);
    }, [png.toString('base64'), quality]);
    return Buffer.from(b64, 'base64');
  } finally { await page.close(); }
}

async function take(m) {
  const phone = m.width < 1024;
  const ctx = await browser.newContext({ viewport: { width: m.width, height: m.height }, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce', locale: m.lang === 'ar' ? 'ar-EG' : 'en-US', timezoneId: 'Africa/Cairo' });
  await ctx.route('**/*', (r) => (isTracker(r.request().url()) ? r.abort() : r.continue()));
  const page = await ctx.newPage();
  try {
    const url = m.url.replace(SITE, base), res = await page.goto(url, { waitUntil: 'load', timeout: 90000 });
    if (new URL(page.url()).pathname !== new URL(url).pathname) return { ...m, missing: `sends to ${new URL(page.url()).pathname}` };
    // the site draws its sliders and late pictures only after a visitor moves: walk down the page as a reader would (it grows on
    // the way), wait for its pictures, then come back up
    await page.mouse.move(120, 300);
    await page.evaluate(async () => {
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      for (let y = 0; y < Math.min(document.documentElement.scrollHeight, 30000); y += innerHeight * 0.6) { scrollTo(0, y); await wait(350); }
      // a picture still waits while it is not loaded, or while the site's late loader keeps its empty stand-in in its place
      // (only what a reader can see: a slide further along a slider loads when it is reached)
      const waits = (i) => { const r = i.getBoundingClientRect(); return i.getClientRects().length && r.right > 0 && r.left < innerWidth && (!i.complete || (i.currentSrc.startsWith('data:image/svg') && i.dataset.lazySrc)); };
      const end = Date.now() + 12000; while (Date.now() < end && [...document.images].some(waits)) await wait(300);
      scrollTo(0, 0);
    });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const top = await webp(await page.screenshot({ animations: 'disabled' }), 0.72);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    // the whole page once more at one pixel a point: without the bars that float over it, and with what waits for the reader shown
    await page.addStyleTag({ content: '.wd-toolbar,.scrollToTop,.wd-sticky-btn,.woodmart-sticky-btn,[class*="whatsapp"]{display:none!important} *{content-visibility:visible!important} .elementor-invisible{visibility:visible!important} [class*="wd-animation"],.wd-animation{opacity:1!important;transform:none!important}' });
    await page.waitForTimeout(800);
    // taken twice, the second one kept: the page is laid out again for a whole-page picture and some of its pictures switch to
    // another size of the file then, which the first one would catch while it is still empty
    const whole = () => page.screenshot({ fullPage: true, scale: 'css', animations: 'disabled', clip: { x: 0, y: 0, width: m.width, height: Math.min(height, FULL_MAX) } });
    await whole(); await page.evaluate(() => Promise.race([Promise.all([...document.images].filter((i) => i.getClientRects().length).map((i) => i.decode().catch(() => {}))), new Promise((ok) => setTimeout(ok, 6000))]));
    const full = await webp(await whole(), 0.6);
    const names = [m.file, m.file.replace('.webp', '-full.webp')];
    writeFileSync(join(out, names[0]), top); writeFileSync(join(out, names[1]), full);
    return { screen: m.screen, lang: m.lang, width: m.width, url, status: res?.status() ?? null, page_height: height, ...(m.needs === 'cart' ? { empty_cart: true } : {}), files: names.map((f, i) => ({ file: f, bytes: [top, full][i].length, sha256: createHash('sha256').update([top, full][i]).digest('hex') })) };
  } finally { await ctx.close(); }
}

const todo = matrix().filter((m) => (only.length ? only.includes(m.screen) : m.needs !== 'order' && m.screen !== 'checkout'));
const rows = [], queue = [...todo];
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let m = queue.shift(); m; m = queue.shift()) {
    const r = await take(m).catch((e) => ({ screen: m.screen, lang: m.lang, width: m.width, missing: String(e.message).split('\n')[0] }));
    rows.push(r); console.log(`${m.file} ${r.missing ? 'MISSING — ' + r.missing : r.files.map((f) => Math.round(f.bytes / 1024) + ' KB').join(' + ')}`);
  }
}));
await browser.close();
const list = join(out, 'shots.json'), before = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')).shots : [];
const key = (r) => `${r.screen}-${r.lang}-${r.width}`, all = new Map([...before, ...rows.map(({ name, height, needs, file, ...r }) => r)].map((r) => [key(r), r]));
const wanted = matrix().map((m) => key({ screen: m.screen, lang: m.lang, width: m.width }));
const shots = wanted.map((k) => all.get(k)).filter((r) => r && !r.missing);
const missing = wanted.filter((k) => !shots.some((r) => key(r) === k));
writeFileSync(list, JSON.stringify({ taken: new Date().toISOString().slice(0, 10), site: base, wanted: wanted.length, have: shots.length, missing, shots }, null, 1) + '\n');
writeFileSync(join(out, 'README.md'), gridOf(shots, { base, day: new Date().toISOString().slice(0, 10), missing: missing.length }));
console.log(`${shots.length} / ${wanted.length} screens`);
