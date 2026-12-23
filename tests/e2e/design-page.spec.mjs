// «اعمل تصميمك» phase 1 (docs/superpowers/plans/2026-12-23-design-editor.md): the customer's page on design.ibtekr.club — a trial design,
// then the store's cart. The page is served from design/ with its own policy (.htaccess), and the function `design` is played here.
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

const PAGE = 'https://design.ibtekr.club/', FN = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design', STORE = 'https://ibtekr.club';
const root = new URL('../../design/', import.meta.url);
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2' };
const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('.htaccess', root), 'utf8'))[1];
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function open(page, { designs = {}, answer = {} } = {}) {
  const calls = [], errors = []; let n = 1001;
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text())) errors.push(m.text()); });
  await page.route(PAGE + '**', (r) => { const p = new URL(r.request().url()).pathname, f = new URL('.' + (p === '/' ? '/index.html' : p), root); return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPE[p.split('.').pop()] ?? 'text/html', headers: { 'content-security-policy': CSP, 'referrer-policy': 'no-referrer' } }) : r.fulfill({ status: 404, body: '' }); });
  await page.route(STORE + '/**', (r) => (r.request().resourceType() === 'image' ? r.fulfill({ body: PX, contentType: 'image/png' }) : r.fulfill({ body: `<!doctype html><title>store</title><p id="from">${r.request().headers().referer ?? 'direct'}</p>`, contentType: 'text/html' })));
  await page.route(FN, async (r) => {
    const head = { 'access-control-allow-origin': 'https://design.ibtekr.club', 'access-control-allow-headers': 'content-type' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: head });
    const b = r.request().postDataJSON(); calls.push(b); const say = (status, body) => r.fulfill({ status, headers: head, json: body }); const own = answer[b.action]?.(b);
    if (own === 'offline') return r.abort(); if (own) return say(...own);
    if (b.action === 'start') { const id = '00000000-0000-4000-8000-00000000' + n; designs[id] = { no: n++, token: 't' + id, locked: false, lang: b.lang }; return say(200, { id, no: designs[id].no, token: designs[id].token }); }
    const d = designs[b.id]; if (!d || d.token !== b.token) return say(404, { error: 'design' });
    if (b.action === 'load') return say(200, { no: d.no, status: 'draft', locked: d.locked, lang: d.lang, variation: null, product: { name: d.lang === 'en' ? 'Magic mug' : 'المج السحري', price: 250, image: STORE + '/wp-content/uploads/mug.webp', url: STORE + '/product/mug/' } });
    return say(200, { url: STORE + '/product/mug/?ibtekr-design=' + 'k'.repeat(43) });
  });
  return { calls, errors, designs };
}

test('Arabic on a phone: a trial design, then the cart; the way back carries no referrer and the design is still here', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { calls, errors } = await open(page);
  await page.goto(PAGE + '?product=16&lang=ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'اعمل تصميمك' })).toBeVisible();
  await page.getByRole('button', { name: 'اعمل تصميم تجريبي' }).click();
  await expect(page.getByRole('heading', { name: 'تصميمك محفوظ' })).toBeVisible();
  await expect(page.locator('.piece')).toContainText('المج السحري'); await expect(page.locator('.piece')).toContainText('250 جنيه'); await expect(page.locator('.no')).toHaveText('D-1001');
  expect(await page.locator('.btn').evaluateAll((b) => b.every((x) => x.getBoundingClientRect().height >= 44))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.fonts.check('700 16px Cairo', 'ابتكر'))).toBe(true);
  await page.getByRole('button', { name: 'أضف للسلة' }).click();
  await page.waitForURL(STORE + '/product/mug/?ibtekr-design=*');
  await expect(page.locator('#from')).toHaveText('direct');
  expect(calls.map((c) => c.action)).toEqual(['start', 'load', 'to_cart']); expect(calls[0]).toMatchObject({ product: '16', variation: null, lang: 'ar' });
  await page.goto(PAGE + '?product=16&lang=ar'); await expect(page.locator('.no')).toHaveText('D-1001');
  await page.goto(PAGE + '?product=20&lang=ar'); await expect(page.getByRole('button', { name: 'اعمل تصميم تجريبي' })).toBeVisible(); // another product starts on its own
  expect(errors).toEqual([]);
});

test('English, a second design of the same product, and an ordered one that cannot change', async ({ page }) => {
  const { designs, errors } = await open(page);
  await page.goto(PAGE + '?product=16&lang=en'); await expect(page.locator('html')).toHaveAttribute('dir', 'ltr'); await expect(page).toHaveTitle('Design it yourself | Ibtekr');
  await page.getByRole('button', { name: 'Make a test design' }).click(); await expect(page.locator('.no')).toHaveText('D-1001');
  await page.getByRole('button', { name: 'Start a new design' }).click(); await expect(page.locator('.no')).toHaveText('D-1002');
  Object.values(designs)[1].locked = true; await page.reload();
  await expect(page.getByRole('heading', { name: 'This design is ordered' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Add to cart' })).toHaveCount(0); await expect(page.getByRole('link', { name: 'Back to the product' })).toHaveAttribute('href', STORE + '/product/mug/');
  expect(errors).toEqual([]);
});

test('what can go wrong says what to do: no size chosen, a product that is not for designing, not open yet, no internet', async ({ page }) => {
  const answer = {}; const { calls } = await open(page, { answer }); const go = async (a) => { Object.assign(answer, { start: undefined, load: undefined }, a); await page.goto(PAGE + '?product=16&lang=ar'); await page.getByRole('button', { name: 'اعمل تصميم تجريبي' }).click(); };
  await go({ start: () => [409, { error: 'variation', url: STORE + '/product/tee/' }] }); await expect(page.getByRole('heading', { name: 'اختار من صفحة المنتج الأول' })).toBeVisible(); await expect(page.getByRole('link', { name: 'ارجع للمنتج' })).toHaveAttribute('href', STORE + '/product/tee/');
  await go({ start: () => [404, { error: 'product' }] }); await expect(page.getByRole('heading', { name: 'المنتج ده مابيتصممش' })).toBeVisible();
  await go({ start: () => [403, { error: 'off' }] }); await expect(page.getByRole('heading', { name: 'التصميم لسه مااتفتحش' })).toBeVisible();
  await go({ start: () => 'offline' }); await expect(page.getByRole('alert')).toContainText('الاتصال وقف'); await expect(page.getByRole('button', { name: 'اعمل تصميم تجريبي' })).toBeEnabled();
  answer.start = undefined; await page.getByRole('button', { name: 'اعمل تصميم تجريبي' }).click(); await expect(page.locator('.no')).toHaveText('D-1001');
  answer.load = () => 'offline'; await page.reload(); await expect(page.getByRole('heading', { name: 'مقدرناش نفتح تصميمك' })).toBeVisible(); answer.load = undefined; await page.getByRole('button', { name: 'جرّب تاني' }).click(); await expect(page.locator('.no')).toHaveText('D-1001');
  const n = calls.length; await page.goto(PAGE + '?product=16%27&lang=ar'); await expect(page.getByRole('heading', { name: 'المنتج ده مابيتصممش' })).toBeVisible(); expect(calls.length).toBe(n); // a broken link asks the server nothing
});
