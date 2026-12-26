import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient, opsOf } from './stub-supabase.mjs';
import { fakeBusy } from './fake-busy.mjs';
// tickets.js (phase 8, 0045) against a stub IBSupabase: the tickets and their recent timeline → the v2 domain's shapes; the writes
// through ticket_create / ticket_act (and the refetch after), the errors in Arabic, the roles behind canWork / canClose, the files
// (the member's own folder, images / PDF ≤ 10 MB), the links (order / maker / customer / conversation) and the live line.
const src = readFileSync(new URL('../../app/js/adapter/tickets.js', import.meta.url), 'utf8');
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const eq = (a, b, msg) => assert.deepEqual(plain(a), plain(b), msg);
const ok = (data) => ({ data, error: null });
const ME = 'u1'; const OTHER = 'u2'; const V1 = 'a0000000-0000-4000-8000-000000000001'; const CC = 'c0000000-0000-4000-8000-000000000001'; const CV = 'c0000000-0000-4000-8000-000000000009';
const row = (o) => ({ id: 1, type: 'customer', title: 'فرق شحن', description: 'اتحاسب 100', priority: 'high', assignee_role: 'الحسابات', order_number: '177611', order_id: 177611, customer: 'هالة',
  cs_customer_id: CC, cs_conversation_id: CV, vendor_id: null, vendor: null, reason: 'أخرى', follow_up: '2026-11-08', attachments: [{ path: OTHER + '/a-x.png', name: 'صورة', type: 'image/png', size: 12 }],
  status: 'open', created_by: OTHER, created_by_name: 'سارة', created_by_role: 'خدمة العملاء', created_at: '2026-11-05T08:00:00Z', last_update: '2026-11-05T09:00:00Z', reopen_count: 0,
  resolution_outcome: null, resolution_note: null, resolved_by_name: null, resolved_at: null, closed_by_name: null, closed_at: null, ...o });
const TICKETS = [row({}), row({ id: 2, type: 'vendor', title: 'المبتكر مابيردش', assignee_role: 'العمليات والشحن', order_number: null, order_id: null, customer: null, cs_customer_id: null, cs_conversation_id: null,
  vendor_id: V1, vendor: 'HANDS', reason: 'مش بيرد', status: 'resolved', created_by: ME, created_by_name: 'منى', created_by_role: 'الحسابات', resolution_outcome: 'مكرر', resolution_note: 'اتكررت', resolved_by_name: 'كريم', resolved_at: '2026-11-05T10:00:00Z', attachments: [] })];
const EVENTS = [
  { id: 2, ticket_id: 1, kind: 'message', at: '2026-11-05T08:00:01Z', actor: OTHER, actor_name: 'سارة', actor_role: 'خدمة العملاء', text: 'اتحاسب 100', old_value: null, new_value: null, attachments: [] },
  { id: 1, ticket_id: 1, kind: 'event', at: '2026-11-05T08:00:00Z', actor: OTHER, actor_name: 'سارة', actor_role: 'خدمة العملاء', text: 'سارة أنشأ التذكرة وعيّنها لدور «الحسابات»', old_value: null, new_value: null, attachments: [] },
];
function load({ responses = {}, perms = { 'tickets.view': 'F', 'tickets.manage': 'F' }, role = 'accounts', realtime = false, prefs = null, extra = [], members = [], busy = null } = {}) {
  const stub = stubClient({ responses: { tickets: ok(TICKETS), ticket_events: ok(EVENTS), ...responses } });
  const events = []; const logs = [];
  const window = { IBSupabase: { client: stub.client }, IB_CONFIG: { realtime },
    IBDirectory: { perm: (k) => perms[k] || 'N', me: () => ({ id: ME, name: 'منى', role_id: role, status: 'active', extra_roles: extra }), members: () => members, roles: () => [{ id: 'admin', name: 'الإدارة' }, { id: 'cs', name: 'خدمة العملاء' }, { id: 'vendors_followup', name: 'متابعة المبتكرين' }, { id: 'accounts', name: 'الحسابات' }, { id: 'ops', name: 'العمليات والشحن' }, { id: 'content', name: 'المحتوى والتصوير' }, { id: 'viewer', name: 'مشاهد' }, { id: 'designer', name: 'التصميم' }, { id: 'developer', name: 'البرمجة' }, { id: 'old', name: 'قديم', hidden: true }] }, // 0128: the teams by their current names
    IBActivity: { log: (action, detail, meta) => { logs.push([action, detail, meta]); return Promise.resolve(); } },
    IBVendors: { store: { findByName: (n) => (n === 'HANDS' ? { id: V1 } : null) } }, IBPrefs: prefs || undefined, ...(busy ? { IBBusy: busy } : {}), crypto: { randomUUID: () => 'abcdef12-0000-4000-8000-000000000000' } };
  runInNewContext(src, { window, document: { dispatchEvent(e) { events.push(e.type); }, visibilityState: 'visible' }, CustomEvent: class { constructor(t) { this.type = t; } },
    Promise, Date, Number, String, Array, Object, JSON, Map, Set, Math, Error, Blob, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {} });
  return { T: window.IBTickets, stub, events, logs };
}
const rpcs = (stub) => stub.calls.filter((c) => c.op === 'rpc').map((c) => c.args);

