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

// ---------------------------------------------------------------- 4b — the makers' own (decisions 25–28)
test('periodIn / periodRange: the words a period is said by, and its days (Cairo, both ends in) — the week from the settings\' first day', () => {
  assert.equal(A.periodIn('حركات حسابي النهارده'), 'today'); assert.equal(A.periodIn('حركات الشهر اللي فات'), 'last_month');
  assert.equal(A.periodIn('آخر أسبوعين'), 'two_weeks'); assert.equal(A.periodIn('الأسبوع ده'), 'week'); assert.equal(A.periodIn('إمبارح'), 'yesterday');
  assert.equal(A.periodIn('الشهر ده'), 'month'); assert.equal(A.periodIn('this month please'), 'month'); assert.equal(A.periodIn('حركات حسابي'), '');
  assert.deepEqual(A.periodRange('today', '2026-12-06'), { from: '2026-12-06', to: '2026-12-06' });
  assert.deepEqual(A.periodRange('yesterday', '2026-12-01'), { from: '2026-11-30', to: '2026-11-30' });
  assert.deepEqual(A.periodRange('week', '2026-12-06'), { from: '2026-12-05', to: '2026-12-06' }, '6 Dec 2026 is a Sunday — the week began Saturday');
  assert.deepEqual(A.periodRange('week', '2026-12-06', 0), { from: '2026-12-06', to: '2026-12-06' });
  assert.deepEqual(A.periodRange('two_weeks', '2026-12-06'), { from: '2026-11-23', to: '2026-12-06' });
  assert.deepEqual(A.periodRange('month', '2026-12-06'), { from: '2026-12-01', to: '2026-12-06' });
  assert.deepEqual(A.periodRange('last_month', '2026-03-10'), { from: '2026-02-01', to: '2026-02-28' });
  assert.equal(A.periodRange('x', '2026-12-06'), null);
});

test('makerSubsVars: new = confirmed, open, not told yet (no notify date); late = an open line «late» — one sub-order once (decision 25)', () => {
  const rows = [
    { order: '183870', n: '183871', open: true, ss: 'مؤكد', exp: null, delivery: 'ok' },
    { order: '183870', n: '183871', open: true, ss: 'مؤكد', exp: null, delivery: 'ok' }, // a second line of the same sub-order
    { order: '183900', n: '183901', open: true, ss: '', exp: null, delivery: 'ok' }, // not confirmed
    { order: '183910', n: null, open: true, ss: 'قيد التنفيذ', exp: '2026-11-20', delivery: 'late' }, // told, late — no sub-order: the order's number
    { order: '183920', n: '183921', open: true, ss: 'تم الشحن للمخزن', exp: null, delivery: 'late' }, // shipped: neither
    { order: '183930', n: '183931', open: false, ss: '', exp: null, delivery: 'ok' }, // closed on the site
  ];
  const x = A.makerSubsVars(rows, new Set(['183870', '183910', '183920', '183930']));
  assert.deepEqual(x.fresh, ['183871']); assert.deepEqual(x.late, ['183910']);
  assert.deepEqual(x.vars, { 'الجديد': '1', 'أرقام_الأوردرات': '#183871', 'المتأخر': '1', 'أرقام_المتأخر': '#183910' });
  const many = Array.from({ length: 12 }, (_, i) => ({ order: String(100 + i), n: String(200 + i), open: true, ss: '', exp: null, delivery: 'ok' }));
  assert.ok(A.makerSubsVars(many, many.map((r) => r.order)).vars['أرقام_الأوردرات'].endsWith('و2 تانيين'));
});

