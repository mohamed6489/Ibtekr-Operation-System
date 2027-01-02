import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCKS, locksOf, planOf, run } from '../../tools/storefront/twin/write.mjs';
// 32.3 · `write.mjs` بيرفض: عنوان الحي · عنوان فيه `stage.` في النص · من غير المتغيّر · من غير `--go` · أوردر مش origin=store.
// الحارس بيفشل لو أي رفض من دول عدّى، أو لو الرفض مارماش سبب.
const ORDER = {
  id: 7,
  origin: 'store',
  currency: 'EGP',
  lines: [{ wooId: 101, qty: 2, options: { 'اللون': 'بني' } }, { wooId: 102, variationId: 9, qty: 1 }],
  address: { name: 'صفوت', phone: '01000000000', state: 'القاهرة', area: 'مدينة نصر', street: 'شارع 9' },
  shippingTotal: 50,
};
const OK = { url: 'https://stage.shop.example', env: { TWIN_ALLOWED: '1' }, argv: ['--go'], order: ORDER };

test('32.3أ · الحي مرفوض، و`stage.` في النص مش كفاية', () => {
  assert.equal(locksOf({ ...OK, url: 'https://shop.example' }).why, LOCKS.url);
  assert.equal(locksOf({ ...OK, url: 'https://shop.example/stage.shop' }).why, LOCKS.url);
  assert.equal(locksOf({ ...OK, url: 'http://stage.shop.example' }).why, LOCKS.url);
  assert.equal(locksOf({ ...OK, url: 'https://stage.shop.example' }).ok, true);
});

test('32.3ب · المتغيّر لازم يساوي 1 — موجود مش كفاية', () => {
  assert.equal(locksOf({ ...OK, env: {} }).why, LOCKS.allowed);
  assert.equal(locksOf({ ...OK, env: { TWIN_ALLOWED: 'yes' } }).why, LOCKS.allowed);
  assert.equal(locksOf({ ...OK, env: { TWIN_ALLOWED: '0' } }).why, LOCKS.allowed);
});

test('32.3ج · من غير --go بيقف ويقول إنه dry', () => {
  const r = locksOf({ ...OK, argv: [] });
  assert.equal(r.ok, false);
  assert.equal(r.why, LOCKS.go);
  assert.equal(r.dry, true);
});

test('32.3د · أوردر مش origin=store، أو عنده نسخة، أو بلا سطور: مرفوض', () => {
  assert.equal(locksOf({ ...OK, order: { ...ORDER, origin: 'chat' } }).why, LOCKS.origin);
  assert.equal(locksOf({ ...OK, order: { ...ORDER, wooId: 55 } }).why, LOCKS.copied);
  assert.equal(locksOf({ ...OK, order: { ...ORDER, lines: [] } }).why, LOCKS.empty);
});

test('32.3هـ · run بيمشي بالترتيب: قراية → أقفال → طبع → كتابة واحدة، والرفض مارماش', async () => {
  const posts = [];
  const db = { order: async (id) => (Number(id) === 7 ? ORDER : null) };
  const post = async (path, body) => {
    posts.push([path, body]);
    return { id: 9001 };
  };
  const said = [];
  const bad = await run({ ...OK, argv: [], orderId: 7, db, post, say: (s) => said.push(s) });
  assert.equal(bad.wrote, false);
  assert.equal(bad.dry, true);
  assert.equal(posts.length, 0, 'كتب في وضع الـdry');
  assert.equal(said.length, 0);
  const good = await run({ ...OK, orderId: 7, db, post, say: (s) => said.push(s) });
  assert.equal(good.wrote, true);
  assert.equal(good.wooId, 9001);
  assert.equal(posts.length, 1);
  assert.equal(posts[0][0], 'orders');
  assert.equal(posts[0][1].line_items.length, 2);
  assert.equal(posts[0][1].line_items[0].meta_data[0].key, 'اللون');
  assert.equal(said.length, 1);
  assert.ok(!/@|\d{7,}/.test(said[0]), 'الكلام فيه تليفون أو رقم طويل: ' + said[0]);
});

test('32.6أ · الخطة مافيهاش بيان زبون زيادة: اسم وتليفون ومحافظة بس', () => {
  const plan = planOf(ORDER);
  assert.deepEqual(Object.keys(plan.billing).sort(), [
    'address_1',
    'city',
    'country',
    'first_name',
    'last_name',
    'phone',
    'postcode',
    'state',
  ]);
  assert.equal(plan.billing.phone, '01000000000');
  assert.ok(!('email' in plan.billing));
});