test('load: the tickets in the v2 shapes (TKT-0001, createdBy, resolution) and the recent timeline oldest first', async () => {
  const { T, stub, events } = load();
  eq((await T.load()).ok, true);
  const a = T.get('TKT-0001');
  eq([a.id, a.dbId, a.assigneeRole, a.orderId, a.followUp, a.createdBy, a.resolution, a.attachments[0].name], ['TKT-0001', 1, 'الحسابات', '177611', '2026-11-08', { name: 'سارة', role: 'خدمة العملاء', uid: OTHER }, null, 'صورة']);
  eq(T.get('TKT-0002').resolution, { outcome: 'مكرر', note: 'اتكررت', by: 'كريم', at: '2026-11-05T10:00:00Z' });
  eq(T.events('TKT-0001').map((e) => [e.kind, e.id]), [['event', 1], ['message', 2]]);
  eq(T.events('TKT-0001')[1].author, { name: 'سارة', role: 'خدمة العملاء' });
  const evq = opsOf(stub.calls, 'ticket_events'); assert(evq.some((c) => c.op === 'gte' && c.args[0] === 'at'));
  assert(events.includes('ib:tickets'));
  eq(T.all().length, 2);
});

test('without tickets.view nothing is read', async () => {
  const { T, stub } = load({ perms: {} });
  eq((await T.load()).ok, true); eq(T.all(), []); eq(opsOf(stub.calls, 'tickets').length, 0);
});

// 0081 (the owner 12 Nov): my roles = the main + the extras; a role outside the old six answers to its name; a hidden one to nothing
test('the extra roles: my ticket roles = the main + the extras by name (a hidden role none); canWork follows them', async () => {
  const d = load({ role: 'accounts', extra: ['designer', 'old', 'designer'] }); await d.T.load();
  eq(d.T.myRoles(), ['الحسابات', 'التصميم']);
  eq([d.T.rolesOf('designer'), d.T.rolesOf('old')], [['التصميم'], []]);
  eq(d.T.actor().role, 'الحسابات'); // the main role acts
});

