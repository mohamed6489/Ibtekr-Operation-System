// SF-017 · the whole shop on this machine (contract §13): it comes up in under a minute, a signed quote through the
// Worker's door answers with the shop's own sum, and closing it leaves nothing running.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wholeShop } from '../../tools/storefront/whole.mjs';
import '../../supabase/functions/_shared/store-sign.js';

const SECRET = 'the-whole-shop-on-this-machine';

/** A request as the Worker sends it to the function, signed with the shop's own secret. */
async function signedOf(shop, body) {
  const raw = JSON.stringify(body);
  const now = Math.floor(Date.now() / 1000);
  const one = { time: now, id: 'req-whole-1', action: 'quote', ip: 'dev-1', session: '' };
  const sign = await globalThis.IBStoreSign.signOf(SECRET, { ...one, body: raw });
  return fetch(shop.url + '/api/quote', {
    method: 'POST',
    headers: {
      origin: shop.url,
      'content-type': 'application/json',
      'x-store-action': one.action,
      'x-store-time': String(one.time),
      'x-store-id': one.id,
      'x-store-ip': one.ip,
      'x-store-session': '',
      'x-store-sign': sign,
    },
    body: raw,
  });
}

test('17.13 · the whole shop is up in under a minute, and closes with nothing left running', async () => {
  const started = Date.now();
  const shop = await wholeShop();
  const seconds = (Date.now() - started) / 1000;
  assert.ok(seconds < 60, `it took ${seconds.toFixed(1)} seconds`);
  assert.match(shop.url, /^http:\/\/localhost:\d+$/);
  assert.deepEqual(shop.sent, [], 'nothing left the machine while it came up');
  await shop.close();
});

test("17.1 · a signed quote through the door answers with the cart's own sum", async () => {
  const shop = await wholeShop();
  try {
    const answer = await signedOf(shop, { lang: 'en', lines: [{ id: 102, qty: 2 }], coupons: [], state: 'EG-01' });
    assert.equal(answer.status, 200);
    const body = await answer.json();
    assert.equal(body.ok, true);
    assert.equal(body.quote.sums.goods, 9998, 'two chairs at 4,999');
    assert.equal(body.quote.sums.ship, 150, "the shipping of Cairo is the shop's own");
    assert.equal(body.quote.sums.total, 10148);
    assert.equal(body.quote.lines[0].name, 'Chair');
    assert.deepEqual(shop.sent, [], 'no message left the machine for a quote');
  } finally {
    await shop.close();
  }
});

test('17.1 · a price the device sent is not the price the shop charges', async () => {
  const shop = await wholeShop();
  try {
    const honest = await (await signedOf(shop, { lang: 'en', lines: [{ id: 101, qty: 1 }], coupons: [] })).json();
    const ask = { lang: 'en', lines: [{ id: 101, qty: 1, price: 1 }], coupons: [] };
    const tampered = await (await signedOf(shop, ask)).json();
    assert.equal(tampered.quote.sums.goods, honest.quote.sums.goods);
    assert.equal(tampered.quote.sums.goods, 2650);
  } finally {
    await shop.close();
  }
});

test('17.5 · thirty carts through /api/quote: the same answer twice, and the sums add up', async () => {
  const shop = await wholeShop();
  try {
    const codes = ['TEN', 'FIFTY', 'GONE', 'NOPE'];
    const carts = Array.from({ length: 30 }, (_, at) => ({
      lang: at % 2 ? 'ar' : 'en',
      lines: [{ id: 101 + (at % 12), qty: 1 + (at % 3) }],
      coupons: at % 3 === 0 ? [codes[at % 4]] : [],
      state: at % 5 === 0 ? null : 'EG-01',
    }));
    for (const cart of carts) {
      const first = await (await signedOf(shop, cart)).json();
      const second = await (await signedOf(shop, cart)).json();
      assert.equal(first.ok, true, 'cart ' + JSON.stringify(cart));
      assert.deepEqual(second.quote.sums, first.quote.sums, 'the same cart is the same money');
      const sums = first.quote.sums;
      const parts = sums.goods - sums.off + (sums.ship || 0);
      assert.equal(sums.total, parts, 'the total is the parts, for ' + JSON.stringify(cart));
    }
  } finally {
    await shop.close();
  }
});
