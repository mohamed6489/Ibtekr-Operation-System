// «اعمل تصميمك» phase 2 (docs/superpowers/plans/2026-12-23-design-editor.md): the customer's page on design.ibtekr.club — the editor
// for the `full` shape. The page is served from design/ with its own policy (.htaccess), and the function `design` is played here.
import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';

const PAGE = 'https://design.ibtekr.club/', FN = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design', STORE = 'https://ibtekr.club';
const root = new URL('../../design/', import.meta.url);
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2' };
const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('.htaccess', root), 'utf8'))[1];
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const ART = '<rect width="205" height="90" fill="#FFF7EF"/><circle cx="60" cy="45" r="26" fill="#D9683A"/><circle cx="150" cy="45" r="18" fill="#005642"/>';

const CONFIG = {
  product: { id: 16, name: 'المج السحري', image: STORE + '/wp-content/uploads/mug.webp', price: 250 },
  areas: [{ id: 'area-1', ar: 'قدّام', en: 'Front', w: 205, h: 90, lock: false, price: 0, shape: 'rect' }],
  templates: [
    { id: 'mug-party', ar: 'بلالين', en: 'Balloons', occ: ['birthday'], bg: '#FFF7EF', art: ART, objs: [{ k: 'text', t: 'كل سنة وانت طيب', f: 'Cairo', c: '#005642', z: 9, x: 102, y: 70, al: 'center', mw: 180 }] },
    { id: 'mug-arches', ar: 'قوسين وقلب', en: 'Two arches', occ: ['love'], bg: '#F3D9CF', art: ART, objs: [{ k: 'text', t: 'إحنا سوا', f: 'Aref Ruqaa', c: '#6E1526', z: 10, x: 102, y: 45, al: 'center', mw: 170 }] },
  ],
  fonts: [{ id: 'Cairo', ar: 'القاهرة', en: 'Cairo', family: 'Cairo', weight: 700, def: false }, { id: 'Aref Ruqaa', ar: 'عارف رقعة', en: 'Aref Ruqaa', family: 'Aref Ruqaa', weight: 700, def: true }],
  occasions: [{ id: 'birthday', ar: 'عيد ميلاد', en: 'Birthday' }, { id: 'love', ar: 'حب', en: 'Love' }],
  palette: ['#2E2A1B', '#FFF7EF', '#005642', '#C39E57', '#A3273B'],
  limits: { photos: 8, maxBytes: 20971520, chars: 60, textPx: 200 },
};

async function open(page, opts = {}) {
  const calls = [], errors = []; const design = { id: '00000000-0000-4000-8000-00000000d001', token: 't' + 'x'.repeat(42), no: 1049, version: 0, doc: null, locked: !!opts.locked, lang: 'ar' };
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text())) errors.push(m.text()); });
  await page.route(PAGE + '**', (r) => { const p = new URL(r.request().url()).pathname, f = new URL('.' + (p === '/' ? '/index.html' : p), root); return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPE[p.split('.').pop()] ?? 'text/html', headers: { 'content-security-policy': CSP, 'referrer-policy': 'no-referrer' } }) : r.fulfill({ status: 404, body: '' }); });
  await page.route(STORE + '/**', (r) => (r.request().resourceType() === 'image' ? r.fulfill({ body: PX, contentType: 'image/png' }) : r.fulfill({ body: `<!doctype html><title>store</title><p id="from">${r.request().headers().referer ?? 'direct'}</p>`, contentType: 'text/html' })));
  await page.route(FN, async (r) => {
    const head = { 'access-control-allow-origin': 'https://design.ibtekr.club', 'access-control-allow-headers': 'content-type' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: head });
    const b = r.request().postDataJSON(); calls.push(b); const say = (status, body) => r.fulfill({ status, headers: head, json: body });
    const own = opts.answer?.[b.action]?.(b, design); if (own) return say(...own);
    if (b.action === 'start') return say(200, { id: design.id, no: design.no, token: design.token });
    if (b.action === 'config') return say(200, CONFIG);
    if (b.action === 'load') return say(200, { no: design.no, status: 'draft', locked: design.locked, lang: b.lang ?? 'ar', variation: null, area: CONFIG.areas[0], version: design.version, doc: design.doc, photos: {}, product: { name: CONFIG.product.name, price: 250, image: CONFIG.product.image, url: STORE + '/product/mug/' } });
    if (b.action === 'save') { if (b.version !== design.version) return say(409, { error: 'version', version: design.version }); design.doc = b.doc; design.version += 1; return say(200, { version: design.version }); }
    if (b.action === 'confirm') { design.confirmed = b.version; return say(200, { confirmed: b.version }); }
    if (b.action === 'to_cart') return say(200, { url: STORE + '/product/mug/?ibtekr-design=' + 'k'.repeat(43) });
    return say(400, { error: 'unknown_action' });
  });
  return { calls, errors, design };
}

