// «املا التفاصيل من اللينك ده» (app/js/pages/report-ask.js — docs/superpowers/plans/2026-11-28-ask-popups.md, phase A, Safwat 28 Nov):
// a report asked of an assistant is a popup of element › type › states › items; its rows are the ready reports' readers on the member's
// own pages, the states together (a row once) and the items narrowing the sources first — none picked = all of them.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
globalThis.IBNotifCatalog = loadUmd(new URL('../../app/js/pages/notif-catalog.js', import.meta.url));
globalThis.IBAgentDetails = loadUmd(new URL('../../app/js/pages/agent-details.js', import.meta.url));
globalThis.IBAgentReady = loadUmd(new URL('../../app/js/pages/agent-ready.js', import.meta.url));
const RA = loadUmd(new URL('../../app/js/pages/report-ask.js', import.meta.url));

test('detect: «تقرير» / «تقارير» asks the popup; the sales / expenses read-outs and the quick questions stay as they are', () => {
  for (const t of ['عايز تقرير', 'اعملي تقرير بالأوردرات المتأخرة', 'تقارير المبتكرين', 'report please']) assert.equal(RA.detect(t), true, t);
  for (const t of ['تقرير المبيعات الشهر ده', 'تقرير المصروفات', 'كام أوردر متأخر؟', 'مين المتأخر', '']) assert.equal(RA.detect(t), false, t);
});

test('preOf: the element and the state said are picked when that state has a list', () => {
  assert.deepEqual(RA.preOf('تقرير الأوردرات المتأخرة').parts, [{ element: 'orders', type: 'delay', states: ['late'], items: [] }]);
  assert.deepEqual(RA.preOf('تقرير الأوردرات الفرعية القابلة للتأخير').parts[0].element, 'subs');
  assert.deepEqual(RA.preOf('تقرير المبتكرين').parts, [{ element: 'makers', type: '', states: [], items: [] }]);
  assert.deepEqual(RA.preOf('عايز تقرير').parts, []);
});

