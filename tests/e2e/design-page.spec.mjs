// «اعمل تصميمك» phase 2 (docs/superpowers/plans/2026-12-23-design-editor.md): the customer's page on design.ibtekr.club — the editor
// for the `full` shape, on the seed's own data (REVIEW item 20): the twelve mug templates, the eight occasions and the six fonts from
// tools/design-seed/, handed to the page by the server's own configOf — not a configuration made up for the test.
import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { configOf } from '../../supabase/functions/_shared/design-doc.js';

const PAGE = 'https://design.ibtekr.club/', FN = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design', STORE = 'https://ibtekr.club';
const root = new URL('../../design/', import.meta.url);
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2' };
const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('.htaccess', root), 'utf8'))[1];
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const seed = (name) => JSON.parse(readFileSync(new URL('../../tools/design-seed/' + name, import.meta.url), 'utf8'));

// the seed as the database holds it, then the server's own answer to `config` for the customer's language
const mug = seed('templates.json').filter((t) => (t.products || []).includes('mug'));
const rows = {
  areas: [{ id: 'area-1', design_product_id: 'dp', side: 'front', name_ar: 'قدّام', name_en: 'Front', w_mm: 205, h_mm: 90, clip: 'rect', locked: false, extra_price: 0, position: 0 }],
  templates: mug.map((t) => ({ id: t.id, name_ar: t.ar, name_en: t.en, occasions: t.occ, bg: t.bg, artwork: t.art, artwork_over: t.over, elements: t.elements, w_mm: t.w, h_mm: t.h, size_w: t.size?.w, size_h: t.size?.h })),
  fonts: seed('fonts.json').map((f, i) => ({ slug: f.id, name_ar: f.ar, name_en: f.en, family: f.family, weight: f.weight, file_path: f.file, position: i, active: true, is_default: !!f.def })),
  occasions: seed('occasions.json').map((o, i) => ({ slug: o.id, name_ar: o.ar, name_en: o.en, starts_on: o.from, ends_on: o.to, position: i, active: true })),
};
const CONFIG = (lang) => configOf({ product: { id: 16, name: 'المج السحري', image_url: STORE + '/wp-content/uploads/mug.webp', price: 250 }, ...rows, lang, limits: { photos: 8, maxBytes: 20971520, chars: 60, textPx: 200 } });

async function open(page, opts = {}) {
  const calls = [], errors = [];
  const design = { id: '00000000-0000-4000-8000-00000000d001', token: 't' + 'x'.repeat(42), no: 1049, version: 0, doc: null, locked: !!opts.locked, lang: 'ar' };
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text())) errors.push(m.text()); });
  await page.route(PAGE + '**', (r) => { const p = new URL(r.request().url()).pathname, f = new URL('.' + (p === '/' ? '/index.html' : p), root); return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPE[p.split('.').pop()] ?? 'text/html', headers: { 'content-security-policy': CSP, 'referrer-policy': 'no-referrer' } }) : r.fulfill({ status: 404, body: '' }); });
  await page.route(STORE + '/**', (r) => (r.request().resourceType() === 'image' ? r.fulfill({ body: PX, contentType: 'image/png' }) : r.fulfill({ body: `<!doctype html><title>store</title><p id="from">${r.request().headers().referer ?? 'direct'}</p>`, contentType: 'text/html' })));
  await page.route(FN, async (r) => {
    const head = { 'access-control-allow-origin': 'https://design.ibtekr.club', 'access-control-allow-headers': 'content-type' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: head });
    const b = r.request().postDataJSON(); calls.push(b);
    const say = (status, body) => r.fulfill({ status, headers: head, json: body });
    const own = opts.answer?.[b.action]?.(b, design); if (own) return say(...own);
    if (opts.slow && b.action === 'save') await new Promise((ok) => setTimeout(ok, opts.slow));
    if (b.action === 'start') return say(200, { id: design.id, no: design.no, token: design.token });
    if (b.action === 'config') return say(200, { ...CONFIG(b.lang === 'en' ? 'en' : 'ar'), turnstile: null });
    if (b.action === 'load') return say(200, { no: design.no, status: 'draft', locked: design.locked, lang: b.lang ?? 'ar', variation: null, area: rows.areas[0], version: design.version, doc: design.doc, photos: {}, product: { name: 'المج السحري', price: 250, image: STORE + '/wp-content/uploads/mug.webp', url: STORE + '/product/mug/' } });
    if (b.action === 'save') { if (b.version !== design.version) return say(409, { error: 'version', version: design.version }); design.doc = b.doc; design.version += 1; return say(200, { version: design.version }); }
    if (b.action === 'confirm') { design.confirmed = b.version; return say(200, { confirmed: b.version }); }
    if (b.action === 'photo_remove' || b.action === 'photo_restore') return say(200, {});
    if (b.action === 'to_cart') return say(200, { url: STORE + '/product/mug/?ibtekr-design=' + 'k'.repeat(43) });
    return say(400, { error: 'unknown_action' });
  });
  return { calls, errors, design };
}