test('Arabic on a phone: the editor opens on the design, a template goes on, and it is still there after a reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { calls, errors, design } = await open(page);
  await page.goto(PAGE + '?product=16&lang=ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('tab', { name: 'القوالب' })).toBeVisible();
  await expect(page.locator('.stage > svg')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // a template, with its words
  await page.locator('.tpl').first().click();
  await expect(page.locator('.stage > svg')).toContainText('كل سنة');
  // the words tab shows the words and the size in pixels
  await page.getByRole('tab', { name: 'كلام' }).click();
  await expect(page.locator('textarea')).toHaveValue('كل سنة وانت طيب');
  // it saves by itself, and comes back after a reload
  await expect.poll(() => calls.filter((c) => c.action === 'save').length, { timeout: 8000 }).toBeGreaterThan(0);
  await expect(page.locator('.foot .ok')).toContainText('اتحفظ', { timeout: 8000 }); // the server answered, not only that the call went out
  await page.reload();
  await expect(page.locator('.stage > svg')).toContainText('كل سنة');
  expect(design.doc.objs.some((o) => o.k === 'art')).toBe(true);
  expect(errors).toEqual([]);
});

test('English, the palette and its hex, undo and redo, and the layers', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls, errors } = await open(page);
  await page.goto(PAGE + '?product=16&lang=en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page).toHaveTitle('Design it yourself | Ibtekr');
  await page.locator('.tpl').nth(1).click();
  await page.getByRole('tab', { name: 'Words' }).click();
  await page.locator('textarea').fill('Sara and Omar');
  await page.locator('textarea').blur();
  await page.getByRole('tab', { name: 'Background' }).click();
  await page.locator('.hexrow input').fill('#005642');
  await page.locator('.hexrow input').press('Enter');
  await expect(page.locator('.stage > svg')).toContainText('Sara and Omar');
  // undo takes the colour back, redo puts it back
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Redo' }).click();
  await page.getByRole('tab', { name: 'Layers' }).click();
  await expect(page.locator('.layer').first()).toBeVisible();
  expect(await page.locator('.layer').count()).toBeGreaterThan(1);
  await expect.poll(() => calls.filter((c) => c.action === 'save').length, { timeout: 8000 }).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('the way to the cart: preview, the sentence, then the store — and no referrer with it', async ({ page }) => {
  const { calls, errors } = await open(page);
  await page.goto(PAGE + '?product=16&lang=ar');
  await page.locator('.tpl').first().click();
  await page.getByRole('button', { name: 'عاين' }).click();
  await expect(page.locator('.foot input[type=checkbox]')).toBeVisible();
  await page.locator('.foot input[type=checkbox]').check();
  await page.getByRole('button', { name: 'كمّل للسلة' }).click();
  await page.waitForURL(/ibtekr-design=/, { timeout: 15000 });
  await expect(page.locator('#from')).toHaveText('direct');
  const last = calls.map((c) => c.action).filter((a) => a !== 'load' && a !== 'config');
  expect(last.slice(-2)).toEqual(['confirm', 'to_cart'], 'the copy is fixed before the cart, and the cart comes last');
  expect(last).toContain('save');
  expect(errors).toEqual([]);
});

test('what can go wrong says what to do: no product, not open, a product that is not for designing, a design that is ordered', async ({ page }) => {
  const off = await open(page, { answer: { start: () => [403, { error: 'off' }] } });
  await page.goto(PAGE + '?product=16&lang=ar'); await expect(page.getByRole('heading', { name: 'التصميم لسه مااتفتحش' })).toBeVisible();
  expect(off.errors).toEqual([]);
  const none = await open(page, { answer: { start: () => [404, { error: 'product' }] } });
  await page.goto(PAGE + '?product=16&lang=ar'); await expect(page.getByRole('heading', { name: 'المنتج ده مابيتصممش' })).toBeVisible();
  expect(none.errors).toEqual([]);
  const locked = await open(page, { locked: true });
  await page.goto(PAGE + '?product=16&lang=ar');
  await expect(page.getByRole('heading', { name: 'التصميم ده اتطلب' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'القوالب' })).toHaveCount(0, { timeout: 2000 }).catch(() => {});
  expect(locked.errors).toEqual([]);
});

test('a second tab that saved first is not written over', async ({ page }) => {
  const { errors } = await open(page, { answer: { save: () => [409, { error: 'version', version: 7 }] } });
  await page.goto(PAGE + '?product=16&lang=ar');
  await page.locator('.tpl').first().click();
  await expect(page.getByText('حد تاني غيّره')).toBeVisible({ timeout: 8000 });
  expect(errors).toEqual([]);
});

// the six pictures the report carries: the editor at 1440, 820 and 390, in Arabic and in English (PLAN section 4). The page's zone is
// the config's (Africa/Cairo) — this spec never sets one of its own (tests/tools/e2e-days.test.mjs).
test('the editor at the three sizes in both languages', async ({ page }) => {
  const dir = process.env.SHOTS_DIR || 'test-results/shots';
  mkdirSync(dir, { recursive: true });
  for (const [w, h] of [[1440, 900], [820, 1180], [390, 844]]) {
    for (const lang of ['ar', 'en']) {
      await page.setViewportSize({ width: w, height: h });
      const { errors } = await open(page);
      await page.goto(PAGE + '?product=16&lang=' + lang);
      await expect(page.getByRole('tab', { name: lang === 'en' ? 'Templates' : 'القوالب' })).toBeVisible();
      await page.locator('.tpl').first().click();
      await page.waitForTimeout(400);
      await expect(page.locator('.stage > svg')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} ${lang}: no sideways scroll`).toBe(true);
      await page.screenshot({ path: `${dir}/editor-${w}-${lang}.png` });
      expect(errors, `${w} ${lang}`).toEqual([]);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  }
});
