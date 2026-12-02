import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient } from './stub-supabase.mjs';
// reports.js (IBReportDefs — 0195, Safwat 1 Dec [#15, #16, #17]) against a stub IBSupabase: what the member reads (reports_list — the
// server decides), who he may share a report with, the writes through the RPCs, and what he put in a page himself (his own prefs).
const src = readFileSync(new URL('../../app/js/adapter/reports.js', import.meta.url), 'utf8');
const plain = (v) => JSON.parse(JSON.stringify(v)); const eq = (a, b, m) => assert.deepEqual(plain(a), b, m);
const ok = (data) => ({ data, error: null });
const ADMIN = { id: 'u-admin', role_id: 'admin', status: 'active', level: 'employee' }; const MGR = { id: 'u-mgr', role_id: 'cs', status: 'active', level: 'manager' };
const LEAD = { id: 'u-lead', role_id: 'viewer', status: 'active', level: 'employee' }; const EMP = { id: 'u-emp', role_id: 'ops', status: 'active', level: 'employee' };
const ROLES = [{ id: 'admin', name: 'الإدارة' }, { id: 'ops', name: 'العمليات والشحن', manager_id: 'u-lead' }, { id: 'cs', name: 'خدمة العملاء' }, { id: 'old', name: 'قديم', hidden: true }];
const R1 = 'fa000000-0000-4000-8000-000000000001'; const R2 = 'fa000000-0000-4000-8000-000000000002';
const SPEC = { parts: [{ element: 'orders', type: 'status', states: ['معلّق'], items: [] }] };
const ROWS = [{ id: R1, name: 'معلّق', spec: SPEC, shape: 'number', scope: 'company', role_id: null, home: 'reports:orders', send: null, last_sent: null, created_by: 'u-admin', owner_name: 'أدمن', created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', can_edit: true, mine: true },
  { id: R2, name: 'بتاع موظف', spec: SPEC, shape: 'table', scope: 'me', role_id: null, home: 'reports:orders', send: { at: '09:00', repeat: 'daily', period: 'yesterday' }, last_sent: null, created_by: 'u-emp', owner_name: 'علي', created_at: '2026-12-01T09:00:00Z', updated_at: '2026-12-01T09:00:00Z', can_edit: true, mine: false }];
function load({ me = ADMIN, responses = {}, prefs = {} } = {}) {
  const stub = stubClient({ responses: { 'rpc:reports_list': ok(ROWS), ...responses } }); const events = []; const store = { ...prefs };
  const window = { IBSupabase: { client: stub.client }, IBDirectory: { me: () => me, roles: () => ROLES }, IBPrefs: { get: (k) => store[k], set: (k, v) => { store[k] = plain(v); } } };
  runInNewContext(src, { window, document: { dispatchEvent(e) { events.push(e.detail || {}); }, addEventListener() {} }, CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } } });
  return { D: window.IBReportDefs, stub, events, store };
}
const rpcs = (stub) => stub.calls.filter((c) => c.op === 'rpc').map((c) => c.args);

test('load: what the server lets him read, in the page\'s shape; «mine» = shows in his pages by default; ib:reports announced', async () => {
  const { D, events } = load();
  assert.equal(D.state(), 'idle'); assert.equal(D.ensure(), false, 'the first ask starts the read'); await D.load();
  assert.equal(D.state(), 'ready'); assert.equal(D.ensure(), true);
  eq(D.all().map((r) => [r.id, r.name, r.shape, r.scope, r.home, r.canEdit, r.mine, r.ownerName]), [[R1, 'معلّق', 'number', 'company', 'reports:orders', true, true, 'أدمن'], [R2, 'بتاع موظف', 'table', 'me', 'reports:orders', true, false, 'علي']]);
  eq(D.mine().map((r) => r.id), [R1], 'another member\'s own report is the admin\'s to manage, not in his pages');
  eq(D.get(R2).send, { at: '09:00', repeat: 'daily', period: 'yesterday' }); assert.equal(D.get('x'), null);
  assert.ok(events.some((e) => e.loaded));
  // before 0195 (no function): no reports, never an error on the screen
  const old = load({ responses: { 'rpc:reports_list': { data: null, error: { code: 'PGRST202', message: 'no function' } } } }); await old.D.load();
  assert.equal(old.D.state(), 'ready'); eq(old.D.all(), []);
  const bad = load({ responses: { 'rpc:reports_list': { data: null, error: { code: '500', message: 'x' } } } }); await bad.D.load(); assert.equal(bad.D.state(), 'error');
});