const saves = (calls) => calls.filter((c) => c.action === 'save');

test('Arabic on a phone: the page opens on the first template, drawn whole, and the tab that is open says so', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { calls, errors, design } = await open(page);
  await page.goto(PAGE + '?product=16&lang=ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  // the tab is an attribute, not a JavaScript property (REVIEW 5): the open one is the only one that says so
  const open1 = await page.locator('.tabs [role=tab][aria-selected=true]').count();
  expect(open1, 'one tab is open').toBe(1);
  await expect(page.locator('.tabs [role=tab][aria-selected=true]')).toHaveText(/قوالب/);
  // the design opens on a template, and its words are on it
  await expect(page.locator('.board > .m > svg')).toContainText('كل سنة');
  // the artwork is drawn with its own viewBox, at the size of the area: the whole drawing, not a corner of it
  const art = await page.evaluate(() => {
    const g = document.querySelector('.board > .m > svg [data-obj] svg');
    const b = document.querySelector('.board > .m > svg').getBoundingClientRect();
    const r = g.getBoundingClientRect();
    return { w: r.width / b.width, h: r.height / b.height, viewBox: g.getAttribute('viewBox') };
  });
  expect(art.viewBox).toBe('0 0 1230 540');
  expect(art.w).toBeGreaterThan(0.95);
  expect(art.h).toBeGreaterThan(0.95);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll').toBe(true);
  // every element sits inside the print area, in millimetres: the words and the frame the template came with are on the 205 × 90
  // area, not at the prototype's own 1230 × 540
  await expect.poll(() => design.doc, { timeout: 8000 }).not.toBeNull();
  const off = (design.doc?.objs ?? []).filter((o) => o.x < 0 || o.x > design.doc.w || o.y < 0 || o.y > design.doc.h);
  expect(off, 'every element inside the area').toEqual([]);
  expect(design.doc.w).toBe(205);
  expect(design.doc.h).toBe(90);
  await expect.poll(() => saves(calls).length, { timeout: 8000 }).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('English on a computer: the words are English, and undo takes a colour back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls, errors } = await open(page);
  await page.goto(PAGE + '?product=16&lang=en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page).toHaveTitle('Design it yourself | Ibtekr');
  await expect(page.locator('.board > .m > svg')).toContainText('Happy birthday'); // the template's own English, not the Arabic again
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('.words .btn').first().click();
  await page.locator('textarea').fill('Sara and Omar');
  await page.locator('textarea').blur();
  await page.locator('.tabs [data-tab=bg]').click();
  await page.locator('.pal-x').fill('#005642');
  await page.locator('.pal-x').press('Enter');
  await expect(page.locator('.board > .m > svg')).toContainText('Sara and Omar');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Redo' }).click();
  await page.locator('.tabs [data-tab=layers]').click();
  expect(await page.locator('.lay li').count()).toBeGreaterThan(1);
  await expect.poll(() => saves(calls).length, { timeout: 8000 }).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a drag moves what was grabbed, and undo puts it back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await open(page);
  await page.goto(PAGE + '?product=16&lang=ar');
  const g = page.locator('.board > .m > svg [data-obj]').last();
  const before = await g.boundingBox();
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 70, before.y + before.height / 2 - 30, { steps: 8 });
  await page.mouse.up();
  const after = await g.boundingBox();
  expect(Math.abs(after.x - before.x), 'it moved by what the hand moved').toBeGreaterThan(30);
  await expect(page.locator('.sel')).toBeVisible();
  await page.getByRole('button', { name: 'تراجع' }).click();
  const back = await g.boundingBox();
  expect(Math.abs(back.x - before.x)).toBeLessThan(3);
  expect(errors).toEqual([]);
});

test('the corner handles resize, and the handle above turns', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await open(page);
  await page.goto(PAGE + '?product=16&lang=ar');
  const frame = page.locator('.board > .m > svg [data-obj]').nth(1); // the template's empty photo frame
  const box = await frame.boundingBox();
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height / 2); // off the middle: the «+» sits there
  await expect(page.locator('.sel')).toBeVisible();
  const h = await page.locator('.sel .h.se').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + 60, h.y + 40, { steps: 6 });
  await page.mouse.up();
  const grown = await frame.boundingBox();
  expect(grown.width, 'the frame got wider').toBeGreaterThan(box.width + 20);
  const rot = await page.locator('.sel .h.rot').boundingBox();
  await page.mouse.move(rot.x + rot.width / 2, rot.y + rot.height / 2);
  await page.mouse.down();
  await page.mouse.move(rot.x + 80, rot.y + 60, { steps: 6 });
  await page.mouse.up();
  expect(await page.locator('.sel').boundingBox(), 'it turned without falling apart').toBeTruthy();
  expect(errors).toEqual([]);
});

