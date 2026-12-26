// «طلبات جاهزة» / «تقارير جاهزة» in an assistant's chat (app/js/pages/agent-ready.js — chat-flows phase 3, 0171): a report lists the
// member's own rows of each element › type › state by the same rule as «افتح التفاصيل»; a request carries its name and elements.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const D = loadUmd(new URL('../../app/js/pages/agent-details.js', import.meta.url));
const C = loadUmd(new URL('../../app/js/pages/notif-catalog.js', import.meta.url));
globalThis.IBAgentDetails = D; globalThis.IBNotifCatalog = C;
const R = loadUmd(new URL('../../app/js/pages/agent-ready.js', import.meta.url));
const src = {
  today: '2026-11-25',
  orders: [{ id: 1, customer: 'هدى', status: 'جاري التنفيذ', confirm: 'غير مؤكد', ageDays: 3, total: 900, delivery: 'ok' },
    { id: 2, customer: 'منى', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', ageDays: 12, total: 1500, delivery: 'late' },
    { id: 3, customer: 'سارة', status: 'مكتمل', confirm: 'غير مؤكد', ageDays: 20, total: 400, delivery: 'late' },
    { id: 4, customer: 'ليلى', status: 'معلّق', confirm: 'في انتظار الرد', ageDays: 5, total: 300, delivery: 'risk' }],
  convs: [{ seg: 'customers', status: 'مستنية ردنا', handle: 'أ', platform: 'whatsapp', waiting: 10 }, { seg: 'customers', status: 'مستنية ردنا', handle: 'ب', platform: 'messenger', waiting: 90 }],
  lateVendors: [{ vendor: 'Glody', count: 2 }],
};
const ids = (r) => r.rows.map((x) => x[0]);
const P = (element, type, state) => ({ element, type, state });

test('orders: the delay states, a confirmation and a status from the system\'s own lists', () => {
  assert.deepEqual(ids(R.rowsOfPart(P('orders', 'delay', 'late'), src)), ['#2']);
  assert.deepEqual(ids(R.rowsOfPart(P('orders', 'delay', 'risk'), src)), ['#4']);
  assert.deepEqual(ids(R.rowsOfPart(P('orders', 'delay', 'ok'), src)), ['#1']); // open, not late nor at risk
  assert.deepEqual(ids(R.rowsOfPart(P('orders', 'confirm', 'غير مؤكد'), src)), ['#4', '#1']); // open and not «مؤكد…», as the server counts
  assert.deepEqual(ids(R.rowsOfPart(P('orders', 'confirm', 'مؤكد بعربون'), src)), ['#2']);
  assert.deepEqual(ids(R.rowsOfPart(P('orders', 'status', 'مكتمل'), src)), ['#3']); // a status: closed ones too
});
test('messages reuse the details popup\'s lists; «متأخرة» = waiting an hour or more', () => {
  assert.deepEqual(ids(R.rowsOfPart(P('messages', 'customers', 'waiting'), src)), ['ب', 'أ']);
  assert.deepEqual(ids(R.rowsOfPart(P('messages', 'customers', 'late'), src)), ['ب']);
});
// the report popup (2026-11-28-smart-actions.md): every column the element's rows have, each row's day for the period, the money totals
test('the report\'s columns: an order with its day, governorate, makers, sub-orders, pieces and deposit; a maker\'s late lines one by one', () => {
  const info = { 2: { date: '2026-11-13', confAt: '2026-11-14T10:00:00Z', stateName: 'القاهرة', dep: 500,
    subs: [{ sid: '902', vendor: 'Glody', prod: 'Cushion', sku: 'A1', qty: 2, ss: 'جاري التنفيذ' }, { sid: '903', vendor: 'Art Craft', prod: 'Vase', sku: 'B1', qty: 1, ss: 'جاهز للشحن' }] } };
  const s2 = Object.assign({}, src, { orderOf: (id) => info[id] || null });
  s2.orders = src.orders.map((o) => (o.id === 2 ? Object.assign({}, o, { vendors: ['Glody', 'Art Craft'], lines: [{ delivery: 'late' }, { delivery: 'ok' }] }) : o));
  const r = R.rowsOfPart(P('orders', 'delay', 'late'), s2);
  assert.deepEqual(r.headers, ['رقم الأوردر', 'العميل', 'المحافظة', 'الحالة', 'التأكيد', 'تاريخ الأوردر', 'تاريخ التأكيد', 'عمره (يوم)', 'المبتكرين', 'أوردرات فرعية', 'القطع', 'التأخير', 'العربون', 'الإجمالي']);
  assert.deepEqual(r.rows, [['#2', 'منى', 'القاهرة', 'جاري التنفيذ', 'مؤكد بعربون', '2026-11-13', '2026-11-14', 12, 'Glody، Art Craft', 2, 3, 'متأخر', 500, 1500]]);
  assert.deepEqual(r.dates, ['2026-11-13']); assert.deepEqual(r.sum, [12, 13]);
  // a maker's late products: one row a line, the late ones only
  const m = R.rowsOfPart(P('makers', 'making', 'late'), s2);
  assert.deepEqual(m.rows, [['Glody', '#2', '#902', 'Cushion', 'A1', 2, 'جاري التنفيذ', 'منى', '2026-11-13', 12]]); assert.deepEqual(m.dates, ['2026-11-13']);
  // the picked makers only (report-ask narrows them)
  assert.deepEqual(R.rowsOfPart(P('makers', 'making', 'late'), Object.assign({}, s2, { makersPicked: new Set(['Art Craft']) })).rows, []);
  // no phone and no address in any report column
  for (const k of Object.keys(R._test.READERS)) { const x = R.rowsOfPart({ element: k.split('.')[0], type: k.split('.')[1], state: k.split('.')[2] === '*' ? 'مكتمل' : k.split('.')[2] }, s2); if (x) assert.ok(!x.headers.some((h) => /تليفون|موبايل|عنوان العميل|^العنوان التفصيلي/.test(h)), k); }
});
// Safwat 29 Nov — «ف التقارير ف الذكاء الاصطناعي المفروض يبقي كل انواع البيانات تبان - بنفس فكرة التنبيهات» (his drawings; decision 4)
test('every data type of the catalog is a report — an event too (by its day); an id the catalog does not know is not', () => {
  for (const e of C.ELEMENTS) for (const t of e.types) for (const st of C.statesOf(e.id, t.id, {})) assert.equal(R.reportable(e.id, t.id, st.id), true, e.id + '.' + t.id + '.' + st.id);
  assert.equal(R.reportable('orders', 'status', 'أي حالة'), true); assert.equal(R.reportable('nope', 'x', 'y'), false); assert.equal(R.reportable('team', 'update', 'req_leave'), false);
  // «أوردر جديد» = the orders by their day
  assert.deepEqual(ids(R.rowsOfPart(P('orders', 'update', 'new'), src)).sort(), ['#1', '#2', '#3', '#4']);
  // every reader names an element and a type of the catalog (a key that drifts from the catalog is caught here)
  for (const k of Object.keys(R._test.READERS)) { const [e, t, s] = k.split('.'); assert.ok(C.typeOf(e, t), k); if (s !== '*') assert.ok(C.stateOf(e, t, s, {}), k); }
  // the reads beyond the pages each part needs (IBAgentDetails.gatherFor)
  assert.deepEqual(R.needsOf(P('products', 'update', 'trash')), ['log']); assert.deepEqual(R.needsOf(P('orders', 'update', 'edit')), ['orderEvents']);
  assert.deepEqual(R.needsOf(P('orders', 'update', 'delete')), ['deletedOrders']); assert.deepEqual(R.needsOf(P('orders', 'delay', 'late')), []);
  assert.ok(R.LOG_ACTS.includes('product.trash') && R.LOG_ACTS.includes('vendor.create'));
});
test('the accounts, the custody and the makers\' money: each type\'s deposits / withdrawals by their day, the balances, the settlements', () => {
  const s = { today: '2026-11-29', vendorName: (id) => ({ v1: 'Glody', v2: 'Art Craft' })[id] || '',
    expenses: [{ date: '2026-11-20', direction: 'withdraw', category: 'المصروفات', amount: 300, beneficiaryName: 'مكتبة', account: 'الخزنة', createdBy: 'كريم' },
      { date: '2026-11-21', direction: 'withdraw', category: 'المرتبات', amount: 9000, beneficiaryName: 'منى', account: 'البنك', createdBy: 'صفوت' },
      { date: '2026-11-22', direction: 'withdraw', category: 'الإعلانات', amount: 1500, platform: 'Meta Ads', account: '', createdBy: 'تلقائي' },
      { date: '2026-11-23', direction: 'deposit', category: 'نقل', amount: 50, source: 'رجوع', account: 'الخزنة', createdBy: 'كريم' },
      { date: '2026-11-24', direction: 'withdraw', category: 'المصروفات', amount: 70, voided: true }],
    accountMoves: [{ date: '2026-11-20', direction: 'deposit', account: 'أوبريشن', amount: 1000, beneficiary: 'صفوت', createdBy: 'صفوت' },
      { date: '2026-11-21', direction: 'withdraw', account: 'أوبريشن', amount: 850, beneficiary: 'شحن', createdBy: 'كريم' },
      { date: '2026-11-21', direction: 'withdraw', account: 'الخزنة', amount: 400, beneficiary: 'أخرى', createdBy: 'كريم' }],
    vendorMoves: [{ date: '2026-11-25', direction: 'withdraw', vendor: 'Glody', vendorId: 'v1', type: 'عربون', typeName: 'عربون', amount: 200, account: 'الخزنة', createdBy: 'كريم' }],
    settlements: [{ vendorId: 'v2', withdrawId: 77, amount: 5000, cash: 4600, consumed: 400, settledOn: '2026-11-26' }],
    balances: [{ vendorId: 'v1', balance: 1200 }, { vendorId: 'v2', balance: null }],
    withdrawals: [{ id: 9, vendorId: 'v1', amount: 700, status: 'approved', at: '2026-11-20T10:00:00Z' }, { id: 10, vendorId: 'v2', amount: 300, status: 'pending', at: '2026-11-28T10:00:00Z' }] };
  const r = (e, t, st) => R.rowsOfPart(P(e, t, st), s);
  // Safwat 2 Dec: the kind «المصروفات» shows as «المصاريف» («المصروفات» is the whole section) — the row and the report's title
  assert.deepEqual(r('accounts', 'expenses', 'withdraw').rows, [['2026-11-20', 'المصاريف', 300, 'مكتبة', 'الخزنة', 'كريم']]); // not the salaries / ads, not a voided one
  assert.equal(r('accounts', 'expenses', 'withdraw').title, 'سحوبات المصاريف'); assert.equal(r('accounts', 'expenses', 'deposit').title, 'إيداعات المصاريف');
  assert.deepEqual(r('accounts', 'expenses', 'deposit').rows.map((x) => x[1]), ['نقل']); // an added kind is an expense too
  assert.deepEqual(r('accounts', 'payroll', 'withdraw').rows.map((x) => x[2]), [9000]); assert.deepEqual(r('accounts', 'ads', 'withdraw').rows.map((x) => x[3]), ['Meta Ads']);
  assert.deepEqual(r('accounts', 'expenses', 'withdraw').sum, [2]); assert.deepEqual(r('accounts', 'expenses', 'withdraw').dates, ['2026-11-20']);
  assert.deepEqual(r('custody', 'balance', 'deposit').rows.map((x) => x[3]), [1000]); assert.deepEqual(r('custody', 'balance', 'withdraw').rows.map((x) => x[3]), [850]);
  assert.deepEqual(r('custody', 'balance', 'low').rows, [['أوبريشن', 150, 200]]);
  assert.deepEqual(r('accounts', 'real', 'withdraw').rows.map((x) => x[1]), ['أوبريشن', 'الخزنة']); assert.deepEqual(r('accounts', 'real', 'negative').rows, [['الخزنة', -400]]);
  assert.deepEqual(r('accounts', 'summary', 'day').rows, [['2026-11-21', 0, 1250, 2], ['2026-11-20', 1000, 0, 1]]);
  assert.deepEqual(r('accounts', 'makers', 'withdraw').rows, [['2026-11-25', 'Glody', 'عربون', 200, 'الخزنة', 'كريم']]);
  assert.deepEqual(r('accounts', 'makers', 'close_due').rows, [['Glody', 1200]]);
  assert.deepEqual(r('makers', 'accounts', 'withdraw').rows.map((x) => x[0]), ['#10', '#9']); assert.deepEqual(r('makers', 'accounts', 'settle').rows, [['Art Craft', '#77', 5000, 4600, 400, '2026-11-26']]);
});
test('the order\'s and the sub-orders\' changes (order_events — never a free text\'s words), the deleted orders, the removed lines, the statuses of the lines', () => {
  const info = { 2: { date: '2026-11-13', subs: [{ itemId: '21', sid: '902', vendor: 'Glody', prod: 'Cushion', sku: 'A1', qty: 2, ss: 'جاري التنفيذ' }, { itemId: '22', sid: '903', vendor: 'Art Craft', prod: 'Vase', sku: 'B1', qty: 1, ss: 'ملغي' }] } };
  const s = Object.assign({}, src, { orderOf: (id) => info[id] || null, actorName: (u) => ({ u2: 'كريم' })[u] || '', vendorName: (id) => ({ v1: 'Glody' })[id] || '',
    orderEvents: [{ id: 1, at: '2026-11-28T10:00:00Z', order_id: 2, item_id: null, actor: 'u2', kind: 'confirm', old_value: 'غير مؤكد', new_value: 'مؤكد بعربون' },
      { id: 2, at: '2026-11-28T11:00:00Z', order_id: 2, item_id: null, actor: 'u2', kind: 'note', old_value: 'قديم', new_value: 'كلّم العميل على 01012345678' },
      { id: 3, at: '2026-11-28T12:00:00Z', order_id: 2, item_id: 22, actor: 'u2', kind: 'item_status', old_value: 'جاري التنفيذ', new_value: 'ملغي' }],
    deletedOrders: [{ id: 7, number: 7, customer_name: 'نهى', status: 'ملغي', deleted_at: '2026-11-27T10:00:00Z', delete_reason: 'مكرر' }],
    removedLines: [{ id: 30, order_id: 2, vendor_id: 'v1', name: 'Mug', sku: 'C1', qty: 1, updated_at: '2026-11-26T10:00:00Z' }] });
  s.orders = src.orders.map((o) => (o.id === 2 ? Object.assign({}, o, { lines: [{ delivery: 'late' }, { delivery: 'ok' }] }) : o));
  const r = (e, t, st) => R.rowsOfPart(P(e, t, st), s);
  assert.deepEqual(r('orders', 'update', 'edit').rows, [['#2', 'التأكيد', 'غير مؤكد', 'مؤكد بعربون', 'كريم', '2026-11-28'], ['#2', 'الملاحظة', '—', '—', 'كريم', '2026-11-28']]);
  assert.deepEqual(r('subs', 'update', 'edit').rows, [['#2', '#903', 'Vase', 'Art Craft', 'حالة المنتج', 'جاري التنفيذ', 'ملغي', 'كريم', '2026-11-28']]);
  assert.deepEqual(r('orders', 'update', 'delete').rows, [['#7', 'نهى', 'ملغي', '2026-11-27', 'مكرر']]);
  assert.deepEqual(r('subs', 'update', 'delete').rows, [['Glody', '#2', 'Mug', 'C1', 1, '2026-11-26']]);
  assert.deepEqual(r('subs', 'status', 'ملغي').rows.map((x) => x.slice(0, 4)), [['Art Craft', '#2', '#903', 'Vase']]);
  // 0278 (Safwat 21 Dec): «أوردرات ملغية» is gone from «حالة التصنيع» — a cancelled product is a state of the sub-orders
  assert.equal(R.rowsOfPart(P('makers', 'making', 'cancelled'), s), null);
  assert.deepEqual(r('makers', 'subs', 'ملغي').rows.map((x) => x[0]), ['Art Craft']);
  assert.deepEqual(r('makers', 'subs', 'مؤكد').rows.map((x) => x[0]), ['Glody']); // the order confirmed, by its day
  assert.deepEqual(r('subs', 'update', 'new').rows.map((x) => x.slice(0, 5)), [['Glody', '#2', '#902', 1, 2], ['Art Craft', '#2', '#903', 1, 1]]);
});
test('the products\' and the makers\' updates from the activity log (the field names only); the messages by segment; the stock; the alerts of a state no page holds', () => {
  const s = { today: '2026-11-29', vendorName: (id) => ({ v1: 'Glody' })[id] || '', actorName: (u) => ({ u2: 'كريم' })[u] || '',
    log: [{ id: 1, at: '2026-11-28T10:00:00Z', actor: 'u2', action: 'product.trash', entity: 'product', entity_id: '501', new_value: { ids: [501] } },
      { id: 2, at: '2026-11-28T11:00:00Z', actor: 'u2', action: 'product.bulk', entity: 'product', entity_id: '502', new_value: { fields: ['vendor'] } },
      { id: 3, at: '2026-11-27T11:00:00Z', actor: 'u2', action: 'vendor.create', entity: 'vendor', entity_id: 'v1', new_value: null }],
    convs: [{ seg: 'vendors', status: 'مستنية ردنا', handle: 'Glody', platform: 'whatsapp', waiting: 75, unread: 2, assignee: 'منى', lastAt: '2026-11-29T08:00:00Z' },
      { seg: 'comments', status: 'جديدة', handle: 'زائر', platform: 'facebook', waiting: 3, unread: 1, assignee: '—', lastAt: '2026-11-29T09:00:00Z' }],
    stock: [{ name: 'Lamp', sku: 'L1', vendor: 'Glody', sub: '#902', status: 'مفقود', since: '2026-11-25' }, { name: 'Rug', sku: 'R1', vendor: 'Glody', status: 'متاح للبيع', since: '2026-11-01' }],
    consolidations: [{ order: '12', customer: 'هدى', zone: 'T', since: '2026-11-20', subs: [[1], [2]] }, { order: '13', customer: 'نور', zone: 'T', since: '2026-11-28', subs: [[1]] }], consDays: 5,
    alertsOf: (e, t, st) => (e === 'ai' && t === 'info' && st === 'storage' ? [{ title: 'مساحة التخزين', body: 'الداتابيز 82%', at: '2026-11-29T06:00:00Z' }] : []) };
  const r = (e, t, st) => R.rowsOfPart(P(e, t, st), s);
  assert.deepEqual(r('products', 'update', 'trash').rows.map((x) => x.slice(0, 2)), [['501', 'product.trash']]);
  assert.deepEqual(r('products', 'update', 'move').rows.map((x) => x[0]), ['502']); assert.deepEqual(r('makers', 'update', 'add').rows.map((x) => x[0]), ['Glody']);
  assert.deepEqual(r('messages', 'vendors', 'late').rows.map((x) => x[0]), ['Glody']); assert.deepEqual(r('messages', 'comments', 'new').rows.map((x) => x[0]), ['زائر']);
  assert.deepEqual(r('inventory', 'lost', 'new').rows, [['Lamp', 'L1', 'Glody', '#902', '2026-11-25']]); assert.deepEqual(r('inventory', 'consolidation', 'late').rows.map((x) => x[0]), ['#12']);
  assert.deepEqual(r('ai', 'info', 'storage').rows, [['مساحة التخزين', 'الداتابيز 82%', '2026-11-29']]); // «مساحة التخزين» is the developer's «معلومات» now (0197)
  assert.deepEqual(R.rowsOfPart(P('daily', 'summary', 'day'), src).rows[0], ['أوردرات مفتوحة', 3]);
});
// Safwat 1 Dec (his drawing — docs/superpowers/plans/2026-12-02-ai-alerts.md): «الذكاء الاصطناعي › معلومات» by each assistant's role and
// «تحديث» through the general manager
test('«الذكاء الاصطناعي» on the drawing: every state of «معلومات» and «تحديث» is a report; a saved part on an old id reads as its moved one', () => {
  const C = globalThis.IBNotifCatalog;
  for (const t of ['info', 'update']) for (const st of C.statesOf('ai', t, {})) assert.equal(R.reportable('ai', t, st.id), true, t + '.' + st.id);
  const s = { today: '2026-12-02', agentName: (id) => ({ manager: 'المدير العام', dev: 'المبرمج الذكي', buyer: 'الميديا باير الذكي' })[id] || '',
    notes: [{ agent: 'manager', kind: 'update', ref: 'upd:rule:add:abc:20261202091500', title: 'قاعدة جديدة: مفيش إيموجي', at: '2026-12-02T09:15:00Z' },
      { agent: 'manager', kind: 'update', ref: 'upd:agent:edit:def:20261201091500', title: 'مساعد اتعدّل: التشغيل الذكي', at: '2026-12-01T09:15:00Z' },
      { agent: 'manager', kind: 'report', ref: 'team:2026-12-02', title: 'ملخص اليوم', at: '2026-12-02T07:00:00Z' },
      { agent: 'dev', kind: 'problem', ref: 'dev:wp:plugins', title: '3 إضافات محتاجة تحديث', at: '2026-12-02T07:00:00Z' },
      { agent: 'dev', kind: 'problem', ref: 'dev:cron:x', title: 'مهمة مجدولة فشلت', at: '2026-12-02T07:00:00Z' },
      { agent: 'buyer', kind: 'problem', ref: 'pixel:purchase', title: 'البيكسل: مفيش Purchase', at: '2026-12-02T07:00:00Z' }],
    rivalAds: [{ id: 1, page_name: 'Rival Home', title: 'خصم 30%', started_on: '2026-11-30', found_at: '2026-12-01T12:00:00Z' }, { id: 2, page_name: 'Rival Home', title: null, started_on: null, found_at: '2026-12-02T12:00:00Z' }],
    trends: [{ title: 'ديكور بوهو', platform: 'youtube', found_at: '2026-12-02T06:00:00Z' }],
    faults: [{ source: 'مزامنة الموقع', what: 'orders', at: '2026-12-02T05:00:00Z' }] };
  const r = (t, st) => R.rowsOfPart(P('ai', t, st), s);
  assert.deepEqual(r('update', 'rule_add').rows, [['المدير العام', 'تحديث', 'قاعدة جديدة: مفيش إيموجي', '2026-12-02']]); assert.match(r('update', 'rule_add').title, /القواعد — اللي اتضاف/);
  assert.deepEqual(r('update', 'agent_edit').rows.map((x) => x[2]), ['مساعد اتعدّل: التشغيل الذكي']); assert.deepEqual(r('update', 'skill_delete').rows, []);
  assert.deepEqual(r('info', 'wp').rows.map((x) => x[2]), ['3 إضافات محتاجة تحديث']); assert.deepEqual(r('info', 'api').rows.map((x) => x[2]), ['مهمة مجدولة فشلت']); assert.deepEqual(r('info', 'pixel').rows.map((x) => x[0]), ['الميديا باير الذكي']);
  assert.deepEqual(r('info', 'rival_ads').rows, [['Rival Home', '—', '—', '2026-12-02'], ['Rival Home', 'خصم 30%', '2026-11-30', '2026-12-01']]); assert.deepEqual(r('info', 'rival_ads').dates, ['2026-12-02', '2026-12-01']);
  assert.deepEqual(r('info', 'trends').rows.map((x) => x[0]), ['ديكور بوهو']); assert.deepEqual(r('info', 'faults').rows.map((x) => x[0]), ['مزامنة الموقع']); assert.equal(r('info', 'faults').title, 'أعطال النظام');
  // the extra reads each needs (under the member's own rights)
  assert.deepEqual(R.needsOf(P('ai', 'info', 'rival_ads')), ['rival']); assert.deepEqual(R.needsOf(P('ai', 'info', 'trends')), ['mkt']); assert.deepEqual(R.needsOf(P('ai', 'info', 'faults')), ['faults']); assert.deepEqual(R.needsOf(P('ai', 'update', 'rule_add')), []);
  // the first division's ids: the catalogue moves them (IBReportAsk.partsOf / the smart actions read a saved part through it)
  assert.deepEqual(C.moved('faults', 'fault', 'found'), ['ai', 'info', 'faults']); assert.deepEqual(C.moved('ai', 'buyer', 'trends'), ['ai', 'info', 'trends']);
  assert.equal(R.reportable('faults', 'fault', 'found'), false); assert.equal(R.reportable('ai', 'dev', 'wp'), false);
  // what his drawing does not hold is gone (Safwat 3 Dec «امسحها» — 0211): no report reads it any more
  assert.equal(R.reportable('ai', 'stock', 'summary'), false); assert.equal(R.reportable('ai', 'any', 'notes'), false); assert.equal(R.reportable('ai', 'designer', 'campaign'), false);
  // his second drawing (2 Dec): the media buyer's «نشر بوست» is the manager's «تحديث › نشر بوست» (a saved part reads through moved())
  assert.equal(R.reportable('ai', 'buyer', 'post'), false); assert.deepEqual(C.moved('ai', 'buyer', 'post'), ['ai', 'update', 'post_publish']);
  assert.deepEqual(R.needsOf(P('ai', 'update', 'post_publish')), ['mkt']); assert.deepEqual(R.needsOf(P('ai', 'info', 'posts')), ['mkt']);
});
test('his second drawing (2 Dec): «نشر بوست» = the posts published · «أداء المنشورات» = each post and its numbers · «تعديل / حذف بوست» = the manager\'s notes', () => {
  const s = { today: '2026-12-02', agentName: (id) => ({ manager: 'المدير العام' })[id] || '',
    posts: [{ id: 1, name: 'بوست الشموع', platform: 'فيسبوك', kind: 'بوست', src: 'system', published_at: '2026-12-01T10:00:00Z', views: 1200, reach: 1000, likes: 40, comments: 5, shares: 5, eng: 50 },
      { id: 2, name: null, platform: 'انستجرام', kind: 'ريل', src: 'platform', published_at: '2026-12-02T08:00:00Z', views: 500, reach: 0, likes: 10, comments: 0, shares: 0, eng: 0 },
      { id: 3, name: 'اتحذف', platform: 'فيسبوك', kind: 'بوست', src: 'system', published_at: '2026-11-30T08:00:00Z', deleted_at: '2026-12-01T08:00:00Z', views: 9 }],
    notes: [{ agent: 'manager', kind: 'update', ref: 'upd:post:edit:abc:20261202091500', title: 'اتعدّل بوست «بوست الشموع» على فيسبوك', at: '2026-12-02T09:15:00Z' },
      { agent: 'manager', kind: 'update', ref: 'upd:post:delete:def:20261201091500', title: 'اتحذف بوست «اتحذف» على فيسبوك', at: '2026-12-01T09:15:00Z' }] };
  const r = (t, st) => R.rowsOfPart(P('ai', t, st), s);
  const pub = r('update', 'post_publish'); assert.equal(pub.title, 'البوستات اللي اتنشرت');
  assert.deepEqual(pub.rows.map((x) => x[0] + '|' + x[3]), ['ريل|من المنصة مباشرة', 'بوست الشموع|من السيستم'], 'the newest first, the deleted one out');
  const perf = r('info', 'posts'); assert.deepEqual(perf.headers.slice(4), ['المشاهدات', 'الوصول', 'التفاعل', 'نسبة التفاعل']);
  assert.deepEqual(perf.rows.map((x) => x.slice(4)), [[500, 0, 10, '2.0%'], [1200, 1000, 50, '5.0%']]); assert.deepEqual(perf.dates, ['2026-12-02', '2026-12-01']);
  assert.deepEqual(r('update', 'post_edit').rows.map((x) => x[2]), ['اتعدّل بوست «بوست الشموع» على فيسبوك']);
  assert.deepEqual(r('update', 'post_delete').rows.map((x) => x[2]), ['اتحذف بوست «اتحذف» على فيسبوك']);
  assert.equal(JSON.stringify(perf).includes('caption'), false);
});
test('0178 «المبتكرين › حالة المتابعة»: the makers on a label now, «any» = every label — the newest first, each row its day, no note', () => {
  const s = Object.assign({}, src, { makers: [{ name: 'Art Craft', label: 'deposit', labelName: 'عربون', at: '2026-11-20T10:00:00Z' }, { name: 'Glody', label: 'late', labelName: 'عنده تأخير', at: '2026-11-24T10:00:00Z' },
    { name: 'Bian eg', label: null, labelName: '', at: '' }], labelName: (k) => ({ deposit: 'عربون', late: 'عنده تأخير', price: 'تغيير سعر' })[k] || '' });
  const one = R.rowsOfPart(P('makers', 'label', 'deposit'), s);
  assert.deepEqual(one.rows, [['Art Craft', 'عربون', one.rows[0][2]]]); assert.deepEqual(one.headers, ['المبتكر', 'حالة المتابعة', 'من يوم']); assert.match(one.title, /«عربون»/);
  const any = R.rowsOfPart(P('makers', 'label', 'any'), s);
  assert.deepEqual(ids(any), ['Glody', 'Art Craft']); assert.deepEqual(any.dates, ['2026-11-24', '2026-11-20']);
  const none = R.rowsOfPart(P('makers', 'label', 'price'), s); assert.deepEqual(none.rows, []); assert.match(none.title, /«تغيير سعر»/); // a label nobody is on: its name, no rows
  assert.equal(R.reportable('makers', 'label', 'any'), true); assert.equal(R.reportable('makers', 'label', 'l_0123456789'), true); // a label the team added
});
test('a ready request carries its name and its elements by the catalog\'s names', () => {
  const pre = R.requestPre({ name: 'متابعة أوردر متأخر', parts: [P('orders', 'delay', 'late'), P('messages', 'customers', 'waiting')] }, {});
  assert.equal(pre.title, 'متابعة أوردر متأخر');
  assert.equal(pre.details, 'العناصر:\n• الأوردرات الرئيسية › حالة التأخير › متأخر\n• الرسايل › رسايل العملاء › في انتظار الرد');
});

// Safwat 29 Nov — his drawing of «أعضاء الفريق» / «طلبات الفريق» («عشان تستخدمهم في التنبيهات و الاجراءات الذكية»): every state of the
// two elements is a report, with the rows the HR page and the requests' page hold (under the member's rights)
const hrReq = [{ member: 'M03', type: 'إجازة اعتيادية', from: '2026-12-01', to: '2026-12-02', status: 'جديد', ticket: 'TKT-0010' },
  { member: 'M04', type: 'سُلفة', from: '2026-11-29', to: '2026-11-29', status: 'جديد', ticket: 'TKT-0011' }, { member: 'M02', type: 'شغل عن بُعد', from: '2026-11-30', to: '2026-11-30', status: 'قيد المراجعة' }];
const hrOt = [{ member: 'M02', kind: 'hours', date: '2026-11-28', start: '17:10', end: '19:00', minutes: 110, status: 'مستني', ticket: 'TKT-0012' }];
const behind = new Map(hrReq.filter((r) => r.ticket).map((r) => [r.ticket, { type: r.type }]).concat(hrOt.map((o) => [o.ticket, { ot: true }])));
const team = {
  today: '2026-11-29', nowMin: 11 * 60, nowMs: Date.parse('2026-11-29T09:00:00Z'),
  staff: [{ code: 'M02', uid: 'u2', name: 'كريم', role: 'العمليات والشحن' }, { code: 'M03', uid: 'u3', name: 'سارة', role: 'خدمة العملاء' }, { code: 'M04', uid: 'u4', name: 'منى', role: 'الحسابات' },
    { code: 'M01', uid: 'u1', name: 'صفوت', role: 'الإدارة', admin: true }],
  hrToday: { M02: { in: 540, out: null }, M03: { kind: 'leave' }, M04: {} }, startOf: () => '09:00', endOf: () => '17:00',
  attendance: [{ member: 'M02', memberUid: 'u2', date: '2026-11-29', in: 540, out: null, openIn: 540, mins: 0, status: 'حاضر' },
    { member: 'M04', memberUid: 'u4', date: '2026-11-27', in: 545, out: null, openIn: 545, mins: 0, status: 'انصراف ناقص' },
    { member: 'M02', memberUid: 'u2', date: '2026-11-28', in: 530, out: 1030, mins: 500, status: 'منتظم' }],
  hrRequests: hrReq, overtime: hrOt, evals: { M02: { '2026-11': { total: 4 } } },
  memberName: (c) => ({ M01: 'صفوت', M02: 'كريم', M03: 'سارة', M04: 'منى' })[c] || '',
  tickets: [{ id: 'TKT-0010', type: 'internal', title: 'طلب إجازة — سارة · 29/11', status: 'open', createdAt: '2026-11-29T08:00:00Z', lastUpdate: '2026-11-29T08:00:00Z' },
    { id: 'TKT-0011', type: 'internal', title: 'طلب موارد بشرية — منى · 29/11', status: 'open', createdAt: '2026-11-29T08:10:00Z', lastUpdate: '2026-11-29T08:10:00Z' },
    { id: 'TKT-0012', type: 'internal', title: 'وقت إضافي — كريم · 28/11', status: 'in_progress', createdAt: '2026-11-28T17:10:00Z', lastUpdate: '2026-11-26T17:10:00Z' },
    { id: 'TKT-0013', type: 'customer', title: 'عميل اشتكى من التأخير', status: 'waiting', createdAt: '2026-11-20T10:00:00Z', lastUpdate: '2026-11-28T10:00:00Z', followUp: '2026-11-27' },
    { id: 'TKT-0014', type: 'internal', title: 'محتاج لابتوب جديد', status: 'resolved', createdAt: '2026-11-21T10:00:00Z', lastUpdate: '2026-11-28T10:00:00Z', resolution: { outcome: 'اتحلت المشكلة', at: '2026-11-28T10:00:00Z' } }],
  ticketEvents: (t) => (t.id === 'TKT-0013' ? [{ kind: 'event', at: '2026-11-26T10:00:00Z', text: 'غيّر الأولوية لعاجل', actor: { name: 'كريم' }, newValue: 'urgent' },
    { kind: 'event', at: '2026-11-25T10:00:00Z', text: 'الحالة: في انتظار الرد', actor: { name: 'كريم' }, newValue: 'waiting' }] : []),
  leaveTypes: [],
};
team.reqKind = (t) => C.reqKindOf(t.type, behind.get(t.id) || null, team.leaveTypes, t.title);
test('every state of «أعضاء الفريق» and «طلبات الفريق» is a report (his drawings)', () => {
  for (const e of ['team', 'tickets']) for (const t of C.el(e).types) for (const st of C.statesOf(e, t.id, {})) assert.equal(R.reportable(e, t.id, st.id), true, e + '.' + t.id + '.' + st.id);
});
test('«أعضاء الفريق»: who did not clock in today (his start passed, not on leave, not the admin), the open sessions, the overtime, the evaluation, the attendance log', () => {
  const rows = (t, s) => R.rowsOfPart(P('team', t, s), team).rows;
  assert.deepEqual(rows('status', 'no_in'), [['منى', 'الحسابات', '09:00', 'لسه ماسجّلش']]);
  assert.deepEqual(rows('status', 'no_out'), [['منى', '2026-11-27', '09:05']]); // today's open session is not late before his end + an hour
  assert.deepEqual(rows('status', 'ot_start'), [['كريم', '2026-11-28', '17:10', '19:00', 110, 'مستني']]);
  assert.deepEqual(rows('status', 'eval_due').map((x) => x[0]), ['سارة', 'منى', 'صفوت']); // كريم is rated for 2026-11
  assert.deepEqual(rows('update', 'clock_in').map((x) => x.slice(0, 3)), [['كريم', '2026-11-29', '09:00'], ['كريم', '2026-11-28', '08:50'], ['منى', '2026-11-27', '09:05']]);
  assert.deepEqual(rows('update', 'clock_out'), [['كريم', '2026-11-28', '17:10', 8.3]]);
  // past his end + an hour, today's open session is «لم يسجل انصراف» too
  assert.deepEqual(R.rowsOfPart(P('team', 'status', 'no_out'), Object.assign({}, team, { nowMin: 18 * 60 + 5 })).rows.map((x) => x[1]), ['2026-11-29', '2026-11-27']);
});
test('«طلبات الفريق» (his second drawing): «النوع» = the requests of a kind (any status); «تحديث» = new, late, the decisions, edits, in progress, waiting, solved', () => {
  const tk = (t, s) => R.rowsOfPart(P('tickets', t, s), team);
  assert.deepEqual(ids(tk('kind', 'leave')), ['TKT-0010']); assert.equal(tk('kind', 'leave').rows[0][2], 'طلب إجازة'); assert.equal(tk('kind', 'leave').title, 'طلب إجازة');
  assert.deepEqual(ids(tk('kind', 'advance')), ['TKT-0011']); assert.deepEqual(ids(tk('kind', 'ot')), ['TKT-0012']);
  assert.deepEqual(ids(tk('kind', 'special')), ['TKT-0014']); assert.deepEqual(ids(tk('kind', 'rest')), []); // a customer's problem is no kind of «النوع»
  assert.deepEqual(ids(tk('update', 'late')), ['TKT-0012', 'TKT-0013']); assert.deepEqual(ids(tk('update', 'new')), ['TKT-0010', 'TKT-0011']);
  assert.deepEqual(ids(tk('update', 'in_progress')), ['TKT-0012']); assert.deepEqual(ids(tk('update', 'waiting')), ['TKT-0013']);
  const done = tk('update', 'resolved'); assert.deepEqual(ids(done), ['TKT-0014']); assert.deepEqual(done.dates, ['2026-11-28']); assert.equal(done.rows[0][2], 'طلب خاص');
  assert.deepEqual(tk('update', 'edit').rows, [['TKT-0013', 'عميل اشتكى من التأخير', 'مشكلة عميل', 'غيّر الأولوية لعاجل', 'كريم', '2026-11-26']]); // a status change is not an edit
  // «موافقة» / «رفض»: the HR requests and the overtime decided (by the day of the decision)
  const dec = Object.assign({}, team, { hrRequests: hrReq.concat([{ member: 'M03', type: 'إجازة اعتيادية', status: 'موافق', by: 'صفوت', decidedAt: '2026-11-27T10:00:00Z' }, { member: 'M04', type: 'سُلفة', status: 'مرفوض', by: 'صفوت', decidedAt: '2026-11-26T10:00:00Z' }]),
    overtime: hrOt.concat([{ member: 'M02', kind: 'hours', date: '2026-11-25', minutes: 60, status: 'اتضاف', by: 'صفوت', decidedAt: '2026-11-26T09:00:00Z' }, { member: 'M02', kind: 'rest_day', date: '2026-11-22', minutes: 300, status: 'وقت إضافي اترفض', by: 'صفوت', decidedAt: '2026-11-23T09:00:00Z' }]) });
  const ok = R.rowsOfPart(P('tickets', 'update', 'approve'), dec); assert.deepEqual(ok.rows, [['سارة', 'إجازة اعتيادية', 'موافقة', 'صفوت', '2026-11-27'], ['كريم', 'وقت إضافي', 'موافقة', 'صفوت', '2026-11-26']]);
  assert.deepEqual(R.rowsOfPart(P('tickets', 'update', 'reject'), dec).rows.map((x) => x.slice(0, 2)), [['منى', 'سُلفة'], ['كريم', 'شغل يوم راحة']]);
  // a member who sees the ticket only (no HR request behind it on his pages): the server's title says its kind
  const only = Object.assign({}, team, { reqKind: (t) => C.reqKindOf(t.type, null, [], t.title) });
  assert.deepEqual(ids(R.rowsOfPart(P('tickets', 'kind', 'leave'), only)), ['TKT-0010']); assert.deepEqual(ids(R.rowsOfPart(P('tickets', 'kind', 'ot'), only)), ['TKT-0012']);
});


// ---- Safwat 1 Dec (dec1-requests 4.2 / 4.3): the customers' element and «مبيعات» in the accounts element
test('«العملاء»: every customer with a column per filter — the shared filters narrow it; never a phone or an address', () => {
  globalThis.IbtekrCS = loadUmd(new URL('../../app/js/blocks/19-cs-domain.js', import.meta.url));
  globalThis.IBCustomerFilters = loadUmd(new URL('../../app/js/pages/customer-filters.js', import.meta.url));
  const customers = [
    { name: 'عميل أ', phone: '01000000001', address: 'شارع', mood: 'سعيد', orders: 12, total: 15400, channels: ['whatsapp'], createdFrom: 'orders', province: 'القاهرة', lastOrderDays: 3, conversations: 2,
      ratingCount: 2, ratingSat: 5, ratingManners: 4, lastActive: '2026-11-30T09:00:00Z', payments: ['card', 'cod'], confirms: ['deposit'] },
    { name: 'عميل ب', phone: '01000000002', mood: 'متضايق', orders: 2, total: 1800, refused: 1, channels: ['messenger'], createdFrom: 'orders', province: '—', lastOrderDays: 40, conversations: 1 },
    { name: 'عميل ج', phone: '01000000003', orders: 0, total: 0, channels: ['tiktok'], createdFrom: 'manual', conversations: 1 }];
  const all = R.rowsOfPart(P('customers', 'list', 'all'), { customers, today: '2026-12-02' });
  // Safwat 2 Dec (his drawing): every piece of the drawing a column — the team's rating, the last activity, the payment and the confirmation too
  assert.deepEqual(all.headers, ['العميل', 'القنوات', 'تقييم العميل', 'الحالة', 'عدد الأوردرات', 'إجمالي الشراء', 'آخر أوردر', 'التقييم', 'تقييم الفريق', 'آخر نشاط', 'طريقة الدفع', 'حالة التأكيد', 'المحافظة']);
  assert.deepEqual(all.rows, [['عميل أ', 'واتساب، الموقع', 'جيد', 'VIP', 12, 15400, 'من 3 يوم', 5, 4.5, '2026-11-30', 'فيزا، نقدًا عند الاستلام', 'بعربون', 'القاهرة'],
    ['عميل ب', 'فيسبوك، الموقع', 'غير جيد', 'عميل متكرر', 2, 1800, 'من 40 يوم', 4, '—', '—', '—', '—', '—'],
    ['عميل ج', 'تيك توك', 'متوسط', 'استفسار', 0, 0, '—', '—', '—', '—', '—', '—', '—']], 'the biggest buyer first');
  assert.deepEqual([all.sum, all.unit, all.dates], [[5], 'عميل', undefined], 'a list of now: no day per row, so no period');
  assert.equal(JSON.stringify(all).includes('0100000000'), false, 'no phone'); assert.equal(JSON.stringify(all).includes('شارع'), false, 'no address');
  const vip = R.rowsOfPart(P('customers', 'list', 'all'), { customers, custFilters: { stages: ['VIP'], total: ['gt:5000'] } });
  assert.deepEqual(ids(vip), ['عميل أ']); assert.equal(vip.title, 'العملاء — الحالة: VIP · إجمالي الشراء: أكبر من 5,000 ج.م');
  assert.deepEqual(ids(R.rowsOfPart(P('customers', 'list', 'all'), { customers, custFilters: { chans: ['site'], orders: ['lt:6'] } })), ['عميل ب']);
  assert.deepEqual(ids(R.rowsOfPart(P('customers', 'list', 'all'), { customers, today: '2026-12-02', custFilters: { last_order: ['before:30'] } })), ['عميل ب']);
  assert.deepEqual(ids(R.rowsOfPart(P('customers', 'list', 'all'), { customers, custFilters: { pay: ['card'], confirm: ['deposit'] } })), ['عميل أ']);
  // a data type of the drawing read on its own (one state): the same list narrowed by it; every state of the catalogue is a report
  assert.deepEqual(ids(R.rowsOfPart(P('customers', 'total', 'gt:1000'), { customers })), ['عميل أ', 'عميل ب']); assert.deepEqual(ids(R.rowsOfPart(P('customers', 'chans', 'tiktok'), { customers })), ['عميل ج']);
  for (const t of globalThis.IBCustomerFilters.TYPES) for (const [st] of t.states) assert.equal(R.reportable('customers', t.id, st), true, t.id + '.' + st);
  assert.equal(R.reportable('customers', 'total', 'gt:1000'), true); assert.deepEqual(R.needsOf(P('customers', 'pay', 'card')), ['customers']);
  assert.equal(R.partLabel(P('customers', 'total', 'gt:1000'), {}), 'العملاء › إجمالي الشراء › أكبر من 1,000 ج.م');
  assert.deepEqual(R.needsOf(P('customers', 'list', 'all')), ['customers'], 'read through the member\'s own rights when the page has not loaded them');
});

test('«الحسابات › مبيعات»: a row per state from the accounts page\'s own answer — the sales, Ibtekr\'s share, the makers\' and the orders; «دلوقتي» and «أوردرات الفترة» beside the period\'s total', () => {
  const salesSeed = { sales: [{ group: 'completed', orders: 4, sales: 9000, share: 1800 }, { group: 'refunded', orders: 1, sales: 500.5, share: 100.1 }, { group: 'cancelled', orders: 2, sales: 700, share: 140 },
    { group: 'failed', orders: 0, sales: 0, share: 0 }, { group: 'in_progress', orders: 6, sales: 12000, share: 2400 }, { group: 'on_hold', orders: 1, sales: 300, share: 60 }], placed: { orders: 9, sales: 14000, share: 2800 } };
  const row = (st) => R.rowsOfPart(P('accounts', 'sales', st), { salesSeed });
  assert.deepEqual(row('completed').headers, ['الوضع', 'عدد الأوردرات', 'إجمالي قيمة المبيعات', 'حصة إبتكر', 'حصة المبتكرين']);
  assert.deepEqual(row('completed').rows, [['مكتمل', 4, 9000, 1800, 7200]]); assert.deepEqual(row('refunded').rows, [['مرتجع', 1, 500.5, 100.1, 400.4]]);
  assert.deepEqual(row('in_progress').rows, [['تحت التنفيذ (دلوقتي)', 6, 12000, 2400, 9600]]); assert.deepEqual(row('on_hold').rows, [['معلق (دلوقتي)', 1, 300, 60, 240]]);
  assert.deepEqual(row('placed').rows, [['أوردرات الفترة', 9, 14000, 2800, 11200]]);
  assert.deepEqual(['completed', 'refunded', 'cancelled', 'failed', 'on_hold', 'in_progress', 'placed'].map((st) => row(st).tot[0]), [true, true, true, true, false, false, false]);
  const r = row('completed'); assert.deepEqual([r.sum, r.ranged, r.main, r.unit], [[1, 2, 3, 4], true, 2, 'أوردر']);
  assert.deepEqual(R.rowsOfPart(P('accounts', 'sales', 'completed'), {}).rows, [], 'before the period\'s answer arrives: no row');
  assert.deepEqual(R.needsOf(P('accounts', 'sales', 'failed')), ['sales']);
});

// Safwat 2 Dec — «القيم» of the main orders (docs/superpowers/plans/2026-12-02-orders-value.md): a number typed with a state
test('a typed number: its type by the catalogue, what was typed read (Arabic digits, separators), the two bounds joined and said', () => {
  assert.equal(R.numType('orders', 'value').label, 'القيم'); assert.equal(R.numType('orders', 'status'), null);
  assert.equal(R.numType('customers', 'total'), null, 'the customers\' typed filters are their own (IBCustomerFilters)'); assert.equal(R.numType('', ''), null);
  assert.deepEqual([R.numClean('٢٬٥٠٠'), R.numClean(' 1,500.50 '), R.numClean(''), R.numClean('abc'), R.numClean('12.345'), R.numClean('-5')], ['2500', '1500.5', '', null, null, null]);
  assert.deepEqual(R.numPair('gt:1000'), { gt: 1000, lt: null }); assert.deepEqual(R.numPair(['lt:5000', 'gt:١٠٠٠']), { gt: 1000, lt: 5000 }); assert.deepEqual(R.numPair('gt:1000&lt:5000'), { gt: 1000, lt: 5000 });
  assert.deepEqual(R.numPair('gt'), { gt: null, lt: null }); assert.deepEqual(R.numPair('gt:x'), { gt: null, lt: null }); assert.deepEqual(R.numPair(null), { gt: null, lt: null }); assert.deepEqual(R.numPair('eq:5'), { gt: null, lt: null });
  assert.equal(R.numJoin(['lt:5000', 'gt:1000']), 'gt:1000&lt:5000'); assert.equal(R.numJoin(['gt:0']), 'gt:0'); assert.equal(R.numJoin(['gt', 'lt']), '');
  assert.equal(R.numText('gt:1000', 'ج.م'), 'أكبر من 1,000 ج.م'); assert.equal(R.numText('gt:1000&lt:5000.5', 'ج.م'), 'أكبر من 1,000 ج.م وأصغر من 5,000.5 ج.م');
  assert.equal(R.numText('lt:20'), 'أصغر من 20'); assert.equal(R.numText('gt'), 'أكبر من'); assert.equal(R.numText('lt'), 'أصغر من');
  assert.deepEqual(R.NUM_OPS, [['gt', 'أكبر من'], ['lt', 'أصغر من']]);
});

test('«الأوردرات الرئيسية › القيم»: the orders over / under the number typed, with the orders\' own columns', () => {
  const s2 = { orders: [{ id: 1, customer: 'أ', total: 900 }, { id: 2, customer: 'ب', total: 1000 }, { id: 3, customer: 'ج', total: 2500 }], orderOf: () => ({}) };
  assert.equal(R.reportable('orders', 'value', 'gt'), true); assert.equal(R.reportable('orders', 'value', 'lt'), true);
  const over = R.rowsOfPart({ element: 'orders', type: 'value', state: 'gt:1000' }, s2);
  assert.equal(over.title, 'أوردرات قيمتها أكبر من 1,000 ج.م'); assert.deepEqual(over.rows.map((r) => r[0]), ['#3']); assert.equal(over.headers[0], 'رقم الأوردر'); assert.deepEqual(over.sum, [12, 13]);
  assert.deepEqual(R.rowsOfPart({ element: 'orders', type: 'value', state: 'lt:1000' }, s2).rows.map((r) => r[0]), ['#1']);
  assert.deepEqual(R.rowsOfPart({ element: 'orders', type: 'value', state: 'gt:900&lt:2500' }, s2).rows.map((r) => r[0]), ['#2']);
  assert.equal(R.partLabel({ element: 'orders', type: 'value', state: 'gt:2000' }), 'الأوردرات الرئيسية › القيم › أكبر من 2,000 ج.م');
  assert.deepEqual(R.needsOf({ element: 'orders', type: 'value', state: 'gt:1' }), [], 'read from the orders on the pages — nothing more to load');
});


// Safwat 5 Dec («المنتجات › التفاصيل» — 2026-12-05-products-types.md phase B, 0221): a detail kept with the values picked under it
// ('price:1000..3000' — both bounds count; 'colors:Black|Beige' — any of them); the details of one part read together (AND), a column each
test('«المنتجات › التفاصيل»: the details parsed, joined (the catalogue\'s order) and said; the products that pass all of them, a column per detail', () => {
  assert.equal(R.detType('products', 'details').label, 'التفاصيل'); assert.equal(R.detType('products', 'stock'), null); assert.equal(R.numType('products', 'details'), null);
  assert.deepEqual(R.detParse(['price:1000..3000', 'colors:Black|Beige|Black', 'size', 'weight:..٥', 'bogus:1']), { price: { from: 1000, to: 3000 }, colors: ['Black', 'Beige'], size: true, weight: { from: null, to: 5 } });
  assert.deepEqual(R.detParse('price:..'), { price: true }, 'no bound = every price');
  const st = R.detJoin(['colors:Black|Beige', 'price:1000..3000', 'size']);
  assert.equal(st, 'price:1000..3000&size&colors:Black|Beige');
  assert.equal(R.detText(st), 'السعر من 1,000 لحد 3,000 ج.م · المقاس · الألوان: Black، Beige');
  assert.equal(R.detText('weight:2..'), 'الوزن من 2 كجم');
  const products = [{ name: 'كرسي', sku: 'A1', cats: ['Home'], price: 1500, weight: '2.5', attrs: { colors: ['black'], size: ['40×180 cm'] }, vendorId: 1 },
    { name: 'فازة', sku: 'A2', cats: [], price: 900, attrs: { colors: ['Black'] } }, { name: 'سجادة', sku: 'A3', price: 2000, attrs: { colors: ['أحمر'] } },
    { name: 'من غير سعر', sku: 'A4', price: null, attrs: { colors: ['Black'] } }];
  const r = R.rowsOfPart({ element: 'products', type: 'details', state: st }, { products, vendorName: () => 'مبتكر' });
  assert.deepEqual(r.headers, ['المنتج', 'SKU', 'القسم', 'السعر', 'المقاس', 'الألوان', 'المبتكر']);
  assert.deepEqual(r.rows, [['كرسي', 'A1', 'Home', 1500, '40×180 cm', 'black', 'مبتكر']], 'the price in range, a colour picked (any case); not the cheap one, the red one or the one with no price');
  // a detail alone = every product with its column; the weight read from what the site keeps («2.5 kg»)
  assert.deepEqual(R.rowsOfPart({ element: 'products', type: 'details', state: 'weight' }, { products: [{ name: 'x', sku: 'B', weight: '2.5 kg' }, { name: 'y', sku: 'C' }] }).rows, [['x', 'B', '', 2.5, '—'], ['y', 'C', '', '—', '—']]);
  assert.equal(R.partLabel({ element: 'products', type: 'details', state: 'style:Bohemian' }), 'المنتجات › التفاصيل › الستايل: Bohemian');
  for (const s of ['price', 'size', 'colors', 'material', 'weight', 'style']) assert.equal(R.reportable('products', 'details', s), true, s);
});

// Instinct's review (26 Dec — the PR after 2026-12-26-dashboard-roles-tiles.md): a saved customers' card drawn while the customer-service
// adapter's first read is on its way waits for that answer — it read no customer at all and kept a 0 for its minute
test('«العملاء» before their page answered: gatherFor waits for the first read on its way, not for a light reload of a list held', async () => {
  globalThis.IbtekrCS = loadUmd(new URL('../../app/js/blocks/19-cs-domain.js', import.meta.url));
  globalThis.IBCustomerFilters = loadUmd(new URL('../../app/js/pages/customer-filters.js', import.meta.url));
  const keep = { ready: globalThis.IBAgentReady, sb: globalThis.IBSupabase, cs: globalThis.IBCS };
  try {
    globalThis.IBAgentReady = R; globalThis.IBSupabase = { client: {} };
    let st = 'loading'; const data = { customers: [], convs: [] };
    globalThis.IBCS = { state: () => st, data, load: async () => { throw new Error('a second read is never started'); } };
    const part = [{ element: 'customers', type: 'total', states: ['gt:1000'], items: [] }];
    setTimeout(() => { data.customers = [{ name: 'عميل أ', total: 15400, orders: 12, channels: [] }, { name: 'عميل ب', total: 800, orders: 1, channels: [] }]; st = 'ready'; }, 300);
    const s = await D.gatherFor(part, null);
    assert.equal(s.customers.length, 2, 'the answer of the read on its way');
    assert.deepEqual(ids(R.rowsOfPart({ element: 'customers', type: 'total', state: 'gt:1000', items: [] }, s)), ['عميل أ']);
    // a light reload of a list already held: no wait — the list it holds
    st = 'loading'; const t0 = Date.now(); const s2 = await D.gatherFor(part, null);
    assert.equal(s2.customers.length, 2); assert.ok(Date.now() - t0 < 140, 'not waited for');
  } finally { globalThis.IBAgentReady = keep.ready; globalThis.IBSupabase = keep.sb; globalThis.IBCS = keep.cs; }
});
