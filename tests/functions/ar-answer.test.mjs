import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../supabase/functions/_shared/ar-answer.js';

// «الرد الآلي»'s answers from the system's data (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4 — decisions 19–23): what a
// message points at and the variables of an inquiry's text, out of rows. Pure — no database.
const P = (o) => Object.assign({ status: 'publish', trashed_at: null }, o);
const ROWS = [P({ id: 1, sku: 'IBTANTCH010-BUR', name: 'نجفة مكرمية بشبك وشرّابات', permalink: 'https://ibtekr.club/ar/product/%d9%86%d8%ac%d9%81%d8%a9-%d9%85%d9%83%d8%b1%d9%85%d9%8a%d8%a9/' }),
  P({ id: 2, sku: 'IBTANTFL003-ORG', name: 'أباجورة أرضية منسوجة من – 3 وحدات' }), P({ id: 3, sku: 'IBTANTFL004-ORG', name: 'أباجورة أرضية منسوجة من – 4 وحدات' }),
  P({ id: 4, sku: 'IBTOLD1', name: 'كرسي قديم', status: 'draft' })];

test('productQuery: a SKU (with a digit — never «price»), a product link\'s slug, and the words left (no question words)', () => {
  assert.equal(A.productQuery('price of IBTANTCH010-BUR please').sku, 'IBTANTCH010-BUR');
  assert.equal(A.productQuery('what is the price').sku, '');
  assert.equal(A.productQuery('بكام ده https://ibtekr.club/ar/product/%d9%86%d8%ac%d9%81%d8%a9/').slug, 'نجفة');
  assert.deepEqual(A.productQuery('النجفة المكرمية بكام لو سمحت').words, ['نجفه', 'مكرميه']);
});

test('pickProduct: the SKU, the link, else one name with most of the words — two that tie or a draft = none (ask — decision 20)', () => {
  assert.equal(A.pickProduct(ROWS, A.productQuery('IBTANTCH010-BUR بكام')).id, 1);
  assert.equal(A.pickProduct(ROWS, A.productQuery('https://ibtekr.club/ar/product/%d9%86%d8%ac%d9%81%d8%a9-%d9%85%d9%83%d8%b1%d9%85%d9%8a%d8%a9/')).id, 1);
  assert.equal(A.pickProduct(ROWS, A.productQuery('النجفة المكرمية بكام')).id, 1);
  assert.equal(A.pickProduct(ROWS, A.productQuery('الأباجورة الأرضية المنسوجة بكام')), null, 'two products tie');
  assert.equal(A.pickProduct(ROWS, A.productQuery('IBTOLD1 بكام')), null, 'a draft is never named');
  assert.equal(A.pickProduct(ROWS, A.productQuery('نجفة بكام')).id, 1, 'one word only one product has');
  assert.equal(A.pickProduct(ROWS, A.productQuery('أباجورة بكام')), null, 'one word two products have');
});

test('productVars: the published product\'s public facts — price, attributes, the stock in words (a few left said)', () => {
  const v = A.productVars({ name: 'نجفة', price: '17500.00', stock_status: 'instock', manage_stock: true, stock_quantity: 2, attrs: { size: ['120 × 80 سم'], colors: ['ابيض', 'اخضر'] } });
  assert.equal(v['السعر'], '17,500 ج.م'); assert.equal(v['الألوان'], 'ابيض · اخضر'); assert.equal(v['المخزون'], 'متاح، وفاضل منه 2'); assert.equal(v['الخامة'], '');
  assert.equal(A.productVars({ name: 'x', price: 10, stock_status: 'outofstock' })['المخزون'], 'خلص حاليًا');
  assert.equal(A.productVars({ name: 'x', price: 10 }, true)['السعر'], 'EGP 10');
});

test('orderNumberIn: an order\'s number (4–9 digits) — a phone never', () => {
  assert.equal(A.orderNumberIn('حالة الاوردر 183870 لو سمحت'), '183870');
  assert.equal(A.orderNumberIn('اوردر ١٨٣٨٧٠'), '183870');
  assert.equal(A.orderNumberIn('رقمي 01012345678'), '');
  assert.equal(A.orderNumberIn('عايز اعرف'), '');
});

test('orderVars: the customer\'s own order — its status, money, lines, a ship day only ahead of today, no phone', () => {
  const o = { number: '183870', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', confirm_at: '2026-12-02', deposit: 500, total: 4200 };
  const v = A.orderVars(o, [{ name: 'كرسي هزاز 01012345678', qty: 2, status: 'قيد التنفيذ' }], { shipIso: '2026-12-09T12:00:00Z', today: '2026-12-06', delay: 'ok', payMethods: 'إنستاباي' });
  assert.equal(v['رقم_الأوردر'], '#183870'); assert.equal(v['المتبقي'], '3,700 ج.م'); assert.equal(v['العربون'], '500 ج.م');
  assert.equal(v['المنتجات'], 'كرسي هزاز × 2'); assert.equal(v['حالة_المنتجات'], 'كرسي هزاز — قيد التنفيذ'); assert.ok(v['ميعاد_الشحن']); assert.equal(v['التأخير'], 'في ميعاده'); assert.equal(v['طرق_الدفع'], 'إنستاباي');
  const late = A.orderVars(o, [], { shipIso: '2026-12-01T12:00:00Z', today: '2026-12-06', delay: 'late' });
  assert.equal(late['ميعاد_الشحن'], undefined, 'a day gone by is never promised'); assert.equal(late['التأخير'], undefined);
  assert.equal(A.orderVars({ number: '1', confirm: 'غير مؤكد', confirm_at: '2026-12-02', total: 0 }, [])['تاريخ_التأكيد'], undefined);
});

test('ticketVars and fillAll: the request in the page\'s words; a variable without a value is `missing`', () => {
  assert.deepEqual(A.ticketVars({ id: 42, type: 'customer', status: 'in_progress' }), { 'رقم_الطلب': 'TKT-0042', 'نوع_الطلب': 'مشكلة عميل', 'حالة_الطلب': 'جاري العمل' });
  assert.deepEqual(A.fillAll('سعر {المنتج} {السعر}.', { 'المنتج': 'نجفة', 'السعر': '10 ج.م' }), { text: 'سعر نجفة 10 ج.م.', missing: [] });
  assert.deepEqual(A.fillAll('تدفع بـ {طرق_الدفع}.', {}).missing, ['طرق_الدفع']);
});