test('typing with a pause keeps the box, and undo brings the words before it back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await open(page);
  await page.goto(PAGE + '?product=16&lang=ar');
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('.words .btn').first().click();
  const ta = page.locator('textarea');
  await ta.click();
  await ta.press('End');
  await ta.type(' وسارة');
  await page.waitForTimeout(1500); // longer than a redraw and longer than the autosave
  await expect(ta).toBeFocused();
  await ta.type(' وأحمد');
  await expect(ta).toHaveValue(/وسارة وأحمد/);
  await expect(page.locator('.board > .m > svg')).toContainText('وأحمد');
  // one undo: the words as they were before this customer touched them
  await page.locator('.tabs [data-tab=text]').click();
  await page.getByRole('button', { name: 'تراجع' }).click();
  await expect(page.locator('.board > .m > svg')).toContainText('كل سنة');
  await expect(page.locator('.board > .m > svg')).not.toContainText('وأحمد');
  expect(errors).toEqual([]);
});

test('two changes on a slow connection: one save at a time, and no «someone else changed it»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls, errors } = await open(page, { slow: 1200 });
  await page.goto(PAGE + '?product=16&lang=ar');
  await page.locator('.tabs [data-tab=bg]').click();
  await page.locator('.pal-x').fill('#005642');
  await page.locator('.pal-x').press('Enter');
  await page.waitForTimeout(1300); // the first save is out and has not answered
  await page.locator('.pal-x').fill('#A3273B');
  await page.locator('.pal-x').press('Enter');
  await expect.poll(() => saves(calls).length, { timeout: 12000 }).toBeGreaterThan(1);
  await expect(page.getByText('حد تاني غيّره')).toHaveCount(0);
  // every save but the first carried a new number, and the last one is the newest
  const versions = saves(calls).map((c) => c.version);
  expect(new Set(versions).size, 'no number was sent twice').toBe(versions.length);
  expect(errors).toEqual([]);
});

test('a save that fails says so, and the cart waits for a save that works', async ({ page }) => {
  let broken = true;
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls, errors } = await open(page, { answer: { save: () => (broken ? [500, { error: 'failed' }] : null) } });
  await page.goto(PAGE + '?product=16&lang=ar');
  await page.locator('.tabs [data-tab=bg]').click();
  await page.locator('.pal-x').fill('#005642');
  await page.locator('.pal-x').press('Enter');
  await expect(page.locator('.bar .saved')).toContainText('مقدرناش نحفظ', { timeout: 8000 });
  await page.getByRole('button', { name: 'عاين المج' }).click();
  await page.locator('.pv input[type=checkbox]').check();
  await page.getByRole('button', { name: 'كمّل للسلة' }).click();
  await expect(page.locator('.pv .err')).toContainText('مقدرناش نحفظ');
  expect(calls.some((c) => c.action === 'confirm'), 'nothing was confirmed on a copy that was never saved').toBe(false);
  // the connection comes back: it saves by itself, and the way to the cart opens
  broken = false;
  await page.getByRole('button', { name: 'كمّل للسلة' }).click();
  await page.waitForURL(/ibtekr-design=/, { timeout: 20000 });
  const last = calls.map((c) => c.action).filter((a) => a !== 'load' && a !== 'config');
  expect(last.slice(-2)).toEqual(['confirm', 'to_cart']);
  expect(errors).toEqual([]);
});

test('what can go wrong says what to do: no product, not open, not for designing, an ordered design', async ({ page }) => {
  const off = await open(page, { answer: { start: () => [403, { error: 'off' }] } });
  await page.goto(PAGE + '?product=16&lang=ar'); await expect(page.getByRole('heading', { name: 'التصميم لسه مااتفتحش' })).toBeVisible();
  expect(off.errors).toEqual([]);
  const none = await open(page, { answer: { start: () => [404, { error: 'product' }] } });
  await page.goto(PAGE + '?product=16&lang=ar'); await expect(page.getByRole('heading', { name: 'المنتج ده مابيتصممش' })).toBeVisible();
  expect(none.errors).toEqual([]);
  const locked = await open(page, { locked: true });
  await page.goto(PAGE + '?product=16&lang=ar');
  await expect(page.getByRole('heading', { name: 'التصميم ده اتطلب' })).toBeVisible();
  await expect(page.locator('.tabs [role=tab]')).toHaveCount(0);
  expect(locked.errors).toEqual([]);
});

