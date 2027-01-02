// SF-037 §2 · the way back from the design page: the number leaves the address first, the shop is asked once, and the lines land in
// the cart. Everything here is handed in, so no page and no network are needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { linesOf, takeBack, tokenOf } from '../../storefront/src/js/design.js';

const ANSWER = {
  ok: true,
  lines: [
    { design: 'd-1', product: 9001, variation: 555, qty: 1, opts: { size: 'm' } },
    { design: 'd-2', product: 9002, variation: null, qty: 2 },
  ],
};

test('SF-037 · the number comes out of the address, and the rest of the address stays as it was', () => {
  assert.deepEqual(tokenOf('?ibtekr-design=tok-1&attribute_size=m'), { token: 'tok-1', rest: '?attribute_size=m' });
  assert.deepEqual(tokenOf('?ibtekr-design=tok-1'), { token: 'tok-1', rest: '' });
  assert.deepEqual(tokenOf(''), { token: '', rest: '' });
});

test("SF-037 · the lines are the cart's lines: the product, its variation, how many and the design's token", () => {
  assert.deepEqual(linesOf(ANSWER), [
    { id: 9001, variation: 555, qty: 1, design: 'd-1', options: { size: 'm' } },
    { id: 9002, variation: null, qty: 2, design: 'd-2' },
  ]);
  assert.deepEqual(linesOf({ ok: true, lines: [{ product: null }, null, { product: 1 }] }), [{
    id: 1,
    variation: null,
    qty: 1,
  }], 'a line with no product is not a line, and one with no design is still a line');
});

test('SF-037 · the number leaves the address before the call, and a number the shop does not know adds nothing', async () => {
  const seen = [];
  const replaced = [];
  const put = [];
  const fetchIt = async (url, init) => {
    seen.push({ url, body: init.body });
    return { json: async () => ANSWER };
  };
  const one = await takeBack({
    search: '?ibtekr-design=tok-1&attribute_size=m',
    path: '/product/mug/',
    fetchIt,
    put: (id, line) => put.push(line),
    replace: (to) => replaced.push(to),
  });
  assert.equal(one.ok, true);
  assert.deepEqual(replaced, ['/product/mug/?attribute_size=m'], 'the address is rewritten once, before the call');
  assert.deepEqual(
    seen,
    [{ url: '/api/design_take', body: JSON.stringify({ token: 'tok-1' }) }],
    'one call, the number only',
  );
  assert.deepEqual(put.map((one2) => one2.id), [9001, 9002], 'both lines went into the cart');

  const none = [];
  const refused = await takeBack({
    search: '?ibtekr-design=spent',
    put: (id) => none.push(id),
    replace: () => {},
    fetchIt: async () => ({ json: async () => ({ ok: false, error: 'link' }) }),
  });
  assert.deepEqual(refused, { ok: false, why: 'link', lines: [] });
  assert.deepEqual(none, [], 'a spent number adds nothing');
});
