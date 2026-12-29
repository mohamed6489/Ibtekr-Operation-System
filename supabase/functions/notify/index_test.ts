// deno-lint-ignore-file no-explicit-any
// notify handler tests (phase 11, decision 16): the cron with the sync secret only (or the admin by hand); the live tables become
// items → alerts rows per receiving role / the manager, alert_state remembered, nothing twice in a tick; the e-mail (Resend, the
// Vault key) and the WhatsApp template (the linked number) go to the active members with a contact and are logged as counts and
// codes only; the quiet hours hold them; a dry run writes nothing; status shows the channels' readiness. No network.
import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import { faultsSince, waFaults } from './rules.ts';
import { fakeDb } from '../_test/fakes.ts';
import { HELD, digestTitle } from '../_shared/agent-notify.js';

const ADMIN = '00000000-0000-4000-8000-0000000000a1'; const CS = '00000000-0000-4000-8000-0000000000a2'; const OPS = '00000000-0000-4000-8000-0000000000a3'; const VF = '00000000-0000-4000-8000-0000000000a4';
const VENDOR = '00000000-0000-4000-8000-00000000000v'.replace('v', '7');
// Sunday 8 Nov 2026, 10:00 Cairo (08:00Z)
const NOW = '2026-11-08T08:00:00.000Z';
const RESEND = 're_test_' + 'k'.repeat(20);
const SEED = () => ({
  roles: [{ id: 'admin', name: 'أدمن', permissions: {}, sort: 1 }, { id: 'ops', name: 'عمليات', permissions: { 'orders.view': 'F', 'vendors.view': 'F', 'inventory.view': 'F', 'tickets.view': 'F' }, sort: 2 },
    { id: 'cs', name: 'خدمة العملاء', permissions: { 'orders.view': 'F', 'cs.view': 'F', 'tickets.view': 'F' }, sort: 3 }, { id: 'accounts', name: 'حسابات', permissions: { 'accounts.view': 'F', 'tickets.view': 'P' }, sort: 4 },
    { id: 'vendors_followup', name: 'متابعة المبتكرين', permissions: { 'orders.view': 'F', 'vendors.view': 'F', 'tickets.view': 'P' }, sort: 5 }, { id: 'viewer', name: 'مشاهد', permissions: {}, sort: 6 }],
  profiles: [{ id: ADMIN, name: 'أدمن', email: 'admin@x.test', phone: '01000000001', role_id: 'admin', status: 'active' }, { id: CS, name: 'سارة', email: 'cs@x.test', phone: '01000000002', role_id: 'cs', status: 'active' },
    { id: OPS, name: 'علي', email: 'ops@x.test', phone: null, role_id: 'ops', status: 'active', manager_id: ADMIN }, { id: VF, name: 'نور', email: 'vf@x.test', phone: '01000000004', role_id: 'vendors_followup', status: 'suspended' }],
  status_map: [{ id: 1, system_status: 'جاري التنفيذ', woo_status: 'processing' }, { id: 2, system_status: 'معلّق', woo_status: 'on-hold' }],
  vendors: [{ id: VENDOR, woo_vendor_id: 7, name: 'آرت كرافت', phone: '01099999999', status: 'active', contract: { expires: '2026-11-20' } }],
  orders: [{ id: 1001, number: '1001', customer_name: 'منى', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', placed_at: '2026-10-25T10:00:00Z' }, // 14 days → late
    { id: 1002, number: '1002', customer_name: 'هدى', status: 'جاري التنفيذ', confirm: 'غير مؤكد', placed_at: '2026-11-06T10:00:00Z' }, // unconfirmed, 2 days
    { id: 1003, number: '1003', customer_name: 'قديم', status: 'مكتمل', confirm: 'مؤكد بعربون', placed_at: '2026-10-01T10:00:00Z' }],
  order_items: [{ id: 1, order_id: 1001, vendor_id: VENDOR, name: 'ترابيزة', status: 'قيد التنفيذ' }, { id: 2, order_id: 1002, vendor_id: VENDOR, name: 'كرسي', status: 'جاهز للشحن من المبتكر للعميل', ready_at: '2026-11-06T08:00:00Z' }],
  tickets: [{ id: 5, type: 'customer', title: 'شكوى تأخير', description: 'x', priority: 'urgent', assignee_role: 'خدمة العملاء', status: 'open', created_by_name: 'أدمن', created_by_role: 'admin', created_at: NOW, last_update: NOW }],
  hr_requests: [{ id: 9, member_id: OPS, type: 'إجازة', from_day: '2026-11-12', to_day: '2026-11-13', status: 'جديد' }],
  acc_expenses: [{ id: '00000000-0000-4000-8000-0000000000e1', on_date: '2026-10-01', direction: 'withdraw', category: 'الاشتراكات', amount: 100, sub_name: 'Canva', sub_ends: '2026-11-05' }],
  settings: [{ section: 'notif', data: { channels: { email: true, whatsapp: true }, quiet: { days: 'الجمعة', hours: 'من 11:00 م إلى 9:00 ص', waMax: 'رسالتان في اليوم' }, whatsappTemplate: 'ibtekr_alert', accAlerts: { payDay: 25, lead: 3 } } }],
});
const hoursBefore = (iso: string, h: number) => new Date(Date.parse(iso) - h * 3600000).toISOString();
const cairoDay = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
const USAGE_QUIET = (now: string) => ({ at: now, reset_at: null, requests: { service_role: 10500, authenticated: 4300, anon: 20 },
  kept: { last: { at: hoursBefore(now, 24), svc: 10000, auth: 4000, anon: 20 }, days: [] }, backup: { at: hoursBefore(now, 8), ok: true, kind: 'daily', tag: 'daily-' + cairoDay(now), bytes: 9000000, raw_bytes: 41000000, fail_at: null, fail_step: null }, cfg: null });
function setup(opts: { seed?: any; now?: string; wa?: boolean; resend?: boolean; graphStatus?: number; rpc?: Record<string, ((a: any) => unknown) | undefined>; github?: number | 'down'; fail?: (call: any) => any; maxRows?: number } = {}) {
  const graph: any[] = []; const mails: any[] = []; const hub: any[] = [];
  const db = fakeDb(opts.seed ?? SEED(), { rpc: <Record<string, (a: any) => unknown>>{
    sync_secret_matches: ({ candidate }: any) => candidate === 'sync-secret-ok',
    cs_secret_get: ({ p_name }: any) => (opts.wa !== false && p_name === 'meta_wa' ? JSON.stringify({ token: 'wa-token-1', waba_id: '1', phone_id: '555' }) : null),
    app_secret_env: () => (opts.resend !== false ? { RESEND_API_KEY: RESEND, RESEND_FROM: 'alerts@ibtekr.club' } : {}),
    // 0258: a quiet day inside the plan and last night's backup — the developer's check has nothing to say about either
    usage_read: () => USAGE_QUIET(opts.now ?? NOW),
    ...(opts.rpc ?? {}),
  }, maxRows: opts.maxRows, ...(opts.fail ? { fail: opts.fail } : {}) });
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : null; const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>));
    if (url.startsWith('https://api.resend.com/emails')) { mails.push({ headers, body }); return new Response('{"id":"m1"}', { status: 200, headers: { 'content-type': 'application/json' } }); }
    if (url.startsWith('https://graph.facebook.com/')) { graph.push({ url, headers, body }); return new Response(opts.graphStatus && opts.graphStatus !== 200 ? '{"error":{"code":131047}}' : '{"messages":[{"id":"wamid.1"}]}', { status: opts.graphStatus ?? 200, headers: { 'content-type': 'application/json' } }); }
    // decision 16: GitHub's «create a workflow dispatch event» — 204 with no body when it takes the request
    if (url.startsWith('https://api.github.com/')) { hub.push({ url, method: init.method, headers, body }); if (opts.github === 'down') throw new TypeError('network down'); const st = opts.github ?? 204; return st === 204 ? new Response(null, { status: 204 }) : new Response('{"message":"no"}', { status: st, headers: { 'content-type': 'application/json' } }); }
    return new Response('{}', { status: 404 });
  };
  const userDb = (jwt: string) => fakeDb({}, { rpc: { is_admin: () => jwt === 'jwt-admin' } });
  const deps = { env: { SUPABASE_URL: 'https://x' }, db, now: () => opts.now ?? NOW, fetch: fetchFn as unknown as typeof fetch, userDb, userId: async (jwt: string) => (jwt === 'jwt-admin' ? ADMIN : jwt === 'jwt-member' ? CS : null) };
  return { db, deps, graph, mails, hub };
}
async function cron(deps: any, secret = 'sync-secret-ok', body: any = { action: 'tick' }) {
  const res = await handler(new Request('http://x/notify', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-secret': secret }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
async function call(deps: any, body: any, jwt = 'jwt-admin') {
  const res = await handler(new Request('http://x/notify', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jwt }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}

Deno.test('auth: the cron needs the sync secret and the tick action only; members are refused; the admin may tick / status', async () => {
  const { deps } = setup();
  assertEquals((await cron(deps, 'wrong')).res.status, 401); assertEquals((await cron(deps, 'sync-secret-ok', { action: 'status' })).res.status, 401);
  assertEquals((await call(deps, { action: 'tick' }, 'jwt-member')).res.status, 401); assertEquals((await call(deps, { action: 'tick' }, 'jwt-none')).res.status, 401);
  assertEquals((await call(deps, { action: 'drop' })).res.status, 400);
  const st = await call(deps, { action: 'status' }); assertEquals(st.res.status, 200);
  assertEquals([st.body.last, st.body.channels], [null, ['bell', 'email', 'whatsapp']]); // the seed's settings turn both switches on
});

// the notifications' new structure (Safwat 24 Nov — 0157): the admin's rules under the sub-sections → the bell's rows
const SEC_MAIN = '00000000-0000-4000-8000-0000000005a1'; const SEC_SUB = '00000000-0000-4000-8000-0000000005a2'; const SEC_SUB2 = '00000000-0000-4000-8000-0000000005a3';
const rule = (id: string, x: any) => ({ id, section_id: SEC_SUB, name: 'تنبيه', sub: null, param: null, at: '09:00', repeat: '24h', days: [], show: 'until_state', hours: 0, roles: ['admin', 'cs'], channels: ['bell'], template: null, active: true, last_run: null, updated_at: '2026-11-01T00:00:00Z', ...x });
function withRules(rules: any[], more: (s: any) => void = () => {}, rpc?: Record<string, (a: any) => unknown>, maxRows?: number) {
  const seed: any = SEED();
  seed.notif_sections = [{ id: SEC_MAIN, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: SEC_SUB, parent_id: SEC_MAIN, name: 'غير مؤكدة', sort: 0 }, { id: SEC_SUB2, parent_id: SEC_MAIN, name: 'جديد', sort: 1 }];
  seed.notif_rules = rules; seed.alerts = []; seed.alert_reads = []; more(seed);
  return setup({ seed, rpc, maxRows });
}

// the system's variables (Safwat 3 Dec — «يقترحه وأوافق», docs/superpowers/plans/2026-12-05-alert-vars.md): an order rule's template naming
// them → the values in the body and only those in alerts.meta.x (the total, the payment's word, the governorate's name, the day) — never a phone
Deno.test('rules: an order rule whose template names system variables writes their values in the body and meta.x (only the named ones, no phone, no address)', async () => {
  const s = withRules([rule('r-vars', { name: 'مستني التأكيد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'],
    template: '{العميل} · {إجمالي_الأوردر}\nالدفع: {طريقة_الدفع} · {المحافظة} · {التاريخ}' })], (seed) => {
    Object.assign(seed.orders[1], { total: 1250, deposit: 200, payment_method: 'cod', customer_state: 'EG-01', attr_type: 'utm', utm_source: 'ig', customer_phone: '01055555555', customer_address: 'شارع 9' });
    seed.woo_states = [{ code: 'EG-01', name: 'القاهرة' }];
  });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const a = s.db.rows('alerts').find((x: any) => x.rule_id === 'r-vars');
  assertEquals(a.body, 'هدى · 1,250 ج.م\nالدفع: نقدًا عند الاستلام · القاهرة · 08/11/2026');
  assertEquals(a.meta.x, { 'إجمالي_الأوردر': '1,250 ج.م', 'طريقة_الدفع': 'نقدًا عند الاستلام', 'المحافظة': 'القاهرة', 'التاريخ': '08/11/2026' }, 'only the named ones (no source, no deposit)');
  assertFalse(/0105555|شارع/.test(JSON.stringify(a)), 'no phone, no address');
});

// usage plan decision 19: a rule with nothing in its state (or no event) this tick writes nothing — its alerts are not asked for
Deno.test('rules (usage plan decision 19): a rule with nothing to write this tick does not read its alerts; one with something does', async () => {
  const s = withRules([rule('r-none', { name: 'مستني الرد', element: 'orders', type: 'confirm', state: 'في انتظار الرد', roles: ['admin'] }),
    rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'] })]);
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const reads = s.db.calls.filter((c: any) => c.table === 'alerts' && c.op === 'select' && c.filters.some((f: any) => f[0] === 'eq' && f[1] === 'rule_id'));
  assertEquals(reads.map((c: any) => c.filters.find((f: any) => f[1] === 'rule_id')[2]), ['r-unconf'], 'only the rule with an order in its state');
  assertEquals(s.db.rows('alerts').map((a: any) => a.rule_id), ['r-unconf']);
});

Deno.test('rules: a «state» rule (an unconfirmed order) → a row per member of its roles who sees orders, under its sub-section; renewed by its repeat; hidden once the order leaves the state', async () => {
  const s = withRules([rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', template: '{الرقم} لسه ما اتأكدش — {التفاصيل}' })]);
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  let A = s.db.rows('alerts');
  assertEquals(A.map((a: any) => a.user_id).sort(), [ADMIN, CS].sort(), 'the admin and the cs member (ops is not in the rule; the suspended member never)');
  const a0 = A[0]; assertEquals([a0.rule_id, a0.section_id, a0.entity_id, a0.entity, a0.hide_at, a0.kind], ['r-unconf', SEC_SUB, 'o:1002', 'orders/1002', null, 'rule:orders.confirm']);
  assert(/IB-1002 لسه ما اتأكدش — غير مؤكد · عمره 2 يوم/.test(a0.body), a0.body); assertEquals(a0.title, 'أوردر غير مؤكد — IB-1002');
  // the customer service card (Safwat 25 Nov — bell-redesign decision 17): the customer, the order's status, delay and sub-orders — never a phone
  assertEquals([a0.meta.g, a0.meta.gid, typeof a0.meta.ost, a0.meta.dl, typeof a0.meta.subs, Array.isArray(a0.meta.lm)], ['customer', '1002', 'string', 'ok', 'number', true]); assert(!/\d{8,}/.test(JSON.stringify(a0.meta)), 'no phone in the meta');
  assertEquals(s.db.rows('notif_rules')[0].last_run, NOW);
  // 15 minutes later: not due again (24h) — nothing written
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' }); assertEquals(s.db.rows('alerts').length, 2);
  // the next day: renewed (the old rows replaced — the green dot again)
  await cron({ ...s.deps, now: () => '2026-11-09T08:00:00.000Z' }); A = s.db.rows('alerts');
  const live = A.filter((a: any) => !a.hide_at);
  assertEquals([A.length, live.length, live.every((a: any) => a.at === '2026-11-09T08:00:00.000Z')], [4, 2, true], 'the old rows hidden (never deleted), two new ones');
  // the order confirmed → hidden by «حتى تغيير الوضع» (0 hours = now)
  await s.db.from('orders').update({ confirm: 'مؤكد بعربون' }).eq('id', 1002);
  await cron({ ...s.deps, now: () => '2026-11-09T08:30:00.000Z' });
  assertEquals(s.db.rows('alerts').filter((a: any) => a.at === '2026-11-09T08:00:00.000Z').map((a: any) => a.hide_at), ['2026-11-09T08:30:00.000Z', '2026-11-09T08:30:00.000Z']);
});

Deno.test('rules: an «event» rule (a new order) runs every tick from its time, once per order; «حتى التحوّل لمقروء» hides after the read + its hours; a fixed time is set at writing', async () => {
  const s = withRules([rule('r-new', { section_id: SEC_SUB2, name: 'أوردر جديد', element: 'orders', type: 'update', state: 'new', at: '00:00', show: 'until_read', hours: 2, last_run: '2026-11-08T07:30:00.000Z' }),
    rule('r-fixed', { section_id: SEC_SUB2, name: 'أوردر جديد ثابت', element: 'orders', type: 'update', state: 'new', at: '00:00', show: 'fixed', hours: 12, roles: ['admin'], last_run: '2026-11-08T07:30:00.000Z' })],
    (seed) => { seed.orders.push({ id: 1010, number: '1010', customer_name: 'جديدة', status: 'جاري التنفيذ', confirm: 'غير مؤكد', placed_at: '2026-11-08T07:50:00Z', created_at: '2026-11-08T07:50:00Z' }); });
  await cron(s.deps);
  const A = s.db.rows('alerts'); const news = A.filter((a: any) => a.rule_id === 'r-new');
  assertEquals(news.map((a: any) => [a.entity_id, a.hide_at]), [['onew:1010', null], ['onew:1010', null]]);
  assertEquals(A.filter((a: any) => a.rule_id === 'r-fixed').map((a: any) => [a.user_id, a.hide_at]), [[ADMIN, '2026-11-08T20:00:00.000Z']]);
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' }); assertEquals(s.db.rows('alerts').length, 3, 'never twice');
  // the cs member reads it → hidden two hours after the read
  const mine = news.find((a: any) => a.user_id === CS); await s.db.from('alert_reads').insert({ alert_id: mine.id, user_id: CS, read_at: '2026-11-08T08:20:00.000Z' });
  await cron({ ...s.deps, now: () => '2026-11-08T08:30:00.000Z' });
  assertEquals(s.db.rows('alerts').find((a: any) => a.id === mine.id).hide_at, '2026-11-08T10:20:00.000Z');
});

Deno.test('decision 22: the showing alerts\' reads come a page of 1000 at a time since the oldest of them — not 500 alert ids a read; a read still hides its alert', async () => {
  const s = withRules([rule('r-new', { section_id: SEC_SUB2, name: 'أوردر جديد', element: 'orders', type: 'update', state: 'new', at: '00:00', show: 'until_read', hours: 2, last_run: '2026-11-08T07:30:00.000Z' })], (seed) => {
    seed.alerts = Array.from({ length: 1200 }, (_, i) => ({ id: 5000 + i, rule_id: 'r-new', section_id: SEC_SUB2, entity_id: 'onew:' + (9000 + i), user_id: CS, at: '2026-11-08T06:00:00Z', hide_at: null, kind: 'rule:orders.update', title: 'أوردر' }));
    seed.alert_reads = [{ alert_id: 5001, user_id: CS, read_at: '2026-11-08T07:00:00Z' }, { alert_id: 5002, user_id: CS, read_at: '2026-11-08T05:00:00Z' }];
  });
  await cron(s.deps);
  const sel = s.db.calls.filter((c: any) => c.table === 'alert_reads' && c.op === 'select');
  assertEquals(sel.length, 1, 'one read, not three of 500 ids');
  assertEquals(s.db.rows('alerts').find((a: any) => a.id === 5001).hide_at, '2026-11-08T09:00:00.000Z', 'read at 07:00 + 2 hours');
  assertEquals(s.db.rows('alerts').find((a: any) => a.id === 5002).hide_at, null, 'a read older than every showing alert is none of theirs');
});

Deno.test('decision 22: rules of one table read it once a tick — the approvals\' five look once and stop when nothing can be due, the makers\' «subs» share the orders\' log, the four «exec» theirs', async () => {
  const LAST = '2026-11-08T07:45:00.000Z';
  const R = (id: string, element: string, type: string, state: string) => rule(id, { name: state, element, type, state, roles: ['admin'], instant: true, show: 'until_read', hours: 2, last_run: LAST });
  const s = withRules([...['new', 'near', 'expired', 'unsaved', 'rejected'].map((st) => R('r-a-' + st, 'autoreply', 'approvals', st)),
    ...['near', 'paused', 'back', 'resumed'].map((st) => R('r-x-' + st, 'makers', 'exec', st)), R('r-s-ip', 'makers', 'subs', 'قيد التنفيذ'), R('r-s-ok', 'makers', 'subs', 'مؤكد')], (seed) => {
    // an approval decided long before the rules' last run: no state can have anything
    seed.ar_approvals = [{ id: '00000000-0000-4000-8000-0000000000f9', aud: 'customers', title: 'إلغاء', roles: ['admin'], level: 'all', member_id: null, customer_id: null, vendor_id: null,
      status: 'rejected', timeout_at: null, decided_by: ADMIN, decided_at: '2026-11-08T06:00:00.000Z', created_at: '2026-11-08T05:00:00.000Z' }];
    seed.maker_exec_events = []; seed.order_events = [];
  });
  await cron(s.deps);
  const reads = (t: string) => s.db.calls.filter((c: any) => c.table === t && c.op === 'select').length;
  assertEquals([reads('ar_approvals'), reads('maker_exec_events'), reads('order_events')], [1, 1, 1]);
  assertEquals(s.db.rows('alerts').length, 0);
  // a request waiting now: the look passes and the states read their own rows — «طلب جديد» is written
  await s.db.from('ar_approvals').insert({ id: '00000000-0000-4000-8000-0000000000fa', aud: 'customers', title: 'إضافة', roles: ['admin'], level: 'all', member_id: null, customer_id: null, vendor_id: null,
    status: 'pending', timeout_at: '2026-11-08T09:00:00.000Z', decided_by: null, decided_at: null, created_at: '2026-11-08T08:05:00.000Z' });
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-a-new').map((a: any) => a.user_id), [ADMIN]);
});

Deno.test('rules: an inactive rule hides its rows; a deleted rule\'s rows leave the bell; a request reaches its own team only; the daily report is per member and the dry run writes nothing', async () => {
  const s = withRules([rule('r-tk', { name: 'طلبات جديدة', element: 'tickets', type: 'update', state: 'new', at: '00:00', show: 'until_read', hours: 6, roles: ['admin', 'cs', 'ops', 'accounts'], last_run: '2026-11-08T07:00:00.000Z' }),
    rule('r-day', { name: 'ملخص اليوم', element: 'daily', type: 'summary', state: 'day', show: 'fixed', hours: 24, roles: ['admin', 'cs', 'ops'] })],
    (seed) => { seed.tickets[0].created_at = '2026-11-08T07:30:00.000Z'; seed.alerts = [{ id: 900, rule_id: null, section_id: SEC_SUB, entity_id: 'x', user_id: CS, at: '2026-11-01T00:00:00Z', hide_at: null, kind: 'rule:orders.confirm', title: 'قديم' }]; });
  const dry = await call(s.deps, { action: 'tick', dry: true }); assertEquals(dry.body.result, 'dry'); assert(dry.body.written > 0); assertEquals(s.db.rows('alerts').length, 1, 'the dry run writes nothing');
  await cron(s.deps);
  const A = s.db.rows('alerts');
  assertEquals(A.filter((a: any) => a.rule_id === 'r-tk').map((a: any) => a.user_id).sort(), [ADMIN, CS].sort(), 'a request of «خدمة العملاء» reaches its team (and the admin), not ops');
  const day = A.filter((a: any) => a.rule_id === 'r-day'); assertEquals(day.map((a: any) => a.user_id).sort(), [ADMIN, CS, OPS].sort());
  const cs = day.find((a: any) => a.user_id === CS); const ops = day.find((a: any) => a.user_id === OPS);
  assert(/محادثة|أوردر مفتوح/.test(cs.body) && /أوردر مفتوح/.test(ops.body) && !/محادثة/.test(ops.body), cs.body + ' | ' + ops.body);
  assertEquals(A.find((a: any) => a.id === 900).hide_at, NOW, 'a deleted rule\'s row leaves the bell');
  await s.db.from('notif_rules').update({ active: false }).eq('id', 'r-tk');
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-tk').every((a: any) => a.hide_at === '2026-11-08T08:15:00.000Z'), true, 'off → hidden');
  // no phone or address in any row
  const txt = JSON.stringify(s.db.rows('alerts')); assert(!txt.includes('0100000000') && !txt.includes('@x.test'));
});

// Safwat 29 Nov — his second drawing (docs/superpowers/plans/2026-11-29-alerts-reports.md decision 1): «طلبات الفريق › النوع» = a new
// request of one kind — a leave, an advance by the HR request behind it (its ticket_id), an overtime, else its title («طلب خاص»); a
// customer's problem is no kind (it is in «تحديث › طلبات جديدة», which reads them all)
Deno.test('rules: «النوع» reads each kind of new request — a leave, an advance by the HR request behind it, an overtime, «طلب خاص»; «تحديث › طلبات جديدة» all of them', async () => {
  const at = '2026-11-08T07:30:00.000Z'; const tk = (id: number, type: string, title: string) => ({ id, type, title, description: 'x', priority: 'normal', assignee_role: 'خدمة العملاء', status: 'open', created_by_name: 'أدمن', created_by_role: 'admin', created_at: at, last_update: at });
  const kinds = ['leave', 'advance', 'rest', 'special', 'ot'];
  const s = withRules(kinds.map((k) => rule('r-' + k, { name: 'طلبات', element: 'tickets', type: 'kind', state: k, at: '00:00', show: 'until_read', hours: 6, roles: ['admin'], last_run: '2026-11-08T07:00:00.000Z' }))
    .concat([rule('r-new', { name: 'طلبات جديدة', element: 'tickets', type: 'update', state: 'new', at: '00:00', show: 'until_read', hours: 6, roles: ['admin'], last_run: '2026-11-08T07:00:00.000Z' })]),
    (seed) => {
      seed.tickets = [tk(5, 'customer', 'شكوى تأخير'), tk(6, 'internal', 'طلب إجازة — علي · 08/11'), tk(7, 'internal', 'طلب موارد بشرية — علي · 08/11'), tk(8, 'internal', 'وقت إضافي — علي · 08/11'), tk(9, 'internal', 'محتاج لابتوب')];
      seed.hr_requests = [{ id: 21, member_id: OPS, type: 'إجازة اعتيادية', from_day: '2026-11-12', to_day: '2026-11-13', status: 'جديد', ticket_id: 6 }, { id: 22, member_id: OPS, type: 'سُلفة', from_day: '2026-11-08', to_day: '2026-11-08', status: 'جديد', ticket_id: 7 }];
      seed.hr_overtime = [{ id: 31, member_id: OPS, day: '2026-11-07', minutes: 90, kind: 'hours', status: 'مستني', ticket_id: 8, created_at: at }]; seed.hr_leave_types = [{ name: 'إجازة اعتيادية' }];
    });
  await cron(s.deps);
  const got = (k: string) => s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-' + k).map((a: any) => a.entity_id).sort();
  assertEquals([got('leave'), got('advance'), got('rest'), got('special'), got('ot')], [['t:6'], ['t:7'], [], ['t:9'], ['t:8']]);
  assertEquals(got('new'), ['t:5', 't:6', 't:7', 't:8', 't:9']); // every new request, the customer's problem too
});

// decision 1: «تحديث › موافقة» / «رفض» = an HR request or an overtime decided since the last run — to the member it is about and his manager
Deno.test('rules: «موافقة» / «رفض» — an HR request or an overtime decided since the last run, named by the member, on its request', async () => {
  const at = '2026-11-08T07:30:00.000Z';
  const s = withRules([rule('r-ok', { name: 'موافقة', element: 'tickets', type: 'update', state: 'approve', at: '00:00', show: 'until_read', hours: 6, roles: ['admin'], last_run: '2026-11-08T07:00:00.000Z' }),
    rule('r-no', { name: 'رفض', element: 'tickets', type: 'update', state: 'reject', at: '00:00', show: 'until_read', hours: 6, roles: ['admin'], last_run: '2026-11-08T07:00:00.000Z' })],
    (seed) => {
      seed.hr_requests = [{ id: 21, member_id: OPS, type: 'إجازة اعتيادية', status: 'موافق', decided_by: ADMIN, decided_at: at, ticket_id: 6 },
        { id: 22, member_id: OPS, type: 'سُلفة', status: 'مرفوض', decided_by: ADMIN, decided_at: at, ticket_id: 7 },
        { id: 23, member_id: OPS, type: 'إجازة اعتيادية', status: 'موافق', decided_by: ADMIN, decided_at: '2026-11-07T07:30:00.000Z', ticket_id: 8 }]; // decided before: not again
      seed.hr_overtime = [{ id: 31, member_id: OPS, day: '2026-11-07', minutes: 90, kind: 'hours', status: 'اترفض', decided_by: ADMIN, decided_at: at, ticket_id: null }];
    });
  await cron(s.deps);
  const A = (r: string) => s.db.rows('alerts').filter((a: any) => a.rule_id === r);
  assertEquals(A('r-ok').map((a: any) => a.entity_id), ['ok:rq:21']);
  assertEquals(A('r-no').map((a: any) => a.entity_id).sort(), ['no:ot:31', 'no:rq:22']);
  assert(A('r-ok')[0].body.includes('اتوافق عليه') && A('r-ok')[0].entity === 'tickets/TKT-0006', JSON.stringify(A('r-ok')[0]));
  assertEquals(A('r-no').find((a: any) => a.entity_id === 'no:ot:31').entity, 'hr'); // no request behind it: the HR page
});

Deno.test('rules (security review): a member with the element\'s page partly (hr.view P) gets the team alerts that name him only; the admin all; payroll needs the salaries', async () => {
  const s = withRules([rule('r-out', { name: 'لم يسجل انصراف', element: 'team', type: 'status', state: 'no_out', roles: ['admin', 'ops'] }),
    rule('r-pay', { name: 'المرتبات', element: 'accounts', type: 'payroll', state: 'due', show: 'fixed', hours: 48, roles: ['admin', 'accounts'], param: 30 })],
    (seed) => { seed.roles.find((r: any) => r.id === 'ops').permissions['hr.view'] = 'P'; seed.roles.find((r: any) => r.id === 'accounts').permissions['accounts.view'] = 'F';
      seed.profiles.push({ id: '00000000-0000-4000-8000-0000000000a5', name: 'منى', email: 'acc@x.test', phone: null, role_id: 'accounts', status: 'active' });
      seed.hr_attendance = [{ id: 1, member_id: OPS, day: '2026-11-07', in_at: '2026-11-07T07:00:00Z', out_at: null }, { id: 2, member_id: CS, day: '2026-11-07', in_at: '2026-11-07T07:00:00Z', out_at: null }]; });
  await cron(s.deps);
  const A = s.db.rows('alerts'); const to = (rid: string) => A.filter((a: any) => a.rule_id === rid).map((a: any) => a.user_id + '|' + a.entity_id).sort();
  assertEquals(to('r-out'), [ADMIN + '|noout:1', ADMIN + '|noout:2', OPS + '|noout:1'].sort(), 'ops sees his own session only');
  assertEquals(to('r-pay').map((x: string) => x.split('|')[0]), [ADMIN], 'the accounts member without sensitive.salaries gets no payroll reminder');
});

Deno.test('rules (security review): an assistant\'s note reaches only the members who see that assistant — no element page lets the rest in («معلومات › تحديثات ووردبريس» from the developer\'s notes)', async () => {
  const s = withRules([rule('r-ai', { name: 'تحديثات ووردبريس', element: 'ai', type: 'info', state: 'wp', at: '00:00', show: 'until_read', hours: 6, roles: ['admin', 'cs', 'ops'], last_run: '2026-11-08T07:00:00.000Z' })],
    (seed) => { seed.ai_agents = [{ id: 'dev', name: 'المبرمج الذكي', perm: 'inventory.view' }]; seed.ai_agent_notes = [{ id: 7, agent: 'dev', kind: 'update', title: 'تحديث ووردبريس', body: '', ref: 'dev:wp:core', created_at: '2026-11-08T07:30:00.000Z' }]; });
  await cron(s.deps);
  assertEquals(s.db.rows('alerts').map((a: any) => a.user_id).sort(), [ADMIN, OPS].sort(), 'cs does not see that assistant (no inventory.view here): no note');
});

// Safwat 3 Dec «امسحها»: the first division's types his drawing does not hold are gone — a rule still saved on one (before 0211 deletes it)
// is no rule: nothing is read for it and it is not run (its last run stays), whatever notes there are
Deno.test('rules: a rule saved on an old assistants\' type (a team\'s daily summary · the work late · «باقي المساعدين» · «بناء حملة») writes nothing and is not run', async () => {
  const L = '2026-11-08T07:00:00.000Z'; const R = (id: string, type: string, state: string) => rule(id, { name: id, element: 'ai', type, state, at: '00:00', show: 'until_read', hours: 6, roles: ['admin', 'ops'], last_run: L });
  const s = withRules([R('r-sum', 'stock', 'summary'), R('r-late', 'cs', 'late'), R('r-any', 'any', 'notes'), R('r-camp', 'designer', 'campaign'), R('r-wp', 'info', 'wp')],
    (seed) => { seed.ai_agents = [{ id: 'stock', name: 'التشغيل الذكي', perm: 'inventory.view' }, { id: 'cs', name: 'خدمة العملاء الذكية', perm: 'inventory.view' }, { id: 'dev', name: 'المبرمج الذكي', perm: 'inventory.view' }];
      seed.ai_agent_notes = [{ id: 7, agent: 'stock', kind: 'report', title: 'ملخص التشغيل', body: '', ref: 'team:x', created_at: '2026-11-08T07:30:00.000Z' },
        { id: 8, agent: 'cs', kind: 'problem', title: 'محادثة متأخرة', body: '', ref: 'cs-late:x', created_at: '2026-11-08T07:30:00.000Z' },
        { id: 9, agent: 'dev', kind: 'update', title: 'تحديث ووردبريس', body: '', ref: 'dev:wp:core', created_at: '2026-11-08T07:30:00.000Z' }];
      seed.mkt_campaigns = [{ id: 'c1', name: 'كامبين', created_at: '2026-11-08T07:30:00.000Z', archived_at: null }]; });
  await cron(s.deps);
  const A = s.db.rows('alerts'); const by = (id: string) => A.filter((a: any) => a.rule_id === id).length;
  assertEquals([by('r-sum'), by('r-late'), by('r-any'), by('r-camp'), by('r-wp')], [0, 0, 0, 0, 2], 'the old types are no rules; «معلومات» still reads its notes');
  const R2 = s.db.rows('notif_rules'); const last = (id: string) => R2.find((r: any) => r.id === id).last_run;
  assertEquals([last('r-sum'), last('r-late'), last('r-any'), last('r-camp')], [L, L, L, L], 'an old type\'s rule is not run');
});

Deno.test('rules: before 0157 (no rules table) the tick still runs the rest and says so', async () => {
  const { deps } = setup(); const r = await cron(deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assert(['no_rules'].includes(r.body.notif.skipped) || r.body.notif.rules === 0, JSON.stringify(r.body.notif));
});

// agents-brain decision 10: each team's assistant writes its team a daily summary and a late alert in the bell (ai_agent_note_add)
Deno.test('the team assistants: from 9:00 Cairo a summary and an alert for the team with open work; nothing for a team with none', async () => {
  const seed = SEED(); (seed as any).ai_agents = [{ id: 'cs', name: 'خدمة العملاء الذكية', role: 'خدمة العملاء' }, { id: 'hr', name: 'الموارد البشرية الذكية', role: 'الموارد البشرية' }];
  const notes: any[] = [];
  const { deps } = setup({ seed });
  const rpc = deps.db.rpc.bind(deps.db);
  (deps.db as any).rpc = (name: string, args: any) => { if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); } return rpc(name, args); };
  const { body } = await cron(deps);
  assertEquals(body.team, 2);
  // (the assistants' own rules write theirs too — 0150, tested below)
  assertEquals(notes.filter((n) => !String(n.p_ref).startsWith('rule:')).map((n) => [n.p_agent, n.p_kind, n.p_ref, n.p_link]), [['cs', 'report', 'team:2026-11-08', 'tickets'], ['cs', 'alert', 'late:2026-11-08', 'tickets']]);
  assert(/TKT-0005/.test(notes[1].p_body));
});

// 0324's digest, wired on 28 Dec (the package built digestBody/digestTitle and left them without a caller): at the digest's own hour the
// tick writes the one row that says what is waiting — per assistant, under «digest:<day>» — and the release follows it. Outside that
// hour nothing is written; an assistant with no pending proposal gets no row, because the title's own words are «N محتاجين موافقتك».
Deno.test('the digest: one row per assistant with a pending proposal at its hour, the held note counted beside it, and nothing outside the hour', async () => {
  const seed = SEED() as any;
  seed.ai_agents = [{ id: 'content', name: 'مساعد المحتوى والـSEO', role: 'التسويق' }, { id: 'dev', name: 'المبرمج الذكي', role: null }];
  seed.settings[0].data = { ...seed.settings[0].data, roleDigestAt: { admin: '10:00 ص' } }; // NOW is 10:00 Cairo (parseAt reads «ص / م» only)
  seed.ai_agent_notes = [{ id: 7, agent: 'content', kind: 'update', title: 'كلمة مفتاحية جديدة', body: '', ref: 'content:kw:1', perm: null, level: 'digest', show_at: HELD, created_at: '2026-11-08T06:00:00.000Z' },
    { id: 8, agent: 'content', kind: 'update', title: 'أوردرات الشهر', body: '', ref: 'content:secret:1', perm: 'orders.view', level: 'digest', show_at: HELD, created_at: '2026-11-08T06:10:00.000Z' },
    { id: 9, agent: 'dev', kind: 'update', title: 'ملاحظة بلا موافقة', body: '', ref: 'dev:only:1', perm: null, level: 'digest', show_at: HELD, created_at: '2026-11-08T06:20:00.000Z' }];
  seed.ai_proposals = [{ id: '00000000-0000-4000-8000-0000000000f1', agent: 'content', kind: 'keyword_add', entity_type: 'keyword', entity_id: 'k1', lease_key: 'kw:k1', title: 'ضيف «سجاد يدوي»', why: 'طلبها من الشات', change: {}, impact: 'تظهر في المقالات', level: 'digest', status: 'pending' }];
  const notes: any[] = [];
  const { deps } = setup({ seed });
  const rpc = deps.db.rpc.bind(deps.db);
  (deps.db as any).rpc = (name: string, args: any) => { if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); } return rpc(name, args); };
  await cron(deps);
  const dg = notes.filter((n) => String(n.p_ref).startsWith('digest:'));
  assertEquals(dg.length, 1, JSON.stringify(notes.map((n) => n.p_ref)));
  const d = dg[0];
  assertEquals([d.p_agent, d.p_kind, d.p_ref, d.p_link, d.p_perm], ['content', 'report', 'digest:2026-11-08', null, null]);
  assertEquals(d.p_title, digestTitle(1, '2026-11-08'));
  assert(/محتاج موافقتك \(1\)/.test(d.p_body), d.p_body);
  assert(/وللعلم \(1\)/.test(d.p_body) && /كلمة مفتاحية جديدة/.test(d.p_body), d.p_body);
  assertFalse(/أوردرات الشهر/.test(d.p_body), 'a note with a page\'s permission stays out of the summary');
  // a second round in the same hour writes the same ref again — one row a day, not a pile
  notes.length = 0; await cron(deps);
  assertEquals(notes.filter((n) => String(n.p_ref).startsWith('digest:')).map((n) => n.p_ref), ['digest:2026-11-08']);
  // an hour later nothing is written
  const late = setup({ seed, now: '2026-11-08T12:00:00.000Z' });
  const rpc2 = late.deps.db.rpc.bind(late.deps.db); const lateNotes: any[] = [];
  (late.deps.db as any).rpc = (name: string, args: any) => { if (name === 'ai_agent_note_add') { lateNotes.push(args); return Promise.resolve({ data: lateNotes.length, error: null }); } return rpc2(name, args); };
  await cron(late.deps);
  assertEquals(lateNotes.filter((n) => String(n.p_ref).startsWith('digest:')), []);
});

// agents-brain decision 7 / T7: the customer-service assistant writes a ready reply for a conversation waiting past the SLA (sla_late_min)
Deno.test('the ready reply: a customer conversation waiting past the SLA gets a cs note with the reply and its link; none within it', async () => {
  const seed = SEED(); (seed as any).ai_agents = [{ id: 'cs', name: 'خدمة العملاء الذكية', role: null }];
  (seed as any).cs_customers = [{ id: '00000000-0000-4000-8000-0000000000c1', name: 'منى أحمد', tags: [], consent: true, auto_consent: true, created_from: 'manual' }];
  (seed as any).cs_conversations = [
    { id: '00000000-0000-4000-8000-000000000001', seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: '00000000-0000-4000-8000-0000000000c1', handle: 'منى', status: 'مستنية ردنا', waiting_since: '2026-11-08T06:30:00.000Z', tags: [], unread: 1 },
    { id: '00000000-0000-4000-8000-000000000002', seg: 'customers', platform: 'messenger', channel: 'messenger', handle: 'عميل ماسنجر', status: 'مستنية ردنا', waiting_since: '2026-11-08T07:40:00.000Z', tags: [], unread: 1 },
  ];
  const notes: any[] = [];
  const { deps } = setup({ seed });
  const rpc = deps.db.rpc.bind(deps.db);
  (deps.db as any).rpc = (name: string, args: any) => { if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); } return rpc(name, args); };
  const { body } = await cron(deps);
  assertEquals(body.ready, 1);
  const n = notes.find((x) => x.p_ref?.startsWith('cs-late:'));
  assertEquals([n.p_agent, n.p_kind, n.p_link], ['cs', 'alert', 'cs/00000000-0000-4000-8000-000000000001']);
  assert(/الرد المقترح:\nأهلًا يا منى/.test(n.p_body));
});

// agents-brain decision 5, «طريقة أ»: the developer's daily check — a note per problem from the screen's errors and the failed sync, once a
// day from 9 Cairo; a second tick the same day does nothing; the refs not written this run are cleared
Deno.test('the developer\'s check: a note per problem with «للجلسة:», once a day, and the clear keeps what it wrote', async () => {
  const seed = SEED(); (seed as any).ai_agents = [{ id: 'dev', name: 'المبرمج الذكي', role: null }];
  (seed as any).activity_log = [{ at: '2026-11-08T06:00:00.000Z', actor: 'm1', action: 'app.crash', new_value: { kind: 'TypeError', at: 'orders.js:40:2' } }];
  (seed as any).woo_sync_log = [1, 2, 3].map((i) => ({ at: '2026-11-08T0' + i + ':00:00.000Z', kind: 'cron', direction: 'in', entity: 'order', action: 'sync', result: 'error', detail: { error: 'HTTP 503' } }));
  const notes: any[] = []; const clears: any[] = [];
  const { deps } = setup({ seed });
  const rpc = deps.db.rpc.bind(deps.db);
  (deps.db as any).rpc = (name: string, args: any) => {
    if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); }
    if (name === 'ai_agent_note_clear') { clears.push(args); return Promise.resolve({ data: 0, error: null }); }
    if (name === 'dev_cron_health') return Promise.resolve({ data: { jobs: [], http: { failed: 0 } }, error: null });
    return rpc(name, args);
  };
  const { body } = await cron(deps);
  const dev = notes.filter((x) => x.p_agent === 'dev');
  assertEquals(dev.length, 2);
  assert(dev.every((x) => /\nللجلسة:\n/.test(x.p_body) && x.p_link === null));
  assert(dev.some((x) => x.p_ref.startsWith('dev:crash:')) && dev.some((x) => x.p_ref.startsWith('dev:sync:')));
  assertEquals(clears.filter((c) => c.p_prefix !== 'rule:').map((c) => c.p_prefix), ['dev:']); // the rules clear theirs apart (0150)
  assertEquals((body as any).dev.notes, 2);
  // the same day again: nothing
  notes.length = 0;
  const again = await cron(deps);
  assertEquals(notes.filter((x) => x.p_agent === 'dev').length, 0);
  assertEquals((again.body as any).dev, undefined);
});

