// SF-023 §2 · the two new blocks: the coupon codes (public ones only, as their own text, a press copies) and «ابني أوضتك»
// (our own picture and a button). Nothing of a customer's, nothing from another site, and no script.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coupons } from '../../storefront/ui/blocks/coupons.js';
import { imagine } from '../../storefront/ui/blocks/imagine.js';
import { drawBlock } from '../../storefront/ui/blocks/index.js';

test('23.7 · the codes: their own text, a button each, and nothing when there are none', () => {
  const html = coupons({
    kind: 'coupons',
    title: 'أكواد الشهر',
    codes: [{ code: 'TEN' }, { code: 'FIFTY', say: 'أول 50' }],
  });
  assert.match(html, /data-sf-copy="TEN"/);
  assert.match(html, />TEN</);
  assert.match(html, /data-sf-copy="FIFTY"/);
  assert.match(html, /أول 50/);
  assert.equal(coupons({ kind: 'coupons', codes: [] }), ''); // a private coupon is not read, so nothing is drawn
  assert.equal(coupons({ kind: 'coupons' }), '');
  // a code is escaped like any other text
  assert.equal(/<script/.test(coupons({ kind: 'coupons', codes: [{ code: '<script>alert(1)</script>' }] })), false);
  assert.match(coupons({ kind: 'coupons', codes: [{ code: '<script>' }] }), /&lt;script&gt;/);
});

test('23.2 · «ابني أوضتك»: our picture and a button, and no block without a picture', () => {
  const html = imagine({
    kind: 'imagine',
    pic: { src: '/media/2027/01/room-0123abcd.webp', set: '960x540' },
    button: 'ابني أوضتك',
  });
  assert.match(html, /sf-imagine/);
  assert.match(html, /room-0123abcd/);
  assert.match(html, /href="\/imagine\/"/);
  assert.match(html, /ابني أوضتك/);
  assert.equal(imagine({ kind: 'imagine', button: 'x' }), '');
  // and a button that points somewhere is followed (an outside https address is a link the site allows, like a menu row)
  assert.match(
    imagine({ kind: 'imagine', pic: { src: '/a.webp', set: '1x1' }, button: 'b', to: '/shop/' }),
    /href="\/shop\/"/,
  );
  assert.match(
    imagine({ kind: 'imagine', pic: { src: '/a.webp', set: '1x1' }, button: 'b', to: 'javascript:alert(1)' }),
    /href="#"/,
  );
});

test("23.2 · both are in the page's own list of drawings", () => {
  assert.match(drawBlock({ kind: 'coupons', codes: [{ code: 'TEN' }] }, 'ar', 0), /data-sf-block="coupons"/);
  assert.match(drawBlock({ kind: 'imagine', pic: { src: '/a.webp', set: '1x1' } }, 'ar', 1), /data-sf-block="imagine"/);
  assert.equal(drawBlock({ kind: 'nope' }, 'ar', 2), '');
});
