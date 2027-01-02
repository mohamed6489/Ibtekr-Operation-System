// How the pages that buy look, on the real shop (`npm run real`): a customer fills a cart and buys, in both languages
// and on three widths, and every piece of tests/looks/buying.mjs is measured on the way.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import { realShop } from '../../tools/storefront/real/shop.mjs';
import { lineOf, visitor } from '../../tools/storefront/real/visitor.mjs';
import { CART, CHECKOUT, EMPTY_CART, LOGIN, THANKS, TRACK } from '../looks/buying.mjs';
import { WIDTHS, wrongOn } from '../looks/measure.mjs';
import { ARABIC, asked, ITEM } from './behind.mjs';
import { cartIn, LANGS, launched, opened } from './browser.mjs';

/** What the panel publishes before the shop is looked at: a page draws the link to WhatsApp when there is a number. */
const CONTACT = { both: { whatsapp: '+20 100 000 0000', phone: '', mail: '' }, en: { hours: '' }, ar: { hours: '' } };

let shop, browser;
before(async () => {
  [shop, browser] = await Promise.all([realShop(), launched()]);
  const { version } = await asked(shop, 'shop_doc_save', { p_kind: 'contact', p_draft: CONTACT, p_version: 0 });
  await asked(shop, 'shop_publish', { p_kind: 'contact', p_version: version, p_why: 'trial' });
});
after(async () => {
  await browser?.close();
  await shop?.close();
});

/** Every difference of a page on the three widths, each with its width before it. */
async function differences(path, pieces, cart = []) {
  const all = [];
  for (const width of WIDTHS) {
    const page = await opened({ browser, shop, width, path, cart });
    const isWide = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    if (isWide) all.push(`${width}: the page goes sideways`);
    all.push(...(await wrongOn(page, pieces, width)).map((one) => `${width}: ${one}`));
    await page.context().close();
  }
  return all;
}

for (const [lang, home] of Object.entries(LANGS)) {
  test(`L1 · the cart, full and empty, ${lang} (016)`, { timeout: 60000 }, async () => {
    const full = await differences(`${home}/cart/`, CART, cartIn(lang));
    assert.deepEqual([...full, ...await differences(`${home}/cart/`, EMPTY_CART)], []);
  });

  test(`L2 · the checkout, ${lang} (018)`, { timeout: 60000 }, async () => {
    assert.deepEqual(await differences(`${home}/checkout/`, CHECKOUT, cartIn(lang)), []);
  });

  test(`L3 · the thanks, ${lang} (018)`, { timeout: 60000 }, async () => {
    const answer = await visitor(shop, { lang }).place([lineOf(ITEM.macrame + (lang === 'ar' ? ARABIC : 0))]);
    assert.equal(answer.status, 200, `place answered ${answer.status} ${answer.error}`);
    const { number, token } = answer.order;
    assert.deepEqual(await differences(`${home}/checkout/order-received/${number}/#t=${token}`, THANKS), []);
  });

  test(`L4 · the sign-in and the tracking, ${lang} (019 036)`, { timeout: 60000 }, async () => {
    const login = await differences(`${home}/login/`, LOGIN);
    assert.deepEqual([...login, ...await differences(`${home}/order-tracking/`, TRACK)], []);
  });
}
