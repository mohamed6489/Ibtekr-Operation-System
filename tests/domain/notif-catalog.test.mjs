import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// The notifications' new structure (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-notifications.md, 0157): the catalogue (element ›
// type › state) is one file for the page and the engine; the rule's checks, the timing (state / event / due), and the engine's pure part
// (who receives, the renewal, the visibility).
const page = new URL('../../app/js/pages/notif-catalog.js', import.meta.url); const server = new URL('../../supabase/functions/_shared/notif-catalog.js', import.meta.url);
await import(page.href); const C = globalThis.IBNotifCatalog;
const E = await import(new URL('../../supabase/functions/_shared/notif-engine.js', import.meta.url).href);
const J = (v) => JSON.parse(JSON.stringify(v));

test('the page and the engine read the same catalogue, byte for byte', () => {
  assert.equal(readFileSync(page, 'utf8'), readFileSync(server, 'utf8'));
});

test('the catalogue: every element has types and states; a state\'s kind; a `dyn` type reads the system\'s list', () => {
  for (const e of C.ELEMENTS) { assert.ok(e.types.length, e.id); for (const t of e.types) assert.ok(t.states.length, e.id + '.' + t.id); }
  assert.equal(C.kindOf({ element: 'orders', type: 'confirm', state: 'غير مؤكد' }), 'state');
  assert.equal(C.kindOf({ element: 'orders', type: 'update', state: 'new' }), 'event');
  assert.equal(C.kindOf({ element: 'accounts', type: 'payroll', state: 'due' }), 'due');
  assert.equal(C.kindOf({ element: 'ai', type: 'update', state: 'rule_add' }), 'event');
  assert.deepEqual(J(C.statesOf('orders', 'status', { order: ['جاري التنفيذ', 'حالة مضافة'] }).map((s) => s.id)), ['جاري التنفيذ', 'حالة مضافة'], 'the added statuses are states too');
  // 0178 (Safwat 29 Nov): «المبتكرين › حالة المتابعة» — «أي حالة متابعة» first, then the list's [key, name] pairs (the seven seeded without a list)
  assert.deepEqual(J(C.statesOf('makers', 'label', { makerLabel: [['late', 'عنده تأخير'], ['l_0123456789', 'مستني صور']] }).map((s) => [s.id, s.label, s.kind])),
    [['any', 'أي حالة متابعة', 'event'], ['late', 'عنده تأخير', 'event'], ['l_0123456789', 'مستني صور', 'event']]);
  assert.deepEqual(J(C.statesOf('makers', 'label', {}).map((s) => s.label)), ['أي حالة متابعة', 'عنده تأخير', 'عربون', 'منتج مفقود', 'استبدال', 'إصدار بوليصة', 'منتجات جديدة', 'تغيير سعر']);
  assert.equal(C.kindOf({ element: 'makers', type: 'label', state: 'l_0123456789' }), 'event');
  assert.equal(C.elementOfKind('hr.overtime'), 'team'); assert.equal(C.elementOfKind('marketing'), 'ai'); assert.equal(C.elementOfKind('xyz'), null);
});

