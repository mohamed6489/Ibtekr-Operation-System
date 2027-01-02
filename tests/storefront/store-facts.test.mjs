// SF-017 · from `shop_facts` to the money rules (contract §4): the same sum as the cart's own file, the shipping of a
// governorate, and a governorate that was not chosen. Nothing here sums money itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { factsOf, quoteOf, shipOf } from '../../supabase/functions/_shared/store-facts.js';

/** A `shop_facts` answer for two lines, one of them with a ten-percent code on the cart. */
const SHOP = {
  lines: [
    {
      found: true,
      name: 'lamp',
      path: '/product/lamp/',
      pic: { src: '/lamp.svg', set: '' },
      price: 2650,
      was: null,
      stock: 'in',
      class: 'plain',
      groups: [],
    },
    {
      found: true,
      name: 'chair',
      path: '/product/chair/',
      pic: { src: '/chair.svg', set: '' },
      price: 4999,
      was: null,
      stock: 'in',
      class: 'plain',
      groups: [],
    },
  ],
  coupons: { TEN: { code: 'TEN', kind: 'percent', amount: 10 } },
  tiers: [{ min: 10000, pct: 5 }],
  free: { open: false, from: 20000, before_discount: true },
  deposit: { usual: 30, custom: 50 },
  usedBy: null,
};

test('17.5 · the sum from the facts is the sum the cart page shows', () => {
  const ask = { lang: 'en', lines: [{ id: 1, qty: 2 }, { id: 2, qty: 1 }], codes: ['TEN'], state: 'EG-01' };
  const answer = quoteOf(SHOP, ask, { ship: () => ({ price: 150, reason: 'ok' }) });
  assert.deepEqual(answer.sums, { goods: 10299, off: 1030, ship: 150, total: 9419 });
  assert.equal(answer.ready, true);
  assert.deepEqual(answer.coupons.map((one) => one.code), ['TEN']);
});

test('17.6 · a line with a price of its own from the device is priced from the facts', () => {
  const tampered = { lang: 'en', lines: [{ id: 1, qty: 1, price: 1, name: 'free' }], codes: [] };
  const honest = { lang: 'en', lines: [{ id: 1, qty: 1 }], codes: [] };
  assert.deepEqual(quoteOf(SHOP, tampered, {}), quoteOf(SHOP, honest, {}));
});

test('17.5 · no governorate is a shipping that is not in the total, and a cart can still go on', () => {
  const answer = quoteOf(SHOP, { lang: 'en', lines: [{ id: 1, qty: 1 }], codes: [] }, {});
  assert.equal(answer.ship.say, 'state');
  assert.equal(answer.sums.ship, null);
  assert.equal(answer.ready, true);
});

test("17.5 · the shipping of a governorate is the shop's own file, and one it does not deliver to is none", () => {
  const ship = shipOf({ zones: [] }, {});
  assert.deepEqual(ship(null, {}), { price: null, reason: 'no_state' });
  const withFile = () => {
    globalThis.IBShipPrice = { quoteOf: () => ({ price: 150 }) };
    assert.deepEqual(ship('EG-01', { plain: 1 }), { price: 150, reason: 'ok' });
    globalThis.IBShipPrice = { quoteOf: () => ({ price: null }) };
    assert.deepEqual(ship('EG-01', { plain: 1 }), { price: null, reason: 'none' });
    delete globalThis.IBShipPrice;
  };
  withFile();
});

test('17.5 · a facts answer that is not there is still a shape the money rules can read', () => {
  const one = factsOf(null, {});
  assert.deepEqual(one.lines, []);
  assert.deepEqual(one.coupons, {});
  assert.equal(one.usedBy, null);
  assert.equal(typeof one.check, 'function');
  assert.deepEqual(one.ship('EG-01', {}), { price: null, reason: 'no_state' });
});
