import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient, opsOf } from './stub-supabase.mjs';
import { fakeBusy } from './fake-busy.mjs';
// cs.js (phase 6) against a stub IBSupabase: the customers through the rpc only (never the base table's phone), the conversations
// of the last 90 days / open with their messages, the segments / campaigns / channels / settings → the v2 prototype's shapes;
// the writes (messages, status, close with mood + rating, a lead, mood / tags, notes, override, merge, segments, campaigns,
// settings), the reasons, the activity rows (ids / names / statuses only), the permissions, the Realtime reload.
const src = readFileSync(new URL('../../app/js/adapter/cs.js', import.meta.url), 'utf8');
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const eq = (a, b, msg) => assert.deepEqual(plain(a), plain(b), msg); // the adapter's values live in the vm realm
const ME = 'u1'; const SARA = 'u2'; const C1 = 'c0000000-0000-4000-8000-000000000001'; const C2 = 'c0000000-0000-4000-8000-000000000002'; const V1 = 'a0000000-0000-4000-8000-000000000001';
const K1 = 'd0000000-0000-4000-8000-000000000001'; const K2 = 'd0000000-0000-4000-8000-000000000002'; const G1 = 'e0000000-0000-4000-8000-000000000001';
const ok = (data) => ({ data, error: null });
const DAY = 864e5; const NOW = Date.now(); const iso = (msAgo) => new Date(NOW - msAgo).toISOString();
const CUST = [
  { id: C1, phone: '01012345678', name: 'نهى عبد الرحمن', ig: '@noha', city: 'القاهرة', province: 'القاهرة', address: '12 ش عباس العقاد', address2: null, mood: null, tags: ['فخار'], consent: true, auto_consent: true, source: 'الموقع', created_from: 'orders', blocked_at: null, merged_into: null, created_at: '2026-03-01T10:00:00Z',
    orders: 2, total: '800.00', last_order_at: iso(13 * DAY), refused: 0, returned: 1, open_complaints: 1, late_open: 1, conversations: 1, last_active_at: iso(3600e3), rating_sat: '4.5', rating_manners: '3.0', rating_count: 2, override_stars: null, override_reason: null,
    order_list: [{ id: 178611, status: 'جاري التنفيذ', total: 1250, placed_at: iso(13 * DAY) }, { id: 176980, status: 'مكتمل', total: 980, placed_at: '2026-10-02T09:00:00Z' }, { id: 170001, status: 'استرجاع', total: 300, placed_at: '2026-09-02T09:00:00Z' }] },
  { id: C2, phone: '011••••6677', name: 'Mariam Khaled', ig: null, city: null, province: null, address: null, address2: null, mood: 'متضايق', tags: [], consent: true, auto_consent: false, source: null, created_from: 'manual', blocked_at: null, merged_into: null, created_at: '2026-10-20T10:00:00Z',
    orders: 0, total: 0, last_order_at: null, refused: 0, returned: 0, open_complaints: 0, late_open: 0, conversations: 0, last_active_at: '2026-10-20T10:00:00Z', rating_sat: null, rating_manners: null, rating_count: 0, override_stars: 4, override_reason: 'تعديل يدوي', order_list: [] },
  { id: 'c0000000-0000-4000-8000-000000000003', phone: null, name: 'مدموج', merged_into: C1, created_at: '2026-10-01T00:00:00Z', orders: 0, total: 0, tags: [], order_list: [] },
];
const CONVS = [
  { id: K1, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: C1, vendor_id: null, handle: null, external_id: null, status: 'مستنية ردنا', assignee: SARA, outcome: null, tags: ['شكوى'], last_in_at: iso(18 * 60000), last_out_at: null, waiting_since: iso(18 * 60000), unread: 2, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: iso(3 * 3600e3), updated_at: iso(18 * 60000) },
  { id: K2, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', customer_id: null, vendor_id: V1, handle: null, external_id: null, status: 'اتحلت', assignee: null, outcome: 'اتحل', tags: [], last_in_at: iso(2 * DAY), last_out_at: iso(2 * DAY), waiting_since: null, unread: 0, snoozed_until: null, closed_at: iso(DAY), closed_by: ME, created_by: ME, created_at: iso(3 * DAY), updated_at: iso(DAY) },
];
const MSGS = [
  { id: 'm1', conversation_id: K1, kind: 'in', text: 'الأوردر 178611 اتأخر ليه؟', author: null, delivery: null, meta: {}, created_at: iso(3 * 3600e3) },
  { id: 'm2', conversation_id: K1, kind: 'auto', text: 'أهلاً نهى 🙏', author: null, delivery: 'sent', meta: { tpl: 'تنبيه تأخير مسبق' }, created_at: iso(2 * 3600e3) },
  { id: 'm3', conversation_id: K1, kind: 'note', text: 'كلموا الورشة', author: SARA, delivery: null, meta: {}, created_at: iso(18 * 60000) },
  { id: 'm4', conversation_id: K2, kind: 'out', text: 'إمتى التسليم؟', author: ME, delivery: 'read', meta: {}, created_at: iso(2 * DAY) },
];
const SEG = { id: G1, name: 'VIP راضيين', min_total: '5000.00', min_orders: null, moods: ['سعيد'], last_kind: 'in90', last_from: null, last_to: null, ranges: { sat: [4, 5] }, include_unrated: false, add_ids: [C2], remove_ids: [], created_by: ME, created_at: '2026-10-01T00:00:00Z', updated_at: null };
const CAMP = { id: 'f0000000-0000-4000-8000-000000000001', name: 'عرض أكتوبر', segment_id: G1, channel: 'wa1', body: 'خصم 10%', image_path: null, discount_code: 'OCT10', scheduled_at: null, cap_per_day: 300, min_delay_s: 20, status: 'مسودة', size: 12, stats: { sent: 3, read: 1 }, created_by: ME, created_at: '2026-10-21T00:00:00Z', updated_at: iso(DAY) };
const CHANS = [{ id: 'wa1', name: 'واتساب 1 · العملاء', audience: 'customers', kind: 'qr', status: 'disconnected', number: null, cap_per_day: 300, since: null, last_message_at: null, updated_at: null }, { id: 'messenger', name: 'ماسنجر', audience: 'customers', kind: 'meta', status: 'disconnected', number: null, cap_per_day: 1000, since: null, last_message_at: null, updated_at: null }];
const BASE_PERMS = { 'cs.view': 'F', 'cs.reply': 'F', 'cs.manage': 'F', 'sensitive.customer_phone': 'F', 'orders.view': 'F' };
function load({ responses = {}, perms = BASE_PERMS, admin = false, channelThrows = false, win = {}, later = setTimeout } = {}) { // later: a quicker clock for what waits seconds
  const stub = stubClient({ channelThrows, responses: { 'rpc:cs_customers_list': ok(CUST), cs_conversations: ok(CONVS), cs_messages: ok(MSGS), cs_segments: ok([SEG]), cs_campaigns: ok([CAMP]), cs_channels: ok(CHANS),
    cs_customer_notes: ok([{ id: 1, customer_id: C1, text: 'بتحب التغليف كهدية', author: SARA, at: iso(2 * 3600e3) }]), cs_team_ratings: ok([{ id: 1, customer_id: C1, conversation_id: K2, sat: 4, manners: 3, note: null, by_user: ME, at: iso(5 * DAY) }]),
    settings: ok({ data: { routing: 'manual', sla_warn: 5, sla_late: 20 } }), ...responses } });
  const events = []; const logs = [];
  const members = [{ id: 'M01', uid: ME, name: 'صفوت كمال', role: 'أدمن', status: 'active' }, { id: 'M02', uid: SARA, name: 'سارة أحمد', role: 'عمليات', status: 'active' }, { id: 'M05', uid: 'u5', name: 'كريم سامي', role: 'مشاهد', status: 'active' }, { id: 'M06', uid: 'u6', name: 'نورا', role: 'خدمة العملاء', status: 'suspended' }];
  const window = { IBSupabase: { client: stub.client }, IBAuth: { session: () => ({ user: { id: ME } }) }, IBDirectory: { perm: (k) => perms[k] || 'N', me: () => ({ id: ME, role_id: admin ? 'admin' : 'ops' }), members: () => members },
    IBActivity: { log: (action, detail, meta) => { logs.push([action, detail, meta]); return Promise.resolve(); } },
    IBVendors: { store: { get: (id) => (id === V1 ? { id: V1, name: 'Art Craft' } : null) } },
    IbtekrCS: { normPhone: (v) => String(v).replace(/\D/g, ''), validateRatingOverride: (s, r) => (!(s >= 1 && s <= 5) ? 'اختار تقييم' : !r ? 'اكتب السبب' : null), validateTeamRating: (r) => (r && r.sat >= 1 && r.sat <= 5 && r.manners >= 1 && r.manners <= 5 ? {} : { sat: 'x' }), validateSegment: (s, names) => (!String(s.name || '').trim() ? { name: 'اكتب اسم الشريحة' } : names.includes(s.name) ? { name: 'الاسم موجود' } : {}) } };
  Object.assign(window, win); // a page's own piece a test needs beside the adapter (IBCustomerFilters …)
  runInNewContext(src, { window, document: { dispatchEvent(e) { events.push(e.type); } }, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }, Promise, Date, Number, String, Array, Object, JSON, Map, Set, Math, setTimeout: later, clearTimeout, Intl, Error });
  return { S: window.IBCS, stub, events, logs };
}
const inserted = (stub, table) => opsOf(stub.calls, table).filter((c) => c.op === 'insert').map((c) => c.args[0]);