test('the roles: canWork = the admin or a member of the assigned role (ops holds two); canClose = the admin or the opener', async () => {
  const acc = load(); await acc.T.load();
  eq([acc.T.canWork(acc.T.get('TKT-0001')), acc.T.canClose(acc.T.get('TKT-0001')), acc.T.canWork(acc.T.get('TKT-0002')), acc.T.canClose(acc.T.get('TKT-0002'))], [true, false, false, true]);
  const ops = load({ role: 'ops' }); await ops.T.load();
  eq(ops.T.myRoles(), ['العمليات والشحن']); // 0128: «المحتوى والتصوير» is a team of its own
  eq([ops.T.rolesOf('ops'), ops.T.rolesOf('cs'), ops.T.rolesOf('viewer'), ops.T.rolesOf('')], [['العمليات والشحن'], ['خدمة العملاء'], [], []]); // «مين عنده شغل» (the owner 11 Nov)
  eq([ops.T.canWork(ops.T.get('TKT-0002')), ops.T.isMine(ops.T.get('TKT-0002'))], [true, true]);
  const adm = load({ role: 'admin' }); await adm.T.load();
  eq([adm.T.canWork(adm.T.get('TKT-0001')), adm.T.canClose(adm.T.get('TKT-0001')), adm.T.actor().role], [true, true, 'الإدارة']);
  const view = load({ role: 'viewer', perms: { 'tickets.view': 'P' } }); await view.T.load();
  eq([view.T.canWork(view.T.get('TKT-0001')), view.T.can().manage], [false, false]);
});

test('0097 (owner batch 2 decision 32): one member of the role — that member works it and it is «mine» for them only; membersOf lists the active members of a role (main or extra)', async () => {
  const members = [{ uid: 'u3', name: 'هالة', roleId: 'accounts', extraRoles: [], status: 'active' }, { uid: 'u4', name: 'علي', roleId: 'ops', extraRoles: ['accounts'], status: 'active' },
    { uid: 'u5', name: 'موقوف', roleId: 'accounts', extraRoles: [], status: 'suspended' }, { uid: 'u6', name: 'سارة', roleId: 'cs', extraRoles: [], status: 'active' }];
  const acc = load({ role: 'accounts', members, responses: { tickets: ok([row({ id: 1, assignee_member: OTHER, assignee_member_name: 'هالة' }), row({ id: 5, assignee_role: 'خدمة العملاء', assignee_member: ME, assignee_member_name: 'منى' })]) } });
  await acc.T.load();
  const t1 = acc.T.get('TKT-0001'); const t5 = acc.T.get('TKT-0005');
  eq([t1.assigneeMember, t1.assigneeMemberName, t5.assigneeMemberName], [OTHER, 'هالة', 'منى']);
  eq([acc.T.isMine(t1), acc.T.canWork(t1), acc.T.isMine(t5), acc.T.canWork(t5)], [false, true, true, true]); // the role still works it; «mine» = the member
  eq(acc.T.membersOf('الحسابات').map((m) => m.name), ['علي', 'هالة']); // an extra role counts; a suspended member never
  eq(acc.T.membersOf('خدمة العملاء').map((m) => m.uid), ['u6']);
  // create / update carry the member; the log says «عضو» / «كل الدور», never the id
  acc.stub.responses['rpc:ticket_create'] = ok(9); acc.stub.responses['rpc:ticket_act'] = ok(null);
  await acc.T.create({ type: 'internal', title: 'x', description: 'y', priority: 'low', assigneeRole: 'الحسابات', assigneeMember: 'u3' });
  eq(rpcs(acc.stub).find((c) => c[0] === 'ticket_create')[1].p_input.assigneeMember, 'u3');
  await acc.T.update('TKT-0001', { assigneeMember: '' });
  eq(rpcs(acc.stub).filter((c) => c[0] === 'ticket_act').at(-1)[1].p_args, { assigneeMember: '' });
  assert(!JSON.stringify(acc.logs).includes('u3'));
  assert(acc.logs.some((l) => /assigneeMember=كل الدور/.test(l[1])));
});