test('«مين يشوفه» [#17]: the admin — the company, any team, himself; a role\'s manager — his team(s) and himself; an employee — himself only', () => {
  eq(load({ me: ADMIN }).D.scopes(), [{ value: 'company', label: 'الشركة كلها' }, { value: 'role:admin', label: 'فريق: الإدارة' }, { value: 'role:ops', label: 'فريق: العمليات والشحن' }, { value: 'role:cs', label: 'فريق: خدمة العملاء' }, { value: 'me', label: 'ليا بس' }]);
  eq(load({ me: MGR }).D.scopes(), [{ value: 'role:cs', label: 'فريقي: خدمة العملاء' }, { value: 'me', label: 'ليا بس' }], 'a «مدير» of his main role');
  eq(load({ me: LEAD }).D.scopes(), [{ value: 'role:ops', label: 'فريقي: العمليات والشحن' }, { value: 'me', label: 'ليا بس' }], 'the role\'s manager named in the settings');
  eq(load({ me: EMP }).D.scopes(), [{ value: 'me', label: 'ليا بس' }]);
  eq(load({ me: null }).D.scopes(), [{ value: 'me', label: 'ليا بس' }]);
  const { D } = load({ me: ADMIN });
  assert.equal(D.scopeLabel({ scope: 'company' }), 'الشركة كلها'); assert.equal(D.scopeLabel({ scope: 'role', roleId: 'cs' }), 'فريق خدمة العملاء');
  assert.equal(D.scopeLabel({ scope: 'me', createdBy: 'u-admin' }), 'ليا بس'); assert.equal(D.scopeLabel({ scope: 'me', createdBy: 'u-emp', ownerName: 'علي' }), 'لـ علي بس');
});

test('save: through report_save only — the server checks who may give which scope; its refusals in Arabic; the list read again', async () => {
  const { D, stub } = load({ responses: { 'rpc:report_save': ok(R1) } }); await D.load();
  eq(await D.save({ name: '  معلّق  ', spec: SPEC, shape: 'chart', scope: 'role', roleId: 'cs', home: 'reports:orders', send: null }), { ok: true, id: R1 });
  eq(rpcs(stub).find((c) => c[0] === 'report_save'), ['report_save', { p: { name: 'معلّق', spec: SPEC, shape: 'chart', scope: 'role', role: 'cs', home: 'reports:orders', send: null } }]);
  assert.equal(rpcs(stub).filter((c) => c[0] === 'reports_list').length, 2, 'read again after the save');
  await D.save({ id: R1, name: 'معلّق', spec: SPEC, scope: 'me', roleId: 'cs' });
  eq(rpcs(stub).filter((c) => c[0] === 'report_save').at(-1)[1].p, { name: 'معلّق', spec: SPEC, shape: 'table', scope: 'me', role: '', home: 'reports:orders', send: null, id: R1 }, 'a role only with the «فريق» scope');
  // the name is checked before any request
  const before = rpcs(stub).length;
  for (const name of ['', '   ', 'x'.repeat(81), 'a<b']) { const r = await D.save({ name, spec: SPEC }); eq([r.ok, r.reason, r.field], [false, 'invalid', 'name']); }
  eq((await D.save({ id: 'not-a-uuid', name: 'x', spec: SPEC })).ok, false); assert.equal(rpcs(stub).length, before);
  // the server's refusals
  const refuse = async (error) => (await load({ responses: { 'rpc:report_save': { data: null, error } } }).D.save({ name: 'x', spec: SPEC }));
  eq([(await refuse({ code: '42501', message: 'not allowed: scope' })).reason, (await refuse({ code: '42501', message: 'not allowed' })).reason, (await refuse({ code: 'P0002', message: 'not found' })).reason], ['scope', 'forbidden', 'notfound']);
  const inv = await refuse({ code: '22023', message: 'invalid: send' }); eq([inv.reason, inv.field, inv.message], ['invalid', 'send', 'ميعاد الإرسال مش مظبوط']);
  assert.match((await refuse({ code: '42501', message: 'not allowed: scope' })).message, /«ليا بس» أو فريقك/);
  assert.match((await refuse({ code: 'PGRST202', message: 'x' })).message, /0195/);
});

test('remove: through report_delete; what he placed of it in his pages goes with it', async () => {
  const { D, stub, store } = load({ prefs: { 'reports.placed': { dashboard: ['rep:' + R1, 'tab:orders:جدول · أوردرات'], 'reports:cs': ['rep:' + R1] } } }); await D.load();
  eq(await D.remove(R1), { ok: true });
  eq(rpcs(stub).at(-1), ['report_delete', { p_id: R1 }]); eq(D.all().map((r) => r.id), [R2]);
  eq(store['reports.placed'], { dashboard: ['tab:orders:جدول · أوردرات'] });
  eq((await D.remove('nope')).ok, false);
  const no = load({ responses: { 'rpc:report_delete': { data: null, error: { code: 'P0002', message: 'not found' } } } }); await no.D.load();
  eq([(await no.D.remove(R1)).reason, no.D.all().length], ['notfound', 2]);
});

