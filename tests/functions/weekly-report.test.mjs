// The weekly report from the notification elements (27 Dec 2026 — package report-01-weekly). What the report gathers and how it
// groups, the member's report against the role's, the week's window for each kind of item, the quiet week, and the message's two
// shapes. The engine's pure parts (notif-engine.js) and the renderer (report-text.js), no table and no channel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recipients, reportPlan, windowSince, outboundPlan } from '../../supabase/functions/_shared/notif-engine.js';
import { reportText, weekLabel, groupItems, emptyLine, WA_TEXT_MAX, WA_TPL_MAX } from '../../supabase/functions/_shared/report-text.js';

const ROLES = [
  { id: 'ops', name: 'العمليات والشحن', permissions: { 'orders.view': 'F', 'cs.view': 'P' }, level_perms: {} },
  { id: 'cs', name: 'خدمة العملاء', permissions: { 'orders.view': 'P', 'cs.view': 'F' }, level_perms: {} },
];
const MEMBERS = [
  { id: 'u1', name: 'أحمد', role_id: 'ops', status: 'active', level: 'manager' },
  { id: 'u2', name: 'منة', role_id: 'cs', status: 'active', level: 'employee' },
  { id: 'u3', name: 'سامي', role_id: 'cs', status: 'active', level: 'employee' },
];
const RULE = { id: 'r1', name: 'تقرير الأسبوع', element: 'orders', type: 'delay', state: 'late', roles: ['ops'], channels: ['bell', 'email', 'whatsapp'], mode: 'report', repeat: 'weekly', at: '09:00', active: true, users: [], scope: 'own', empty: 'line' };
const ENTS = [
  { id: 'o1', name: 'IB-184458', ref: 'IB-184458', line: 'متأخر ٣ أيام', entity: 'orders' },
  { id: 'o2', name: 'IB-184501', ref: 'IB-184501', line: 'متأخر يومين', entity: 'orders' },
];
const NOW = '2026-12-27T07:00:00.000Z';
const plan = (over) => reportPlan({ rule: Object.assign({}, RULE, over), parts: [{ rule: Object.assign({}, RULE, over), ents: ENTS }], members: MEMBERS, roles: ROLES, now: NOW, lists: {}, scope: (over || {}).scope, from: '2026-12-20', to: '2026-12-26' });

test('«لكل عضو»: a rule that names members writes to exactly those (and «الإدارة»), not to its roles', () => {
  assert.deepEqual(recipients(RULE, MEMBERS, ROLES).map((m) => m.id), ['u1'], 'the roles decide when nobody is named');
  assert.deepEqual(recipients(Object.assign({}, RULE, { users: ['u2', 'u3'] }), MEMBERS, ROLES).map((m) => m.id), ['u2', 'u3'], 'the named ones, whatever their roles');
  assert.deepEqual(recipients(Object.assign({}, RULE, { users: ['u2', 'u3'] }), MEMBERS.concat([{ id: 'a1', name: 'الإدارة', role_id: 'admin', status: 'active' }]), ROLES).map((m) => m.id), ['u2', 'u3', 'a1']);
  // a suspended member is nobody's recipient, even when named
  assert.deepEqual(recipients(Object.assign({}, RULE, { users: ['u2'] }), MEMBERS.map((m) => (m.id === 'u2' ? Object.assign({}, m, { status: 'suspended' }) : m)), ROLES), []);
  // the page's permission still decides: u3 has no orders.view at all when the role closes it
  const closed = [{ id: 'cs', name: 'خدمة العملاء', permissions: { 'orders.view': 'N' }, level_perms: {} }];
  assert.deepEqual(recipients(Object.assign({}, RULE, { users: ['u3'] }), MEMBERS, closed), []);
});

