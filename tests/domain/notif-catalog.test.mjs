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
  assert.equal(C.kindOf({ element: 'ai', type: 'any', state: 'notes' }), 'event');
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
  assert.deepEqual(lb('team'), [['حالة', ['التقييم الشهري', 'لم يسجل حضور', 'بدء وقت إضافي', 'لم يسجل انصراف']], ['تحديث', ['تسجيل الحضور', 'تسجيل الانصراف']]]);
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
  assert.equal(C.ruleError({ ...ok, repeat: 'days', days: [] }), 'اختار أيام الشهر');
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
  const ai = E.writePlan({ rule: { ...rule, element: 'ai', type: 'any', state: 'notes', roles: ['cs', 'ops', 'admin'] }, ents: [{ id: 'note:1', users: ['o'] }], existing: [], members, roles, now: '2026-11-24T08:00:00Z' });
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
