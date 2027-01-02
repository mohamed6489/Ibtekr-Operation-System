// SF-037 §2 · the way back from the design page, walked on the whole shop: a product page opened with the number the design
// sends (`?ibtekr-design=`), the shop's own `/api/design_take` behind it, and three designs in the cart.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { CATALOG, wholeShop } from '../../tools/storefront/whole.mjs';
import { browserShift } from './clock.mjs';

test.describe.configure({ timeout: 90000 });
let site;
let shop;
const PRODUCT = '/product/' + CATALOG.products[0].slug + '/';

test.beforeAll(async () => {
  site = await serve(0);
});
test.afterAll(() => {
  site?.close();
});
test.beforeEach(async () => {
  shop = await wholeShop();
});
test.afterEach(async () => {
  await shop?.close();
});

/** The shell's page, with its `/api` carried to the whole shop, the way the other walks do it. */
async function open(page, path, cart = []) {
  await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
    const sent = route.request();
    const action = sent.headers()['x-store-action'] || new URL(sent.url()).pathname.replace('/api/', '');
    try {
      const answer = await fetch(shop.url + '/api/' + action, {
        method: 'POST',
        headers: { origin: shop.url, 'content-type': 'application/json', 'x-store-action': action },
        body: sent.postData() || '{}',
      });
      let text = await answer.text();
      if (action === 'quote' && answer.ok) {
        const body = JSON.parse(text);
        if (body && body.quote) text = JSON.stringify(body.quote);
      }
      await route.fulfill({ status: answer.status, headers: { 'content-type': 'application/json' }, body: text });
    } catch (error) {
      await route.fulfill({ status: 500, headers: { 'content-type': 'application/json' }, body: '{"ok":false}' });
    }
  });
  await page.route(
    (url) => url.hostname !== 'localhost' && /\.(png|jpe?g|webp|svg)$/i.test(url.pathname),
    (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body:
          '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750"><rect width="600" height="750" fill="#e6e2dc"/></svg>',
      }),
  );
  await browserShift(page);
  await page.addInitScript((lines) => {
    localStorage.setItem('sf:cart', JSON.stringify(lines));
    localStorage.setItem('sf:cart:at', String(Date.now()));
  }, cart);
  await page.goto(`http://localhost:${site.port}${path}`);
  await page.evaluate(() => document.fonts.ready);
}

const cartOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('sf:cart') || '[]'));

test('37.1 · the number comes back from the design page, leaves the address, and three designs land in the cart', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, PRODUCT + '?ibtekr-design=three');
  // the number is spent: it is out of the address before anything else happens
  await expect.poll(() => page.url()).not.toContain('ibtekr-design');
  // and the three designs are the cart's own lines, each with its own design
  await expect.poll(async () => (await cartOf(page)).length).toBe(3);
  const lines = await cartOf(page);
  expect(lines.map((one) => one.design)).toEqual(['d-1', 'd-2', 'd-3']);
  expect(lines.every((one) => one.id === 102)).toBe(true);
  expect(errors).toEqual([]);
});

test('37.1 · a number the shop does not know adds nothing, and the page still reads', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, PRODUCT + '?ibtekr-design=spent');
  await expect.poll(() => page.url()).not.toContain('ibtekr-design');
  await page.waitForTimeout(600);
  expect(await cartOf(page)).toEqual([]);
  await expect(page.locator('h1')).toHaveCount(1);
});