// Safwat 29 Nov — his second drawing («ف اعضاء الفريق هنشيل الطلبات و نحطها ف مكانها الصح اللي هو نوع الطلب ف طلبات الفريق»;
// docs/superpowers/plans/2026-11-29-alerts-reports.md decision 1)
test('«أعضاء الفريق» = the attendance; «طلبات الفريق» = «النوع» (a new request of each kind) and «تحديث» — his second drawing', () => {
  const lb = (e) => J(C.el(e).types.map((t) => [t.label, t.states.map((x) => x.label)]));
  assert.deepEqual(lb('team'), [['حالة', ['التقييم الشهري', 'لم يسجل حضور', 'بدء وقت إضافي', 'لم يسجل انصراف']], ['تحديث', ['تسجيل الحضور', 'تسجيل الانصراف', 'إضافة عضو', 'حذف عضو', 'تعديل عضو', 'وقف عضو', 'تنشيط عضو', 'تغيير صلاحيات']]]); // + the members' own changes (Safwat 2 Dec)
  assert.deepEqual(lb('tickets'), [['النوع', ['طلب إجازة', 'طلب سلفة', 'طلب فترة راحة', 'طلب خاص', 'طلب وقت إضافي']],
    ['تحديث', ['موافقة', 'تعديل طلب', 'جاري العمل', 'في انتظار الرد', 'تم الحل', 'طلبات متأخرة', 'طلبات جديدة', 'رفض']]]);
  assert.deepEqual(J(C.el('tickets').types.find((t) => t.id === 'kind').states.map((s) => s.id)), J(C.KIND_STATES));
  assert.ok(!C.el('tickets').types.some((t) => t.dyn));
  assert.equal(C.kindOf({ element: 'tickets', type: 'kind', state: 'leave' }), 'event'); assert.equal(C.kindOf({ element: 'tickets', type: 'update', state: 'late' }), 'state');
  assert.equal(C.kindOf({ element: 'tickets', type: 'update', state: 'approve' }), 'event');
  assert.equal(C.ruleError({ name: 'إجازات جديدة', element: 'tickets', type: 'kind', state: 'leave', at: '09:00', repeat: '24h', show: 'until_read', hours: 2, roles: ['admin'], channels: ['bell'] }, {}), null);
  assert.equal(C.ruleError({ name: 'قديم', element: 'team', type: 'update', state: 'req_leave', at: '09:00', repeat: '24h', show: 'until_read', hours: 2, roles: ['admin'], channels: ['bell'] }, {}), 'اختار الوضع');
});
test('moved: the first drawing\'s ids on the second (the saved smart actions; 0179 moves the saved rules the same way)', () => {
  assert.deepEqual(J(C.moved('tickets', 'type', 'late')), ['tickets', 'update', 'late']); assert.deepEqual(J(C.moved('tickets', 'type', 'new')), ['tickets', 'update', 'new']);
  assert.deepEqual(J(C.moved('tickets', 'leave', 'new')), ['tickets', 'kind', 'leave']); assert.deepEqual(J(C.moved('tickets', 'ot', 'late')), ['tickets', 'update', 'late']);
  assert.deepEqual(J(C.moved('tickets', 'customer', 'new')), ['tickets', 'update', 'new']); assert.deepEqual(J(C.moved('team', 'update', 'req_advance')), ['tickets', 'kind', 'advance']);
  assert.deepEqual(J(C.moved('team', 'update', 'clock_in')), ['team', 'update', 'clock_in']); assert.deepEqual(J(C.moved('orders', 'delay', 'late')), ['orders', 'delay', 'late']);
  // every moved id is in the catalogue
  for (const [e, t, s] of [C.moved('tickets', 'type', 'new'), C.moved('tickets', 'rest', 'new'), C.moved('team', 'update', 'req_special')]) assert.ok(C.stateOf(e, t, s, {}), e + '.' + t + '.' + s);
});
test('a team request\'s kind: a problem by its type; an internal one by the HR request / overtime behind it, else its title, else «طلب خاص»', () => {
  assert.equal(C.reqKindOf('customer'), 'customer'); assert.equal(C.reqKindOf('vendor', { type: 'سُلفة' }), 'vendor');
  assert.equal(C.reqKindOf('internal', { type: 'إجازة اعتيادية' }), 'leave'); assert.equal(C.reqKindOf('internal', { type: 'مرضي' }, ['مرضي']), 'leave');
  assert.equal(C.reqKindOf('internal', { type: 'سُلفة' }), 'advance'); assert.equal(C.reqKindOf('internal', { type: 'فترة راحة' }), 'rest');
  assert.equal(C.reqKindOf('internal', { ot: true }), 'ot'); assert.equal(C.reqKindOf('internal', { type: 'شغل عن بُعد' }), 'special');
  // the HR request not read (a member who sees the ticket only): the server's title — hr_req_family / 0069
  assert.equal(C.reqKindOf('internal', null, [], 'طلب إجازة — سارة · 29/11'), 'leave'); assert.equal(C.reqKindOf('internal', null, [], 'طلب فترة راحة — منى · 29/11'), 'rest');
  assert.equal(C.reqKindOf('internal', null, [], 'وقت إضافي — كريم · 28/11'), 'ot'); assert.equal(C.reqKindOf('internal', null, [], 'يوم راحة/عطلة — كريم · 28/11'), 'ot');
  assert.equal(C.reqKindOf('internal', null, [], 'محتاج لابتوب جديد'), 'special'); assert.equal(C.reqKindOf('internal'), 'special');
  assert.deepEqual(J(C.KIND_STATES), C.REQ_KINDS.map((k) => k[0]).filter((k) => k !== 'customer' && k !== 'vendor').sort((a, b) => C.KIND_STATES.indexOf(a) - C.KIND_STATES.indexOf(b))); // «النوع» = the internal kinds
});
test('ruleError: the form\'s checks in Arabic (the server checks the shape again)', () => {
  const ok = { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', days: [], show: 'until_state', hours: 0, roles: ['cs'], channels: ['bell'], template: '' };
  assert.equal(C.ruleError(ok), null);
  assert.equal(C.ruleError({ ...ok, name: '' }), 'اكتب اسم التنبيه');
  assert.equal(C.ruleError({ ...ok, element: 'nope' }), 'اختار العنصر');
  assert.equal(C.ruleError({ ...ok, state: 'x' }), 'اختار الوضع');
  assert.equal(C.ruleError({ ...ok, repeat: 'days', days: [] }), 'اختار أيام الشهر (من 1 لـ 29)');
  // Safwat 3 Dec (2026-12-03-alert-timing.md): the days 1–29 (in every month), «لحظي» without days, the level in its list
  assert.equal(C.ruleError({ ...ok, repeat: 'days', days: [1, 29] }), null);
  assert.equal(C.ruleError({ ...ok, repeat: 'days', days: [30] }), 'اختار أيام الشهر (من 1 لـ 29)');
  assert.equal(C.ruleError({ ...ok, instant: true, repeat: 'days', days: [5] }), '«لحظي» مالوش أيام — اختار «ميعاد ويوم محدد»');
  assert.equal(C.ruleError({ ...ok, audience: 'manager' }), null); assert.equal(C.ruleError({ ...ok, audience: 'employee' }), null);
  assert.equal(C.ruleError({ ...ok, audience: 'boss' }), 'اختار المستوى (الكل · مدير · موظف)');
  assert.equal(C.ruleError({ ...ok, show: 'fixed', hours: 5 }), 'اختار المدة');
  assert.equal(C.ruleError({ ...ok, roles: [] }), 'اختار المستلم (دور واحد على الأقل)');
  assert.equal(C.ruleError({ ...ok, template: '<b>' }), 'قالب الرسالة لحد 500 حرف من غير < >');
  assert.deepEqual(J(C.render({ name: 'تنبيه', template: '{الرقم} — {التفاصيل}' }, { ref: 'IB-1', line: 'متأخر' })), { title: 'تنبيه — IB-1', body: 'IB-1 — متأخر' });
});

test('the timing: a state / due rule by its time and its repeat; an event rule every tick from its time (on its days)', () => {
  const st = { element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h' };
  assert.equal(C.runs(st, { day: '2026-11-24', min: 8 * 60 }, null), false, 'before its time');
  assert.equal(C.runs(st, { day: '2026-11-24', min: 9 * 60 }, null), true);
  assert.equal(C.runs(st, { day: '2026-11-24', min: 10 * 60 }, '2026-11-24T07:00:00Z'), false, 'ran today');
  assert.equal(C.runs({ ...st, repeat: '48h' }, { day: '2026-11-25', min: 600 }, '2026-11-24T07:00:00Z'), false);
  assert.equal(C.runs({ ...st, repeat: 'once' }, { day: '2026-12-24', min: 600 }, '2026-11-24T07:00:00Z'), false);
  assert.equal(C.runs({ ...st, repeat: 'monthly' }, { day: '2026-12-01', min: 600 }, '2026-11-24T07:00:00Z'), true);
  const ev = { element: 'orders', type: 'update', state: 'new', at: '08:00', repeat: '24h' };
  assert.equal(C.runs(ev, { day: '2026-11-24', min: 9 * 60 }, '2026-11-24T06:45:00Z'), true, 'every tick');
  assert.equal(C.runs({ ...ev, repeat: 'days', days: [1, 15] }, { day: '2026-11-24', min: 600 }, null), false, 'not one of its days');
});

const roles = [{ id: 'admin', permissions: {} }, { id: 'cs', permissions: { 'orders.view': 'F', 'hr.view': 'P' } }, { id: 'ops', permissions: { 'orders.view': 'P' } }];
const M = (id, role, x = {}) => ({ id, name: id, role_id: role, status: 'active', ...x });
test('permOf: the admin F, the member\'s own setting first, the best of the primary role (its level) and the extra roles', () => {
  assert.equal(E.permOf(M('a', 'admin'), roles, 'orders.view'), 'F');
  assert.equal(E.permOf(M('c', 'cs'), roles, 'orders.view'), 'F');
  assert.equal(E.permOf(M('o', 'ops'), roles, 'orders.view'), 'P');
  assert.equal(E.permOf(M('o', 'ops', { extra_roles: ['cs'] }), roles, 'orders.view'), 'F');
  assert.equal(E.permOf(M('o', 'ops', { custom_perms: { 'orders.view': 'N' } }), roles, 'orders.view'), 'N');
});

test('writePlan: the rule\'s roles who see the page whole; a partial page only for the entities that name him; a state renews, an event never twice', () => {
  const rule = { id: 'r', section_id: 's', name: 'أوردر', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['cs', 'ops', 'admin'], show: 'until_state', hours: 0 };
  const members = [M('a', 'admin'), M('c', 'cs'), M('o', 'ops'), M('x', 'cs', { status: 'suspended' })];
  const p = E.writePlan({ rule, ents: [{ id: 'o:1', line: 'x' }, { id: 'o:2', line: 'y', users: ['o'] }], existing: [{ id: 9, entity_id: 'o:1', user_id: 'c', hide_at: null }], members, roles, now: '2026-11-24T08:00:00Z' });
  assert.deepEqual(J(p.inserts.map((r) => r.entity_id + '|' + r.user_id).sort()), ['o:1|a', 'o:1|c', 'o:2|a', 'o:2|c', 'o:2|o'].sort(), 'ops (P) gets o:2 that names him only');
  assert.deepEqual(J(p.retire), [9], 'the state renews: the old row leaves the bell');
  const ev = E.writePlan({ rule: { ...rule, type: 'update', state: 'new' }, ents: [{ id: 'n:1', line: 'x' }], existing: [{ id: 5, entity_id: 'n:1', user_id: 'c', hide_at: null }], members, roles, now: '2026-11-24T08:00:00Z' });
  assert.deepEqual(J(ev.inserts.map((r) => r.user_id)), ['a'], 'an event is written once per member');
  const fixed = E.writePlan({ rule: { ...rule, show: 'fixed', hours: 12, roles: ['admin'] }, ents: [{ id: 'o:1' }], existing: [], members, roles, now: '2026-11-24T08:00:00Z' });
  assert.equal(fixed.inserts[0].hide_at, '2026-11-24T20:00:00.000Z');
  const only = E.writePlan({ rule: { ...rule, element: 'tickets', type: 'update', state: 'new', roles: ['cs', 'admin'] }, ents: [{ id: 't:1', users: ['z'], only: true }], existing: [], members, roles, now: '2026-11-24T08:00:00Z' });
  assert.deepEqual(J(only.inserts.map((r) => r.user_id)), ['a'], '`only`: the named members and the admin');
  const ai = E.writePlan({ rule: { ...rule, element: 'ai', type: 'update', state: 'rule_add', roles: ['cs', 'ops', 'admin'] }, ents: [{ id: 'note:1', users: ['o'] }], existing: [], members, roles, now: '2026-11-24T08:00:00Z' });
  assert.deepEqual(J(ai.inserts.map((r) => r.user_id).sort()), ['a', 'o'], 'an element with no page: its users and the admin only');
});

test('hidePlan: until the state changes (+ its hours) · until read (+ its hours) · an inactive rule now; an event\'s «until the state» = until read', () => {
  const now = '2026-11-24T10:00:00.000Z'; const base = { id: 'r', element: 'orders', type: 'confirm', state: 'غير مؤكد', show: 'until_state', hours: 4, active: true };
  const A = [{ id: 1, entity_id: 'o:1', at: '2026-11-24T08:00:00Z', hide_at: null }, { id: 2, entity_id: 'o:2', at: '2026-11-24T08:00:00Z', hide_at: null }];
  assert.deepEqual(J(E.hidePlan({ rule: base, alerts: A, inState: new Set(['o:1']), reads: new Map(), now })), [{ id: 2, hide_at: '2026-11-24T14:00:00.000Z' }]);
  assert.deepEqual(J(E.hidePlan({ rule: { ...base, show: 'until_read', hours: 2 }, alerts: A, inState: null, reads: new Map([['1', '2026-11-24T09:00:00Z']]), now })), [{ id: 1, hide_at: '2026-11-24T11:00:00.000Z' }]);
  assert.equal(E.hidePlan({ rule: { ...base, active: false }, alerts: A, inState: null, reads: new Map(), now }).length, 2);
  assert.deepEqual(J(E.hidePlan({ rule: { ...base, type: 'update', state: 'new', hours: 0 }, alerts: A, inState: null, reads: new Map([['2', '2026-11-24T09:30:00Z']]), now })), [{ id: 2, hide_at: '2026-11-24T09:30:00.000Z' }]);
});

// the maker's card (Safwat 25 Nov — bell-redesign decision 19: «الكارت ثابت و الحالات بس اللي تتغير»): every alert of the makers' element
// is one card — his name and phone, the state with its tone, his sub-orders and pieces (or the amount), and the numbers to copy
test('the maker\'s card: one template for every state of the makers\' element; the numbers digits only; the phone only from the page', () => {
  assert.equal(C.isMakerRule({ element: 'makers' }), true); assert.equal(C.isMakerRule({ element: 'orders' }), false);
  assert.equal(C.templateOf({ element: 'makers', type: 'making', template: '' }), C.MAKER_TPL);
  assert.equal(C.templateOf({ element: 'makers', type: 'accounts', template: '{الاسم}' }), '{الاسم}'); // the admin's own template wins
  assert.ok(C.varsOf({ element: 'makers' }).includes('أرقام_الأوردرات')); assert.ok(!C.varsOf({ element: 'tickets' }).includes('أرقام_الأوردرات'));
  assert.deepEqual(C.numsOf(['9101', '#9102', 'IB-9103', null, '', 'abc']), ['9101', '9102', '9103']);
  assert.equal(C.numsOf(Array.from({ length: 40 }, (_, i) => String(i + 1))).length, C.NUMS_MAX);
  const late = { g: 'vendor', gid: 'v1', gname: 'Glody', n: 2, pcs: 3, st: 'late', sk: 'late', nums: ['9101', '9102'], v: { n: 'Glody', s: 'متأخر' } };
  const L = J(C.cardLines(C.MAKER_TPL, C.alertVars(late, '', '01012345678')));
  assert.deepEqual(L.map((x) => x.map((p) => p.kind)), [['name', 'phone'], ['state', 'subs', 'chip'], ['nums']]);
  assert.deepEqual(L[1].map((p) => p.text), ['متأخر', '2 أوردر فرعي', '3 قطع']);
  assert.deepEqual(L[1][0].items, [{ t: 'متأخر', d: 'late' }]); assert.deepEqual(L[2][0].items, [{ n: '9101', d: 'late' }, { n: '9102', d: 'late' }]);
  // a withdrawal: no sub-orders — the state and the amount; no phone on the page = no phone part
  const wd = J(C.cardLines(C.MAKER_TPL, C.alertVars({ g: 'vendor', gid: 'v1', gname: 'Glody', sk: 'withdraw', sm: '1,200 ج.م', v: { n: 'Glody', s: 'طلب سحب' } }, '', '')));
  assert.deepEqual(wd.map((x) => x.map((p) => p.text)), [['Glody'], ['طلب سحب', '1,200 ج.م']]);
  // a confirmed order: green; the sample of the rule's form is the same card
  const ok = J(C.cardLines(C.MAKER_TPL, C.alertVars({ g: 'vendor', gname: 'Glody', n: 1, sk: 'confirmed', nums: ['9301'], v: { s: 'أوردر مؤكد' } }, '', '')));
  assert.equal(ok[1][0].items[0].d, 'ok');
  const sample = J(C.cardLines(C.templateOf({ element: 'makers', type: 'making', state: 'risk' }), C.sampleVars({ element: 'makers', type: 'making', state: 'risk' }, 'أوردرات قابلة للتأخير')));
  assert.deepEqual(sample[0].map((p) => p.kind), ['name', 'phone']); assert.equal(sample[2][0].items[0].d, 'risk');
  // the engine's text (e-mail / WhatsApp) with the admin's template: the maker's variables, never a phone
  const msg = C.render({ name: 'متأخرين', template: '{المبتكر} · {أرقام_الأوردرات}', element: 'makers' }, { name: 'Glody', state: 'متأخر', line: 'l', group: { g: 'vendor', id: 'v1', name: 'Glody' }, n: 2, st: 'late', nums: ['11', '22'] });
  assert.deepEqual(msg, { title: 'متأخرين', body: 'Glody · 11، 22' });
});
test('metaOf: a maker\'s alert carries its state key, its numbers (digits) and its short line — no phone even if one slipped into the line', () => {
  const m = E.metaOf({ element: 'makers', type: 'accounts', state: 'withdraw_wait', level: 'important' },
    { id: 'wdw:1', name: 'Glody', state: 'طلب سحب مستني', line: 'Glody · x', group: { g: 'vendor', id: 'v1', name: 'Glody' }, sm: '900 ج.م · اتصل على 01012345678', nums: ['#77'] });
  assert.equal(m.sk, 'withdraw_wait'); assert.deepEqual(m.nums, ['77']); assert.ok(!/0101234/.test(JSON.stringify(m)), JSON.stringify(m)); assert.ok(m.sm.startsWith('900 ج.م'));
  const o = E.metaOf({ element: 'orders', type: 'confirm', state: 'غير مؤكد' }, { id: 'o:1', name: 'x' });
  assert.equal(o.sk, undefined); // the state key is the makers' card's only
});

// Safwat 1 Dec [#13, #14] (docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 3 — 0194): the send time — «لحظي» or «في ميعاد»
const RULE = { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', days: [], show: 'until_state', hours: 0, roles: ['cs'], channels: ['bell'], template: '' };
test('the send time\'s checks: a time that is none says the right form; «لحظي» needs no time; a fixed-time report is never «لحظي»; the repeat never under 15 minutes', () => {
  const HINT = 'اكتب الميعاد صح: الساعة من 1 لـ 12 والدقيقة من 00 لـ 59 وبعدها ص أو م — زي 9:05 ص';
  assert.equal(C.TIME_HINT, HINT);
  for (const at of ['', null, '9:00', '24:00', '09:60', '9:00 ص', 'now']) assert.equal(C.ruleError({ ...RULE, at }), HINT, String(at));
  for (const at of ['00:00', '09:05', '12:30', '23:59']) assert.equal(C.ruleError({ ...RULE, at }), null, at);
  assert.equal(C.ruleError({ ...RULE, instant: true }), null);
  assert.equal(C.ruleError({ ...RULE, instant: true, at: '' }), null, '«لحظي» has no time to check');
  // the reports with a fixed time
  const FIXED = 'التقرير ده بميعاد ثابت — اختار «ميعاد محدد» أو «ميعاد ويوم محدد» واكتب الساعة';
  assert.equal(C.ruleError({ ...RULE, instant: true, mode: 'report' }), FIXED);
  assert.equal(C.ruleError({ ...RULE, element: 'daily', type: 'summary', state: 'day', instant: true }), FIXED);
  assert.equal(C.ruleError({ ...RULE, element: 'accounts', type: 'summary', state: 'day', instant: true }), FIXED);
  assert.equal(C.ruleError({ ...RULE, element: 'ai', type: 'cs', state: 'summary', instant: true }), 'اختار نوع التنبيه', 'the assistants\' daily summaries are gone (Safwat 3 Dec — 0211)');
  assert.equal(C.ruleError({ ...RULE, instant: true, conds: [{ element: 'daily', type: 'summary', state: 'day' }] }), FIXED, 'a summary as an extra element');
  assert.equal(C.ruleError({ ...RULE, element: 'daily', type: 'summary', state: 'day' }), null, '«في ميعاد» is its way');
  // the repeat: the list, «كل N دقيقة» from 15 minutes to 30 days
  assert.equal(C.REPEAT_MIN, 15);
  assert.equal(C.ruleError({ ...RULE, repeat: '15m' }), null); assert.equal(C.ruleError({ ...RULE, repeat: '43200m' }), null);
  assert.equal(C.ruleError({ ...RULE, repeat: '14m' }), 'أقل تكرار مسموح 15 دقيقة'); assert.equal(C.ruleError({ ...RULE, repeat: '1m' }), 'أقل تكرار مسموح 15 دقيقة');
  assert.equal(C.ruleError({ ...RULE, repeat: '43201m' }), 'أكبر تكرار مسموح 30 يوم');
  for (const r of ['', 'hourly', '15', '0m', '015m', 'm', null]) assert.equal(C.ruleError({ ...RULE, repeat: r }), 'اختار التكرار', String(r));
  assert.deepEqual(C.REPEATS.map(([k]) => C.repeatMinutes(k)), [null, 1440, 2880, 10080, 43200, 1440], 'every choice of the list is over the floor');
  assert.deepEqual([C.repeatLabel('24h'), C.repeatLabel('30m'), C.repeatLabel('nope')], ['كل 24 ساعة', 'كل 30 دقيقة', '']);
});

test('the fixed-time reports are the catalogue\'s `timed` states — the same list the database refuses «لحظي» on (0194 notif_state_timed)', () => {
  const timed = []; for (const e of C.ELEMENTS) for (const t of e.types) for (const s of t.states) if (s.timed) timed.push(e.id + '.' + t.id + '.' + s.id);
  assert.deepEqual(timed, ['daily.summary.day', 'accounts.summary.day']); // the assistants' daily summaries are gone (Safwat 3 Dec — 0211)
  // the SQL's own rule, read from the migration: (daily, summary, day) · (accounts, summary, day) · (ai, *, summary) — no catalogue state is the last one now
  const sql = readFileSync(new URL('../../supabase/migrations/0194_notif_send_time.sql', import.meta.url), 'utf8');
  const sqlTimed = (e, t, s) => (e === 'daily' && t === 'summary' && s === 'day') || (e === 'accounts' && t === 'summary' && s === 'day') || (e === 'ai' && s === 'summary');
  assert.match(sql, /p_element = 'daily' and p_type = 'summary' and p_state = 'day'/); assert.match(sql, /p_element = 'accounts' and p_type = 'summary' and p_state = 'day'/); assert.match(sql, /p_element = 'ai' and p_state = 'summary'/);
  for (const e of C.ELEMENTS) for (const t of e.types) for (const s of t.states) assert.equal(sqlTimed(e.id, t.id, s.id), !!s.timed, e.id + '.' + t.id + '.' + s.id);
  assert.equal(C.fixedTime({ element: 'orders', type: 'update', state: 'new' }), false); assert.equal(C.fixedTime({ element: 'orders', type: 'update', state: 'new', mode: 'report' }), true);
  assert.equal(C.isInstant({ element: 'orders', type: 'update', state: 'new', instant: true }), true);
  assert.equal(C.isInstant({ element: 'daily', type: 'summary', state: 'day', instant: true }), false, 'a summary saved «لحظي» somehow still runs at its time');
});

test('the timing with «لحظي»: every tick at any hour (on its days for «أيام محددة»); «كل N دقيقة» from its time, N minutes after the last run; a state\'s renewal by the gap since its own last alert', () => {
  const at = (iso, min, day) => ({ day: day || iso.slice(0, 10), min, ms: Date.parse(iso) });
  const ev = { element: 'orders', type: 'update', state: 'new', at: '09:00', repeat: '24h', instant: true };
  assert.equal(C.runs(ev, at('2026-12-01T00:10:00Z', 130), null), true, '02:10 — long before 9:00');
  assert.equal(C.runs({ ...ev, instant: false }, at('2026-12-01T00:10:00Z', 130), null), false);
  assert.equal(C.runs({ ...ev, repeat: 'days', days: [15] }, at('2026-12-01T00:10:00Z', 130), null), false, 'not one of its days');
  assert.equal(C.runs({ ...ev, repeat: 'days', days: [1] }, at('2026-12-01T00:10:00Z', 130), null), true);
  const st = { element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', instant: true };
  assert.equal(C.runs(st, at('2026-12-01T00:10:00Z', 130), '2026-12-01T00:00:00Z'), true, 'an instant state rule looks at every tick');
  // «كل N دقيقة» (not instant): from its time, then N minutes after its last run — a minute's slack for the tick
  const ev30 = { element: 'orders', type: 'delay', state: 'late', at: '09:00', repeat: '30m' };
  assert.equal(C.runs(ev30, at('2026-12-01T06:00:00Z', 8 * 60), null), false, 'before its time');
  assert.equal(C.runs(ev30, at('2026-12-01T07:00:00Z', 9 * 60), null), true);
  assert.equal(C.runs(ev30, at('2026-12-01T07:15:02Z', 9 * 60 + 15), '2026-12-01T07:00:03Z'), false, '15 minutes after: not yet');
  assert.equal(C.runs(ev30, at('2026-12-01T07:30:01Z', 9 * 60 + 30), '2026-12-01T07:00:03Z'), true, 'the tick lands a second short of 30 minutes: it counts');
  // the renewal of one thing's alert under «لحظي»
  const now = at('2026-12-02T10:00:00Z', 12 * 60);
  assert.equal(C.gapPassed(st, '2026-12-01T10:00:20Z', now), true, '24 hours, the tick a few seconds short');
  assert.equal(C.gapPassed(st, '2026-12-01T12:00:00Z', now), false);
  assert.equal(C.gapPassed({ ...st, repeat: 'once' }, '2026-01-01T00:00:00Z', now), false, '«غير متكرر»: one alert a thing');
  assert.equal(C.gapPassed({ ...st, repeat: '48h' }, '2026-11-30T10:00:00Z', now), true); assert.equal(C.gapPassed({ ...st, repeat: 'weekly' }, '2026-11-26T10:00:00Z', now), false);
  assert.equal(C.gapPassed({ ...st, repeat: 'days', days: [2] }, '2026-12-01T21:00:00Z', now), true, 'one of its days, the last alert yesterday');
  assert.equal(C.gapPassed({ ...st, repeat: 'days', days: [2] }, '2026-12-02T01:00:00Z', now), false, 'already told today');
  assert.equal(C.gapPassed({ ...st, repeat: 'days', days: [5] }, '2026-11-01T00:00:00Z', now), false, 'not one of its days');
  assert.equal(C.gapPassed(st, 'nope', now), false); assert.equal(C.gapPassed(st, '2026-12-01T00:00:00Z', { day: '2026-12-02', min: 0 }), false, 'no clock, no renewal');
});

test('writePlan under «لحظي»: a new thing at once; the same thing not again before its gap; renewed after it; a thing back in the state at once; «غير متكرر» never renewed; an event / a timed rule as before', () => {
  const rule = { id: 'r1', section_id: 's1', name: 'غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['cs'], instant: true };
  const members = [M('u1', 'cs')]; const ents = [{ id: 'o:1', name: 'IB-1', ref: 'IB-1', state: 'غير مؤكد', line: 'x', entity: 'orders/1' }];
  const now = '2026-12-02T10:00:00.000Z'; const clock = { day: '2026-12-02', min: 720, ms: Date.parse(now) };
  const plan = (existing, r = rule) => E.writePlan({ rule: r, ents, existing, members, roles, now, clock });
  assert.equal(plan([]).inserts.length, 1, 'no alert yet: told at once');
  const shown = (at) => [{ id: 1, entity_id: 'o:1', user_id: 'u1', at, hide_at: null }];
  assert.deepEqual([plan(shown('2026-12-02T06:00:00.000Z')).inserts.length, plan(shown('2026-12-02T06:00:00.000Z')).retire], [0, []], 'told four hours ago: nothing');
  const renew = plan(shown('2026-12-01T09:59:30.000Z')); assert.deepEqual([renew.inserts.length, renew.retire], [1, [1]], '24 hours on: renewed, the old row leaves');
  // it left the state an hour ago (hidden by «حتى تغيير الوضع») and is back: at once
  const back = plan([{ id: 1, entity_id: 'o:1', user_id: 'u1', at: '2026-12-02T06:00:00.000Z', hide_at: '2026-12-02T09:00:00.000Z' }]);
  assert.deepEqual([back.inserts.length, back.retire], [1, []]);
  // a rule that hides by time («مدة محددة»): hidden is not «left the state» — the gap decides
  const fixed = { ...rule, show: 'fixed', hours: 12 };
  assert.equal(plan([{ id: 1, entity_id: 'o:1', user_id: 'u1', at: '2026-12-01T20:00:00.000Z', hide_at: '2026-12-02T08:00:00.000Z' }], fixed).inserts.length, 0);
  assert.equal(plan([{ id: 1, entity_id: 'o:1', user_id: 'u1', at: '2026-12-01T08:00:00.000Z', hide_at: '2026-12-01T20:00:00.000Z' }], fixed).inserts.length, 1);
  // «غير متكرر»: while it shows, never again; the last of several rows is the one that counts
  assert.equal(plan(shown('2026-11-01T00:00:00.000Z'), { ...rule, repeat: 'once' }).inserts.length, 0);
  assert.equal(plan([{ id: 1, entity_id: 'o:1', user_id: 'u1', at: '2026-11-20T00:00:00.000Z', hide_at: '2026-11-21T00:00:00.000Z' }, { id: 2, entity_id: 'o:1', user_id: 'u1', at: '2026-12-02T08:00:00.000Z', hide_at: null }]).inserts.length, 0);
  // not instant: every run renews, as it always did
  assert.equal(plan(shown('2026-12-02T06:00:00.000Z'), { ...rule, instant: false }).inserts.length, 1);
  // an event never twice, instant or not
  const ev = { ...rule, type: 'update', state: 'new' };
  assert.equal(E.writePlan({ rule: ev, ents, existing: shown('2026-11-01T00:00:00.000Z'), members, roles, now, clock }).inserts.length, 0);
});

test('the quiet hours: the hours to the minute across midnight, the rest days whole, none when the two ends are the same', () => {
  const q = { days: 'الجمعة', hours: 'من 11:00 م إلى 9:00 ص' };
  assert.deepEqual(J(E.quietSpan(q)), { days: [5], from: 23 * 60, to: 9 * 60 });
  const on = (quiet, day, time) => E.quietNow(quiet, { day, time });
  assert.equal(on(q, '2026-12-01', '22:59'), false); assert.equal(on(q, '2026-12-01', '23:00'), true); assert.equal(on(q, '2026-12-02', '08:59'), true); assert.equal(on(q, '2026-12-02', '09:00'), false);
  assert.equal(on(q, '2026-12-04', '14:00'), true, 'Friday whole'); assert.equal(on(q, '2026-12-05', '14:00'), false);
  assert.equal(on({ days: 'الجمعة والسبت', hours: q.hours }, '2026-12-05', '14:00'), true); assert.equal(on({ days: 'لا يوجد', hours: q.hours }, '2026-12-04', '14:00'), false);
  const m = { days: 'لا يوجد', hours: 'من 11:30 م إلى 8:15 ص' };
  assert.equal(on(m, '2026-12-01', '23:29'), false); assert.equal(on(m, '2026-12-01', '23:30'), true); assert.equal(on(m, '2026-12-02', '08:14'), true); assert.equal(on(m, '2026-12-02', '08:15'), false);
  assert.equal(on({ days: 'لا يوجد', hours: 'من 1:00 م إلى 3:00 م' }, '2026-12-01', '14:00'), true); assert.equal(on({ days: 'لا يوجد', hours: 'من 12:00 ص إلى 12:00 ص' }, '2026-12-01', '00:00'), false);
  assert.deepEqual(J(E.quietSpan(null)), { days: [5], from: 23 * 60, to: 9 * 60 }, 'no setting: the default');
});

// ---- Safwat 1 Dec (dec1-requests 4.2 / 4.3): what is a report only — never an alert
// Safwat 1 Dec — «ضيف الذكاء الاصطناعي كعنصر في التنبيهات بالتقسيمة المرفوعة و وزع تنبيهات المعلومات على مساعدين الذكاء الاصطناعي بحسب دور
// كل واحد فيهم … و كل تنبيهات التحديث تبقى عند المدير العام» (docs/superpowers/plans/2026-12-02-ai-alerts.md)
test('«الذكاء الاصطناعي» on the drawing: «معلومات» each state the alert of one assistant, «تحديث» the general manager\'s; the old types gone (Safwat 3 Dec «امسحها»)', () => {
  // a new alert picks from the drawing's two types, in its order
  assert.deepEqual(C.alertTypes('ai').map((t) => [t.id, t.label]), [['info', 'معلومات'], ['update', 'تحديث']]);
  assert.deepEqual(C.statesOf('ai', 'info', {}).map((x) => [x.id, x.label, x.agent]), [['trends', 'آخر التريندات', 'designer'], ['rival_ads', 'إعلانات المنافسين', 'buyer'], ['faults', 'أعطال النظام', 'dev'],
    ['pixel', 'حالة البيكسل', 'buyer'], ['wp', 'تحديثات ووردبريس', 'dev'], ['campaigns', 'أداء الحملات الإعلانية', 'buyer'], ['api', 'مشاكل API', 'dev'], ['storage', 'مساحة التخزين', 'dev'], ['speed', 'كفاءة النظام', 'dev'],
    ['posts', 'أداء المنشورات (السوشيال ميديا)', 'buyer'], ['auto_stop', 'إيقاف حملة تلقائي', 'buyer']]); // his second drawing (2 Dec); the media buyer's own stop (2026-12-02-direct-alerts.md)
  assert.deepEqual(C.statesOf('ai', 'update', {}).map((x) => [x.id, x.label]), [['rule_add', 'إضافة قاعدة'], ['rule_delete', 'حذف قاعدة'], ['rule_edit', 'تعديل قاعدة'], ['skill_add', 'إضافة سكيل'], ['skill_delete', 'حذف سكيل'],
    ['skill_edit', 'تعديل سكيل'], ['agent_add', 'إضافة مساعد'], ['agent_edit', 'تعديل مساعد'], ['agent_delete', 'حذف مساعد'], ['post_publish', 'نشر بوست'], ['post_edit', 'تعديل بوست'], ['post_delete', 'حذف بوست']]);
  assert.ok(C.statesOf('ai', 'update', {}).every((x) => x.agent === 'manager' && x.kind === 'event'));
  // who each comes from
  assert.equal(C.ownerOf('ai', 'info', 'trends'), 'designer'); assert.equal(C.ownerOf('ai', 'info', 'rival_ads'), 'buyer'); assert.equal(C.ownerOf('ai', 'info', 'storage'), 'dev');
  assert.equal(C.ownerOf('ai', 'update', 'agent_delete'), 'manager'); assert.equal(C.ownerOf('ai', 'stock', 'late'), null, 'an old type is no one\'s now'); assert.equal(C.ownerOf('ai', 'update', 'post_publish'), 'manager'); assert.equal(C.ownerOf('ai', 'info', 'posts'), 'buyer');
  assert.equal(C.ownerOf('ai', 'any', 'notes'), null); assert.equal(C.ownerOf('orders', 'delay', 'late'), null);
  assert.equal(C.ownerName('dev'), 'المبرمج الذكي'); assert.equal(C.ownerName('manager'), 'المدير العام'); assert.equal(C.ownerName('nobody'), '');
  // the storage is a state (its limit a parameter), the rest events; the faults and the storage critical as they were
  assert.equal(C.kindOf({ element: 'ai', type: 'info', state: 'storage' }), 'state'); assert.equal(C.stateOf('ai', 'info', 'storage', {}).param.def, 80);
  assert.equal(C.kindOf({ element: 'ai', type: 'info', state: 'faults' }), 'event'); assert.equal(C.levelOf({ element: 'ai', type: 'info', state: 'faults' }), 'critical'); assert.equal(C.levelOf({ element: 'ai', type: 'info', state: 'storage' }), 'critical');
  assert.equal(C.levelOf({ element: 'ai', type: 'update', state: 'rule_add' }), 'info'); assert.equal(C.fixedTime({ element: 'ai', type: 'update', state: 'rule_add' }), false);
  // «الأعطال» and «مساحة التخزين» are no elements of their own any more
  assert.equal(C.el('faults'), null); assert.equal(C.el('storage'), null); assert.equal(C.alertElements().some((e) => e.id === 'faults' || e.id === 'storage'), false);
  // the first division's types his drawing does not hold — each built-in assistant's own (its team's daily summary, the work late at its
  // team, its own rules), the designer's «بناء حملة» and «باقي المساعدين» — are gone (Safwat 3 Dec «امسحها»): no type, no form, no report,
  // and a rule saved on one is no rule (`standing`) until 0211 deletes it
  assert.deepEqual(J(C.OLD_AI), J(['designer'].concat(C.AGENTS.map(([id]) => id), ['any'])));
  assert.deepEqual(C.el('ai').types.map((t) => t.id), ['info', 'update']);
  for (const t of C.OLD_AI) { assert.equal(C.typeOf('ai', t), null, t); assert.equal(C.gone('ai', t), true, t); assert.ok(C.GONE.includes('ai.' + t), t); }
  assert.equal(C.gone('ai', 'info'), false); assert.equal(C.gone('ai', 'update'), false);
  assert.deepEqual(C.alertTypes('ai', 'stock').map((t) => t.id), ['info', 'update'], 'a rule saved on an old type is offered none of them');
  for (const [t, s] of [['stock', 'late'], ['cs', 'summary'], ['hr', 'rules'], ['designer', 'campaign'], ['any', 'notes']]) assert.equal(C.standing({ element: 'ai', type: t, state: s }), false, t + '.' + s);
  assert.equal(C.standing({ element: 'ai', type: 'designer', state: 'trends' }), true, 'the designer\'s trends moved to «معلومات» and stand');
  assert.equal(C.standing({ element: 'ai', type: 'info', state: 'trends', conds: [{ element: 'ai', type: 'stock', state: 'summary' }] }), false, 'a rule that carries an old type is no rule either');
  assert.equal(C.standing({ element: 'ai', type: 'info', state: 'trends', conds: [{ element: 'ai', type: 'dev', state: 'wp' }] }), true);
  const RULE = { name: 'تنبيه', element: 'ai', type: 'stock', state: 'late', at: '09:00', repeat: '24h', show: 'until_read', hours: 6, roles: ['admin'], channels: ['bell'] };
  assert.equal(C.ruleError(RULE, {}), 'اختار نوع التنبيه', 'a rule on an old type saves no more'); assert.equal(C.ruleError({ ...RULE, type: 'info', state: 'trends' }, {}), null);
  assert.equal(C.ruleError({ ...RULE, type: 'dev', state: 'wp' }, {}), 'اختار نوع التنبيه', 'an id that moved is not a type any more');
});

test('moved (1–2 Dec): the assistants\' first division, the faults, the storage and the post on the drawings — the same moves as the database\'s (0202 notif_rule_moved)', () => {
  const M = [[['ai', 'designer', 'trends'], ['ai', 'info', 'trends']], [['ai', 'buyer', 'trends'], ['ai', 'info', 'trends']], [['ai', 'buyer', 'campaigns'], ['ai', 'info', 'campaigns']], [['ai', 'buyer', 'pixel'], ['ai', 'info', 'pixel']],
    [['ai', 'dev', 'wp'], ['ai', 'info', 'wp']], [['ai', 'dev', 'api'], ['ai', 'info', 'api']], [['ai', 'dev', 'speed'], ['ai', 'info', 'speed']], [['faults', 'fault', 'found'], ['ai', 'info', 'faults']], [['storage', 'space', 'full'], ['ai', 'info', 'storage']],
    [['ai', 'buyer', 'post'], ['ai', 'update', 'post_publish']], // his second drawing (2 Dec)
    // 0278 (Safwat 21 Dec): the sub-orders' states are the product statuses themselves
    [['makers', 'making', 'confirmed'], ['makers', 'subs', 'مؤكد']], [['makers', 'making', 'cancelled'], ['makers', 'subs', 'ملغي']],
    [['makers', 'subs', 'confirmed'], ['makers', 'subs', 'مؤكد']], [['makers', 'subs', 'in_progress'], ['makers', 'subs', 'قيد التنفيذ']],
    [['products', 'returns', 'wait'], ['products', 'update', 'wait']], // 0218: «المرتجعات» is gone — its one state is «تحديث»'s
    [['customers', 'order_new', 'new'], ['customers', 'order_status', 'new']], // 0263: «أوردر جديد» is a state of «حالة الأوردر الرئيسي»
    // what stays
    [['ai', 'info', 'faults'], ['ai', 'info', 'faults']], [['system', 'links', 'down'], ['system', 'links', 'down']]];
  // the old types (Safwat 3 Dec «امسحها»): they move nowhere — they are gone, not in the catalogue, and no rule on them stands
  for (const x of [['ai', 'designer', 'campaign'], ['ai', 'stock', 'summary'], ['ai', 'any', 'notes']]) { assert.deepEqual(J(C.moved(...x)), x); assert.equal(C.stateOf(...x, {}), null); }
  for (const [from, to] of M) { assert.deepEqual(J(C.moved(...from)), to, from.join('.')); assert.ok(C.stateOf(...to, {}), 'in the catalogue: ' + to.join('.')); }
  // the database's own function says the same of each (the SQL's branches read here)
  const sql = readFileSync(new URL('../../supabase/migrations/0278_sub_status_alerts.sql', import.meta.url), 'utf8'); // the newest definition
  const fn = sql.slice(sql.indexOf('create or replace function public.notif_rule_moved'), sql.indexOf('revoke execute on function public.notif_rule_moved'));
  const sqlMoved = (e, t, s) => {
    if (e === 'tickets' && t === 'type') return ['tickets', 'update', s];
    if (e === 'tickets' && ['leave', 'advance', 'rest', 'special', 'ot'].includes(t) && s === 'new') return ['tickets', 'kind', t];
    if (e === 'tickets' && ['customer', 'vendor', 'leave', 'advance', 'rest', 'special', 'ot'].includes(t)) return ['tickets', 'update', s];
    if (e === 'team' && t === 'update' && /^req_(leave|advance|rest|special|ot)$/.test(s)) return ['tickets', 'kind', s.slice(4)];
    if (e === 'ai' && ['designer', 'buyer'].includes(t) && s === 'trends') return ['ai', 'info', 'trends'];
    if (e === 'ai' && t === 'buyer' && ['campaigns', 'pixel'].includes(s)) return ['ai', 'info', s];
    if (e === 'ai' && t === 'dev' && ['wp', 'api', 'speed'].includes(s)) return ['ai', 'info', s];
    if (e === 'faults' && t === 'fault') return ['ai', 'info', 'faults'];
    if (e === 'storage' && t === 'space') return ['ai', 'info', 'storage'];
    if (e === 'ai' && t === 'buyer' && s === 'post') return ['ai', 'update', 'post_publish'];
    if (e === 'makers' && t === 'making' && ['confirmed', 'cancelled'].includes(s)) return ['makers', 'subs', s === 'confirmed' ? 'مؤكد' : 'ملغي'];
    if (e === 'makers' && t === 'subs' && ['confirmed', 'in_progress'].includes(s)) return ['makers', 'subs', s === 'confirmed' ? 'مؤكد' : 'قيد التنفيذ'];
    if (e === 'products' && t === 'returns' && s === 'wait') return ['products', 'update', 'wait'];
    if (e === 'customers' && t === 'order_new') return ['customers', 'order_status', 'new'];
    return [e, t, s];
  };
  for (const line of ["when e = 'ai' and t in ('designer', 'buyer') and s = 'trends' then array['ai', 'info', 'trends']", "when e = 'ai' and t = 'buyer' and s in ('campaigns', 'pixel') then array['ai', 'info', s]",
    "when e = 'ai' and t = 'dev' and s in ('wp', 'api', 'speed') then array['ai', 'info', s]", "when e = 'faults' and t = 'fault' then array['ai', 'info', 'faults']", "when e = 'storage' and t = 'space' then array['ai', 'info', 'storage']",
    "when e = 'tickets' and t = 'type' then array['tickets', 'update', s]", "when e = 'ai' and t = 'buyer' and s = 'post' then array['ai', 'update', 'post_publish']",
    "when e = 'makers' and t = 'making' and s in ('confirmed', 'cancelled') then array['makers', 'subs', case when s = 'confirmed' then 'مؤكد' else 'ملغي' end]",
    "when e = 'makers' and t = 'subs' and s in ('confirmed', 'in_progress') then array['makers', 'subs', case when s = 'confirmed' then 'مؤكد' else 'قيد التنفيذ' end]",
    "when e = 'products' and t = 'returns' and s = 'wait' then array['products', 'update', 'wait']",
    "when e = 'customers' and t = 'order_new' then array['customers', 'order_status', 'new']"]) assert.ok(fn.includes(line), line);
  for (const [from] of M) assert.deepEqual(J(C.moved(...from)), sqlMoved(...from));
  for (const e of C.ELEMENTS) for (const t of e.types) for (const st of t.states) assert.deepEqual(J(C.moved(e.id, t.id, st.id)), [e.id, t.id, st.id], 'an id of today never moves: ' + e.id + '.' + t.id + '.' + st.id);
  // a rule saved before the drawing, with its extra elements — read as today's
  const r = C.movedRule({ id: 'r1', name: 'وجود عطل', element: 'faults', type: 'fault', state: 'found', conds: [{ element: 'storage', type: 'space', state: 'full', param: 90 }, { element: 'orders', type: 'delay', state: 'late' }] });
  assert.deepEqual([r.element, r.type, r.state, r.name, r.id], ['ai', 'info', 'faults', 'وجود عطل', 'r1']); assert.deepEqual(J(r.was), ['faults', 'fault', 'found'], 'the ids it is still saved on'); assert.deepEqual(J(r.conds), [{ element: 'ai', type: 'info', state: 'storage', param: 90 }, { element: 'orders', type: 'delay', state: 'late' }]);
  const same = { element: 'orders', type: 'delay', state: 'late', conds: [] }; assert.equal(C.movedRule(same), same, 'a rule on today\'s ids is the same object');
  const onlyCond = C.movedRule({ element: 'orders', type: 'delay', state: 'late', conds: [{ element: 'ai', type: 'dev', state: 'wp' }] }); assert.equal(onlyCond.was, undefined); assert.deepEqual(J(onlyCond.conds), [{ element: 'ai', type: 'info', state: 'wp' }]);
  assert.equal(C.movedRule(null), null);
});

test('a report-only entry («العملاء»\'s data types, «الحسابات › مبيعات») shows in the reports and is out of the alerts\' forms; ruleError refuses it', () => {
  const customers = C.ELEMENTS.find((e) => e.id === 'customers');
  // 0217 (Safwat 3 Dec): the element is an alert's too — its two alert types; its report types each `report: true`
  assert.deepEqual([customers.label, customers.perm, customers.report], ['العملاء', 'cs.view', undefined]);
  // Safwat 2 Dec (his drawing): «كل العملاء» and the eleven data types (tests/domain/customer-filters.test.mjs compares them with the filters')
  assert.deepEqual(C.reportTypes('customers').map((t) => t.id), ['list', 'chans', 'moods', 'stages', 'total', 'orders', 'stars', 'team', 'last_order', 'last_active', 'pay', 'confirm']);
  assert.ok(C.reportTypes('customers').every((t) => t.report === true));
  assert.deepEqual([C.reportTypes('customers')[0].label, C.reportTypes('customers')[0].states.map((s) => s.id)], ['كل العملاء', ['all']]);
  const sales = C.ELEMENTS.find((e) => e.id === 'accounts').types.find((t) => t.id === 'sales');
  assert.equal(sales.label, 'مبيعات'); assert.equal(sales.report, true);
  assert.deepEqual(sales.states.map((s) => [s.id, s.label]), [['completed', 'مكتمل'], ['refunded', 'مرتجع'], ['cancelled', 'ملغي'], ['failed', 'فشل'], ['on_hold', 'معلق'], ['in_progress', 'تحت التنفيذ'], ['placed', 'أوردرات الفترة']]);
  assert.equal(C.reportOnly('customers', 'list'), true); assert.equal(C.reportOnly('customers', 'order_status'), false);
  assert.equal(C.reportOnly('accounts', 'sales'), true); assert.equal(C.reportOnly('accounts'), false); assert.equal(C.reportOnly('orders', 'status'), false);
  assert.equal(C.alertElements().some((e) => e.id === 'customers'), true); assert.equal(C.alertElements().some((e) => e.id === 'accounts'), true);
  assert.equal(C.alertTypes('accounts').some((t) => t.id === 'sales'), false); assert.equal(C.alertTypes('accounts').length, C.ELEMENTS.find((e) => e.id === 'accounts').types.length - 1);
  assert.deepEqual(C.alertTypes('customers').map((t) => t.id), ['order_status', 'sub_status']); // «أوردر جديد» is a state of «حالة الأوردر الرئيسي» (0263)
  const base = { name: 'تنبيه', section: 's1', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'], channels: ['bell'] };
  assert.match(String(C.ruleError(Object.assign({}, base, { element: 'customers', type: 'list', state: 'all' }))), /للتقارير بس/);
  assert.match(String(C.ruleError(Object.assign({}, base, { element: 'accounts', type: 'sales', state: 'completed' }))), /للتقارير بس/);
});

// Safwat 2 Dec (docs/superpowers/plans/2026-12-02-reports-catalogue.md): «شيل مساعدين الذكاء الاصطناعي من دروب داون نوع البيانات في
// التقارير» and «شيل تقييم العملاء من التقارير و التنبيهات»
test('a report\'s data types: «الذكاء الاصطناعي» = معلومات and تحديث only (the assistants\' own types are gone — 0211); «تقييم العملاء» is in neither list', () => {
  assert.deepEqual(J(C.reportTypes('ai').map((t) => t.label)), J(['معلومات', 'تحديث']));
  assert.deepEqual(J(C.reportTypes('ai', 'stock').map((t) => t.id)), J(['info', 'update']), 'an old type is gone even for a report saved on it');
  assert.deepEqual(J(C.alertTypes('ai').map((t) => t.id)), J(['info', 'update']));
  assert.deepEqual(J(C.el('messages').types.map((t) => t.label)), J(['رسايل العملاء', 'رسايل المبتكرين', 'السوشيال ميديا']));
  assert.equal(C.typeOf('messages', 'ratings'), null); assert.deepEqual(J(C.GONE), J(['messages.ratings'].concat(C.OLD_AI.map((t) => 'ai.' + t))));
  assert.equal(C.gone('messages', 'ratings'), true); assert.equal(C.gone('messages', 'customers'), false);
  // a rule saved on the removed type is no rule; one that only carries it as an extra element is not either (0198 takes it out)
  assert.equal(C.standing({ element: 'messages', type: 'ratings', state: 'low' }), false);
  assert.equal(C.standing({ element: 'messages', type: 'customers', state: 'new', conds: [{ element: 'messages', type: 'ratings', state: 'low' }] }), false);
  assert.equal(C.standing({ element: 'messages', type: 'customers', state: 'new', conds: [] }), true);
  // every other element's report types are its own types (an alert-only type — «العملاء»'s order statuses, 0217 — the alerts' only)
  for (const e of C.ELEMENTS.filter((x) => x.id !== 'ai')) assert.deepEqual(J(C.reportTypes(e.id).map((t) => t.id)), J(e.types.filter((t) => !t.alert).map((t) => t.id)), e.id);
});

// Safwat 21 Dec («بدل كل حالات الاوردرات الفرعية في الوضع لكل حالة اوردر لوحده و شيل الاوردر الملغي من حالة التتصنيع» —
// docs/superpowers/plans/2026-12-21-sub-status-alerts.md): a state for every product status the system has; «حالة التصنيع» without it
test('«المبتكرين › الأوردرات الفرعية»: وضع لكل حالة منتج (اللي الأدمن ضافها كمان)؛ «حالة التصنيع» من غير «أوردرات ملغية»', () => {
  const SUB = ['غير مؤكد', 'مؤكد', 'قيد التنفيذ', 'جاهز للشحن من المبتكر للعميل', 'ملغي'];
  const lists = { sub: SUB.map((v) => [v, v === 'مؤكد' ? 'مؤكد جديد' : v]) };
  assert.deepEqual(J(C.statesOf('makers', 'subs', lists).map((x) => [x.id, x.label])), SUB.map((v) => [v, v === 'مؤكد' ? 'مؤكد جديد' : v]));
  assert.deepEqual(J(C.statesOf('makers', 'subs', { sub: ['مؤكد', 'عند الكوّاء'] }).map((x) => x.id)), ['مؤكد', 'عند الكوّاء'], 'a status the admin added is a state');
  assert.equal(C.typeOf('makers', 'subs').label, 'الأوردرات الفرعية'); assert.equal(C.kindOf({ element: 'makers', type: 'subs', state: 'ملغي' }), 'event');
  assert.ok(C.alertTypes('makers').some((t) => t.id === 'subs'));
  assert.deepEqual(C.statesOf('makers', 'making', {}).map((x) => x.id), ['late', 'risk'], '«أوردرات ملغية» is gone — it is a product status');
  for (const [from, to] of [[['makers', 'making', 'confirmed'], 'مؤكد'], [['makers', 'making', 'cancelled'], 'ملغي'], [['makers', 'subs', 'confirmed'], 'مؤكد'], [['makers', 'subs', 'in_progress'], 'قيد التنفيذ']]) {
    const r = C.movedRule({ id: 'dc', name: 'تنبيه المبتكر', element: from[0], type: from[1], state: from[2], conds: [] });
    assert.deepEqual([r.element, r.type, r.state, r.name], ['makers', 'subs', to, 'تنبيه المبتكر'], from.join('.'));
  }
});

// Safwat 3 Dec («خلي وقت الارسال دروب داون من ٣ اختيارات … بعد ماختار الادوار … المستوي مدير او موظف او الكل» — 2026-12-03-alert-timing.md)
test('the send time as one list: a rule opens on its own choice — «لحظي» · «ميعاد محدد» · «ميعاد ويوم محدد» (a fixed-time report never «لحظي»)', () => {
  assert.deepEqual(J(C.WHENS), [['now', 'لحظي'], ['time', 'ميعاد محدد'], ['day', 'ميعاد ويوم محدد']]);
  assert.equal(C.DAY_MAX, 29);
  const r = { element: 'orders', type: 'update', state: 'new', at: '09:00', repeat: '24h', days: [] };
  assert.equal(C.whenOf({ ...r, instant: true }), 'now');
  assert.equal(C.whenOf(r), 'time'); assert.equal(C.whenOf({ ...r, repeat: 'monthly' }), 'time');
  assert.equal(C.whenOf({ ...r, repeat: 'days', days: [1, 15] }), 'day');
  assert.equal(C.whenOf({ element: 'daily', type: 'summary', state: 'day', at: '09:00', repeat: '24h', instant: true }), 'time', 'the summary of the day has a fixed time');
  // the monthly evaluation has no «قبلها بكام يوم» any more
  assert.equal(C.stateOf('team', 'status', 'eval_due').param, undefined);
});
test('the recipients\' level: «الكل» · «مدير» (his level in his main role) · «موظف» (or an extra role); «الإدارة» always when it is one of them', () => {
  assert.deepEqual(J(C.AUDIENCES), [['all', 'الكل'], ['manager', 'مدير'], ['employee', 'موظف']]);
  const rule = (audience) => ({ roles: ['ops', 'admin'], audience });
  const mgr = { role_id: 'ops', level: 'manager' }; const emp = { role_id: 'ops', level: 'employee' }; const viewer = { role_id: 'ops', level: 'viewer' };
  const extra = { role_id: 'cs', level: 'manager', extra_roles: ['ops'] }; const other = { role_id: 'cs', level: 'manager' }; const admin = { role_id: 'admin', level: 'employee' };
  assert.deepEqual([mgr, emp, viewer, extra, other, admin].map((m) => C.reaches(rule('all'), m)), [true, true, true, true, false, true], 'everyone in the roles');
  assert.deepEqual([mgr, emp, viewer, extra, other, admin].map((m) => C.reaches(rule('manager'), m)), [true, false, false, false, false, true], 'the managers (an extra role is «موظف»), the admin always');
  assert.deepEqual([mgr, emp, viewer, extra, other, admin].map((m) => C.reaches(rule('employee'), m)), [false, true, false, true, false, true], 'the employees and the extra roles, the admin always');
  assert.equal(C.reaches({ roles: ['ops'] }, emp), true, 'no level = everyone (the rules saved before 0212)');
  assert.equal(C.reaches({ roles: ['ops'], audience: 'manager' }, admin), false, 'the admin only when «الإدارة» is one of the roles');
  assert.equal(C.reaches({ roles: ['ops'], audience: 'manager' }, { role_id: 'ops' }), false, 'no level on the member = «موظف»');
});

// Safwat 5 Dec («بدل … من "حالة المنتج" الي "الكمية المتوفرة" و الغي قسم "مرتجعات" و انقل وضع "مرتجع يحتاج لفحص" جوه تحديث» — 0218)
test('«المنتجات»: «تحديث» then «الكمية المتوفرة» — «المرتجعات» is gone, a return waiting for its inspection is a state of «تحديث»', () => {
  assert.deepEqual(C.el('products').types.map((t) => [t.id, t.label]), [['details', 'التفاصيل'], ['update', 'تحديث'], ['stock', 'الكمية المتوفرة']]);
  // «التفاصيل» (phase B — 0221) is for the reports only: the alert form never offers it, a rule on it is refused
  assert.deepEqual(C.alertTypes('products').map((t) => t.id), ['update', 'stock']); assert.deepEqual(C.reportTypes('products').map((t) => t.id), ['details', 'update', 'stock']);
  assert.equal(C.reportOnly('products', 'details'), true); assert.deepEqual(C.statesOf('products', 'details', {}).map((x) => x.id), ['price', 'size', 'colors', 'material', 'weight', 'style']);
  assert.equal(C.typeOf('products', 'returns'), null, 'no «المرتجعات» any more');
  assert.equal(C.stateOf('products', 'update', 'wait', {}).label, 'مرتجع يحتاج فحص');
  // still a state (it stays till the return is inspected) inside an «event» type: its level and its show are a state's
  const rule = { element: 'products', type: 'update', state: 'wait' };
  assert.equal(C.kindOf(rule), 'state'); assert.equal(C.kindOf({ element: 'products', type: 'update', state: 'trash' }), 'event');
  assert.equal(C.levelOf(rule), 'important', 'a state\'s level — the update events are «للمعرفة»'); assert.equal(C.levelOf({ element: 'products', type: 'update', state: 'trash' }), 'info');
  assert.deepEqual(J(C.showOf(C.levelOf(rule), C.kindOf(rule))), { show: 'until_state', hours: 0 });
  // a rule (or a report part) saved on the old id reads as the new one
  const r = C.movedRule({ id: 'r9', name: 'مرتجع يحتاج فحص', element: 'products', type: 'returns', state: 'wait', show: 'until_state', hours: 0 });
  assert.deepEqual([r.element, r.type, r.state, r.name, r.show], ['products', 'update', 'wait', 'مرتجع يحتاج فحص', 'until_state']);
  assert.equal(C.standing(r), true, 'the moved rule still stands');
  assert.deepEqual(C.statesOf('products', 'stock', {}).map((x) => x.id), ['out', 'left1', 'left3'], 'the quantity\'s states stay');
});

// Safwat 21 Dec («عايز اضيف المتغير {estimated_delivery} للسيستم و التنبيهات عشان اقدر ابعته للعملاء» —
// docs/superpowers/plans/2026-12-21-estimated-delivery.md): the expected delivery as a span of working days
test('{وقت_التوصيل_المتوقع}: the making days plus the shipping days as a span; no making days = the admin\'s own text; a customer\'s message takes it', () => {
  assert.deepEqual(J(C.ETA_DEF), { ship: 3, span: 5, text: 'من 10 لـ 15 يوم عمل للاستلام', mode: 'days', off: [5], holidays: [] });
  assert.equal(C.etaOf(7, {}), 'من 10 لـ 15 يوم عمل', 'the default making days (7) + 3 shipping = the plugin\'s own line');
  assert.equal(C.etaOf(12, { ship: 2, span: 4 }), 'من 14 لـ 18 يوم عمل');
  assert.equal(C.etaOf(5, { ship: 0, span: 0 }), '5 يوم عمل', 'no span = one number');
  for (const bad of [null, 0, -3, 'كلام', undefined]) assert.equal(C.etaOf(bad, { text: 'من 10 لـ 15 يوم عمل للاستلام' }), 'من 10 لـ 15 يوم عمل للاستلام', String(bad));
  assert.equal(C.etaOf(7, { text: 'نص <b>فيه</b> أقواس' }), 'من 10 لـ 15 يوم عمل');
  assert.equal(C.etaOf(null, { text: 'نص <b>فيه</b> أقواس' }), 'نص bفيه/b أقواس', 'the default text never carries < >');
  // the settings as the page and the engine read them (bad numbers fall back, an empty text takes the default)
  assert.deepEqual(J(C.etaCfgOf({ ship: '4', span: 2, text: '  ' })), { ship: 4, span: 2, text: C.ETA_DEF.text, mode: 'days', off: [5], holidays: [] });
  assert.deepEqual(J(C.etaCfgOf({ ship: -1, span: 999 })), { ship: 3, span: 5, text: C.ETA_DEF.text, mode: 'days', off: [5], holidays: [] });
  // the variable: an order's, and one of the customer's own (no «اتضاف للسيستم» needed for his message)
  const v = C.EXTRA_VARS.find((x) => x.key === 'وقت_التوصيل_المتوقع');
  assert.ok(v && v.of === 'order' && v.sample, 'in EXTRA_VARS as an order\'s');
  assert.ok(C.CUSTOMER_MSG_VARS.includes('وقت_التوصيل_المتوقع'));
  assert.equal(C.customerForeign('أوردرك هيوصلك {وقت_التوصيل_المتوقع}'), null, 'his message may name it');
  assert.ok(!C.MAKER_MSG_VARS.includes('وقت_التوصيل_المتوقع'), 'the maker\'s message has none of the customer\'s');
  // «تاريخين» (صفوت 21 ديسمبر): اليوم اللي الرسالة بتتبعت فيه + أيام العمل — الجمعة مابتتحسبش زي قاعدة البلجن على الموقع
  assert.equal(C.etaOf(7, { mode: 'date' }, '2026-12-21'), '2027/01/02 – 2027/01/07');
  assert.equal(C.etaOf(7, { mode: 'date', span: 0 }, '2026-12-21'), '2027/01/02', 'من غير هامش = تاريخ واحد');
  assert.equal(C.etaOf(7, { mode: 'date', off: [] }, '2026-12-21'), '2026/12/31 – 2027/01/05', 'من غير أيام مستثناة = عد عادي');
  assert.equal(C.etaOf(7, { mode: 'date', off: [5, 6] }, '2026-12-21'), '2027/01/04 – 2027/01/11', 'الجمعة والسبت');
  assert.equal(C.etaOf(7, { mode: 'date' }, 'مش تاريخ'), C.ETA_DEF.text, 'من غير يوم بيرجع للنص الافتراضي');
  assert.equal(C.etaOf(null, { mode: 'date' }, '2026-12-21'), C.ETA_DEF.text, 'مفيش مدة تصنيع = النص الافتراضي');
  assert.deepEqual(J(C.etaCfgOf({ mode: 'date', off: [5, 5, 9, 2] })), { ship: 3, span: 5, text: C.ETA_DEF.text, mode: 'date', off: [2, 5], holidays: [] });
  assert.deepEqual(C.etaCfgOf({ off: [1, 2, 3, 4, 5, 6, 7] }).off, [], 'كل الأيام مستثناة = مفيش استثناء (الحساب مايقفش)');
  // «أجازات مابتتحسبش» (صفوت 21 ديسمبر — زي «Holidays and days off» في البلجن على الموقع): أيام بعينها بتتخطّى زي أيام الأسبوع
  assert.equal(C.etaOf(7, { mode: 'date' }, '2026-12-21'), '2027/01/02 – 2027/01/07', 'من غير أجازات');
  assert.equal(C.etaOf(7, { mode: 'date', holidays: ['2026-12-28'] }, '2026-12-21'), '2027/01/03 – 2027/01/09', 'أجازة في النص = اليومين اتأخروا يوم');
  assert.equal(C.etaOf(7, { mode: 'date', holidays: ['2026-12-22', '2026-12-22'] }, '2026-12-21'), '2027/01/03 – 2027/01/09', 'اليوم المكرر مرة واحدة');
  assert.equal(C.etaOf(7, { mode: 'date', holidays: ['2027-01-01'] }, '2026-12-21'), '2027/01/02 – 2027/01/07', 'أجازة على يوم جمعة أصلًا مابتزوّدش');
  assert.equal(C.etaOf(7, { holidays: ['2026-12-28'] }), 'من 10 لـ 15 يوم عمل', 'شكل «مدة بالأيام» مالوش علاقة بالأجازات');
  assert.deepEqual(C.etaCfgOf({ holidays: ['2027-01-05', 'كلام', '2027-13-40', '2027-01-05', '2026-02-30', null] }).holidays, ['2027-01-05'], 'التاريخ الغلط بيتشال');
  assert.deepEqual(C.etaCfgOf({ holidays: Array.from({ length: 80 }, (_, i) => '2027-01-' + String((i % 28) + 1).padStart(2, '0')) }).holidays.length, 28, 'المكرر مرة والعدد تحت الحد');
  assert.ok((C.ETA_HOLIDAYS_MAX || 0) >= 10);
  const body = C.customerText({ element: 'customers', type: 'order_new', customer_tpl: 'أهلًا {العميل}\nهيوصلك {وقت_التوصيل_المتوقع}' },
    { ref: '183870', state: 'أوردر جديد', group: { g: 'customer', id: '1', name: 'منى أحمد' }, x: { 'وقت_التوصيل_المتوقع': 'من 10 لـ 15 يوم عمل' } }).body;
  assert.ok(body.includes('هيوصلك من 10 لـ 15 يوم عمل'), body);
  assert.ok(C.customerSample({ element: 'customers', type: 'order_new', customer_tpl: '{وقت_التوصيل_المتوقع}' }, 'أوردر جديد').includes('يوم عمل'));
});

// P8: «اعمل تصميمك» is an element of the catalogue — the design's own state, the queue the team works from, and the one that waited over
// its hours. It is in both copies (the byte-for-byte test above), and notify/rules.ts reads it: a rule on it finds the design by its number.
test('«اعمل تصميمك»: five states in the catalogue, the late one with its own hours', () => {
  const el = C.ELEMENTS.find((e) => e.id === 'designs');
  assert.ok(el, 'the element is in the catalogue');
  assert.equal(el.label, 'اعمل تصميمك');
  assert.equal(el.perm, 'orders.view');
  const t = el.types.find((x) => x.id === 'status');
  assert.deepEqual(t.states.map((s) => [s.id, s.label]), [['pending_review', 'مستني المراجعة'], ['needs_changes', 'مستني العميل'], ['approved', 'جاهز للطباعة'], ['printed', 'اتطبع'], ['late', 'متأخر']]);
  assert.equal(t.states.find((s) => s.id === 'late').param.def, 24, 'the same 24 hours the review page says «متأخر» for');
  assert.equal(C.stateOf('designs', 'status', 'approved', null).label, 'جاهز للطباعة');
});

// P8: the customer's design message is a type of the catalogue's customer messages, and its variable is the design's own link — the same
// words the function composes (_shared/design-msg.js), so the editor shows what actually goes out.
test('the design message: its own type and the «رابط_التصميم» variable', () => {
  assert.ok(C.CUSTOMER_MSG.design, 'the message is in the catalogue');
  assert.match(C.CUSTOMER_MSG.design, /\{رابط_التصميم\}/);
  assert.ok(C.CUSTOMER_MSG_VARS.includes('رابط_التصميم'), 'the editor offers the variable');
});
