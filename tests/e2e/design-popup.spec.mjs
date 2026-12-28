// «اعمل تصميمك» — the popup over the product page (INSTRUCTIONS section 7, P1): the store's button opens the design page in a frame,
// the close button (and Escape, and the phone's back button) closes it and gives the focus back, the file failing to load leaves the
// button a plain link, the staging banner covers nothing, Tab stays inside, and the two pages talk only to each other's own origin.
// The store is played here, with the markup the store really draws (a simple product puts the button in <div class="cart
// ibtekr-design-cart">, not in a form); nothing is installed anywhere.
import { test, expect } from '@playwright/test';
import { configOf } from '../../supabase/functions/_shared/design-doc.js';
import { existsSync, readFileSync } from 'node:fs';

const PAGE = 'https://design.ibtekr.club/', STORE = 'https://ibtekr.club', FN = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design';
const MUG = STORE + '/product/magic-mug/';
const root = new URL('../../design/', import.meta.url);
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp' };
const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('.htaccess', root), 'utf8'))[1];

// the staging copy's banner, as tools/wp-snippets/ibtekr-staging-quiet.php draws it
const BAR = `<div id="ibtekr-quiet" dir="rtl" role="status" style="position:fixed;top:0;inset-inline:0;z-index:2147483647;padding:6px 12px;background:#8e0a07;color:#fff7ef;font:700 13px/1.5 Cairo,system-ui,Tahoma,sans-serif;text-align:center;pointer-events:none">نسخة تجريبية</div>`;
const product = (bar, src = PAGE + 'js/popup.js') => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>المج السحري</title></head>
<body class="single-product postid-16">${bar ? BAR : ''}<main><h1>المج السحري</h1>
<p class="price">250</p><div class="cart ibtekr-design-cart">
<a class="button alt elementor-button ibtekr-design-button" data-ibtekr-design href="${PAGE}?product=16&amp;lang=ar">ابدأ التصميم</a></div>
<div id="sticky"><a class="button alt" data-ibtekr-design href="${PAGE}?product=16&amp;lang=ar">ابدأ التصميم</a></div>
</main><script src="${src}" data-page="${PAGE.slice(0, -1)}" defer></script></body></html>`;

async function open(page, { popup = true, bar = false, cached = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(STORE + '/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith('/product/')) return r.fulfill({ body: product(bar, cached ? STORE + '/wp-content/cache/min/1/js/popup.js' : undefined), contentType: 'text/html' });
    if (cached && u.pathname.endsWith('/popup.js')) return r.fulfill({ body: readFileSync(new URL('js/popup.js', root)), contentType: 'text/javascript' });
    return r.fulfill({ body: `<!doctype html><title>store</title><p id="here">${u.pathname}${u.search}</p>`, contentType: 'text/html' });
  });
  await page.route(PAGE + '**', (r) => {
    const p = new URL(r.request().url()).pathname, f = new URL('.' + (p === '/' ? '/index.html' : p), root);
    if (!popup && p === '/js/popup.js') return r.abort();
    return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPE[p.split('.').pop()] ?? 'text/html', headers: { 'content-security-policy': CSP, 'referrer-policy': 'no-referrer' } }) : r.fulfill({ status: 404, body: '' });
  });
  await page.route(FN, (r) => {
    const b = r.request().postDataJSON(), head = { 'access-control-allow-origin': PAGE.slice(0, -1), 'access-control-allow-headers': 'content-type' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: head });
    if (b.action === 'start') return r.fulfill({ status: 200, headers: head, json: { id: '00000000-0000-4000-8000-000000001001', no: 1001, token: 'k'.repeat(43) } });
    if (b.action === 'config') return r.fulfill({ status: 200, headers: head, json: { ...CONFIG(b.lang === 'en' ? 'en' : 'ar'), turnstile: null } });
    if (b.action === 'load') return r.fulfill({ status: 200, headers: head, json: { no: 1001, status: 'draft', locked: false, lang: 'ar', variation: null, area: { id: 'area-1', ar: 'قدّام', en: 'Front', w: 205, h: 90, shape: 'rect' }, version: 0, doc: null, photos: {}, product: { name: 'المج السحري', price: 250, image: null, url: MUG } } });
    if (b.action === 'save') return r.fulfill({ status: 200, headers: head, json: { version: (b.version || 0) + 1 } });
    if (b.action === 'confirm') return r.fulfill({ status: 200, headers: head, json: { confirmed: b.version } });
    if (b.action === 'photo_remove' || b.action === 'photo_restore') return r.fulfill({ status: 200, headers: head, json: {} });
    return r.fulfill({ status: 200, headers: head, json: { url: STORE + '/cart/?ibtekr-design=' + 'k'.repeat(43) } });
  });
  return { errors };
}

// the seed's own twelve mug templates and six fonts, through the server's configOf — the page is not given an invented configuration
const seed = (name) => JSON.parse(readFileSync(new URL('../../tools/design-seed/' + name, import.meta.url), 'utf8'));
const CONFIG = (lang) => configOf({
  rules: { warn: { hole: 'tell' } }, // the mug goes to the cart as it opens here, its photo place still empty (what stops an order is tested in design-page.spec)
  product: { id: 16, name: 'المج السحري', image_url: null, price: 250 },
  areas: [{ id: 'area-1', name_ar: 'قدّام', name_en: 'Front', w_mm: 205, h_mm: 90, clip: 'rect', locked: false, extra_price: 0, position: 0 }],
  // the seed's page files (the old templates.json was removed when the seed switched to the page's own tables, d4349a2e)
  templates: seed('templates.page.json').filter((t) => (t.products || []).includes('mug')).map((t) => ({ id: t.id, name_ar: t.ar, name_en: t.en, occasions: t.occ, bg: t.bg, artwork: t.art, artwork_over: t.over, elements: t.elements, w_mm: t.w, h_mm: t.h, size_w: t.size?.w, size_h: t.size?.h })),
  fonts: seed('fonts.json').map((f, i) => ({ slug: f.id, name_ar: f.ar, name_en: f.en, family: f.family, weight: f.weight, file_path: f.file, position: i, active: true, is_default: !!f.def })),
  occasions: seed('occasions.json').map((o, i) => ({ slug: o.id, name_ar: o.ar, name_en: o.en, starts_on: o.from, ends_on: o.to, position: i, active: true })),
  lang, shape: { name_buttons: ['المج', 'mug'] }, // as the mug's row has it
  limits: { photos: 8, maxBytes: 20971520, chars: 60, textPx: 200 },
});

/** The customer's way to the cart: the design opens on its own, «عاين المج», the sentence, «أضف للسلة». */
async function toCart(frame) {
  await expect(frame.locator('.tabs [role=tab]').first()).toBeVisible();
  await frame.getByRole('button', { name: 'عاين المج' }).click();
  await frame.locator('.pv input[type=checkbox]').check();
  await frame.getByRole('button', { name: /أضف للسلة/ }).click();
}

const BTN = '.ibtekr-design-cart [data-ibtekr-design]';
const host = (page) => page.locator('div[data-ibtekr-design-popup]');
const frame = (page) => page.frameLocator('div[data-ibtekr-design-popup] iframe');
const behind = (page) => page.evaluate(() => [...document.body.children].filter((el) => !el.hasAttribute('data-ibtekr-design-popup') && !/^(SCRIPT|STYLE)$/.test(el.tagName)).map((el) => el.inert));

test('a computer: the button opens the page over the product, the close button gives it back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await open(page);
  await page.goto(MUG);
  await page.locator('#sticky [data-ibtekr-design]').click();
  await expect(host(page)).toHaveCount(1);
  expect(page.url()).toBe(MUG); // the product page is still the page
  const src = await page.locator('div[data-ibtekr-design-popup] iframe').getAttribute('src');
  expect(src).toBe(PAGE + '?product=16&lang=ar');
  // the editor is the page now: the tabs of the prototype, and the design on its first template
  await expect(frame(page).locator('.tabs [role=tab]').first()).toBeVisible();
  await expect(frame(page).locator('.board > .m > svg')).toBeVisible();
  const box = await page.locator('div[data-ibtekr-design-popup] .box').boundingBox();
  expect(box.width).toBeLessThanOrEqual(1180); expect(box.height).toBeLessThanOrEqual(900);
  expect(await page.locator('div[data-ibtekr-design-popup] .over').getAttribute('aria-label')).toBe('ابدأ التصميم');
  await page.locator('div[data-ibtekr-design-popup] .x').click();
  await expect(host(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement === document.querySelector('#sticky [data-ibtekr-design]'))).toBe(true);
  expect(await behind(page)).toEqual([false]);
  expect(page.url()).toBe(MUG);
  expect(errors).toEqual([]);
});

test('a phone: the page is the whole screen, and the back button closes it without leaving the product', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ar-EG' });
  const page = await context.newPage();
  const { errors } = await open(page);
  await page.goto(MUG);
  await page.locator(BTN).tap();
  const box = await page.locator('div[data-ibtekr-design-popup] .box').boundingBox();
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([390, 844]);
  expect(await page.locator('div[data-ibtekr-design-popup] .x').evaluate((b) => b.getBoundingClientRect().width >= 44)).toBe(true);
  await page.goBack(); // the phone's back button
  await expect(host(page)).toHaveCount(0);
  expect(page.url()).toBe(MUG);
  expect(errors).toEqual([]);
  await context.close();
});

test('Escape closes it, and the page inside asks the store’s page to go to the cart', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 900 });
  const { errors } = await open(page);
  await page.goto(MUG);
  await page.locator(BTN).click();
  await page.keyboard.press('Escape');
  await expect(host(page)).toHaveCount(0);
  await page.locator(BTN).click();
  await toCart(frame(page));
  await page.waitForURL(STORE + '/cart/?ibtekr-design=*'); // the store's page went to the cart, not the frame
  expect(await page.locator('div[data-ibtekr-design-popup]').count()).toBe(0);
  expect(errors).toEqual([]);
});

// found on stage.ibtekr.club: WP Rocket served the file from its own copy on the store, the popup took the store for the page, and the cart
// opened inside the popup
test('the store’s own cached copy of the file still talks to the design page: the cart is the store’s page', async ({ page }) => {
  const { errors } = await open(page, { cached: true });
  await page.goto(MUG);
  await page.locator(BTN).click();
  await toCart(frame(page));
  await page.waitForURL(STORE + '/cart/?ibtekr-design=*');
  expect(await page.locator('div[data-ibtekr-design-popup]').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('Escape still closes it after a click inside the design page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await open(page);
  await page.goto(MUG);
  await page.locator(BTN).click();
  await expect(frame(page).locator('.tabs [role=tab]').first()).toBeVisible();
  await frame(page).locator('.tabs [data-tab=photo]').click(); // the keyboard is in the frame now, and nothing of ours wants Escape
  await page.keyboard.press('Escape');
  await expect(host(page)).toHaveCount(0);
  expect(page.url()).toBe(MUG);
  expect(errors).toEqual([]);
});

test('Tab stays inside the popup, the page behind is inert, and it comes back when the popup closes', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 900 });
  await open(page);
  await page.goto(MUG);
  expect(await behind(page)).toEqual([false]); // the product page is its own self before the popup
  await page.locator(BTN).click();
  await expect(host(page)).toHaveCount(1);
  expect(await behind(page)).toEqual([true]);
  // the page inside the popup is drawn before the keyboard walks it: without this the first Tab can land while the frame is still
  // empty, which is why this test used to fail in a full run and pass on its own (the frame got its content a moment later)
  await expect(page.frameLocator('div[data-ibtekr-design-popup] iframe').locator('.shell')).toBeVisible({ timeout: 15000 });
  await page.frameLocator('div[data-ibtekr-design-popup] iframe').locator('body').click();
  let escaped = false;
  for (let i = 0; i < 12 && !escaped; i++) {
    await page.keyboard.press('Tab');
    escaped = await page.evaluate(() => { const a = document.activeElement; return !!(a && a.closest && a.closest('a[href]') && !a.closest('[data-ibtekr-design-popup]')); });
  }
  expect(escaped).toBe(false);
  await page.keyboard.press('Escape');
  await expect(host(page)).toHaveCount(0);
  expect(await behind(page)).toEqual([false]);
});

test('the staging banner covers nothing: the close button is whole at 390 and 820', async ({ browser }) => {
  for (const [width, height] of [[390, 844], [820, 1180]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: width < 500, locale: 'ar-EG' });
    const page = await context.newPage();
    await open(page, { bar: true });
    await page.goto(MUG);
    await page.locator(BTN).tap();
    await expect(host(page)).toHaveCount(1);
    const bar = await page.locator('#ibtekr-quiet').boundingBox(), box = await page.locator('div[data-ibtekr-design-popup] .box').boundingBox();
    expect(Math.abs(box.y - (bar.y + bar.height))).toBeLessThanOrEqual(1); // the popup starts under the banner
    const x = await page.locator('div[data-ibtekr-design-popup] .x').boundingBox();
    const covers = x.y + x.height > bar.y && bar.y + bar.height > x.y && x.x + x.width > bar.x && bar.x + bar.width > x.x;
    expect(covers).toBe(false);
    expect(x.y >= 0 && x.y + x.height <= height && x.x >= 0 && x.x + x.width <= width).toBe(true);
    await context.close();
  }
});

test('the file that did not load leaves the button a plain link to the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { popup: false });
  await page.goto(MUG);
  await page.locator(BTN).click();
  await page.waitForURL(PAGE + '?product=16&lang=ar');
  expect(await page.locator('div[data-ibtekr-design-popup]').count()).toBe(0);
});

test('a message from anywhere but the page’s own origin is ignored', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.goto(MUG);
  await page.locator(BTN).click();
  await expect(host(page)).toHaveCount(1);
  await page.evaluate(() => {
    for (const type of ['ibtekr-design-leave', 'ibtekr-design-close']) {
      window.postMessage({ type, url: 'https://evil.example/taken' }, '*');
      window.dispatchEvent(new MessageEvent('message', { data: { type, url: 'https://evil.example/taken' }, origin: 'https://evil.example' }));
    }
  });
  await page.waitForTimeout(300);
  expect(page.url()).toBe(MUG);
  await expect(host(page)).toHaveCount(1);
});
