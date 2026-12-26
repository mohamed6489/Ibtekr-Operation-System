// «اعمل تصميمك» — the popup over the product page (INSTRUCTIONS section 7, P1): the store's button opens the design page in a frame,
// the close button (and Escape, and the phone's back button) closes it and gives the focus back, the file failing to load leaves the
// button a plain link, the staging banner covers nothing, Tab stays inside, and the two pages talk only to each other's own origin.
// The store is played here, with the markup the store really draws (a simple product puts the button in <div class="cart
// ibtekr-design-cart">, not in a form); nothing is installed anywhere.
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

const PAGE = 'https://design.ibtekr.club/', STORE = 'https://ibtekr.club', FN = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design';
const MUG = STORE + '/product/magic-mug/';
const root = new URL('../../design/', import.meta.url);
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2' };
const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('.htaccess', root), 'utf8'))[1];

// the staging copy's banner, as tools/wp-snippets/ibtekr-staging-quiet.php draws it
const BAR = `<div id="ibtekr-quiet" dir="rtl" role="status" style="position:fixed;top:0;inset-inline:0;z-index:2147483647;padding:6px 12px;background:#8e0a07;color:#fff7ef;font:700 13px/1.5 Cairo,system-ui,Tahoma,sans-serif;text-align:center;pointer-events:none">نسخة تجريبية</div>`;
const product = (bar) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>المج السحري</title></head>
<body class="single-product postid-16">${bar ? BAR : ''}<main><h1>المج السحري</h1>
<p class="price">250</p><div class="cart ibtekr-design-cart">
<a class="button alt ibtekr-design-button" data-ibtekr-design href="${PAGE}?product=16&amp;lang=ar">ابدأ التصميم</a></div>
<div id="sticky"><a class="button alt" data-ibtekr-design href="${PAGE}?product=16&amp;lang=ar">ابدأ التصميم</a></div>
</main><script src="${PAGE}js/popup.js" defer></script></body></html>`;

async function open(page, { popup = true, bar = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(STORE + '/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith('/product/')) return r.fulfill({ body: product(bar), contentType: 'text/html' });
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
    if (b.action === 'load') return r.fulfill({ status: 200, headers: head, json: { no: 1001, status: 'draft', locked: false, lang: 'ar', variation: null, product: { name: 'المج السحري', price: 250, image: null, url: MUG } } });
    return r.fulfill({ status: 200, headers: head, json: { url: STORE + '/cart/?ibtekr-design=' + 'k'.repeat(43) } });
  });
  return { errors };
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
  await expect(frame(page).getByRole('heading', { name: 'اعمل تصميمك' })).toBeVisible();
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
  await frame(page).getByRole('button', { name: 'اعمل تصميم تجريبي' }).click();
  await frame(page).getByRole('button', { name: 'أضف للسلة' }).click();
  await page.waitForURL(STORE + '/cart/?ibtekr-design=*'); // the store's page went to the cart, not the frame
  expect(await page.locator('div[data-ibtekr-design-popup]').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('Escape still closes it after a click inside the design page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await open(page);
  await page.goto(MUG);
  await page.locator(BTN).click();
  await frame(page).getByRole('button', { name: 'اعمل تصميم تجريبي' }).click(); // the keyboard is in the frame now
  await frame(page).getByRole('button', { name: 'أضف للسلة' }).waitFor();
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
