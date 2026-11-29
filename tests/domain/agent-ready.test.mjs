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
test('only a state with a list can be a report; an event cannot', () => {
  assert.equal(R.reportable('orders', 'delay', 'late'), true); assert.equal(R.reportable('orders', 'status', 'أي حالة'), true);
  assert.equal(R.reportable('orders', 'update', 'new'), false); assert.equal(R.rowsOfPart(P('orders', 'update', 'new'), src), null);
  // every reader names an element and a type of the catalog (a key that drifts from the catalog is caught here)
  for (const k of Object.keys(R._test.READERS)) { const [e, t, s] = k.split('.'); assert.ok(C.typeOf(e, t), k); if (s !== '*') assert.ok(C.stateOf(e, t, s, {}), k); }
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
test('every state of «أعضاء الفريق» and «طلبات الفريق» is a report (his drawing)', () => {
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
  assert.deepEqual(rows('update', 'req_special').map((x) => x.slice(0, 2)), [['كريم', 'شغل عن بُعد']]);
  assert.deepEqual(rows('update', 'req_leave').map((x) => x[0]), ['سارة']); assert.deepEqual(rows('update', 'req_advance').map((x) => x[0]), ['منى']);
  // past his end + an hour, today's open session is «لم يسجل انصراف» too
  assert.deepEqual(R.rowsOfPart(P('team', 'status', 'no_out'), Object.assign({}, team, { nowMin: 18 * 60 + 5 })).rows.map((x) => x[1]), ['2026-11-29', '2026-11-27']);
});
test('«طلبات الفريق»: each kind\'s new / late requests, «كل الطلبات», and «تحديث» — edits, in progress, waiting, solved', () => {
  const tk = (t, s) => R.rowsOfPart(P('tickets', t, s), team);
  assert.deepEqual(ids(tk('leave', 'new')), ['TKT-0010']); assert.equal(tk('leave', 'new').rows[0][2], 'طلب إجازة');
  assert.deepEqual(ids(tk('advance', 'new')), ['TKT-0011']); assert.deepEqual(ids(tk('customer', 'new')), []);
  assert.deepEqual(ids(tk('ot', 'late')), ['TKT-0012']); // nothing changed on it for 48 hours
  assert.deepEqual(ids(tk('customer', 'late')), ['TKT-0013']); // its follow-up day passed
  assert.deepEqual(ids(tk('type', 'late')), ['TKT-0012', 'TKT-0013']); assert.deepEqual(ids(tk('type', 'new')), ['TKT-0010', 'TKT-0011']);
  assert.deepEqual(ids(tk('special', 'new')), []); assert.equal(tk('special', 'new').title, 'طلب خاص — طلبات جديدة');
  assert.deepEqual(ids(tk('update', 'in_progress')), ['TKT-0012']); assert.deepEqual(ids(tk('update', 'waiting')), ['TKT-0013']);
  const done = tk('update', 'resolved'); assert.deepEqual(ids(done), ['TKT-0014']); assert.deepEqual(done.dates, ['2026-11-28']); assert.equal(done.rows[0][2], 'طلب خاص');
  assert.deepEqual(tk('update', 'edit').rows, [['TKT-0013', 'عميل اشتكى من التأخير', 'مشكلة عميل', 'غيّر الأولوية لعاجل', 'كريم', '2026-11-26']]); // a status change is not an edit
  // a member who sees the ticket only (no HR request behind it on his pages): the server's title says its kind
  const only = Object.assign({}, team, { reqKind: (t) => C.reqKindOf(t.type, null, [], t.title) });
  assert.deepEqual(ids(R.rowsOfPart(P('tickets', 'leave', 'new'), only)), ['TKT-0010']); assert.deepEqual(ids(R.rowsOfPart(P('tickets', 'ot', 'late'), only)), ['TKT-0012']);
});