const SRC = { today: '2026-11-28',
  orders: [{ id: 1, customer: 'أ', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', ageDays: 9, total: 100, delivery: 'late', vendors: ['Art Craft'] },
    { id: 2, customer: 'ب', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', ageDays: 7, total: 200, delivery: 'risk', vendors: ['Glody'] },
    { id: 3, customer: 'ج', status: 'جاري التنفيذ', confirm: 'غير مؤكد', ageDays: 3, total: 50, delivery: 'late', vendors: ['Glody', 'Art Craft'] }],
  products: [{ name: 'Cushion', sku: 'A', cats: ['Home › Decor'], stock: 0, out: true }, { name: 'Vase', sku: 'B', cats: ['Garden'], stock: 1, out: false }],
  hrRequests: [{ member: 'M02', type: 'إجازة سنوية', from: '2026-12-01', to: '2026-12-02', status: 'جديد' }, { member: 'M03', type: 'سلفة', status: 'جديد' }],
  memberName: (c) => ({ M02: 'سارة', M03: 'كريم' })[c] || '',
  expenses: [{ category: 'الاشتراكات', subName: 'Canva', subEnds: '2027-01-01', voided: false }] };

test('rowsOf: the states together (one row once), the picked makers keep their orders only; none picked = all', () => {
  const all = RA.rowsOf({ parts: [{ element: 'orders', type: 'delay', states: ['late', 'risk'], items: [] }] }, SRC);
  assert.equal(all.length, 1); assert.deepEqual(all[0].r.rows.map((r) => r[0]).sort(), ['#1', '#2', '#3']);
  const glody = RA.rowsOf({ parts: [{ element: 'orders', type: 'delay', states: ['late'], items: ['Glody'] }] }, SRC);
  assert.deepEqual(glody[0].r.rows.map((r) => r[0]), ['#3']);
  assert.match(glody[0].label, /الأوردرات الرئيسية › حالة التأخير › متأخر/);
});

test('rowsOf: several elements; the products by their categories (a sub-category counts), the team\'s requests by their members', () => {
  const tickets = [{ id: 'TKT-0001', type: 'internal', title: 'طلب إجازة — سارة · 28/11', status: 'open', createdAt: '2026-11-28T08:00:00Z', createdBy: { name: 'سارة' } },
    { id: 'TKT-0002', type: 'internal', title: 'طلب سلفة — كريم · 28/11', status: 'open', createdAt: '2026-11-28T09:00:00Z', createdBy: { name: 'كريم' } }];
  const S2 = Object.assign({}, SRC, { tickets, reqKind: (t) => globalThis.IBNotifCatalog.reqKindOf(t.type, null, [], t.title) });
  const r = RA.rowsOf({ parts: [{ element: 'products', type: 'stock', states: ['out', 'left1'], items: ['Home'] }, { element: 'tickets', type: 'kind', states: ['leave', 'advance'], items: ['كريم'] }] }, S2);
  assert.deepEqual(r[0].r.rows.map((x) => x[0]), ['Cushion']);
  assert.deepEqual(r[1].r.rows.map((x) => x[0]), ['TKT-0002']); // the advance — opened by كريم
  assert.match(RA.summary({ parts: [{ element: 'products', type: 'stock', states: ['out'], items: ['Home'] }] }), /^تقرير: المنتجات › الكمية المتوفرة › الكمية نفدت — Home$/);
});
// Safwat 29 Nov — «ف بوب اب تفاصيل التقرير - يضيف الفترة» (decision 5): the period picked goes with the report, a preset moves with the days
test('the period of «تفاصيل التقرير»: kept in the spec, said in the line, a preset read on the day it opens', () => {
  globalThis.IbtekrDomain = { presetRange: (k, t) => (k === 'thisMonth' ? { from: t.slice(0, 8) + '01', to: t } : k === 'max' ? { from: '2024-03-01', to: t } : null) };
  const f = RA.formState({ parts: [{ element: 'orders', type: 'delay', states: ['late'] }], period: { preset: 'thisMonth' } });
  assert.deepEqual(RA.specOf(f).period, { preset: 'thisMonth' });
  assert.match(RA.summary(RA.specOf(f)), / · الفترة: هذا الشهر$/);
  assert.deepEqual(RA.periodRange({ preset: 'thisMonth' }, '2026-11-29'), { preset: 'thisMonth', from: '2026-11-01', to: '2026-11-29' });
  assert.deepEqual(RA.periodRange({ preset: 'custom', from: '2026-11-01', to: '2026-11-10' }), { from: '2026-11-01', to: '2026-11-10', preset: 'custom' });
  assert.equal(RA.periodRange(null), null); assert.equal(RA.periodRange({ preset: 'max' }), null);
  assert.equal(RA.periodName({ preset: 'custom', from: '2026-11-01', to: '2026-11-10' }), '2026-11-01 – 2026-11-10'); assert.equal(RA.periodName(null), 'كل الفترات');
  assert.equal(RA.specOf(RA.formState({ parts: [] })).period, undefined); // none picked = every day
});

test('narrow: an element with no list keeps the sources as they are', () => {
  assert.equal(RA.narrow(SRC, 'messages', ['x']), SRC);
  assert.deepEqual(RA.narrow(SRC, 'accounts', ['المرتبات']).expenses, []);
  // 0178: the picked makers keep their follow-up labels only
  assert.deepEqual(RA.narrow(Object.assign({}, SRC, { makers: [{ name: 'Glody', label: 'late' }, { name: 'Art Craft', label: 'deposit' }] }), 'makers', ['Glody']).makers.map((m) => m.name), ['Glody']);
});

// the report popup (2026-11-28-smart-actions.md — Safwat 28 Nov: «يبقا فيها فللتر … و اختيار الفترة»): the period on each row's day, a search in
// any cell, the picks of the columns that repeat, and the money totals over what is kept
test('keep / filterCols / totals: the period, the search and the columns\' picks; only repeated text columns are filters', () => {
  const r = { headers: ['رقم الأوردر', 'العميل', 'الحالة', 'المبتكرين', 'تاريخ الأوردر', 'عمره (يوم)', 'الإجمالي'], sum: [6],
    rows: [['#1', 'أ', 'جاري التنفيذ', 'Glody', '2026-11-01', 27, 100], ['#2', 'ب', 'معلّق', 'Art Craft', '2026-11-20', 8, 200], ['#3', 'ج', 'جاري التنفيذ', 'Glody', '2026-11-25', 3, 50]],
    dates: ['2026-11-01', '2026-11-20', '2026-11-25'] };
  assert.deepEqual(RA.keep(r, {}), [0, 1, 2]);
  assert.deepEqual(RA.keep(r, { range: { from: '2026-11-15', to: '2026-11-30' } }), [1, 2]);
  assert.deepEqual(RA.keep(r, { q: 'glody' }), [0, 2]); // any cell, any case
  assert.deepEqual(RA.keep(r, { picks: { 2: ['معلّق'] } }), [1]);
  assert.deepEqual(RA.keep(r, { range: { from: '2026-11-15', to: '2026-11-30' }, picks: { 3: ['Glody'] } }), [2]);
  assert.deepEqual(RA.keep(Object.assign({}, r, { dates: undefined }), { range: { from: '2026-11-15', to: '2026-11-30' } }), [0, 1, 2]); // a «now» list has no period
  // the ids, the days, the numbers and the money are not filters; a column with one value is not either
  assert.deepEqual(RA.filterCols(r).map((c) => c.label), ['الحالة', 'المبتكرين']);
  assert.deepEqual(RA.filterCols(r).find((c) => c.label === 'المبتكرين').options, ['Art Craft', 'Glody']);
  assert.deepEqual(RA.totals(r, [0, 2]), [[6, 150]]);
});
test('rowsOf carries each row\'s day and the money columns through the states together', () => {
  const S2 = Object.assign({}, SRC, { orderOf: (id) => ({ 1: { date: '2026-11-19' }, 2: { date: '2026-11-21' }, 3: { date: '2026-11-25' } })[id] || null });
  const x = RA.rowsOf({ parts: [{ element: 'orders', type: 'delay', states: ['late', 'risk'], items: [] }] }, S2)[0].r;
  assert.deepEqual(x.rows.map((r) => r[0]), ['#1', '#3', '#2']); assert.deepEqual(x.dates, ['2026-11-19', '2026-11-25', '2026-11-21']); assert.deepEqual(x.sum, [12, 13]);
});

// ---- Safwat 1 Dec (dec1-requests 4.2 / 4.3)
test('preOf: a customers\' report carries the conditions said; «مبيعات» the states said (none said = «مكتمل»)', () => {
  globalThis.IbtekrCS = loadUmd(new URL('../../app/js/blocks/19-cs-domain.js', import.meta.url));
  globalThis.IBCustomerFilters = loadUmd(new URL('../../app/js/pages/customer-filters.js', import.meta.url));
  // Safwat 2 Dec (his drawing): each condition said is its own part — العنصر «العملاء» › نوع البيانات › الوضع
  assert.deepEqual(RA.preOf('تقرير عن العملاء VIP اللي اشتروا أكتر من 5000 جنيه').parts, [{ element: 'customers', type: 'stages', states: ['VIP'], items: [] }, { element: 'customers', type: 'total', states: ['gt:5000'], items: [] }]);
  assert.deepEqual(RA.preOf('تقرير كل العملاء').parts, [{ element: 'customers', type: 'list', states: ['all'], items: [] }], 'nothing said = «كل العملاء»');
  assert.equal(RA.preOf('تقرير رسايل العملاء المتأخرة').parts[0].element, 'messages', 'the customers\' messages stay the messages\' element');
  assert.deepEqual(RA.preOf('تقرير مبيعات المكتمل والمرتجع').parts, [{ element: 'accounts', type: 'sales', states: ['completed', 'refunded'], items: [] }]);
  assert.deepEqual(RA.preOf('تقرير مبيعات').parts[0].states, ['completed']);
});

test('rowsOf: the customers\' parts of a report are read together as one — their filters said; a part kept before the drawing reads the same; the totals leave the «دلوقتي» rows beside', () => {
  const customers = [{ name: 'عميل أ', mood: 'سعيد', orders: 12, total: 15400, channels: ['whatsapp'], createdFrom: 'orders' }, { name: 'عميل ب', orders: 1, total: 900, channels: [], createdFrom: 'orders' },
    { name: 'عميل ج', orders: 3, total: 4000, channels: ['messenger'], createdFrom: 'orders', payments: ['card'], confirms: ['deposit'], sources: ['facebook'] }];
  // a part kept before the drawing: «كل العملاء» with its filters together
  const spec = { parts: [{ element: 'customers', type: 'list', states: ['all'], items: [], filters: { total: ['1000'], junk: ['x'] } }] };
  assert.deepEqual(RA.partsOf(spec), [{ element: 'customers', type: 'list', states: ['all'], items: [], filters: { total: ['gt:1000'] } }], 'the known filters in force only, in the drawing\'s shape');
  assert.equal('filters' in RA.partsOf({ parts: [{ element: 'customers', type: 'list', states: ['all'], filters: { moods: [] } }] })[0], false, 'none in force = no filters');
  assert.equal('filters' in RA.partsOf({ parts: [{ element: 'orders', type: 'status', states: ['معلّق'], filters: { total: ['5'] } }] })[0], false, 'the customers\' element only');
  const out = RA.rowsOf(spec, { customers });
  assert.equal(out.length, 1); assert.deepEqual(out[0].r.rows.map((r) => r[0]), ['عميل أ', 'عميل ج']); assert.deepEqual(out[0].items, ['إجمالي الشراء: أكبر من 1,000 ج.م']);
  // the drawing: each data type its own part — the parts of one report narrow the same customers together (one table), another element between them stays its own
  const drawn = { parts: [{ element: 'customers', type: 'chans', states: ['facebook', 'whatsapp'], items: [] }, { element: 'orders', type: 'delay', states: ['late'], items: [] },
    { element: 'customers', type: 'total', states: ['gt:1000', 'lt:5000'], items: [] }, { element: 'customers', type: 'pay', states: ['card'], items: [] }] };
  assert.deepEqual(RA.partsOf(drawn).map((p) => [p.element, p.type, p.states]), [['customers', 'list', ['all']], ['orders', 'delay', ['late']]]);
  assert.deepEqual(RA.partsOf(drawn)[0].filters, { chans: ['facebook', 'whatsapp'], total: ['gt:1000', 'lt:5000'], pay: ['card'] });
  const two = RA.rowsOf(drawn, { customers, orders: [] });
  assert.equal(two.length, 2); assert.deepEqual(two[0].r.rows.map((r) => r[0]), ['عميل ج']); assert.equal(two[0].label, 'العملاء'); assert.equal(two[0].key, 'customers.list');
  assert.deepEqual(two[0].items, ['القنوات: فيسبوك أو واتساب', 'إجمالي الشراء: أكبر من 1,000 ج.م وأصغر من 5,000 ج.م', 'طريقة الدفع: فيزا']);
  assert.equal(RA.rowsOf({ parts: [{ element: 'customers', type: 'list', states: ['all'], items: [] }] }, { customers })[0].label, 'العملاء › كل العملاء');
  // the member's message line and the form: the typed states say what was typed; the form opens each part with what was typed beside its states
  assert.equal(RA.summary(drawn), 'تقرير: العملاء › القنوات › فيسبوك، واتساب + الأوردرات الرئيسية › حالة التأخير › متأخر + العملاء › إجمالي الشراء › أكبر من 1,000 ج.م، أصغر من 5,000 ج.م + العملاء › طريقة الدفع › فيزا');
  const f = RA.formState(drawn);
  assert.deepEqual(f.parts.map((p) => [p.element, p.type, p.states, p.vals || null]), [['customers', 'chans', ['facebook', 'whatsapp'], null], ['orders', 'delay', ['late'], null], ['customers', 'total', ['gt', 'lt'], { gt: '1000', lt: '5000' }], ['customers', 'pay', ['card'], null]]);
  assert.equal(RA.check(f), ''); assert.deepEqual(RA.specOf(f).parts, drawn.parts, 'kept as it was picked');
  f.parts[2].vals.lt = ''; assert.match(RA.check(f), /إجمالي الشراء.*«أصغر من»/);
  f.parts[2].vals.lt = '500'; assert.match(RA.check(f), /«أكبر من» لازم يكون أقل من «أصغر من»/);
  // a part kept before the drawing opens in the form as the drawing's parts
  assert.deepEqual(RA.formState(spec).parts.map((p) => [p.type, p.states, p.vals]), [['total', ['gt'], { gt: '1000' }]]);
  assert.deepEqual(RA.formState({ parts: [{ element: 'customers', type: 'list', states: ['all'], items: [] }] }).parts.map((p) => [p.type, p.states]), [['list', ['all']]]);
  // the sales: three states together — the period's two are the total, «تحت التنفيذ (دلوقتي)» is beside it
  const salesSeed = { sales: [{ group: 'completed', orders: 4, sales: 9000, share: 1800 }, { group: 'refunded', orders: 1, sales: 500, share: 100 }, { group: 'in_progress', orders: 6, sales: 12000, share: 2400 }], placed: { orders: 9, sales: 14000, share: 2800 } };
  const s = RA.rowsOf({ parts: [{ element: 'accounts', type: 'sales', states: ['completed', 'refunded', 'in_progress'], items: [] }] }, { salesSeed })[0].r;
  assert.deepEqual(s.rows.map((r) => r[0]), ['مكتمل', 'مرتجع', 'تحت التنفيذ (دلوقتي)']); assert.deepEqual(s.tot, [true, true, false]);
  assert.deepEqual(RA.inTotal(s, [0, 1, 2]), [0, 1]); assert.deepEqual(RA.inTotal(s, [2]), [2], 'alone, a «دلوقتي» row is its own total');
  assert.equal(s.ranged, true); assert.equal(s.main, 2);
});

// Safwat 2 Dec («ممكن تضيف لعنصر "الاوردرات الرئيسية" في نوع البيانات "القيم" و في الوضع "اكبر من ، اصغر من" زي اجمالي الشراء للعملاء في
// التقارير» — docs/superpowers/plans/2026-12-02-orders-value.md): a number typed with the state, kept as 'gt:1000' / 'lt:5000'
const VAL = { orders: [{ id: 1, customer: 'أ', status: 'جاري التنفيذ', total: 900 }, { id: 2, customer: 'ب', status: 'معلّق', total: 1000 }, { id: 3, customer: 'ج', status: 'جاري التنفيذ', total: 2500 }, { id: 4, customer: 'د', status: 'مكتمل', total: 7000 }], orderOf: () => ({}) };
const vpart = (states) => ({ parts: [{ element: 'orders', type: 'value', states, items: [] }] });
const nums = (x) => x.r.rows.map((r) => r[0]);

test('«القيم» of the main orders: «أكبر من» / «أصغر من» the number typed — neither bound counts', () => {
  const C = globalThis.IBNotifCatalog; const t = C.typeOf('orders', 'value');
  assert.deepEqual([t.label, t.typed, t.unit, t.report, t.states.map((s) => s.label)], ['القيم', 'num', 'ج.م', true, ['أكبر من', 'أصغر من']]);
  assert.ok(C.reportTypes('orders').some((x) => x.id === 'value')); assert.ok(!C.alertTypes('orders').some((x) => x.id === 'value'), 'a report\'s data type only — never an alert');
  assert.deepEqual(nums(RA.rowsOf(vpart(['gt:1000']), VAL)[0]).sort(), ['#3', '#4'], 'an order of exactly 1,000 is not over it');
  assert.deepEqual(nums(RA.rowsOf(vpart(['lt:1000']), VAL)[0]), ['#1']);
  assert.deepEqual(nums(RA.rowsOf(vpart(['gt:6999.99']), VAL)[0]), ['#4']);
});

test('«القيم»: the two bounds of one part are read together — between them, one table', () => {
  const x = RA.rowsOf(vpart(['gt:1000', 'lt:7000']), VAL); assert.equal(x.length, 1);
  assert.deepEqual(nums(x[0]), ['#3']);
  assert.equal(x[0].label, 'الأوردرات الرئيسية › القيم › أكبر من 1,000 ج.م وأصغر من 7,000 ج.م'); assert.equal(x[0].r.title, 'أوردرات قيمتها أكبر من 1,000 ج.م وأصغر من 7,000 ج.م');
  assert.deepEqual(RA.partsOf(vpart(['lt:7000', 'gt:1000'])), [{ element: 'orders', type: 'value', states: ['gt:1000&lt:7000'], items: [] }], 'whatever the order they were kept in');
  // beside another data type of the same element: its own part, as before
  const two = RA.partsOf({ parts: [{ element: 'orders', type: 'value', states: ['gt:2000'], items: [] }, { element: 'orders', type: 'status', states: ['معلّق', 'مكتمل'], items: [] }] });
  assert.deepEqual(two.map((p) => [p.type, p.states]), [['value', ['gt:2000']], ['status', ['معلّق', 'مكتمل']]]);
  // the money columns and each row's day come through like any orders' report
  assert.deepEqual(x[0].r.sum, [12, 13]); assert.equal(x[0].r.headers[13], 'الإجمالي');
});

test('«القيم»: the picked makers narrow it like the other orders\' reports; a state with no number keeps every order', () => {
  const src = { orders: [{ id: 1, total: 3000, vendors: ['Art Craft'] }, { id: 2, total: 4000, vendors: ['Glody'] }, { id: 3, total: 100, vendors: ['Glody'] }], orderOf: () => ({}) };
  assert.deepEqual(nums(RA.rowsOf({ parts: [{ element: 'orders', type: 'value', states: ['gt:2000'], items: ['Glody'] }] }, src)[0]), ['#2']);
  assert.deepEqual(nums(RA.rowsOf(vpart(['gt']), src)[0]).sort(), ['#1', '#2', '#3']);
});

test('preOf: «القيم» said with its number — Arabic digits and separators read; without a number the form asks', () => {
  assert.deepEqual(RA.preOf('تقرير الأوردرات اللي قيمتها أكبر من 2000').parts, [{ element: 'orders', type: 'value', states: ['gt:2000'], items: [] }]);
  assert.deepEqual(RA.preOf('تقرير الاوردرات اللي إجماليها أقل من ٥٬٠٠٠ وأكتر من 1,500.50').parts, [{ element: 'orders', type: 'value', states: ['gt:1500.5', 'lt:5000'], items: [] }]);
  assert.deepEqual(RA.preOf('تقرير بالأوردرات اللي مبلغها فوق 3000.').parts[0].states, ['gt:3000']);
  assert.deepEqual(RA.preOf('تقرير الأوردرات اللي قيمتها عالية').parts, [{ element: 'orders', type: '', states: [], items: [] }]);
  assert.deepEqual(RA.preOf('تقرير الأوردرات المتأخرة').parts, [{ element: 'orders', type: 'delay', states: ['late'], items: [] }], 'the others as they were');
});


// Safwat 5 Dec («لو سعر يخلي المستخدم يحط حد ادني و حد اقصي و لو استيل يجبلو الاستيالت الموجودة» — 0221): the form keeps the details picked
// and what is under each in `vals`; kept as one state a detail; read together as one state; an error before it is kept
test('«المنتجات › التفاصيل» in the form: opened and kept with the values under each detail, checked, read together, named', () => {
  const spec = { parts: [{ element: 'products', type: 'details', states: ['price:1000..3000', 'colors:أسود|بيج', 'size'], items: [] }] };
  const f = RA.formState(spec);
  assert.deepEqual(f.parts[0], { element: 'products', type: 'details', states: ['price', 'size', 'colors'], vals: { price: { from: '1000', to: '3000' }, colors: ['أسود', 'بيج'] }, items: [] });
  assert.deepEqual(RA.specOf(f).parts[0].states, ['price:1000..3000', 'size', 'colors:أسود|بيج'], 'kept the same way it came');
  f.parts[0].vals.price = { from: '٥٠٠', to: '' }; f.parts[0].states.push('weight');
  assert.deepEqual(RA.specOf(f).parts[0].states, ['price:500..', 'size', 'colors:أسود|بيج', 'weight'], 'Arabic digits read, one bound is enough, a detail with nothing under it = all');
  assert.equal(RA.check(f), '');
  f.parts[0].vals.price = { from: '3000', to: '1000' }; assert.equal(RA.check(f), '«السعر»: «من» لازم يكون أقل من «لحد» أو يساويه');
  f.parts[0].vals.price = { from: 'كتير', to: '' }; assert.equal(RA.check(f), '«السعر»: اكتب أرقام بس (زي 2500)');
  f.parts[0].vals.price = { from: '', to: '' }; f.parts[0].vals.colors = Array.from({ length: 60 }, (_, i) => 'لون رقم ' + i);
  assert.equal(RA.check(f), '«الألوان»: اخترت قيم كتير — قلّلها', 'a state up to 400 characters (report_spec_ok)');
  // read as one state (AND) — the reader's own rows
  assert.deepEqual(RA.partsOf(spec)[0].states, ['price:1000..3000&size&colors:أسود|بيج']);
  assert.equal(RA.summary(spec), 'تقرير: المنتجات › التفاصيل › السعر من 1,000 لحد 3,000 ج.م · المقاس · الألوان: أسود، بيج');
});
