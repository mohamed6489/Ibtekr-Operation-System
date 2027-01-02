// SF-021 · «تخيّل» on the new site puts its pieces in the shop's own cart: `sf:cart`, the same list the header counts
// and the checkout reads. The file is a plain script — the page's build inlines it — so the test runs it the same way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CODE = readFileSync(new URL('../../storefront/src/js/imagine-cart.js', import.meta.url), 'utf8');

/** The file, run as the page runs it: the globals it assigns are handed back, and storage is a plain map. */
function loaded() {
  const kept = new Map();
  const localStorage = {
    getItem: (key) => (kept.has(key) ? kept.get(key) : null),
    setItem: (key, value) => kept.set(key, String(value)),
  };
  const events = [];
  const window = { dispatchEvent: (one) => events.push(one.type) };
  const document = { querySelector: () => null, documentElement: { lang: 'ar' } };
  const made = new Function('localStorage', 'window', 'document', CODE + '\nreturn { buy, shopCoupons, openCart };')(
    localStorage,
    window,
    document,
  );
  return { ...made, kept, events };
}

test('21.2أ · the pieces go into sf:cart, and the same piece twice is one line', async () => {
  const page = loaded();
  const answer = await page.buy([{ id: 101, qty: 1, price: 2650 }, { id: 102, qty: 2, price: 100 }]);
  assert.deepEqual(answer, { n: 3, ids: [101, 102], sum: 2850, failed: [], waiting: [] });
  const list = JSON.parse(page.kept.get('sf:cart'));
  assert.equal(list.length, 2);
  assert.deepEqual(
    Object.keys(list[0]).sort(),
    ['id', 'qty', 'variation'],
    "the contract's keys, and no price or name a hand-edited device could slip in",
  );
  const again = await page.buy([{ id: 101, qty: 1, price: 2650 }]);
  assert.equal(again.n, 1);
  const after = JSON.parse(page.kept.get('sf:cart'));
  assert.equal(after.length, 2, 'the same piece is one line');
  assert.equal(after[0].qty, 2, 'and its pieces add up');
  assert.ok(page.events.includes('sf:cart'), 'the header is told to count again');
});

test('21.2ج · a piece sold in choices is not written until one is chosen', async () => {
  const page = loaded();
  const answer = await page.buy([{ id: 101, qty: 1, price: 2650 }, { id: 103, qty: 1, price: 3100, opts: true }]);
  assert.deepEqual(answer.ids, [101], 'the piece with no choices went in');
  assert.deepEqual(answer.waiting, [103], 'and the one that must be chosen is waiting');
  const list = JSON.parse(page.kept.get('sf:cart'));
  assert.equal(list.length, 1, 'no line was written for it');
  assert.ok(!list.some((one) => one.id === 103 && one.variation === null), 'never a line with no variation');
  // a piece that arrives with its choice is written, and the line carries it
  const chosen = await page.buy([{ id: 103, qty: 1, price: 3100, opts: true, variation: 503 }]);
  assert.deepEqual(chosen.ids, [103]);
  assert.equal(JSON.parse(page.kept.get('sf:cart')).find((one) => one.id === 103).variation, 503);
});

test('21.2ب · the cart holds what the contract holds: 50 of a piece, and no coupons of ours', async () => {
  const page = loaded();
  await page.buy([{ id: 101, qty: 80, price: 1 }]);
  assert.equal(JSON.parse(page.kept.get('sf:cart'))[0].qty, 50);
  assert.deepEqual(page.shopCoupons(), [], "the gift is the server's: nothing is written to the cart");
});