test('create: ticket_create with the v2 form (the maker by name → its id), the activity row without text, the ticket refetched', async () => {
  const { T, stub, logs } = load({ responses: { 'rpc:ticket_create': ok(7) } });
  await T.load();
  const more = TICKETS.concat([row({ id: 7, type: 'vendor', vendor_id: V1, vendor: 'HANDS', title: 'تأخير' })]);
  stub.responses.tickets = (q) => { const f = q.find((c) => c.op === 'eq' && c.args[0] === 'id'); return ok(f ? more.filter((t) => t.id === f.args[1]) : more); };
  const r = await T.create({ type: 'vendor', title: 'تأخير', description: 'سر الوصف', priority: 'normal', assigneeRole: 'متابعة المبتكرين', vendor: 'HANDS', reason: 'تأخير تسليم', orderId: '', followUp: '' });
  eq(r, { ok: true, id: 'TKT-0007' });
  eq(rpcs(stub).at(-1), ['ticket_create', { p_input: { type: 'vendor', title: 'تأخير', description: 'سر الوصف', priority: 'normal', assigneeRole: 'متابعة المبتكرين', reason: 'تأخير تسليم', followUp: null, attachments: [], vendorId: V1 } }]);
  eq(logs.at(-1), ['ticket.create', 'TKT-0007 · vendor · متابعة المبتكرين', { entity: 'ticket', entity_id: 'TKT-0007' }]);
  assert(!JSON.stringify(logs).includes('سر الوصف'));
  assert(T.get('TKT-0007'));
});

test('0082 createRequest: ticket_request_create with the kind and the project (internal, the kind\'s role unless picked by the server), the kind and project read back; an unknown kind refused before any call; requests() = the tickets of a kind', async () => {
  const { T, stub, logs } = load({ responses: { 'rpc:ticket_request_create': ok(8) } });
  await T.load();
  const more = TICKETS.concat([row({ id: 8, type: 'internal', kind: 'design', project: 'الشتا', title: 'بوستات', assignee_role: 'ديزاينر', order_number: null, order_id: null, customer: null, cs_customer_id: null, cs_conversation_id: null })]);
  stub.responses.tickets = (q) => { const f = q.find((c) => c.op === 'eq' && c.args[0] === 'id'); return ok(f ? more.filter((t) => t.id === f.args[1]) : more); };
  eq((await T.createRequest('logo', { title: 'x', description: 'x' })).reason, 'invalid');
  const r = await T.createRequest('design', { title: 'بوستات', description: 'سر الوصف', project: '  الشتا ', priority: 'high', followUp: '2026-11-20', attachments: [{ path: ME + '/a.png', name: 'a.png', type: 'image/png', size: 3 }] });
  eq(r, { ok: true, id: 'TKT-0008' });
  eq(rpcs(stub).at(-1), ['ticket_request_create', { p_kind: 'design', p_project: 'الشتا', p_input: { title: 'بوستات', description: 'سر الوصف', priority: 'high', followUp: '2026-11-20', attachments: [{ path: ME + '/a.png', name: 'a.png', type: 'image/png', size: 3 }] } }]);
  eq(logs.at(-1), ['ticket.create', 'TKT-0008 · design · 1 مرفق', { entity: 'ticket', entity_id: 'TKT-0008' }]);
  assert(!JSON.stringify(logs).includes('سر الوصف'));
  eq([T.get('TKT-0008').kind, T.get('TKT-0008').project, T.get('TKT-0001').kind], ['design', 'الشتا', null]);
  eq(T.requests().map((t) => t.id), ['TKT-0008']); eq(T.requests('dev'), []);
  assert.match(stub.calls.find((c) => c.table === 'tickets' && c.op === 'select').args[0], /\bkind, project\b/);
  const ro = load({ perms: { 'tickets.view': 'F', 'tickets.manage': 'N' } }); eq((await ro.T.createRequest('dev', { title: 'x', description: 'x' })).reason, 'forbidden');
});