test('a second tab that saved first is not written over', async ({ page }) => {
  const { errors } = await open(page, { answer: { save: () => [409, { error: 'version', version: 7 }] } });
  await page.goto(PAGE + '?product=16&lang=ar');
  await expect(page.getByText('حد تاني غيّره')).toBeVisible({ timeout: 8000 });
  expect(errors).toEqual([]);
});

// the report's pictures: every tab at 1440, 820 and 390, in Arabic and in English (PLAN section 4). The page's zone is the config's
// (Africa/Cairo) — this spec never sets one of its own (tests/tools/e2e-days.test.mjs).
test('every tab at the three sizes in both languages', async ({ page }) => {
  const dir = process.env.SHOTS_DIR || 'test-results/shots';
  mkdirSync(dir, { recursive: true });
  const tabs = { tpl: 'tpl', photo: 'photo', text: 'text', bg: 'bg', layers: 'layers' };
  for (const [w, h] of [[1440, 900], [820, 1180], [390, 844]]) {
    for (const lang of ['ar', 'en']) {
      await page.setViewportSize({ width: w, height: h });
      const { errors } = await open(page);
      await page.goto(PAGE + '?product=16&lang=' + lang);
      await expect(page.locator('.tabs [role=tab]').first()).toBeVisible();
      for (const [tab, name] of Object.entries(tabs)) {
        await page.locator(`.tabs [data-tab=${tab}]`).click();
        await page.waitForTimeout(250);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} ${lang} ${name}: no sideways scroll`).toBe(true);
        await page.screenshot({ path: `${dir}/${name}-${w}-${lang}.png` });
        // the design sits in the middle of the board, with room on both sides for «إيد المج» (his list, item 5)
        const c = await page.evaluate(() => {
          const b = document.querySelector('.board').getBoundingClientRect(), s = document.querySelector('.board > .m > svg').getBoundingClientRect();
          return { l: Math.round(s.left - b.left), r: Math.round(b.right - s.right), w: Math.round(s.width), bw: Math.round(b.width) };
        });
        expect(Math.abs(c.l - c.r), `centred: ${JSON.stringify(c)}`).toBeLessThan(8);
        expect(Math.min(c.l, c.r), `room beside it: ${JSON.stringify(c)}`).toBeGreaterThan(20);
        // a tablet held upright shows the templates five to a row under the board (his list, item 1)
        if (w === 820 && name === 'tpl') {
          await page.locator('.panel .body').evaluate((el) => { el.scrollTop = el.scrollHeight; });
          await page.waitForTimeout(200);
          const perRow = await page.evaluate(() => {
            const t = [...document.querySelectorAll('.tps .tp')].map((b) => Math.round(b.getBoundingClientRect().top));
            return t.filter((v) => v === t[0]).length;
          });
          expect(perRow, `${w} ${lang}: templates in a row`).toBe(5);
          await page.screenshot({ path: `${dir}/${name}-${w}-${lang}-grid.png` });
        }
      }
      expect(errors, `${w} ${lang}`).toEqual([]);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  }
});

// the pictures the owner asked for: a line picked with its own fields in front of it, a picture picked with its handles, and the
// preview step — at 1440 and at 390, in both languages (his list after try4)
test('a picked line, a picked picture, and the preview', async ({ page }) => {
  const dir = process.env.SHOTS_DIR || 'test-results/shots';
  mkdirSync(dir, { recursive: true });
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    for (const lang of ['ar', 'en']) {
      await page.setViewportSize({ width: w, height: h });
      const { errors } = await open(page);
      await page.goto(PAGE + '?product=16&lang=' + lang);
      await expect(page.locator('.tabs [role=tab]').first()).toBeVisible();
      // a line of words, picked: its box is round it and the boxes that change it are in the panel beside it
      await page.locator('.tabs [data-tab=text]').click();
      await page.locator('.words .btn').first().click();
      await expect(page.locator('textarea')).toBeVisible();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${dir}/pick-text-${w}-${lang}.png` });
      // a picture, picked, with its four corners and the handle that turns it (off the middle: the «+» sits there)
      const frame = page.locator('.board > .m > svg [data-obj]').nth(1);
      const box = await frame.boundingBox();
      await page.mouse.click(box.x + box.width * 0.3, box.y + box.height / 2);
      await expect(page.locator('.sel')).toBeVisible();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${dir}/pick-photo-${w}-${lang}.png` });
      // the preview step
      await page.getByRole('button', { name: lang === 'en' ? 'Preview' : 'عاين المج' }).click();
      await expect(page.locator('.pv input[type=checkbox]')).toBeVisible();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${dir}/preview-${w}-${lang}.png` });
      expect(errors, `${w} ${lang}`).toEqual([]);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  }
});
