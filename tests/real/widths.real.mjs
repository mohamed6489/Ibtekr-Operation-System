// The pages that buy, on every screen people hold (`npm run real`): the same fourteen screens and the same questions as
// tests/e2e/storefront-every-width.spec.mjs asks of the pages that browse, with a real cart and a real order in them.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import { realShop } from '../../tools/storefront/real/shop.mjs';
import { lineOf, visitor } from '../../tools/storefront/real/visitor.mjs';
import { brokenOn, SCREENS } from '../looks/every-width.mjs';
import { ARABIC, ITEM } from './behind.mjs';
import { cartIn, LANGS, launched, opened } from './browser.mjs';

let shop, browser;
before(async () => {
  [shop, browser] = await Promise.all([realShop(), launched()]);
});
after(async () => {
  await browser?.close();
  await shop?.close();
});

/** What is broken on a page on any of the screens, each with its screen before it. */
async function brokenAnywhere(path, cart) {
  const all = [];
  for (const [name, width, height] of SCREENS) {
    const page = await opened({ browser, shop, width, height, path, cart });
    all.push(...(await brokenOn(page)).map((one) => `${name} (${width}): ${one}`));
    await page.context().close();
  }
  return all;
}

for (const [lang, home] of Object.entries(LANGS)) {
  test(`W1 · the cart and the checkout hold on every screen, ${lang} (016 018)`, { timeout: 90000 }, async () => {
    const cart = await brokenAnywhere(`${home}/cart/`, cartIn(lang));
    assert.deepEqual([...cart, ...await brokenAnywhere(`${home}/checkout/`, cartIn(lang))], []);
  });

  test(`W2 · the thanks holds on every screen, ${lang} (018)`, { timeout: 60000 }, async () => {
    const answer = await visitor(shop, { lang }).place([lineOf(ITEM.macrame + (lang === 'ar' ? ARABIC : 0))]);
    assert.equal(answer.status, 200, `place answered ${answer.status} ${answer.error}`);
    const { number, token } = answer.order;
    assert.deepEqual(await brokenAnywhere(`${home}/checkout/order-received/${number}/#t=${token}`), []);
  });
}