test('the actions go to ticket_act by number; the server\'s refusals come back in Arabic, the reply text never in the log', async () => {
  const { T, stub, logs } = load({ responses: { 'rpc:ticket_act': (a) => (a.p_action === 'reply' && a.p_id === 2 ? { data: null, error: { code: '22023', message: 'invalid: closed' } } : a.p_action === 'close' ? { data: null, error: { code: '42501', message: 'not the opener' } } : ok(null)) } });
  await T.load();
  eq(await T.setStatus('TKT-0001', 'in_progress'), { ok: true });
  eq(rpcs(stub).at(-1), ['ticket_act', { p_id: 1, p_action: 'set_status', p_args: { status: 'in_progress' } }]);
  eq(logs.at(-1)[0], 'ticket.set_status'); eq(logs.at(-1)[1], 'TKT-0001 · open → in_progress');
  eq(await T.reply('TKT-0002', 'سر الرد', [{ path: ME + '/x.pdf', name: 'إيصال', type: 'application/pdf', size: 4 }]), { ok: false, reason: 'invalid', field: 'closed', message: 'الطلب مغلق — أعد فتحه الأول' });
  eq((await T.close('TKT-0001')).message, 'مفيش صلاحية للإجراء ده');
  await T.reply('TKT-0001', 'سر الرد', []);
  eq(rpcs(stub).at(-1), ['ticket_act', { p_id: 1, p_action: 'reply', p_args: { text: 'سر الرد', attachments: [] } }]);
  assert(!JSON.stringify(logs).includes('سر الرد'));
  await T.update('TKT-0001', { priority: 'urgent', followUp: null });
  eq(rpcs(stub).at(-1)[1].p_args, { priority: 'urgent', followUp: '' });
  await T.resolve('TKT-0001', { outcome: 'اتحلت المشكلة', note: 'n' });
  eq(rpcs(stub).at(-1)[1], { p_id: 1, p_action: 'resolve', p_args: { outcome: 'اتحلت المشكلة', note: 'n' } });
  const noManage = load({ perms: { 'tickets.view': 'P' } }); await noManage.T.load();
  eq((await noManage.T.setStatus('TKT-0001', 'waiting')).reason, 'forbidden'); eq(rpcs(noManage.stub).length, 0);
});