// the owner 22 Nov (model routing): the same check reads the models Anthropic serves the linked key — a new one is a note for the
// session; the key goes to the reader alone; a read that failed keeps yesterday's «dev:model:» notes; no key = nothing asked
Deno.test('the developer\'s check: Claude\'s served models against the system\'s list — a new model is a note, a failed read keeps the notes, no key asks nothing', async () => {
  const mk = (models: ((key: string) => Promise<string[]>) | undefined, key = 'sk-ant-test') => {
    const seed = SEED(); (seed as any).ai_agents = [{ id: 'dev', name: 'المبرمج الذكي', role: null }];
    (seed as any).ai_agent_notes = [{ agent: 'dev', ref: 'dev:model:new:claude-old-news' }];
    const notes: any[] = []; const clears: any[] = []; const keys: string[] = [];
    const { deps } = setup({ seed });
    const rpc = deps.db.rpc.bind(deps.db);
    (deps.db as any).rpc = (name: string, args: any) => {
      if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); }
      if (name === 'ai_agent_note_clear') { clears.push(args); return Promise.resolve({ data: 0, error: null }); }
      if (name === 'dev_cron_health') return Promise.resolve({ data: { jobs: [], http: { failed: 0 } }, error: null });
      if (name === 'app_secret_env') return Promise.resolve({ data: key ? { ANTHROPIC_API_KEY: key } : {}, error: null });
      return rpc(name, args);
    };
    if (models) (deps as any).models = (k: string) => { keys.push(k); return models(k); };
    return { deps, notes, clears, keys };
  };
  const a = mk(async () => ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-6']);
  await cron(a.deps);
  const dev = a.notes.filter((x) => x.p_agent === 'dev');
  assertEquals(dev.map((x) => [x.p_kind, x.p_ref]), [['update', 'dev:model:new:claude-opus-6']]);
  assertEquals(a.keys, ['sk-ant-test']); assertFalse(JSON.stringify(a.notes).includes('sk-ant-test'), 'the key never reaches a note');
  assertEquals(a.clears[0].p_keep, ['dev:model:new:claude-opus-6'], 'yesterday\'s note about another model is cleared');
  // the read failed: nothing written about models, and the note already there stays
  const b = mk(async () => { throw new Error('network'); });
  const rb = await cron(b.deps);
  assertEquals(b.notes.filter((x) => x.p_agent === 'dev').length, 0); assertEquals(b.clears[0].p_keep, ['dev:model:new:claude-old-news']);
  assertEquals((rb.body as any).dev.unread_sources, ['dev:model:']);
  // Claude is not linked: Anthropic is not asked, and the old note goes
  const c = mk(async () => ['claude-opus-6'], '');
  await cron(c.deps);
  assertEquals([c.keys.length, c.notes.filter((x) => x.p_agent === 'dev').length, c.clears[0].p_keep], [0, 0, []]);
});

// decision 11 (the owner 22 Nov — «المبرمج علي حسب الشركات المتركبة هيبعت لو في موديلات جديدة»): the other linked text companies —
// the first read of a company is its baseline (nothing said), a model that comes after it is a note; an unlinked one is not asked
Deno.test('the developer\'s check: OpenAI\'s and Gemini\'s served models — the first read is kept as the baseline, a later new text model is a note, a level\'s model gone is a problem, a failed read keeps the notes, an unlinked company is not asked', async () => {
  const mk = (env: Record<string, string>, lists: Record<string, () => Promise<string[]>>, state: any[] = []) => {
    const seed = SEED(); (seed as any).ai_agents = [{ id: 'dev', name: 'المبرمج الذكي', role: null }];
    (seed as any).ai_agent_notes = [{ agent: 'dev', ref: 'dev:model:new:openai:gpt-old' }]; (seed as any).sync_state = state;
    const notes: any[] = []; const clears: any[] = []; const asked: string[][] = [];
    const { deps, db } = setup({ seed });
    const rpc = deps.db.rpc.bind(deps.db);
    (deps.db as any).rpc = (name: string, args: any) => {
      if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); }
      if (name === 'ai_agent_note_clear') { clears.push(args); return Promise.resolve({ data: 0, error: null }); }
      if (name === 'dev_cron_health') return Promise.resolve({ data: { jobs: [], http: { failed: 0 } }, error: null });
      if (name === 'app_secret_env') return Promise.resolve({ data: env, error: null });
      return rpc(name, args);
    };
    (deps as any).models = async () => ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'];
    (deps as any).otherModels = (p: string, k: string) => { asked.push([p, k]); return lists[p](); };
    const dev = () => notes.filter((x) => x.p_agent === 'dev').map((x) => [x.p_kind, x.p_ref]);
    return { deps, db, notes, clears, asked, dev };
  };
  const OPENAI = ['gpt-5.2', 'gpt-5.2-mini', 'gpt-image-2', 'text-embedding-3-large', 'whisper-1'];
  // the first read: nothing said, the text ids kept; Gemini has no key and is not asked
  const a = mk({ ANTHROPIC_API_KEY: 'sk-ant', OPENAI_API_KEY: 'sk-open' }, { openai: async () => OPENAI });
  await cron(a.deps);
  assertEquals(a.asked, [['openai', 'sk-open']]); assertEquals(a.dev(), []);
  assertEquals(a.db.rows('sync_state').find((r: any) => r.key === 'dev_models').value, { openai: ['gpt-5.2', 'gpt-5.2-mini'] });
  assertEquals(a.clears[0].p_keep, [], 'the old note of a model that is in no list goes');
  // a later day: a new text model is a note (a media model is not), and the light level's model is gone
  const kept = [{ key: 'dev_models', value: { openai: ['gpt-5.2', 'gpt-5.2-mini'] } }];
  const b = mk({ ANTHROPIC_API_KEY: 'sk-ant', OPENAI_API_KEY: 'sk-open', GEMINI_API_KEY: 'g-key' }, { openai: async () => ['gpt-5.2', 'gpt-6', 'gpt-image-3'], gemini: async () => ['models/gemini-3-pro', 'models/gemini-3-flash', 'models/veo-3.1-generate-preview'] }, kept);
  await cron(b.deps);
  assertEquals(b.dev(), [['problem', 'dev:model:gone:openai:gpt-5.2-mini'], ['update', 'dev:model:new:openai:gpt-6']]);
  assertFalse(JSON.stringify(b.notes).includes('sk-open') || JSON.stringify(b.notes).includes('g-key'), 'no key in a note');
  assert(b.notes.find((x) => x.p_ref === 'dev:model:new:openai:gpt-6').p_body.includes('للجلسة:'));
  assertEquals(b.db.rows('sync_state').find((r: any) => r.key === 'dev_models').value, { openai: ['gpt-5.2', 'gpt-5.2-mini'], gemini: ['gemini-3-pro', 'gemini-3-flash'] }, 'the baseline stays; Gemini\'s first read joins it');
  // the read failed: nothing said, and the company's notes stay
  const c = mk({ ANTHROPIC_API_KEY: 'sk-ant', OPENAI_API_KEY: 'sk-open' }, { openai: async () => { throw new Error('network'); } }, kept);
  const rc = await cron(c.deps);
  assertEquals(c.dev(), []); assertEquals(c.clears[0].p_keep, ['dev:model:new:openai:gpt-old']);
  assertEquals((rc.body as any).dev.unread_sources, ['dev:model:new:openai:', 'dev:model:gone:openai:']);
});

// Safwat 14 Dec (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 6–10): the same check reads usage_read() once —
// the day's requests against the plan, and the backup's beat. The reading is kept for tomorrow; a database before 0258 says nothing
Deno.test('the developer\'s check: the day\'s requests against the plan and the backup\'s beat — a note when the cycle is heading over or no backup ran, the reading kept, nothing before 0258', async () => {
  const mk = (usage: ((a: any) => unknown) | undefined) => {
    const seed = SEED(); (seed as any).ai_agents = [{ id: 'dev', name: 'المبرمج الذكي', role: null }];
    (seed as any).ai_agent_notes = [{ agent: 'dev', ref: 'dev:usage:budget' }, { agent: 'dev', ref: 'dev:backup:stale' }];
    const notes: any[] = []; const clears: any[] = [];
    const { deps, db } = setup({ seed, rpc: { usage_read: usage, dev_cron_health: () => ({ jobs: [], http: { failed: 0 } }) } });
    const rpc = deps.db.rpc.bind(deps.db);
    (deps.db as any).rpc = (name: string, args: any) => {
      if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); }
      if (name === 'ai_agent_note_clear') { clears.push(args); return Promise.resolve({ data: 0, error: null }); }
      return rpc(name, args);
    };
    const dev = () => notes.filter((x) => x.p_agent === 'dev').map((x) => [x.p_kind, x.p_ref]);
    const kept = () => db.rows('sync_state').find((r: any) => r.key === 'usage_meter')?.value;
    return { deps, db, notes, clears, dev, kept };
  };
  // a quiet day and last night's backup: yesterday's two notes go, the day is kept
  const a = mk(() => USAGE_QUIET(NOW));
  const ra = await cron(a.deps);
  assertEquals(a.dev(), []); assertEquals(a.clears[0].p_keep, []); assertEquals((ra.body as any).dev.unread_sources, []);
  assertEquals(a.kept().days, [{ d: '2026-11-08', at: NOW, h: 24, svc: 500, auth: 300, anon: 0, bk: 41000000 }], 'the requests since yesterday\'s reading, and what last night\'s backup pulled');
  assertEquals(a.kept().last.svc, 10500);
  // 85 thousand requests in the day and no backup ever: a problem each, with what the owner or the session does next
  const b = mk(() => ({ ...USAGE_QUIET(NOW), requests: { service_role: 74000, authenticated: 25000, anon: 20 }, backup: null }));
  await cron(b.deps);
  assertEquals(b.dev(), [['problem', 'dev:backup:none'], ['problem', 'dev:usage:budget']]);
  const u = b.notes.find((x) => x.p_ref === 'dev:usage:budget');
  assert(/^البيانات الطالعة هتعدّي حد الباقة/.test(u.p_title), u.p_title); assert(/السيستم عمل 85 ألف طلب/.test(u.p_body)); assert(/service_role 64000\/day/.test(u.p_body));
  assert(/السرّين/.test(b.notes.find((x) => x.p_ref === 'dev:backup:none').p_body));
  assertEquals(b.clears[0].p_keep, ['dev:backup:none', 'dev:usage:budget']);
  // the first reading ever, the statistics' reset time unknown: only kept — nothing to compare with, so yesterday's usage note is not touched
  const c = mk(() => ({ ...USAGE_QUIET(NOW), kept: null }));
  const rc = await cron(c.deps);
  assertEquals(c.dev(), []); assertEquals(c.kept(), { last: { at: NOW, svc: 10500, auth: 4300, anon: 20 }, days: [] });
  assertEquals(c.clears[0].p_keep, ['dev:usage:budget']); assertEquals((rc.body as any).dev.unread_sources, ['dev:usage:']);
  // … with the reset time it is a measurement at once: the requests since the reset
  const c2 = mk(() => ({ ...USAGE_QUIET(NOW), kept: null, reset_at: hoursBefore(NOW, 48), requests: { service_role: 128000, authenticated: 40000, anon: 0 } }));
  await cron(c2.deps);
  assertEquals(c2.kept().days, [{ d: '2026-11-08', at: NOW, h: 48, svc: 128000, auth: 40000, anon: 0, bk: 41000000 }]);
  assertEquals(c2.dev(), [['problem', 'dev:usage:budget']]); assert(/السيستم بيعمل 84 ألف طلب لقاعدة البيانات في اليوم — متوسط آخر 2 يوم/.test(c2.notes[0].p_body), c2.notes[0].p_body);
  // the counters unreadable (no pg_stat_statements): nothing kept, the usage note stays; the backup's beat is still read
  const d = mk(() => ({ ...USAGE_QUIET(NOW), requests: null }));
  await cron(d.deps);
  assertEquals([d.dev(), d.kept(), d.clears[0].p_keep], [[], undefined, ['dev:usage:budget']]);
  // before 0258 the function is missing: both sources unread, both notes stay, nothing written
  const e = mk(undefined);
  const re = await cron(e.deps);
  assertEquals([e.dev(), e.kept()], [[], undefined]); assertEquals(e.clears[0].p_keep, ['dev:usage:budget', 'dev:backup:stale']);
  assertEquals((re.body as any).dev.unread_sources, ['dev:backup:', 'dev:usage:']);
});

// usage plan decisions 15–16 (15 Dec 2026): GitHub's scheduler started none of the backup's runs in the private backups repository, so
// the tick asks for the night's backup itself. _shared/backup-start.js holds the rules (their own tests); here: the request that
// goes out, what is kept of it, and what the developer's check then says.
const GH_KEY = 'github_pat_' + 'T1e2S3t4K5e6Y7a8B9c0_D1e2F3g4';
const GH_LINK = (more: any = {}) => ({ app_secret_get: ({ p_name }: any) => (p_name === 'github' ? JSON.stringify({ key: GH_KEY, repo: 'some-owner/ops-backups', ...more }) : null) });
const beatRow = (tag: string, at: string) => ({ key: 'db_backup', value: { at, ok: true, kind: 'daily', tag, bytes: 4000000, raw_bytes: 34000000, fail_at: null, fail_step: null }, updated_at: at });
const NIGHT = '2026-12-16T00:15:00.000Z'; // 02:15 in Cairo, 16 Dec
const startOf = (db: any) => db.rows('sync_state').find((r: any) => r.key === 'backup_start')?.value;

Deno.test('decision 16 — the night\'s backup is asked for from here: in Cairo\'s night hours, with the saved key and repository, only while that night\'s backup is not made, and again after the gap', async () => {
  const seed = SEED(); (seed as any).sync_state = [beatRow('daily-2026-12-15', '2026-12-15T01:42:13.000Z')];
  let now = NIGHT;
  const { deps, db, hub } = setup({ seed, rpc: GH_LINK() }); (deps as any).now = () => now;
  const r1 = await cron(deps);
  assertEquals(r1.res.status, 200); assertEquals((r1.body as any).backup, { status: 'started' });
  assertEquals(hub.length, 1);
  assertEquals(hub[0].url, 'https://api.github.com/repos/some-owner/ops-backups/actions/workflows/backup.yml/dispatches'); assertEquals(hub[0].method, 'POST');
  assertEquals(hub[0].body, { ref: 'main', inputs: { auto: 'true' } }); assertEquals(hub[0].headers.Authorization, 'Bearer ' + GH_KEY);
  assertEquals(startOf(db), { day: '2026-12-16', tries: 1, last_at: NIGHT, status: 'started', http: 204 });
  // the run is going: the next ticks ask nothing, and say nothing
  now = '2026-12-16T00:30:00.000Z'; const r2 = await cron(deps); assertEquals(hub.length, 1); assertFalse('backup' in (r2.body as any));
  now = '2026-12-16T01:00:00.000Z'; await cron(deps); assertEquals(hub.length, 1);
  // an hour on and still no backup: asked again
  now = '2026-12-16T01:15:00.000Z'; await cron(deps); assertEquals(hub.length, 2); assertEquals(startOf(db).tries, 2);
  // the backup is made (the script's own beat): nothing more that night, the count stays
  await deps.db.from('sync_state').upsert(beatRow('daily-2026-12-16', '2026-12-16T01:19:00.000Z'), { onConflict: 'key' });
  now = '2026-12-16T02:15:00.000Z'; await cron(deps); now = '2026-12-16T03:15:00.000Z'; await cron(deps);
  assertEquals(hub.length, 2); assertEquals(startOf(db).tries, 2);
  // the next night starts again
  now = '2026-12-17T00:15:00.000Z'; await cron(deps); assertEquals(hub.length, 3);
  assertEquals(startOf(db), { day: '2026-12-17', tries: 1, last_at: now, status: 'started', http: 204 });
});

Deno.test('decision 16 — outside the night hours nothing is read or asked; a dry run asks nothing; no key or no repository saved, and whatever GitHub refuses, is kept as a word — never the key; a tick that cannot keep the try does not ask', async () => {
  // 10:00 Cairo: not the hours — the state is not even read
  const day = setup({ seed: { ...SEED(), sync_state: [beatRow('daily-2026-11-07', '2026-11-07T00:20:00.000Z')] }, rpc: GH_LINK() });
  await cron(day.deps);
  assertEquals(day.hub.length, 0); assertEquals(startOf(day.db), undefined);
  // (the round's own memory rows come in one read since usage plan decision 21 — the backup's are not among them)
  assertFalse(day.db.calls.some((c: any) => c.table === 'sync_state' && c.op === 'select' && (c.filters ?? []).some((f: any) => f[0] === 'in' && Array.isArray(f[2]) && f[2].includes('db_backup'))));
  assertFalse(day.db.calls.some((c: any) => c.op === 'rpc' && c.name === 'app_secret_get'));
  // the admin's dry run in the night: nothing asked, nothing kept
  const dry = setup({ now: NIGHT, rpc: GH_LINK() });
  assertEquals((await call(dry.deps, { action: 'tick', dry: true })).res.status, 200); assertEquals(dry.hub.length, 0); assertEquals(startOf(dry.db), undefined);
  // nothing saved (or no Vault at all), or a key without its repository: a word, no request — and the key is not asked for again at the next tick
  for (const [rpc, word] of [[{ app_secret_get: () => null }, 'no_key'], [{}, 'no_key'], [GH_LINK({ repo: '' }), 'no_repo'], [GH_LINK({ repo: 'not-a-repo' }), 'no_repo']] as [any, string][]) {
    let now = NIGHT; const t = setup({ rpc }); (t.deps as any).now = () => now;
    const r = await cron(t.deps);
    assertEquals((r.body as any).backup, { status: word }); assertEquals(t.hub.length, 0);
    assertEquals(startOf(t.db), { day: '2026-12-16', tries: 1, last_at: NIGHT, status: word });
    now = '2026-12-16T00:30:00.000Z'; await cron(t.deps);
    assertEquals(t.db.calls.filter((c: any) => c.op === 'rpc' && c.name === 'app_secret_get').length, 1, word);
    assertEquals(startOf(t.db).tries, 1);
  }
  // what GitHub answers is a word and its status; the tick goes on
  for (const [github, word, http] of [[401, 'bad_key', 401], [403, 'forbidden', 403], [404, 'not_found', 404], [422, 'refused', 422], [500, 'failed', 500], ['down', 'failed', undefined]] as [any, string, number | undefined][]) {
    const t = setup({ now: NIGHT, rpc: GH_LINK(), github }); const r = await cron(t.deps);
    assertEquals(r.res.status, 200, word); assertEquals((r.body as any).backup, { status: word }); assertEquals(t.hub.length, 1);
    assertEquals(startOf(t.db), { day: '2026-12-16', tries: 1, last_at: NIGHT, status: word, ...(http ? { http } : {}) });
    // the key is in the request's header and nowhere the system keeps or answers anything
    assertFalse(JSON.stringify(t.db.calls).includes(GH_KEY)); assertFalse(JSON.stringify(t.db.rows('sync_state')).includes(GH_KEY)); assertFalse(JSON.stringify(r.body).includes(GH_KEY));
  }
  // the try could not be kept (the database refused the write): nothing is asked — else every tick of a bad night would ask again
  const stuck = setup({ now: NIGHT, rpc: GH_LINK(), fail: (c: any) => (c.table === 'sync_state' && c.op === 'upsert' && c.rows?.[0]?.key === 'backup_start' ? { code: '57014', message: 'canceling statement due to statement timeout' } : null) });
  const rs = await cron(stuck.deps); assertEquals(rs.res.status, 200); assertEquals(stuck.hub.length, 0); assertFalse('backup' in (rs.body as any));
  // … and the state unread = nothing asked on a guess
  const blind = setup({ now: NIGHT, rpc: GH_LINK(), fail: (c: any) => (c.table === 'sync_state' && c.op === 'select' && (c.filters ?? []).some((f: any) => f[0] === 'in') ? { code: '57014', message: 'canceling statement due to statement timeout' } : null) });
  const rb = await cron(blind.deps); assertEquals(rb.res.status, 200); assertEquals(blind.hub.length, 0); assertEquals(startOf(blind.db), undefined);
});

Deno.test('decision 16 — the developer\'s check tells the morning after: a night without its backup, with what the system\'s own request came to; made = nothing', async () => {
  const mk = (tag: string, start: any) => {
    const seed = SEED(); (seed as any).ai_agents = [{ id: 'dev', name: 'المبرمج الذكي', role: null }];
    (seed as any).sync_state = start ? [{ key: 'backup_start', value: start, updated_at: NOW }] : [];
    const notes: any[] = [];
    const { deps } = setup({ seed, rpc: { usage_read: () => ({ ...USAGE_QUIET(NOW), backup: { ...USAGE_QUIET(NOW).backup, tag } }), dev_cron_health: () => ({ jobs: [], http: { failed: 0 } }) } });
    const rpc = deps.db.rpc.bind(deps.db);
    (deps.db as any).rpc = (name: string, args: any) => {
      if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); }
      if (name === 'ai_agent_note_clear') return Promise.resolve({ data: 0, error: null });
      return rpc(name, args);
    };
    return { deps, notes };
  };
  // 10:00 Cairo on 8 Nov: the night's hours are over. Yesterday's backup is still fresh, tonight's is not there
  const refused = mk('daily-2026-11-07', { day: '2026-11-08', tries: 4, last_at: '2026-11-08T03:15:00.000Z', status: 'bad_key', http: 401 });
  await cron(refused.deps);
  assertEquals(refused.notes.map((x) => [x.p_kind, x.p_ref]), [['alert', 'dev:backup:start']]);
  assert(/رفض المفتاح/.test(refused.notes[0].p_body)); assert(/الإعدادات › الربط بالمنصات › GitHub/.test(refused.notes[0].p_body)); assert(/السيستم طلبها 4 مرات الليلة/.test(refused.notes[0].p_body));
  assertFalse(/github_pat_/.test(JSON.stringify(refused.notes)));
  // the system never asked (no key was ever linked)
  const never = mk('daily-2026-11-07', null); await cron(never.deps);
  assertEquals(never.notes.map((x) => x.p_ref), ['dev:backup:start']); assert(/اربط مفتاح GitHub/.test(never.notes[0].p_body));
  // tonight's backup is there: nothing to say, whatever the request came to
  const made = mk('daily-2026-11-08', { day: '2026-11-08', tries: 1, last_at: '2026-11-08T00:15:00.000Z', status: 'started', http: 204 }); await cron(made.deps);
  assertEquals(made.notes, []);
});

Deno.test('decision 16 — «backup_start»: the admin (or the scheduler\'s secret) asks for the run now, whatever the hour and the tries — its word back at once; a member is refused', async () => {
  // 10:00 Cairo: outside the night's hours — the way to prove a key just linked
  const { deps, db, hub } = setup({ rpc: GH_LINK() });
  const r = await call(deps, { action: 'backup_start' });
  assertEquals(r.res.status, 200); assertEquals(r.body, { result: 'ok', backup: { status: 'started' } }); assertEquals(hub.length, 1);
  assertEquals(hub[0].body, { ref: 'main', inputs: { auto: 'true' } }, 'the run it starts still skips a backup already made');
  assertEquals(startOf(db), { day: '2026-11-08', tries: 1, last_at: NOW, status: 'started', http: 204 });
  assertEquals(db.rows('alerts').length, 0, 'not a tick: nothing else runs');
  // again at once: no gap for a request somebody asks for
  await call(deps, { action: 'backup_start' }); assertEquals(hub.length, 2); assertEquals(startOf(db).tries, 2);
  // the scheduler's secret may too; a member, or a wrong secret, may not
  assertEquals((await cron(deps, 'sync-secret-ok', { action: 'backup_start' })).body.backup, { status: 'started' }); assertEquals(hub.length, 3);
  assertEquals((await call(deps, { action: 'backup_start' }, 'jwt-member')).res.status, 401);
  assertEquals((await cron(deps, 'not-the-secret', { action: 'backup_start' })).res.status, 401); assertEquals(hub.length, 3);
  // what is wrong is said at once
  const bad = setup({ rpc: GH_LINK(), github: 403 }); assertEquals((await call(bad.deps, { action: 'backup_start' })).body.backup, { status: 'forbidden' });
  const none = setup({}); assertEquals((await call(none.deps, { action: 'backup_start' })).body.backup, { status: 'no_key' }); assertEquals(none.hub.length, 0);
  const blind = setup({ rpc: GH_LINK(), fail: (c: any) => (c.table === 'sync_state' && c.op === 'select' ? { code: '57014', message: 'canceling statement due to statement timeout' } : null) });
  assertEquals((await call(blind.deps, { action: 'backup_start' })).body.backup, { status: 'unread' }); assertEquals(blind.hub.length, 0);
});

Deno.test('the owner 18 Nov — the clean-up every 48 hours (0132): the files through Storage first, then the rows whose files went; not again before 48 hours', async () => {
  const { db, deps } = setup();
  (db as any).storage = (() => { const store = new Set(['studio/b1/a.webp', 'ai-images/m1/x.webp', 'marketing/agents/m1/c9/img.png']); const calls: any[] = [];
    return { calls, from: (bucket: string) => ({ remove: async (paths: string[]) => { calls.push([bucket, paths]); if (bucket === 'studio') return { data: null, error: { message: 'down' } }; paths.forEach((p) => store.delete(bucket + '/' + p)); return { data: paths.map((name) => ({ name })), error: null }; } }) }; })();
  const cleaned: any[] = [];
  const rpc = db.rpc.bind(db);
  (db as any).rpc = (name: string, args: any) => {
    if (name === 'cleanup_plan') return Promise.resolve({ data: { studio: [{ id: 'b1', files: ['b1/a.webp'] }], images: ['m1/x.webp'], jobs: [{ id: 7, file: null }], chats: [{ id: 'c9', files: ['agents/m1/c9/img.png'] }] }, error: null });
    if (name === 'data_cleanup') { cleaned.push(args); return Promise.resolve({ data: { sync_log: 3, alerts: 1 }, error: null }); }
    return rpc(name, args);
  };
  const { body } = await cron(deps);
  assertEquals(cleaned, [{ p_studio: [], p_jobs: [7], p_chats: ['c9'] }], 'the batch whose file would not delete waits for the next run');
  assertEquals((body as any).clean.files, 2); assertEquals((body as any).clean.files_failed, 1); assertEquals((body as any).clean.rows, { sync_log: 3, alerts: 1 });
  assertEquals(db.row('sync_state', 'cleanup', 'key').value.more, false);
  const again = await cron(deps);
  assertEquals(cleaned.length, 1, 'not again before 48 hours');
  assertEquals((again.body as any).clean, undefined);
});

Deno.test('Safwat 7 Dec — the chats\' incoming files go after 3 days (0234): the names through Storage, the removed ones handed back, once an hour; a name of another shape is never removed', async () => {
  const { db, deps } = setup();
  const A = 'inbound/c7000000-0000-4000-8000-000000000a01.jpg'; const HD = 'inbound/c7000000-0000-4000-8000-000000000a01.hd.jpg'; const B = 'inbound/c7000000-0000-4000-8000-000000000a02.ogg';
  const calls: any[] = [];
  (db as any).storage = { from: (bucket: string) => ({ remove: async (paths: string[]) => { calls.push([bucket, paths]); return { data: paths.map((name) => ({ name })), error: null }; } }) };
  const done: any[] = []; let asked = 0;
  const rpc = db.rpc.bind(db);
  (db as any).rpc = (name: string, args: any) => {
    if (name === 'cleanup_plan') return Promise.resolve({ data: null, error: { code: 'PGRST202' } });
    if (name === 'cs_media_expired') { asked += 1; return Promise.resolve({ data: [A, HD, B, '00000000-0000-4000-8000-000000000001/mine.png', 'inbound/../x.jpg', A], error: null }); }
    if (name === 'cs_media_expired_done') { done.push(args); return Promise.resolve({ data: 2, error: null }); }
    return rpc(name, args);
  };
  const { body } = await cron(deps);
  assertEquals(calls, [['cs-media', [A, HD, B]]], 'only the incoming files, each once — never a member\'s attachment');
  assertEquals(done, [{ p_names: [A, HD, B] }]);
  assertEquals((body as any).media, { last_at: (body as any).media.last_at, more: false, files: 3, files_failed: 0, messages: 2 });
  assertEquals(JSON.stringify(db.row('sync_state', 'cs_media_expire', 'key').value).includes('inbound/'), false, 'counts only — never a name');
  await cron(deps);
  assertEquals(asked, 1, 'not again before an hour');
});

Deno.test('19 Dec (0272): the files the deleted messages left go in the same hourly run, first — a member\'s own attachment too, by the traces\' names only; a name of no known shape never', async () => {
  const { db, deps } = setup();
  const A = 'inbound/c7000000-0000-4000-8000-000000000a01.jpg'; const HD = 'inbound/c7000000-0000-4000-8000-000000000a01.hd.jpg';
  const GONE = 'inbound/c7000000-0000-4000-8000-000000000a05.ogg'; const MINE = '00000000-0000-4000-8000-000000000001/ab12cd34-file.pdf';
  const calls: any[] = [];
  (db as any).storage = { from: (bucket: string) => ({ remove: async (paths: string[]) => { calls.push([bucket, paths]); return { data: paths.map((name) => ({ name })), error: null }; } }) };
  const done: any[] = [];
  const rpc = db.rpc.bind(db);
  (db as any).rpc = (name: string, args: any) => {
    if (name === 'cleanup_plan') return Promise.resolve({ data: null, error: { code: 'PGRST202' } });
    if (name === 'cs_media_trash') return Promise.resolve({ data: [MINE, GONE, 'team/x.png', '00000000-0000-4000-8000-000000000001/../00000000-0000-4000-8000-000000000002/x.png', MINE], error: null });
    if (name === 'cs_media_expired') return Promise.resolve({ data: [A, HD, GONE, '00000000-0000-4000-8000-000000000001/by-age.png'], error: null });
    if (name === 'cs_media_expired_done') { done.push(args); return Promise.resolve({ data: 1, error: null }); }
    return rpc(name, args);
  };
  const { body } = await cron(deps);
  assertEquals(calls, [['cs-media', [MINE, GONE, A, HD]]], 'the traces\' files first, each once; a member\'s file by its age: never');
  assertEquals(done, [{ p_names: [MINE, GONE, A, HD] }]);
  assertEquals((body as any).media, { last_at: (body as any).media.last_at, more: false, files: 4, files_failed: 0, messages: 1, trash: 2 });
  assertEquals(/inbound\/|ab12cd34/.test(JSON.stringify(db.row('sync_state', 'cs_media_expire', 'key').value)), false, 'counts only — never a name');
});