test('load: the customers through the rpc only (merged rows dropped), the conversations with their messages in chunks, segments / campaigns / channels / settings → the prototype shapes; ib:cs', async () => {
  const { S, stub, events } = load();
  await S.load();
  assert.equal(S.state(), 'ready');
  assert.ok(stub.calls.some((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list'));
  assert.ok(!stub.calls.some((c) => c.table === 'cs_customers'), 'the base table is never read');
  const convOps = opsOf(stub.calls, 'cs_conversations');
  assert.equal(convOps[1].op, 'or'); assert.match(convOps[1].args[0], /^status\.neq\.اتحلت,updated_at\.gte\.\d{4}-/);
  eq(opsOf(stub.calls, 'cs_messages')[1], { op: 'in', args: ['conversation_id', [K1, K2]] });
  const cu = plain(S.customer(C1));
  assert.equal(cu.phone, '01012345678'); assert.equal(cu.total, 800); assert.equal(cu.orders, 2); assert.equal(cu.lastOrderDays, 13); assert.equal(cu.returned, 1); assert.equal(cu.openComplaints, 1); assert.equal(cu.lateOpen, 1);
  assert.equal(cu.ratingSat, 4.5); assert.equal(cu.ratingManners, 3); assert.equal(cu.ratingCount, 2); assert.equal(cu.manualRating, null);
  eq(cu.orderList.map((o) => [o[0], o[1], o[3]]), [['178611', 'Processing', 'Late'], ['176980', 'Completed', null], ['170001', 'Cancelled', null]]);
  assert.match(cu.orderList[0][2], /^1,250 ج\.م · \d+ [^ ]+$/);
  eq(cu.channels, ['whatsapp']); assert.equal(cu.notes.length, 1); assert.equal(cu.notes[0].author, 'سارة أحمد'); assert.equal(cu.notes[0].text, 'بتحب التغليف كهدية');
  eq(cu.ratings.map((r) => [r.sat, r.manners, r.by, r.chat]), [[4, 3, 'صفوت كمال', K2]]);
  const c2 = S.customer(C2); assert.equal(c2.phone, '011••••6677'); assert.equal(c2.mood, 'متضايق'); assert.equal(c2.manualRating, 4); assert.equal(c2.ratingReason, 'تعديل يدوي'); assert.equal(c2.lastOrderDays, null); assert.equal(c2.autoConsent, false);
  assert.equal(S.data.customers.length, 2, 'the merged row is not listed');
  const v = plain(S.conv(K1));
  assert.equal(v.who, C1); assert.equal(v.assignee, 'سارة أحمد'); assert.equal(v.assigneeUid, SARA); assert.equal(v.waiting, 18); assert.equal(v.unread, 2); eq(v.tags, ['شكوى']);
  eq(v.msgs.map((m) => [m.t, m.author, m.tpl, m.delivery]), [['in', '', null, null], ['auto', '', 'تنبيه تأخير مسبق', 'sent'], ['note', 'سارة أحمد', null, null]]);
  // m1 is 3 hours old and m3 18 minutes: a clock when they fell today, «أمس» when the run sits just after midnight (the label follows the real clock)
  assert.match(v.msgs[0].time, /^(\d{1,2}:\d{2} [صم]|أمس)$/); assert.match(v.time, /^(\d{1,2}:\d{2} [صم]|أمس)$/);
  const v2 = S.conv(K2); assert.equal(v2.who, V1); assert.equal(v2.assignee, 'غير معيّنة'); assert.equal(v2.waiting, 0); assert.equal(v2.time, 'أمس');
  eq(plain(S.data.segments[0]), { id: G1, name: 'VIP راضيين', minTotal: 5000, minOrders: '', moods: ['سعيد'], last: 'in90', lastFrom: '', lastTo: '', ranges: { sat: [4, 5] }, includeUnrated: false, add: [C2], remove: [], filters: {} }); // filters: 0195
  const k = S.data.campaigns[0]; assert.equal(k.seg, 'VIP راضيين'); assert.equal(k.from, 'واتساب 1 · العملاء'); assert.equal(k.sent, 3); assert.equal(k.read, 1); assert.equal(k.status, 'مسودة'); assert.match(k.sub, /^مسودة — آخر تعديل أمس$/);
  assert.equal(S.data.channels.wa1.status, 'disconnected'); assert.equal(S.data.channels.wa1.cap, 300); assert.equal(S.data.channels.messenger.kind, 'meta'); assert.equal(S.data.channels.wa1.last, 'مش مربوط');
  eq(plain(S.data.settings), { routing: 'manual', slaWarn: 5, slaLate: 20, hours: S.DEFAULT_SETTINGS.hours, autoCloseDays: 3, live: { wa: false, campaigns: false } });
  assert.ok(events.includes('ib:cs'));
});

test('cs.view = N reads nothing; a failing rpc → error; the agents are the active members of the service roles', async () => {
  const none = load({ perms: {} }); await none.S.load();
  assert.equal(none.stub.calls.filter((c) => c.op === 'from' || c.op === 'rpc').length, 0); assert.equal(none.S.state(), 'ready'); eq(none.S.data.customers, []);
  const bad = load({ responses: { 'rpc:cs_customers_list': { data: null, error: { code: '42501' } } } }); await bad.S.load();
  assert.equal(bad.S.state(), 'error');
  const { S } = load();
  eq(plain(S.agents()).map((a) => [a.name, a.role]), [['صفوت كمال', 'أدمن'], ['سارة أحمد', 'عمليات']]);
  // 2026-12-26-dashboard-roles-tiles.md decision 2: the agents by their role's id — the live teams carry new names (0128)
  const live = [{ id: 'M01', uid: ME, name: 'صفوت كمال', role: 'الإدارة', roleId: 'admin', status: 'active' }, { id: 'M02', uid: SARA, name: 'سارة أحمد', role: 'العمليات والشحن', roleId: 'ops', status: 'active' },
    { id: 'M03', uid: 'u3', name: 'منى', role: 'الحسابات', roleId: 'accounts', status: 'active' }, { id: 'M04', uid: 'u4', name: 'هدى', role: 'متابعة المبتكرين', roleId: 'vendors_followup', status: 'active' }, { id: 'M07', uid: 'u7', name: 'نور', role: 'أدمن', roleId: 'viewer', status: 'active' }];
  const L = load({ win: { IBDirectory: { perm: (k) => BASE_PERMS[k] || 'N', me: () => ({ id: ME, role_id: 'admin' }), members: () => live } } });
  eq(plain(L.S.agents()).map((a) => a.name), ['صفوت كمال', 'سارة أحمد', 'هدى']); // not the accounts member, not a viewer whose team is named like the old admin
  eq(S.can(), { view: 'F', reply: true, manage: true, phone: true, orders: true, admin: false });
});

test('withDays puts a day row before each new day; timeLabel: today a clock, yesterday «أمس», else the date', () => {
  const { S } = load();
  // the local noon of NOW's day, not NOW: in the last minute before midnight «2 days ago + 1 minute» fell on the next day (an extra day row)
  const T = new Date(NOW).setHours(12, 0, 0, 0);
  const rows = S.withDays([{ at: new Date(T - 2 * DAY).toISOString(), t: 'in' }, { at: new Date(T - 2 * DAY + 60000).toISOString(), t: 'out' }, { at: new Date(T).toISOString(), t: 'in' }], T);
  eq(rows.map((r) => r.t), ['day', 'in', 'out', 'day', 'in']); assert.equal(rows[3].text, 'اليوم');
  assert.equal(S.timeLabel(T - DAY, T), 'أمس'); assert.match(S.timeLabel(T - 40 * DAY, T), /^\d{1,2} [^\d ]+$/);
});

test('send / note / event insert a message of that kind (out: no delivery of our own — the server queues it); the log carries no text', async () => {
  const { S, stub, logs } = load({ responses: { cs_messages: (q) => (q.some((c) => c.op === 'insert') ? ok([{ id: 'm9', conversation_id: K1, kind: q.find((c) => c.op === 'insert').args[0].kind, text: 'x', author: ME, delivery: 'queued', meta: q.find((c) => c.op === 'insert').args[0].meta, created_at: new Date().toISOString() }]) : ok(MSGS)) } });
  await S.load();
  const r = await S.send(K1, '  أهلاً يا نهى  ', { tpl: 'اعتذار' });
  assert.equal(r.ok, true); assert.equal(r.msg.t, 'out'); assert.equal(r.msg.tpl, 'اعتذار'); assert.equal(r.msg.author, 'صفوت كمال');
  eq(inserted(stub, 'cs_messages').at(-1), { conversation_id: K1, kind: 'out', text: 'أهلاً يا نهى', meta: { tpl: 'اعتذار' } });
  assert.equal(S.conv(K1).msgs.at(-1).id, 'm9'); assert.equal(S.conv(K1).waiting, 0);
  eq(logs.at(-1).slice(0, 2), ['cs.send', 'customers · whatsapp · اعتذار']); assert.ok(!JSON.stringify(logs).includes('نهى'));
  await S.note(K1, 'ملاحظة'); assert.equal(inserted(stub, 'cs_messages').at(-1).kind, 'note'); assert.equal(logs.at(-1)[0], 'cs.note');
  const n = logs.length; await S.event(K1, 'حدث'); assert.equal(inserted(stub, 'cs_messages').at(-1).kind, 'event'); assert.equal(logs.length, n, 'an event is not logged');
  eq(await S.send(K1, '   '), { ok: false, reason: 'invalid' });
  eq(await S.send(K1, 'x'.repeat(4001)), { ok: false, reason: 'invalid' });
});

test('setStatus / assign / tags / snooze update the row (.select); an unknown status is invalid; zero rows → forbidden; 42501 → forbidden', async () => {
  const { S, stub, logs } = load({ responses: { cs_conversations: (q) => { const u = q.find((c) => c.op === 'update'); return u ? ok([{ ...CONVS[0], ...u.args[0], updated_at: new Date().toISOString() }]) : ok(CONVS); } } });
  await S.load();
  const r = await S.setStatus(K1, 'مستنية العميل');
  assert.equal(r.ok, true); assert.equal(r.conv.status, 'مستنية العميل'); assert.equal(S.conv(K1).status, 'مستنية العميل'); assert.equal(S.conv(K1).msgs.length, 3, 'the messages stay');
  eq(logs.at(-1).slice(0, 2), ['cs.status', 'مستنية العميل']);
  eq(await S.setStatus(K1, 'x'), { ok: false, reason: 'invalid' });
  await S.assign(K1, ME); eq(opsOf(stub.calls, 'cs_conversations').filter((c) => c.op === 'update').at(-1).args[0], { assignee: ME }); assert.equal(S.conv(K1).assignee, 'صفوت كمال'); assert.equal(logs.at(-1)[1], 'صفوت كمال');
  await S.assign(K1, null); assert.equal(S.conv(K1).assignee, 'غير معيّنة');
  await S.setConvTags(K1, [' شكوى ', '', 'مستعجل']); eq(opsOf(stub.calls, 'cs_conversations').filter((c) => c.op === 'update').at(-1).args[0], { tags: ['شكوى', 'مستعجل'] });
  await S.snooze(K1, '2026-11-03T09:00:00Z'); eq(opsOf(stub.calls, 'cs_conversations').filter((c) => c.op === 'update').at(-1).args[0], { status: 'مؤجلة', snoozed_until: '2026-11-03T09:00:00Z' });
  const zero = load({ responses: { cs_conversations: (q) => (q.some((c) => c.op === 'update') ? ok([]) : ok(CONVS)) } }); await zero.S.load();
  eq(await zero.S.setStatus(K1, 'اتحلت'), { ok: false, reason: 'forbidden' });
  const deny = load({ responses: { cs_conversations: (q) => (q.some((c) => c.op === 'update') ? { data: null, error: { code: '42501' } } : ok(CONVS)) } }); await deny.S.load();
  eq(await deny.S.assign(K1, ME), { ok: false, reason: 'forbidden' });
});

test('29 Nov — a comments thread\'s times are its comments\': the last → time / lastAt, the first unanswered → waiting; answered → 0, a failed reply still waits; no comment at hand → the server\'s waiting_since; a patched row keeps them', async () => {
  const { S } = load();
  const K3 = 'd0000000-0000-4000-8000-000000000003';
  // pulled a minute ago (waiting_since / updated_at = the pull), the comment itself three days old
  const row = { ...CONVS[0], id: K3, seg: 'comments', platform: 'facebook', channel: 'messenger', customer_id: null, handle: 'Noha', external_id: '111_p1:42', status: 'جديدة', assignee: null, waiting_since: iso(60000), updated_at: iso(60000), created_at: iso(60000) };
  const cin = { id: 'c1', conversation_id: K3, kind: 'in', text: 'بكام؟', author: null, delivery: null, meta: { comment_id: '1_10' }, created_at: iso(3 * DAY) };
  const v = S.toConv(row, [cin], NOW);
  assert.equal(v.waiting, 3 * 1440); assert.equal(v.lastAt, iso(3 * DAY));
  const sent = { id: 'c2', conversation_id: K3, kind: 'out', text: 'أهلا', author: ME, delivery: 'sent', meta: {}, created_at: iso(2 * DAY) };
  const answered = S.toConv({ ...row, status: 'مستنية العميل', waiting_since: null }, [cin, sent], NOW);
  assert.equal(answered.waiting, 0); assert.equal(answered.lastAt, iso(2 * DAY));
  assert.equal(S.toConv(row, [cin, { ...sent, delivery: 'failed' }], NOW).waiting, 3 * 1440, 'a reply Meta refused never answered');
  // no comment of the customer at hand (its messages not loaded): the server's waiting_since, the row's time — as before
  const bare = S.toConv(row, [], NOW);
  assert.equal(bare.waiting, 1); assert.equal(bare.lastAt, iso(60000));
  // the page's messages (toMessage: t / at) count the same — patchConv hands them over
  eq(S.toConv(row, [], NOW, [cin].map(S.toMessage)).waiting, 3 * 1440);
  // a customers conversation: waiting_since, whatever its messages say
  assert.equal(S.toConv(CONVS[0], MSGS.filter((m) => m.conversation_id === K1), NOW).waiting, 18);
  // a patched comments row (setStatus): the times stay its comments'
  const L = load({ responses: { cs_conversations: (q) => { const u = q.find((c) => c.op === 'update'); return u ? ok([{ ...row, ...u.args[0], updated_at: new Date().toISOString() }]) : ok([row]); }, cs_messages: ok([cin]) } });
  await L.S.load();
  assert.equal(L.S.conv(K3).waiting, 3 * 1440);
  const r = await L.S.setStatus(K3, 'مستنية ردنا');
  assert.equal(r.ok, true); assert.equal(L.S.conv(K3).waiting, 3 * 1440); assert.equal(L.S.conv(K3).lastAt, iso(3 * DAY)); assert.equal(L.S.conv(K3).msgs.length, 1);
});

test('close: the outcome on the conversation, the mood on the customer, the team rating in cs_team_ratings, then one event; the rating averages locally', async () => {
  const { S, stub, logs } = load({ responses: {
    cs_conversations: (q) => { const u = q.find((c) => c.op === 'update'); return u ? ok([{ ...CONVS[0], ...u.args[0], closed_at: new Date().toISOString() }]) : ok(CONVS); },
    cs_customers: ok([{ id: C1 }]),
    cs_team_ratings: (q) => { const i = q.find((c) => c.op === 'insert'); return i ? ok([{ id: 7, ...i.args[0], by_user: ME, at: new Date().toISOString() }]) : ok([]); },
    cs_messages: (q) => { const i = q.find((c) => c.op === 'insert'); return i ? ok([{ id: 'ev', conversation_id: K1, author: ME, created_at: new Date().toISOString(), meta: {}, delivery: null, ...i.args[0] }]) : ok(MSGS); } } });
  await S.load();
  const r = await S.close(K1, { outcome: 'اتحلت المشكلة', mood: 'سعيد', rating: { sat: 5, manners: 4, note: 'ذوق' }, note: 'تمام' });
  assert.equal(r.ok, true); assert.equal(r.mood, 'سعيد'); eq([r.rating.sat, r.rating.manners], [5, 4]);
  eq(opsOf(stub.calls, 'cs_conversations').filter((c) => c.op === 'update')[0].args[0], { status: 'اتحلت', outcome: 'اتحلت المشكلة' });
  eq(opsOf(stub.calls, 'cs_customers').filter((c) => c.op === 'update')[0].args[0], { mood: 'سعيد' });
  eq(inserted(stub, 'cs_team_ratings')[0], { customer_id: C1, conversation_id: K1, sat: 5, manners: 4, note: 'ذوق' });
  const ev = inserted(stub, 'cs_messages')[0]; assert.equal(ev.kind, 'event'); assert.match(ev.text, /النتيجة: «اتحلت المشكلة» · تقييم العميل: سعيد · تقييم الفريق: رضا 5 · أخلاق 4 · تمام$/);
  const cu = S.customer(C1); assert.equal(cu.mood, 'سعيد'); assert.equal(cu.ratingCount, 3); assert.equal(cu.ratingSat, 4.7); assert.equal(cu.ratingManners, 3.3); assert.equal(cu.ratings[0].sat, 5);
  assert.ok(logs.some((l) => l[0] === 'cs.close' && l[1] === 'customers · اتحلت المشكلة')); assert.ok(logs.some((l) => l[0] === 'cs.rating' && l[1] === '5 · 4')); assert.ok(!JSON.stringify(logs).includes('ذوق'));
  eq(await S.close(K1, { outcome: '' }), { ok: false, reason: 'invalid', field: 'outcome' });
  eq(await S.close('nope', { outcome: 'x' }), { ok: false, reason: 'notfound' });
});

test('open: a plain conversation (status مستنية العميل, assigned to me) for a customer or a maker; the customer gains the platform', async () => {
  const { S, stub, logs } = load({ responses: { cs_conversations: (q) => { const i = q.find((c) => c.op === 'insert'); return i ? ok([{ ...CONVS[0], id: 'new', ...i.args[0], assignee: i.args[0].assignee, created_at: new Date().toISOString(), updated_at: null, tags: [], unread: 0, waiting_since: null, last_in_at: null }]) : ok(CONVS); } } });
  await S.load();
  const r = await S.open({ seg: 'customers', platform: 'instagram', customerId: C2 });
  assert.equal(r.ok, true); assert.equal(r.conv.status, 'مستنية العميل'); assert.equal(r.conv.assignee, 'صفوت كمال'); assert.equal(r.conv.who, C2);
  eq(inserted(stub, 'cs_conversations')[0], { seg: 'customers', platform: 'instagram', channel: 'wa1', customer_id: C2, vendor_id: null, handle: null, status: 'مستنية العميل', assignee: ME });
  eq(S.customer(C2).channels, ['instagram']); assert.equal(S.customer(C2).conversations, 1); assert.equal(S.data.convs[0].id, 'new');
  await S.open({ seg: 'vendors', vendorId: V1, assignee: null }); eq(inserted(stub, 'cs_conversations')[1], { seg: 'vendors', platform: 'whatsapp', channel: 'wa2', customer_id: null, vendor_id: V1, handle: null, status: 'مستنية العميل', assignee: null });
  eq(await S.open({ seg: 'comments' }), { ok: false, reason: 'invalid', field: 'seg' });
  assert.equal(logs.at(-1)[0], 'cs.open');
});

test('addCustomer: a manual lead (normalised phone, created_from manual) then the list again; a taken phone is a duplicate; importCustomers counts added / existing / invalid', async () => {
  let seq = 0;
  const { S, stub, logs } = load({ responses: { cs_customers: (q) => { const i = q.find((c) => c.op === 'insert'); if (!i) return ok([]); if (i.args[0].phone === '01012345678') return { data: null, error: { code: '23505' } }; seq += 1; return ok([{ id: 'n' + seq, name: i.args[0].name }]); } } });
  await S.load();
  const r = await S.addCustomer({ name: ' يوسف حامد ', phone: '+20 127 776 6655', city: 'المنصورة', source: 'إعلان' });
  assert.equal(r.ok, true); assert.equal(r.id, 'n1');
  eq(inserted(stub, 'cs_customers')[0], { name: 'يوسف حامد', phone: '201277766655', ig: null, city: 'المنصورة', province: null, address: null, address2: null, mood: null, tags: [], consent: true, auto_consent: true, source: 'إعلان', created_from: 'manual' });
  assert.equal(stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list').length, 2, 'the list is read again');
  eq(logs.at(-1).slice(0, 2), ['cs.customer.add', 'يوسف حامد']); assert.ok(!JSON.stringify(logs).includes('7766655'));
  const dup = await S.addCustomer({ name: 'نهى', phone: '01012345678' }); assert.equal(dup.ok, false); assert.equal(dup.reason, 'invalid'); assert.equal(dup.duplicate, true);
  eq(await S.addCustomer({ name: '' }), { ok: false, reason: 'invalid', field: 'name' });
  eq(await S.addCustomer({ name: 'x', phone: '12' }), { ok: false, reason: 'invalid', field: 'phone' });
  const lists = () => stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list').length; const before = lists();
  const imp = await S.importCustomers([{ phone: '01099988877', name: 'أحمد' }, { phone: '01012345678' }, { phone: 'abc' }]);
  eq(imp, { ok: true, added: 1, existing: 1, invalid: 1, ids: ['n2', C1] }); assert.equal(lists(), before + 1, 'the list is read once, after the last row (a campaign\'s sheet — 22 Dec)'); assert.equal(inserted(stub, 'cs_customers').at(-1).created_from, 'import'); assert.equal(logs.at(-1)[0], 'cs.customer.import');
});

test('setMood / setTags / updateCustomer / block / addNote / setOverride write the right columns; the local row follows', async () => {
  const { S, stub, logs } = load({ responses: { cs_customers: ok([{ id: C1 }]), cs_customer_notes: (q) => { const i = q.find((c) => c.op === 'insert'); return i ? ok([{ id: 9, ...i.args[0], author: ME, at: new Date().toISOString() }]) : ok([]); } } });
  await S.load();
  await S.setMood(C1, 'متضايق'); eq(opsOf(stub.calls, 'cs_customers').filter((c) => c.op === 'update').at(-1).args[0], { mood: 'متضايق' }); assert.equal(S.customer(C1).mood, 'متضايق');
  eq(await S.setMood(C1, 'x'), { ok: false, reason: 'invalid' });
  await S.setTags(C1, ['فخار', ' هدايا ', 'فخار']); eq(opsOf(stub.calls, 'cs_customers').filter((c) => c.op === 'update').at(-1).args[0], { tags: ['فخار', 'هدايا'] });
  await S.updateCustomer(C1, { name: 'نهى', ig: '', consent: false, autoConsent: true, city: 'الجيزة', mood: 'سعيد', phone: '000' });
  eq(opsOf(stub.calls, 'cs_customers').filter((c) => c.op === 'update').at(-1).args[0], { name: 'نهى', ig: null, city: 'الجيزة', consent: false, auto_consent: true, mood: 'سعيد' }); // never the phone
  assert.equal(S.customer(C1).autoConsent, true); assert.equal(S.customer(C1).city, 'الجيزة'); assert.equal(logs.at(-1)[1], 'name, ig, city, consent, auto_consent, mood');
  eq(await S.updateCustomer(C1, { name: ' ' }), { ok: false, reason: 'invalid', field: 'name' });
  await S.block(C1); assert.match(opsOf(stub.calls, 'cs_customers').filter((c) => c.op === 'update').at(-1).args[0].blocked_at, /^\d{4}-/); assert.equal(S.customer(C1).blocked, true); assert.equal(logs.at(-1)[0], 'cs.block');
  await S.block(C1, false); eq(opsOf(stub.calls, 'cs_customers').filter((c) => c.op === 'update').at(-1).args[0], { blocked_at: null }); assert.equal(S.customer(C1).blocked, false);
  const n = await S.addNote(C1, ' تحب الهدايا '); assert.equal(n.ok, true); eq(inserted(stub, 'cs_customer_notes')[0], { customer_id: C1, text: 'تحب الهدايا' }); assert.equal(S.customer(C1).notes[0].id, 9); assert.ok(!JSON.stringify(logs).includes('الهدايا'));
  const o = await S.setOverride(C1, 4, 'عميلة قديمة'); assert.equal(o.ok, true); eq(inserted(stub, 'cs_rating_overrides')[0], { customer_id: C1, stars: 4, reason: 'عميلة قديمة' }); assert.equal(S.customer(C1).manualRating, 4);
  eq(await S.setOverride(C1, 4, ''), { ok: false, reason: 'invalid', message: 'اكتب السبب' });
});

test('merge: the rpc, the conversations re-pointed, the list and the kept customer\'s notes / ratings read again', async () => {
  const { S, stub, logs } = load({ responses: { 'rpc:cs_merge_customers': ok(C1), cs_customer_notes: ok([{ id: 1, customer_id: C1, text: 'a', author: ME, at: iso(0) }, { id: 2, customer_id: C1, text: 'b', author: ME, at: iso(DAY) }]) } });
  await S.load();
  S.conv(K1).who = C2;
  const r = await S.merge(C1, C2);
  assert.equal(r.ok, true); eq(stub.calls.find((c) => c.op === 'rpc' && c.args[0] === 'cs_merge_customers').args[1], { p_keep: C1, p_other: C2 });
  assert.equal(S.conv(K1).who, C1); assert.equal(S.customer(C1).notes.length, 2); eq(S.customer(C1).channels, ['whatsapp']);
  eq(logs.at(-1).slice(0, 2), ['cs.merge', C2 + ' → ' + C1]);
  const deny = load({ responses: { 'rpc:cs_merge_customers': { data: null, error: { code: '42501' } } } }); await deny.S.load();
  eq(await deny.S.merge(C1, C2), { ok: false, reason: 'forbidden' });
  const miss = load({ responses: { 'rpc:cs_merge_customers': { data: null, error: { code: 'P0002' } } } }); await miss.S.load();
  eq(await miss.S.merge(C1, C2), { ok: false, reason: 'notfound' });
});

test('segments: save (insert / update with the rules\' columns, validated by IbtekrCS) and delete; the campaigns follow the name', async () => {
  const { S, stub, logs } = load({ responses: { cs_segments: (q) => { const w = q.find((c) => c.op === 'insert' || c.op === 'update'); if (!w) return ok([SEG]); if (q.some((c) => c.op === 'delete')) return ok([{ id: G1 }]); return ok([{ ...SEG, id: w.op === 'insert' ? 'g2' : G1, ...w.args[0] }]); } } });
  await S.load();
  const r = await S.saveSegment({ name: ' محتاجين متابعة ', minTotal: '', minOrders: '2', moods: ['متضايق', 'x'], last: 'range', lastFrom: '2026-10-01', lastTo: '2026-10-31', ranges: { manners: [1, 3] }, includeUnrated: true, add: [], remove: [C1] });
  assert.equal(r.ok, true); assert.equal(r.segment.id, 'g2');
  eq(inserted(stub, 'cs_segments')[0], { name: 'محتاجين متابعة', min_total: null, min_orders: 2, moods: ['متضايق'], last_kind: 'range', last_from: '2026-10-01', last_to: '2026-10-31', ranges: { manners: [1, 3] }, include_unrated: true, add_ids: [], remove_ids: [C1], filters: {} }); // filters: 0195 (the shared customers' filters)
  assert.equal(S.data.segments.length, 2); assert.equal(logs.at(-1)[0], 'cs.segment.add');
  const up = await S.saveSegment({ ...S.data.segments.find((s) => s.id === G1), name: 'VIP' }); assert.equal(up.ok, true); assert.equal(S.data.campaigns[0].seg, 'VIP'); assert.equal(logs.at(-1)[0], 'cs.segment.edit');
  const bad = await S.saveSegment({ name: 'VIP' }); assert.equal(bad.ok, false); assert.equal(bad.reason, 'invalid'); eq(bad.errors, { name: 'الاسم موجود' });
  const del = load({ responses: { cs_segments: (q) => (q.some((c) => c.op === 'delete') ? ok([{ id: G1 }]) : ok([SEG])) } }); await del.S.load();
  eq(await del.S.deleteSegment(G1), { ok: true }); eq(del.S.data.segments, []); assert.equal(del.S.data.campaigns[0].segId, null);
  eq(opsOf(del.stub.calls, 'cs_segments').filter((c) => c.op === 'delete' || c.op === 'eq').slice(-2), [{ op: 'delete', args: [] }, { op: 'eq', args: ['id', G1] }]);
});

test('0199 — what a customer\'s orders say of him (cs_customers_more: the payment kinds, the confirmations, the sources) is hung on him; before the migration the three stay unknown', async () => {
  const { S, stub } = load({ responses: { 'rpc:cs_customers_more': ok([{ id: C1, payments: ['card', 'cod'], confirms: ['deposit'], sources: ['facebook', 'site'] }]) } });
  await S.load();
  eq([S.customer(C1).payments, S.customer(C1).confirms, S.customer(C1).sources], [['card', 'cod'], ['deposit'], ['facebook', 'site']]);
  eq([S.customer(C2).payments, S.customer(C2).confirms, S.customer(C2).sources], [[], [], []], 'a customer with no order has none');
  assert.ok(stub.calls.some((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_more'));
  assert.ok(!JSON.stringify(stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_more')).includes('010'), 'nothing of a customer is sent to it');
  // before 0199 the function is not there: the page loads as it did and the three are not known (never «he paid nothing»)
  const old = load({ responses: { 'rpc:cs_customers_more': { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } } } }); await old.S.load();
  assert.equal(old.S.state(), 'ready'); eq([old.S.customer(C1).payments, old.S.customer(C1).confirms, old.S.customer(C1).sources], [undefined, undefined, undefined]);
});

test('the governorate\'s name (Safwat 2 Dec — the address in the register): a code of the website (EG-01) reads by its name in woo_states; a code with no name, a name typed by hand and an unreadable list show as they are', async () => {
  const rows = [{ ...CUST[0], province: 'EG-01' }, { ...CUST[1], province: 'EG-14' }];
  const { S, stub } = load({ responses: { 'rpc:cs_customers_list': ok(rows), woo_states: ok([{ code: 'EG-01', name: 'Cairo' }, { code: 'EG-02', name: '' }, { code: '', name: 'x' }]) } });
  await S.load();
  eq(opsOf(stub.calls, 'woo_states').map((c) => [c.op, c.args]), [['select', ['code, name']]]); // the list alone, nothing of a customer
  eq([S.customer(C1).province, S.customer(C1).provinceName], ['EG-01', 'Cairo']); // the stored code stays what a filter and «تعديل» read
  eq([S.customer(C2).province, S.customer(C2).provinceName], ['EG-14', 'EG-14']);
  eq([S.provinceName('EG-01'), S.provinceName('EG-02'), S.provinceName('القاهرة'), S.provinceName(null)], ['Cairo', 'EG-02', 'القاهرة', '']);
  // the list refused or down: the customers still load, the code shows
  const down = load({ responses: { 'rpc:cs_customers_list': ok(rows), woo_states: { data: null, error: { code: '42501', message: 'permission denied' } } } }); await down.S.load();
  assert.equal(down.S.state(), 'ready'); assert.equal(down.S.customer(C1).provinceName, 'EG-01');
  // a name kept by hand (no code) is itself
  const hand = load(); await hand.S.load(); assert.equal(hand.S.customer(C1).provinceName, 'القاهرة'); assert.equal(hand.S.customer(C2).provinceName, '');
});

test('a segment before 0199: the conditions the column\'s check knew are written in the shapes it knew; a condition of the drawing says the migration is needed', async () => {
  const refuse = { data: null, error: { code: '23514', message: 'new row for relation "cs_segments" violates check constraint "cs_segments_filters_check"' } };
  const { S, stub } = load({ win: { IBCustomerFilters: { compact: (v) => v || {} } }, responses: { cs_segments: (q) => { const w = q.find((c) => c.op === 'insert'); if (!w) return ok([SEG]);
    return /"(gt|lt|before|within):|facebook|"pay"|"[1-5]-[1-5]"/.test(JSON.stringify(w.args[0].filters || {})) ? refuse : ok([{ ...SEG, id: 'g3', ...w.args[0] }]); } } });
  await S.load();
  const r = await S.saveSegment({ name: 'قبل التحديث', filters: { orders: ['gt:1', 'lt:6'], total: ['gt:1000'], chans: ['facebook', 'site'], stars: ['5'], moods: ['سعيد'] }, add: [], remove: [] });
  assert.equal(r.ok, true); eq(inserted(stub, 'cs_segments').at(-1).filters, { orders: ['2', '5'], total: ['1000'], chans: ['messenger', 'site'], stars: ['5'], moods: ['سعيد'] });
  const bad = await S.saveSegment({ name: 'شرط جديد', filters: { pay: ['card'] }, add: [], remove: [] });
  eq([bad.ok, bad.reason], [false, 'invalid']); assert.match(bad.message, /0199/);
  // what the old shapes cannot say
  for (const f of [{ total: ['gt:10', 'lt:90'] }, { total: ['lt:90'] }, { stars: ['1-3'] }, { chans: ['google'] }, { last_order: ['before:30'] }, { team: ['4-5'] }, { confirm: ['deposit'] }, { orders: ['lt:0'] }]) eq(S.legacyFilters(f), null, JSON.stringify(f));
  eq(S.legacyFilters({ orders: ['lt:1'] }), { orders: ['', '0'] }); eq(S.legacyFilters({ orders: ['gt:0'] }), { orders: ['1', ''] }); eq(S.legacyFilters({ stages: ['VIP'] }), { stages: ['VIP'] }); eq(S.legacyFilters({}), {});
});

test('campaigns: a draft / a schedule (never another status from here), setCampaignStatus, delete; invalid without a name, a channel or a schedule time', async () => {
  const { S, stub, logs } = load({ responses: { cs_campaigns: (q) => { const w = q.find((c) => c.op === 'insert' || c.op === 'update'); if (q.some((c) => c.op === 'delete')) return ok([{ id: CAMP.id }]); if (!w) return ok([CAMP]); return ok([{ ...CAMP, id: w.op === 'insert' ? 'k2' : CAMP.id, ...w.args[0], stats: {} }]); } } });
  await S.load();
  const r = await S.saveCampaign({ name: ' الجمعة البيضاء ', segId: G1, channel: 'wa1', body: 'خصم', discountCode: ' BF ', scheduledAt: '2026-11-20T17:00:00Z', capPerDay: 200, minDelayS: 30, status: 'مجدولة', size: 1930 });
  assert.equal(r.ok, true); assert.equal(r.campaign.id, 'k2'); assert.equal(r.campaign.seg, 'VIP راضيين'); assert.match(r.campaign.sub, /^مجدولة 20 نوفمبر /);
  eq(inserted(stub, 'cs_campaigns')[0], { name: 'الجمعة البيضاء', segment_id: G1, channel: 'wa1', body: 'خصم', image_path: null, discount_code: 'BF', scheduled_at: '2026-11-20T17:00:00Z', cap_per_day: 200, min_delay_s: 30, status: 'مجدولة', size: 1930, template_id: null, exclude_ids: [], skip_open_orders: true }); // template_id: 0063 (phase 13 T1); who it leaves out: 0285
  eq(logs.at(-1).slice(0, 2), ['cs.campaign.add', 'الجمعة البيضاء · مجدولة · 1930']); assert.ok(!JSON.stringify(logs).includes('خصم'));
  const run = await S.saveCampaign({ name: 'x', channel: 'wa1', status: 'شغالة' }); assert.equal(inserted(stub, 'cs_campaigns').at(-1).status, 'مسودة'); assert.equal(run.ok, true);
  await S.setCampaignStatus(CAMP.id, 'متوقفة'); eq(opsOf(stub.calls, 'cs_campaigns').filter((c) => c.op === 'update').at(-1).args[0].status, 'متوقفة');
  eq(await S.saveCampaign({ name: '', channel: 'wa1' }), { ok: false, reason: 'invalid', field: 'name' });
  eq(await S.saveCampaign({ name: 'x', channel: 'tiktok' }), { ok: false, reason: 'invalid', field: 'channel' });
  eq(await S.saveCampaign({ name: 'x', channel: 'wa1', status: 'مجدولة' }), { ok: false, reason: 'invalid', field: 'scheduledAt' });
  eq(await S.deleteCampaign(CAMP.id), { ok: true }); assert.ok(!S.data.campaigns.some((k) => k.id === CAMP.id));
});

test('0285: a campaign\'s exclusions, its figures and why it stopped; before the migration the old columns are read and written, and leaving people out by name says what is missing', async () => {
  const row = { ...CAMP, status: 'متوقفة', exclude_ids: [C2], skip_open_orders: false, run_from: iso(3600e3), stats: { sent: 6, delivered: 5, read: 2, replies: 1, failed: 3, opted_out: 1, skipped: 4, stops: 2, queued: 9, stopped: 'streak' } };
  const { S, stub } = load({ responses: { cs_campaigns: (q) => { const w = q.find((c) => c.op === 'insert' || c.op === 'update'); return ok([w ? { ...row, ...w.args[0] } : row]); },
    cs_channels: ok(CHANS.concat([{ ...CHANS[0], id: 'wa6', name: 'رقم الحملات', status: 'connected', uses: 'none', campaigns: true }])), cs_messages: ok(MSGS.concat([{ id: 'm9', conversation_id: K1, kind: 'auto', text: 'خصم 10%', author: null, delivery: 'read', meta: { campaign_id: CAMP.id }, created_at: iso(60e3) }])) } });
  await S.load();
  const k = S.data.campaigns[0]; eq([k.exclude, k.skipOpen, k.failed, k.optedOut, k.skipped, k.stops, k.queued, k.stopped], [[C2], false, 3, 1, 4, 2, 9, 'streak']);
  eq([S.data.channels.wa6.uses, S.data.channels.wa6.campaigns, S.data.channels.wa1.uses, S.data.channels.wa1.campaigns], ['none', true, 'both', false]);
  assert.equal(S.conv(K1).msgs.at(-1).campaign, CAMP.id, 'its bubble knows the campaign'); assert.equal(S.conv(K1).msgs[0].campaign, null);
  await S.saveCampaign({ ...k, exclude: [C1, C1, 'x'], skipOpen: true }); const sent = opsOf(stub.calls, 'cs_campaigns').filter((c) => c.op === 'update').at(-1).args[0];
  eq([sent.exclude_ids, sent.skip_open_orders], [[C1], true]); assert.ok(!('stats' in sent) && !('run_from' in sent), 'the server\'s own columns are never written from here');
  // the campaigns alone, read again: nothing else is asked for
  const reads = () => stub.calls.filter((c) => c.op === 'from').map((c) => c.table); const n = reads().length; eq(await S.refreshCampaigns(), { ok: true }); eq(reads().slice(n), ['cs_campaigns']);
  // before the migration: the columns are not there
  const old = load({ responses: { cs_campaigns: (q) => { const w = q.find((c) => c.op === 'insert' || c.op === 'update'); const sel = q.find((c) => c.op === 'select').args[0];
    if (/exclude_ids/.test(sel) || (w && 'exclude_ids' in w.args[0])) return { data: null, error: { code: '42703', message: 'column cs_campaigns.exclude_ids does not exist' } }; return ok([{ ...CAMP, ...(w ? w.args[0] : {}) }]); },
    cs_channels: (q) => (/campaigns|uses/.test(q[0].args[0]) ? { data: null, error: { code: '42703' } } : ok(CHANS)) } });
  await old.S.load(); assert.equal(old.S.state(), 'ready'); eq([old.S.data.campaigns[0].exclude, old.S.data.campaigns[0].skipOpen, old.S.data.campaigns[0].stopped], [[], true, '']); eq([old.S.data.channels.wa1.uses, old.S.data.channels.wa1.campaigns], ['both', false]);
  assert.equal((await old.S.saveCampaign({ name: 'x', channel: 'wa1' })).ok, true);
  const bad = await old.S.saveCampaign({ name: 'x', channel: 'wa1', exclude: [C1] }); eq([bad.ok, bad.reason], [false, 'invalid']); assert.match(bad.message, /0285/);
});

test('settings: the admin upserts the row «cs»; others are forbidden; warn below late', async () => {
  const other = load(); await other.S.load();
  eq(await other.S.saveSettings({ routing: 'auto' }), { ok: false, reason: 'forbidden' });
  const { S, stub, logs } = load({ admin: true }); await S.load();
  const r = await S.saveSettings({ routing: 'auto', slaWarn: 8, slaLate: 12, hours: '10 ص – 10 م', autoCloseDays: 5 });
  assert.equal(r.ok, true);
  const up = opsOf(stub.calls, 'settings').find((c) => c.op === 'upsert');
  eq(up.args, [{ section: 'cs', data: { routing: 'auto', sla_warn: 8, sla_late: 12, hours: '10 ص – 10 م', auto_close_days: 5 } }, { onConflict: 'section' }], 'its own keys only — no switch the row did not hold');
  eq(plain(S.data.settings), { routing: 'auto', slaWarn: 8, slaLate: 12, hours: '10 ص – 10 م', autoCloseDays: 5, live: { wa: false, campaigns: false } }); assert.equal(logs.at(-1)[0], 'cs.settings');
  eq(await S.saveSettings({ slaWarn: 20, slaLate: 10 }), { ok: false, reason: 'invalid', field: 'slaLate' });
});

test('subscribe: one channel on cs_conversations / cs_messages (INSERT + UPDATE); a change → one load() after a moment; clear() unsubscribes; a throwing channel is ignored', async () => {
  const { S, stub } = load();
  // a reload after a signal is a light one (6 Dec): the conversations and the numbers are read, the customers' lists are not
  const loads = () => stub.calls.filter((c) => c.op === 'from' && c.table === 'cs_channels').length; const lists = () => stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list').length;
  await S.load(); const before = loads(); const listed = lists();
  S.subscribe(); S.subscribe();
  eq(stub.calls.filter((c) => c.op === 'channel').map((c) => c.args[0]), ['cs', 'cs-inbox'], 'the postgres changes channel + the live broadcast line (0038), once each');
  eq(stub.calls.find((c) => c.op === 'channel' && c.args[0] === 'cs-inbox').args[1], { config: { private: true } }, '0039: a private channel');
  eq(stub.calls.filter((c) => c.op === 'on').map((c) => c.args[0] + ':' + (c.args[1].table || '') + ':' + c.args[1].event), ['postgres_changes:cs_conversations:INSERT', 'postgres_changes:cs_conversations:UPDATE', 'postgres_changes:cs_messages:INSERT', 'postgres_changes:cs_messages:UPDATE', 'broadcast::changed']);
  await stub.emitChange({ table: 'cs_messages', eventType: 'INSERT', new: { id: 'x' } }); await stub.emitChange({ table: 'cs_conversations', eventType: 'UPDATE', new: { id: K1 } });
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(loads(), before + 1, 'one load for the two changes');
  // the live line: a database broadcast «changed» → one load() a moment later (two quick ones → still one)
  const mid = loads();
  await stub.emitBroadcast('changed', { at: 'x' }); await stub.emitBroadcast('changed', { at: 'y' });
  await new Promise((r) => setTimeout(r, 1700));
  assert.equal(loads(), mid + 1, 'one load for the two broadcasts'); assert.equal(lists(), listed, 'the customers\' lists were not read again');
  S.clear(); assert.equal(stub.calls.filter((c) => c.op === 'removeChannel').length, 2, 'both channels closed'); eq(S.data.customers, []); assert.equal(S.state(), 'idle');
  const t = load({ channelThrows: true }); t.S.subscribe(); assert.equal(t.stub.calls.filter((c) => c.op === 'subscribe').length, 0);
});

test('6.2 — send on a connected Meta channel: the queued row then cs-channel send → sent; a refusal → failed + a message; commentPrivate / commentHide; connectStart (the admin) → the Facebook url; channelStatus merges the channels; a WhatsApp conversation never calls the function', async () => {
  const K3 = 'd0000000-0000-4000-8000-000000000003'; const K4 = 'd0000000-0000-4000-8000-000000000004';
  const CHANS_ON = CHANS.map((c) => (c.id === 'messenger' ? { ...c, status: 'connected', number: 'Ibtekr Club', since: iso(DAY) } : c));
  const CONVS2 = CONVS.concat([
    { id: K3, seg: 'customers', platform: 'messenger', channel: 'messenger', customer_id: C1, vendor_id: null, handle: null, external_id: '900', status: 'مستنية ردنا', assignee: null, outcome: null, tags: [], last_in_at: iso(3600e3), last_out_at: null, waiting_since: iso(3600e3), unread: 1, created_at: iso(3600e3), updated_at: iso(3600e3) },
    { id: K4, seg: 'comments', platform: 'facebook', channel: 'messenger', customer_id: null, vendor_id: null, handle: 'Noha H', external_id: '111_p1:42', status: 'جديدة', assignee: null, outcome: null, tags: [], last_in_at: iso(1800e3), last_out_at: null, waiting_since: iso(1800e3), unread: 1, created_at: iso(1800e3), updated_at: iso(1800e3) }]);
  const calls = []; let refuse = false; let seq = 20;
  const fnFail = (status, body) => ({ data: null, error: { context: { status, json: async () => body } } });
  const { S, stub, logs } = load({ admin: true, responses: { cs_channels: ok(CHANS_ON), cs_conversations: ok(CONVS2),
    cs_messages: (q) => { const ins = q.find((c) => c.op === 'insert'); return ins ? ok([{ id: 'm' + (seq += 1), conversation_id: ins.args[0].conversation_id, kind: ins.args[0].kind, text: ins.args[0].text, author: ME, delivery: ins.args[0].kind === 'out' ? 'queued' : null, meta: ins.args[0].meta, created_at: iso(0) }]) : ok(MSGS); },
    'fn:cs-channel': (opts) => { const b = opts.body; calls.push(b);
      if (b.action === 'status') return { data: { result: 'ok', linked: true, channels: [{ id: 'messenger', status: 'connected', number: 'Ibtekr Club', since: iso(DAY), last_message_at: iso(60e3) }, { id: 'instagram', status: 'disconnected', number: null, since: null, last_message_at: null }], configured: true, verify_configured: false, redirect: 'https://operation-system.ibtekr.club/meta-callback.html', webhook_url: 'https://x.supabase.co/functions/v1/cs-channel', page: { id: '111', name: 'Ibtekr Club', ig: null } }, error: null };
      if (b.action === 'connect_start') return { data: { result: 'ok', url: 'https://www.facebook.com/v21.0/dialog/oauth?client_id=1&state=s', channel: b.channel }, error: null };
      if (b.action === 'comment_hide') return { data: { result: 'ok', hidden: '111_c1' }, error: null };
      if (refuse) return fnFail(502, { error: 'graph_10:2018278', status: 400, delivery: 'failed' });
      return { data: { result: 'ok', delivery: 'sent', external_id: 'm_x', private: b.action === 'comment_private' }, error: null }; } } });
  await S.load();
  assert.equal(S.metaChannel(S.conv(K3)), true); assert.equal(S.metaConnected(S.conv(K3)), true); assert.equal(S.metaChannel(S.conv(K1)), false);
  const r = await S.send(K3, 'في الطريق');
  assert.equal(r.ok, true); assert.equal(r.delivery, 'sent'); assert.equal(S.conv(K3).msgs.at(-1).delivery, 'sent');
  eq(calls.at(-1), { action: 'send', message_id: 'm21' });
  refuse = true;
  const bad = await S.send(K3, 'متأخر');
  assert.equal(bad.ok, false); assert.equal(bad.reason, 'invalid'); assert.equal(bad.code, 'graph_10:2018278'); assert.match(bad.message, /Meta رفضتها/);
  assert.equal(S.conv(K3).msgs.at(-1).delivery, 'failed');
  refuse = false;
  const n = calls.length; await S.send(K1, 'واتساب'); assert.equal(calls.length, n, 'a WhatsApp conversation (not connected) never calls the function');
  const pr = await S.commentPrivate(K4, 'على الخاص');
  assert.equal(pr.ok, true); eq(calls.at(-1), { action: 'comment_private', message_id: 'm24' }); eq(inserted(stub, 'cs_messages').at(-1).meta, { private: true });
  eq(await S.commentPrivate(K3, 'x'), { ok: false, reason: 'invalid' });
  const hd = await S.commentHide(K4);
  assert.equal(hd.ok, true); assert.equal(hd.hidden, '111_c1'); eq(calls.at(-1), { action: 'comment_hide', conversation_id: K4 }); eq(logs.at(-1).slice(0, 2), ['cs.channel.hide', 'facebook']);
  const cs = await S.connectStart('instagram');
  assert.equal(cs.ok, true); assert.match(cs.url, /^https:\/\/www\.facebook\.com\//); eq(calls.at(-1), { action: 'connect_start', channel: 'instagram' });
  const st = await S.channelStatus();
  eq([st.linked, st.configured, st.verifyConfigured, st.page.name], [true, true, false, 'Ibtekr Club']);
  // the seeded instant itself, not a fresh Date.now() (a minute boundary between the two failed CI once); in the first minute after
  // midnight that instant is yesterday's — «أمس», as the adapter says it (CI 1625 / 1626 ran this at 00:00:20 on 29 Nov)
  const lastAt = NOW - 60e3; const dayOf = (t) => new Date(t).toDateString();
  assert.equal(S.data.channels.messenger.last, 'آخر رسالة: ' + (dayOf(lastAt) === dayOf(Date.now()) ? S.clock(lastAt) : 'أمس'));
  assert.ok(!JSON.stringify(logs).includes('في الطريق'), 'no text in the log');
  const member = load({ admin: false, responses: { 'fn:cs-channel': () => ({ data: { result: 'ok', url: 'https://www.facebook.com/x' }, error: null }) } });
  await member.S.load();
  eq(await member.S.connectStart('messenger'), { ok: false, reason: 'forbidden' });
  eq(await member.S.disconnect(), { ok: false, reason: 'forbidden' });
});

test('the safety net: check() reads the newest conversation; newer than what is loaded → one load(), else nothing; not before ready', async () => {
  let newest = null;
  const { S, stub } = load({ responses: { cs_conversations: (q) => (q.some((c) => c.op === 'limit') ? ok(newest ? [{ updated_at: newest }] : []) : ok(CONVS)) } });
  assert.equal(await S.check(), false, 'not loaded yet');
  const loads = () => stub.calls.filter((c) => c.op === 'from' && c.table === 'cs_channels').length;
  await S.load(); const before = loads(); const listed = stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list').length;
  const mine = Math.max(...CONVS.map((r) => Date.parse(r.updated_at || r.created_at)));
  newest = new Date(mine).toISOString();
  assert.equal(await S.check(), false, 'the same moment: nothing new'); assert.equal(loads(), before);
  newest = new Date(mine + 60000).toISOString();
  assert.equal(await S.check(), true, 'a newer conversation: one reload'); assert.equal(loads(), before + 1);
  assert.equal(stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list').length, listed, 'a light one: the customers\' lists stay');
  newest = null; assert.equal(await S.check(), false, 'no answer: nothing');
});

// usage plan decision 25 (24 Dec): the 10 s check is the line's safety net — ≈ 2K requests a day. While the «cs-inbox» line is joined
// it brings every change, so the check reads once a minute; while the line is joining, dropped or missing, every call reads as before
test('decision 25 — the check reads once a minute while the «cs-inbox» line is joined; joining / dropped / no line: every call reads', async () => {
  let reads = 0;
  const { S, stub } = load({ responses: { cs_conversations: (q) => { if (q.some((c) => c.op === 'select' && c.args[0] === 'updated_at')) { reads += 1; return ok([]); } return ok(CONVS); } } });
  await S.load(); S.subscribe();
  const line = stub.channels.find((c) => c.name === 'cs-inbox'); assert.ok(line, 'the live line');
  const real = Date.now; let now = real.call(Date); Date.now = () => now;
  try {
    await S.check(); await S.check(); assert.equal(reads, 2, 'the line still joining: every call reads');
    line.state = 'joined';
    await S.check(); assert.equal(reads, 2, 'joined, right after a read: no read');
    now += 50000; await S.check(); assert.equal(reads, 2, 'still within the minute: no read');
    now += 10000; await S.check(); assert.equal(reads, 3, 'a minute after the last read: one read');
    await S.check(); assert.equal(reads, 3, 'and quiet again');
    line.state = 'errored'; await S.check(); await S.check(); assert.equal(reads, 5, 'the line dropped: every call reads again');
    line.state = 'joining'; await S.check(); assert.equal(reads, 6, 'joining again: still every call');
  } finally { Date.now = real; S.clear(); }
  const t = load({ responses: { cs_conversations: (q) => { if (q.some((c) => c.op === 'select' && c.args[0] === 'updated_at')) { reads += 1; return ok([]); } return ok(CONVS); } } });
  await t.S.load(); const before = reads; await t.S.check(); await t.S.check(); assert.equal(reads, before + 2, 'no line opened (the mock, a sign-in race): every call reads');
});

// usage plan decision 27 (24 Dec): the customers' side (the lists, notes, ratings, segments, campaigns, templates, replies, rules)
// stays 30 minutes — a light reload inside them reads no list, the first one after them reads the lists again
test('decision 27 — the customers\' side stays 30 minutes: a light reload inside them reads no list, after them the lists come again', async () => {
  let newest = null;
  const { S, stub } = load({ responses: { cs_conversations: (q) => (q.some((c) => c.op === 'limit') ? ok(newest ? [{ updated_at: newest }] : []) : ok(CONVS)) } });
  const lists = () => stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list').length;
  const sides = () => ['cs_customer_notes', 'cs_team_ratings', 'cs_templates', 'cs_quick_replies', 'cs_auto_rules'].map((t) => stub.calls.filter((c) => c.op === 'from' && c.table === t).length);
  const real = Date.now; let now = real.call(Date); Date.now = () => now;
  try {
    await S.load(); const l0 = lists(); const s0 = sides();
    now += 29 * 60000; newest = new Date(now + 60000).toISOString();
    assert.equal(await S.check(), true); assert.equal(lists(), l0, '29 minutes after the full load: light — no list'); eq(sides(), s0);
    now += 2 * 60000; newest = new Date(now + 60000).toISOString();
    assert.equal(await S.check(), true); assert.equal(lists(), l0 + 1, '31 minutes: the lists again'); eq(sides(), s0.map((n) => n + 1));
  } finally { Date.now = real; }
});

// decision 27's security review: with the side kept 30 minutes, a save of one key wrote the screen's copy of the row back —
// another admin's kill switch (live.wa / live.campaigns / auto.live) turned off a minute ago came back on. Each write reads the
// row now and changes its own keys; the screen then shows the row written
test('decision 27 review — a settings write reads the row now and changes its own keys only: another admin\'s switch is never written back', async () => {
  const kept = rowStub({ routing: 'manual', sla_warn: 5, sla_late: 20, live: { wa: true, campaigns: true }, auto: { live: true, daily: { wa1: 250, wa2: 150 } } });
  const { S, stub } = loadAuto({ responses: { settings: kept.settings } }); await S.load();
  eq(S.data.settings.live, { wa: true, campaigns: true }, 'the screen read both on');
  kept.box.row = Object.assign({}, kept.box.row, { live: { wa: false, campaigns: true }, auto: Object.assign({}, kept.box.row.auto, { live: false }) }); // another admin: WhatsApp and the auto-reply off
  assert.equal((await S.saveSettings({ routing: 'auto', slaWarn: 8, slaLate: 12, hours: '10 ص – 10 م', autoCloseDays: 5 })).ok, true);
  eq(kept.box.row.live, { wa: false, campaigns: true }, 'the routing form never writes the switches back'); assert.equal(kept.box.row.auto.live, false);
  eq(S.data.settings.live, { wa: false, campaigns: true }, 'and the screen shows the switches the row holds');
  kept.box.row = Object.assign({}, kept.box.row, { live: { wa: true, campaigns: true } }); // the other admin turns WhatsApp on again
  eq(await S.setLive({ campaigns: false }), { ok: true, live: { wa: true, campaigns: false } }, 'the switch it was given — the other one as the row holds it now');
  eq(kept.box.row.live, { wa: true, campaigns: false });
  const reads = opsOf(stub.calls, 'settings').filter((c) => c.op === 'select' && /updated_at/.test(c.args[0]));
  assert.ok(reads.length >= 2, 'every write read the row (with its stamp) first');
});

test('decision 27 review — with a stamp the write is guarded on updated_at: moved in between = read and change again once, then «stale»', async () => {
  const kept = rowStub({ routing: 'manual', sla_warn: 5, sla_late: 20, live: { wa: false, campaigns: false } }, '2026-12-24T10:00:00.000Z');
  const calls = []; let answers = [];
  const IBLive = { guarded: (cl, table, key, patch, was) => { calls.push({ table, key, patch, was }); const r = answers.shift() || { ok: true }; if (r.ok) kept.box.row = patch.data; return Promise.resolve(r); }, on: () => () => {} };
  const { S, stub } = load({ admin: true, responses: { settings: kept.settings }, win: { IBLive } }); await S.load();
  eq(await S.setLive({ wa: true }), { ok: true, live: { wa: true, campaigns: false } });
  eq([calls.length, calls[0].table, calls[0].key, calls[0].was], [1, 'settings', { section: 'cs' }, { updated_at: '2026-12-24T10:00:00.000Z' }]); eq(calls[0].patch.data.live, { wa: true, campaigns: false });
  assert.ok(!opsOf(stub.calls, 'settings').some((c) => c.op === 'upsert'), 'a stamped row is never upserted blind');
  answers = [{ ok: false, reason: 'stale' }, { ok: true }];
  assert.equal((await S.setLive({ campaigns: true })).ok, true); assert.equal(calls.length, 3, 'moved in between: read again, written once more');
  answers = [{ ok: false, reason: 'stale' }, { ok: false, reason: 'stale' }];
  const moved = await S.setLive({ campaigns: false }); eq([moved.ok, moved.reason, moved.stale], [false, 'invalid', true]); assert.match(moved.message, /حد تاني غيّر/); assert.equal(calls.length, 5, 'moved twice: no third try — the page says so');
  answers = [{ ok: false, reason: 'forbidden' }];
  eq(await S.saveSettings({ routing: 'auto', slaWarn: 8, slaLate: 12, hours: 'x', autoCloseDays: 5 }), { ok: false, reason: 'forbidden' });
});

test('decision 27 review — a change to any settings row (IBLive «settings») reads the row «cs» and the auto-reply\'s settings again at once, the kept side too', async () => {
  const kept = rowStub({ routing: 'manual', sla_warn: 5, sla_late: 20, live: { wa: true, campaigns: false } });
  let autoLive = true; let newest = null; const hooks = {};
  const IBLive = { on: (g, fn) => { hooks[g] = fn; return () => {}; } };
  const h = load({ admin: true, win: { IBLive }, responses: Object.assign({}, AUTO_RESP, { settings: kept.settings, 'rpc:cs_auto_settings': () => ok({ live: autoLive }),
    cs_conversations: (q) => (q.some((c) => c.op === 'limit') ? ok(newest ? [{ updated_at: newest }] : []) : ok(CONVS)) }) });
  await h.S.load(); h.S.subscribe();
  assert.equal(typeof hooks.settings, 'function', 'the adapter listens to the settings signal');
  eq([h.S.data.settings.live.wa, h.S.data.auto.live], [true, true]);
  const lists = () => h.stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list').length; const l0 = lists();
  kept.box.row = Object.assign({}, kept.box.row, { live: { wa: false, campaigns: false } }); autoLive = false; // another admin
  const before = h.events.length;
  await hooks.settings();
  eq([h.S.data.settings.live.wa, h.S.data.auto.live], [false, false], 'the switches as the rows hold them now');
  assert.equal(h.events.length, before + 1, 'one redraw'); assert.equal(lists(), l0, 'the two settings reads only — no list');
  newest = new Date(Date.now() + 60000).toISOString(); assert.equal(await h.S.check(), true);
  assert.equal(lists(), l0, 'a light reload'); eq([h.S.data.settings.live.wa, h.S.data.auto.live], [false, false], 'after it the switches stay (the kept side has them)');
});

// 6 Dec — the evening the database choked: every message and every receipt made every open page read everything again
test('the light reload: a signal reads the conversations and the messages of the threads that moved only; the lists come back after a write of the page, or for a customer no list has', async () => {
  let convs = CONVS.map((r) => ({ ...r })); let msgs = MSGS.map((m) => ({ ...m })); let newest = null; let custs = CUST;
  const { S, stub, logs } = load({ responses: { 'rpc:cs_customers_list': () => ok(custs), cs_messages: () => ok(msgs),
    cs_conversations: (q) => (q.some((c) => c.op === 'limit') ? ok(newest ? [{ updated_at: newest }] : []) : ok(convs)) } });
  const lists = () => stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_customers_list').length;
  const sides = () => ['cs_customer_notes', 'cs_team_ratings', 'cs_campaigns', 'cs_templates', 'cs_quick_replies', 'cs_auto_rules'].map((t) => stub.calls.filter((c) => c.op === 'from' && c.table === t).length);
  const asked = () => opsOf(stub.calls, 'cs_messages').filter((c) => c.op === 'in').map((c) => c.args[1]);
  const bump = () => { newest = new Date(Date.now() + (bump.n = (bump.n || 0) + 1) * 60000).toISOString(); };
  await S.load(); const l0 = lists(); const s0 = sides(); eq(asked().pop(), [K1, K2], 'the first load reads every thread');
  // a signal: K1 was active 18 minutes ago (a picture's bytes may still come) → read again; K2 (a day old, its message read) keeps its rows
  bump(); assert.equal(await S.check(), true); eq(asked().pop(), [K1], 'the thread that is fresh only');
  assert.equal(lists(), l0, 'no customers\' list'); eq(sides(), s0, 'no notes / ratings / campaigns / templates / replies / rules either');
  assert.equal(S.conv(K2).msgs.length, 1, 'the kept rows of the thread nobody read again'); assert.equal(S.conv(K1).msgs.length, 3); assert.equal(S.data.customers.length, 2);
  // the old thread changed (a new message stamps it) → it is read too
  convs = convs.map((r) => (r.id === K2 ? { ...r, updated_at: new Date().toISOString() } : r)); msgs = [...msgs, { id: 'm5', conversation_id: K2, kind: 'in', text: 'تمام', author: null, delivery: null, meta: {}, created_at: new Date().toISOString() }];
  bump(); await S.check(); eq(asked().pop(), [K1, K2]); assert.equal(S.conv(K2).msgs.length, 2);
  // a message of ours still waiting for its receipt keeps its thread on the list, however old the thread's stamp
  convs = convs.map((r) => (r.id === K2 ? { ...r, updated_at: iso(2 * 3600e3) } : r)); msgs = msgs.map((m) => (m.id === 'm4' ? { ...m, delivery: 'delivered', created_at: iso(3 * 3600e3) } : m));
  bump(); await S.check(); eq(asked().pop(), [K1, K2], 'the stamp moved: read');
  bump(); await S.check(); eq(asked().pop(), [K1, K2], '«delivered» two hours ago: «read» may still come');
  msgs = msgs.map((m) => (m.id === 'm4' ? { ...m, delivery: 'read' } : m)); bump(); await S.check(); eq(asked().pop(), [K1, K2], 'the receipt itself is read by that reload');
  // K1 leaves the fresh half hour and its automatic message gets its receipt: the stamp moved → one more read of it, then none
  convs = convs.map((r) => (r.id === K1 ? { ...r, updated_at: iso(2 * 3600e3) } : r)); msgs = msgs.map((m) => (m.id === 'm2' ? { ...m, delivery: 'read' } : m)); bump(); await S.check();
  const n = asked().length; bump(); await S.check(); assert.equal(asked().length, n, 'nothing fresh, nothing waiting, no stamp moved: no message is read at all'); assert.equal(S.conv(K1).msgs.length, 3); assert.equal(S.conv(K2).msgs.length, 2);
  assert.equal(lists(), l0, 'all of them light');
  // a write on a thread only (7 Dec: a reply, a note, its status) keeps the lists — every reload reads the threads anyway
  const before = logs.length; await S.setStatus(K1, 'مستنية العميل'); await S.note(K1, 'ملاحظة');
  assert.ok(logs.length > before, 'logged writes'); bump(); await S.check(); assert.equal(lists(), l0, 'a thread\'s write: still light'); eq(sides(), s0);
  // any other write of this page: its own change must show — the next reload reads the lists again
  const b2 = logs.length; await S.addNote(S.data.customers[0].id, 'تحب الهدايا');
  assert.ok(logs.length > b2, 'a logged write beside the threads'); bump(); await S.check(); assert.equal(lists(), l0 + 1, 'the lists again after the page\'s own write');
  // a customer no list has yet (a new chat): the lists are read again in that same reload
  const C9 = 'c0000000-0000-4000-8000-000000000009'; const K9 = 'd0000000-0000-4000-8000-000000000009';
  bump(); await S.check(); assert.equal(lists(), l0 + 1, 'light again');
  custs = [...CUST, { ...CUST[1], id: C9, name: 'عميل واتساب', phone: '01000000009' }]; convs = [...convs, { ...CONVS[0], id: K9, customer_id: C9, updated_at: new Date().toISOString() }];
  bump(); await S.check(); assert.equal(lists(), l0 + 2, 'a customer the kept list has not'); assert.ok(S.customer(C9), 'he is there'); assert.ok(S.conv(K9));
  // a full load (the sign-in, a number that moved) reads everything as before
  await S.load(); assert.equal(lists(), l0 + 3); eq(asked().pop(), [K1, K2, K9]);
});

// Safwat 19 Dec («الشات مبيظهرش فيه الكلام المكتوب قبل كده»): the API stops at 1000 rows — a chunk of threads with more messages
// than that is read a page at a time, so a thread's newest messages are never cut
test('load: the messages of a chunk are read a page at a time (1000 rows each) — none is cut', async () => {
  const many = Array.from({ length: 1500 }, (_, i) => ({ ...MSGS[0], id: 'mm' + String(i).padStart(5, '0'), created_at: iso((1500 - i) * 60000) }));
  const { S } = load({ responses: { cs_messages: (q) => { const r = q.find((c) => c.op === 'range'); return ok(r ? many.slice(r.args[0], r.args[1] + 1) : many.slice(0, 1000)); } } });
  await S.load();
  assert.equal(S.conv(K1).msgs.length, 1500, 'every message of the thread'); assert.equal(S.conv(K1).msgs.at(-1).id, 'mm01499', 'the newest one too');
});

// 7 Dec (decision 5 of 2026-12-07-cs-chat-steady.md): the reload that follows a signal is behind the member's back — no «ثواني…» pill
test('a background reload is hushed: check() hands its reload to IBBusy.hush; the member\'s own load() does not', async () => {
  let newest = null; const hushed = [];
  const { S } = load({ win: { IBBusy: { hush: (p) => { hushed.push(p); return p; } } },
    responses: { cs_conversations: (q) => (q.some((c) => c.op === 'limit') ? ok(newest ? [{ updated_at: newest }] : []) : ok(CONVS)) } });
  await S.load(); assert.equal(hushed.length, 0, 'the first load is the member\'s own');
  newest = new Date(Date.now() + 60000).toISOString();
  // Safwat 23 Dec: the check's own read too, then the reload — each a promise, never the query builder (it would be sent twice)
  assert.equal(await S.check(), true); assert.equal(hushed.length, 2, 'the 10 s check\'s own read and the reload after it');
  assert(hushed.every((p) => Object.prototype.toString.call(p) === '[object Promise]'), 'promises (of either realm), not the query builder');
});

test('decisions 23–24: settings «cs».live is read (hidden by default) and kept by the settings form; scheduleCampaign needs cs.manage and calls cs_campaign_schedule', async () => {
  const { S } = load({ admin: true }); await S.load();
  eq(plain(S.DEFAULT_SETTINGS.live), { wa: false, campaigns: false });
  assert.equal(typeof S.scheduleCampaign, 'function'); assert.equal(typeof S.waStatus, 'function'); assert.equal(typeof S.waLogout, 'function');
  eq(await S.waLogout('messenger'), { ok: false, reason: 'invalid' }); // any WhatsApp number may sit on the bridge since 0216 — cs-wa checks the row
  assert.equal((await S.scheduleCampaign('c0000000-0000-4000-8000-000000000001', [], null)).ok, false);
});

// ---------- phase 6.5 (0058): the auto-reply page's data — templates · quick replies · rules · the sending settings ----------
const T1 = 'f1000000-0000-4000-8000-000000000001'; const R1 = 'f2000000-0000-4000-8000-000000000001'; const Q1 = 'f3000000-0000-4000-8000-000000000001';
const TPL = { id: T1, lib: 'customers', name: 'تأكيد الأوردر', cat: 'حالة الأوردر', tone: 'brand', body: 'أهلاً {اسم_العميل} أوردرك {رقم_الأوردر} اتأكد.', trig_kind: 'auto', trig_on: ['جاري التنفيذ'], trig_when: 'فورًا', channels: 'كل القنوات', quick_key: '/تأكيد', wa_template: 'order_confirmed_v1', wa_vars: ['اسم_العميل', 'رقم_الأوردر'], used: 12, active: true, created_at: '2026-11-08T08:00:00Z', updated_at: null };
const RULE = { id: R1, name: 'تأكيد الأوردر', grp: 'العملاء — حالة الأوردر', event: 'status', event_to: 'جاري التنفيذ', conds: [['القناة', '=', 'واتساب 1']], action: 'send', template_id: T1, role_id: null, tag: null, delay_min: 5, once: true, ticket_if_silent: true, enabled: true, runs: 3, last_run_at: iso(3600e3), created_at: '2026-11-08T08:00:00Z', updated_at: null };
const QUICK = { id: Q1, key: '/شحن', label: 'مواعيد الشحن', text: 'الشحن 2–3 أيام.', created_at: '2026-11-08T08:00:00Z', updated_at: null };
const AUTO_RESP = { cs_templates: ok([TPL]), cs_quick_replies: ok([QUICK]), cs_auto_rules: ok([RULE]), 'rpc:cs_auto_settings': ok({ live: true, hours: { from: 10, to: 23 }, delayMin: 20, delayMax: 60, daily: { wa1: 300, wa2: 150 }, afterHoursText: 'نرد بكرة', cart: { afterMin: 90 } }) };
// a settings row that keeps what is written (each write reads the row again first — usage plan decision 27's security review);
// with a stamp it answers updated_at too (the guarded write's)
function rowStub(start, stamp) {
  const box = { row: start, stamp: stamp || null };
  return { box, settings: (q) => { const up = q.find((x) => x.op === 'upsert'); if (up) { box.row = up.args[0].data; return ok(null); } return ok(Object.assign({ data: box.row }, box.stamp ? { updated_at: box.stamp } : {})); } };
}
function loadAuto(extra = {}) { return load({ admin: true, responses: Object.assign({}, AUTO_RESP, extra.responses || {}), perms: extra.perms || BASE_PERMS }); }

test('6.5 load: templates / quick replies / rules → the prototype shapes (trigger text, key, logic, stats), the sending settings from the rpc; a missing table leaves them empty', async () => {
  const { S } = loadAuto(); await S.load();
  const t = plain(S.data.templates[0]);
  eq([t.id, t.lib, t.name, t.key, t.waTemplate, t.waVars, t.used, t.active, t.draft, t.trigKind, t.trigOn], [T1, 'customers', 'تأكيد الأوردر', '/تأكيد', 'order_confirmed_v1', ['اسم_العميل', 'رقم_الأوردر'], 12, true, false, 'auto', ['جاري التنفيذ']]);
  eq(plain(S.data.quick), [{ id: Q1, key: '/شحن', label: 'مواعيد الشحن', text: 'الشحن 2–3 أيام.' }]);
  const r = plain(S.data.rules[0]);
  eq([r.id, r.group, r.event, r.to, r.conds, r.action, r.tpl, r.tplName, r.delayMin, r.once, r.ticket, r.on, r.runs], [R1, 'العملاء — حالة الأوردر', 'status', 'جاري التنفيذ', [['القناة', '=', 'واتساب 1']], 'send', T1, 'تأكيد الأوردر', 5, true, true, true, 3]);
  assert.equal(r.logic, 'لما: الأوردر بقى «جاري التنفيذ» والقناة = واتساب 1 ← ابعت قالب «تأكيد الأوردر» · بعد 5 دقايق · مرة واحدة · مردّش 24 ساعة → طلب');
  assert.match(r.stats, /^اتنفذت 3 مرة · آخر مرة /);
  eq(plain(S.data.auto), { live: true, hours: { from: 10, to: 23 }, delayMin: 20, delayMax: 60, daily: { wa1: 300, wa2: 150 }, afterHoursText: 'نرد بكرة', cart: { afterMin: 90 } }); // WhatsApp 1 / 2 (the orders' number's cap went with it — 0215)
  eq(plain(S.quickList()), [{ key: '/شحن', label: 'مواعيد الشحن', text: 'الشحن 2–3 أيام.', kind: 'quick' }, { key: '/تأكيد', label: 'تأكيد الأوردر', text: TPL.body, kind: 'template', id: T1 }]);
  const bare = load({ responses: { cs_templates: { data: null, error: { code: '42P01' } }, 'rpc:cs_auto_settings': { data: null, error: { code: '42883' } } } }); await bare.S.load();
  assert.equal(bare.S.state(), 'ready'); eq(bare.S.data.templates, []); eq(plain(bare.S.data.auto), plain(bare.S.DEFAULT_AUTO));
});

test('6.5 templates: the validation, the columns written, a taken key, delete refused while a rule sends it', async () => {
  const { S, stub, logs } = loadAuto({ responses: { cs_templates: (q) => (q.some((c) => c.op === 'insert') ? ok([Object.assign({}, TPL, { id: 'f1000000-0000-4000-8000-000000000002', name: 'تم الشحن', quick_key: '/تتبع' })]) : ok([TPL])) } }); await S.load();
  eq(await S.saveTemplate({ lib: 'customers', name: '', body: 'x' }), { ok: false, reason: 'invalid', errors: { name: 'اكتب اسم القالب' } });
  eq((await S.saveTemplate({ lib: 'customers', name: 'x', body: 'y', trigKind: 'auto', trigOn: [], cat: 'متابعة' })).errors, { trigOn: 'اختار مشغّل واحد على الأقل' });
  eq((await S.saveTemplate({ lib: 'customers', name: 'x', body: 'y', key: 'تتبع' })).errors, { key: 'الاختصار لازم يبدأ بـ / وبعده كلمة من غير مسافات' });
  eq((await S.saveTemplate({ lib: 'customers', name: 'x', body: 'y', waTemplate: 'Order Shipped' })).errors, { waTemplate: 'اسم قالب Meta: حروف إنجليزي صغيرة وأرقام و_ بس' });
  eq((await S.saveTemplate({ lib: 'customers', name: 'x', body: 'y {رقم_الأوردر}', waTemplate: 'shipped_v1', waVars: ['اسم_العميل'] })).errors, { waVars: 'المتغير {اسم_العميل} مش في النص' });
  const r = await S.saveTemplate({ lib: 'customers', name: ' تم الشحن ', cat: 'حالة الأوردر', body: 'أوردرك {رقم_الأوردر} اتشحن {رابط_التتبع}', trigKind: 'auto', trigOn: ['قيد الشحن'], trigWhen: 'فورًا', key: '/تتبع', waTemplate: 'shipped_v1', waVars: ['رقم_الأوردر', 'رابط_التتبع'] });
  assert.equal(r.ok, true); assert.equal(S.data.templates.length, 2);
  eq(inserted(stub, 'cs_templates')[0], { lib: 'customers', name: 'تم الشحن', cat: 'حالة الأوردر', tone: 'brand', body: 'أوردرك {رقم_الأوردر} اتشحن {رابط_التتبع}', trig_kind: 'auto', trig_on: ['قيد الشحن'], trig_when: 'فورًا', channels: 'كل القنوات', quick_key: '/تتبع', wa_template: 'shipped_v1', wa_vars: ['رقم_الأوردر', 'رابط_التتبع'], active: true });
  eq(logs.at(-1).slice(0, 2), ['cs.template.add', 'customers · تم الشحن']);
  eq(await S.deleteTemplate(T1), { ok: false, reason: 'in_use' }, 'the rule sends it');
  const dup = load({ admin: true, responses: Object.assign({}, AUTO_RESP, { cs_templates: (q) => (q.some((c) => c.op === 'insert') ? { data: null, error: { code: '23505' } } : ok([TPL])) }) }); await dup.S.load();
  eq(await dup.S.saveTemplate({ lib: 'customers', name: 'x', body: 'y', key: '/تأكيد' }), { ok: false, reason: 'invalid', errors: { key: 'الاختصار ده مستخدم في قالب تاني' } });
  const ops = load({ perms: Object.assign({}, BASE_PERMS, { 'cs.manage': 'N' }), responses: AUTO_RESP }); await ops.S.load();
  eq(await ops.S.saveTemplate({ lib: 'customers', name: 'x', body: 'y' }), { ok: false, reason: 'forbidden' });
});

test('6.5 quick replies and rules: the validation, the columns, the toggle, the delete; a rule without a template only for after-hours', async () => {
  const { S, stub, logs } = loadAuto({ responses: { cs_quick_replies: (q) => (q.some((c) => c.op === 'insert') ? ok([Object.assign({}, QUICK, { id: 'f3000000-0000-4000-8000-000000000002', key: '/دفع' })]) : ok([QUICK])),
    cs_auto_rules: (q) => (q.some((c) => c.op === 'insert') ? ok([Object.assign({}, RULE, { id: 'f2000000-0000-4000-8000-000000000002', name: 'خارج المواعيد', grp: 'العملاء — المحادثات', event: 'afterhours', event_to: null, conds: [], template_id: null, delay_min: 0, ticket_if_silent: false, enabled: false, runs: 0, last_run_at: null })]) : q.some((c) => c.op === 'update') ? ok([Object.assign({}, RULE, { enabled: false })]) : ok([RULE])) } }); await S.load();
  eq((await S.saveQuick({ key: 'دفع', label: '', text: '' })).errors, { key: 'الاختصار لازم يبدأ بـ / وبعده كلمة', label: 'اكتب الوصف', text: 'اكتب النص' });
  assert.equal((await S.saveQuick({ key: '/دفع', label: 'طرق الدفع', text: 'كاش أو لينك دفع.' })).ok, true); eq(inserted(stub, 'cs_quick_replies')[0], { key: '/دفع', label: 'طرق الدفع', text: 'كاش أو لينك دفع.' });
  eq((await S.saveRule({ name: '', event: 'status', to: '', action: 'send', tpl: '' })).errors, { name: 'اكتب اسم القاعدة', to: 'اختار الحالة', tpl: 'اختار القالب' });
  eq((await S.saveRule({ name: 'x', event: 'first', action: 'assign' })).errors, { roleId: 'اختار الدور' });
  eq((await S.saveRule({ name: 'x', event: 'first', action: 'ticket', conds: [['القناة', '=']] })).errors, { conds: 'كل شرط لازم يبقى حقل وعلاقة وقيمة' });
  const r = await S.saveRule({ name: 'خارج المواعيد', group: 'العملاء — المحادثات', event: 'afterhours', action: 'send', tpl: '', conds: [], delayMin: 0, once: true, ticket: false, on: false });
  assert.equal(r.ok, true, JSON.stringify(r));
  eq(inserted(stub, 'cs_auto_rules')[0], { name: 'خارج المواعيد', grp: 'العملاء — المحادثات', event: 'afterhours', event_to: null, conds: [], action: 'send', template_id: null, role_id: null, tag: null, delay_min: 0, once: true, ticket_if_silent: false, enabled: false });
  assert.equal(S.data.rules.length, 2); assert.equal(S.data.rules[1].logic, 'لما: رسالة خارج مواعيد العمل ← ابعت قالب «نص خارج المواعيد» · فوراً (في مواعيد الإرسال) · مرة واحدة'); assert.equal(S.data.rules[1].stats, 'متوقفة');
  eq(logs.at(-1).slice(0, 2), ['cs.rule.add', 'afterhours → send · خارج المواعيد · متوقفة']);
  const t = await S.setRuleOn(R1, false); assert.equal(t.ok, true); assert.equal(S.data.rules[0].on, false);
  eq(opsOf(stub.calls, 'cs_auto_rules').filter((c) => c.op === 'update').at(-1).args[0], { enabled: false }); eq(logs.at(-1).slice(0, 2), ['cs.rule.toggle', 'تأكيد الأوردر · وقفت']);
  assert.equal((await S.deleteRule(R1)).ok, true); assert.equal(S.data.rules.length, 1); assert.equal((await S.deleteQuick(Q1)).ok, true);
});

test('6.5 the sending settings: the admin merges «auto» into the row and keeps the other keys; live is its own switch; saveSettings keeps «auto»; the engine calls', async () => {
  const member = load({ responses: AUTO_RESP }); await member.S.load();
  eq(await member.S.saveAutoSettings({ delayMin: 30 }), { ok: false, reason: 'forbidden' }); eq(await member.S.setAutoLive(true), { ok: false, reason: 'forbidden' }); eq(await member.S.autoTick(), { ok: false, reason: 'forbidden' });
  const kept = rowStub({ routing: 'manual', sla_warn: 5, sla_late: 20, auto: { live: true, daily: { wa1: 200, wa2: 150 }, cart: { afterMin: 90 } } });
  const { S, stub, logs } = loadAuto({ responses: { settings: kept.settings, 'fn:cs-auto': (o) => ({ data: { result: o.body.dry ? 'dry' : 'ok', live: true, events: 2 }, error: null }) } }); await S.load();
  kept.box.row = Object.assign({}, kept.box.row, { auto: Object.assign({}, kept.box.row.auto, { live: false }) }); // another admin turns the sending off after this screen read it on
  eq(await S.saveAutoSettings({ delayMin: 10 }), { ok: false, reason: 'invalid', field: 'delayMin' });
  const r = await S.saveAutoSettings({ hours: { from: 9, to: 21 }, daily: { wa1: 280, wa2: 100 }, afterHoursText: ' هنرد الصبح ' });
  assert.equal(r.ok, true);
  const up = opsOf(stub.calls, 'settings').filter((c) => c.op === 'upsert').at(-1);
  eq(up.args[0].data.routing, 'manual'); eq(up.args[0].data.sla_warn, 5); eq(up.args[0].data.auto, { live: false, daily: { wa1: 280, wa2: 100 }, cart: { afterMin: 90 }, hours: { from: 9, to: 21 }, delayMin: 20, delayMax: 60, afterHoursText: 'هنرد الصبح' }, 'live stays what the row holds now (off — another admin, after this screen read it on): this form never flips it');
  assert.equal(S.data.auto.live, false, 'the screen shows the row it wrote');
  eq(logs.at(-1).slice(0, 2), ['cs.auto.settings', 'hours, daily, afterHoursText']);
  eq(await S.setAutoLive(true), { ok: true, live: true }); assert.equal(S.data.auto.live, true); eq(logs.at(-1).slice(0, 2), ['cs.auto.live', 'on']);
  eq(await S.setAutoLive(false), { ok: true, live: false }); assert.equal(S.data.auto.live, false); eq(logs.at(-1).slice(0, 2), ['cs.auto.live', 'off']);
  eq(kept.box.row.auto.daily, { wa1: 280, wa2: 100 }, 'the switch alone: the form\'s keys stay');
  const s = await S.saveSettings({ routing: 'auto', slaWarn: 8, slaLate: 12, hours: '10 ص – 10 م', autoCloseDays: 5 }); assert.equal(s.ok, true);
  const up2 = opsOf(stub.calls, 'settings').filter((c) => c.op === 'upsert').at(-1); eq(up2.args[0].data.auto.live, false); eq(up2.args[0].data.auto.daily, { wa1: 280, wa2: 100 }, 'the other form keeps the auto-reply keys');
  const st = await S.autoStatus(); eq([st.ok, st.live], [true, true]);
  const run = await S.autoTick(true); eq([run.ok, run.result, run.events], [true, 'dry', 2]); eq(logs.at(-1).slice(0, 2), ['cs.auto.tick', 'dry']);
  eq(stub.calls.filter((c) => c.op === 'invoke').map((c) => c.args), [['cs-auto', { body: { action: 'status' } }], ['cs-auto', { body: { action: 'tick', dry: true } }]]);
});

test('Safwat 2 Dec — the customers\' two lists are read a page at a time (the API stops a function\'s answer at 1000 rows); a chat customer without a name shows his phone', async () => {
  const { S, stub } = load();
  const many = Array.from({ length: 1716 }, (_, i) => ({ id: 'c' + String(i).padStart(5, '0'), phone: '0100' + String(i).padStart(7, '0'), name: i === 1715 ? 'عميل واتساب' : 'عميل ' + i, tags: [], order_list: [], orders: 0, total: 0 }));
  const asked = [];
  const real = stub.client.rpc;
  stub.client.rpc = (fn, args) => {
    if (fn !== 'cs_customers_list' && fn !== 'cs_customers_more') return real(fn, args);
    const q = { o: null, r: null };
    q.order = (col) => { q.o = col; return q; };
    q.range = (a, b) => { q.r = [a, b]; asked.push([fn, a, b, q.o]); return q; };
    q.then = (ok, ko) => Promise.resolve(fn === 'cs_customers_list' ? { data: many.slice(q.r[0], q.r[1] + 1), error: null } : { data: many.slice(q.r[0], q.r[1] + 1).map((x) => ({ id: x.id, payments: ['cod'], confirms: [], sources: [] })), error: null }).then(ok, ko);
    return q;
  };
  await S.load();
  assert.equal(S.state(), 'ready');
  assert.equal(S.data.customers.length, 1716, 'every customer, past the first 1000');
  eq(asked.filter((a) => a[0] === 'cs_customers_list'), [['cs_customers_list', 0, 999, 'id'], ['cs_customers_list', 1000, 1999, 'id']]);
  eq(S.data.customers.at(-1).payments, ['cod'], 'cs_customers_more is paged too');
  const last = S.data.customers.at(-1);
  assert.equal(S.shownName(last), last.phone, 'the made-up name shows the phone');
  assert.equal(S.shownName({ name: 'Eman', phone: '010' }), 'Eman');
  assert.equal(S.shownName({ name: 'عميل ماسنجر', phone: '', ig: 'noha' }), '@noha');
  assert.equal(S.shownName({ name: 'عميل إنستجرام', phone: null }), 'عميل إنستجرام');
  assert.equal(S.shownName(null), 'عميل');
});

// ---------- the WhatsApp numbers as they are now (Safwat 22 Dec; docs/superpowers/plans/2026-12-03-wa-numbers.md decision 9) ----------
const WA_ROWS = [{ id: 'wa1', name: 'واتساب 1 · العملاء', audience: 'customers', kind: 'qr', status: 'connected', number: '01000000001', cap_per_day: 250, uses: 'both' }, { id: 'wa6', name: 'العملاء 2', audience: 'customers', kind: 'qr', status: 'connected', number: '01000000006', cap_per_day: 250, uses: 'both' }];
const waWorld = () => {
  const W = { rows: WA_ROWS.map((r) => ({ ...r })), states: { wa1: 'connected', wa6: 'connected' }, asked: [], gate: null, cloudGate: null };
  const later = (f, ms) => setTimeout(f, ms / 100); // three seconds in 30 ms
  const numbers = () => W.rows.map((r) => ({ id: r.id, name: r.name, audience: r.audience, kind: r.kind, status: r.status, number: r.number, linked: r.kind === 'meta' && r.status === 'connected' }));
  const x = load({ admin: true, later, win: { IB_WA_OUT_MS: 400 }, responses: {
    cs_channels: () => ok(W.rows.map((r) => ({ ...r }))),
    'rpc:cs_wa_number_set': (a) => { const r = W.rows.find((y) => y.id === a.p_channel); r.name = a.p_name; r.audience = a.p_audience; return ok({ moved: 0, kept: 0, matched: 0 }); },
    'fn:cs-wa': async (o) => { const b = o.body; W.asked.push(b.action); if (b.action === 'wa_logout') return ok({ result: 'ok' }); const said = { ...W.states }; const g = W.gate; W.gate = null; if (g) await g; // what it had read before it was held
      return ok({ result: 'ok', live: { wa: true }, states: Object.entries(said).map(([channel, status]) => ({ channel, status, phone: status === 'connected' ? '0100000000' + channel.slice(2) : null, updated_at: null })) }); },
    'fn:cs-whatsapp': async () => { W.asked.push('status'); const said = numbers(); const g = W.cloudGate; W.cloudGate = null; if (g) await g; return ok({ result: 'ok', linked: false, channel: null, numbers: said }); },
  } });
  return Object.assign(x, { W });
};
const held = () => { let open; const p = new Promise((r) => { open = r; }); return [p, open]; };
const tick = () => new Promise((r) => setTimeout(r, 5)); // the server has read, and its answer is on the way
const waEvents = (x) => x.events.filter((e) => e === 'ib:wa').length;

test('decision 9: the last state asked for is the one kept — a slow older answer never goes over a newer one; «ib:wa» only when something changed', async () => {
  const x = waWorld(); await x.S.load();
  eq(x.S.waNow(), { states: null, cloud: null, at: 0, leaving: [] });
  const [gate, open] = held(); x.W.gate = gate;
  const old = x.S.waStatus(); await tick(); // reads «connected», and is held on the way
  x.W.states.wa6 = 'logged_out'; await x.S.waStatus();
  assert.equal(x.S.waNow().states.wa6.status, 'logged_out'); const n = waEvents(x); assert.equal(n, 1);
  open(); assert.equal((await old).states.wa6.status, 'connected', 'who asked gets his answer'); assert.equal(x.S.waNow().states.wa6.status, 'logged_out');
  await x.S.waStatus(); assert.equal(waEvents(x), n, 'the same state again says nothing');
});

test('decision 9: «إلغاء الربط» by QR is followed until the bridge has done it — leaving, then the number\'s row read again; it stops asking after', async () => {
  const x = waWorld(); await x.S.load();
  eq(await x.S.waLogout('wa6'), { ok: true }); assert.deepEqual(plain(x.S.waNow().leaving), ['wa6']); assert.equal(waEvents(x), 1);
  setTimeout(() => { x.W.states.wa6 = 'logged_out'; Object.assign(x.W.rows[1], { status: 'disconnected', number: null }); }, 60);
  assert.equal(await x.S.waLeft('wa6'), true);
  eq(x.S.waNow().leaving, []); assert.equal(x.S.waNow().states.wa6.status, 'logged_out');
  eq([x.S.data.channels.wa6.status, x.S.data.channels.wa6.number, x.S.data.channels.wa1.status], ['disconnected', '', 'connected']);
  const asks = x.W.asked.length; await new Promise((r) => setTimeout(r, 120)); assert.equal(x.W.asked.length, asks);
  assert.equal(await x.S.waLeft('wa6'), true, 'nothing on its way: it is what it is');
});

test('decision 9: a bridge that never answers the unlink — «did not» after its time, and the number is as it was; signed out before that says nothing', async () => {
  const x = waWorld(); await x.S.load();
  await x.S.waLogout('wa6'); assert.equal(await x.S.waLeft('wa6'), false); eq(x.S.waNow().leaving, []); assert.equal(x.S.data.channels.wa6.status, 'connected');
  await x.S.waLogout('wa6'); const left = x.S.waLeft('wa6'); x.S.clear(); assert.equal(await left, null); eq(x.S.waNow(), { states: null, cloud: null, at: 0, leaving: [] }); // and what was on its way lands on nothing
});

test('decision 9: a rename shows at once and an answer that began before it brings nothing old back; a number another admin added is read in', async () => {
  const x = waWorld(); await x.S.load();
  const [gate, open] = held(); x.W.cloudGate = gate; const old = x.S.waCloudStatus(); await tick(); // the servers' answer with the old name, held
  assert.equal((await x.S.waNumberSet('wa1', { audience: 'customers', name: 'خدمة العملاء' })).ok, true); assert.equal(x.S.data.channels.wa1.name, 'خدمة العملاء');
  open(); await old; assert.equal(x.S.data.channels.wa1.name, 'خدمة العملاء'); assert.equal(x.S.waNow().cloud, null, 'an answer older than the rename is not kept');
  x.W.rows.push({ id: 'wa7', name: 'عروض', audience: 'customers', kind: 'meta', status: 'disconnected', number: null, cap_per_day: 250, uses: 'both' });
  await x.S.waCloudStatus(); assert.equal(x.S.data.channels.wa7.name, 'عروض'); assert.equal(x.S.waNow().cloud.numbers.length, 3);
});

test('decision 9: a refresh asked for after a change, while one runs, runs again after it; rows that could not be read leave the page as it was', async () => {
  const x = waWorld(); await x.S.load(); x.W.asked.length = 0;
  const [gate, open] = held(); x.W.gate = gate; const one = x.S.waRefresh(); await tick(); const two = x.S.waRefresh(true); const three = x.S.waRefresh();
  open(); await Promise.all([one, two, three]);
  assert.deepEqual(x.W.asked.filter((a) => a === 'wa_status').length, 2, 'the one that ran, and the one asked for after the change');
  x.stub.responses.cs_channels = { data: null, error: { code: '500', message: 'down' } };
  await x.S.waRefresh(); eq(Object.keys(x.S.data.channels), ['wa1', 'wa6']);
});

// Safwat 23 Dec («اصلحه»): the 10 s check landed right after a click on another page and «بنحمّل…» showed as if the click were
// loading. Its own read goes under IBBusy.hush like the light reload after it, and is sent once (a query builder sends its request
// again at every then(): handed to hush as it is, it would be read twice)
test('the 10 s check reads behind the member\'s back: its own read sent once and the light reload after it, both under IBBusy.hush', async () => {
  const busy = fakeBusy(); let newest = null; const heads = []; const full = [];
  const { S } = load({ win: { IBBusy: busy }, responses: { cs_conversations: (q) => {
    if (q.some((c) => c.op === 'select' && c.args[0] === 'updated_at')) { heads.push(busy.st.n); return ok(newest ? [{ updated_at: newest }] : []); }
    full.push(busy.st.n); return ok(CONVS);
  } } });
  await S.load(); assert(full.length && full.every((n) => n === 0), 'the page\'s own load is the member\'s: not hushed'); full.length = 0;
  const mine = Math.max(...CONVS.map((r) => Date.parse(r.updated_at || r.created_at)));
  newest = new Date(mine).toISOString(); assert.equal(await S.check(), false, 'nothing newer');
  eq(heads, [1], 'the check\'s read: once, under the hush'); eq(full, []);
  newest = new Date(mine + 60000).toISOString(); assert.equal(await S.check(), true, 'a newer conversation: a light reload');
  eq(heads, [1, 1]); assert(full.length && full.every((n) => n >= 1), 'the light reload: under the hush');
  assert.equal(busy.st.n, 0, 'nothing left hushed');
});
