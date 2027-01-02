// feed-row: من غير سعر أو صورة أو مخفي = مابيدخلش · الحروف بتتهرّب · حروف التحكم بتتشال · التوفر بقواعده.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availability, include, item, row, xml } from '../../storefront/lib/feed-row.js';

const base = {
  id: 7,
  sku: 'SKU-7',
  name: 'كرسي',
  permalink: '/p/chair/',
  regular_price: 500,
  sale_price: 450,
  image: 'https://ibtekr.club/img/chair.jpg',
  stock_status: 'instock',
  manage_stock: true,
  stock_quantity: 3,
};

test('28.8a · no price, no image or hidden = it does not enter, and it says why', () => {
  assert.deepEqual(include(base), { ok: true });
  assert.equal(include({ ...base, regular_price: null, sale_price: null }).why, 'no_price'); // ok — no price
  assert.equal(include({ ...base, image: '' }).why, 'no_image'); // ok — no image
  assert.equal(include({ ...base, hidden: true }).why, 'hidden'); // ok — hidden
  assert.equal(include({ ...base, status: 'draft' }).why, 'hidden'); // ok — a draft is hidden
  assert.equal(row({ ...base, hidden: true }), null); // ok — a hidden product makes no row
});

test('28.8b · out of stock is out, unless backorders are on', () => {
  assert.equal(availability({ ...base, stock_status: 'outofstock' }), 'out_of_stock'); // ok — out, no backorders
  assert.equal(availability({ ...base, stock_status: 'outofstock', backorders: 'notify' }), 'in_stock'); // ok — backorders on
  assert.equal(availability({ ...base, stock_quantity: 0, manage_stock: true }), 'out_of_stock'); // ok — counted to zero
  assert.equal(availability(base), 'in_stock'); // ok — in stock
});

test('28.8c · an ampersand, a bracket and a control character never break the file', () => {
  const p = { ...base, name: 'كرسي & خشب <b>', description: 'سطر\u0007فيه\u001fتحكم' };
  const r = row(p, { site: 'https://ibtekr.club', lang: 'ar' });
  const x = item(r);
  assert.ok(x.includes('&amp;')); // ok — the ampersand is escaped
  assert.ok(x.includes('&lt;b&gt;')); // ok — the bracket is escaped
  assert.ok(!/[\u0000-\u001f]/.test(x)); // ok — no control character survives
  assert.equal(xml('a"b\'c'), 'a&quot;b&apos;c'); // ok — quotes too
  assert.equal(r.price, '450.00 EGP'); // ok — the sale price is the price
  assert.equal(r.sale_price, '450.00 EGP'); // ok — and it is named as the sale price
  assert.equal(r.identifier_exists, 'no');
  assert.equal(r.condition, 'new');
});