Deno.test('0234: a file Storage would not remove is not handed back (its message keeps it for the next hour); before 0234 nothing happens', async () => {
  const { db, deps } = setup();
  const A = 'inbound/c7000000-0000-4000-8000-000000000a01.jpg';
  (db as any).storage = { from: () => ({ remove: async () => ({ data: null, error: { message: 'down' } }) }) };
  const done: any[] = [];
  const rpc = db.rpc.bind(db);
  (db as any).rpc = (name: string, args: any) => {
    if (name === 'cleanup_plan') return Promise.resolve({ data: null, error: { code: 'PGRST202' } });
    if (name === 'cs_media_expired') return Promise.resolve({ data: [A], error: null });
    if (name === 'cs_media_expired_done') { done.push(args); return Promise.resolve({ data: 0, error: null }); }
    return rpc(name, args);
  };
  const { res, body } = await cron(deps);
  assertEquals(res.status, 200); assertEquals(done, []); assertEquals((body as any).media.files_failed, 1); assertEquals((body as any).media.files, 0);
  const c2 = setup(); const rpc2 = c2.db.rpc.bind(c2.db);
  (c2.db as any).rpc = (name: string, args: any) => (name === 'cs_media_expired' || name === 'cleanup_plan' ? Promise.resolve({ data: null, error: { code: 'PGRST202' } }) : rpc2(name, args));
  const r2 = await cron(c2.deps);
  assertEquals(r2.res.status, 200); assertEquals((r2.body as any).media, undefined);
});

Deno.test('the clean-up before 0132 (no plan function) is nothing and never fails the tick', async () => {
  const { db, deps } = setup();
  const rpc = db.rpc.bind(db);
  (db as any).rpc = (name: string, args: any) => (name === 'cleanup_plan' ? Promise.resolve({ data: null, error: { code: 'PGRST202' } }) : rpc(name, args));
  const { res, body } = await cron(deps);
  assertEquals(res.status, 200); assertEquals((body as any).clean, undefined);
});

// the owner 22 Nov — the assistants' own rules (0150): the numbers counted from the live tables, a note per rule that holds, the note of
// a rule that stopped holding cleared, the numbers kept for the chats; the admin's card reads them live and writes nothing
function rulesSetup(seed: any) {
  const notes: any[] = []; const clears: any[] = [];
  const s = setup({ seed });
  const rpc = s.deps.db.rpc.bind(s.deps.db);
  (s.deps.db as any).rpc = (name: string, args: any) => {
    if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); }
    if (name === 'ai_agent_note_clear') { clears.push(args); return Promise.resolve({ data: 0, error: null }); }
    if (name === 'ai_agent_bankless') return Promise.resolve({ data: 1, error: null });
    return rpc(name, args);
  };
  return { ...s, notes, clears };
}
const AGENTS = [{ id: 'manager', name: 'المدير العام', sees: ['orders', 'tickets'], role: 'أدمن' }, { id: 'stock', name: 'التشغيل الذكي', sees: ['orders', 'inventory'], role: 'عمليات' },
  { id: 'makers', name: 'خدمة المبتكرين الذكية', sees: ['vendors'], role: 'متابعة المبتكرين' }, { id: 'hr', name: 'الموارد البشرية الذكية', sees: ['hr'], role: '' },
  { id: 'old', name: 'قديم', sees: ['orders'], role: '', archived_at: '2026-11-01T00:00:00Z' }];
Deno.test('0150 the assistants\' rules: the shipped rules on the live numbers → a note per rule that holds, the rest cleared, the numbers kept with each number\'s permission', async () => {
  const seed = SEED(); (seed as any).ai_agents = AGENTS; (seed as any).ai_agent_state = [];
  (seed as any).settings.push({ section: 'ai', data: {} });
  // an old rule note of each assistant (a rule that held once), the archived one's too
  (seed as any).ai_agent_notes = ['hr', 'makers', 'manager', 'stock', 'old'].map((agent, i) => ({ id: 50 + i, agent, kind: 'alert', title: 'قديمة', body: '', link: null, ref: 'rule:' + agent + ':gone', perm: null, created_at: '2026-11-08T07:00:00.000Z' }));
  const { deps, db, notes, clears } = rulesSetup(seed);
  const { body } = await cron(deps);
  const rule = notes.filter((n) => String(n.p_ref).startsWith('rule:'));
  // order 1001 is late (14 days against 7), 1002 is open without a confirmation (1 < 3: its rule does not hold), the urgent request is
  // open, one maker has a late line and one has no bank account, one HR request waits
  assertEquals(rule.map((n) => [n.p_agent, n.p_kind, n.p_ref]).sort(), [
    ['hr', 'alert', 'rule:hr:hr_requests_pending'], ['makers', 'alert', 'rule:makers:makers_no_bank'], ['makers', 'problem', 'rule:makers:makers_late'],
    ['manager', 'problem', 'rule:manager:tickets_urgent'], ['stock', 'problem', 'rule:stock:orders_late']].sort());
  assertEquals(rule.find((n) => n.p_ref === 'rule:stock:orders_late').p_title, 'أوردرات متأخرة: 1');
  assert(rule.every((n) => n.p_link === null && /^القاعدة: /.test(n.p_body)));
  // each note is seen with its number's page in full (0150 ai_agent_note_sees)
  assertEquals(rule.map((n) => [n.p_ref, n.p_perm]).sort(), [['rule:hr:hr_requests_pending', 'hr.view'], ['rule:makers:makers_late', 'vendors.view'], ['rule:makers:makers_no_bank', 'vendors.view'], ['rule:manager:tickets_urgent', 'tickets.view'], ['rule:stock:orders_late', 'orders.view']]);
  // every live assistant's old rule notes are cleared but its own that hold (the archived one is not touched)
  const cl = clears.filter((c) => c.p_prefix === 'rule:');
  assertEquals(cl.map((c) => c.p_agent).sort(), ['hr', 'makers', 'manager', 'stock']);
  assertEquals(cl.find((c) => c.p_agent === 'makers').p_keep.sort(), ['rule:makers:makers_late', 'rule:makers:makers_no_bank']);
  // the returns were read (none waits) — its rule's note is not kept; the conversations' table is not in this seed's reach of «stock»
  assertEquals(cl.find((c) => c.p_agent === 'stock').p_keep, ['rule:stock:orders_late']);
  assertEquals(body.rules.notes, 5);
  // the numbers kept for the chats: one row, each number with the permission behind it; nothing of the archived assistant
  const st = db.rows('ai_agent_state'); assertEquals(st.length, 1); assertEquals(st[0].id, true);
  const A = st[0].facts.agents; assertEquals(Object.keys(A).sort(), ['hr', 'makers', 'manager', 'stock']);
  const late = A.stock.metrics.find((m: any) => m.key === 'orders_late');
  assertEquals([late.now, late.perm, late.rule], [1, 'orders.view', 'أوردرات متأخرة — 1 أو أكتر']);
  assertEquals(A.manager.metrics.find((m: any) => m.key === 'tickets_urgent').perm, 'tickets.view');
  assertEquals(A.hr.metrics.map((m: any) => m.perm), ['hr.view', 'hr.view', 'hr.view']); // the requests, the overtime and — 26 Dec — the active members
});

// usage plan decision 19: a tick writes a rule's note only when it is new, its words changed, or it is a week old (ai_agent_note_add renews
// it then); an assistant asks to clear only when it holds an old rule note to take away
Deno.test('0150 the assistants\' rules (usage plan decision 19): a note already there as it should be is not written again — a changed number, a note a week old and a missing one are; only an assistant with an old note to take away clears', async () => {
  const seed1 = SEED() as any; seed1.ai_agents = AGENTS; seed1.ai_agent_state = []; seed1.settings.push({ section: 'ai', data: {} }); seed1.ai_agent_notes = [];
  const first = rulesSetup(seed1);
  await cron(first.deps);
  const made = first.notes.filter((n) => String(n.p_ref).startsWith('rule:'));
  assertEquals(made.length, 5);
  assertEquals(first.clears.filter((c) => c.p_prefix === 'rule:'), [], 'nothing old anywhere: nobody is asked to clear');
  const fresh = '2026-11-08T07:00:00.000Z'; const weekOld = '2026-10-30T07:00:00.000Z';
  const row = (n: any, i: number, at: string, title = n.p_title) => ({ id: 100 + i, agent: n.p_agent, kind: n.p_kind, title, body: n.p_body, link: n.p_link, ref: n.p_ref, perm: n.p_perm, created_at: at });
  const seed2 = SEED() as any; seed2.ai_agents = AGENTS; seed2.ai_agent_state = []; seed2.settings.push({ section: 'ai', data: {} });
  seed2.ai_agent_notes = made.filter((n) => n.p_ref !== 'rule:manager:tickets_urgent')
    .map((n, i) => (n.p_ref === 'rule:stock:orders_late' ? row(n, i, fresh, 'أوردرات متأخرة: 4') : n.p_ref === 'rule:hr:hr_requests_pending' ? row(n, i, weekOld) : row(n, i, fresh)))
    .concat([{ id: 99, agent: 'makers', kind: 'alert', title: 'قديمة', body: '', link: null, ref: 'rule:makers:gone', perm: 'vendors.view', created_at: fresh }]);
  const second = rulesSetup(seed2);
  const { body } = await cron(second.deps);
  assertEquals(second.notes.filter((n) => String(n.p_ref).startsWith('rule:')).map((n) => n.p_ref).sort(),
    ['rule:hr:hr_requests_pending', 'rule:manager:tickets_urgent', 'rule:stock:orders_late'], 'the week-old one (renewed), the missing one and the changed number — nothing else');
  assertEquals(second.clears.filter((c) => c.p_prefix === 'rule:').map((c) => [c.p_agent, c.p_keep.sort()]), [['makers', ['rule:makers:makers_late', 'rule:makers:makers_no_bank']]]);
  assertEquals(body.rules.notes, 5, 'every holding rule counts: written now or already there');
});

Deno.test('0150 the assistants\' rules: the admin\'s own limits rule; a rule switched off or deleted says nothing; a seller without makers counts none of them', async () => {
  const seed = SEED(); (seed as any).ai_agents = AGENTS; (seed as any).ai_agent_state = [];
  (seed as any).settings.push({ section: 'ai', data: { agents: {
    manager: { rules: [{ id: 'orders_unconfirmed', metric: 'orders_unconfirmed', op: 'gte', value: 1, kind: 'idea', on: true }, { id: 'tickets_urgent', metric: 'tickets_urgent', op: 'gte', value: 1, kind: 'problem', on: false }] },
    stock: { rules: [] } } } });
  (seed as any).settings.push({ section: 'store', data: { mode: 'single' } });
  const { deps, notes } = rulesSetup(seed);
  await cron(deps);
  assertEquals(notes.filter((n) => String(n.p_ref).startsWith('rule:')).map((n) => [n.p_agent, n.p_kind, n.p_ref, n.p_title]).sort(),
    [['hr', 'alert', 'rule:hr:hr_requests_pending', 'طلبات موارد بشرية مستنية قرار: 1'], ['manager', 'idea', 'rule:manager:orders_unconfirmed', 'أوردرات مفتوحة مستنية تأكيد: 1']]);
});

Deno.test('0150 the assistants\' rules: the admin\'s card (action rules) — live numbers, which rule holds, nothing written; a member is refused; no registry = off', async () => {
  const seed = SEED(); (seed as any).ai_agents = AGENTS; (seed as any).ai_agent_state = []; (seed as any).settings.push({ section: 'ai', data: {} });
  const { deps, db, notes } = rulesSetup(seed);
  const { res, body } = await call(deps, { action: 'rules' });
  assertEquals(res.status, 200); assertEquals(body.on, true);
  const late = body.agents.stock.rules.find((r: any) => r.metric === 'orders_late');
  assertEquals([late.now, late.firing, late.text], [1, true, 'أوردرات متأخرة — 1 أو أكتر']);
  assertEquals(body.agents.stock.own, false);
  assertEquals(body.agents.manager.rules.find((r: any) => r.metric === 'orders_unconfirmed').firing, false);
  assert(body.agents.old, 'the archived assistant is on the card too (its rules can still be read)');
  assertEquals(notes.length, 0); assertEquals(db.rows('ai_agent_state').length, 0); assertEquals(db.rows('alerts').length, 0);
  assertEquals((await call(deps, { action: 'rules' }, 'jwt-member')).res.status, 401);
  const none = rulesSetup(SEED());
  assertEquals((await call(none.deps, { action: 'rules' })).body, { result: 'ok', at: NOW, on: false, agents: {} });
});

Deno.test('phase 9 (the old orders\' import): an order placed before LIVE_FROM raises no rule — not unconfirmed, not «new» though its row was just written', async () => {
  const s = withRules([rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد' }),
    rule('r-new', { section_id: SEC_SUB2, name: 'أوردر جديد', element: 'orders', type: 'update', state: 'new', at: '00:00', show: 'until_read', hours: 2, last_run: '2026-11-08T07:30:00.000Z' })],
    (seed) => { seed.orders.push({ id: 501, number: '501', customer_name: 'قديمة', status: 'جاري التنفيذ', confirm: 'غير مؤكد', placed_at: '2026-03-02T10:00:00Z', created_at: '2026-11-08T07:50:00Z' }); });
  await cron(s.deps);
  const ents = s.db.rows('alerts').map((a: any) => a.entity_id);
  assert(ents.includes('o:1002'), 'the live unconfirmed order still raises its row');
  assertFalse(ents.some((e: string) => /501/.test(e)), ents.join(','));
});

