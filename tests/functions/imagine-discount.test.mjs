// decision 16 (صفوت «رقم ٣»): the discount = fixed values on the cart — the page's copy (app/js/pages/imagine/discount.js) = the server's
// (_shared/imagine.js) letter for letter, the tiers' rules and the site's coupons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as srv from '../../supabase/functions/_shared/imagine.js';
const box = { window: {} }; vm.runInNewContext(readFileSync(new URL('../../app/js/pages/imagine/discount.js', import.meta.url), 'utf8'), box);
const page = box.window.IBImagineDiscount;

const SETS = [undefined, [{ min: 500, pct: 3 }], [{ min: 1000, pct: 5 }, { min: 900, pct: 8 }], [{ min: 1000, pct: 8 }, { min: 2000, pct: 5 }], 'bad', [{ min: 1000.5, pct: 5 }]];
test('the page and the server agree', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(page.TIERS0)), srv.TIERS0);
  for (const s of SETS) {
    const t = s === undefined ? srv.TIERS0 : s;
    assert.deepEqual(JSON.parse(JSON.stringify(page.tiersOf(t))), srv.tiersOf(t));
    for (const v of [0, 99, 500, 9999, 10000, 19999, 20000, 39999, 40000, 1e6]) assert.equal(page.cartTier(v, t), srv.cartTier(v, t));
  }
});
test('the tiers: the highest the cart reaches; growing values and discounts; one coupon a value', () => {
  const T = srv.TIERS0;
  assert.deepEqual([9999, 10000, 25000, 40000].map((v) => srv.cartTier(v, T)), [-1, 0, 1, 2]);
  assert.equal(srv.tiersOf([{ min: 1000, pct: 8 }, { min: 2000, pct: 5 }]), null, 'a bigger cart never a smaller discount');
  assert.equal(srv.tiersOf([{ min: 1000, pct: 51 }]), null);
  assert.equal(srv.tiersOf(Array.from({ length: 6 }, (_, i) => ({ min: 1000 * (i + 1), pct: i + 1 }))), null, 'up to 5');
  assert.deepEqual(srv.couponPlan(T).map((c) => [c.code, c.amount, c.minimum_amount]), [['imagine-10000', '5', '10000'], ['imagine-20000', '8', '20000'], ['imagine-40000', '12', '40000']]);
  assert.deepEqual(srv.couponPlan('bad'), []);
});
test('decision 22 (Safwat 23 Dec «خلي الكوبون imagine بدل takhayal»): the coupons are imagine-<value>; a site coupon that only starts the same is not ours', () => {
  assert.equal(srv.COUPON_PREFIX, 'imagine-');
  assert.deepEqual(srv.couponPlan([{ min: 7000, pct: 15 }, { min: 15000, pct: 20 }, { min: 35000, pct: 25 }]).map((c) => [c.code, c.amount, c.minimum_amount]),
    [['imagine-7000', '15', '7000'], ['imagine-15000', '20', '15000'], ['imagine-35000', '25', '35000']]);
  for (const c of ['imagine-7000', 'IMAGINE-15000', 'imagine-00000002']) assert.equal(srv.isOurCoupon(c), true, c);
  for (const c of ['imagine-winter', 'imagine-', 'imagine-7000x', 'takhayal-7000', 'summer', null, 7000]) assert.equal(srv.isOurCoupon(c), false, String(c));
});