test('0205 — an edit and a delete: the admin, and its maker while he may give its «مين يشوفه» — `own` / `beyond` follow the server\'s can_edit; a write refused as «not his to change» reads the list again', async () => {
  const R3 = 'fa000000-0000-4000-8000-000000000003';
  const row = (id, by, scope, can) => ({ id, name: 'تقرير', spec: SPEC, shape: 'table', scope, role_id: scope === 'role' ? 'ops' : null, home: 'reports:orders', send: null, last_sent: null, created_by: by, owner_name: 'x', created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', can_edit: can, mine: true });
  const { D, stub } = load({ me: EMP, responses: { 'rpc:reports_list': ok([row(R1, 'u-emp', 'me', true), row(R2, 'u-emp', 'company', false), row(R3, 'u-lead', 'role', false)]) } }); await D.load();
  eq([D.own(D.get(R1)), D.beyond(D.get(R1))], [true, false], 'his own, his to change');
  eq([D.own(D.get(R2)), D.beyond(D.get(R2))], [true, true], 'his own, shared with the company by the admin: the admin\'s to change');
  eq([D.own(D.get(R3)), D.beyond(D.get(R3))], [false, false], 'another member\'s report was never his');
  eq([D.own(null), D.beyond(null), load({ me: null }).D.beyond(row(R1, 'u-emp', 'me', false))], [false, false, false]);
  // the admin shared R1 wider while its form was open here: the save is refused — and the list is read again, so «تعديل» goes
  const lists = () => rpcs(stub).filter((c) => c[0] === 'reports_list').length; const before = lists();
  stub.responses['rpc:reports_list'] = ok([row(R1, 'u-emp', 'company', false), row(R2, 'u-emp', 'company', false)]);
  stub.responses['rpc:report_save'] = { data: null, error: { code: 'P0002', message: 'not found' } };
  const r = await D.save({ id: R1, name: 'اتعدّل', spec: SPEC, scope: 'me' });
  eq([r.ok, r.reason, r.message], [false, 'notfound', 'التقرير مش موجود، أو تعديله ومسحه مش من حقك']);
  assert.equal(lists(), before + 1, 'read again after the refusal'); eq([D.get(R1).scope, D.get(R1).canEdit, D.beyond(D.get(R1)), D.get(R3)], ['company', false, true, null]);
  stub.responses['rpc:report_delete'] = { data: null, error: { code: 'P0002', message: 'not found' } };
  eq([(await D.remove(R1)).reason, lists(), D.all().length], ['notfound', before + 2, 2], 'a refused delete too — and nothing is dropped from the list');
  // a refusal of another kind changes nothing in the list: it is not read again
  stub.responses['rpc:report_save'] = { data: null, error: { code: '42501', message: 'not allowed: scope' } };
  eq([(await D.save({ id: R1, name: 'x', spec: SPEC, scope: 'company' })).reason, lists()], ['scope', before + 2]);
});

test('«إضافة تقرير موجود»: what the member put in a page himself — his own prefs, a saved report or a reports tab\'s block, once, up to 40', () => {
  const { D, store, events } = load();
  eq(D.placed('dashboard'), []);
  D.place('dashboard', 'rep:' + R1); D.place('dashboard', 'rep:' + R1); D.place('dashboard', 'tab:orders:جدول · أوردرات الفترة'); D.place('dashboard', 'javascript:alert(1)'); D.place('', 'rep:' + R1);
  eq(D.placed('dashboard'), ['rep:' + R1, 'tab:orders:جدول · أوردرات الفترة']); eq(store['reports.placed'], { dashboard: ['rep:' + R1, 'tab:orders:جدول · أوردرات الفترة'] });
  assert.ok(events.some((e) => e.placed === 'dashboard'));
  D.unplace('dashboard', 'rep:' + R1); eq(D.placed('dashboard'), ['tab:orders:جدول · أوردرات الفترة']);
  D.unplace('dashboard', 'tab:orders:جدول · أوردرات الفترة'); eq(store['reports.placed'], {}, 'a page with nothing left is dropped');
  for (let i = 0; i < 45; i++) D.place('reports:cs', 'tab:orders:block ' + i);
  assert.equal(D.placed('reports:cs').length, 40);
  // junk saved in the prefs is not read
  eq(load({ prefs: { 'reports.placed': { dashboard: ['rep:' + R1, 5, 'x'], bad: 'y' } } }).D.placed('dashboard'), ['rep:' + R1]);
});