Deno.test('outbound (Safwat 24 Nov): a rule naming e-mail sends each member one Resend message while the e-mail switch is on; WhatsApp waits for its switch; counts only in sync_state; a dry tick sends nothing', async () => {
  const s = withRules([rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', channels: ['bell', 'email', 'whatsapp'] })],
    (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; });
  const d = await call(s.deps, { action: 'tick', dry: true }); assertEquals(d.body.out, 2, 'the dry tick counts the two messages');
  assertEquals([s.mails.length, s.graph.length], [0, 0], 'a dry tick sends nothing');
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(s.mails.map((m: any) => m.body.to[0]).sort(), ['admin@x.test', 'cs@x.test']);
  assert(/IB-1002/.test(s.mails[0].body.subject), s.mails[0].body.subject);
  assertEquals(s.graph.length, 0, 'WhatsApp waits for its switch');
  const st = s.db.row('sync_state', 'notify', 'key').value;
  assertEquals(st.notif.sent, { email: 2, whatsapp: 0, queued: 0, failed: 0, no_contact: 0, not_linked: 0, capped: 0 });
  assertFalse(JSON.stringify(st).includes('@x.test'), 'no address stored');
});

// 0215 (Safwat 5 Dec «تنبيهات + محادثات» — docs/superpowers/plans/2026-12-05-wa-three-kinds.md decision 3): the team's alerts on WhatsApp go
// from a team's number only — never the customers' WhatsApp 1 nor the makers'
Deno.test('0215: the team\'s WhatsApp alerts — no team number → not_linked (WhatsApp 1 never used); a team\'s number on Meta → the member\'s own thread on it, the template outside the window; its daily cap holds the rest', async () => {
  const R = [rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', channels: ['bell', 'whatsapp'] })];
  const none = withRules(R, (seed) => { seed.settings[0].data.channels = { email: false, whatsapp: true }; });
  await cron(none.deps);
  assertEquals(none.graph.length, 0, 'no team number: nothing on WhatsApp 1');
  const st0 = none.db.row('sync_state', 'notify', 'key').value.notif.sent;
  assertEquals([st0.whatsapp, st0.not_linked], [0, 2]);
  assertEquals(none.db.rows('cs_conversations').length, 0);
  // a team's number added but not linked: the same — nothing made on it
  const off = withRules(R, (seed) => { seed.settings[0].data.channels = { email: false, whatsapp: true }; seed.cs_channels = [{ id: 'wa5', name: 'واتساب 5 · الفريق', audience: 'team', kind: 'meta', status: 'disconnected' }]; });
  await cron(off.deps);
  assertEquals([off.graph.length, off.db.rows('cs_conversations').length, off.db.rows('cs_messages').length, off.db.row('sync_state', 'notify', 'key').value.notif.sent.not_linked], [0, 0, 0, 2]);
  // a team's number on Meta, linked: each member's alert on his own team thread (made), the approved template (he never wrote)
  const link5 = { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa_wa5' ? JSON.stringify({ token: 'wa-token-5', waba_id: '1', phone_id: '5550005' }) : p_name === 'meta_wa' ? JSON.stringify({ token: 'wa-token-1', waba_id: '1', phone_id: '555' }) : null) };
  const team = (cap: number) => withRules(R, (seed) => {
    seed.settings[0].data.channels = { email: false, whatsapp: true };
    seed.cs_channels = [{ id: 'wa1', name: 'واتساب 1 · العملاء', audience: 'customers', kind: 'meta', status: 'connected' }, { id: 'wa5', name: 'واتساب 5 · الفريق', audience: 'team', kind: 'meta', status: 'connected', cap_per_day: cap }];
  }, link5);
  const s = team(250);
  await cron(s.deps);
  assertEquals(s.graph.map((g: any) => [g.url, g.body.type, g.body.template?.name]).sort(), [['https://graph.facebook.com/v25.0/5550005/messages', 'template', 'ibtekr_alert'], ['https://graph.facebook.com/v25.0/5550005/messages', 'template', 'ibtekr_alert']]);
  assertEquals(s.db.rows('cs_conversations').map((c: any) => [c.channel, c.seg, c.member_id, c.customer_id ?? null]).sort(), [['wa5', 'team', ADMIN, null], ['wa5', 'team', CS, null]].sort());
  const M = s.db.rows('cs_messages'); assertEquals(M.map((m: any) => [m.kind, m.meta.team, m.meta.notif, m.meta.mode, m.meta.tpl]), [['auto', true, 'r-unconf', 'template', 'ibtekr_alert'], ['auto', true, 'r-unconf', 'template', 'ibtekr_alert']]);
  assertEquals(M[0].delivery, 'sent'); // (the fake Graph answers one id for every send, so the second row keeps «queued» on the unique id)
  assertEquals(s.db.row('sync_state', 'notify', 'key').value.notif.sent.whatsapp, 2);
  // the number's cap of 1 a day: the first goes, the second waits (capped) — nothing made for it
  const c = team(1);
  await cron(c.deps);
  const sc = c.db.row('sync_state', 'notify', 'key').value.notif.sent;
  assertEquals([sc.whatsapp, sc.capped, c.graph.length, c.db.rows('cs_conversations').length], [1, 1, 1, 1]);
});

// the bell's redesign (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-bell-redesign.md): the new alerts and what the bell draws by —
// the level and who the alert is about (alerts.meta), never a phone or a text
Deno.test('the bell\'s redesign: a withdrawal waiting two days and a lost piece carry their maker; an account under zero; meta = level + owner + counts', async () => {
  const s = withRules([
    rule('r-wd', { name: 'طلب سحب مستني', element: 'makers', type: 'accounts', state: 'withdraw_wait', param: 2, at: '00:00', roles: ['admin'] }),
    rule('r-neg', { name: 'حساب بالسالب', element: 'accounts', type: 'real', state: 'negative', at: '00:00', roles: ['admin'] }),
    rule('r-lost', { name: 'قطعة مفقودة', element: 'inventory', type: 'lost', state: 'new', at: '00:00', show: 'fixed', hours: 72, roles: ['admin'], last_run: '2026-11-08T07:00:00.000Z' })],
  (seed) => {
    const V = seed.vendors[0].id;
    seed.dokan_withdrawals = [{ id: 1, woo_vendor_id: 7, vendor_id: V, amount: 900, status: 'pending', requested_at: '2026-11-05T08:00:00Z', synced_at: '2026-11-05T08:00:00Z' },
      { id: 2, woo_vendor_id: 7, vendor_id: V, amount: 100, status: 'pending', requested_at: '2026-11-08T06:00:00Z', synced_at: '2026-11-08T06:00:00Z' }];
    seed.acc_account_moves = [{ id: 'm1', account: 'كاش', on_date: '2026-11-08', direction: 'withdraw', amount: 300, created_at: '2026-11-08T07:00:00Z', voided_at: null },
      { id: 'm2', account: 'بنك', on_date: '2026-11-08', direction: 'deposit', amount: 300, created_at: '2026-11-08T07:00:00Z', voided_at: null }];
    seed.inv_lots = [{ id: 'l1', reason: 'مرتجع', status: 'مفقود', sku: 'IBT-1', name: 'كوباية', vendor_id: V, ref: 'IB-77', updated_at: '2026-11-08T07:30:00Z' }];
  });
  await cron(s.deps);
  const A = s.db.rows('alerts');
  const wd = A.filter((a: any) => a.rule_id === 'r-wd'); assertEquals(wd.length, 1, 'only the one waiting more than two days');
  const { v: wv, ...wm } = wd[0].meta; assertEquals(wm, { lv: 'important', g: 'vendor', gid: s.db.rows('vendors')[0].id, gname: 'آرت كرافت', sk: 'withdraw_wait', sm: '900 ج.م · مستني من 3 يوم' }); assert(wv && typeof wv.d === 'string', 'the template\'s own variables (meta.v)');
  assert(String(wd[0].body).includes('مستني من 3 يوم'), wd[0].body);
  const neg = A.filter((a: any) => a.rule_id === 'r-neg'); assertEquals(neg.map((a: any) => a.entity_id), ['neg:كاش']); assertEquals(neg[0].meta.lv, 'critical'); assertEquals(Object.keys(neg[0].meta).sort(), ['lv', 'v']);
  const lost = A.find((a: any) => a.rule_id === 'r-lost'); assertEquals(lost.meta.g, 'vendor'); assertEquals(lost.meta.lv, 'critical'); assertEquals(lost.hide_at, '2026-11-11T08:00:00.000Z');
  for (const a of A) assertFalse(/0109/.test(JSON.stringify(a)), 'no phone in an alert');
});

// maker portal v2 phase 3 (docs/superpowers/plans/2026-12-23-maker-portal-v2.md): a request a maker sent from the portal — new since the
// last run, and still pending after P days; the maker's card with the kind; a bank request's note never reaches the alert
Deno.test('makers › طلبات البوابة: a new portal request and one waiting two days carry their maker and the kind — never the bank note', async () => {
  const s = withRules([
    rule('r-pnew', { name: 'طلب جديد من البوابة', element: 'makers', type: 'portal', state: 'new', at: '00:00', roles: ['admin'], last_run: '2026-11-08T07:00:00.000Z' }),
    rule('r-pwait', { name: 'طلب مستني قرار', element: 'makers', type: 'portal', state: 'wait', param: 2, at: '00:00', roles: ['admin'] })],
  (seed) => {
    const V = seed.vendors[0].id;
    seed.portal_requests = [
      { id: 1, vendor_id: V, kind: 'price', summary: 'كوباية — من 100 لـ 120 ج.م', status: 'pending', details: {}, created_at: '2026-11-08T07:30:00Z' },
      { id: 2, vendor_id: V, kind: 'bank', summary: 'حسابي في بنك تاني', status: 'pending', details: { note: 'حسابي في بنك تاني' }, created_at: '2026-11-08T07:40:00Z' },
      { id: 3, vendor_id: V, kind: 'lead', summary: 'مدة التصنيع 12 يوم بدل 7', status: 'pending', details: {}, created_at: '2026-11-04T08:00:00Z' },
      { id: 4, vendor_id: V, kind: 'stock', summary: 'x', status: 'done', details: {}, created_at: '2026-11-08T07:50:00Z' }];
  });
  await cron(s.deps);
  const A = s.db.rows('alerts');
  const nw = A.filter((a: any) => a.rule_id === 'r-pnew'); assertEquals(nw.map((a: any) => a.entity_id).sort(), ['preq:1', 'preq:2'], 'the pending ones since the last run');
  assertEquals(nw[0].meta.g, 'vendor'); assertEquals(nw[0].meta.gname, 'آرت كرافت'); assertEquals(nw[0].entity, 'portal-requests');
  const bank = nw.find((a: any) => a.entity_id === 'preq:2'); assertFalse(JSON.stringify(bank).includes('بنك تاني'), 'the bank note stays out');
  const wt = A.filter((a: any) => a.rule_id === 'r-pwait'); assertEquals(wt.map((a: any) => a.entity_id), ['preqw:3']);
  assert(String(wt[0].meta.sm).includes('مستني من 4 يوم'), wt[0].meta.sm);
});

Deno.test('0162 several elements in one alert: «فردي» writes each part\'s own alerts apart (x1|…); «تقرير» writes one alert per member with every part\'s things in meta.items, renewed on the next run', async () => {
  const both = [{ element: 'accounts', type: 'real', state: 'negative' }];
  const s = withRules([
    rule('r-one', { name: 'الشغل المتأخر', element: 'makers', type: 'accounts', state: 'withdraw_wait', param: 2, at: '00:00', roles: ['admin'], mode: 'single', conds: both }),
    rule('r-rep', { name: 'تقرير المتأخر', element: 'makers', type: 'accounts', state: 'withdraw_wait', param: 2, at: '00:00', roles: ['admin'], mode: 'report', conds: both })],
  (seed) => {
    const V = seed.vendors[0].id;
    seed.dokan_withdrawals = [{ id: 1, woo_vendor_id: 7, vendor_id: V, amount: 900, status: 'pending', requested_at: '2026-11-05T08:00:00Z', synced_at: '2026-11-05T08:00:00Z' }];
    seed.acc_account_moves = [{ id: 'm1', account: 'كاش', on_date: '2026-11-08', direction: 'withdraw', amount: 300, created_at: '2026-11-08T07:00:00Z', voided_at: null }];
  });
  await cron(s.deps);
  const A = s.db.rows('alerts');
  const one = A.filter((a: any) => a.rule_id === 'r-one');
  assert(one.some((a: any) => a.entity_id === 'x1|neg:كاش'), 'the extra part keys its alert x1|');
  assert(one.some((a: any) => !String(a.entity_id).startsWith('x')), 'the rule\'s own part as before');
  const rep = A.filter((a: any) => a.rule_id === 'r-rep');
  assertEquals(rep.length, 1, 'one alert for the admin');
  assertEquals(rep[0].entity_id, 'report'); assertEquals(rep[0].kind, 'rule:report');
  assertEquals(rep[0].meta.report, true); assertEquals(rep[0].meta.n, 2); assertEquals(rep[0].meta.lv, 'critical', 'the highest level of its parts');
  assertEquals(rep[0].meta.items.map((x: any) => x.p).sort(), ['الحسابات › حساب بالسالب', 'المبتكرين › طلب سحب مستني'].sort());
  assert(String(rep[0].title).startsWith('تقرير المتأخر — 2'), rep[0].title);
  for (const a of A) assertFalse(/0109/.test(JSON.stringify(a)), 'no phone in an alert');
});

Deno.test('Safwat 25 Nov — the maker\'s card: a maker\'s late alert carries his late sub-orders\' numbers (the sub-order\'s on the site, else the order\'s), the state key and his counts — never a phone', async () => {
  const s = withRules([rule('r-mk', { name: 'أوردر فرعي متأخر', element: 'makers', type: 'making', state: 'late', at: '00:00', roles: ['admin'] })], (seed) => {
    const V = seed.vendors[0].id;
    const ord = (id: number) => ({ id, number: String(id), customer_name: 'عميل', status: 'جاري التنفيذ', woo_status: 'processing', confirm: 'مؤكد بدون عربون', confirm_at: '2026-10-01T10:00:00Z', placed_at: '2026-10-01T09:00:00Z', created_at: '2026-10-01T09:00:00Z' });
    seed.orders.push(ord(2101), ord(2102));
    seed.sub_orders = (seed.sub_orders || []).concat([{ id: 'sa1', order_id: 2101, vendor_id: V, woo_order_id: 9101, woo_status: 'processing' }]);
    const it = (id: number, order: number, so: string | null, qty = 1) => ({ id, order_id: order, sub_order_id: so, vendor_id: V, name: 'منتج', qty, status: 'جاري التنفيذ', pulled: false, removed: false });
    seed.order_items.push(it(3101, 2101, 'sa1', 2), it(3102, 2101, 'sa1'), it(3103, 2102, null));
  });
  await cron(s.deps);
  const a = s.db.rows('alerts').find((x: any) => x.rule_id === 'r-mk');
  assert(a, 'a late maker alert');
  assertEquals([a.meta.g, a.meta.st, a.meta.sk, a.meta.n, a.meta.pcs], ['vendor', 'late', 'late', 2, 4]);
  assertEquals([...a.meta.nums].sort(), ['2102', '9101'], 'the sub-order\'s number on the site, else the order\'s — one each');
  assertFalse(/0109/.test(JSON.stringify(a)), 'no phone in an alert');
});

Deno.test('Safwat 24 Nov: a line whose sub-order the site closed (shipped / completed), pulled from the hub or «ملغي» is never late — the orders page\'s own rule; an open one still is', async () => {
  const s = withRules([rule('r-subs', { name: 'أوردر فرعي متأخر', element: 'subs', type: 'delay', state: 'late', at: '00:00', roles: ['admin'] })], (seed) => {
    const V = seed.vendors[0].id;
    const ord = (id: number, woo: string) => ({ id, number: String(id), customer_name: 'عميل', status: 'قيد الشحن', woo_status: woo, confirm: 'مؤكد بدون عربون', confirm_at: '2026-10-01T10:00:00Z', placed_at: '2026-10-01T09:00:00Z', created_at: '2026-10-01T09:00:00Z' });
    seed.orders.push(ord(2001, 'processing'), ord(2002, 'processing'), ord(2003, 'processing'), ord(2004, 'processing'));
    seed.sub_orders = (seed.sub_orders || []).concat([{ id: 'so1', order_id: 2001, vendor_id: V, woo_order_id: 9001, woo_status: 'completed' }, { id: 'so2', order_id: 2002, vendor_id: V, woo_order_id: 9002, woo_status: 'processing' },
      { id: 'so3', order_id: 2003, vendor_id: V, woo_order_id: 9003, woo_status: 'processing' }, { id: 'so4', order_id: 2004, vendor_id: V, woo_order_id: 9004, woo_status: 'processing' }]);
    const it = (id: number, order: number, so: string, extra: any = {}) => ({ id, order_id: order, sub_order_id: so, vendor_id: V, name: 'منتج', qty: 1, status: 'جاري التنفيذ', pulled: false, removed: false, ...extra });
    seed.order_items.push(it(3001, 2001, 'so1'), it(3002, 2002, 'so2'), it(3003, 2003, 'so3', { pulled: true }), it(3004, 2004, 'so4', { status: 'ملغي' }));
  });
  await cron(s.deps);
  const ids = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-subs').map((a: any) => String(a.entity_id).split(':')[1]);
  assert(ids.includes('2002'), 'the open sub-order is late: ' + ids.join(','));
  for (const n of ['2001', '2003', '2004']) assertFalse(ids.includes(n), n + ' is closed / pulled / cancelled');
});

// Safwat 28 Nov — «الأعطال» (an event: told even if it is gone) and «مساحة التخزين» (the project's space against the Free plan)
Deno.test('faults and storage (0173): the screen\'s errors, the site\'s sync, a failed job, a failed send and AI call since the last run, one alert each with its count; the space over 80% of the plan; names and counts only', async () => {
  const LAST = '2026-11-08T07:45:00.000Z';
  const s = withRules([
    rule('r-fault', { name: 'وجود عطل', element: 'faults', type: 'fault', state: 'found', at: '00:00', show: 'fixed', hours: 72, roles: ['admin'], last_run: LAST }),
    rule('r-space', { name: 'التخزين امتلأ', element: 'storage', type: 'space', state: 'full', param: 80, at: '00:00', roles: ['admin'] })],
  (seed) => {
    seed.activity_log = [{ id: 1, at: '2026-11-08T07:50:00Z', actor: OPS, action: 'app.crash', entity: 'app', new_value: { kind: 'error' } },
      { id: 2, at: '2026-11-08T07:55:00Z', actor: OPS, action: 'app.crash', entity: 'app', new_value: { kind: 'blank' } },
      { id: 3, at: '2026-11-08T07:00:00Z', actor: CS, action: 'app.crash', entity: 'app', new_value: { kind: 'error' } }]; // before the last run
    seed.woo_sync_log = [{ id: 7, at: '2026-11-08T07:50:00Z', kind: 'cron', direction: 'in', entity: 'orders', result: 'error' }, { id: 8, at: '2026-11-08T07:51:00Z', kind: 'cron', direction: 'in', entity: 'orders', result: 'ok' }];
    seed.cs_messages = [{ id: 'm9', conversation_id: 'c1', delivery: 'failed', created_at: '2026-11-08T07:52:00Z', meta: {} }];
    seed.ai_runs = [{ id: 'a1', status: 'error', created_at: '2026-11-08T07:53:00Z' }, { id: 'a2', status: 'ok', created_at: '2026-11-08T07:53:00Z' }];
  }, {
    dev_cron_health: () => ({ jobs: [{ name: 'woo-sync-orders', runs: 4, failed: 2, last_failed_at: '2026-11-08T07:58:00+00:00', msg: 'x' }, { name: 'old-job', runs: 1, failed: 1, last_failed_at: '2026-11-08T06:50:00+00:00' }], http: { failed: 0 } }),
    storage_usage: () => ({ db_bytes: 450 * 1048576, files_bytes: 100 * 1048576, files: 49 }),
  });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const A = s.db.rows('alerts');
  const F = A.filter((a: any) => a.rule_id === 'r-fault').map((a: any) => a.entity_id).sort();
  assertEquals(F.length, 5, F.join(','));
  assert(F.some((e: string) => e === 'fault:crash:1'), 'the two screen errors since the last run — one alert'); assert(F.some((e: string) => e.startsWith('fault:cron:woo-sync-orders')), 'the job that failed since');
  assertFalse(F.some((e: string) => /old-job/.test(e)), 'a job that failed before the last run is not told again');
  const crash = A.find((a: any) => a.entity_id === 'fault:crash:1'); assert(/2 خطأ على الشاشة عند علي/.test(String(crash.body)), crash.body); assertEquals(crash.meta.lv, 'critical');
  const sp = A.filter((a: any) => a.rule_id === 'r-space'); assertEquals(sp.map((a: any) => a.entity_id), ['storage:db'], 'the database at 90%, the files at 10%');
  assert(/450 ميجا من 500 ميجا \(90%\)/.test(String(sp[0].body)), sp[0].body);
  // saved before 0197 (the elements «الأعطال» / «مساحة التخزين»): read as «الذكاء الاصطناعي › معلومات» — the developer's alerts
  assert(A.every((a: any) => a.kind === 'rule:ai.info' && a.meta.g === 'agent' && a.meta.gid === 'dev'), 'the developer\'s «معلومات»');
  // the limits from the settings (a paid plan): under the bar = the state left → hidden
  await s.db.from('settings').insert({ section: 'system', data: { storage: { db_mb: 8192, files_mb: 102400 } } });
  await cron({ ...s.deps, now: () => '2026-11-09T08:00:00.000Z' });
  assert(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-space').every((a: any) => a.hide_at), 'under 80% of the paid plan: the alert leaves the bell');
});

// the trends from free sources (0175 — Safwat 28 Nov: «في الجرس تنبيهات الترندات بتيجي في المساعدين و نضيفها في التنبهات زي ما السيستم»):
// a batch of new trends since the last run = one «آخر التريندات» alert for the designer and one for the media buyer, by source
Deno.test('«آخر التريندات» (0175 · 0197): the designer\'s alert — the rules saved on the first division (his and the media buyer\'s) each tell a new batch once, its count by source and the first title; the batch\'s id is the alert\'s', async () => {
  const LAST = '2026-11-08T07:45:00.000Z'; const B = '00000000-0000-4000-8000-00000000b175';
  const s = withRules([
    rule('r-tr-d', { name: 'آخر التريندات', element: 'ai', type: 'designer', state: 'trends', at: '00:00', show: 'until_read', hours: 6, roles: ['admin'], last_run: LAST }),
    rule('r-tr-b', { name: 'آخر التريندات', element: 'ai', type: 'buyer', state: 'trends', at: '00:00', show: 'until_read', hours: 6, roles: ['admin'], last_run: LAST })],
  (seed) => {
    seed.mkt_trends = [
      { id: 1, batch: B, title: 'مكرمية حائط', platform: 'google', found_at: '2026-11-08T07:50:00Z' },
      { id: 2, batch: B, title: 'فيديو 1', platform: 'youtube', found_at: '2026-11-08T07:50:00Z' },
      { id: 3, batch: B, title: 'فيديو 2', platform: 'youtube', found_at: '2026-11-08T07:50:00Z' },
      { id: 4, batch: B, title: 'بوست منافس', platform: 'instagram', found_at: '2026-11-08T07:50:00Z' },
      { id: 5, batch: '00000000-0000-4000-8000-00000000b170', title: 'قديم', platform: 'web', found_at: '2026-11-08T07:00:00Z' }]; // before the last run
  });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const A = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-tr-d' || a.rule_id === 'r-tr-b');
  // Safwat 1 Dec: «اخر التريندات للديزاينر» — both rules read «معلومات › آخر التريندات», the designer's (his chat from the alert, his mark)
  assertEquals(A.map((a: any) => [a.rule_id, a.entity, a.entity_id, a.kind, a.meta.g, a.meta.gid]).sort(), [['r-tr-b', 'ai-designer', 'tr:' + B, 'rule:ai.info', 'agent', 'designer'], ['r-tr-d', 'ai-designer', 'tr:' + B, 'rule:ai.info', 'agent', 'designer']]);
  for (const a of A) assert(/4 تريند جديد \(يوتيوب 2 · (بحث جوجل 1 · إنستجرام 1|إنستجرام 1 · بحث جوجل 1)\) — /.test(String(a.body)), a.body);
  await cron({ ...s.deps, now: () => '2026-11-08T08:30:00.000Z' });
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-tr-d').length, 1, 'the same batch is told once');
});

// Safwat 1 Dec (his drawing — docs/superpowers/plans/2026-12-02-ai-alerts.md): «الذكاء الاصطناعي › معلومات» — each state the alert of the
// assistant it belongs to — and «تحديث» through the general manager
const AI_AGENTS = () => [
  { id: 'manager', name: 'المدير العام', icon: 'sliders', perm: 'tickets.view', sees: ['orders', 'tickets'], role: 'أدمن', about: '', intro: '', instructions: 'نظّم الشغل', suggestions: [], access: null, archived_at: null },
  { id: 'designer', name: 'الديزاينر الذكي', icon: 'image', perm: 'marketing.view', sees: [], role: '', about: '', intro: '', instructions: '', suggestions: [], access: null, archived_at: null },
  { id: 'buyer', name: 'الميديا باير الذكي', icon: 'chart', perm: 'marketing.view', sees: [], role: '', about: '', intro: '', instructions: '', suggestions: [], access: null, archived_at: null },
  { id: 'dev', name: 'المبرمج الذكي', icon: 'code', perm: 'marketing.view', sees: [], role: '', about: '', intro: '', instructions: '', suggestions: [], access: null, archived_at: null }];
Deno.test('«معلومات» (0197): each state is its assistant\'s alert — the developer\'s faults, storage, WordPress, API and speed; the media buyer\'s pixel, campaigns and competitors\' ads; the old ids still read', async () => {
  const LAST = '2026-11-08T07:45:00.000Z'; const info = (id: string, state: string, x: any = {}) => rule(id, { name: state, element: 'ai', type: 'info', state, at: '00:00', show: 'until_read', hours: 2, roles: ['admin'], last_run: LAST, ...x });
  const s = withRules([info('r-faults', 'faults', { show: 'fixed', hours: 72 }), info('r-storage', 'storage', { param: 80, show: 'until_state', hours: 0, last_run: null }), info('r-wp', 'wp'), info('r-api', 'api'), info('r-speed', 'speed'),
    info('r-pixel', 'pixel'), info('r-camp', 'campaigns'), info('r-rival', 'rival_ads'),
    rule('r-old', { name: 'مشاكل API', element: 'ai', type: 'dev', state: 'api', at: '00:00', show: 'until_read', hours: 2, roles: ['admin'], last_run: LAST })],
  (seed) => {
    seed.ai_agents = AI_AGENTS();
    seed.woo_sync_log = [{ id: 7, at: '2026-11-08T07:50:00Z', kind: 'cron', direction: 'in', entity: 'orders', result: 'error' }];
    seed.ai_agent_notes = [
      { id: 1, agent: 'dev', kind: 'problem', title: '3 إضافات محتاجة تحديث', body: '', ref: 'dev:wp:plugins', link: null, created_at: '2026-11-08T07:50:00Z' },
      { id: 2, agent: 'dev', kind: 'problem', title: 'مهمة مجدولة فشلت', body: '', ref: 'dev:cron:woo', link: null, created_at: '2026-11-08T07:50:00Z' },
      { id: 3, agent: 'dev', kind: 'alert', title: 'الصفحة الرئيسية بطيئة', body: '', ref: 'dev:speed:home', link: null, created_at: '2026-11-08T07:50:00Z' },
      { id: 4, agent: 'buyer', kind: 'problem', title: 'البيكسل: مفيش Purchase', body: '', ref: 'pixel:purchase', link: null, created_at: '2026-11-08T07:50:00Z' },
      { id: 5, agent: 'buyer', kind: 'report', title: 'ملخص إمبارح', body: '', ref: 'daily:2026-11-07', link: null, created_at: '2026-11-08T07:50:00Z' },
      { id: 6, agent: 'dev', kind: 'problem', title: 'قديم', body: '', ref: 'dev:wp:old', link: null, created_at: '2026-11-08T07:00:00Z' }]; // before the last run
    seed.mkt_suggestions = [{ id: 's1', platform: 'meta', kind: 'stop', campaign_name: 'حملة الشتا', title: 'وقّف الحملة', status: 'pending', created_at: '2026-11-08T07:55:00Z' }];
    seed.mkt_rival_ads = [{ id: 11, page_name: 'Rival Home', title: 'خصم 30%', found_at: '2026-11-08T07:50:00Z' }, { id: 12, page_name: 'Rival Home', title: null, found_at: '2026-11-08T07:52:00Z' },
      { id: 13, page_name: 'Other Shop', title: 'جديدنا', found_at: '2026-11-08T07:53:00Z' }, { id: 9, page_name: 'Rival Home', title: 'قديم', found_at: '2026-11-08T07:00:00Z' }];
  }, { storage_usage: () => ({ db_bytes: 450 * 1048576, files_bytes: 100 * 1048576, files: 49 }), dev_cron_health: () => ({ jobs: [], http: { failed: 0 } }) });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const A = s.db.rows('alerts'); const of = (id: string) => A.filter((a: any) => a.rule_id === id);
  const who = (id: string) => [...new Set(of(id).map((a: any) => a.meta.g + ':' + a.meta.gid))];
  assertEquals(A.filter((a: any) => a.rule_id !== 'r-old').every((a: any) => a.kind === 'rule:ai.info'), true);
  // the developer's
  assertEquals(of('r-faults').map((a: any) => a.entity_id), ['fault:sync:7']); assertEquals(who('r-faults'), ['agent:dev']); assertEquals(of('r-faults')[0].meta.gname, 'المبرمج الذكي'); assertEquals(of('r-faults')[0].meta.lv, 'critical');
  assertEquals(of('r-storage').map((a: any) => a.entity_id), ['storage:db']); assertEquals(who('r-storage'), ['agent:dev']);
  assertEquals(of('r-wp').map((a: any) => a.entity_id), ['note:1']); assertEquals(of('r-api').map((a: any) => a.entity_id), ['note:2']); assertEquals(of('r-speed').map((a: any) => a.entity_id), ['note:3']);
  assertEquals([who('r-wp'), who('r-api'), who('r-speed')].flat(), ['agent:dev', 'agent:dev', 'agent:dev']); assertEquals(of('r-wp')[0].entity, 'ai-dev');
  // a rule saved on the first division («المبرمج › مشاكل API») reads the same notes
  assertEquals(of('r-old').map((a: any) => [a.entity_id, a.kind]), [['note:2', 'rule:ai.info']]);
  // the media buyer's
  assertEquals(of('r-pixel').map((a: any) => a.entity_id), ['note:4']); assertEquals(who('r-pixel'), ['agent:buyer']);
  assertEquals(of('r-camp').map((a: any) => a.entity_id).sort(), ['note:5', 'sg:s1']); assertEquals(who('r-camp'), ['agent:buyer']);
  const rv = of('r-rival'); assertEquals(rv.map((a: any) => a.entity_id).sort(), ['rad:11:2026-11-08', 'rad:13:2026-11-08']); assertEquals(who('r-rival'), ['agent:buyer']); assertEquals(rv[0].entity, 'ai-buyer');
  const home = rv.find((a: any) => a.entity_id === 'rad:11:2026-11-08'); assert(/^إعلانين جداد عند «Rival Home» — خصم 30%$/.test(String(home.body)), home.body); assertEquals(home.meta.n, 2);
  assert(/^إعلان جديد عند «Other Shop» — جديدنا$/.test(String(rv.find((a: any) => a.entity_id === 'rad:13:2026-11-08').body)));
  // the same things are told once
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-rival' || a.rule_id === 'r-pixel' || a.rule_id === 'r-faults').length, 4);
});
Deno.test('«إعلانات المنافسين» with no ad stored (before 0191 the table is not there — the read answers nothing the same way): the rule tells nothing and breaks nothing', async () => {
  const s = withRules([rule('r-rival', { name: 'إعلانات المنافسين', element: 'ai', type: 'info', state: 'rival_ads', at: '00:00', show: 'until_read', hours: 2, roles: ['admin'], last_run: '2026-11-08T07:45:00.000Z' })], (seed) => { seed.ai_agents = AI_AGENTS(); });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body)); assertEquals(r.body.notif.failed, 0); assertEquals(s.db.rows('alerts').length, 0);
});
Deno.test('«تحديث» (0197): a rule, a skill or an assistant added, edited or archived since the last look is the general manager\'s note, and his rule\'s alert on the next tick; the first look says nothing', async () => {
  const LAST = '2026-11-08T07:45:00.000Z'; const upd = (id: string, state: string) => rule(id, { name: state, element: 'ai', type: 'update', state, at: '00:00', show: 'until_read', hours: 2, roles: ['admin'], last_run: LAST });
  const seed: any = SEED();
  seed.notif_sections = [{ id: SEC_MAIN, parent_id: null, name: 'مساعدين الذكاء الاصطناعي', sort: 0 }, { id: SEC_SUB, parent_id: SEC_MAIN, name: 'المدير العام', sort: 0 }];
  seed.notif_rules = [upd('r-rule-add', 'rule_add'), upd('r-agent-edit', 'agent_edit'), upd('r-skill-del', 'skill_delete'), upd('r-agent-del', 'agent_delete')]; seed.alerts = []; seed.alert_reads = [];
  seed.ai_agents = AI_AGENTS(); seed.ai_agent_notes = []; seed.sync_state = [];
  seed.ai_agent_kb = [{ id: 1, kind: 'rules', section: 'البراند', title: 'اللهجة مصري', body: 'نص القاعدة', agents: [], def_key: null, sort: 1 }, { id: 2, kind: 'skills', section: 'المحتوى', title: 'كتابة كابشن', body: 'خطوات', agents: ['designer'], def_key: null, sort: 1 }];
  seed.settings.push({ section: 'ai', data: {} });
  const s = setup({ seed }); let nid = 100; const rpc = s.deps.db.rpc.bind(s.deps.db);
  (s.deps.db as any).rpc = (name: string, a: any) => {
    if (name === 'ai_agent_note_add') { const row = { id: ++nid, agent: a.p_agent, kind: a.p_kind, title: a.p_title, body: a.p_body, ref: a.p_ref, link: a.p_link, created_at: clock };
      return s.db.from('ai_agent_notes').insert(row).then(() => ({ data: row.id, error: null })); }
    if (name === 'ai_agent_note_clear' || name === 'ai_agent_bankless') return Promise.resolve({ data: 0, error: null });
    return rpc(name, a);
  };
  let clock = NOW; const at = (t: string) => { clock = t; return cron({ ...s.deps, now: () => t }); };
  const upds = () => s.db.rows('ai_agent_notes').filter((n: any) => String(n.ref).startsWith('upd:'));
  // the first look: the snapshot is kept, nothing is said
  const r1 = await at(NOW); assertEquals(r1.res.status, 200, JSON.stringify(r1.body)); assertEquals(r1.body.ai, { changes: 0, notes: 0 });
  const snap = s.db.rows('sync_state').find((x: any) => x.key === 'ai_snapshot'); assert(snap && snap.value.v === 1 && snap.value.agents.manager, 'the snapshot'); assertEquals(upds().length, 0);
  assertFalse(JSON.stringify(snap.value).includes('نص القاعدة'), 'never a rule\'s text'); assertFalse(JSON.stringify(snap.value).includes('نظّم الشغل'), 'never an assistant\'s instructions');
  // the admin adds a written rule, puts another skill in the place of his own one (the list is saved whole: the old title is gone, a
  // new one came), edits one assistant and archives another
  await s.db.from('ai_agent_kb').insert({ id: 3, kind: 'rules', section: 'البراند', title: 'مفيش إيموجي', body: 'x', agents: ['designer'], def_key: null, sort: 2 });
  await s.db.from('ai_agent_kb').update({ title: 'تحليل حملة', body: 'خطوات تانية' }).eq('id', 2);
  await s.db.from('ai_agents').update({ instructions: 'تعليمات جديدة' }).eq('id', 'manager'); await s.db.from('ai_agents').update({ archived_at: '2026-11-08T08:05:00Z' }).eq('id', 'buyer');
  const r2 = await at('2026-11-08T08:15:00.000Z'); assertEquals(r2.body.ai, { changes: 5, notes: 5 });
  const N = upds(); assertEquals(N.map((n: any) => String(n.ref).split(':').slice(0, 3).join(':')).sort(), ['upd:agent:delete', 'upd:agent:edit', 'upd:rule:add', 'upd:skill:add', 'upd:skill:delete']);
  assert(N.every((n: any) => n.agent === 'manager' && n.kind === 'update' && n.link === null));
  assertEquals(N.find((n: any) => /^upd:rule:add:/.test(n.ref)).title, 'قاعدة جديدة: مفيش إيموجي'); assert(/للمساعد: الديزاينر الذكي/.test(N.find((n: any) => /^upd:rule:add:/.test(n.ref)).body));
  assertEquals(N.find((n: any) => /^upd:agent:edit:/.test(n.ref)).title, 'مساعد اتعدّل: المدير العام'); assert(/التعليمات/.test(N.find((n: any) => /^upd:agent:edit:/.test(n.ref)).body)); assertFalse(/تعليمات جديدة/.test(JSON.stringify(N)), 'what changed by its word, never its text');
  assertEquals(N.find((n: any) => /^upd:agent:delete:/.test(n.ref)).title, 'مساعد اتأرشف: الميديا باير الذكي'); assertEquals(N.find((n: any) => /^upd:skill:delete:/.test(n.ref)).title, 'سكيل اتمسح: كتابة كابشن');
  assertEquals(s.db.rows('alerts').length, 0, 'the notes written this tick are the next tick\'s alerts');
  // the next tick: each rule of «تحديث» tells its own note — the general manager's alert
  const r3 = await at('2026-11-08T08:30:00.000Z'); assertEquals(r3.body.ai, { changes: 0, notes: 0 }, 'nothing changed since');
  const A = s.db.rows('alerts'); const by = (id: string) => A.filter((a: any) => a.rule_id === id);
  assertEquals([by('r-rule-add').length, by('r-agent-edit').length, by('r-skill-del').length, by('r-agent-del').length], [1, 1, 1, 1]);
  assert(A.every((a: any) => a.kind === 'rule:ai.update' && a.user_id === ADMIN && a.meta.g === 'agent' && a.meta.gid === 'manager' && a.meta.gname === 'المدير العام' && a.entity === 'ai-manager' && /^note:\d+$/.test(a.entity_id)));
  assertEquals(by('r-rule-add')[0].body, 'قاعدة جديدة: مفيش إيموجي'); assertEquals(by('r-rule-add')[0].meta.lv, 'info');
  assertEquals(A.length, 4, 'a change no rule asks for («إضافة سكيل» here) is the manager\'s note only');
  await at('2026-11-08T08:45:00.000Z'); assertEquals(s.db.rows('alerts').length, 4, 'each change is told once'); assertEquals(upds().length, 5);
});

// usage plan decision 21 (24 Dec): a round reads what several of its looks ask the same way once — its memory rows in one request, the
// team / roles / settings once (the rules engine is handed them), each assistant's notes once for all its rules, the auto-reply's change
// log and channels once, the engine's rows since the last run once, the conversations waiting once, the assistants once — and keeps the
// team's and the auto-reply's looks again only when they changed
Deno.test('decision 21: one read a tick of what several looks ask the same way; the team / auto-reply looks kept only when changed', async () => {
  // 08:15 Cairo: after the night's backup hours and before the developer's daily check (each reads its own rows)
  const LAST = '2026-11-08T06:00:00.000Z';
  const R = (id: string, element: string, type: string, state: string) => rule(id, { name: state, element, type, state, instant: true, at: '00:00', show: 'until_read', hours: 2, roles: ['admin'], last_run: LAST });
  const seed: any = SEED();
  seed.notif_sections = [{ id: SEC_MAIN, parent_id: null, name: 'كله', sort: 0 }, { id: SEC_SUB, parent_id: SEC_MAIN, name: 'فرعي', sort: 0 }];
  seed.notif_rules = [R('u1', 'ai', 'update', 'rule_add'), R('u2', 'ai', 'update', 'rule_edit'), R('u3', 'ai', 'update', 'agent_edit'), R('u4', 'ai', 'update', 'post_publish'),
    R('i1', 'ai', 'info', 'wp'), R('i2', 'ai', 'info', 'speed'), R('a1', 'autoreply', 'update', 'item_add'), R('a2', 'autoreply', 'update', 'item_edit'), R('a3', 'autoreply', 'update', 'live_on'),
    R('s1', 'autoreply', 'sending', 'failed'), R('s2', 'autoreply', 'sending', 'handoff'), R('s3', 'autoreply', 'sending', 'ext'), R('m1', 'messages', 'customers', 'waiting'), R('m2', 'messages', 'vendors', 'waiting')];
  seed.alerts = []; seed.alert_reads = []; seed.ai_agents = AI_AGENTS(); seed.ai_agent_notes = []; seed.sync_state = [{ key: 'ar_learn', value: { at: '2026-11-07T06:00:00.000Z' } }]; seed.ar_items = []; seed.ar_runs = []; // the weekly learn batch ran yesterday (0318 — its own window reads once a week, not this tick's)
  seed.cs_channels = [{ id: 'wa1', name: 'واتساب 1', audience: 'customers' }]; seed.cs_conversations = [];
  seed.settings.push({ section: 'ai', data: {} }, { section: 'ar', data: { live: false } });
  const s = setup({ seed }); const rpc = s.deps.db.rpc.bind(s.deps.db);
  (s.deps.db as any).rpc = (name: string, a: any) => (name === 'ai_agent_note_add' || name === 'ai_agent_note_clear' || name === 'ai_agent_bankless' ? Promise.resolve({ data: 0, error: null }) : rpc(name, a));
  const tick = async (t: string) => { const from = s.db.calls.length; const r = await cron({ ...s.deps, now: () => t }); assertEquals(r.res.status, 200, JSON.stringify(r.body)); return s.db.calls.slice(from); };
  const sel = (C: any[], table: string, f: (c: any) => boolean = () => true) => C.filter((c: any) => c.table === table && c.op === 'select' && f(c));
  const has = (c: any, kind: string, col?: string) => (c.filters ?? []).some((x: any) => x[0] === kind && (col === undefined || x[1] === col));
  const C = await tick('2026-11-08T06:15:00.000Z');
  // the memory rows: one request for the round's own keys — none of them asked again one by one
  const mem = sel(C, 'sync_state', (c) => has(c, 'in', 'key')); assertEquals(mem.length, 1); assert(mem[0].filters.find((x: any) => x[0] === 'in')[2].includes('notify_held'));
  const one = sel(C, 'sync_state', (c) => has(c, 'eq', 'key')).map((c: any) => c.filters.find((x: any) => x[0] === 'eq' && x[1] === 'key')[2]);
  assertEquals(one, ['ar_changes'], 'only the auto-reply\'s log, read once by its three rules after its look wrote it');
  // the team, the roles and the settings: the round's own read (and the team's look its own columns) — the rules engine reads none
  assertEquals([sel(C, 'roles').length, sel(C, 'profiles').length], [1, 2]);
  assertEquals(sel(C, 'settings').length, 3, 'the round\'s · the assistants\' (ai, store) · the auto-reply\'s look (ar)');
  // each assistant's notes once for all its rules: the general manager's four «تحديث» and the developer's two «معلومات»
  assertEquals(sel(C, 'ai_agent_notes', (c) => has(c, 'gte', 'created_at')).map((c: any) => c.filters.find((x: any) => x[0] === 'eq' && x[1] === 'agent')[2]).sort(), ['dev', 'manager']);
  // the auto-reply's sending rules: the channels' names once and the engine's rows since the last run once
  // PW-001: the welcome message's own cap asks the auto-reply's runs of today a second time (autoSentToday) — one read more, nothing else
  assertEquals([sel(C, 'cs_channels', (c) => c.columns === 'id, name, audience').length, sel(C, 'ar_runs').length], [1, 2]);
  // the conversations waiting for us: the «الرسايل» rules once, the round's assistants once
  assertEquals(sel(C, 'cs_conversations', (c) => (c.filters ?? []).some((x: any) => x[0] === 'eq' && x[1] === 'status' && x[2] === 'مستنية ردنا')).length, 2);
  assertEquals(sel(C, 'ai_agents').length, 2, 'the round\'s one read (its rules, the teams, the ready actions, the changes) and the rules engine\'s');
  const kept = (L: any[]) => L.filter((c: any) => c.table === 'sync_state' && c.op === 'upsert').flatMap((c: any) => c.rows.map((r: any) => r.key)).sort();
  assertEquals(kept(C), ['ai_snapshot', 'ar_snapshot', 'notify', 'team_snapshot'], 'the first looks are kept');
  // 15 minutes later nothing changed: the team's and the auto-reply's looks are not written again (the assistants' carries its time)
  assertEquals(kept(await tick('2026-11-08T06:30:00.000Z')), ['ai_snapshot', 'notify']);
  // the team changed: its look is kept again
  await s.db.from('profiles').update({ name: 'سارة محمد' }).eq('id', CS);
  assertEquals(kept(await tick('2026-11-08T06:45:00.000Z')), ['ai_snapshot', 'notify', 'team_changes', 'team_snapshot']);
});

// Safwat 2 Dec (his second drawing — docs/superpowers/plans/2026-12-02-ai-alerts-2.md): «تحديث › نشر / تعديل / حذف بوست» through the
// general manager (the media buyer's old «نشر بوست» reads as «نشر بوست» now) and «معلومات › أداء المنشورات» the media buyer's daily digest
Deno.test('posts (0202): a post published, edited or deleted since the last look is the general manager\'s note and his rules\' alert on the next tick; the old «نشر بوست» reads the same; «أداء المنشورات» once a day by the media buyer', async () => {
  const LAST = '2026-11-08T07:45:00.000Z'; const R = (id: string, type: string, state: string, x: any = {}) => rule(id, { name: state, element: 'ai', type, state, at: '00:00', show: 'until_read', hours: 2, roles: ['admin'], last_run: LAST, ...x });
  const seed: any = SEED();
  seed.notif_sections = [{ id: SEC_MAIN, parent_id: null, name: 'مساعدين الذكاء الاصطناعي', sort: 0 }, { id: SEC_SUB, parent_id: SEC_MAIN, name: 'المدير العام', sort: 0 }];
  seed.notif_rules = [R('r-pub', 'update', 'post_publish'), R('r-ed', 'update', 'post_edit'), R('r-del', 'update', 'post_delete'), R('r-old', 'buyer', 'post'), R('r-perf', 'info', 'posts')];
  seed.alerts = []; seed.alert_reads = []; seed.ai_agents = AI_AGENTS(); seed.ai_agent_notes = []; seed.sync_state = []; seed.ai_agent_kb = []; seed.settings.push({ section: 'ai', data: {} });
  const P = (id: number, x: any) => ({ id, campaign_id: null, piece: null, kind: 'بوست', name: 'بوست ' + id, caption: 'كابشن سري', caption_orig: '', tags: '', images: [], platform: 'فيسبوك', day: '2026-11-08', time: '10:00', how: 'publish',
    status: 'مجدول', was_live: false, src: 'system', published_at: null, deleted_at: null, created_at: '2026-11-07T10:00:00Z', updated_at: '2026-11-07T10:00:00Z', views: 0, reach: 0, likes: 0, comments: 0, shares: 0, eng: 0, attempts: 0, ...x });
  seed.mkt_posts = [P(1, {}), P(2, { status: 'اتنشر', published_at: '2026-11-07T11:00:00Z', views: 1200, reach: 1000, eng: 50 }), P(3, { status: 'اتنشر', published_at: '2026-11-07T12:00:00Z', views: 300, reach: 0, likes: 6, comments: 2, shares: 2 })];
  const s = setup({ seed }); let nid = 100; const rpc = s.deps.db.rpc.bind(s.deps.db);
  (s.deps.db as any).rpc = (name: string, a: any) => {
    if (name === 'ai_agent_note_add') { const row = { id: ++nid, agent: a.p_agent, kind: a.p_kind, title: a.p_title, body: a.p_body, ref: a.p_ref, link: a.p_link, created_at: clock };
      return s.db.from('ai_agent_notes').insert(row).then(() => ({ data: row.id, error: null })); }
    if (name === 'ai_agent_note_clear' || name === 'ai_agent_bankless') return Promise.resolve({ data: 0, error: null });
    return rpc(name, a);
  };
  let clock = NOW; const at = (t: string) => { clock = t; return cron({ ...s.deps, now: () => t }); };
  // the first look: the snapshot keeps the posts (never the caption); the digest tells the two posts of the week
  const r1 = await at(NOW); assertEquals(r1.res.status, 200, JSON.stringify(r1.body)); assertEquals(r1.body.ai, { changes: 0, notes: 0 });
  const snap = s.db.rows('sync_state').find((x: any) => x.key === 'ai_snapshot'); assertEquals(Object.keys(snap.value.posts).sort(), ['1', '2', '3']); assertFalse(JSON.stringify(snap.value).includes('كابشن سري'));
  const perf = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-perf');
  assertEquals(perf.map((a: any) => [a.entity_id, a.entity, a.meta.g, a.meta.gid]), [['posts:2026-11-08', 'marketing-publog', 'agent', 'buyer']]);
  assertEquals(perf[0].body, 'منشورين آخر 7 أيام · 1,500 مشاهدة · 60 تفاعل · نسبة التفاعل 4.6%');
  // one is published, one edited, one deleted
  await s.db.from('mkt_posts').update({ status: 'اتنشر', published_at: '2026-11-08T08:05:00Z', updated_at: '2026-11-08T08:05:00Z' }).eq('id', 1);
  await s.db.from('mkt_posts').update({ caption: 'كابشن تاني', updated_at: '2026-11-08T08:06:00Z' }).eq('id', 2);
  await s.db.from('mkt_posts').update({ status: 'اتحذف', deleted_at: '2026-11-08T08:07:00Z', updated_at: '2026-11-08T08:07:00Z' }).eq('id', 3);
  const r2 = await at('2026-11-08T08:15:00.000Z'); assertEquals(r2.body.ai, { changes: 3, notes: 3 });
  const N = s.db.rows('ai_agent_notes').filter((n: any) => String(n.ref).startsWith('upd:post:'));
  assertEquals(N.map((n: any) => String(n.ref).split(':').slice(0, 3).join(':')).sort(), ['upd:post:delete', 'upd:post:edit', 'upd:post:publish']);
  assert(N.every((n: any) => n.agent === 'manager' && n.link === 'marketing-publog')); assertFalse(JSON.stringify(N).includes('كابشن'));
  // the next tick: each rule its note — the old «نشر بوست» (ai.buyer.post) reads as «تحديث › نشر بوست»
  await at('2026-11-08T08:30:00.000Z');
  const A = s.db.rows('alerts'); const by = (id: string) => A.filter((a: any) => a.rule_id === id);
  assertEquals([by('r-pub').length, by('r-old').length, by('r-ed').length, by('r-del').length, by('r-perf').length], [1, 1, 1, 1, 1], 'the digest once a day');
  assertEquals(by('r-old')[0].kind, 'rule:ai.update'); assertEquals(by('r-pub')[0].body, 'اتنشر بوست «بوست 1» على فيسبوك');
  assert(['r-pub', 'r-ed', 'r-del'].every((id) => by(id)[0].meta.gid === 'manager' && by(id)[0].entity === 'marketing-publog'));
});

Deno.test('0178 «حالة المتابعة» (Safwat 29 Nov): a label put on a maker since the last run → the maker\'s card «بواسطة ‹العضو›»; «any» takes every label, a key its own; a cleared label and an older one are no alert; the note never in the alert', async () => {
  const LAST = '2026-11-08T07:45:00.000Z';
  const s = withRules([
    rule('r-any', { name: 'حالة متابعة', element: 'makers', type: 'label', state: 'any', at: '00:00', show: 'fixed', hours: 24, roles: ['admin'], last_run: LAST }),
    rule('r-dep', { name: 'عربون على مبتكر', element: 'makers', type: 'label', state: 'deposit', at: '00:00', show: 'fixed', hours: 24, roles: ['admin'], last_run: LAST })],
  (seed) => {
    const V = seed.vendors[0].id;
    seed.vendor_labels = [{ id: 'deposit', name: 'عربون', sort: 2 }, { id: 'late', name: 'عنده تأخير', sort: 1 }];
    seed.activity_log = [{ id: 11, at: '2026-11-08T07:50:00Z', actor: OPS, action: 'vendor.label', entity: 'vendor', entity_id: V, new_value: 'deposit' },
      { id: 12, at: '2026-11-08T07:52:00Z', actor: OPS, action: 'vendor.label', entity: 'vendor', entity_id: V, new_value: '' }, // cleared: no alert
      { id: 13, at: '2026-11-08T07:00:00Z', actor: OPS, action: 'vendor.label', entity: 'vendor', entity_id: V, new_value: 'late' }]; // before the last run
  });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const A = s.db.rows('alerts');
  const any = A.filter((a: any) => a.rule_id === 'r-any'); const dep = A.filter((a: any) => a.rule_id === 'r-dep');
  assertEquals([any.length, dep.length], [1, 1], 'one label since the last run, for both rules');
  assertEquals(any.map((a: any) => a.entity_id), ['vlabel:11']);
  const { v: _v, ...m } = any[0].meta;
  assertEquals([m.g, m.gid, m.gname, m.sm], ['vendor', s.db.rows('vendors')[0].id, 'آرت كرافت', 'بواسطة ' + s.db.rows('profiles').find((p: any) => p.id === OPS).name]);
  assert(String(any[0].body).includes('عربون'), any[0].body);
  for (const a of A) assertFalse(/01[0125]\d{8}/.test(JSON.stringify(a)), 'no phone in an alert');
});

// 22 Dec (2026-12-22-campaign-safety.md decision 7): a campaign that stopped by itself is told with why, once a run of it; one a member
// paused, or a stop from before the last run, is not
Deno.test('faults: a campaign that stopped by itself — its reason in words, once however its figures move, again when it stops after a new start; a member\'s own pause is none', async () => {
  const LAST = '2026-11-08T07:45:00.000Z'; const K = (n: number) => '00000000-0000-4000-8000-0000000ca00' + n; const at = '2026-11-08T07:50:00.000Z';
  const s = withRules([rule('r-fault', { name: 'وجود عطل', element: 'faults', type: 'fault', state: 'found', at: '00:00', show: 'fixed', hours: 72, roles: ['admin'], last_run: LAST })], (seed) => {
    seed.cs_campaigns = [
      { id: K(1), name: 'عرض الشتا', channel: 'wa6', body: 'x', status: 'متوقفة', stats: { sent: 22, stopped: 'stops' }, run_from: '2026-11-08T06:00:00.000Z', updated_at: at },
      { id: K(2), name: 'بإيد حد', channel: 'wa6', body: 'x', status: 'متوقفة', stats: { sent: 5 }, run_from: '2026-11-08T06:00:00.000Z', updated_at: at },
      { id: K(3), name: 'من زمان', channel: 'wa6', body: 'x', status: 'متوقفة', stats: { stopped: 'streak' }, run_from: '2026-11-01T06:00:00.000Z', updated_at: '2026-11-01T07:00:00.000Z' }];
  }, { dev_cron_health: () => ({ jobs: [], http: { failed: 0 } }) });
  const E = (await faultsSince(s.db as any, { members: [], roles: [], settings: {} } as any, LAST, Date.parse(NOW))).filter((e) => e.id.startsWith('fault:campaign:'));
  assertEquals(E.map((e) => [e.id, e.name, e.entity]), [['fault:campaign:' + K(1) + ':2026-11-08T06:00:00', 'الحملات', 'cs-campaigns']]);
  assert(/حملة «عرض الشتا» وقفت لوحدها: اللي كتبوا «إيقاف» عدّوا النسبة المسموحة/.test(String(E[0].line)), String(E[0].line));
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const told = () => s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-fault' && String(a.entity_id).startsWith('fault:campaign:')).length;
  const one = told(); assert(one > 0);
  await s.db.from('cs_campaigns').update({ stats: { sent: 22, read: 9, stopped: 'stops' }, updated_at: '2026-11-08T08:05:00.000Z' }).eq('id', K(1)); await cron(s.deps); assertEquals(told(), one, 'a receipt after the stop tells nothing new');
});

// 1 Dec: Bosta is its own fault — a rejected key (woo-sync: reason bad_key) names Bosta and where the key goes, never «مزامنة الموقع»;
// its cron runs every 5 minutes, so each kind is told once a day
Deno.test('faults: Bosta\'s own — the key rejected, an edit refused and one it could not check, each told once a day; the site\'s sync counts none of them', async () => {
  const LAST = '2026-11-08T07:45:00.000Z';
  const bosta = (id: number, at: string, action: string, detail: unknown) => ({ id, at, kind: 'push', direction: 'out', entity: 'order', action, result: 'error', detail });
  const s = withRules([rule('r-fault', { name: 'وجود عطل', element: 'faults', type: 'fault', state: 'found', at: '00:00', show: 'fixed', hours: 72, roles: ['admin'], last_run: LAST })], (seed) => {
    seed.woo_sync_log = [
      bosta(21, '2026-11-08T07:50:00Z', 'bosta_cod', { updated: 0, refused: 0, kept: 1, ids: [611, 612], reason: 'bad_key' }),
      bosta(22, '2026-11-08T07:55:00Z', 'bosta_cod', { updated: 0, refused: 0, kept: 1, ids: [611], reason: 'bad_key' }),
      bosta(23, '2026-11-08T07:56:00Z', 'bosta_cod', { updated: 0, refused: 2, kept: 0, ids: [621, 623] }),
      bosta(24, '2026-11-08T07:57:00Z', 'bosta_send', { sent: 0, already: 0, failed: 1, ids: [640] }),
      bosta(25, '2026-11-08T07:58:00Z', 'bosta_cod', { updated: 0, refused: 0, kept: 1, ids: [631], reason: 'unverified' }),
      // decision 35 in the shipping plan: stops the pull gave up (by shipments, never by run) and Bosta silent (no refusal)
      bosta(28, '2026-11-08T07:58:10Z', 'bosta_terminate', { stopped: 0, refused: 2, unreachable: 1, ids: [691, 692, 693], gave_up: [691, 693], refusals: [{ id: 691, status: 400, code: '1234' }], by: 'auto', reason: 'stop_refused' }),
      bosta(29, '2026-11-08T07:58:20Z', 'bosta_terminate', { stopped: 0, refused: 0, unreachable: 1, ids: [692], gave_up: [692], by: 'auto', reason: 'stop_refused' }),
      { id: 30, at: '2026-11-08T07:58:30Z', kind: 'sync', direction: 'in', entity: 'order', action: 'bosta_track', result: 'error', detail: { reason: 'unreachable' } },
      { id: 26, at: '2026-11-08T07:59:00Z', kind: 'push', direction: 'out', entity: 'order', action: 'bosta_cod', result: 'ok', detail: { updated: 1, refused: 0, kept: 0, ids: [650] } },
      { id: 27, at: '2026-11-08T07:59:30Z', kind: 'cron', direction: 'in', entity: 'orders', action: 'sync', result: 'error', detail: { error: 'HTTP 502' } }];
  }, { dev_cron_health: () => ({ jobs: [], http: { failed: 0 } }) });
  const E = await faultsSince(s.db as any, { members: [], roles: [], settings: {} } as any, LAST, Date.parse(NOW));
  const B = E.filter((e) => e.id.startsWith('fault:bosta:'));
  assertEquals(B.map((e) => [e.id, e.name, e.n, e.entity]), [
    ['fault:bosta:bad_key:2026-11-08', 'بوسطة', 2, 'settings-integrations'], ['fault:bosta:unverified:2026-11-08', 'بوسطة', 1, 'orders'],
    ['fault:bosta:stop:2026-11-08', 'بوسطة', 3, 'orders'], ['fault:bosta:unreachable:2026-11-08', 'بوسطة', 1, 'orders'], ['fault:bosta:refused:2026-11-08', 'بوسطة', 2, 'orders']]);
  assert(/بوسطة رفضت مفتاح الربط/.test(String(B[0].line)) && /الربط بالمنصات › بوسطة/.test(String(B[0].line)), String(B[0].line));
  assert(/ماقدرش يتأكد من المفتاح/.test(String(B[1].line)));
  assert(/ماقبلتش إلغاء 3 شحنة/.test(String(B[2].line)) && /لوحة بوسطة/.test(String(B[2].line)), String(B[2].line));
  assert(/ماردّتش على السيستم 1 مرة/.test(String(B[3].line)), String(B[3].line)); assert(/رفضت طلبات من السيستم 2 مرة/.test(String(B[4].line)));
  assertFalse(JSON.stringify(E).includes('691'), 'no order number in the stop fault either');
  const site = E.find((e) => e.id.startsWith('fault:sync:'))!;
  assertEquals([site.id, site.n], ['fault:sync:27', 1], 'the site\'s own failure only');
  assertFalse(JSON.stringify(E).includes('611'), 'no order number in a fault');
  // through the engine: told to the admin, and the next runs of the same day (the cron's hourly retry) tell nothing new
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const told = () => s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-fault' && String(a.entity_id).startsWith('fault:bosta:')).map((a: any) => a.entity_id).sort();
  assertEquals(told(), ['fault:bosta:bad_key:2026-11-08', 'fault:bosta:refused:2026-11-08', 'fault:bosta:stop:2026-11-08', 'fault:bosta:unreachable:2026-11-08', 'fault:bosta:unverified:2026-11-08']);
  const key = s.db.rows('alerts').find((a: any) => a.entity_id === 'fault:bosta:bad_key:2026-11-08');
  assert(/بوسطة رفضت مفتاح الربط/.test(String(key.body) + String(key.title)), JSON.stringify([key.title, key.body])); assertEquals(key.meta.lv, 'critical');
  await s.db.from('woo_sync_log').insert(bosta(31, '2026-11-08T08:55:00Z', 'bosta_cod', { updated: 0, refused: 0, kept: 1, ids: [611], reason: 'bad_key' }));
  await cron(s.deps);
  assertEquals(told().length, 5, 'the same day\'s rejection is one alert');
});

// Safwat 6 Dec — the developer's alerts reviewed: the scheduler that could not start its jobs («job startup timeout», 0235) is the
// database's, told once for the hour and only once it held BUSY_MIN minutes; a job's own error is still its own fault
Deno.test('faults: the database too busy for the scheduler is one fault (a one-minute blip none); a job\'s own error stays its own', async () => {
  const LAST = '2026-11-08T07:45:00.000Z';
  const health = (minutes: number) => ({ jobs: [
      { name: 'cs-comments-pull', runs: 60, failed: minutes, last_failed_at: '2026-11-08T07:58:00Z', msg: 'job startup timeout', startup: minutes, last_real_at: null, real_msg: null },
      { name: 'cs-comments-expire', runs: 4, failed: 2, last_failed_at: '2026-11-08T07:58:00Z', msg: 'job startup timeout', startup: 1, last_real_at: '2026-11-08T07:50:00Z', real_msg: 'ERROR: canceling statement due to statement timeout' }],
    http: { failed: 0 }, busy: { n: minutes * 4, minutes, first: '2026-11-08T07:40:00Z', last: '2026-11-08T07:58:00Z' } });
  const of = async (minutes: number) => {
    const s = withRules([], () => {}, { dev_cron_health: () => health(minutes) });
    return (await faultsSince(s.db as any, { members: [], roles: [], settings: {} } as any, LAST, Date.parse(NOW))).filter((e) => e.id.startsWith('fault:cron:'));
  };
  const out = await of(19);
  assertEquals(out.map((e) => [e.id, e.n]), [['fault:cron:busy:2026-11-08T07', 19], ['fault:cron:cs-comments-expire:2026-11-08T07:50', 1]]);
  assert(/قاعدة البيانات كانت مشغولة 19 دقيقة/.test(String(out[0].line)), String(out[0].line));
  assertEquals((await of(1)).map((e) => e.id), ['fault:cron:cs-comments-expire:2026-11-08T07:50'], 'a one-minute blip is no fault');
  // Safwat 12 Dec: the jobs are read on the first run of an hour only — a run inside the same hour does not ask
  let asked = 0;
  const s = withRules([], () => {}, { dev_cron_health: () => { asked += 1; return health(19); } });
  const mid = await faultsSince(s.db as any, { members: [], roles: [], settings: {} } as any, '2026-11-08T08:00:00.000Z', Date.parse('2026-11-08T08:15:00.000Z'));
  assertEquals([asked, mid.filter((e) => e.id.startsWith('fault:cron:')).length], [0, 0]);
  // runs that were missed (the database busy): the window reaches back to the last run's hour — 07:45 → 10:05 asks 4 hours (07:00–)
  let hours = 0;
  const g = withRules([], () => {}, { dev_cron_health: (a: any) => { hours = a.p_hours; return health(0); } });
  await faultsSince(g.db as any, { members: [], roles: [], settings: {} } as any, LAST, Date.parse('2026-11-08T10:05:00.000Z'));
  assertEquals(hours, 4);
});

// docs/superpowers/plans/2026-11-30-wa-orders.md decision 5: a QR number on the bridge (WhatsApp 2 — the orders' number wa3 is gone, 0215) down 10 minutes — unlinked, banned
// or its phone — or a bridge silent 16 minutes (its server stopped — WA_SILENT_MS, a beat every 5 minutes since 0242) is a fault once an outage; the admin's own «فصل الرقم» is none
Deno.test('faults: a QR WhatsApp number down for 10 minutes or a silent bridge, once an outage; the admin\'s unlink and a short drop are none', async () => {
  const now = Date.parse(NOW); const ago = (m: number) => new Date(now - m * 60000).toISOString();
  const chans = [{ id: 'wa1', name: 'واتساب 1', kind: 'meta' }, { id: 'wa2', name: 'واتساب 2 · المبتكرين', kind: 'qr' }];
  const down = waFaults([{ channel: 'wa2', status: 'offline', updated_at: ago(1), down_since: ago(20) }], chans, now);
  assertEquals(down.map((e) => e.id), ['fault:wa:wa2:' + ago(20).slice(0, 16)]);
  assert(/«واتساب 2 · المبتكرين» فاصل من 20 دقيقة — افتح واتساب على الموبايل/.test(String(down[0].line)), down[0].line); assertEquals(down[0].entity, 'cs-channels');
  assert(/امسح الـ QR تاني/.test(String(waFaults([{ channel: 'wa2', status: 'qr', updated_at: ago(1), down_since: ago(30) }], chans, now)[0].line)), 'unlinked: scan again');
  assertEquals(waFaults([{ channel: 'wa2', status: 'offline', updated_at: ago(1), down_since: ago(4) }], chans, now), [], 'a short drop (Baileys reconnects)');
  assertEquals(waFaults([{ channel: 'wa2', status: 'logged_out', updated_at: ago(1), down_since: ago(30), logout_at: ago(31) }], chans, now), [], 'the admin unlinked it (cs-wa\'s own mark)');
  assertEquals(waFaults([{ channel: 'wa2', status: 'logged_out', updated_at: ago(1), down_since: ago(30), logout_at: ago(300) }], chans, now).length, 1, 'an old unlink hides no later outage');
  assertEquals(waFaults([{ channel: 'wa2', status: 'connected', updated_at: ago(12), down_since: null }], chans, now), [], 'a beat every 5 minutes (0242): 12 minutes is two beats late, not silent');
  const silent = waFaults([{ channel: 'wa2', status: 'connected', updated_at: ago(20), down_since: null }], chans, now);
  assertEquals(silent.map((e) => e.id), ['fault:wa:wa2:silent:' + ago(20).slice(0, 16)]); assert(/السيرفر/.test(String(silent[0].line)));
  assertEquals(waFaults([{ channel: 'wa1', status: 'offline', updated_at: ago(60), down_since: ago(60) }], chans, now), [], 'WhatsApp 1 on Meta is not the bridge\'s');
  assertEquals(waFaults([{ channel: 'wa2', status: 'connected', updated_at: ago(2), down_since: null }], chans, now), [], 'linked and talking');
  // through the engine: the faults rule tells it once
  const LAST = '2026-11-08T07:45:00.000Z';
  const s = withRules([rule('r-fault', { name: 'وجود عطل', element: 'faults', type: 'fault', state: 'found', at: '00:00', show: 'fixed', hours: 72, roles: ['admin'], last_run: LAST })], (seed) => {
    seed.cs_channels = chans; seed.cs_wa_state = [{ channel: 'wa2', status: 'offline', updated_at: ago(1), down_since: ago(20) }, { channel: 'wa1', status: 'offline', updated_at: ago(500), down_since: ago(500) }];
    // the security review (30 Nov): a member can write an activity row; a forged «cs.wa.logout» never hides the fault
    seed.activity_log = [{ id: 91, at: ago(21), actor: OPS, action: 'cs.wa.logout', entity: 'cs_channel', entity_id: 'wa2', new_value: null }];
  }, { dev_cron_health: () => ({ jobs: [], http: { failed: 0 } }) });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const F = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-fault').map((a: any) => a.entity_id);
  assertEquals(F, ['fault:wa:wa2:' + ago(20).slice(0, 16)]);
  await cron({ ...s.deps, now: () => new Date(now + 15 * 60000).toISOString() });
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-fault').length, 1, 'the same outage is told once');
});

// Safwat 1 Dec [#13, #14] (docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 3 — 0194): «لحظي» — the rule runs on every tick, at
// any hour; a state's thing is told the tick it enters the state and renewed only by the repeat's gap since its own last alert
Deno.test('«لحظي»: an instant rule writes before any time of day while «في ميعاد 9:00» waits; a thing in the state is told once, not again every tick, and renewed after the repeat\'s gap; one that left the state and is back is told at once', async () => {
  const s = withRules([rule('r-at', { name: 'في ميعاد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'] }),
    rule('r-now', { name: 'لحظي', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'], instant: true, at: '09:00' })]);
  const of = (id: string) => s.db.rows('alerts').filter((a: any) => a.rule_id === id);
  // 03:00 in Cairo: before 9:00 — only the instant rule writes
  await cron({ ...s.deps, now: () => '2026-11-08T01:00:00.000Z' });
  assertEquals([of('r-at').length, of('r-now').length], [0, 1]);
  assertEquals(of('r-now')[0].entity_id, 'o:1002');
  // the next ticks: the same thing in the same state — nothing new (the repeat is 24 hours)
  await cron({ ...s.deps, now: () => '2026-11-08T01:15:00.000Z' }); await cron({ ...s.deps, now: () => '2026-11-08T07:00:00.000Z' });
  assertEquals([of('r-at').length, of('r-now').length], [1, 1], 'the timed rule wrote at 9:00; the instant one did not write twice');
  // a new thing enters the state: told on the next tick, the old one untouched
  await s.db.from('orders').update({ confirm: 'غير مؤكد' }).eq('id', 1001);
  await cron({ ...s.deps, now: () => '2026-11-08T07:15:00.000Z' });
  assertEquals(of('r-now').map((a: any) => a.entity_id).sort(), ['o:1001', 'o:1002']);
  assertEquals(of('r-now').filter((a: any) => a.hide_at).length, 0);
  // 24 hours after its own alert: renewed (the old row leaves the bell), the other one — 6 hours younger — waits for its own gap
  await cron({ ...s.deps, now: () => '2026-11-09T01:00:00.000Z' });
  const live = of('r-now').filter((a: any) => !a.hide_at);
  assertEquals([of('r-now').length, live.length], [3, 2]);
  assertEquals(live.find((a: any) => a.entity_id === 'o:1002').at, '2026-11-09T01:00:00.000Z'); assertEquals(live.find((a: any) => a.entity_id === 'o:1001').at, '2026-11-08T07:15:00.000Z');
  // it leaves the state (hidden by «حتى تغيير الوضع») and comes back an hour later: told at once, whatever the gap
  await s.db.from('orders').update({ confirm: 'مؤكد بعربون' }).eq('id', 1002);
  await cron({ ...s.deps, now: () => '2026-11-09T01:15:00.000Z' });
  assertEquals(of('r-now').filter((a: any) => a.entity_id === 'o:1002' && !a.hide_at).length, 0);
  await s.db.from('orders').update({ confirm: 'غير مؤكد' }).eq('id', 1002);
  await cron({ ...s.deps, now: () => '2026-11-09T02:15:00.000Z' });
  assertEquals(of('r-now').filter((a: any) => a.entity_id === 'o:1002' && !a.hide_at).map((a: any) => a.at), ['2026-11-09T02:15:00.000Z']);
});

// Safwat 2 Dec — «المفروض اي اوردر يتحول من غير مؤكد لمؤكد بعربون او مؤكد بدون عربون تعتبر اوردرات مؤكدة جديدة و بناء عليه المفروض تسمع
// في التنبيهات بتاعة متابعة المبتكرين في مؤكدة». The rule read the activity log's «order.confirm» row — which names no order (the page
// writes its text only) and which a member writes — so it never raised anything; it reads the orders' own status log now.
Deno.test('Safwat 2 Dec: an order moved into «مؤكد بعربون» / «مؤكد بدون عربون» is a newly confirmed order for each of its makers — from the orders\' status log, not the activity log; one moved back in the same window, a move between the two confirmed words, an old imported order and a deleted one raise nothing', async () => {
  const V2 = '00000000-0000-4000-8000-0000000000b2';
  const s = withRules([rule('r-conf', { name: 'أوردر مؤكد جديد للمبتكر', element: 'makers', type: 'making', state: 'confirmed', roles: ['admin'], instant: true, show: 'until_read', hours: 24, last_run: '2026-11-08T07:45:00.000Z' })], (seed) => {
    const V = seed.vendors[0].id; seed.vendors.push({ id: V2, woo_vendor_id: 8, name: 'خشب وفن', phone: '01088888888', status: 'active' });
    const ord = (id: number, confirm: string, x: any = {}) => ({ id, number: String(id), customer_name: 'عميل', status: 'جاري التنفيذ', woo_status: 'processing', confirm, confirm_at: '2026-11-08', placed_at: '2026-11-07T09:00:00Z', created_at: '2026-11-07T09:00:00Z', ...x });
    seed.orders.push(ord(2201, 'مؤكد بعربون'), ord(2202, 'مؤكد بدون عربون'), ord(2203, 'في انتظار الرد'), ord(2204, 'مؤكد بدون عربون'), ord(2205, 'مؤكد بعربون', { placed_at: '2026-05-01T09:00:00Z' }), ord(2206, 'مؤكد بعربون', { deleted_at: '2026-11-08T07:55:00Z' }));
    seed.sub_orders = (seed.sub_orders || []).concat([{ id: 'sc1', order_id: 2202, vendor_id: V2, woo_order_id: 9202, woo_status: 'processing' }]);
    const it = (id: number, order: number, vendor: string, x: any = {}) => ({ id, order_id: order, sub_order_id: null, vendor_id: vendor, name: 'منتج', qty: 1, status: 'مؤكد', pulled: false, removed: false, ...x });
    seed.order_items.push(it(3201, 2201, V, { qty: 2 }), it(3202, 2202, V), it(3203, 2202, V2, { sub_order_id: 'sc1', qty: 3 }), it(3204, 2202, V2, { sub_order_id: 'sc1', status: 'ملغي' }), it(3205, 2203, V), it(3206, 2204, V), it(3207, 2205, V), it(3208, 2206, V));
    const ev = (id: number, order: number, was: string, now: string, at: string, x: any = {}) => ({ id, at, order_id: order, item_id: null, actor: ADMIN, source: 'user', kind: 'confirm', old_value: was, new_value: now, ...x });
    seed.order_events = [
      ev(1, 2201, 'غير مؤكد', 'مؤكد بعربون', '2026-11-08T07:50:00Z'),                       // newly confirmed
      ev(2, 2202, 'في انتظار الرد', 'مؤكد بدون عربون', '2026-11-08T07:51:00Z'),              // newly confirmed — two makers
      ev(3, 2203, 'غير مؤكد', 'مؤكد بعربون', '2026-11-08T07:52:00Z'), ev(4, 2203, 'مؤكد بعربون', 'في انتظار الرد', '2026-11-08T07:53:00Z'), // … and back: nothing
      ev(5, 2204, 'مؤكد بعربون', 'مؤكد بدون عربون', '2026-11-08T07:54:00Z'),                  // it was confirmed already
      ev(6, 2205, 'غير مؤكد', 'مؤكد بعربون', '2026-11-08T07:55:00Z'),                        // an order imported from before the system
      ev(7, 2206, 'غير مؤكد', 'مؤكد بعربون', '2026-11-08T07:56:00Z'),                        // deleted since
      ev(8, 2201, 'غير مؤكد', 'مؤكد بعربون', '2026-11-08T06:00:00Z'),                        // before the rule's last look
      ev(9, 2204, 'غير مؤكد', 'مؤكد', '2026-11-08T07:57:00Z', { kind: 'item_status', item_id: 3206 })]; // 0204: his product moved into «مؤكد» — «مؤكد جديد» too
    // the activity log says nothing useful: the page's row names no order — and a member's own row must not raise an alert
    seed.activity_log = [{ id: 71, at: '2026-11-08T07:58:00Z', actor: CS, action: 'order.confirm', entity: null, entity_id: null, new_value: 'IB-2203 · مؤكد بعربون' },
      { id: 72, at: '2026-11-08T07:58:30Z', actor: CS, action: 'order.confirm', entity: 'orders', entity_id: '2204', new_value: 'IB-2204 · مؤكد بعربون' }];
  });
  await cron(s.deps);
  const A = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-conf');
  const got = A.map((a: any) => [a.meta.name ?? a.meta.gn ?? '', a.meta.pcs, [...(a.meta.nums || [])].join(',')].join(' | ')).sort();
  // 0204 (Safwat 2 Dec — «شيل من نوع تنبيه حالة التصنيع "اوردرات مؤكدة جديدة"»): the rule saved on «حالة التصنيع › أوردرات مؤكدة جديدة»
  // reads as «الأوردرات الفرعية › مؤكد جديد» — the order confirmed, or a maker's product moved into «مؤكد»; one alert a maker and order
  assertEquals(A.length, 4, JSON.stringify(A.map((a: any) => [a.entity_id, a.title])));
  assertEquals(A.map((a: any) => String(a.entity_id)).sort(), ['mks:confirmed:2201:' + VENDOR, 'mks:confirmed:2202:' + VENDOR, 'mks:confirmed:2202:' + V2, 'mks:confirmed:2204:' + VENDOR].sort());
  assert(A.every((a: any) => a.kind === 'rule:makers.subs'));
  const of = (id: string) => A.find((a: any) => String(a.entity_id) === id);
  assertEquals([of('mks:confirmed:2201:' + VENDOR).meta.g, of('mks:confirmed:2201:' + VENDOR).meta.pcs, [...of('mks:confirmed:2201:' + VENDOR).meta.nums]], ['vendor', 2, ['2201']]);
  assertEquals([of('mks:confirmed:2202:' + V2).meta.pcs, [...of('mks:confirmed:2202:' + V2).meta.nums]], [3, ['9202']], 'his live pieces (the cancelled product apart) and his sub-order\'s number on the site');
  assertEquals([...of('mks:confirmed:2202:' + VENDOR).meta.nums], ['2202'], 'no sub-order of his own: the order\'s number');
  assert(/منتج بقى «مؤكد» في أوردر IB-2204/.test(String(of('mks:confirmed:2204:' + VENDOR).body)), of('mks:confirmed:2204:' + VENDOR).body);
  assert(got.length === 4); for (const a of A) assertFalse(/0109|0108/.test(JSON.stringify(a)), 'no phone in an alert');
  // the next tick: the same events are behind the rule's last look — nothing is told twice
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-conf').length, 4);
});

// Safwat 21 Dec (docs/superpowers/plans/2026-12-21-sub-status-alerts.md): «المبتكرين › الأوردرات الفرعية» — a state for every product
// status the system has, from the products' own status log («كل حالات الأوردرات الفرعية» is gone)
Deno.test('«الأوردرات الفرعية» (0278): a maker\'s product moved into a status tells its maker — a rule for each status, one alert a maker and order; a move undone or no longer so says nothing', async () => {
  const LAST = '2026-11-08T07:45:00.000Z'; const R = (id: string, state: string) => rule(id, { name: state, element: 'makers', type: 'subs', state, roles: ['admin'], instant: true, show: 'until_read', hours: 24, last_run: LAST });
  const s = withRules([R('r-ip', 'قيد التنفيذ'), R('r-ready', 'جاهز للشحن من المبتكر للعميل')], (seed) => {
    const V = seed.vendors[0].id;
    seed.orders.push({ id: 2301, number: '2301', customer_name: 'عميل', status: 'جاري التنفيذ', woo_status: 'processing', confirm: 'مؤكد بعربون', confirm_at: '2026-11-08', placed_at: '2026-11-07T09:00:00Z', created_at: '2026-11-07T09:00:00Z' });
    const it = (id: number, status: string) => ({ id, order_id: 2301, sub_order_id: null, vendor_id: V, name: 'منتج', qty: 1, status, pulled: false, removed: false });
    seed.order_items.push(it(3301, 'قيد التنفيذ'), it(3302, 'قيد التنفيذ'), it(3303, 'جاهز للشحن من المبتكر للعميل'), it(3304, 'مؤكد'));
    const ev = (id: number, item: number, was: string, now: string, at: string) => ({ id, at, order_id: 2301, item_id: item, actor: ADMIN, source: 'user', kind: 'item_status', old_value: was, new_value: now });
    seed.order_events = [ev(11, 3301, 'مؤكد', 'قيد التنفيذ', '2026-11-08T07:50:00Z'), ev(12, 3302, 'مؤكد', 'قيد التنفيذ', '2026-11-08T07:51:00Z'),
      ev(13, 3303, 'قيد التنفيذ', 'جاهز للشحن من المبتكر للعميل', '2026-11-08T07:52:00Z'),
      ev(14, 3304, 'مؤكد', 'قيد التنفيذ', '2026-11-08T07:53:00Z'), ev(15, 3304, 'قيد التنفيذ', 'مؤكد', '2026-11-08T07:54:00Z')]; // undone in the window
  });
  await cron(s.deps);
  const A = (id: string) => s.db.rows('alerts').filter((a: any) => a.rule_id === id);
  assertEquals(A('r-ip').length, 1); assert(/2 منتجات بقى «قيد التنفيذ» في أوردر IB-2301/.test(String(A('r-ip')[0].body)), A('r-ip')[0].body); assertEquals(A('r-ip')[0].meta.pcs, 2);
  assertEquals(A('r-ready').length, 1); assert(/منتج بقى «جاهز للشحن من المبتكر للعميل» في أوردر IB-2301/.test(String(A('r-ready')[0].body)), A('r-ready')[0].body);
  assertEquals(A('r-ready')[0].meta.g, 'vendor');
});

// 0278: «أوردرات ملغية» moved out of «حالة التصنيع» — a cancelled product is the sub-orders' «ملغي» (a cancelled order cancels its lines,
// and each line's own log row is what the engine reads)
Deno.test('«ملغي» for a maker from the products\' log: each maker of a cancelled order\'s lines, and a product cancelled alone tells its maker only', async () => {
  const V2 = '00000000-0000-4000-8000-0000000000b2';
  const s = withRules([rule('r-can', { name: 'منتج ملغي للمبتكر', element: 'makers', type: 'subs', state: 'ملغي', roles: ['admin'], instant: true, show: 'until_read', hours: 24, last_run: '2026-11-08T07:45:00.000Z' })], (seed) => {
    const V = seed.vendors[0].id; seed.vendors.push({ id: V2, woo_vendor_id: 8, name: 'خشب وفن', phone: '01088888888', status: 'active' });
    const ord = (id: number, status: string) => ({ id, number: String(id), customer_name: 'عميل', status, woo_status: 'processing', confirm: 'مؤكد بعربون', placed_at: '2026-11-07T09:00:00Z', created_at: '2026-11-07T09:00:00Z' });
    seed.orders.push(ord(2301, 'ملغي'), ord(2302, 'جاري التنفيذ'));
    const it = (id: number, order: number, vendor: string, status: string) => ({ id, order_id: order, sub_order_id: null, vendor_id: vendor, name: 'منتج', qty: 1, status, pulled: false, removed: false });
    seed.order_items.push(it(3301, 2301, V, 'ملغي'), it(3302, 2301, V2, 'ملغي'), it(3303, 2302, V, 'قيد التنفيذ'), it(3304, 2302, V2, 'ملغي'));
    const ev = (id: number, order: number, kind: string, item: number | null, was: string, now: string) => ({ id, at: '2026-11-08T07:50:00Z', order_id: order, item_id: item, actor: ADMIN, source: 'user', kind, old_value: was, new_value: now });
    seed.order_events = [ev(11, 2301, 'status', null, 'جاري التنفيذ', 'ملغي'), ev(12, 2301, 'item_status', 3301, 'قيد التنفيذ', 'ملغي'), ev(13, 2301, 'item_status', 3302, 'مؤكد', 'ملغي'),
      ev(14, 2302, 'item_status', 3304, 'مؤكد', 'ملغي'), ev(15, 2302, 'item_status', 3303, 'مؤكد', 'قيد التنفيذ')];
  });
  await cron(s.deps);
  const A = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-can');
  // 2301 (the whole order): its two makers; 2302: the maker of the cancelled product only — the other's product moved on, it was not cancelled
  assertEquals(A.map((a: any) => String(a.entity_id)).sort(), ['mks:ملغي:12:' + VENDOR, 'mks:ملغي:13:' + V2, 'mks:ملغي:14:' + V2].sort());
  assertEquals(A.find((a: any) => String(a.entity_id) === 'mks:ملغي:14:' + V2).meta.nums.join(','), '2302');
});

// Safwat 2 Dec — «أعضاء الفريق › تحديث»: «ناقص في الوضع اضافة عضو و حذف عضو و تعديل عضو و وقف عضو و تنشيط عضو»; and «شيل تقييم
// العملاء من التقارير و التنبيهات» (docs/superpowers/plans/2026-12-02-reports-catalogue.md)
Deno.test('Safwat 2 Dec — a member added, edited, suspended, activated or deleted reaches its rule from the engine\'s own look at the team (the first look says nothing, nothing twice); a rule on «تقييم العملاء» is not run', async () => {
  const KINDS = ['member_add', 'member_delete', 'member_edit', 'member_suspend', 'member_activate'];
  const NEW = '00000000-0000-4000-8000-0000000000c9';
  const rules = KINDS.map((st) => rule('r-' + st, { name: st, element: 'team', type: 'update', state: st, roles: ['admin'], instant: true, show: 'until_read', hours: 24, last_run: '2026-11-08T07:45:00.000Z' }));
  rules.push(rule('r-rate', { name: 'تقييم عميل واطي', element: 'messages', type: 'ratings', state: 'low', roles: ['admin'], instant: true, show: 'until_read', hours: 24, last_run: '2026-11-08T07:45:00.000Z' }));
  const s = withRules(rules);
  const of = (st: string) => s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-' + st);
  await cron(s.deps); // the first look: it is kept, and says nothing
  assertEquals(s.db.rows('alerts').length, 0, JSON.stringify(s.db.rows('alerts').map((a: any) => a.title)));
  const snap = s.db.rows('sync_state').find((x: any) => x.key === 'team_snapshot');
  assert(snap, 'the look is kept'); assertFalse(/0100000000|x\.test/.test(JSON.stringify(snap.value)), 'a name, a status and a fingerprint — no phone, no e-mail');
  // the team changes: one added, one edited, one suspended, one activated, one deleted
  await s.db.from('profiles').insert({ id: NEW, name: 'ريم', email: 'reem@x.test', phone: '01000000009', role_id: 'cs', status: 'active' });
  await s.db.from('profiles').update({ title: 'مشرف تشغيل' }).eq('id', OPS);
  await s.db.from('profiles').update({ status: 'suspended' }).eq('id', CS);
  await s.db.from('profiles').update({ status: 'active' }).eq('id', VF);
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals(KINDS.map((k) => of(k).length), [1, 0, 1, 1, 1], JSON.stringify(s.db.rows('alerts').map((a: any) => [a.rule_id, a.title])));
  assertEquals(of('member_add')[0].meta.g, 'member'); assert(/ريم/.test(JSON.stringify(of('member_add')[0])), 'the member by his name');
  assert(/علي/.test(JSON.stringify(of('member_edit')[0]))); assert(/سارة/.test(JSON.stringify(of('member_suspend')[0]))); assert(/نور/.test(JSON.stringify(of('member_activate')[0])));
  for (const a of s.db.rows('alerts')) assertFalse(/0100000000|x\.test/.test(JSON.stringify(a)), 'no phone and no e-mail in an alert');
  // the next tick: the member is deleted — and nothing of the tick before is told again
  s.db.drop('profiles', NEW);
  await cron({ ...s.deps, now: () => '2026-11-08T08:30:00.000Z' });
  assertEquals(KINDS.map((k) => of(k).length), [1, 1, 1, 1, 1]);
  assert(/ريم/.test(JSON.stringify(of('member_delete')[0])), 'the deleted member by the name he had');
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-rate').length, 0, 'a rule on a type taken out of the system is not run');
});

Deno.test('«لحظي» on an event: told on the first tick after it happens at any hour — «في ميعاد» keeps it for its time; a report with a fixed time ignores «لحظي»', async () => {
  const s = withRules([rule('r-ev', { name: 'أوردر جديد', element: 'orders', type: 'update', state: 'new', roles: ['admin'], instant: true, show: 'until_read', hours: 2, last_run: '2026-11-07T22:00:00.000Z' }),
    rule('r-ev-at', { name: 'أوردر جديد الصبح', element: 'orders', type: 'update', state: 'new', roles: ['admin'], show: 'until_read', hours: 2, last_run: '2026-11-07T22:00:00.000Z' }),
    rule('r-sum', { name: 'ملخص اليوم', element: 'daily', type: 'summary', state: 'day', roles: ['admin'], instant: true, at: '21:00', show: 'until_read', hours: 2 })],
  (seed) => { seed.orders.push({ id: 1009, number: '1009', customer_name: 'ليلى', status: 'جاري التنفيذ', confirm: 'غير مؤكد', placed_at: '2026-11-07T23:30:00Z', created_at: '2026-11-07T23:30:00Z' }); });
  await cron({ ...s.deps, now: () => '2026-11-08T00:00:00.000Z' }); // 02:00 in Cairo
  const of = (id: string) => s.db.rows('alerts').filter((a: any) => a.rule_id === id);
  assertEquals([of('r-ev').length, of('r-ev-at').length, of('r-sum').length], [1, 0, 0], 'the instant event at 2 a.m.; the timed one and the summary wait');
});

Deno.test('the quiet hours (Safwat 1 Dec): the bell\'s row is written at once, the e-mail waits — the first tick after 9:00 sends it once with what was written since; nothing is sent twice', async () => {
  const s = withRules([rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'], channels: ['bell', 'email'], instant: true })],
    (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; });
  // 02:00 in Cairo on Sunday: inside «من 11:00 م إلى 9:00 ص»
  const q = await cron({ ...s.deps, now: () => '2026-11-08T00:00:00.000Z' });
  assertEquals(s.db.rows('alerts').length, 1, 'the bell shows at once');
  assertEquals(s.mails.length, 0, 'no e-mail in the quiet hours');
  assertEquals(q.body.notif.held, 1);
  assertEquals(s.db.row('sync_state', 'notify_held', 'key').value, { since: '2026-11-08T00:00:00.000Z' });
  // still quiet at 08:45: nothing new to hold, the wait's start stays
  await cron({ ...s.deps, now: () => '2026-11-08T06:45:00.000Z' });
  assertEquals(s.mails.length, 0); assertEquals(s.db.row('sync_state', 'notify_held', 'key').value, { since: '2026-11-08T00:00:00.000Z' });
  // 09:00: the quiet hours ended — the alert held is sent, once
  await cron({ ...s.deps, now: () => '2026-11-08T07:00:00.000Z' });
  assertEquals(s.mails.map((m: any) => m.body.to[0]), ['admin@x.test']); assert(/IB-1002/.test(s.mails[0].body.subject), s.mails[0].body.subject);
  assertEquals(s.db.row('sync_state', 'notify_held', 'key').value, {});
  await cron({ ...s.deps, now: () => '2026-11-08T07:15:00.000Z' });
  assertEquals(s.mails.length, 1, 'not sent again');
  // the quiet hours switched off (Safwat 21 Dec — settings «notif».quiet.on): the same 02:00 tick sends at once, nothing is held
  const off = withRules([rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'], channels: ['bell', 'email'], instant: true })],
    (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; seed.settings[0].data.quiet = { days: 'الجمعة', hours: 'من 11:00 م إلى 9:00 ص', on: false }; });
  const r = await cron({ ...off.deps, now: () => '2026-11-08T00:00:00.000Z' });
  assertEquals([off.mails.length, r.body.notif.held ?? 0], [1, 0], 'the switch off: the e-mail goes at 02:00');
  // Friday is a rest day whole: an alert at noon waits for Saturday 9:00
  const f = withRules([rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'], channels: ['bell', 'email'], instant: true })],
    (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; });
  await cron({ ...f.deps, now: () => '2026-11-13T10:00:00.000Z' }); // Friday 12:00 in Cairo
  assertEquals([f.db.rows('alerts').length, f.mails.length], [1, 0]);
  await cron({ ...f.deps, now: () => '2026-11-14T07:00:00.000Z' }); // Saturday 09:00
  assertEquals(f.mails.length, 1);
  // an alert that left the bell while it waited is not sent
  const g = withRules([rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'], channels: ['bell', 'email'], instant: true })],
    (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; });
  await cron({ ...g.deps, now: () => '2026-11-08T00:00:00.000Z' });
  await g.db.from('orders').update({ confirm: 'مؤكد بعربون' }).eq('id', 1002);
  await cron({ ...g.deps, now: () => '2026-11-08T00:15:00.000Z' }); // hidden: the order was confirmed
  await cron({ ...g.deps, now: () => '2026-11-08T07:00:00.000Z' });
  assertEquals(g.mails.length, 0, 'nothing to say about an order already confirmed');
});

// ---------------------------------------------------------------- the alert's own maker (0213 — «المبتكرين» في المستلم, Safwat 3 Dec)
// «المقصود بيها المبتكر صاحب الحدث مش كل المبتكرين» · «عمرها ما تتبعتلو علي الجرس … بتروح بس للقنوات المتاحة عند المستلمين»
const WA2 = { id: 'wa2', name: 'واتساب 2 — المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected' };
const mkWait = (seed: any) => { seed.dokan_withdrawals = [{ id: 1, woo_vendor_id: 7, vendor_id: seed.vendors[0].id, amount: 900, status: 'pending', requested_at: '2026-11-05T08:00:00Z', synced_at: '2026-11-05T08:00:00Z' }]; };
const mkRule = (x: any = {}) => rule('r-mk', { name: 'طلب سحب مستني', element: 'makers', type: 'accounts', state: 'withdraw_wait', param: 2, at: '00:00', roles: [], makers: true, channels: ['bell', 'whatsapp'], ...x });
const mkSetup = (x: any = {}, more: (seed: any) => void = () => {}) => withRules([mkRule(x)], (seed) => { seed.settings[0].data.channels = { email: false, whatsapp: true }; seed.cs_channels = [{ ...WA2 }]; mkWait(seed); more(seed); });

Deno.test('0213 «المبتكرين»: the alert\'s own maker gets his message on WhatsApp 2 — queued on his conversation (made by his phone) for the bridge; never the bell, never a customer\'s data; once a run', async () => {
  const s = mkSetup();
  const d = await call(s.deps, { action: 'tick', dry: true }); assertEquals(d.body.ext, 1, 'the dry tick counts his message');
  assertEquals(s.db.rows('notif_ext_out').length, 0, 'a dry tick writes nothing');
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-mk').length, 0, 'no bell: the rule has no role, and the maker never has one');
  const out = s.db.rows('notif_ext_out');
  assertEquals(out.map((x: any) => [x.rule_id, x.vendor_id, x.ch, x.result]), [['r-mk', VENDOR, 'whatsapp', 'queued']]);
  assert(out[0].sent_at, 'claimed when sent');
  const conv = s.db.rows('cs_conversations');
  assertEquals(conv.map((c: any) => [c.channel, c.seg, c.platform, c.vendor_id, c.external_id, c.status]), [['wa2', 'vendors', 'whatsapp', VENDOR, '01099999999', 'مستنية العميل']]);
  const msg = s.db.rows('cs_messages');
  assertEquals(msg.map((m: any) => [m.conversation_id, m.kind, m.delivery, m.author, m.meta.notif]), [[conv[0].id, 'auto', 'queued', null, 'r-mk']]);
  assertEquals(msg[0].text, 'أهلًا آرت كرافت\nطلب سحب مستني · 900 ج.م · مستني من 3 يوم');
  assertFalse(/منى|هدى|0109/.test(JSON.stringify(out) + msg[0].text), 'no customer, no phone');
  assertEquals([s.graph.length, s.mails.length], [0, 0], 'WhatsApp 2 is the bridge\'s — no Meta call, no e-mail');
  assertEquals(r.body.notif.planned, 1);
  assertEquals(r.body.notif.outside, { queued: 1, sent: 0, failed: 0, no_contact: 0, not_linked: 0, off: 0, stale: 0, capped: 0, opted_out: 0 });
  // the same day: the rule ran already — nothing again
  await cron({ ...s.deps, now: () => '2026-11-08T09:00:00.000Z' });
  assertEquals([s.db.rows('notif_ext_out').length, s.db.rows('cs_messages').length], [1, 1]);
  // the rule with a role too: the team's bell as before, the maker on his WhatsApp
  const t = mkSetup({ roles: ['admin'] });
  await cron(t.deps);
  assertEquals(t.db.rows('alerts').filter((a: any) => a.rule_id === 'r-mk').map((a: any) => a.user_id), [ADMIN]);
  assertEquals(t.db.rows('cs_messages').length, 1);
});

Deno.test('0213 «المبتكرين»: closed channels plan nothing — WhatsApp 2 not linked, the makers off, «تقرير»; the team\'s WhatsApp switch is not his; e-mail goes to his address; his closed conversation opens again', async () => {
  // «انا اقدر اختار كده كده الواتساب»: the team's WhatsApp switch waits on Meta's API — his number is WhatsApp 2, linked = open
  const sw = mkSetup({}, (seed) => { seed.settings[0].data.channels = { email: false, whatsapp: false }; });
  await cron(sw.deps);
  assertEquals(sw.db.rows('cs_messages').length, 1, 'the team\'s WhatsApp switch off: his message still goes on WhatsApp 2');
  for (const [label, more, x] of [
    ['WhatsApp 2 not linked', (seed: any) => { seed.cs_channels[0].status = 'disconnected'; }, {}],
    ['no WhatsApp 2 row', (seed: any) => { seed.cs_channels = []; }, {}],
    ['the makers off', () => {}, { makers: false, roles: ['admin'] }],
    ['«تقرير»', () => {}, { mode: 'report', roles: ['admin'] }],
  ] as [string, (seed: any) => void, any][]) {
    const s = mkSetup(x, more);
    const r = await cron(s.deps); assertEquals(r.res.status, 200, label);
    assertEquals([s.db.rows('notif_ext_out').length, s.db.rows('cs_messages').length], [0, 0], label);
  }
  // e-mail: his own address, his message — the switch on, the rule naming it
  const e = mkSetup({ channels: ['bell', 'email'] }, (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; seed.vendors[0].email = 'maker@x.test'; });
  await cron(e.deps);
  assertEquals(e.mails.map((m: any) => [m.body.to[0], m.body.subject]), [['maker@x.test', 'طلب سحب مستني']]);
  assertEquals(e.db.rows('notif_ext_out').map((x: any) => [x.ch, x.result]), [['email', 'sent']]);
  // no e-mail on his record: no contact — nothing sent, counted
  const n = mkSetup({ channels: ['bell', 'email'] }, (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; });
  const nr = await cron(n.deps);
  assertEquals([n.mails.length, n.db.rows('notif_ext_out')[0].result, nr.body.notif.outside.no_contact], [0, 'no_contact', 1]);
  // his conversation on WhatsApp 2 was closed («اتحلت»): it opens again and takes the message (the bridge skips a closed one)
  const c = mkSetup({}, (seed) => { seed.cs_conversations = [{ id: '00000000-0000-4000-8000-0000000000c9', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: seed.vendors[0].id, external_id: '01099999999', status: 'اتحلت', tags: [], unread: 0, updated_at: '2026-11-01T00:00:00Z' }]; });
  await cron(c.deps);
  assertEquals(c.db.rows('cs_conversations').map((x: any) => [x.id, x.status]), [['00000000-0000-4000-8000-0000000000c9', 'مستنية العميل']]);
  assertEquals(c.db.rows('cs_messages').map((m: any) => m.conversation_id), ['00000000-0000-4000-8000-0000000000c9']);
  // a maker with no phone and no conversation: no contact
  const p = mkSetup({}, (seed) => { seed.vendors[0].phone = null; });
  await cron(p.deps);
  assertEquals([p.db.rows('notif_ext_out')[0].result, p.db.rows('cs_messages').length, p.db.rows('cs_conversations').length], ['no_contact', 0, 0]);
  // Safwat 21 Dec: two maker rows on one phone — the number's thread is the other's, and his alert used to die with no message at all.
  // It goes on that thread now (the same WhatsApp), which keeps its own maker; no second thread is made on the same number
  const dup = mkSetup({}, (seed) => {
    const other = '00000000-0000-4000-8000-0000000000e1';
    seed.vendors.push({ id: other, woo_vendor_id: 9, name: 'آرت كرافت ٢', phone: '01099999999', status: 'active', contract: {} });
    seed.cs_conversations = [{ id: '00000000-0000-4000-8000-0000000000e2', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: other, external_id: '01099999999', status: 'مستنية ردنا', tags: [], unread: 0, updated_at: '2026-11-01T00:00:00Z' }];
  });
  await cron(dup.deps);
  assertEquals(dup.db.rows('notif_ext_out').map((x: any) => [x.vendor_id, x.result, x.channel]), [[VENDOR, 'queued', 'wa2']]);
  assertEquals(dup.db.rows('cs_conversations').map((c: any) => [c.id, c.vendor_id]), [['00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000e1']], 'one thread, its own maker');
  assertEquals(dup.db.rows('cs_messages').map((m: any) => [m.conversation_id, m.delivery]), [['00000000-0000-4000-8000-0000000000e2', 'queued']]);
});

Deno.test('0213 «المبتكرين»: an event reaches him once — a re-read never twice; the quiet hours keep his message till 9:00; a message waiting three days is dropped', async () => {
  // a deposit on his account («لحظي»): his message once, even when the rule reads the same move again
  const ev = withRules([rule('r-dep', { name: 'إيداع لمبتكر', element: 'accounts', type: 'makers', state: 'deposit', roles: [], makers: true, channels: ['bell', 'whatsapp'], instant: true, last_run: '2026-11-08T07:00:00.000Z' })], (seed) => {
    seed.settings[0].data.channels = { email: false, whatsapp: true }; seed.cs_channels = [{ ...WA2 }];
    seed.acc_vendor_moves = [{ id: '00000000-0000-4000-8000-0000000000d1', vendor_id: seed.vendors[0].id, on_date: '2026-11-08', direction: 'deposit', kind: 'أخرى', kind_name: 'تصحيح غلطة الشهر اللي فات', amount: 300, created_at: '2026-11-08T07:30:00Z', voided_at: null }];
  });
  await cron(ev.deps);
  const first = ev.db.rows('cs_messages');
  assertEquals(first.map((m: any) => m.text), ['أهلًا آرت كرافت\nإيداع · 300 ج.م']);
  assertFalse(first[0].text.includes('غلطة'), 'the team\'s own title of a correction never reaches him');
  await ev.db.from('notif_rules').update({ last_run: '2026-11-08T07:00:00.000Z' }).eq('id', 'r-dep'); // the same move read again
  await cron({ ...ev.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals([ev.db.rows('notif_ext_out').length, ev.db.rows('cs_messages').length], [1, 1], 'told once');
  // the quiet hours: his message is kept at 02:00 and sent at 09:00, once
  const q = mkSetup();
  const night = await cron({ ...q.deps, now: () => '2026-11-08T00:00:00.000Z' });
  assertEquals(night.res.status, 200);
  assertEquals(q.db.rows('notif_ext_out').map((x: any) => [x.sent_at, x.result]), [[null, null]], 'kept, not sent');
  assertEquals(q.db.rows('cs_messages').length, 0);
  await cron({ ...q.deps, now: () => '2026-11-08T07:00:00.000Z' });
  assertEquals(q.db.rows('notif_ext_out').map((x: any) => x.result), ['queued']);
  assertEquals(q.db.rows('cs_messages').length, 1);
  await cron({ ...q.deps, now: () => '2026-11-08T07:15:00.000Z' });
  assertEquals(q.db.rows('cs_messages').length, 1, 'not sent again');
  // a message that waited past three days (the channel was closed): dropped — news that late helps nobody
  const old = mkSetup({ active: false }, (seed) => { seed.notif_ext_out = [{ id: 1, rule_id: 'r-mk', entity_id: 'x', vendor_id: seed.vendors[0].id, ch: 'whatsapp', title: 'قديم', body: 'أهلًا', at: '2026-11-04T08:00:00.000Z', sent_at: null, result: null }]; });
  const or = await cron(old.deps);
  assertEquals([old.db.rows('notif_ext_out')[0].result, old.db.rows('cs_messages').length, or.body.notif.outside.stale], ['stale', 0, 1]);
});

Deno.test('0213 «المبتكرين»: WhatsApp 2 is a QR number — the makers\' messages share its daily cap with the auto-replies; the rest waits for tomorrow, an e-mail never waits behind them', async () => {
  const V = (seed: any) => seed.vendors[0].id;
  const s = mkSetup({ active: false }, (seed) => {
    seed.settings[0].data.channels = { email: true, whatsapp: false }; seed.vendors[0].email = 'maker@x.test';
    seed.settings.push({ section: 'cs', data: { auto: { daily: { wa2: 2 } } } });
    seed.cs_auto_runs = [{ id: 1, rule_id: null, entity: 'sub:1', result: 'sent', code: 'wa2:sub', at: '2026-11-08T06:00:00.000Z' }, { id: 2, rule_id: null, entity: 'o:1', result: 'sent', code: 'wa1:status', at: '2026-11-08T06:00:00.000Z' }];
    seed.notif_ext_out = [1, 2, 3].map((i) => ({ id: i, rule_id: 'r-mk', entity_id: 'e' + i, vendor_id: V(seed), ch: 'whatsapp', title: 'تنبيه', body: 'أهلًا ' + i, at: '2026-11-08T07:0' + i + ':00.000Z', sent_at: null, result: null }))
      .concat([{ id: 4, rule_id: 'r-mk', entity_id: 'e4', vendor_id: V(seed), ch: 'email', title: 'تنبيه', body: 'أهلًا 4', at: '2026-11-08T07:09:00.000Z', sent_at: null, result: null }]);
  });
  // the cap is 2 and cs-auto sent one on WhatsApp 2 today: one more goes, two wait; the e-mail goes
  const r = await cron(s.deps);
  assertEquals(s.db.rows('notif_ext_out').map((x: any) => [x.id, x.result]), [[1, 'queued'], [2, null], [3, null], [4, 'sent']]);
  assertEquals([s.db.rows('cs_messages').length, s.mails.length, r.body.notif.outside.capped], [1, 1, 2]);
  // the next day: the two left go (the cap is the day's)
  await cron({ ...s.deps, now: () => '2026-11-09T08:00:00.000Z' });
  assertEquals(s.db.rows('notif_ext_out').map((x: any) => x.result), ['queued', 'queued', 'queued', 'sent']);
  assertEquals(s.db.rows('cs_messages').length, 3);
});

// 0214 — WhatsApp numbers on Meta, any count (Safwat 3 Dec «أختار وقت الربط»): the makers' number linked on Meta sends the alert's
// message at once by its own link — text inside the 24-hour window after his last message, the approved template outside it (its one
// variable the message); his conversation on another makers' number on Meta goes out there; each number its own daily cap
const LINKS: Record<string, string> = { meta_wa_wa2: JSON.stringify({ token: 'wa-token-2', waba_id: '2', phone_id: '777' }), meta_wa_wa4: JSON.stringify({ token: 'wa-token-4', waba_id: '2', phone_id: '444' }) };
const metaSetup = (chans: any[], more: (seed: any) => void = () => {}, links: Record<string, string> = LINKS) => withRules([mkRule({ active: true })], (seed) => {
  seed.settings[0].data.channels = { email: false, whatsapp: true }; seed.cs_channels = chans; mkWait(seed); more(seed);
}, { cs_secret_get: ({ p_name }: any) => links[p_name] ?? null });

Deno.test('0214: the makers\' number on Meta — the alert\'s message goes out at once by its own link: the template outside the 24-hour window, text inside; the row sent, the number kept on the message', async () => {
  const s = metaSetup([{ id: 'wa2', name: 'واتساب 2 · المبتكرين', audience: 'vendors', kind: 'meta', status: 'connected' }]);
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(s.graph.length, 1);
  assertEquals([s.graph[0].url, s.graph[0].headers.authorization], ['https://graph.facebook.com/v25.0/777/messages', 'Bearer wa-token-2']);
  assertEquals(s.graph[0].body, { messaging_product: 'whatsapp', recipient_type: 'individual', to: '201099999999', type: 'template',
    template: { name: 'ibtekr_alert', language: { code: 'ar' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'أهلًا آرت كرافت طلب سحب مستني · 900 ج.م · مستني من 3 يوم' }] }] } });
  const conv = s.db.rows('cs_conversations'); assertEquals(conv.map((c: any) => [c.channel, c.seg, c.vendor_id, c.external_id]), [['wa2', 'vendors', VENDOR, '01099999999']]);
  const msg = s.db.rows('cs_messages');
  assertEquals(msg.map((m: any) => [m.kind, m.delivery, m.external_id, m.meta.mode, m.meta.tpl, m.meta.notif]), [['auto', 'sent', 'wamid.1', 'template', 'ibtekr_alert', 'r-mk']]);
  assertEquals(s.db.rows('notif_ext_out').map((x: any) => [x.result, x.channel]), [['sent', 'wa2']]);
  assertEquals(r.body.notif.outside, { queued: 0, sent: 1, failed: 0, no_contact: 0, not_linked: 0, off: 0, stale: 0, capped: 0, opted_out: 0 });
  // he answered an hour ago on another makers' number on Meta (wa4): the next message goes out there, as text, by wa4's own link
  const C4 = '00000000-0000-4000-8000-0000000000c4';
  const t = metaSetup([{ id: 'wa2', name: 'واتساب 2 · المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected' }, { id: 'wa4', name: 'واتساب 4 · المبتكرين', audience: 'vendors', kind: 'meta', status: 'connected', cap_per_day: 150 }], (seed) => {
    seed.cs_conversations = [{ id: C4, seg: 'vendors', platform: 'whatsapp', channel: 'wa4', vendor_id: seed.vendors[0].id, external_id: '01099999999', status: 'اتحلت', tags: [], unread: 0, last_in_at: '2026-11-08T07:00:00.000Z', updated_at: '2026-11-08T07:00:00.000Z' }];
  });
  await cron(t.deps);
  assertEquals(t.graph.map((g: any) => [g.url, g.headers.authorization, g.body.type, g.body.text?.body]), [['https://graph.facebook.com/v25.0/444/messages', 'Bearer wa-token-4', 'text', 'أهلًا آرت كرافت\nطلب سحب مستني · 900 ج.م · مستني من 3 يوم']]);
  assertEquals(t.db.rows('cs_messages').map((m: any) => [m.conversation_id, m.delivery, m.meta.mode]), [[C4, 'sent', 'text']]);
  assertEquals([t.db.row('cs_conversations', C4).status, t.db.rows('cs_conversations').length], ['مستنية العميل', 1], 'his closed conversation opens again, no new one on WhatsApp 2');
  assertEquals(t.db.rows('notif_ext_out').map((x: any) => [x.result, x.channel]), [['sent', 'wa4']]);
});

// 0283 (Safwat 22 Dec — «إختيار الرقم اللي ابعت منوا التنبيه»): the rule names its own number — the message goes out from it even when
// he already has a thread on another number of the kind; a number set to the auto-reply alone never carries an alert
Deno.test('0283: the alert goes out from the number it names — over his thread on another number of the kind; «رد آلي بس» carries none', async () => {
  const C2 = '00000000-0000-4000-8000-0000000000c2';
  const chans = [{ id: 'wa2', name: 'واتساب 2 · المبتكرين', audience: 'vendors', kind: 'meta', status: 'connected' },
    { id: 'wa4', name: 'واتساب 4 · المبتكرين', audience: 'vendors', kind: 'meta', status: 'connected', cap_per_day: 150 }];
  const thread = (seed: any) => { seed.cs_conversations = [{ id: C2, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: seed.vendors[0].id, external_id: '01099999999', status: 'اتحلت', tags: [], unread: 0, last_in_at: '2026-11-08T07:00:00.000Z', updated_at: '2026-11-08T07:00:00.000Z' }]; };
  const s = withRules([mkRule({ active: true, wa_number: 'wa4' })], (seed) => {
    seed.settings[0].data.channels = { email: false, whatsapp: true }; seed.cs_channels = chans; mkWait(seed); thread(seed);
  }, { cs_secret_get: ({ p_name }: any) => LINKS[p_name] ?? null });
  await cron(s.deps);
  assertEquals(s.graph.map((g: any) => [g.url, g.headers.authorization]), [['https://graph.facebook.com/v25.0/444/messages', 'Bearer wa-token-4']], 'the number the rule names, by its own link');
  assertEquals(s.db.rows('notif_ext_out').map((x: any) => [x.result, x.channel]), [['sent', 'wa4']]);
  assertEquals(s.db.rows('cs_conversations').map((c: any) => c.channel).sort(), ['wa2', 'wa4'], 'his thread on wa4 is opened — the one on wa2 stays as it is');
  // the same rule naming a number that stopped doing the alerts: the system picks as before (wa2, his open thread)
  const t = withRules([mkRule({ active: true, wa_number: 'wa4' })], (seed) => {
    seed.settings[0].data.channels = { email: false, whatsapp: true }; seed.cs_channels = [chans[0], { ...chans[1], uses: 'auto' }]; mkWait(seed); thread(seed);
  }, { cs_secret_get: ({ p_name }: any) => LINKS[p_name] ?? null });
  await cron(t.deps);
  assertEquals(t.graph.map((g: any) => g.headers.authorization), ['Bearer wa-token-2']);
  assertEquals(t.db.rows('notif_ext_out').map((x: any) => [x.result, x.channel]), [['sent', 'wa2']]);
  assertEquals(t.db.rows('cs_conversations').length, 1, 'no new thread: his own on wa2');
});

// Safwat 22 Dec («رقم التنبيه الافتراضي … هحدد انهي رقم»): settings «notif_wa» names the makers' default number — an alert that names none goes
// out from it over his thread on another number of the kind; the alert's own number wins over it; a default that is not linked is skipped
Deno.test('the default number of the makers: an alert with no number of its own goes out from it; the alert\'s own wins; not linked → the system picks as before', async () => {
  const chans = [{ id: 'wa2', name: 'واتساب 2 · المبتكرين', audience: 'vendors', kind: 'meta', status: 'connected' },
    { id: 'wa4', name: 'واتساب 4 · المبتكرين', audience: 'vendors', kind: 'meta', status: 'connected', cap_per_day: 150 }];
  const run = async (x: any, list: any[]) => {
    const s = withRules([mkRule({ active: true, ...x })], (seed) => {
      seed.settings[0].data.channels = { email: false, whatsapp: true }; seed.settings.push({ section: 'notif_wa', data: { customers: 'wa1', vendors: 'wa4' } }); seed.cs_channels = list; mkWait(seed);
      seed.cs_conversations = [{ id: '00000000-0000-4000-8000-0000000000c2', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: seed.vendors[0].id, external_id: '01099999999', status: 'اتحلت', tags: [], unread: 0, last_in_at: '2026-11-08T07:00:00.000Z', updated_at: '2026-11-08T07:00:00.000Z' }];
    }, { cs_secret_get: ({ p_name }: any) => LINKS[p_name] ?? null });
    const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
    assertEquals(s.graph.length, 1, 'one message');
    return [s.graph[0].headers.authorization, ...s.db.rows('notif_ext_out').map((o: any) => o.channel)];
  };
  assertEquals(await run({}, chans), ['Bearer wa-token-4', 'wa4'], 'the default — his thread on wa2 does not hold it');
  assertEquals(await run({ wa_number: 'wa2' }, chans), ['Bearer wa-token-2', 'wa2'], 'the alert\'s own number over the default');
  assertEquals(await run({}, [chans[0], { ...chans[1], status: 'disconnected' }]), ['Bearer wa-token-2', 'wa2'], 'the default is not linked: his open thread, as before');
  assertEquals(await run({}, [chans[0], { ...chans[1], audience: 'customers' }]), ['Bearer wa-token-2', 'wa2'], 'the default became another kind\'s: never used for a maker');
});

Deno.test('0214: a makers\' number on Meta without its link (paused or unlinked) → not_linked, the row failed; each number its own daily cap — what went out on it today counts', async () => {
  const s = metaSetup([{ id: 'wa2', name: 'واتساب 2 · المبتكرين', audience: 'vendors', kind: 'meta', status: 'connected' }], () => {}, {});
  const r = await cron(s.deps);
  assertEquals([s.graph.length, r.body.notif.outside.not_linked], [0, 1]);
  assertEquals(s.db.rows('cs_messages').map((m: any) => [m.delivery, m.meta.error]), [['failed', 'not_linked']]);
  assertEquals(s.db.rows('notif_ext_out').map((x: any) => [x.result, x.channel]), [['not_linked', 'wa2']]);
  // wa4's own cap (1): one sent on it earlier today → the next waits for tomorrow; wa2's sends do not count on wa4
  const c = metaSetup([{ id: 'wa2', name: 'واتساب 2', audience: 'vendors', kind: 'qr', status: 'disconnected' }, { id: 'wa4', name: 'واتساب 4', audience: 'vendors', kind: 'meta', status: 'connected', cap_per_day: 1 }], (seed) => {
    seed.notif_ext_out = [{ id: 1, rule_id: 'r-mk', entity_id: 'old', vendor_id: seed.vendors[0].id, ch: 'whatsapp', title: '', body: 'قبل كده', at: '2026-11-08T06:00:00.000Z', sent_at: '2026-11-08T06:00:00.000Z', result: 'sent', channel: 'wa4' },
      { id: 2, rule_id: 'r-mk', entity_id: 'other', vendor_id: seed.vendors[0].id, ch: 'whatsapp', title: '', body: 'على 2', at: '2026-11-08T06:00:00.000Z', sent_at: '2026-11-08T06:00:00.000Z', result: 'queued', channel: 'wa2' }];
  });
  const cr = await cron(c.deps);
  assertEquals([c.graph.length, cr.body.notif.outside.capped], [0, 1]);
  assertEquals(c.db.rows('notif_ext_out').map((x: any) => [x.result, x.sent_at]), [['sent', '2026-11-08T06:00:00.000Z'], ['queued', '2026-11-08T06:00:00.000Z'], [null, null]], 'kept for tomorrow');
});

// ---------------------------------------------------------------- «العملاء» (0217 — Safwat 3 Dec, docs/superpowers/plans/2026-12-05-customer-alerts.md)
// «المستخدم يقدر يحدد تنبيهات تتبعت للعميل مباشرة … على حسب القنوات الارسال اللي المستخدم مختارها و معلومات العميل متاح لو عامل حساب تجيلو علي الايميل»
const WA1Q = { id: 'wa1', name: 'واتساب 1 — العملاء', audience: 'customers', kind: 'qr', status: 'connected' };
const CUS = '00000000-0000-4000-8000-0000000000c1';
const cuRule = (x: any = {}) => rule('r-cu', { name: 'أوردرك اتشحن', element: 'customers', type: 'order_status', state: 'قيد الشحن', roles: [], channels: ['whatsapp'], instant: true, last_run: '2026-11-08T07:45:00.000Z', ...x });
const cuSeed = (seed: any) => {
  seed.settings[0].data.channels = { email: false, whatsapp: false }; // the team's WhatsApp switch is not the customer's
  seed.cs_channels = [{ ...WA1Q }];
  seed.orders.push({ id: 2401, number: '2401', customer_name: 'منى أحمد', customer_phone: '01055555555', customer_address: 'شارع 9', status: 'قيد الشحن', confirm: 'مؤكد بعربون', total: 1250, deposit: 200, payment_method: 'cod',
    bosta_tracking: '7845120369', placed_at: '2026-11-07T09:00:00Z', raw: { customer_id: 0, billing: { email: 'mona@x.test' } } });
  seed.order_items.push({ id: 3401, order_id: 2401, sub_order_id: 501, vendor_id: seed.vendors[0].id, name: 'سلة راتان', qty: 2, status: 'جاهز للشحن من المبتكر للعميل', pulled: false, removed: false });
  seed.order_events = [{ id: 21, at: '2026-11-08T07:50:00Z', order_id: 2401, item_id: null, actor: ADMIN, source: 'user', kind: 'status', old_value: 'جاري التنفيذ', new_value: 'قيد الشحن' },
    { id: 22, at: '2026-11-08T07:51:00Z', order_id: 2401, item_id: 3401, actor: ADMIN, source: 'user', kind: 'item_status', old_value: 'قيد التنفيذ', new_value: 'جاهز للشحن من المبتكر للعميل' }];
  seed.cs_customers = [{ id: CUS, phone: '01055555555', name: 'منى أحمد', consent: true, auto_consent: true, blocked_at: null, merged_into: null }];
  seed.cs_conversations = []; seed.cs_messages = [];
};
const cuSetup = (x: any = {}, more: (seed: any) => void = () => {}, rpc?: Record<string, (a: any) => unknown>) => withRules([cuRule(x)], (seed) => { cuSeed(seed); more(seed); }, rpc);

Deno.test('0217 «العملاء»: the order\'s own customer gets his message on a customers\' number — queued on his conversation for the bridge (made by his phone); never the bell; the team\'s WhatsApp switch is not his; once per order and state', async () => {
  const s = cuSetup();
  const d = await call(s.deps, { action: 'tick', dry: true }); assertEquals(d.body.ext, 1, 'the dry tick counts his message');
  assertEquals(s.db.rows('notif_ext_out').length, 0, 'a dry tick writes nothing');
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cu').length, 0, 'no bell');
  const out = s.db.rows('notif_ext_out');
  assertEquals(out.map((x: any) => [x.rule_id, x.entity_id, x.order_id, x.vendor_id ?? null, x.ch, x.result, x.channel]), [['r-cu', 'cus:o:2401:قيد الشحن', 2401, null, 'whatsapp', 'queued', 'wa1']]);
  assertFalse(/0105|mona@|شارع/.test(JSON.stringify(out)), 'no phone, no e-mail, no address in the outbox');
  const conv = s.db.rows('cs_conversations');
  assertEquals(conv.map((c: any) => [c.channel, c.seg, c.platform, c.customer_id, c.external_id, c.status]), [['wa1', 'customers', 'whatsapp', CUS, '01055555555', 'مستنية العميل']]);
  const msg = s.db.rows('cs_messages');
  assertEquals(msg.map((m: any) => [m.conversation_id, m.kind, m.delivery, m.author, m.meta.notif, m.meta.customer]), [[conv[0].id, 'auto', 'queued', null, 'r-cu', true]]);
  assertEquals(msg[0].text, 'أهلًا منى\nأوردرك رقم 2401 بقى «قيد الشحن»\nرقم التتبع: 7845120369');
  assertEquals([s.graph.length, s.mails.length], [0, 0], 'a QR number is the bridge\'s — no Meta call, no e-mail');
  assertEquals(r.body.notif.outside.queued, 1);
  // the same move read again (the rule's last run put back): never twice
  await s.db.from('notif_rules').update({ last_run: '2026-11-08T07:45:00.000Z' }).eq('id', 'r-cu');
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals([s.db.rows('notif_ext_out').length, s.db.rows('cs_messages').length], [1, 1]);
});

Deno.test('the default number of the customers: the order\'s own customer hears from it — over his thread on another customers\' number; full today → the message waits', async () => {
  const WA6 = { id: 'wa6', name: 'خدمة العملاء', audience: 'customers', kind: 'qr', status: 'connected', cap_per_day: 200, uses: 'both' };
  const more = (def: any, w6: any = {}) => (seed: any) => {
    seed.cs_channels.push({ ...WA6, ...w6 }); seed.settings.push({ section: 'notif_wa', data: def });
    seed.cs_conversations = [{ id: '00000000-0000-4000-8000-0000000000c7', seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CUS, external_id: '01055555555', status: 'اتحلت', tags: [], unread: 0, updated_at: '2026-11-07T00:00:00Z' }];
  };
  const got = async (s: any) => { const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body)); return s.db.rows('notif_ext_out').map((x: any) => [x.result ?? null, x.channel ?? null]); };
  const s = cuSetup({}, more({ customers: 'wa6', vendors: 'wa2' }));
  assertEquals(await got(s), [['queued', 'wa6']]);
  assertEquals(s.db.rows('cs_conversations').map((c: any) => [c.channel, c.status]), [['wa1', 'اتحلت'], ['wa6', 'مستنية العميل']], 'opened on the default; the old thread stays closed');
  assertEquals(await got(cuSetup({}, more({}))), [['queued', 'wa1']], 'no default saved: his thread, as before');
  assertEquals(await got(cuSetup({ wa_number: 'wa1' }, more({ customers: 'wa6' }))), [['queued', 'wa1']], 'the alert\'s own number');
  assertEquals(await got(cuSetup({}, more({ customers: 'wa6' }, { uses: 'auto' }))), [['queued', 'wa1']], 'a number turned to «رد آلي بس» carries no alert');
  // its daily cap (1) went on another message today: this one waits for tomorrow — it does not jump to the other number
  const full = cuSetup({}, (seed: any) => { more({ customers: 'wa6' }, { cap_per_day: 1 })(seed);
    seed.notif_ext_out = [{ id: 1, rule_id: 'r-cu', entity_id: 'old', order_id: 2400, ch: 'whatsapp', title: '', body: 'قبل كده', at: '2026-11-08T06:00:00.000Z', sent_at: '2026-11-08T06:00:00.000Z', result: 'queued', channel: 'wa6' }]; });
  assertEquals(await got(full), [['queued', 'wa6'], [null, null]], 'kept for tomorrow'); assertEquals(full.db.rows('cs_messages').length, 0);
});

Deno.test('Safwat 14 Dec «أوردر جديد»: the order that came in since the last run → his message on a customers\' number, once; an older order, a deleted one, a cancelled one say nothing', async () => {
  const NEW = { name: 'أوردرك وصلنا', type: 'order_new', state: 'new' };
  const s = cuSetup(NEW, (seed) => { seed.orders[seed.orders.length - 1].created_at = '2026-11-08T07:55:00Z'; });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(s.db.rows('notif_ext_out').map((x: any) => [x.entity_id, x.order_id, x.result, x.channel]), [['cus:o:2401:new', 2401, 'queued', 'wa1']]);
  assertEquals(s.db.rows('cs_messages')[0].text, 'أهلًا منى\nأوردرك رقم 2401 وصلنا\nسلة راتان × 2\nالإجمالي: 1,250 ج.م\nهنتواصل معاك قريب نأكد الأوردر');
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cu').length, 0, 'no bell');
  await s.db.from('notif_rules').update({ last_run: '2026-11-08T07:45:00.000Z' }).eq('id', 'r-cu');
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals(s.db.rows('notif_ext_out').length, 1, 'never twice');
  for (const [label, x] of [['came in before the last run', { created_at: '2026-11-08T07:00:00Z' }], ['deleted', { created_at: '2026-11-08T07:55:00Z', deleted_at: '2026-11-08T07:56:00Z' }],
    ['cancelled', { created_at: '2026-11-08T07:55:00Z', status: 'ملغي' }]] as [string, any][]) {
    const n = cuSetup(NEW, (seed) => { Object.assign(seed.orders[seed.orders.length - 1], x); });
    await cron(n.deps); assertEquals(n.db.rows('notif_ext_out').length, 0, label);
  }
});

// Safwat 21 Dec («عايز اضيف المتغير {estimated_delivery} … عشان اقدر ابعته للعملاء» — docs/superpowers/plans/2026-12-21-estimated-delivery.md)
Deno.test('{وقت_التوصيل_المتوقع}: the longest making days of the order\'s products + the shipping days, in the customer\'s own message; no making days = the admin\'s default text', async () => {
  const R = { name: 'أوردرك وصلنا', type: 'order_new', state: 'new', customer_tpl: 'أهلًا {العميل} — هيوصلك {وقت_التوصيل_المتوقع}' };
  const withLead = (seed: any, productDays: number | null, makerDays: number | null) => {
    const o = seed.orders[seed.orders.length - 1]; o.created_at = '2026-11-08T07:55:00Z';
    seed.vendors[0].lead_days = makerDays;
    seed.product_lead_days = productDays == null ? [] : [{ product_id: 77, days: productDays }];
    seed.order_items.filter((x: any) => String(x.order_id) === String(o.id)).forEach((x: any) => { x.product_id = 77; });
  };
  // the settings row of its own («notif_eta») — the shipping days, the span and the default text
  const eta = (seed: any) => seed.settings.push({ section: 'notif_eta', data: { ship: 3, span: 5, text: 'من 10 لـ 15 يوم عمل للاستلام' } });
  for (const [label, p, m, text] of [["the product's own days win", 12, 7, 'أهلًا منى — هيوصلك من 15 لـ 20 يوم عمل'],
    ["else the maker's", null, 9, 'أهلًا منى — هيوصلك من 12 لـ 17 يوم عمل'],
    ['else the default making days (7)', null, null, 'أهلًا منى — هيوصلك من 10 لـ 15 يوم عمل']] as [string, number | null, number | null, string][]) {
    const s = cuSetup(R, (seed) => { eta(seed); withLead(seed, p, m); });
    const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
    assertEquals(s.db.rows('cs_messages')[0].text, text, label);
  }
  // an order with no maker's line at all: the admin's own default text
  const s = cuSetup(R, (seed) => { eta(seed); const o = seed.orders[seed.orders.length - 1]; o.created_at = '2026-11-08T07:55:00Z';
    seed.order_items.filter((x: any) => String(x.order_id) === String(o.id)).forEach((x: any) => { x.vendor_id = null; }); });
  await cron(s.deps);
  assertEquals(s.db.rows('cs_messages')[0].text, 'أهلًا منى — هيوصلك من 10 لـ 15 يوم عمل للاستلام');
  assertFalse(JSON.stringify(s.db.rows('notif_ext_out')).includes('0105'), 'no phone in the outbox');

  // the admin's own numbers reach the message (the world was not reading the «notif_eta» row at all — Safwat 21 Dec)
  const own = cuSetup(R, (seed) => { seed.settings.push({ section: 'notif_eta', data: { ship: 1, span: 0, text: 'لسه' } }); withLead(seed, null, null); });
  await cron(own.deps);
  assertEquals(own.db.rows('cs_messages')[0].text, 'أهلًا منى — هيوصلك 8 يوم عمل', 'the saved shipping days and span, not the defaults');

  // «تاريخين» (Safwat 21 Dec): the day it leaves (Cairo — 8 Nov) + the working days, the Friday of the site's own rule skipped
  const dates = (off: number[] | undefined, span: number, text: string, label: string) => ({ off, span, text, label });
  for (const d of [dates(undefined, 5, 'أهلًا منى — هيوصلك 2026/11/19 – 2026/11/25', 'the Friday is not counted'),
    dates([], 5, 'أهلًا منى — هيوصلك 2026/11/18 – 2026/11/23', 'no skipped day = plain days'),
    dates(undefined, 0, 'أهلًا منى — هيوصلك 2026/11/19', 'no span = one date')]) {
    const sd = cuSetup(R, (seed) => { seed.settings.push({ section: 'notif_eta', data: { ship: 3, span: d.span, mode: 'date', off: d.off, text: 'من 10 لـ 15 يوم عمل للاستلام' } });
      withLead(seed, null, null); });
    const rd = await cron(sd.deps); assertEquals(rd.res.status, 200, JSON.stringify(rd.body));
    assertEquals(sd.db.rows('cs_messages')[0].text, d.text, d.label);
  }
});

Deno.test('Safwat 15 Dec (0263): «حالة الأوردر الرئيسي › أوردر جديد» — the products\' value (no shipping, a cancelled line out) picks the message: under the limit its second one, the limit or more the first', async () => {
  const R = { name: 'أوردرك وصلنا', type: 'order_status', state: 'new', customer_min: 2000, customer_tpl: 'أهلًا {العميل} — أوردرك الكبير {رقم_الأوردر}', customer_tpl_low: 'أهلًا {العميل} — أوردرك {رقم_الأوردر}' };
  const lines = (seed: any, totals: number[]) => { const o = seed.orders[seed.orders.length - 1]; o.created_at = '2026-11-08T07:55:00Z';
    seed.order_items = seed.order_items.filter((x: any) => String(x.order_id) !== String(o.id)).concat(totals.map((t, i) => ({ id: 9000 + i, order_id: o.id, name: 'منتج ' + i, qty: 1, total: t, status: i === 2 ? 'ملغي' : 'مؤكد', removed: false }))); };
  for (const [label, totals, text] of [['under the limit', [900, 600], 'أهلًا منى — أوردرك 2401'], ['the limit itself', [1200, 800], 'أهلًا منى — أوردرك الكبير 2401'],
    ['a cancelled line does not count', [1200, 700, 5000], 'أهلًا منى — أوردرك 2401']] as [string, number[], string][]) {
    const s = cuSetup(R, (seed) => lines(seed, totals));
    const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
    assertEquals(s.db.rows('notif_ext_out').map((x: any) => x.entity_id), ['cus:o:2401:new'], label);
    assertEquals(s.db.rows('cs_messages')[0].text, text, label);
  }
});

Deno.test('Safwat 20 Dec (0277): «أوردر جديد» — the value tiers pick the message (its top belongs to the tier after it, an empty tier = «رسالة العميل»)', async () => {
  const R = { name: 'أوردرك وصلنا', type: 'order_status', state: 'new', customer_tpl: 'أهلًا {العميل} — أوردرك {رقم_الأوردر}',
    customer_tiers: [{ to: 500, tpl: 'أهلًا {العميل} — أوردرك الصغير {رقم_الأوردر}' }, { to: 2000, tpl: '' }, { to: null, tpl: 'أهلًا {العميل} — أوردرك الكبير {رقم_الأوردر}' }] };
  const lines = (seed: any, totals: number[]) => { const o = seed.orders[seed.orders.length - 1]; o.created_at = '2026-11-08T07:55:00Z';
    seed.order_items = seed.order_items.filter((x: any) => String(x.order_id) !== String(o.id)).concat(totals.map((t, i) => ({ id: 9000 + i, order_id: o.id, name: 'منتج ' + i, qty: 1, total: t, status: 'مؤكد', removed: false }))); };
  for (const [label, totals, text] of [['under the first top', [300, 100], 'أهلًا منى — أوردرك الصغير 2401'],
    ['the top itself belongs to the next tier — and its empty message is «رسالة العميل»', [500], 'أهلًا منى — أوردرك 2401'],
    ['the last tier has no top', [1500, 600], 'أهلًا منى — أوردرك الكبير 2401']] as [string, number[], string][]) {
    const s = cuSetup(R, (seed) => lines(seed, totals));
    const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
    assertEquals(s.db.rows('notif_ext_out').map((x: any) => x.entity_id), ['cus:o:2401:new'], label);
    assertEquals(s.db.rows('cs_messages')[0].text, text, label);
  }
  // a rule saved the old way (0263) still sends its two messages
  const old = cuSetup({ name: 'أوردرك وصلنا', type: 'order_status', state: 'new', customer_min: 2000, customer_tpl: 'كبير {رقم_الأوردر}', customer_tpl_low: 'صغير {رقم_الأوردر}' },
    (seed) => lines(seed, [900]));
  await cron(old.deps); assertEquals(old.db.rows('cs_messages')[0].text, 'صغير 2401');
});

Deno.test('0217 «العملاء»: closed doors — no customers\' number linked plans nothing; the auto-reply\'s «no» is his (opted_out); a guest order has no e-mail, an account\'s gets the order\'s own address', async () => {
  for (const [label, more] of [
    ['the customers\' number not linked', (seed: any) => { seed.cs_channels[0].status = 'disconnected'; }],
    ['no customers\' number (a makers\' one only)', (seed: any) => { seed.cs_channels = [{ ...WA2 }]; }],
    ['a deleted order', (seed: any) => { seed.orders[seed.orders.length - 1].deleted_at = '2026-11-08T07:55:00Z'; }],
    ['an order out of the state again', (seed: any) => { seed.orders[seed.orders.length - 1].status = 'مكتمل'; }],
  ] as [string, (seed: any) => void][]) {
    const s = cuSetup({}, more);
    const r = await cron(s.deps); assertEquals(r.res.status, 200, label);
    assertEquals([s.db.rows('notif_ext_out').length, s.db.rows('cs_messages').length], [0, 0], label);
  }
  // the auto-reply's own «no» (auto_consent off), blocked, merged: opted_out — nothing written to him
  for (const x of [{ auto_consent: false }, { blocked_at: '2026-11-01T00:00:00Z' }, { merged_into: '00000000-0000-4000-8000-0000000000c2' }]) {
    const s = cuSetup({}, (seed) => { Object.assign(seed.cs_customers[0], x); });
    const r = await cron(s.deps);
    assertEquals([s.db.rows('notif_ext_out')[0].result, s.db.rows('cs_messages').length, s.db.rows('cs_conversations').length, r.body.notif.outside.opted_out], ['opted_out', 0, 0, 1], JSON.stringify(x));
  }
  // not a customer of ours (no row for the phone): no contact
  const n = cuSetup({}, (seed) => { seed.cs_customers = []; });
  await cron(n.deps); assertEquals(n.db.rows('notif_ext_out')[0].result, 'no_contact');
  // e-mail: a guest order (customer_id 0) has none; an order from an account → the order's own address, his message; the switch off = nothing
  const g = cuSetup({ channels: ['email'] }, (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; });
  const gr = await cron(g.deps);
  assertEquals([g.mails.length, g.db.rows('notif_ext_out')[0].result, gr.body.notif.outside.no_contact], [0, 'no_contact', 1]);
  const a = cuSetup({ channels: ['email', 'whatsapp'] }, (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; seed.orders[seed.orders.length - 1].raw = { customer_id: 77, billing: { email: 'mona@x.test' } }; });
  await cron(a.deps);
  assertEquals(a.mails.map((m: any) => [m.body.to[0], m.body.subject]), [['mona@x.test', 'تحديث على أوردرك رقم 2401']]);
  assertEquals(a.db.rows('notif_ext_out').map((x: any) => [x.ch, x.result]).sort(), [['email', 'sent'], ['whatsapp', 'queued']]);
  assertFalse(/mona@/.test(JSON.stringify(a.db.rows('notif_ext_out'))), 'the address read at the send, kept nowhere');
  // his «no» holds on the e-mail too (the security review — the same gate on every road to him): an account's order, no mail
  for (const x of [{ auto_consent: false }, { blocked_at: '2026-11-01T00:00:00Z' }, { merged_into: '00000000-0000-4000-8000-0000000000c2' }]) {
    const no = cuSetup({ channels: ['email'] }, (seed) => { seed.settings[0].data.channels = { email: true, whatsapp: false }; seed.orders[seed.orders.length - 1].raw = { customer_id: 77, billing: { email: 'mona@x.test' } }; Object.assign(seed.cs_customers[0], x); });
    const nr = await cron(no.deps);
    assertEquals([no.mails.length, no.db.rows('notif_ext_out')[0].result, nr.body.notif.outside.opted_out], [0, 'opted_out', 1], JSON.stringify(x));
  }
  const off = cuSetup({ channels: ['email'] }, (seed) => { seed.orders[seed.orders.length - 1].raw = { customer_id: 77, billing: { email: 'mona@x.test' } }; });
  await cron(off.deps); assertEquals([off.mails.length, off.db.rows('notif_ext_out').length], [0, 0], 'the e-mail switch off: nothing');
});

Deno.test('0217 «العملاء»: a sub-order\'s products moved into the state — one message for the sub-order with its products; a move undone in the window says nothing', async () => {
  const s = cuSetup({ name: 'منتجك جاهز', type: 'sub_status', state: 'جاهز للشحن من المبتكر للعميل' });
  await cron(s.deps);
  const out = s.db.rows('notif_ext_out');
  assertEquals(out.map((x: any) => [x.entity_id, x.order_id, x.result]), [['cus:s:2401:501:جاهز للشحن من المبتكر للعميل', 2401, 'queued']]);
  assertEquals(s.db.rows('cs_messages')[0].text, 'أهلًا منى\nتحديث على أوردرك رقم 2401: سلة راتان × 2 — «جاهز للشحن من المبتكر للعميل»');
  const u = cuSetup({ name: 'منتجك جاهز', type: 'sub_status', state: 'جاهز للشحن من المبتكر للعميل' }, (seed) => {
    seed.order_events.push({ id: 23, at: '2026-11-08T07:52:00Z', order_id: 2401, item_id: 3401, actor: ADMIN, source: 'user', kind: 'item_status', old_value: 'جاهز للشحن من المبتكر للعميل', new_value: 'قيد التنفيذ' });
    seed.order_items[seed.order_items.length - 1].status = 'قيد التنفيذ';
  });
  await cron(u.deps); assertEquals(u.db.rows('notif_ext_out').length, 0);
});

Deno.test('0217 «العملاء»: a customers\' number on Meta sends at once by its own link (the template outside the 24 hours); the number\'s daily cap holds the rest for tomorrow', async () => {
  const s = cuSetup({}, (seed) => { seed.cs_channels = [{ ...WA1Q, kind: 'meta' }]; });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(s.graph.map((g: any) => [g.url, g.headers.authorization, g.body.to, g.body.type, g.body.template?.name]), [['https://graph.facebook.com/v25.0/555/messages', 'Bearer wa-token-1', '201055555555', 'template', 'ibtekr_alert']]);
  assertEquals(s.db.rows('notif_ext_out').map((x: any) => [x.result, x.channel]), [['sent', 'wa1']]);
  assertEquals(s.db.rows('cs_messages').map((m: any) => [m.delivery, m.external_id, m.meta.mode, m.meta.tpl]), [['sent', 'wamid.1', 'template', 'ibtekr_alert']]);
  // the number's cap (1 today) already spent: the message waits, nothing made on his side
  const c = cuSetup({}, (seed) => {
    seed.settings.push({ section: 'cs', data: { auto: { daily: { wa1: 1 } } } });
    seed.notif_ext_out = [{ id: 1, rule_id: 'r-cu', entity_id: 'old', order_id: 1001, ch: 'whatsapp', title: '', body: 'قبل كده', at: '2026-11-08T06:00:00.000Z', sent_at: '2026-11-08T06:00:00.000Z', result: 'queued', channel: 'wa1' }];
  });
  const cr = await cron(c.deps);
  assertEquals(cr.body.notif.outside.capped, 1);
  assertEquals(c.db.rows('notif_ext_out').map((x: any) => [x.entity_id, x.result, x.sent_at]), [['old', 'queued', '2026-11-08T06:00:00.000Z'], ['cus:o:2401:قيد الشحن', null, null]], 'kept for tomorrow');
  assertEquals([c.db.rows('cs_messages').length, c.db.rows('cs_conversations').length], [0, 0]);
});

// ---------------------------------------------------------------- the saved reports sent at their time (0195 — Safwat 1 Dec, dec1-requests 4.1)

Deno.test('a smart report: at its time it reaches the bell of whoever it shows for — the maker, the team or the company — once a send; before its time, on another day or after a change made past today\'s time it waits', async () => {
  const R1 = 'fa000000-0000-4000-8000-000000000001'; const R2 = 'fa000000-0000-4000-8000-000000000002'; const R3 = 'fa000000-0000-4000-8000-000000000003'; const R4 = 'fa000000-0000-4000-8000-000000000004';
  const spec = { parts: [{ element: 'orders', type: 'status', states: ['معلّق'] }] };
  const seed = SEED();
  (seed as any).profiles.push({ id: '00000000-0000-4000-8000-0000000000a5', name: 'هنا', email: 'h@x.test', phone: null, role_id: 'viewer', extra_roles: ['cs'], status: 'active' });
  (seed as any).reports = [
    // every day 9:30 about yesterday, the maker's own
    { id: R1, name: 'معلّق كل يوم', spec, shape: 'table', scope: 'me', role_id: null, home: 'reports:orders', send: { at: '09:30', repeat: 'daily', period: 'yesterday' }, last_sent: null, created_by: CS, created_at: '2026-11-01T08:00:00Z', updated_at: '2026-11-01T08:00:00Z' },
    // the cs team's, on Sundays (2) 10:00 about last week — made by the admin
    { id: R2, name: 'ملخص الفريق', spec, shape: 'number', scope: 'role', role_id: 'cs', home: 'reports:orders', send: { at: '10:00', repeat: 'weekly', days: [2], period: 'lastWeek' }, last_sent: null, created_by: ADMIN, created_at: '2026-11-01T08:00:00Z', updated_at: '2026-11-01T08:00:00Z' },
    // the company's on the 9th of the month — not today (the 8th)
    { id: R3, name: 'شهري', spec, shape: 'chart', scope: 'company', role_id: null, home: 'reports:orders', send: { at: '08:00', repeat: 'monthly', days: [9], period: 'lastMonth' }, last_sent: null, created_by: ADMIN, created_at: '2026-11-01T08:00:00Z', updated_at: '2026-11-01T08:00:00Z' },
    // a custom report with no time: never sent
    { id: R4, name: 'في الصفحة بس', spec, shape: 'table', scope: 'company', role_id: null, home: 'reports:orders', send: null, last_sent: null, created_by: ADMIN, created_at: '2026-11-01T08:00:00Z', updated_at: '2026-11-01T08:00:00Z' },
  ];
  const s = setup({ seed });
  const smartRows = () => s.db.rows('alerts').filter((a: any) => a.kind === 'report:smart');
  // Sunday 8 Nov, 09:15 in Cairo: R1 (09:30) and R2 (10:00) are not due yet
  const early = await cron({ ...s.deps, now: () => '2026-11-08T07:15:00.000Z' });
  assertEquals(smartRows().length, 0); assertEquals(early.body.smart, { due: 0, sent: 0 });
  // 09:30: R1 goes to its maker alone, about yesterday
  const a = await cron({ ...s.deps, now: () => '2026-11-08T07:30:00.000Z' });
  assertEquals(a.body.smart, { due: 1, sent: 1 });
  const one = smartRows();
  assertEquals(one.map((x: any) => [x.user_id, x.title, x.entity_id, x.rule_id, x.section_id]), [[CS, 'معلّق كل يوم', 'smart:' + R1 + ':2026-11-08T09:30', null, null]]);
  assertEquals(one[0].meta, { lv: 'normal', smart: R1, period: 'yesterday', from: '2026-11-07', to: '2026-11-07' });
  assertEquals(one[0].body, 'تقرير ذكي · عن أمس'); assertEquals(one[0].hide_at, '2026-11-15T07:30:00.000Z');
  assertEquals(s.db.row('reports', R1).last_sent, '2026-11-08T07:30:00.000Z');
  // 09:45: not again
  await cron({ ...s.deps, now: () => '2026-11-08T07:45:00.000Z' }); assertEquals(smartRows().length, 1);
  // 10:00: R2 reaches the team — its main role and an extra role — and its maker (the admin), not the suspended member nor the others
  const b = await cron({ ...s.deps, now: () => '2026-11-08T08:00:00.000Z' });
  assertEquals(b.body.smart, { due: 1, sent: 3 });
  const team = smartRows().filter((x: any) => x.meta.smart === R2);
  assertEquals(team.map((x: any) => x.user_id).sort(), [ADMIN, CS, '00000000-0000-4000-8000-0000000000a5'].sort());
  assertEquals([team[0].meta.from, team[0].meta.to], ['2026-10-31', '2026-11-06'], 'last week, Saturday to Friday');
  // a week that starts on Sunday (settings «general».week): the same report is about 1–7 Nov
  const w = setup({ seed: (() => { const x: any = SEED(); x.reports = [{ ...(seed as any).reports[1], last_sent: null }]; x.settings.push({ section: 'general', data: { week: 'الأحد' } }); return x; })() });
  await cron({ ...w.deps, now: () => '2026-11-08T08:00:00.000Z' });
  const wr = w.db.rows('alerts').filter((x: any) => x.kind === 'report:smart');
  assertEquals([wr[0].meta.from, wr[0].meta.to], ['2026-11-01', '2026-11-07']);
  // the day after: R1 again (a new send, a new row), R2 not (Monday), and R3 on the 9th at 08:00 reaches the whole company (four active members)
  const c = await cron({ ...s.deps, now: () => '2026-11-09T07:30:00.000Z' });
  assertEquals(c.body.smart, { due: 2, sent: 5 });
  assertEquals(smartRows().filter((x: any) => x.meta.smart === R3).length, 4);
  assertEquals(smartRows().filter((x: any) => x.meta.smart === R1).map((x: any) => x.entity_id), ['smart:' + R1 + ':2026-11-08T09:30', 'smart:' + R1 + ':2026-11-09T09:30']);
  assertEquals(smartRows().filter((x: any) => x.meta.smart === R4).length, 0, 'no time = never sent');
  // a report changed after today's time waits for its next day; a row already there is not written twice
  const t = setup({ seed: (() => { const x: any = SEED(); x.reports = [{ ...(seed as any).reports[0], updated_at: '2026-11-08T07:40:00.000Z' }]; return x; })() });
  await cron({ ...t.deps, now: () => '2026-11-08T07:45:00.000Z' });
  assertEquals(t.db.rows('alerts').filter((x: any) => x.kind === 'report:smart').length, 0, 'saved at 09:40, its time 09:30 — tomorrow');
  await cron({ ...t.deps, now: () => '2026-11-09T07:30:00.000Z' });
  assertEquals(t.db.rows('alerts').filter((x: any) => x.kind === 'report:smart').length, 1);
  // the same send run twice (the mark lost): the member has his row already
  t.db.rows('reports')[0].last_sent = null;
  await cron({ ...t.deps, now: () => '2026-11-09T07:45:00.000Z' });
  assertEquals(t.db.rows('alerts').filter((x: any) => x.kind === 'report:smart').length, 1);
  // a dry run writes nothing
  const d = setup({ seed: (() => { const x: any = SEED(); x.reports = [(seed as any).reports[0]]; return x; })() });
  await call(d.deps, { action: 'tick', dry: true });
  assertEquals(d.db.rows('alerts').filter((x: any) => x.kind === 'report:smart').length, 0); assertEquals(d.db.rows('reports')[0].last_sent, null);
});

// 0203 (Safwat 2 Dec — «أوقف الاشتراك … هولد لمدة شهر أو شهرين أو سنة … أحذفه»): a subscription stopped, held until a day still to come
// or deleted on the accounts' page has no «قرب يتجدد» alert; a hold whose day passed has; one already renewed (a later payment) has none
Deno.test('subscriptions due (0203): stopped, held, deleted and lifetime (0209) ones are quiet; a hold that ended alerts again; a renewed one is quiet', async () => {
  const pay = (id: number, name: string, ends: string) => ({ id, on_date: '2026-01-01', direction: 'withdraw', category: 'الاشتراكات', amount: 100, sub_name: name, sub_ends: ends, voided_at: null, created_at: '2026-01-01T00:00:00Z' });
  const s = withRules([rule('r-subs-due', { name: 'اشتراك قرب يتجدد', element: 'accounts', type: 'subs', state: 'due', at: '00:00', show: 'fixed', hours: 24, roles: ['admin'], param: 3 })], (seed) => {
    seed.acc_expenses = [pay(1, 'Canva', '2026-11-10'), pay(2, 'Figma', '2026-11-10'), pay(3, 'Notion', '2026-11-09'), pay(4, 'Zoom', '2026-11-10'),
      pay(5, 'n8n', '2026-11-10'), pay(6, 'n8n', '2027-11-10'), pay(7, 'Old', '2026-11-10'), pay(8, 'Woodmart', '2026-11-10')];
    seed.acc_subscriptions = [{ name_key: 'figma', status: 'paused', hold_until: null, deleted_at: null }, { name_key: 'notion', status: 'hold', hold_until: '2026-12-08', deleted_at: null },
      { name_key: 'zoom', status: 'hold', hold_until: '2026-11-07', deleted_at: null }, { name_key: 'old', status: 'active', hold_until: null, deleted_at: '2026-11-01T00:00:00Z' },
      { name_key: 'woodmart', status: 'active', hold_until: null, deleted_at: null, cycle: 'life' }]; // 0209: a lifetime one is never renewed
  });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const ids = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-subs-due').map((a: any) => a.entity_id).sort();
  assertEquals(ids, ['sub:Canva:2026-11-10', 'sub:Zoom:2026-11-10']);
});

// Safwat 2 Dec («تحصيل بوسطة ماتحدثش» on old orders Bosta delivered): a COD refusal on a finished shipment is no alert — only an open one
Deno.test('orders › shipping › cod_error: a refusal on a shipment Bosta finished (Delivered / Returned) raises nothing; an open one does', async () => {
  const s = withRules([rule('r-cod', { name: 'تحصيل بوسطة مااتحدثش', element: 'orders', type: 'shipping', state: 'cod_error', at: '00:00', show: 'fixed', hours: 24, roles: ['admin'] })], (seed) => {
    const o = (id: number, state: string) => ({ id, number: String(id), customer_name: 'منى', status: 'مكتمل', placed_at: '2026-11-10T10:00:00Z', updated_at: '2026-11-19T10:00:00Z',
      bosta_tracking: 'T' + id, bosta_state: state, bosta_cod_error: 'cod can\'t be updated', deleted_at: null });
    seed.orders = [o(701, 'Delivered'), o(702, 'Returned to business'), o(703, 'Picked up from business')];
  });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cod').map((a: any) => a.entity_id), ['cod:703']);
});

// Safwat 3 Dec (2026-12-03-alert-timing.md): «التقييم الشهري» has no «قبلها بكام يوم» — the rule's days of the month say when; a «due»
// rule counts as run only when something was due (the monthly ones ran on the 1st with nothing due and never alerted); the recipients'
// level («الكل» · «مدير» · «موظف», «الإدارة» always)
Deno.test('alert timing (0212): the monthly evaluation on its day of the month, without a number before it; one alert a month', async () => {
  const s = withRules([rule('r-eval', { name: 'جه وقت التقييم', element: 'team', type: 'status', state: 'eval_due', at: '09:00', repeat: 'days', days: [28], show: 'until_read', hours: 6, roles: ['admin'] })]);
  await cron(s.deps); assertEquals(s.db.rows('alerts').length, 0, 'the 8th is not one of its days');
  const on28 = { ...s.deps, now: () => '2026-11-28T07:30:00.000Z' }; // 9:30 Cairo
  const r = await cron(on28); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const A = s.db.rows('alerts'); assertEquals(A.map((a: any) => [a.user_id, a.entity_id]), [[ADMIN, 'eval:2026-11']]);
  assert(A[0].body.includes('فاضل 2 يوم على تقييم الشهر'), A[0].body);
  assertEquals(s.db.rows('notif_rules')[0].last_run, '2026-11-28T07:30:00.000Z');
  // a number saved before 0212 changes nothing: no gate
  await s.db.from('notif_rules').update({ param: 1, last_run: null }).eq('id', 'r-eval');
  await cron({ ...s.deps, now: () => '2026-11-28T08:00:00.000Z' }); assertEquals(s.db.rows('alerts').length, 1, 'the month\'s alert is not written twice');
});

Deno.test('alert timing (0212): a «due» rule that finds nothing due is looked at again — it counts as run the day something comes', async () => {
  const s = withRules([rule('r-subs-due', { name: 'اشتراك قرب يتجدد', element: 'accounts', type: 'subs', state: 'due', at: '09:00', repeat: 'monthly', show: 'fixed', hours: 24, roles: ['admin'], param: 3 })],
    (seed) => { seed.acc_expenses = [{ id: 'e1', on_date: '2026-01-01', direction: 'withdraw', category: 'الاشتراكات', amount: 100, sub_name: 'Canva', sub_ends: '2026-11-20', voided_at: null, created_at: '2026-01-01T00:00:00Z' }]; });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals([s.db.rows('alerts').length, s.db.rows('notif_rules')[0].last_run], [0, null], 'the 8th: nothing due within 3 days, the month not spent');
  await cron({ ...s.deps, now: () => '2026-11-17T07:15:00.000Z' }); // 3 days before
  assertEquals(s.db.rows('alerts').map((a: any) => a.entity_id), ['sub:Canva:2026-11-20']);
  assertEquals(s.db.rows('notif_rules')[0].last_run, '2026-11-17T07:15:00.000Z');
  await cron({ ...s.deps, now: () => '2026-11-18T07:15:00.000Z' }); assertEquals(s.db.rows('alerts').length, 1, 'the month spent now: not again');
});

Deno.test('alert timing (0212): the recipients\' level — «مدير» the role\'s managers, «موظف» its employees, «الإدارة» always', async () => {
  const BOSS = '00000000-0000-4000-8000-0000000000b1';
  const s = withRules([rule('r-mgr', { name: 'غير مؤكد للمديرين', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin', 'cs'], audience: 'manager' }),
    rule('r-emp', { name: 'غير مؤكد للموظفين', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['cs'], audience: 'employee' }),
    rule('r-all', { name: 'غير مؤكد للكل', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin', 'cs'] })],
    (seed) => { seed.profiles.push({ id: BOSS, name: 'مدير خدمة العملاء', email: 'boss@x.test', phone: null, role_id: 'cs', level: 'manager', status: 'active' }); });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const to = (rid: string) => s.db.rows('alerts').filter((a: any) => a.rule_id === rid).map((a: any) => a.user_id).sort();
  assertEquals(to('r-mgr'), [ADMIN, BOSS].sort(), 'the admin and the cs manager — not the cs employee');
  assertEquals(to('r-emp'), [CS], 'the cs employee (no level saved = employee) — not the manager');
  assertEquals(to('r-all'), [ADMIN, CS, BOSS].sort(), 'no level saved = everyone in the roles');
});

// Safwat 5 Dec (0218 — «الغي قسم "مرتجعات" و انقل وضع "مرتجع يحتاج لفحص" جوه تحديث»): «تحديث › مرتجع يحتاج فحص» reads the returns
// waiting for their inspection — a state (hidden once the return is inspected); a rule still saved on the old «المرتجعات» (before the
// migration moves it) reads the same (CAT.movedRule) — the lot's own entity id either way, so a moved rule's alerts stay its own
Deno.test('0218: «تحديث › مرتجع يحتاج فحص» — the returns waiting for their inspection, a state; a rule still on «المرتجعات» reads the same', async () => {
  for (const type of ['update', 'returns']) {
    const s = withRules([rule('r-ret', { name: 'مرتجع يحتاج فحص', element: 'products', type, state: 'wait', roles: ['admin'] })], (seed) => {
      seed.inv_lots = [{ id: 'l7', reason: 'مرتجع', status: 'بانتظار الفحص', sku: 'IBT-7', name: 'كوباية', since: '2026-11-05', closed_at: null },
        { id: 'l8', reason: 'مرتجع', status: 'متاح للبيع', sku: 'IBT-8', name: 'فازة', since: '2026-11-05', closed_at: null },
        { id: 'l9', reason: 'تجميع أوردر', status: 'بانتظار الفحص', sku: 'IBT-9', name: 'سلة', since: '2026-11-05', closed_at: null }];
    });
    const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
    const A = s.db.rows('alerts');
    assertEquals(A.map((a: any) => [a.user_id, a.entity_id, a.entity, a.kind, a.hide_at]), [[ADMIN, 'ret:l7', 'inventory', 'rule:products.update', null]], type + ': the waiting return only, under «تحديث»');
    assert(/مرتجع كوباية مستني الفحص من 3 يوم/.test(A[0].body), A[0].body);
    // inspected → hidden by «حتى تغيير الوضع» on the next tick (a state, not an event)
    await s.db.from('inv_lots').update({ status: 'متاح للبيع' }).eq('id', 'l7');
    await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
    assertEquals(s.db.rows('alerts').map((a: any) => a.hide_at), ['2026-11-08T08:15:00.000Z'], type + ': hidden once inspected');
  }
});

// Safwat 6 Dec («نعمل قسم تنبيهات للرد الالي ونحط الرد الالي عنصر» — docs/superpowers/plans/2026-12-06-autoreply-alerts.md): each type its
// table; an approval reaches only who may decide it (its roles × level, «@self» = the requester's role) and the admin; the team's own
// things the admin only; «تحديث» from the engine's own look (the first look says nothing); never a phone or a number of ours
Deno.test('«الرد الآلي» — the approvals to their deciders, what was learned, the sending log and the setup\'s changes; the team\'s the admin\'s only; no phone', async () => {
  const C1 = '00000000-0000-4000-8000-00000000c001'; const C2 = '00000000-0000-4000-8000-00000000c002'; const C3 = '00000000-0000-4000-8000-00000000c003'; const C4 = '00000000-0000-4000-8000-00000000c004'; const C5 = '00000000-0000-4000-8000-00000000c005';
  const CU1 = '00000000-0000-4000-8000-00000000cu01'.replace('cu', 'dd'); const I = (n: number) => '00000000-0000-4000-8000-0000000001' + String(n).padStart(2, '0');
  const ST: Record<string, string[]> = { approvals: ['new', 'near', 'expired', 'unsaved', 'rejected'], learned: ['unknown', 'pending'], sending: ['failed', 'held', 'cap', 'handoff', 'ext'],
    update: ['item_add', 'item_edit', 'item_delete', 'item_on', 'item_off', 'live_on', 'live_off'] };
  const rules = Object.entries(ST).flatMap(([ty, L]) => L.map((st) => rule('r-' + st, { name: st, element: 'autoreply', type: ty, state: st, roles: ty === 'approvals' ? ['admin', 'cs', 'ops'] : ['admin', 'cs'],
    instant: st !== 'pending', at: '09:00', show: 'until_read', hours: 2, last_run: st === 'pending' ? null : '2026-11-08T07:45:00.000Z' })));
  const s = withRules(rules, (seed) => {
    seed.roles.find((r: any) => r.id === 'ops').permissions['cs.view'] = 'F'; // the returns' approvers (ops + cs) see the customer service
    const ap = (id: string, x: any) => ({ id, aud: 'customers', title: 'إلغاء الأوردر #1001', roles: ['cs'], level: 'all', member_id: null, customer_id: CU1, vendor_id: null, status: 'pending', timeout_at: null, decided_by: null, decided_at: null, created_at: '2026-11-08T07:00:00Z', ...x });
    seed.ar_approvals = [ap('a1', { created_at: '2026-11-08T07:50:00Z', timeout_at: '2026-11-08T08:30:00Z' }), ap('a2', { roles: ['ops', 'cs'], title: 'استرجاع #1002', timeout_at: '2026-11-08T08:05:00Z' }),
      ap('a3', { created_at: '2026-11-08T07:20:00Z', timeout_at: '2026-11-08T07:55:00Z' }), ap('a4', { status: 'approved', decided_by: CS, decided_at: '2026-11-08T07:00:00Z' }),
      ap('a5', { status: 'rejected', decided_by: ADMIN, decided_at: '2026-11-08T07:50:00Z' }),
      ap('a6', { aud: 'team', title: 'طلب إجازة', roles: ['@self'], level: 'manager', member_id: OPS, customer_id: null, created_at: '2026-11-08T07:55:00Z', timeout_at: '2026-11-08T08:40:00Z' })];
    seed.ar_learned = [{ id: 'l1', aud: 'customers', message: 'عندكم فرع؟ 01012345678', how: 'ai', status: 'pending', created_at: '2026-11-08T07:50:00Z' },
      { id: 'l2', aud: 'team', message: 'إزاي أعمل تقرير', how: 'mgr', status: 'pending', created_at: '2026-11-08T07:52:00Z' }];
    seed.cs_channels = [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', number: '201000000000' }, { id: 'wa5', name: 'رقم الفريق', audience: 'team', number: '201111111111' }];
    seed.cs_customers = [{ id: CU1, name: 'منى', phone: '01012345678' }];
    seed.cs_conversations = [{ id: C1, seg: 'customers', customer_id: CU1, assignee: null }, { id: C2, seg: 'vendors', vendor_id: VENDOR, assignee: null },
      { id: C3, seg: 'customers', customer_id: CU1, assignee: null }, { id: C4, seg: 'team', member_id: OPS, assignee: null },
      { id: C5, seg: 'customers', customer_id: null, handle: '01098765432', assignee: null }]; // a profile name that is a phone
    const run = (id: number, x: any) => ({ id, at: '2026-11-08T07:50:00Z', aud: 'customers', channel: 'wa1', conversation_id: C1, item_id: null, what: 'reply', result: 'sent', code: null, meta: {}, ...x });
    seed.ar_runs = [run(1, { result: 'failed', code: 'window' }), run(2, { at: '2026-11-08T07:55:00Z', result: 'failed', code: '131047' }), run(3, { conversation_id: C2, aud: 'makers', what: 'handoff', code: 'asked', at: '2026-11-08T07:51:00Z' }),
      run(4, { what: 'ext', at: '2026-11-08T07:53:00Z' }), run(5, { item_id: I(1), result: 'held', code: 'hours', at: '2026-11-08T07:00:00Z' }), run(6, { conversation_id: C3, item_id: I(2), result: 'held', code: 'cap', at: '2026-11-08T07:56:00Z' }),
      run(7, { conversation_id: C3, item_id: I(3), result: 'held', code: 'hours', at: '2026-11-08T06:00:00Z' }), run(8, { conversation_id: C3, item_id: I(3), result: 'sent', at: '2026-11-08T06:30:00Z' }),
      run(9, { conversation_id: C4, aud: 'team', channel: 'wa5', result: 'failed', code: 'not_linked', at: '2026-11-08T07:58:00Z' }),
      run(10, { conversation_id: C5, what: 'ext', at: '2026-11-08T07:54:00Z' }),
      // the master switch off (2026-12-06-autoreply-live.md decision 15): what it would have done tells nobody
      run(11, { conversation_id: C3, what: 'handoff', result: 'skipped', code: 'off', at: '2026-11-08T07:57:00Z' }), run(12, { conversation_id: C3, what: 'ext', result: 'skipped', code: 'off', at: '2026-11-08T07:57:30Z' }),
      run(13, { conversation_id: C3, what: 'ask', result: 'skipped', code: 'off', meta: { code: 'later' }, at: '2026-11-08T07:57:40Z' })];
    seed.ar_items = [{ id: I(11), aud: 'customers', kind: 'reply', name: 'ترحيب', spec: { a: 1 }, active: true }, { id: I(12), aud: 'customers', kind: 'ask', name: 'حالة الأوردر', spec: {}, active: true },
      { id: I(13), aud: 'makers', kind: 'req', name: 'طلب سحب', spec: {}, active: true }, { id: I(14), aud: 'team', kind: 'reply', name: 'شكر', spec: {}, active: true }];
    seed.settings.push({ section: 'ar', data: { live: false } });
  });
  await cron(s.deps);
  const of = (st: string) => s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-' + st);
  const to = (st: string) => of(st).map((a: any) => String(a.entity_id) + '>' + (a.user_id === ADMIN ? 'admin' : a.user_id === CS ? 'cs' : a.user_id === OPS ? 'ops' : '?')).sort();
  assertEquals(to('new'), ['arnew:a1>admin', 'arnew:a1>cs', 'arnew:a6>admin'], 'a customer\'s request to its deciders; a team request with no manager of its role — the admin');
  assertEquals(to('near'), ['arnear:a2>admin', 'arnear:a2>cs', 'arnear:a2>ops'], 'a return: «العمليات والشحن» and «خدمة العملاء» both decide it');
  assertEquals(to('expired'), ['arexpired:a3>admin', 'arexpired:a3>cs']); assertEquals(to('unsaved'), ['arunsaved:a4>admin', 'arunsaved:a4>cs']); assertEquals(to('rejected'), ['arrejected:a5>admin', 'arrejected:a5>cs']);
  assert(/منى/.test(JSON.stringify(of('new')[0])) && /خدمة العملاء/.test(String(of('new').find((a: any) => a.entity_id === 'arnew:a1').body)), 'who asked and who decides');
  assertEquals(to('unknown'), ['arl:l1>admin', 'arl:l1>cs', 'arl:l2>admin'], 'what was learned from the team: the admin only');
  assertEquals(to('pending'), ['arlp:cs>admin', 'arlp:cs>cs', 'arlp:team>admin']);
  assertEquals(to('failed'), ['arfailed:2>admin', 'arfailed:2>cs', 'arfailed:9>admin'], 'one alert a conversation; the team\'s thread to the admin only');
  assert(/2 رسايل آلية/.test(String(of('failed').find((a: any) => a.entity_id === 'arfailed:2').body)));
  assertEquals(to('held'), ['arheld:wa1>admin', 'arheld:wa1>cs']); assert(/2 رسالة محجوزة على واتساب 1 — 1 برّه المواعيد · 1 بعد الحد اليومي/.test(String(of('held')[0].body)), String(of('held')[0].body));
  assertEquals(to('cap'), ['arcap:wa1:2026-11-08>admin', 'arcap:wa1:2026-11-08>cs']);
  assertEquals(to('handoff'), ['arhandoff:3>admin', 'arhandoff:3>cs']); assert(/آرت كرافت/.test(String(of('handoff')[0].body)) && /طلب يكلّم حد/.test(String(of('handoff')[0].body)));
  assertEquals(to('ext'), ['arext:10>admin', 'arext:10>cs', 'arext:4>admin', 'arext:4>cs']);
  assert(/المساعد الخارجي رد على عميل على واتساب 1/.test(String(of('ext').find((a: any) => a.entity_id === 'arext:10').body)), 'a phone for a name: «عميل»');
  assertEquals(ST.update.map((st) => of(st).length), [0, 0, 0, 0, 0, 0, 0], 'the first look says nothing');
  for (const a of s.db.rows('alerts')) assertFalse(/0101234|0109876|2010000|2011111|فرع\?/.test(JSON.stringify(a)), 'no phone, no number of ours, no customer\'s words: ' + JSON.stringify(a));
  // the setup changes: one added (the team's), one edited, one switched off, one deleted, and the master switch on
  await s.db.from('ar_items').insert({ id: I(15), aud: 'team', kind: 'ask', name: 'كل العملاء', spec: {}, active: true });
  await s.db.from('ar_items').update({ spec: { a: 2 } }).eq('id', I(11));
  await s.db.from('ar_items').update({ active: false }).eq('id', I(12));
  s.db.drop('ar_items', I(13));
  await s.db.from('settings').update({ data: { live: true } }).eq('section', 'ar');
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals(ST.update.map((st) => to(st).length), [1, 2, 2, 0, 2, 2, 0], JSON.stringify(ST.update.map((st) => to(st))));
  assertEquals(to('item_add'), [to('item_add')[0]]); assert(/>admin$/.test(to('item_add')[0]), 'a team reply added: the admin only');
  assert(/استفسار «كل العملاء» للفريق اتضاف/.test(String(of('item_add')[0].body)) && /رد «ترحيب» للعملاء اتعدّل/.test(String(of('item_edit')[0].body)));
  assert(/الرد الآلي اشتغل/.test(String(of('live_on')[0].body)));
  // nothing of the tick before is told again
  await cron({ ...s.deps, now: () => '2026-11-08T08:30:00.000Z' });
  assertEquals(ST.update.map((st) => to(st).length), [1, 2, 2, 0, 2, 2, 0]);
});

Deno.test('rules: Bosta\'s Wednesday transfer (shipping plan task 6) — 10 AM Wednesday then 6 PM each day, once per reminder; nothing once recorded or with no money', async () => {
  let recorded: unknown = null; let shipments = 3; let amount = 4250.5; const asked: string[] = [];
  const s = withRules([rule('r-cash', { name: 'بوسطة حولت', element: 'accounts', type: 'bosta', state: 'cashout', instant: true, at: '10:00', show: 'until_read', hours: 6, roles: ['admin', 'accounts'] })],
    () => {}, { bosta_cashout_info: ({ p_week }: any) => { asked.push(p_week); return { week: p_week, from: '2026-12-09', to: '2026-12-15', amount, shipments, recorded }; } });
  // Wednesday 16 Dec 2026, 09:00 Cairo — before the first reminder: nothing
  await cron({ ...s.deps, now: () => '2026-12-16T07:00:00.000Z' }); assertEquals(s.db.rows('alerts').length, 0);
  // 10:15 Cairo — the first reminder, to the admin
  await cron({ ...s.deps, now: () => '2026-12-16T08:15:00.000Z' });
  let A = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cash');
  assertEquals(A.map((a: any) => [a.entity_id, a.entity]), [['bcash:2026-12-16:2026-12-16:am', 'bosta-cashout/2026-12-16']]);
  assert(String(A[0].body).includes('4,251 ج.م') && String(A[0].body).includes('2026-12-09'), 'the amount and the days in the alert');
  await cron({ ...s.deps, now: () => '2026-12-16T08:30:00.000Z' }); assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cash').length, 1, 'once a reminder');
  // 6 PM — «لسه»: a new reminder
  await cron({ ...s.deps, now: () => '2026-12-16T16:15:00.000Z' });
  A = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cash'); assertEquals(A.map((a: any) => a.entity_id).sort(), ['bcash:2026-12-16:2026-12-16:am', 'bcash:2026-12-16:2026-12-16:pm']);
  // recorded → nothing the next day
  recorded = { amount: 4250.5, account: 'حساب البنك' };
  await cron({ ...s.deps, now: () => '2026-12-17T16:15:00.000Z' }); assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cash').length, 2);
  // a week with no Bosta money (0279: the account holds nothing — even with shipments, their fees ate it): nothing
  recorded = null; shipments = 2; amount = 0;
  await cron({ ...s.deps, now: () => '2026-12-23T08:15:00.000Z' }); assertEquals(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cash').length, 2);
  assert(asked.every((w) => w === '2026-12-16' || w === '2026-12-23'));
});

Deno.test('rules: Bosta\'s daily transfer (0267 — settings «bosta».cashout = daily): a new period every day but Friday at 10 AM, named by its day', async () => {
  const asked: string[] = [];
  const s = withRules([rule('r-cash', { name: 'بوسطة حولت', element: 'accounts', type: 'bosta', state: 'cashout', instant: true, at: '10:00', show: 'until_read', hours: 6, roles: ['admin', 'accounts'] })],
    (seed) => { seed.settings = (seed.settings ?? []).filter((r: any) => r.section !== 'bosta').concat([{ section: 'bosta', data: { cashout: 'daily', warehouse: 'W1' } }]); },
    { bosta_cashout_info: ({ p_week }: any) => { asked.push(p_week); return { week: p_week, from: null, to: '2026-12-18', amount: 900, net: 900, carry: 0, shipments: 2, recorded: null }; } });
  // Saturday 19 Dec 2026, 10:15 Cairo — Saturday's own period
  await cron({ ...s.deps, now: () => '2026-12-19T08:15:00.000Z' });
  const A = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cash');
  assertEquals(A.map((a: any) => [a.entity_id, a.entity]), [['bcash:2026-12-19:2026-12-19:am', 'bosta-cashout/2026-12-19']]);
  assert(String(A[0].body).includes('من الأول'), 'no transfer before: «من الأول»');
  assertEquals(asked, ['2026-12-19']);
});

Deno.test('rules: an order the maker\'s courier collected left «مكتمل» after the automatic Dokan request (0268 ب5) → one alert to the accounts, named', async () => {
  const s = withRules([rule('r-cback', { name: 'رجع من مكتمل', element: 'accounts', type: 'collect', state: 'back', instant: true, roles: ['admin', 'accounts'] })], (seed) => {
    seed.order_events = [{ id: 1, at: '2026-11-08T07:50:00Z', order_id: 7001, item_id: null, kind: 'status', old_value: 'مكتمل', new_value: 'استرجاع' },
      { id: 2, at: '2026-11-08T07:51:00Z', order_id: 7002, item_id: null, kind: 'status', old_value: 'مكتمل', new_value: 'ملغي' }];
    seed.acc_vendor_moves = [{ id: 501, vendor_id: 'v-1', order_id: 7001, kind: 'تحصيل المبتكر', amount: 1000, settled_by: 9901, voided_at: null },
      { id: 502, vendor_id: 'v-1', order_id: 7002, kind: 'تحصيل المبتكر', amount: 400, settled_by: null, voided_at: null }]; // not settled yet: nothing to fix
    seed.dokan_withdrawals = [{ id: 9901, amount: 700 }];
    seed.vendors = (seed.vendors ?? []).concat([{ id: 'v-1', name: 'مبتكر كبير' }]);
  });
  await cron({ ...s.deps, now: () => '2026-11-08T08:00:00.000Z' });
  const A = s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cback');
  assertEquals([...new Set(A.map((a: any) => a.entity_id))], ['cback:7001:v-1']);
  assert(String(A[0].body).includes('IB-7001') && String(A[0].body).includes('مبتكر كبير') && String(A[0].body).includes('700'), 'the order, the maker, what Dokan took');
  await cron({ ...s.deps, now: () => '2026-11-08T08:15:00.000Z' });
  assertEquals([...new Set(s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-cback').map((a: any) => a.entity_id))].length, 1, 'once');
});

// the auto-reply's phase 6 (Safwat 13 Dec «كل العناصر»): a maker rule's template naming his variables → read from his rows and written
// in the body and meta.x; his balance (money) only to a member who sees the accounts
Deno.test('rules: a maker rule naming his variables fills them from his rows; the balance only for who sees the accounts', async () => {
  const s = withRules([rule('r-mk', { name: 'مبتكر متأخر', element: 'makers', type: 'making', state: 'late', at: '00:00', roles: ['admin', 'ops'],
    template: '{المبتكر} · {الرصيد}\n{ميعاد_التحويل} · {حالة_المتابعة} · {المفقودات} · {قيد_التنفيذ}' })], (seed) => {
    seed.orders.push({ id: 2201, number: '2201', customer_name: 'عميل', status: 'جاري التنفيذ', woo_status: 'processing', confirm: 'مؤكد بدون عربون', confirm_at: '2026-10-01T10:00:00Z', placed_at: '2026-10-01T09:00:00Z' });
    seed.order_items.push({ id: 3201, order_id: 2201, sub_order_id: null, vendor_id: VENDOR, name: 'منتج', qty: 1, status: 'جاري التنفيذ', pulled: false, removed: false }); // late
    seed.dokan_balances = [{ vendor_id: VENDOR, balance: 3000 }];
    seed.acc_vendor_moves = [{ id: '00000000-0000-4000-8000-0000000000m1', vendor_id: VENDOR, on_date: '2026-11-01', direction: 'withdraw', kind: 'عربون', amount: 500 }];
    seed.settings.push({ section: 'payments', data: { payout: { days: [1, 16] } } });
    seed.vendor_labels = [{ id: 'deposit', name: 'عربون', sort: 1 }]; seed.vendors[0].label = 'deposit';
    seed.inv_lots = [{ id: '00000000-0000-4000-8000-0000000000l1', reason: 'مرتجع', status: 'مفقود', sku: 'A1', name: 'ترابيزة', vendor_id: VENDOR }];
  }, { maker_exec_counts: () => [{ vendor_id: VENDOR, orders: 1, pieces: 1 }] });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const L = s.db.rows('alerts').filter((x: any) => x.rule_id === 'r-mk');
  const admin = L.find((x: any) => x.user_id === ADMIN); const ops = L.find((x: any) => x.user_id === OPS);
  assert(admin && ops, JSON.stringify(L.map((x: any) => x.user_id)));
  assertEquals(admin.meta.x, { 'الرصيد': '2,500 ج.م ليه', 'ميعاد_التحويل': admin.meta.x['ميعاد_التحويل'], 'حالة_المتابعة': 'عربون', 'المفقودات': 'قطعة', 'قيد_التنفيذ': '1 أوردر · قطعة' });
  assert(/^يوم /.test(admin.meta.x['ميعاد_التحويل']), admin.meta.x['ميعاد_التحويل']);
  assert(admin.body.includes('2,500 ج.م ليه'), admin.body);
  assertFalse('الرصيد' in ops.meta.x, 'ops has no accounts.view'); assertFalse(/2,500/.test(ops.body ?? ''), ops.body);
  assertFalse(/0109999/.test(JSON.stringify(L)), 'no phone');
});

// «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): the order's shipment in a stage — an open stage while it stands in it, a
// stage that ends one only when it entered it since the last run, «stuck» = a failed attempt or more than 3 days in its stage; the order's
// own card with the shipment's variables; never a phone
Deno.test('rules: orders › حالة الشحن — open stages now, a finished stage once when entered, «stuck»; the shipment\'s variables', async () => {
  const T = (order_id: number, stage: string, stage_at: string, finished = false) => ({ order_id, company: 'bosta', tracking: 'TR' + order_id, stage, stage_at, started_at: '2026-11-01T10:00:00Z', finished_at: finished ? stage_at : null });
  const s = withRules([
    rule('r-out', { name: 'خرجت للتوصيل', element: 'orders', type: 'ship', state: 'out', at: '00:00', show: 'fixed', hours: 24, roles: ['admin'], template: 'أوردر {العميل} مع {شركة_الشحن}: {حالة_الشحن} ({أيام_في_المرحلة}) — {رقم_التتبع}' }),
    rule('r-back', { name: 'رجعتلنا', element: 'orders', type: 'ship', state: 'returned', at: '00:00', show: 'fixed', hours: 24, roles: ['admin'] }),
    rule('r-stuck', { name: 'شحنة فيها مشكلة', element: 'orders', type: 'ship', state: 'stuck', at: '00:00', show: 'fixed', hours: 24, roles: ['admin'] })], (seed) => {
    seed.shipping_companies = [{ id: 'bosta', name: 'بوسطة' }];
    seed.orders.push({ id: 1004, number: '1004', customer_name: 'سارة', status: 'ملغي', confirm: 'مؤكد بعربون', placed_at: '2026-10-20T10:00:00Z' });
    seed.order_tracking = [T(1001, 'out', '2026-11-06T09:00:00Z'), T(1002, 'transit', '2026-11-02T09:00:00Z'), T(1003, 'returned', '2026-11-08T07:50:00Z', true), T(1004, 'returned', '2026-11-01T09:00:00Z', true)];
  });
  const r = await cron(s.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const A = s.db.rows('alerts'); const of = (rid: string) => A.filter((a: any) => a.rule_id === rid).map((a: any) => a.entity_id);
  assertEquals(of('r-out'), ['ship:1001:out:2026-11-06T09:00:00Z']);
  assertEquals(of('r-stuck'), ['shipstuck:1002:transit:2026-11-02T09:00:00Z'], 'in transit 6 days');
  assertEquals(of('r-back'), ['ship:1003:returned:2026-11-08T07:50:00Z'], 'entered «رجعتلنا» since the last run — 1004 a week ago: nothing');
  const out = A.find((a: any) => a.rule_id === 'r-out');
  assertEquals(out.meta.x['شركة_الشحن'], 'بوسطة'); assertEquals(out.meta.x['حالة_الشحن'], 'خرجت للتوصيل'); assertEquals(out.meta.x['رقم_التتبع'], 'TR1001'); assertEquals(out.meta.x['أيام_في_المرحلة'], 'يوم'); // 23 hours short of two days
  assertEquals(JSON.stringify(A).includes('010'), false, 'no phone');
});

// Safwat 14 Dec («ربط منصة وقف» stayed after the link came back): the API stops at 1000 rows — the alerts still showing are read 1000 at a
// time, so a rule whose alerts come after the first 1000 still has them hidden once its thing leaves the state
Deno.test('rules: the alerts still showing are read past the API\'s 1000 rows — a state rule hides an alert that comes after the first 1000', async () => {
  const s = withRules([rule('r-unconf', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'] }),
    rule('r-other', { name: 'تاني', element: 'orders', type: 'update', state: 'new', show: 'until_read', roles: ['admin'] })], (seed) => {
    for (let i = 0; i < 1200; i++) seed.alerts.push({ id: 900000 + i, rule_id: 'r-other', entity_id: 'filler:' + i, user_id: ADMIN, at: NOW, hide_at: null, kind: 'rule:orders.update', title: 'x', body: 'x', section_id: SEC_SUB }); // never read: they stay showing
  }, undefined, 1000);
  await cron(s.deps);
  const mine = () => s.db.rows('alerts').filter((a: any) => a.rule_id === 'r-unconf' && a.entity_id === 'o:1002');
  assertEquals(mine().length, 1); assertEquals(mine()[0].hide_at, null);
  await s.db.from('orders').update({ confirm: 'مؤكد بعربون' }).eq('id', 1002);
  await cron({ ...s.deps, now: () => '2026-11-08T08:30:00.000Z' });
  assertEquals(mine()[0].hide_at, '2026-11-08T08:30:00.000Z', 'hidden though it is past the first 1000 showing');
});

// ---------------------------------------------------------------- «التنبيه يتبعت لحظة الحدث» (Safwat 20 Dec — docs/superpowers/plans/2026-12-20-instant-alerts.md)
// The database pokes the engine the moment the order comes in / the request waits for approval (0276's triggers), and that run works
// on the event's own «لحظي» rules alone: the message goes out at once, and nothing else of the round is touched or counted twice.
const fastSetup = (x: any = {}, more: (seed: any) => void = () => {}, rpc?: Record<string, (a: any) => unknown>) =>
  withRules([cuRule({ name: 'أوردرك وصلنا', type: 'order_status', state: 'new', ...x }),
    rule('r-other', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', instant: true, roles: ['admin'] })],
  (seed) => { cuSeed(seed); seed.orders[seed.orders.length - 1].created_at = '2026-11-08T07:55:00Z'; more(seed); }, rpc);

Deno.test('0276: a poke on a new order runs that event\'s instant rules alone — the customer\'s message goes at once, no other rule, no report, no backup, and sync_state «notify» stays the round\'s', async () => {
  const s = fastSetup({}, () => {}, { notify_run_claim: () => true, notify_run_free: () => null });
  const r = await cron(s.deps, 'sync-secret-ok', { action: 'tick', fast: 'orders' });
  assertEquals([r.res.status, r.body.result, r.body.fast], [200, 'ok', 'orders']);
  assertEquals(s.db.rows('notif_ext_out').map((x: any) => [x.rule_id, x.entity_id, x.result, x.channel]), [['r-cu', 'cus:o:2401:new', 'queued', 'wa1']]);
  assertEquals(s.db.rows('cs_messages').length, 1, 'his message is written the moment the order came in');
  assertEquals(s.db.rows('alerts').length, 0, 'the other instant rule is the round\'s');
  assertEquals(r.body.notif.rules, 1, 'one rule ran');
  assertEquals(s.db.rows('sync_state').filter((x: any) => x.key === 'notify').length, 0, 'the round\'s own record is not written');
  assertEquals(s.hub.length, 0, 'no backup is asked for');
  // the claim is taken for this run and given back
  const claims = s.db.calls.filter((c: any) => c.op === 'rpc' && (c.name === 'notify_run_claim' || c.name === 'notify_run_free'));
  assertEquals(claims.map((c: any) => c.name), ['notify_run_claim', 'notify_run_free']);
  assertEquals((claims[0].args as any).p_kind, 'fast');
  // the round after it says everything, and never writes his message twice
  const rr = await cron({ ...s.deps, now: () => '2026-11-08T08:10:00.000Z' });
  assertEquals(rr.res.status, 200, JSON.stringify(rr.body));
  assertEquals([s.db.rows('notif_ext_out').length, s.db.rows('cs_messages').length], [1, 1], 'never twice');
  assert(s.db.rows('alerts').length > 0, 'the round writes the other rule\'s');
  assertEquals(s.db.rows('sync_state').filter((x: any) => x.key === 'notify').length, 1);
});

Deno.test('0276: a poke that finds a round in flight leaves (the round reads the same event); an event we do not know runs nothing; before the migration the round still goes', async () => {
  const busy = fastSetup({}, () => {}, { notify_run_claim: () => false });
  const b = await cron(busy.deps, 'sync-secret-ok', { action: 'tick', fast: 'orders' });
  assertEquals([b.body.result, b.body.reason], ['skipped', 'busy']);
  assertEquals([busy.db.rows('notif_ext_out').length, busy.db.rows('alerts').length], [0, 0], 'nothing is written by a run that left');
  const odd = fastSetup({}, () => {}, { notify_run_claim: () => true, notify_run_free: () => null });
  const o = await cron(odd.deps, 'sync-secret-ok', { action: 'tick', fast: 'whatever' });
  assertEquals([o.res.status, o.body.notif.rules], [200, 0]);
  assertEquals([odd.db.rows('notif_ext_out').length, odd.db.rows('alerts').length], [0, 0]);
  // no notify_run_claim on the database yet (before 0276): the cron's round runs as it always did
  const old = fastSetup();
  const r = await cron(old.deps); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assert(old.db.rows('alerts').length > 0); assertEquals(old.db.rows('cs_messages').length, 1);
});

// ---------------------------------------------------------------- «أوردر جديد» and the quiet hours (Safwat 26 Dec — «على طول دايمًا»; decision 9 of
// docs/superpowers/plans/2026-12-05-customer-alerts.md): the customer who has just ordered hears at once at any hour — that message alone;
// everything else waits for the end of the quiet hours as it did, and an order that comes into the system days late says nothing
const Q_NIGHT = '2026-11-08T00:00:00.000Z'; // Sunday 02:00 in Cairo — inside «من 11:00 م إلى 9:00 ص»
const Q_NINE = '2026-11-08T07:00:00.000Z'; // 09:00: the quiet hours are over
const qClaims = { notify_run_claim: () => true, notify_run_free: () => null };
const NEW_RULE = { name: 'أوردرك وصلنا', type: 'order_status', state: 'new', channels: ['whatsapp', 'email'], last_run: '2026-11-07T23:45:00.000Z' };
// منى placed her order two minutes before the run, from an account on the site
const justNow = (at = Q_NIGHT) => ({ status: 'جاري التنفيذ', placed_at: new Date(Date.parse(at) - 120_000).toISOString(), created_at: new Date(Date.parse(at) - 90_000).toISOString(), raw: { customer_id: 77, billing: { email: 'mona@x.test' } } });
const nightSetup = (order: any = {}, x: any = {}, more: (seed: any) => void = () => {}, others: any[] = []) => withRules([cuRule({ ...NEW_RULE, ...x }), ...others], (seed) => {
  cuSeed(seed); seed.order_events = []; seed.settings[0].data.channels = { email: true, whatsapp: false };
  Object.assign(seed.orders[seed.orders.length - 1], justNow(), order); more(seed);
}, qClaims);
const outOf = (s: any) => s.db.rows('notif_ext_out').map((x: any) => [x.entity_id, x.ch, x.result, x.sent_at]);

Deno.test('Safwat 26 Dec («على طول دايمًا»): «أوردر جديد» does not wait for the end of the quiet hours — at 2 a.m. and on a Friday, on a poke and on a round alike; his WhatsApp and his account\'s e-mail, once', async () => {
  for (const [label, at, body] of [['a poke at 02:00', Q_NIGHT, { action: 'tick', fast: 'orders' }], ['the round at 02:00', Q_NIGHT, { action: 'tick' }],
    ['a poke on Friday at noon', '2026-11-13T10:00:00.000Z', { action: 'tick', fast: 'orders' }]] as [string, string, any][]) {
    const s = nightSetup(justNow(at));
    const r = await cron({ ...s.deps, now: () => at }, 'sync-secret-ok', body); assertEquals(r.res.status, 200, JSON.stringify(r.body));
    const want = [['cus:o:2401:new', 'email', 'sent', at], ['cus:o:2401:new', 'whatsapp', 'queued', at]];
    assertEquals(outOf(s).sort(), want, label);
    assertEquals(s.db.rows('cs_messages').map((m: any) => [m.kind, m.delivery]), [['auto', 'queued']], label + ': written for the bridge now');
    assertEquals(s.mails.map((m: any) => m.body.to[0]), ['mona@x.test'], label);
    assertEquals([r.body.notif.outside.queued, r.body.notif.outside.sent], [1, 1], label);
    // the next round of the quiet hours and the one after them: nothing is sent again
    for (const later of [15, 60 * 24 * 2]) await cron({ ...s.deps, now: () => new Date(Date.parse(at) + later * 60_000).toISOString() });
    assertEquals([outOf(s).sort(), s.db.rows('cs_messages').length, s.mails.length], [want, 1, 1], label + ': once');
  }
});

Deno.test('Safwat 26 Dec: in the quiet hours the order that just came in is the only message out — what waits from before (any alert\'s, a customer\'s or a maker\'s), another status of an order and the team\'s e-mail keep waiting for 9:00', async () => {
  const s = nightSetup({}, {}, (seed) => {
    seed.cs_channels.push({ ...WA2 });
    seed.orders.push({ id: 2402, number: '2402', customer_name: 'هالة سمير', customer_phone: '01066666666', status: 'جاهز للشحن', confirm: 'مؤكد بعربون', total: 900, placed_at: '2026-11-01T09:00:00Z', created_at: '2026-11-01T09:00:00Z', raw: {} });
    seed.cs_customers.push({ id: '00000000-0000-4000-8000-0000000000c9', phone: '01066666666', name: 'هالة سمير', consent: true, auto_consent: true, blocked_at: null, merged_into: null });
    seed.order_events = [{ id: 31, at: '2026-11-07T23:50:00Z', order_id: 2402, item_id: null, actor: ADMIN, source: 'user', kind: 'status', old_value: 'جاري التنفيذ', new_value: 'جاهز للشحن' }];
    const w = { ch: 'whatsapp', title: 'قديم', body: 'مستنية من بالليل', at: '2026-11-07T21:30:00.000Z', sent_at: null, result: null };
    seed.notif_ext_out = [{ ...w, id: 1, rule_id: 'r-cu', entity_id: 'cus:o:2402:new', order_id: 2402 }, { ...w, id: 2, rule_id: 'r-mk0', entity_id: 'wd:9', vendor_id: seed.vendors[0].id }];
  }, [cuRule({ id: 'r-ready', name: 'جاهز للشحن', state: 'جاهز للشحن', last_run: '2026-11-07T23:45:00.000Z' }),
    rule('r-team', { name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['admin'], channels: ['bell', 'email'], instant: true })]);
  const waiting = () => s.db.rows('notif_ext_out').filter((x: any) => !x.sent_at).map((x: any) => x.entity_id).sort();
  await cron({ ...s.deps, now: () => Q_NIGHT }, 'sync-secret-ok', { action: 'tick', fast: 'orders' });
  assertEquals(waiting(), ['cus:o:2402:new', 'wd:9'], 'the poke\'s run sends her message and touches nothing that waited');
  assertEquals([s.db.rows('cs_messages').length, s.mails.map((m: any) => m.body.to[0])], [1, ['mona@x.test']]);
  // the round inside the quiet hours: the other status of an order is kept with them, the team's e-mail is held
  const r = await cron({ ...s.deps, now: () => '2026-11-08T00:15:00.000Z' }); assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(waiting(), ['cus:o:2402:new', 'cus:o:2402:جاهز للشحن', 'wd:9']);
  assertEquals([s.db.rows('cs_messages').length, s.mails.length, r.body.notif.held], [1, 1, 1], 'nothing else went out');
  // 9:00: all that waited goes, once
  await cron({ ...s.deps, now: () => Q_NINE });
  assertEquals(waiting(), []);
  assertEquals([s.db.rows('cs_messages').length, s.mails.map((m: any) => m.body.to[0])], [4, ['mona@x.test', 'admin@x.test']]);
});

Deno.test('Safwat 26 Dec: an order placed days ago that comes into the system now says nothing to its customer, at any hour; one a few hours old waits for the morning at night and goes at once in the day', async () => {
  // placed 12 days before it came in (a webhook the site never sent, an order brought in by hand): no message is even planned
  for (const [label, at] of [['at night', Q_NIGHT], ['in the day', '2026-11-08T08:00:00.000Z']]) for (const body of [{ action: 'tick', fast: 'orders' }, { action: 'tick' }]) {
    const s = nightSetup({ ...justNow(at), placed_at: '2026-10-27T10:00:00Z' });
    const r = await cron({ ...s.deps, now: () => at }, 'sync-secret-ok', body); assertEquals(r.res.status, 200, JSON.stringify(r.body));
    assertEquals([outOf(s), s.db.rows('cs_messages').length, s.mails.length], [[], 0, 0], label);
  }
  // five hours old when it came in at 2 a.m.: nobody is woken for it — kept, then sent at 9:00
  const five = (at: string) => ({ ...justNow(at), placed_at: new Date(Date.parse(at) - 5 * 3600_000).toISOString() });
  const n = nightSetup(five(Q_NIGHT));
  await cron({ ...n.deps, now: () => Q_NIGHT }, 'sync-secret-ok', { action: 'tick', fast: 'orders' });
  assertEquals([outOf(n).map((x: any) => x[3]), n.db.rows('cs_messages').length, n.mails.length], [[null, null], 0, 0], 'kept');
  await cron({ ...n.deps, now: () => Q_NINE });
  assertEquals([outOf(n).map((x: any) => x[2]).sort(), n.db.rows('cs_messages').length, n.mails.length], [['queued', 'sent'], 1, 1]);
  const day = '2026-11-08T08:00:00.000Z'; const d = nightSetup(five(day));
  await cron({ ...d.deps, now: () => day }, 'sync-secret-ok', { action: 'tick', fast: 'orders' });
  assertEquals(outOf(d).map((x: any) => x[2]).sort(), ['queued', 'sent']);
});

Deno.test('Safwat 26 Dec: «ميعاد محدد» is not «لحظي» — its message keeps the quiet hours; a number whose day is full keeps it too, and midnight\'s new count does not let it out before 9:00', async () => {
  const timed = nightSetup({}, { instant: false, at: '00:00' });
  await cron({ ...timed.deps, now: () => Q_NIGHT });
  assertEquals([outOf(timed).map((x: any) => x[3]), timed.db.rows('cs_messages').length, timed.mails.length], [[null, null], 0, 0]);
  // the customers' number sent its one message of the day already: hers waits — at 02:15, at 00:15 the next night, and goes at 9:00
  const full = nightSetup({}, { channels: ['whatsapp'] }, (seed) => {
    seed.cs_channels = [{ id: 'wa6', name: 'خدمة العملاء', audience: 'customers', kind: 'qr', status: 'connected', cap_per_day: 1, uses: 'both' }];
    seed.notif_ext_out = [{ id: 1, rule_id: 'r-cu', entity_id: 'old', order_id: 2400, ch: 'whatsapp', title: '', body: 'قبل كده', at: '2026-11-07T22:30:00.000Z', sent_at: '2026-11-07T22:30:00.000Z', result: 'queued', channel: 'wa6' }];
  });
  const hers = () => outOf(full).find((x: any) => x[0] === 'cus:o:2401:new');
  const r = await cron({ ...full.deps, now: () => Q_NIGHT }, 'sync-secret-ok', { action: 'tick', fast: 'orders' });
  assertEquals([hers()[3], r.body.notif.outside.capped], [null, 1], 'the number is full today');
  for (const at of ['2026-11-08T00:15:00.000Z', '2026-11-08T22:15:00.000Z']) { await cron({ ...full.deps, now: () => at }); assertEquals(hers()[3], null, at); }
  await cron({ ...full.deps, now: () => '2026-11-09T07:00:00.000Z' });
  assertEquals([hers()[2], full.db.rows('cs_messages').length], ['queued', 1], 'the next morning');
});

Deno.test('0276: a poke on an auto-reply request runs «مستني موافقة › طلب جديد» alone — its bell row the moment the request waits, and the order\'s rule untouched', async () => {
  const s = fastSetup({}, (seed) => {
    seed.notif_rules.push(rule('r-ap', { name: 'طلب مستني موافقتك', element: 'autoreply', type: 'approvals', state: 'new', instant: true, roles: ['admin'], channels: ['bell'] }));
    seed.ar_approvals = [{ id: '00000000-0000-4000-8000-0000000000f1', aud: 'customers', title: 'إضافة عضو', roles: ['admin'], level: 'all', member_id: null, customer_id: CUS, vendor_id: null,
      status: 'pending', timeout_at: '2026-11-08T08:15:00.000Z', decided_by: null, decided_at: null, created_at: '2026-11-08T07:58:00.000Z' }];
  }, { notify_run_claim: () => true, notify_run_free: () => null });
  const r = await cron(s.deps, 'sync-secret-ok', { action: 'tick', fast: 'approvals' });
  assertEquals([r.res.status, r.body.fast, r.body.notif.rules], [200, 'approvals', 1], JSON.stringify(r.body));
  assertEquals(s.db.rows('alerts').map((a: any) => [a.rule_id, a.user_id]), [['r-ap', ADMIN]], 'the approver\'s row at once');
  assertEquals([s.db.rows('notif_ext_out').length, s.db.rows('cs_messages').length], [0, 0], 'the order\'s rule is not this event\'s');
});

// Safwat 21 Dec («خلي النغزة اللحظية علي تنبيهات المبتكرين كمان» — 0280): the orders' status log is the third event, so the maker
// hears of his confirmed product in a minute instead of at the next quarter of an hour
Deno.test('0280: a poke from the orders\' status log runs the maker\'s «الأوردرات الفرعية» alone — his alert the moment his product is confirmed, the customer\'s own rule untouched', async () => {
  const s = withRules([rule('r-mks', { name: 'مؤكد جديد', element: 'makers', type: 'subs', state: 'مؤكد', roles: ['admin'], instant: true, show: 'until_read', hours: 24, last_run: '2026-11-08T07:45:00.000Z' }),
    cuRule({ name: 'أوردرك وصلنا', type: 'order_status', state: 'new' })], (seed) => {
    cuSeed(seed); seed.orders[seed.orders.length - 1].created_at = '2026-11-08T07:55:00Z';
    const V = seed.vendors[0].id;
    seed.orders.push({ id: 2301, number: '2301', customer_name: 'عميل', status: 'جاري التنفيذ', woo_status: 'processing', confirm: 'مؤكد بعربون', confirm_at: '2026-11-08', placed_at: '2026-11-07T09:00:00Z', created_at: '2026-11-07T09:00:00Z' });
    seed.order_items.push({ id: 3301, order_id: 2301, sub_order_id: null, vendor_id: V, name: 'منتج', qty: 1, status: 'مؤكد', pulled: false, removed: false });
    seed.order_events = [{ id: 11, at: '2026-11-08T07:50:00Z', order_id: 2301, item_id: 3301, actor: ADMIN, source: 'user', kind: 'item_status', old_value: 'غير مؤكد', new_value: 'مؤكد' }];
  }, { notify_run_claim: () => true, notify_run_free: () => null });
  const r = await cron(s.deps, 'sync-secret-ok', { action: 'tick', fast: 'makers' });
  assertEquals([r.res.status, r.body.fast, r.body.notif.rules], [200, 'makers', 1], JSON.stringify(r.body));
  assertEquals(s.db.rows('alerts').map((a: any) => a.rule_id), ['r-mks'], 'his alert alone');
  assertEquals(s.db.rows('cs_messages').length, 0, 'the customer\'s «أوردر جديد» is not this event\'s');
});

// 2026-12-23-ai-models-live.md decision 10 (Safwat 23 Dec — «الموديلز مش ابديت لوحدها»): the image and video platforms' lists ai-images keeps
// — reads failing two days, and a default model of the settings its platform no longer has — each a note of the developer's; the
// platforms' kept lists set on the catalogs once a day (never asked of a platform here)
Deno.test('2026-12-23-ai-models-live.md decision 10: the developer\'s check — a platform\'s list failing two days, a default model gone from its platform', async () => {
  const IT = (globalThis as any).IBImageTools; const VT = (globalThis as any).IBVideoTools;
  const seed = SEED(); (seed as any).ai_agents = [{ id: 'dev', name: 'المبرمج الذكي', role: null }];
  const hour = (h: number) => new Date(Date.parse(NOW) - h * 3600_000).toISOString();
  (seed as any).sync_state = [
    { key: 'higgsfield_models', value: { tried: hour(1) }, updated_at: hour(1) }, // never read well
    { key: 'magnific_image_models', value: { at: hour(3), models: [] }, updated_at: hour(3) }, // fine
  ];
  (seed as any).settings = [...((seed as any).settings || []), { section: 'ai', data: { video: { way: 'image', tool: 'higgsfield', model: 'acme/gone' }, image_campaign: { post: { type: 'ref', tool: 'openai', model: 'gpt-image-2' } } } }];
  const notes: any[] = [];
  const { deps } = setup({ seed });
  const rpc = deps.db.rpc.bind(deps.db);
  (deps.db as any).rpc = (name: string, args: any) => {
    if (name === 'ai_agent_note_add') { notes.push(args); return Promise.resolve({ data: notes.length, error: null }); }
    if (name === 'ai_agent_note_clear') return Promise.resolve({ data: 0, error: null });
    if (name === 'dev_cron_health') return Promise.resolve({ data: { jobs: [], http: { failed: 0 } }, error: null });
    if (name === 'app_secret_env') return Promise.resolve({ data: {}, error: null });
    return rpc(name, args);
  };
  try {
    await cron(deps);
    const refs = notes.filter((x) => x.p_agent === 'dev').map((x) => x.p_ref).filter((r: string) => r.startsWith('dev:media:'));
    assertEquals(refs.sort(), ['dev:media:gone:video:higgsfield:acme-gone', 'dev:media:list:higgsfield_models']);
  } finally { IT.setLive('higgsfield', null); VT.setLive('higgsfield', null); }
});

// ---------------------------------------------------------------- PW-001 (0410 — docs/superpowers/plans/2026-12-29-portal-welcome.md)
// The temporary password marks the row (welcome_due), the database pokes the engine with `fast: 'portal'`, and the message goes out at
// once from the makers' number — its own path, so it works while the quarter's round is working (the row's own update is the lock).
const PW_ROW = (x: any = {}) => ({ vendor_id: VENDOR, username: 'art.craft', email: 'maker@x.test', status: 'active', must_change: true, secret_id: 'sec-1',
  password_set_at: '2026-11-08T07:00:00Z', welcome_due: 'new', welcome_kind: null, welcome_at: null, welcome_result: null, welcome_msg: null, last_login_at: null, updated_at: '2026-11-08T07:00:00Z', ...x });
const welcomeSetup = (x: any = {}, rpc: Record<string, (a: any) => unknown> = {}) => setup({ seed: { ...SEED(), cs_channels: [{ ...WA2 }], vendor_logins: [PW_ROW(x)], cs_conversations: [], cs_messages: [] },
  rpc: { vendor_login_temp_for_send: () => 'Temp12345', ...rpc } });

Deno.test('PW-001 10: the portal poke is its own path — no round claim at all, and it sends while the round is working', async () => {
  // the round holds its claim (notify_run_claim says busy): the welcome poke still goes, and nothing of the round's is written
  const s = welcomeSetup({}, { notify_run_claim: () => false, notify_run_free: () => null });
  const r = await cron(s.deps, 'sync-secret-ok', { action: 'tick', fast: 'portal' });
  assertEquals([r.res.status, r.body.result, r.body.fast], [200, 'ok', 'portal']);
  assertEquals(r.body.welcome.queued, 1);
  assertEquals(s.db.rows('cs_messages').map((m: any) => [m.delivery, m.meta.notif]), [['queued', 'portal-welcome']]);
  const claims = s.db.calls.filter((c: any) => c.op === 'rpc' && /claim/.test(String(c.name)));
  assertEquals(claims.map((c: any) => c.name), [], 'neither the round\'s claim nor the fast one is taken');
  assertEquals([s.db.rows('alerts').length, s.db.rows('sync_state').filter((x: any) => x.key === 'notify').length], [0, 0], 'nothing of the round');
});

Deno.test('PW-001 11: the full round catches a message whose poke was missed, and says so in sync_state «notify»', async () => {
  const s = welcomeSetup();
  const r = await cron(s.deps);
  assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals(s.db.rows('cs_messages').filter((m: any) => m.meta.notif === 'portal-welcome').length, 1);
  const st = s.db.rows('sync_state').find((x: any) => x.key === 'notify');
  assertEquals(st.value.welcome.queued, 1);
  const row = s.db.rows('vendor_logins')[0];
  assertEquals([row.welcome_due, row.welcome_result], [null, 'queued']);
  // the round after it: nothing is left, so «welcome» is not in the record (a zero says nothing)
  const t = await cron({ ...s.deps, now: () => '2026-11-08T08:10:00.000Z' });
  assertEquals(t.res.status, 200);
  assertEquals(s.db.rows('sync_state').find((x: any) => x.key === 'notify').value.welcome, undefined);
});