test('«لكل دور»: every member of the role gets the same items — the role\'s whole scope, under its name', () => {
  const own = plan({ roles: ['cs'], scope: 'own' });
  assert.deepEqual(own.map((r) => [r.user_id, r.meta.n]), [['u2', 0], ['u3', 0]], 'own: the cs members see only their own things, and nothing names them — a quiet week, not the ops report');
  const role = plan({ roles: ['cs'], scope: 'role' });
  assert.deepEqual(role.map((r) => r.user_id).sort(), ['u2', 'u3']);
  assert.equal(role[0].meta.n, role[1].meta.n); assert.deepEqual(role[0].meta.items, role[1].meta.items, 'the same picture for the whole role');
  assert.match(role[0].title, /^تقرير دور خدمة العملاء — /);
  const ownOps = plan({ roles: ['ops'], scope: 'own' });
  assert.deepEqual(ownOps.map((r) => r.user_id), ['u1'], 'own with a page the member sees whole: his own report');
  assert.match(ownOps[0].title, /^تقرير الأسبوع — 2$/);
});

test('the row: one per member, its items grouped by «العنصر › النوع › الوضع», the window\'s two days on it', () => {
  const [r] = plan();
  assert.equal(r.kind, 'rule:report'); assert.equal(r.entity_id, 'report');
  assert.equal(r.meta.report, true); assert.equal(r.meta.n, 2); assert.equal(r.meta.from, '2026-12-20'); assert.equal(r.meta.to, '2026-12-26');
  assert.equal(r.meta.items[0].p, 'الأوردرات الرئيسية › متأخر', 'the part own label: العنصر › الوضع');
  assert.equal(r.meta.items[0].e, 'orders');
});

test('the quiet week: one hidden row per recipient saying «مفيش جديد» — or nothing at all', () => {
  const quiet = (over) => reportPlan({ rule: Object.assign({}, RULE, over), parts: [{ rule: Object.assign({}, RULE, over), ents: [] }], members: MEMBERS, roles: ROLES, now: NOW, lists: {} });
  const rows = quiet({});
  assert.deepEqual(rows.map((r) => r.user_id), ['u1']);
  assert.equal(rows[0].meta.empty, true); assert.equal(rows[0].meta.n, 0);
  assert.equal(rows[0].hide_at, NOW, 'written hidden: the bell stays clean, the message still goes out');
  assert.deepEqual(quiet({ empty: 'silent' }), [], 'silent: nothing is written and nothing is sent');
  assert.match(emptyLine({ empty: 'line' }), /مفيش جديد/); assert.equal(emptyLine({ empty: 'silent' }), '');
});

test('the window: a report\'s first run is its repeat, an alert\'s is still the engine\'s twenty minutes, a fresh save starts at the save', () => {
  const old = '2026-01-01T00:00:00.000Z'; const nowMs = Date.parse('2026-12-27T07:00:00.000Z');
  assert.equal(windowSince({ mode: 'report', repeat: 'weekly' }, nowMs, old), new Date(nowMs - 7 * 86400_000).toISOString());
  assert.equal(windowSince({ mode: 'report', repeat: 'monthly' }, nowMs, old), new Date(nowMs - 43200 * 60_000).toISOString());
  assert.equal(windowSince({ mode: 'single', repeat: '24h' }, nowMs, old), new Date(nowMs - 20 * 60_000).toISOString());
  const saved = new Date(nowMs - 5 * 60_000).toISOString();
  assert.equal(windowSince({ mode: 'report', repeat: 'weekly' }, nowMs, saved), saved, 'a rule saved five minutes ago reports five minutes, never a week it did not exist for');
});

test('the message: the groups by weight, three lines a group, «وكمان N», and the week\'s own two days', () => {
  assert.equal(weekLabel({ from: '2026-12-20', to: '2026-12-26' }), 'الأسبوع من الأحد 20 ديسمبر لـ السبت 26 ديسمبر');
  assert.match(weekLabel({ from: '2026-12-06', to: '2026-12-15' }), /\(10 أيام\)$/, 'a missed week says the real span');
  const items = [
    { p: 'أ › ب › ج', t: 'IB-1', b: 'متأخر', e: 'e1' }, { p: 'أ › ب › ج', t: 'IB-2', e: 'e2' }, { p: 'أ › ب › ج', t: 'IB-3', e: 'e3' }, { p: 'أ › ب › ج', t: 'IB-4', e: 'e4' },
    { p: 'د › هـ › و', t: 'محادثة', e: 'c1' },
  ];
  const g = groupItems(items);
  assert.deepEqual(g.map((x) => x.n), [4, 1], 'the heavier group first');
  const t = reportText({ rule: { name: 'تقرير', empty: 'line' }, items, n: 5, from: '2026-12-20', to: '2026-12-26' });
  assert.match(t.long, /\*أ › ب › ج\* — 4/); assert.match(t.long, /وكمان 1/);
  assert.equal((t.long.match(/• IB-/g) || []).length, 3, 'three lines a group');
  assert.ok(t.long.length <= WA_TEXT_MAX); assert.ok(t.short.length <= WA_TPL_MAX); assert.ok(!t.short.includes('\n'), 'a template\'s variable is one line');
});

