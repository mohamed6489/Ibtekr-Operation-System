// SF-020 · the answers walked through the whole shop (the second half of 20.1): the cart carries what the product page
// asked for, the checkout places it, and the answers are on the order the thanks page and the account read.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { wholeShop } from '../../tools/storefront/whole.mjs';
import { browserShift } from './clock.mjs';

const CHECKOUT = { en: '/checkout/', ar: '/ar/checkout/' };
const ANSWERS = [{ field: 'name', value: 'سلمى' }, { field: 'size', value: { length: 1200, width: 200 } }];
test.describe.configure({ timeout: 90000 });
let site;
let shop;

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

/** The checkout page, with its `/api` carried to the whole shop and its pictures a placeholder. */
async function open(page, path) {
  await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
    const sent = route.request();
    const action = sent.headers()['x-store-action'] || 'quote';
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
  });
  await page.route(
    (url) => url.hostname !== 'localhost' && /\.(png|jpe?g|webp|svg)$/i.test(url.pathname),
    (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750">' +
          '<rect width="600" height="750" fill="#e6e2dc"/></svg>',
      }),
  );
  await browserShift(page);
  await page.addInitScript((lines) => {
    localStorage.setItem('sf:cart', JSON.stringify(lines));
    localStorage.setItem('sf:cart:at', String(Date.now()));
  }, [{ id: 102, qty: 2, answers: ANSWERS }]);
  await page.goto(`http://localhost:${site.port}${path}`);
  await page.evaluate(() => document.fonts.ready);
}

/** The address filled the way a person fills it: the governorate first, then its area once the list arrives. */
async function fillAddress(
  page,
  { name = 'سلمى محمود', phone = '01012345678', street = '12 شارع النيل، الدور 3' } = {},
) {
  await page.fill('#sf-name', name);
  await page.fill('#sf-phone', phone);
  await page.selectOption('#sf-state', 'EG-01');
  await expect(page.locator('#sf-area-list option')).not.toHaveCount(0);
  await page.fill('#sf-area', '12');
  await page.fill('#sf-street', street);
}

for (const lang of ['ar', 'en']) {
  test(`20.1 · the answers go from the cart to the order, ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, CHECKOUT[lang]);
    await expect(page.locator('[data-sf-sum-total]')).toHaveText(/\d[\d,]* EGP/);
    await fillAddress(page);
    await page.waitForTimeout(3200);
    await page.check('#sf-terms');
    await expect(page.locator('[data-sf-go]')).toBeEnabled();
    await page.click('[data-sf-go]');
    await expect(page).toHaveURL(/\/checkout\/order-received\/\d+\/$/, { timeout: 30000 });
    await page.screenshot({ path: `/downloads/sf020-answers-${lang}.png`, fullPage: true });
    expect(errors, lang).toEqual([]);
    const rows = await shop.db.query(`select oi.answers from public.order_items oi
    join public.orders o on o.id = oi.order_id order by o.placed_at desc limit 1`);
    const said = JSON.stringify(rows.rows[0] && rows.rows[0].answers);
    expect(said, lang).toContain('سلمى');
    expect(said, lang).toContain('1200');
  });
}