test('files: images / PDF ≤ 10 MB into tickets/<my uid>/…, a signed link for 10 minutes', async () => {
  const { T, stub } = load({ responses: { 'storage:tickets:createSignedUrl': ok({ signedUrl: 'https://x/signed' }) } });
  const r = await T.upload({ name: 'صورة الكسر (1).PNG', type: 'image/png', size: 2048 });
  eq(r.ok, true); eq(r.file.path, ME + '/abcdef12-1.png'); eq(r.file.name, 'صورة الكسر (1).PNG');
  const up = opsOf(stub.calls, 'storage:tickets').find((c) => c.op === 'upload'); eq(up.args[0], ME + '/abcdef12-1.png'); eq(up.args[2], { contentType: 'image/png', upsert: false });
  eq((await T.upload({ name: 'a.html', type: 'text/html', size: 10 })).reason, 'invalid');
  eq((await T.upload({ name: 'big.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 })).message, 'الملف أكبر من 10 ميجا');
  eq(await T.fileUrl(ME + '/abcdef12-1.png'), 'https://x/signed');
  await T.fileUrl(ME + '/abcdef12-1.png'); eq(opsOf(stub.calls, 'storage:tickets').filter((c) => c.op === 'createSignedUrl').length, 1); // cached
  eq(T._test.safeName('../../etc/passwd'), 'passwd');
});

test('links: the open tickets of an order, a maker, a customer, a conversation', async () => {
  const { T } = load(); await T.load();
  eq(T.forOrder('177611').map((t) => t.id), ['TKT-0001']);
  eq(T.forVendor(V1).map((t) => t.id), []); // TKT-0002 is resolved
  eq(T.forCustomer(CC).map((t) => t.id), ['TKT-0001']);
  eq(T.forConversation(CV, true).map((t) => t.id), ['TKT-0001']);
});

test('live: the private «tickets» broadcast → one load(); sign-out removes it', async () => {
  const { T, stub } = load({ realtime: true }); await T.load();
  const ch = stub.calls.find((c) => c.op === 'channel'); eq(ch.args, ['tickets', { config: { private: true } }]);
  const before = opsOf(stub.calls, 'tickets').filter((c) => c.op === 'select').length;
  await stub.emitBroadcast('changed', { at: 'x' }); await new Promise((r) => setTimeout(r, 400));
  assert(opsOf(stub.calls, 'tickets').filter((c) => c.op === 'select').length > before);
  T.clear(); assert(stub.calls.some((c) => c.op === 'removeChannel'));
});

test('the bell: from the first load on (no write at sign-in), a new ticket for my role and a reply by someone else; opening one marks it seen', async () => {
  const store = new Map(); const writes = []; const prefs = { get: (k) => (store.has(k) ? store.get(k) : null), set: (k, v) => { store.set(k, v); writes.push([k, JSON.parse(JSON.stringify(v))]); return Promise.resolve({ ok: true }); } };
  const later = new Date(Date.now() + 60000).toISOString();
  const OLD = '2026-01-01T08:00:00Z'; const oldT = TICKETS.map((t) => ({ ...t, created_at: OLD, last_update: OLD })); const oldE = EVENTS.map((e) => ({ ...e, at: OLD }));
  const { T, stub } = load({ prefs, responses: { tickets: ok(oldT), ticket_events: ok(oldE) } });
  await T.load();
  eq(T.bell(), []); eq(writes, []); // the seeded history is older than the baseline; nothing written yet
  stub.responses.tickets = ok(oldT.concat([row({ id: 5, title: 'جديدة', created_by: OTHER, created_at: later, last_update: later })]));
  stub.responses.ticket_events = ok(oldE.concat([
    { id: 9, ticket_id: 5, kind: 'event', at: later, actor: OTHER, actor_name: 'سارة', actor_role: 'خدمة العملاء', text: 'x', old_value: null, new_value: null, attachments: [] },
    { id: 10, ticket_id: 1, kind: 'message', at: later, actor: OTHER, actor_name: 'سارة', actor_role: 'خدمة العملاء', text: 'العميلة اتصلت', old_value: null, new_value: null, attachments: [] },
    { id: 11, ticket_id: 2, kind: 'message', at: later, actor: ME, actor_name: 'منى', actor_role: 'الحسابات', text: 'ردي أنا', old_value: null, new_value: null, attachments: [] }]));
  await T.load();
  eq(T.bell().map((b) => [b.id, b.kind, b.sub]).sort(), [['TKT-0001', 'update', 'رد من سارة: العميلة اتصلت'], ['TKT-0005', 'new', 'طلب جديد لدور «الحسابات» من سارة']]);
  eq(writes.length, 1); eq(writes[0][0], 'tickets.seen'); // the baseline saved with the first item
  T.markSeen('TKT-0005');
  eq(store.get('tickets.seen').ids, { 5: 9 });
  eq(T.bell().map((b) => b.id), ['TKT-0001']);
});

test('0113: the group — members on the row, a member works it, add / remove go to ticket_act; a database before 0113 loads without the column', async () => {
  const people = [{ uid: 'u3', name: 'بسمة', status: 'active', roleId: 'viewer' }, { uid: 'u4', name: 'كريم', status: 'active', roleId: 'cs' }, { uid: 'u5', name: 'موقوف', status: 'suspended', roleId: 'cs' }];
  const grp = [row({ id: 7, assignee_role: 'خدمة العملاء', created_by: OTHER, members: [ME, 'u3'] })];
  const { T, stub, logs } = load({ role: 'viewer', perms: { 'tickets.view': 'P', 'tickets.manage': 'F' }, members: people, responses: { tickets: ok(grp), ticket_events: ok([]) } });
  await T.load();
  const t = T.get('TKT-0007'); eq(t.members, [ME, 'u3']);
  assert(T.inGroup(t) && T.canWork(t) && T.isMine(t) && T.canAddMembers(t)); assert(!T.canClose(t));
  assert(T.canRemoveMember(t, ME)); assert(!T.canRemoveMember(t, 'u3'));
  eq(T.addable(t).map((m) => m.uid), ['u4']);
  assert.match(stub.calls.find((c) => c.table === 'tickets' && c.op === 'select').args[0], /, members$/);
  await T.addMembers('TKT-0007', ['u4']);
  eq(rpcs(stub).at(-1), ['ticket_act', { p_id: 7, p_action: 'add_members', p_args: { members: ['u4'] } }]);
  await T.removeMember('TKT-0007', ME);
  eq(rpcs(stub).at(-1), ['ticket_act', { p_id: 7, p_action: 'remove_member', p_args: { member: ME } }]);
  assert(!JSON.stringify(logs).includes('u4'), 'no member id in the log');
  // before 0113: 42703 on the column → the list again without it
  let n = 0; const old = load({ responses: { tickets: () => (n++ === 0 ? { data: null, error: { code: '42703', message: 'column tickets.members does not exist' } } : ok(TICKETS)) } });
  eq(await old.T.load(), { ok: true }); eq(old.T.all().length, 2);
});

test('0113 voice notes removed (the owner 17 Nov): no recorder upload in the adapter; an old one is still known so the chat can leave it out', () => {
  const { T } = load();
  eq(typeof T.uploadVoice, 'undefined');
  assert(T.isVoice({ type: 'audio/webm;codecs=opus' })); assert(!T.isVoice({ type: 'image/png' }));
});

// Safwat 23 Dec («اصلحه»): the 30 s check landed right after a click on another page and «بنحمّل…» showed as if the click were
// loading. The reads behind the member's back — the check and a teammate's change — go under IBBusy.hush, and each is sent once (a
// query builder sends its request again at every then(): handed to hush as it is, it would be read twice)
test('the reads behind the member\'s back — the 30 s check and a teammate\'s change — go under IBBusy.hush, each read sent once', async () => {
  const busy = fakeBusy(); let newest = null; const heads = []; const full = [];
  const { T, stub } = load({ busy, realtime: true, responses: { tickets: (q) => {
    if (q.some((c) => c.op === 'select' && c.args[0] === 'last_update')) { heads.push(busy.st.n); return ok(newest ? [{ last_update: newest }] : []); }
    full.push(busy.st.n); return ok(TICKETS);
  } } });
  await T.load(); assert(full.length && full.every((n) => n === 0), 'the page\'s own load is the member\'s: not hushed'); full.length = 0;
  newest = '2026-11-05T09:00:00Z'; assert.equal(await T.check(), false, 'nothing newer');
  eq(heads, [1], 'the check\'s read: once, under the hush'); eq(full, []);
  newest = '2026-11-06T09:00:00Z'; assert.equal(await T.check(), true, 'a newer ticket: one reload');
  eq(heads, [1, 1]); eq(full, [1], 'the reload after it: under the hush');
  await stub.emitBroadcast('changed'); await new Promise((r) => setTimeout(r, 400));
  eq(full, [1, 1], 'a teammate\'s change: the reload under the hush');
  assert.equal(busy.st.n, 0, 'nothing left hushed');
});

// usage plan decision 25 (24 Dec): the 30 s check reads every 2 minutes while the «tickets» line is joined (≈ 800 requests a day before)
test('decision 25 — the check reads every 2 minutes while the «tickets» line is joined; joining / dropped: every call reads', async () => {
  let reads = 0;
  const { T, stub } = load({ realtime: true, responses: { tickets: (q) => { if (q.some((c) => c.op === 'select' && c.args[0] === 'last_update')) { reads += 1; return ok([]); } return ok(TICKETS); } } });
  await T.load(); T.subscribe();
  const line = stub.channels.find((c) => c.name === 'tickets'); assert.ok(line, 'the live line');
  const real = Date.now; let now = real.call(Date); Date.now = () => now;
  try {
    await T.check(); await T.check(); assert.equal(reads, 2, 'joining: every call reads');
    line.state = 'joined';
    now += 90000; await T.check(); assert.equal(reads, 2, 'joined, 90 s after the last read: no read');
    now += 30000; await T.check(); assert.equal(reads, 3, 'two minutes after the last read: one read');
    line.state = 'closed'; await T.check(); assert.equal(reads, 4, 'the line closed: every call reads again');
  } finally { Date.now = real; }
});