test('the message: what was here last week, what came back, and never a phone', () => {
  const items = [{ p: 'أ › ب › ج', t: 'IB-1', e: 'e1' }, { p: 'أ › ب › ج', t: 'IB-2', e: 'e2' }, { p: 'أ › ب › ج', t: 'IB-3', e: 'e3' }];
  const t = reportText({ rule: { name: 'تقرير' }, items, n: 3, from: '2026-12-20', to: '2026-12-26', previous: { last: new Set(['e1']), older: new Set(['e2']) } });
  assert.match(t.long, /IB-1.*\(من الأسبوع اللي فات\)/); assert.match(t.long, /IB-2.*\(رجع\)/); assert.doesNotMatch(t.long, /IB-3.*\(/);
  const p = reportText({ rule: { name: 'تقرير' }, items: [{ p: 'أ', t: 'اتصل 01001234567', e: 'x' }], n: 1, from: '2026-12-20', to: '2026-12-26' });
  assert.doesNotMatch(p.long, /01001234567/, 'a run of digits that looks like a phone never reaches a message');
});

test('the channels: a report\'s message is the report itself — the long shape and the short one, never the row\'s summary', () => {
  const rows = plan();
  const [out] = outboundPlan({ rules: [RULE], inserts: rows, gates: { email: true, whatsapp: true } });
  assert.equal(out.ch, 'email'); assert.equal(out.report, true);
  assert.match(out.body, /الأوردرات الرئيسية › متأخر/);
  assert.ok(out.short.length <= 900); assert.ok(out.body.length > out.short.length, 'the long shape is what an e-mail and a free text carry');
  assert.equal(out.title, out.body.split('\n')[0].slice(0, 150));
  // a channel that is off plans nothing, and an alert's message keeps its own 900 and its own shape
  assert.deepEqual(outboundPlan({ rules: [RULE], inserts: rows, gates: { email: false, whatsapp: false } }), []);
  const alert = { at: NOW, kind: 'rule:orders.delay', title: 'متأخر — IB-1', body: 'متأخر ٣ أيام', user_id: 'u1', rule_id: 'r1', meta: {} };
  const [a] = outboundPlan({ rules: [RULE], inserts: [alert], gates: { email: true } });
  assert.equal(a.report, undefined); assert.equal(a.short, undefined); assert.equal(a.title, 'متأخر — IB-1');
});

// security review 27 Dec (two findings on 0320)
import { writePlan } from '../../supabase/functions/_shared/notif-engine.js';
test('security review: a role scope never hands a member an item that names other people (element with no page permission)', () => {
  const rule = { ...RULE, element: 'agents', roles: ['cs'], scope: 'role' };
  const ents = [{ id: 'a1', name: 'تنبيه لسامي بس', users: ['u3'] }];
  const plan = writePlan({ rule, ents, existing: [], members: MEMBERS, roles: ROLES, now: new Date('2026-12-27T10:00:00Z'), lineFor: (e) => e.name, whole: true });
  const to = plan.inserts.map((r) => r.user_id).filter(Boolean);
  assert.ok(!to.includes('u2'), 'منة does not get سامي\'s item through «الدور كله»');
});
test('security review: a phone in Arabic-Indic digits never reaches the report text', () => {
  const out = reportText({ rule: { name: 'تقرير', empty: 'line' }, items: [{ name: 'العميل ٠١٠١٢٣٤٥٦٧٨', ref: 'x', line: 'اتصل على ٠١٠١٢٣٤٥٦٧٨', entity: 'orders' }], n: 1, from: '2026-12-20', to: '2026-12-26' });
  const text = typeof out === 'string' ? out : JSON.stringify(out);
  assert.ok(!/01012345678|٠١٠١٢٣٤٥٦٧٨/.test(text), text);
});
