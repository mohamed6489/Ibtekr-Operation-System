// SF-017 · the cart built from the screens on the whole shop (contract §13, 17.1): the shell's pages on this machine,
// their `/api/quote` sent to `whole.mjs` — a real Postgres, the real Worker checks and the real function — at 390 in
// both languages. The pictures are the shop's own placeholder, so nothing waits on the old site.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { wholeShop } from '../../tools/storefront/whole.mjs';

const CART = { en: '/cart/', ar: '/ar/cart/' };
let site;
let shop;

test.beforeAll(async () => {
  site = await serve(0);
  shop = await wholeShop();
});

test.afterAll(async () => {
  await shop?.close();
  site?.close();
});

/** The shell's page, with its `/api/quote` carried to the whole shop instead of the fixture. */
async function open(page, path) {
  await page.route('**/api/quote', async (route) => {
    const sent = route.request();
    const answer = await fetch(shop.url + '/api/quote', {
      method: 'POST',
      headers: { origin: shop.url, 'content-type': 'application/json' },
      body: sent.postData() || '{}',
    });
    const text = await answer.text();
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
  await page.addInitScript(() => {
    localStorage.setItem('sf:cart', JSON.stringify([{ id: 102, qty: 2 }]));
    localStorage.setItem('sf:cart:at', String(Date.now()));
  });
  await page.goto(`http://localhost:${site.port}${path}`);
  await page.evaluate(() => document.fonts.ready);
}

for (const lang of ['en', 'ar']) {
  test(`17.1 · the cart from the screens on the whole shop at 390 in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, CART[lang]);
    await expect(page.locator('.sf-cart-line')).toHaveCount(1);
    await expect(page.locator('.sf-cart-cash')).toHaveText(/9,998/);
    await expect(page.locator('.sf-sum-total').last()).toHaveText(/9,998/);
    const said = await page.evaluate(() => document.querySelector('[data-sf-announce]').textContent.trim());
    expect(said).not.toBe('');
    const on = page.locator('.sf-cart-on');
    await expect(on).toHaveText(/\S/);
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBe(0);
  });
}
