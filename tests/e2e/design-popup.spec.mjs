// «اعمل تصميمك» — the popup over the product page (INSTRUCTIONS section 7, P1): the store's button opens the design page in a frame,
// the close button (and Escape, and the phone's back button) closes it and gives the focus back, the file failing to load leaves the
// button a plain link, and the two pages talk only to each other's own origin. The store is played here; nothing is installed anywhere.
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

const PAGE = 'https://design.ibtekr.club/', STORE = 'https://ibtekr.club', FN = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design';
const MUG = STORE + '/product/magic-mug/';
const root = new URL('../../design/', import.meta.url);
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2' };
const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('.htaccess', root), 'utf8'))[1];

const product = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>المج السحري</title></head>
<body class="single-product postid-16"><main><h1>المج السحري</h1>
<form class="cart"><div class="quantity"><input type="number" value="1"></div>
<a class="button alt ibtekr-design-button" data-ibtekr-design href="${PAGE}?product=16&amp;lang=ar">ابدأ التصميم</a></form>
<div id="sticky"><a class="button alt" data-ibtekr-design href="${PAGE}?product=16&amp;lang=ar">ابدأ التصميم</a></div>
</main><script src="${PAGE}js/popup.js" defer></script></body></html>`;

async function open(page, { popup = true } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(STORE + '/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith('/product/')) return r.fulfill({ body: product, contentType: 'text/html' });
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

const frame = (page) => page.frameLocator('div[data-ibtekr-design-popup] iframe');

test('a computer: the button opens the page over the product, the close button gives it back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await open(page);
  await page.goto(MUG);
  const button = page.locator('#sticky [data-ibtekr-design]');
  await button.click();
  await expect(page.locator('div[data-ibtekr-design-popup]')).toHaveCount(1);
  expect(page.url()).toBe(MUG); // the product page is still the page
  const src = await page.locator('div[data-ibtekr-design-popup] iframe').getAttribute('src');
  expect(src).toBe(PAGE + '?product=16&lang=ar');
  await expect(frame(page).getByRole('heading', { name: 'اعمل تصميمك' })).toBeVisible();
  const box = await page.locator('div[data-ibtekr-design-popup] .box').boundingBox();
  expect(box.width).toBeLessThanOrEqual(1180); expect(box.height).toBeLessThanOrEqual(900);
  await page.locator('div[data-ibtekr-design-popup] .x').click();
  await expect(page.locator('div[data-ibtekr-design-popup]')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement === document.querySelector('#sticky [data-ibtekr-design]'))).toBe(true);
  expect(page.url()).toBe(MUG);
  expect(errors).toEqual([]);
});

test('a phone: the page is the whole screen, and the back button closes it without leaving the product', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ar-EG' });
  const page = await context.newPage();
  const { errors } = await open(page);
  await page.goto(MUG);
  await page.locator('form.cart [data-ibtekr-design]').tap();
  const box = await page.locator('div[data-ibtekr-design-popup] .box').boundingBox();
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([390, 844]);
  expect(await page.locator('div[data-ibtekr-design-popup] .x').evaluate((b) => b.getBoundingClientRect().width >= 44)).toBe(true);
  await page.goBack(); // the phone's back button
  await expect(page.locator('div[data-ibtekr-design-popup]')).toHaveCount(0);
  expect(page.url()).toBe(MUG);
  expect(errors).toEqual([]);
  await context.close();
});

test('Escape closes it, and the page inside asks the store’s page to go to the cart', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 900 });
  const { errors } = await open(page);
  await page.goto(MUG);
  await page.locator('form.cart [data-ibtekr-design]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('div[data-ibtekr-design-popup]')).toHaveCount(0);
  await page.locator('form.cart [data-ibtekr-design]').click();
  await frame(page).getByRole('button', { name: 'اعمل تصميم تجريبي' }).click();
  await frame(page).getByRole('button', { name: 'أضف للسلة' }).click();
  await page.waitForURL(STORE + '/cart/?ibtekr-design=*'); // the store's page went to the cart, not the frame
  expect(await page.locator('div[data-ibtekr-design-popup]').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('the file that did not load leaves the button a plain link to the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { popup: false });
  await page.goto(MUG);
  await page.locator('form.cart [data-ibtekr-design]').click();
  await page.waitForURL(PAGE + '?product=16&lang=ar');
  expect(await page.locator('div[data-ibtekr-design-popup]').count()).toBe(0);
});

test('a message from anywhere but the page’s own origin is ignored', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.goto(MUG);
  await page.locator('form.cart [data-ibtekr-design]').click();
  await expect(page.locator('div[data-ibtekr-design-popup]')).toHaveCount(1);
  await page.evaluate(() => {
    window.postMessage({ type: 'ibtekr-design-leave', url: 'https://evil.example/taken' }, '*');
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'ibtekr-design-leave', url: 'https://evil.example/taken' }, origin: 'https://evil.example' }));
  });
  await page.waitForTimeout(300);
  expect(page.url()).toBe(MUG);
  await expect(page.locator('div[data-ibtekr-design-popup]')).toHaveCount(1);
});