test('pickupVars / withdrawVars / balanceVars: the day and its slot; the request in the page\'s words; «الصافي» ليك / عليك / متصفّي', () => {
  assert.equal(A.pickupVars({ scheduled_date: '2026-12-07', slot: '10:00 to 13:00' })['ميعاد_البيك_أب'], 'الاثنين، ٧ ديسمبر، من 10 الصبح لـ 1 الضهر');
  assert.deepEqual(A.pickupVars(null), {});
  const w = A.withdrawVars({ amount: 2000, status: 'pending', requested_at: '2026-12-01T23:30:00' });
  assert.equal(w['مبلغ_الطلب'], '2,000 ج.م'); assert.equal(w['حالة_الطلب'], 'طلب جديد — مستني الموافقة'); assert.equal(w['تاريخ_الطلب'], '١ ديسمبر', 'the site\'s own day');
  assert.equal(A.withdrawVars({ amount: 2000, status: 'cancelled', requested_at: '2026-12-01' }, true)['طلب_السحب'], 'EGP 2,000 — rejected (1 December)');
  assert.equal(A.balanceVars({ net: 3750 })['الرصيد'], '3,750 ج.م ليك'); assert.equal(A.balanceVars({ net: -300 })['الرصيد'], '300 ج.م عليك');
  assert.equal(A.balanceVars({ net: 0 })['الرصيد'], 'صفر — حسابك متصفّي'); assert.deepEqual(A.balanceVars(null), {});
});

test('transferVars: the nearest payout day of «دورية التحويل», today included; past the last one = next month\'s first (decision 28)', () => {
  assert.equal(A.transferVars([1, 16], '2026-12-06')['ميعاد_التحويل'], 'يوم ١٦ ديسمبر');
  assert.equal(A.transferVars([1, 16], '2026-12-16')['ميعاد_التحويل'], 'النهارده');
  assert.equal(A.transferVars([16, 1], '2026-12-20')['ميعاد_التحويل'], 'يوم ١ يناير');
  assert.equal(A.transferVars([31], '2026-02-10')['ميعاد_التحويل'], 'يوم ٢٨ فبراير', 'a day past the month\'s end = its last day');
  assert.equal(A.transferVars([1, 16], '2026-12-20', true)['ميعاد_التحويل'], 'on 1 January');
  assert.deepEqual(A.transferVars([], '2026-12-06'), {});
});

test('movesVars / lostVars: what is in the period only — the count in words, the deposits and transport; none = n 0 (the empty line)', () => {
  const r = A.periodRange('month', '2026-12-06');
  const m = A.movesVars([{ direction: 'withdraw', kind: 'عربون', amount: 500, on_date: '2026-12-02' }, { direction: 'withdraw', kind: 'مواصلات', amount: 150, on_date: '2026-12-03' },
    { direction: 'withdraw', kind: 'عربون', amount: 900, on_date: '2026-11-28' }, { direction: 'withdraw', kind: 'عربون', amount: 100, on_date: '2026-12-04', voided_at: '2026-12-05' }], 'month', r);
  assert.equal(m.n, 2); assert.deepEqual(m.vars, { 'الفترة': 'الشهر ده', 'الحركات': 'حركتين', 'العرابين': '500 ج.م', 'المواصلات': '150 ج.م' });
  assert.equal(A.movesVars([], 'today', A.periodRange('today', '2026-12-06')).n, 0);
  const l = A.lostVars([{ name: 'كرسي هزاز', status: 'مفقود', since: '2026-12-01' }, { name: 'سجادة', status: 'مفقود', since: '2026-10-01' }, { name: 'x', status: 'تالف', since: '2026-12-02' }], 'month', r);
  assert.equal(l.n, 1); assert.deepEqual(l.vars, { 'الفترة': 'الشهر ده', 'المفقودات': 'قطعة واحدة', 'المنتجات': 'كرسي هزاز' });
});

test('makerProductVars: his product\'s price or stock as {القيمة}, its name as {منتج_المبتكر}', () => {
  const p = { name: 'كرسي هزاز', price: '3200', stock_status: 'instock', manage_stock: true, stock_quantity: 2, attrs: {} };
  assert.deepEqual([A.makerProductVars(p, 'details', 'price')['القيمة'], A.makerProductVars(p, 'stock', '')['القيمة']], ['3,200 ج.م', 'متاح، وفاضل منه 2']);
  assert.equal(A.makerProductVars(p, 'details', 'price')['منتج_المبتكر'], 'كرسي هزاز');
  assert.equal(A.productQuery('سعر منتجي الكرسي الهزاز').words.includes('منتجي'), false, 'his own words never search');
});
