import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, KIND_STATE, LOG_KEEP_MS, LOG_MAX, diff, eventsOf, logWith, snapshotOf } from '../../supabase/functions/_shared/team-changes.js';
// Safwat 2 Dec — «أعضاء الفريق › تحديث»: «ناقص في الوضع اضافة عضو و حذف عضو و تعديل عضو و وقف عضو و تنشيط عضو»
// (docs/superpowers/plans/2026-12-02-reports-catalogue.md): the engine's own look at the team — what changed between two looks —
// and the short log the rules read.
const P = (id, x = {}) => ({ id, name: 'عضو ' + id, email: id + '@x.test', phone: '0100000000' + id, role_id: 'ops', title: 'موظف', manager_id: null, status: 'active', custom_perms: {}, extra_roles: [], level: 'employee', ...x });
const kinds = (E) => E.map((e) => e.kind + ':' + e.id).sort();

test('the look holds a name, a status and a fingerprint per member — never a phone, an e-mail or a permission', () => {
  const s = snapshotOf([P('1'), P('2', { custom_perms: { 'orders.view': 'F' } })]);
  assert.deepEqual(Object.keys(s.m).sort(), ['1', '2']); assert.deepEqual(Object.keys(s.m['1']).sort(), ['f', 'n', 's']);
  const txt = JSON.stringify(s); assert.ok(!/0100000000|@x\.test|orders\.view/.test(txt), txt);
  assert.equal(snapshotOf(null), null, 'a team that was not read is no look');
});

test('the first look says nothing; then: a member added, deleted, edited, suspended, activated — each its own event', () => {
  const a = snapshotOf([P('1'), P('2'), P('3'), P('4', { status: 'suspended' }), P('5')]);
  assert.deepEqual(diff(null, a), [], 'no look before = nothing changed');
  assert.deepEqual(diff({ v: 99, m: {} }, a), [], 'a look of another version is not compared');
  const b = snapshotOf([P('1'), P('2', { title: 'مدير' }), P('3', { status: 'suspended' }), P('4', { status: 'active' }), P('6')]);
  assert.deepEqual(kinds(diff(a, b)), ['member_activate:4', 'member_add:6', 'member_delete:5', 'member_edit:2', 'member_suspend:3'].sort());
  assert.equal(diff(a, b).find((e) => e.kind === 'member_delete').name, 'عضو 5', 'the deleted member by the name he had');
  assert.deepEqual(diff(b, b), [], 'nothing changed = nothing said');
});

test('«تعديل عضو» = his own record: name, phone, e-mail, title, team, extra teams, level, manager, his own rights — not his two-step switch', () => {
  const base = snapshotOf([P('1')]);
  for (const x of [{ name: 'اسم جديد' }, { phone: '01111111111' }, { email: 'new@x.test' }, { title: 'مشرف' }, { role_id: 'cs' }, { extra_roles: ['cs'] }, { level: 'manager' }, { manager_id: '9' }, { custom_perms: { 'orders.view': 'F' } }])
    assert.deepEqual(kinds(diff(base, snapshotOf([P('1', x)]))), ['member_edit:1'], JSON.stringify(x));
  assert.deepEqual(diff(base, snapshotOf([P('1', { twofa: true })])), [], 'his own setting is not an edit of him');
  assert.deepEqual(diff(base, snapshotOf([P('1', { extra_roles: [] , level: null })])), [], 'an empty level is «employee»');
  // suspended and edited in the same look: two events, the status first
  assert.deepEqual(diff(base, snapshotOf([P('1', { status: 'suspended', title: 'x' })])).map((e) => e.kind), ['member_suspend', 'member_edit']);
});

test('the log: the events of a look are added at its time; old rows and the overflow drop; a rule reads one state since its last run', () => {
  const t0 = '2026-12-02T08:00:00.000Z'; const t1 = '2026-12-02T08:15:00.000Z';
  let log = logWith(null, [{ kind: 'member_add', id: '6', name: 'نور' }, { kind: 'bogus', id: '1', name: 'x' }], t0);
  assert.deepEqual(log.L, [{ k: 'member_add', id: '6', n: 'نور', at: t0 }]);
  log = logWith(log, [{ kind: 'member_suspend', id: '3', name: 'علي' }], t1);
  assert.deepEqual(eventsOf(log, 'member_add', '2026-12-02T07:45:00.000Z').map((e) => e.id), ['6']);
  assert.deepEqual(eventsOf(log, 'member_add', t1), [], 'behind the rule\'s last run');
  assert.deepEqual(eventsOf(log, 'member_suspend', t1).map((e) => [e.id, e.name, e.at]), [['3', 'علي', t1]]);
  assert.deepEqual(eventsOf(null, 'member_add', t0), []);
  // a row older than the keep time goes with the next look; LOG_MAX rows at most
  const later = new Date(Date.parse(t0) + LOG_KEEP_MS + 60000).toISOString();
  assert.deepEqual(logWith(log, [], later).L.map((x) => x.id), ['3']);
  const many = logWith(null, Array.from({ length: LOG_MAX + 20 }, (_, i) => ({ kind: 'member_edit', id: String(i), name: 'ع' })), t0);
  assert.equal(many.L.length, LOG_MAX); assert.equal(many.L.at(-1).id, String(LOG_MAX + 19));
});

test('the catalogue\'s «أعضاء الفريق › تحديث» holds the five states by the engine\'s ids, in Safwat\'s order, after the attendance', () => {
  const src = readFileSync(new URL('../../app/js/pages/notif-catalog.js', import.meta.url), 'utf8');
  const w = {}; new Function('window', 'self', 'globalThis', 'module', src)(w, w, w, undefined);
  const C = w.IBNotifCatalog; const st = C.statesOf('team', 'update', {}).map((s) => [s.id, s.label]);
  assert.deepEqual(st, [['clock_in', 'تسجيل الحضور'], ['clock_out', 'تسجيل الانصراف'], ...KINDS.map((k) => [k, KIND_STATE[k]]), ['perms', 'تغيير صلاحيات']]); // the last one the database's own alert (2026-12-02-direct-alerts.md)
  assert.deepEqual(KINDS.map((k) => KIND_STATE[k]), ['إضافة عضو', 'حذف عضو', 'تعديل عضو', 'وقف عضو', 'تنشيط عضو']);
  for (const k of KINDS) assert.equal(C.kindOf({ element: 'team', type: 'update', state: k }), 'event');
});
