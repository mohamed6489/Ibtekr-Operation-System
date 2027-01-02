// deno-lint-ignore-file no-explicit-any
// portal handler tests (phase 13 T4, decision 10): the sign-in through vendor_login_check (the fake RPC plays 0065), the first sign-in's
// forced password, the token (HS256, 12 hours) and its scope, the maker's own view filtered by his vendor id only (no customer field,
// no other maker), the account figures, the bank request ticket (one open at a time), the reset request (the same answer whatever the
// user; the mail only when Resend is set) and the reset by token. The fake database of ../_test/fakes.ts; no network.
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { handler, signToken, verifyToken } from './index.ts';
import { ENV, NOW, fakeDb, vendorId, vendorRow } from '../_test/fakes.ts';

const SECRET = 'portal-test-secret-0123456789abcdef0123456789abcdef';
const V1 = vendorId(11), V2 = vendorId(12);
const loginRows = () => [
  { vendor_id: V1, username: 'bian.eg', email: 'bian.dev@ibtekr.local', pw_mode: 'temp', status: 'invited', must_change: true, own_password: false, secret_id: '00000000-0000-4000-8000-00000000c0de', fails: 0 },
  { vendor_id: V2, username: 'other', email: 'other.dev@ibtekr.local', pw_mode: 'temp', status: 'active', must_change: false, own_password: true, secret_id: '00000000-0000-4000-8000-00000000c0df', fails: 0 },
];
// the 0065 functions, played in memory on this setup's own rows: the password of bian.eg is Bian2026 until set_own changes it
function setup(opts: { resend?: boolean; mailFail?: boolean; more?: Record<string, any[]>; fail?: (call: any) => any } = {}) {
  const LOGINS = loginRows();
  const pw: Record<string, string> = { [V1]: 'Bian2026', [V2]: 'Other999' }; const locked: Record<string, boolean> = {}; const fails: Record<string, number> = {};
  const resets: { vendor: string; token: string; used: boolean }[] = []; const rpcLog: any[] = []; const mails: any[] = [];
  // deno-lint-ignore prefer-const
  let db: any;
  const rpc = {
    portal_jwt_secret: () => SECRET,
    vendor_login_check: ({ p_user, p_password }: any) => {
      rpcLog.push(['check', p_user]);
      const row = LOGINS.find((l) => l.username === p_user || l.email === p_user); if (!row) return { ok: false, reason: 'wrong' };
      // the status and the secret as the fake database now holds them (a test may disable the login or drop its secret)
      const live = db.rows('vendor_logins').find((l: any) => l.vendor_id === row.vendor_id) ?? row;
      if (live.status === 'disabled') return { ok: false, reason: 'disabled' };
      if (locked[row.vendor_id]) return { ok: false, reason: 'locked', until: '2026-10-25T12:15:00.000Z' };
      if (!live.secret_id) return { ok: false, reason: 'nopw' };
      if (pw[row.vendor_id] !== p_password) { fails[row.vendor_id] = (fails[row.vendor_id] ?? 0) + 1; if (fails[row.vendor_id] >= 5) { locked[row.vendor_id] = true; return { ok: false, reason: 'locked', until: '2026-10-25T12:15:00.000Z' }; } return { ok: false, reason: 'wrong', left: 5 - fails[row.vendor_id] }; }
      return { ok: true, vendor_id: row.vendor_id, must_change: row.must_change, own_password: row.own_password };
    },
    vendor_login_set_own: ({ p_vendor, p_password }: any) => { rpcLog.push(['set_own', p_vendor]); const row = LOGINS.find((l) => l.vendor_id === p_vendor); if (!row) throw Object.assign(new Error('no row'), { code: 'P0002' }); pw[p_vendor] = p_password; row.must_change = false; row.own_password = true; return NOW; },
    vendor_login_reset_create: ({ p_user }: any) => { rpcLog.push(['reset_create', p_user]); const row = LOGINS.find((l) => l.username === p_user || l.email === p_user); if (!row) return null; const token = 'ab'.repeat(32); resets.push({ vendor: row.vendor_id, token, used: false }); return { vendor_id: row.vendor_id, email: row.email, name: 'بيان', token }; },
    // SF-020: the customer's photos of the maker's own lines — the SQL filters by vendor, and this fake does the same
    shop_photos_lines: ({ p_lines, p_vendor }: any) => {
      let rows: any[] = [];
      try { rows = (db.rows('shop_photos') ?? []) as any[]; } catch (_e) { rows = []; }
      return rows.filter((p) => String(p.vendor) === String(p_vendor) && (p_lines ?? []).includes(Number(p.line)));
    },
    vendor_login_reset_use: ({ p_token, p_password }: any) => { const r = resets.find((x) => x.token === p_token && !x.used); if (!r) throw Object.assign(new Error('bad'), { code: 'P0002' }); r.used = true; pw[r.vendor] = p_password; return r.vendor; },
  };
  db = fakeDb({
    vendors: [vendorRow(11, { name: 'بيان إيجيبت', phone: '01000000011', email: 'bian@x.test' }), vendorRow(12, { name: 'الآخر', phone: '01000000012' })],
    vendor_logins: LOGINS.map((l) => ({ ...l })),
    vendor_bank: [{ vendor_id: V1, method: 'bank', holder: 'Bian Egypt', bank_name: 'NBE', iban: 'EG380019000500000000263180002', wallet: '01000000011' }],
    brands: [{ id: '00000000-0000-4000-8000-00000000b001', name: 'Bian', store_vendor_id: V1 }, { id: '00000000-0000-4000-8000-00000000b002', name: 'Rope', store_vendor_id: V2 }, { id: '00000000-0000-4000-8000-00000000b003', name: 'Old Brand', store_vendor_id: null }],
    brand_owners: [{ id: 1, brand_id: '00000000-0000-4000-8000-00000000b003', vendor_id: V1, since: '2026-01-01' }],
    orders: [
      { id: 181668, number: '181668', status: 'جاري التنفيذ', confirm: 'مؤكد بدون عربون', confirm_at: '2026-10-15', placed_at: '2026-10-13T10:00:00Z', customer_name: 'سلوى', customer_phone: '01200007052' },
      { id: 180686, number: '180686', status: 'مكتمل', placed_at: '2026-10-01T10:00:00Z', customer_name: 'هدير', customer_phone: '01000007030' },
      { id: 150001, number: '150001', status: 'مكتمل', placed_at: '2026-04-30T10:00:00Z', customer_name: 'قديم', customer_phone: '01000000000' },
    ],
    sub_orders: [{ id: 1, order_id: 181668, vendor_id: V1, woo_order_id: 181669, woo_status: 'processing' }, { id: 2, order_id: 181668, vendor_id: V2, woo_order_id: 181670, woo_status: 'processing' }, { id: 3, order_id: 180686, vendor_id: V1, woo_order_id: 180687, woo_status: 'completed' }, { id: 4, order_id: 150001, vendor_id: V1, woo_order_id: 150002, woo_status: 'completed' }],
    order_items: [{ id: 11, order_id: 181668, sub_order_id: 1, vendor_id: V1, name: 'Cushion', qty: 2, total: 700, status: 'قيد التنفيذ', expected_at: '2026-10-15' }, { id: 12, order_id: 181668, sub_order_id: 2, vendor_id: V2, name: 'Other thing', qty: 1, total: 100, status: '' },
      { id: 13, order_id: 180686, sub_order_id: 3, vendor_id: V1, name: 'Vase', qty: 1, total: 300, status: 'تم الشحن للعميل' }, { id: 14, order_id: 150001, sub_order_id: 4, vendor_id: V1, name: 'Ancient', qty: 1, total: 50, status: 'تم الشحن للعميل' }],
    dokan_balances: [{ vendor_id: V1, woo_vendor_id: 11, balance: 5000, synced_at: NOW }],
    acc_vendor_moves: [{ id: 1, vendor_id: V1, on_date: '2026-10-01', direction: 'withdraw', kind: 'عربون', amount: 1000 }, { id: 2, vendor_id: V1, on_date: '2026-10-02', direction: 'withdraw', kind: 'مواصلات', amount: 150 }, { id: 3, vendor_id: V2, on_date: '2026-10-02', direction: 'withdraw', kind: 'عربون', amount: 9999 },
      { id: 4, vendor_id: V1, on_date: '2026-09-15', direction: 'withdraw', kind: 'عربون', amount: 600, settled_by: 501 }], // 0078: settled by the approved #501 — out of the net
    // 0078: #501 covered the 600 of moves and left 100 on the maker (carried); 1,400 was transferred
    acc_vendor_settlements: [{ id: 1, withdraw_id: 501, vendor_id: V1, amount: 2000, moves_net: 600, carry_in: 0, consumed: 600, carry_out: 100, cash: 1400, moves: 1, source: 'dokan', settled_on: '2026-10-20' }],
    dokan_withdrawals: [{ id: 501, woo_vendor_id: 11, vendor_id: V1, amount: 2000, status: 'approved', method: 'bank', requested_at: '2026-10-20T10:00:00' }, { id: 502, woo_vendor_id: 12, vendor_id: V2, amount: 5, status: 'pending', method: 'bank', requested_at: '2026-10-21T10:00:00' }],
    ...(opts.more ?? {}),
  }, { rpc, fail: opts.fail });
  // SF-020: the private bucket the photos live in, with a link per call — the fake signs without a network
  const env = { ...ENV, ...(opts.resend ? { RESEND_API_KEY: 're_test', RESEND_FROM: 'alerts@ibtekr.club', PORTAL_URL: 'https://ops.test/portal.html' } : {}) };
  const fetchFake = async (url: string, init: any) => { mails.push({ url, body: JSON.parse(init.body) }); return new Response(opts.mailFail ? '{"error":1}' : '{"id":"m1"}', { status: opts.mailFail ? 500 : 200 }); };
  const deps = { env, db, now: () => NOW, fetch: fetchFake as any };
  return { db, deps, rpcLog, mails, resets, pw };
}
async function call(deps: any, body: any, token?: string) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }; if (token) headers['x-portal-token'] = token;
  const res = await handler(new Request('http://x/portal', { method: 'POST', headers, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
const NOW_SEC = Math.floor(Date.parse(NOW) / 1000);

Deno.test('the token: signed and verified with the secret; a tampered, foreign or expired token is nothing', async () => {
  const t = await signToken(SECRET, { sub: V1, scope: 'full', iat: NOW_SEC, exp: NOW_SEC + 100 });
  assertEquals((await verifyToken(SECRET, t, NOW_SEC))!.sub, V1);
  assertEquals(await verifyToken('other-secret-0123456789abcdef0123456789abcdef', t, NOW_SEC), null);
  assertEquals(await verifyToken(SECRET, t + 'x', NOW_SEC), null);
  assertEquals(await verifyToken(SECRET, t, NOW_SEC + 101), null, 'expired');
  const parts = t.split('.'); const forged = parts[0] + '.' + btoa(JSON.stringify({ sub: V2, scope: 'full', iat: NOW_SEC, exp: NOW_SEC + 100 })).replace(/=+$/, '') + '.' + parts[2];
  assertEquals(await verifyToken(SECRET, forged, NOW_SEC), null, 'a changed sub breaks the signature');
});

Deno.test('login: wrong → 401 with the tries left, the fifth locks; a right password on a first sign-in gives a «first» token that opens set_password only; after it everything opens', async () => {
  const { deps, rpcLog } = setup();
  let r = await call(deps, { action: 'login', user: 'Bian.EG', password: 'nope1234' });
  assertEquals([r.res.status, r.body], [401, { error: 'wrong' }], 'no tries-left in the answer: the same as an unknown user');
  for (let i = 0; i < 3; i++) await call(deps, { action: 'login', user: 'bian.eg', password: 'nope1234' });
  r = await call(deps, { action: 'login', user: 'bian.eg', password: 'nope1234' });
  assertEquals([r.res.status, r.body.error, typeof r.body.until], [401, 'locked', 'string']);
  assertEquals((await call(deps, { action: 'login', user: 'nobody', password: 'x1234567' })).body, { error: 'wrong' }, 'an unknown user looks like a wrong password');
  // a disabled login and a login without a password read «wrong» too (no account enumeration); a maker taken off the site has no session
  const { deps: d3, db: db3 } = setup();
  await db3.from('vendor_logins').update({ status: 'disabled' }).eq('vendor_id', V2);
  assertEquals((await call(d3, { action: 'login', user: 'other', password: 'Other999' })).body, { error: 'wrong' }, 'disabled reads wrong');
  await db3.from('vendor_logins').update({ status: 'active', secret_id: null }).eq('vendor_id', V2);
  assertEquals((await call(d3, { action: 'login', user: 'other', password: 'Other999' })).body, { error: 'wrong' }, 'no password reads wrong');
  await db3.from('vendors').update({ status: 'inactive' }).eq('id', V1);
  const tokV1 = await signToken(SECRET, { sub: V1, scope: 'full', iat: NOW_SEC, exp: NOW_SEC + 3600 });
  assertEquals((await call(d3, { action: 'me' }, tokV1)).res.status, 401, 'an inactive maker has no session');
  assertEquals((await call(deps, { action: 'login', user: '', password: 'x' })).res.status, 400);
  // the other maker signs in straight (own password, nothing to change)
  const { deps: d2 } = setup();
  r = await call(d2, { action: 'login', user: 'bian.eg', password: 'Bian2026' });
  assertEquals([r.res.status, r.body.ok, r.body.must_change, r.body.name], [200, true, true, 'بيان إيجيبت']);
  const first = r.body.token;
  assertEquals((await call(d2, { action: 'me' }, first)).body, { error: 'must_change' }, 'a first token opens nothing but set_password');
  assertEquals((await call(d2, { action: 'set_password', password: 'weak' }, first)).body.error, 'weak_password');
  r = await call(d2, { action: 'set_password', password: 'MyOwn2026' }, first);
  assertEquals([r.res.status, r.body.ok], [200, true]); const full = r.body.token;
  assertEquals((await call(d2, { action: 'me' }, full)).res.status, 200);
  assertEquals((await call(d2, { action: 'set_password', password: 'Again2026' }, full)).body, { error: 'use_change_password' }, 'a signed-in maker changes the password with the current one only');
  assertEquals((await call(d2, { action: 'me' })).res.status, 401, 'no token');
  assertEquals((await call(d2, { action: 'me' }, 'garbage')).res.status, 401);
  // a token made before the password change is dead; a disabled login ends the session too
  const stale = await signToken(SECRET, { sub: V1, scope: 'full', iat: NOW_SEC - 600, exp: NOW_SEC + 3600 });
  d2.db.rows('vendor_logins'); // (sanity: the fake holds the rows)
  const { data: row } = await d2.db.from('vendor_logins').select('vendor_id, password_set_at').eq('vendor_id', V1).maybeSingle();
  if (!row.password_set_at) await d2.db.from('vendor_logins').update({ password_set_at: NOW }).eq('vendor_id', V1);
  assertEquals((await call(d2, { action: 'me' }, stale)).res.status, 401, 'a token older than the password change');
  await d2.db.from('vendor_logins').update({ status: 'disabled' }).eq('vendor_id', V1);
  assertEquals((await call(d2, { action: 'me' }, full)).res.status, 401, 'a disabled login');
  await d2.db.from('vendor_logins').update({ status: 'active' }).eq('vendor_id', V1);
  // the old password is gone, the new one signs in with a full token
  assertEquals((await call(d2, { action: 'login', user: 'bian.eg', password: 'Bian2026' })).res.status, 401);
  r = await call(d2, { action: 'login', user: 'bian.eg', password: 'MyOwn2026' }); assertEquals([r.body.ok, r.body.must_change], [true, false]);
  assert(!JSON.stringify(rpcLog).includes('Bian2026'), 'the log of the fake keeps no password (sanity of the test itself)');
});

Deno.test('orders (Safwat 24 Dec): this month and the five before it, whole — «مبيعاتك آخر 6 شهور» counts them — and each order on its Cairo day', async () => {
  // NOW is in October 2026: from 1 May. An order of 1 May at 01:30 in Cairo is still 30 April in UTC; one of 30 April at noon is out
  const { deps } = setup({ more: {
    orders: [{ id: 1, number: '1', status: 'مكتمل', placed_at: '2026-04-30T22:30:00Z' }, { id: 2, number: '2', status: 'مكتمل', placed_at: '2026-04-30T09:00:00Z' }, { id: 3, number: '3', status: 'مكتمل', placed_at: '2026-07-10T22:30:00+00:00' }],
    sub_orders: [], order_items: [1, 2, 3].map((n) => ({ id: n, order_id: n, sub_order_id: null, vendor_id: V1, name: 'P' + n, qty: 1, total: 10, status: '' })) } });
  const tokenV1 = await signToken(SECRET, { sub: V1, scope: 'full', iat: NOW_SEC, exp: NOW_SEC + 3600 });
  const r = await call(deps, { action: 'orders' }, tokenV1);
  assertEquals(r.body.rows.map((x: any) => [x.order, x.placed]), [['3', '2026-07-11'], ['1', '2026-05-01']]);
  assertEquals(r.body.since, '2026-05-01');
});

Deno.test('me / orders / account: the maker\'s own rows only — his brands (store + owned), his bank masked, his lines of the last six months with the delay rule, his ledger and last withdrawals; nothing of the other maker, no customer field', async () => {
  const { deps } = setup();
  const full = (await call(deps, { action: 'login', user: 'other', password: 'Other999' })).body.token;
  const tokenV1 = await signToken(SECRET, { sub: V1, scope: 'full', iat: NOW_SEC, exp: NOW_SEC + 3600 });
  let r = await call(deps, { action: 'me' }, tokenV1);
  assertEquals(r.res.status, 200);
  assertEquals(r.body.v, { id: V1, name: 'بيان إيجيبت', phone: '01000000011', email: 'bian.dev@ibtekr.local', status: 'active', lead: 7, cap: null, joined: null });
  assertEquals(r.body.login, { username: 'bian.eg', ownPassword: false, mustChange: true, lastLoginAt: null });
  assertEquals(r.body.brands.map((b: any) => b.name).sort(), ['Bian', 'Old Brand']);
  assertEquals(r.body.bank, { method: 'bank', holder: 'Bian Egypt', bankName: 'NBE', iban: '•••• •••• •••• 0002', account: null, wallet: '•••• •••• •••• 0011' });
  assert(!JSON.stringify(r.body).includes('EG380019000500000000263180002'), 'no IBAN in clear');
  r = await call(deps, { action: 'orders' }, tokenV1);
  assertEquals(r.body.rows.map((x: any) => [x.order, x.n, x.prod, x.open, x.delivery, x.age]), [['181668', '181669', 'Cushion', true, 'late', 12], ['180686', '180687', 'Vase', false, 'ok', 24]], 'his two lines of the last six months (confirmed 10 days ago — the owner 15 Nov: from the confirmation —, past the 7 making days = late); the June one is out, the other maker\'s line is out');
  assert(!JSON.stringify(r.body).includes('سلوى') && !JSON.stringify(r.body).includes('0120000') && !JSON.stringify(r.body).includes('Other thing'));
  r = await call(deps, { action: 'account' }, tokenV1);
  assertEquals(r.body.ledger, { dokan: 5000, deposits: 1000, transport: 150, other: 0, carry: 100, net: 3750, status: 'ليك' });
  assertEquals(r.body.withdrawals, [{ id: 501, amount: 2000, status: 'approved', method: 'bank', at: '2026-10-20T10:00:00', cash: 1400 }]);
  // the other maker through his own token sees his own
  r = await call(deps, { action: 'account' }, full); assertEquals(r.body.ledger.dokan, 0); assertEquals(r.body.dokan, false); assertEquals(r.body.ledger.deposits, 9999);
  r = await call(deps, { action: 'me' }, full); assertEquals(r.body.brands, [{ name: 'Rope' }]); assertEquals(r.body.bank, null);
});

Deno.test('bank_request: a ticket for «الحسابات» opened by «بوابة المبتكر», one open at a time; a second ask answers the same ticket; the log carries the uuid and the ticket id only', async () => {
  const { db, deps } = setup();
  const tokenV1 = await signToken(SECRET, { sub: V1, scope: 'full', iat: NOW_SEC, exp: NOW_SEC + 3600 });
  let r = await call(deps, { action: 'bank_request', note: '  غيّرت البنك <b>  ' }, tokenV1);
  assertEquals([r.res.status, r.body.ok], [200, true]); const id = r.body.id;
  const t = db.rows('tickets').find((x: any) => x.id === id);
  assertEquals([t.type, t.title, t.priority, t.assignee_role, t.vendor_id, t.vendor, t.created_by, t.created_by_name, t.created_by_role, t.status], ['vendor', 'طلب تعديل الحساب البنكي — بيان إيجيبت', 'normal', 'الحسابات', V1, 'بيان إيجيبت', null, 'بوابة المبتكر', 'بوابة المبتكر', 'open']);
  assertMatch(t.description, /غيّرت البنك b/); assert(!t.description.includes('<b>'));
  assertEquals(db.rows('ticket_events').filter((e: any) => e.ticket_id === id).map((e: any) => e.kind), ['event', 'message']);
  r = await call(deps, { action: 'bank_request' }, tokenV1);
  assertEquals(r.body, { ok: true, id, existing: true });
  assertEquals(db.rows('tickets').length, 1);
  assertEquals(db.rows('activity_log').map((x: any) => [x.action, x.entity_id, x.new_value]), [['portal.bank_request', V1, String(id)]]);
});

Deno.test('change_password: the current one checked through vendor_login_check, then set_own; a wrong current → 401', async () => {
  const { deps } = setup();
  const full = (await call(deps, { action: 'login', user: 'other', password: 'Other999' })).body.token;
  assertEquals((await call(deps, { action: 'change_password', current: 'bad', password: 'NewOne2026' }, full)).body, { error: 'wrong' });
  assertEquals((await call(deps, { action: 'change_password', current: 'Other999', password: 'short' }, full)).body.error, 'weak_password');
  const r = await call(deps, { action: 'change_password', current: 'Other999', password: 'NewOne2026' }, full);
  assertEquals([r.res.status, r.body.ok, typeof r.body.token], [200, true, 'string']);
  assertEquals((await call(deps, { action: 'login', user: 'other', password: 'NewOne2026' })).body.ok, true);
});

Deno.test('reset_request: the same 200 for a known and an unknown user; the mail goes out through Resend for a known one when the key is set (the link carries the token in the hash, no username); without the key mode team and no mail; reset by token sets the password and signs in, a spent or bad token → 404', async () => {
  const { deps, mails, resets } = setup({ resend: true });
  let r = await call(deps, { action: 'reset_request', user: 'nobody@x.test' }); assertEquals([r.res.status, r.body], [200, { ok: true, mode: 'email' }]); assertEquals(mails.length, 0);
  r = await call(deps, { action: 'reset_request', user: 'BIAN.EG' }); assertEquals(r.body, { ok: true, mode: 'email' });
  assertEquals(mails.length, 1); assertEquals(mails[0].body.to, ['bian.dev@ibtekr.local']); assertEquals(mails[0].body.from, 'alerts@ibtekr.club');
  assertMatch(mails[0].body.html, /https:\/\/ops\.test\/portal\.html#portal-reset\/abab/); assert(!mails[0].body.html.includes('bian.eg'));
  const token = resets[0].token;
  assertEquals((await call(deps, { action: 'reset', token: 'zz', password: 'Fresh5678' })).res.status, 404);
  assertEquals((await call(deps, { action: 'reset', token, password: 'short' })).body.error, 'weak_password');
  r = await call(deps, { action: 'reset', token, password: 'Fresh5678' });
  assertEquals([r.res.status, r.body.ok, r.body.name, typeof r.body.token], [200, true, 'بيان إيجيبت', 'string']);
  assertEquals((await call(deps, { action: 'reset', token, password: 'Fresh5678' })).res.status, 404, 'spent');
  assertEquals((await call(deps, { action: 'login', user: 'bian.eg', password: 'Fresh5678' })).body.ok, true);
  const { deps: noMail, mails: m2 } = setup();
  r = await call(noMail, { action: 'reset_request', user: 'bian.eg' }); assertEquals(r.body, { ok: true, mode: 'team' }); assertEquals(m2.length, 0);
});

Deno.test('the door: an unknown action, bad JSON, GET', async () => {
  const { deps } = setup();
  assertEquals((await call(deps, { action: 'drop' })).res.status, 400);
  assertEquals((await handler(new Request('http://x/portal', { method: 'POST', body: '{' }), deps)).status, 400);
  assertEquals((await handler(new Request('http://x/portal', { method: 'GET' }), deps)).status, 405);
});

// ---------------------------------------------------------------- the portal v2 (0287): products and requests — his own only
function setupV2(fail?: (call: any) => any) {
  return setup({ fail, more: {
    products: [
      { id: 301, sku: 'IBTBI0999', name: 'Cushion', image_url: null, vendor_id: V1, price: 1000, status: 'publish', lang: 'en', category_ids: [5], total_sales: 3 },
      { id: 302, sku: 'IBTBI0999', name: 'خدادية', vendor_id: V1, price: 1000, status: 'publish', lang: 'ar' },
      { id: 303, sku: 'IBTRO1000', name: 'Rope', vendor_id: V2, price: 500, status: 'publish', lang: 'en' }],
    product_stock: [{ sku: 'IBTBI0999', maker_ready: 4 }],
    vendor_rates: [{ id: 1, vendor_id: V1, rate: 30, flat: 0, since: '2026-01-01', commission_type: 'fixed' }], // «سعر المبتكر» 700 for the 1,000 Cushion
    portal_requests: [{ id: 900, vendor_id: V2, kind: 'other', details: { text: 'x' }, summary: 'طلب الآخر', status: 'pending', created_at: NOW }],
  } });
}
const fullTok = (v = V1) => signToken(SECRET, { sub: v, scope: 'full', iat: NOW_SEC, exp: NOW_SEC + 3600 });

Deno.test('v2 products: his English rows with the maker-ready stock, not his twin or another maker', async () => {
  const { deps } = setupV2();
  const { res, body } = await call(deps, { action: 'products' }, await fullTok());
  assertEquals(res.status, 200);
  assertEquals(body.products.map((p: any) => p.id), [301]); assertEquals(body.products[0].stock, 4);
});

Deno.test('v2 request_create: checked against his own data, stored as his row, logged with the kind only', async () => {
  const { deps, db } = setupV2(); const tok = await fullTok();
  let r = await call(deps, { action: 'request_create', kind: 'price', input: { items: [{ id: 303, to: 600 }], reason: 'cost' } }, tok);
  assertEquals([r.res.status, r.body.field], [400, 'items'], 'another maker\'s product');
  r = await call(deps, { action: 'request_create', kind: 'price', input: { items: [{ id: 301, to: 1100 }], reason: 'cost' } }, tok); // his price 700 → 1,100
  assertEquals(r.res.status, 200); assertEquals(r.body.request.status, 'pending');
  const row = db.rows('portal_requests').find((x: any) => x.id === r.body.request.id);
  assertEquals(row.vendor_id, V1); assertEquals(row.details.items[0].to, 1100);
  const log = db.rows('activity_log').find((x: any) => x.action === 'portal.req.create');
  assertEquals(log.new_value, { kind: 'price' });
  r = await call(deps, { action: 'request_create', kind: 'withdraw', input: { amount: 99999 } }, tok);
  assertEquals(r.body.error, 'over');
  r = await call(deps, { action: 'request_create', kind: 'hack', input: {} }, tok);
  assertEquals(r.body.field, 'kind');
  // «ملاحظات لفريق إبتكر»: kept on the row, never with a run of digits (an account or a phone)
  r = await call(deps, { action: 'request_create', kind: 'price', input: { items: [{ id: 301, to: 900 }], reason: 'cost', note: 'كلموني 0100 123 4567' } }, tok);
  assertEquals([r.res.status, r.body.field], [400, 'note']);
  r = await call(deps, { action: 'request_create', kind: 'price', input: { items: [{ id: 301, to: 900 }], reason: 'cost', note: 'الخامة زادت من المورد' } }, tok);
  assertEquals(r.res.status, 200);
  assertEquals(db.rows('portal_requests').find((x: any) => x.id === r.body.request.id).details.note, 'الخامة زادت من المورد');
});

Deno.test('v2 request_create newprod: pictures by their bytes into portal-files, a fake picture refused', async () => {
  const { deps, db } = setupV2(); const tok = await fullTok();
  const head = new Uint8Array(40); head.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 3, 0x20, 0, 0, 2, 0x58]); // an 800×600 PNG header
  const png = 'data:image/png;base64,' + btoa(String.fromCharCode(...head));
  const input = { products: [{ name: 'كرسي', cat: 'أثاث', vars: [{ color: 'أسود', price: 900, pic: 0 }] }] };
  let r = await call(deps, { action: 'request_create', kind: 'newprod', input, pics: ['data:image/png;base64,' + btoa('<svg/>')] }, tok);
  assertEquals(r.body.field, 'pics');
  r = await call(deps, { action: 'request_create', kind: 'newprod', input, pics: [png] }, tok);
  assertEquals(r.res.status, 200);
  const row = db.rows('portal_requests').find((x: any) => x.id === r.body.request.id);
  assertMatch(row.details.pics[0], new RegExp('^' + V1 + '/\\d+-0\\.png$'));
});

Deno.test('v2 requests / request_cancel: his list only; cancel his pending one, never another maker\'s', async () => {
  const { deps, db } = setupV2(); const tok = await fullTok();
  const made = await call(deps, { action: 'request_create', kind: 'lead', input: { days: 12 } }, tok);
  const list = await call(deps, { action: 'requests' }, tok);
  assertEquals(list.body.requests.map((x: any) => x.id), [made.body.request.id]);
  assert(!('decided_by' in list.body.requests[0]));
  let r = await call(deps, { action: 'request_cancel', id: 900 }, tok);
  assertEquals(r.res.status, 409, 'another maker\'s request');
  assertEquals(db.rows('portal_requests').find((x: any) => x.id === 900).status, 'pending');
  r = await call(deps, { action: 'request_cancel', id: made.body.request.id }, tok);
  assertEquals(r.res.status, 200);
  r = await call(deps, { action: 'request_cancel', id: made.body.request.id }, tok);
  assertEquals(r.res.status, 409, 'no longer pending');
  assertEquals((await call(deps, { action: 'requests' })).res.status, 401, 'no token');
});

Deno.test('v2 withdraw (security review): a failed read blocks the request; a second pending one is refused', async () => {
  const broken = setupV2((c: any) => (c.table === 'acc_vendor_moves' ? { code: '57014', message: 'timeout' } : null));
  let r = await call(broken.deps, { action: 'request_create', kind: 'withdraw', input: { amount: 1000 } }, await fullTok());
  assertEquals([r.res.status, r.body.error], [503, 'try_again']);
  assertEquals(broken.db.rows('portal_requests').filter((x: any) => x.kind === 'withdraw').length, 0);
  const { deps } = setupV2(); const tok = await fullTok();
  r = await call(deps, { action: 'request_create', kind: 'withdraw', input: { amount: 1000 } }, tok);
  assertEquals(r.res.status, 200);
  r = await call(deps, { action: 'request_create', kind: 'withdraw', input: { amount: 600 } }, tok);
  assertEquals(r.body.error, 'pending');
});

// Safwat 29 Dec («لما مبتكر يعمل طلب سحب من لوحة المبتكرين … يبقي يظهر طلب سحب في الحسابات»): the request is made on Dokan at once,
// pending — the accounts page shows it with «موافقة» / «رفض»; the portal request closes «done» with its number. A stop leaves it pending.
function dokanWd(bank: boolean, posts: any[]) {
  return async (url: string, init: any = {}) => {
    const u = new URL(url); const method = init.method ?? 'GET';
    if (method === 'GET' && u.pathname.endsWith('/dokan/v1/stores/11/stats')) return new Response(JSON.stringify({ others: { balance: 5000 } }), { status: 200 });
    if (method === 'GET' && u.pathname.endsWith('/dokan/v1/stores/11')) return new Response(JSON.stringify({ id: 11, payment: { bank: bank ? { ac_name: 'Bian', iban: 'EG000000000000000000000000001' } : {} } }), { status: 200 });
    if (method === 'POST' && u.pathname.endsWith('/dokan/v1/withdraw')) { const b = JSON.parse(init.body); posts.push(b); return new Response(JSON.stringify({ id: 777, user_id: b.user_id, amount: String(b.amount), status: 'pending', method: 'bank', created: '2026-10-25 14:00:00' }), { status: 201 }); }
    return new Response('{"code":"rest_no_route"}', { status: 404 });
  };
}
Deno.test('v2 withdraw on Dokan (Safwat 29 Dec): with the push on, the request is made on Dokan pending and mirrored; the portal request is done with its number', async () => {
  const { deps, db } = setupV2(); const posts: any[] = [];
  const on = { ...deps, env: { ...deps.env, WOO_PUSH_ENABLED: '1' }, fetch: dokanWd(true, posts) as any };
  const r = await call(on, { action: 'request_create', kind: 'withdraw', input: { amount: 1000 } }, await fullTok());
  assertEquals(r.res.status, 200);
  assertEquals([r.body.request.status, r.body.request.reply], ['done', 'اتعمل طلب سحب في «حسابات المبتكرين» — مستني موافقة الحسابات']);
  assertEquals(posts, [{ user_id: 11, amount: 1000, method: 'bank', note: 'طلب سحب من بوابة المبتكر' }]);
  const wd = db.rows('dokan_withdrawals').find((x: any) => x.id === 777);
  assertEquals([wd.vendor_id, wd.status, Number(wd.amount)], [V1, 'pending', 1000]);
  assertEquals(db.rows('portal_requests').find((x: any) => x.id === r.body.request.id).details.wd, 777);
  // the next one: a Dokan request is pending now — refused like a pending portal one
  const again = await call(on, { action: 'request_create', kind: 'withdraw', input: { amount: 500 } }, await fullTok());
  assertEquals(again.body.error, 'pending');
});
Deno.test('v2 withdraw on Dokan: the whole Dokan balance with piasters is not «over the balance» (5,155.40 × 100 floored to 5,155.39 on live; 512.05 here)', async () => {
  const { deps } = setupV2(); const posts: any[] = [];
  const base = dokanWd(true, posts);
  const f = async (url: string, init: any = {}) => (new URL(url).pathname.endsWith('/stores/11/stats') ? new Response(JSON.stringify({ others: { balance: '512.05' } }), { status: 200 }) : base(url, init));
  const r = await call({ ...deps, env: { ...deps.env, WOO_PUSH_ENABLED: '1' }, fetch: f as any }, { action: 'request_create', kind: 'withdraw', input: { amount: 512.05 } }, await fullTok());
  assertEquals([r.res.status, r.body.request?.status], [200, 'done']);
  assertEquals(posts.map((p) => p.amount), [512.05]);
});
Deno.test('v2 withdraw on Dokan: no bank on the store, or the push off → nothing on Dokan, the portal request stays pending for the team', async () => {
  for (const [push, bank] of [['1', false], [undefined, true]] as const) {
    const { deps, db } = setupV2(); const posts: any[] = [];
    const env: any = { ...deps.env }; if (push) env.WOO_PUSH_ENABLED = push;
    const r = await call({ ...deps, env, fetch: dokanWd(bank, posts) as any }, { action: 'request_create', kind: 'withdraw', input: { amount: 1000 } }, await fullTok());
    assertEquals([r.res.status, r.body.request.status, r.body.request.reply ?? null], [200, 'pending', null], 'no marker left: the team settles it as before');
    assertEquals(posts.length, 0);
    assertEquals(db.rows('dokan_withdrawals').filter((x: any) => x.vendor_id === V1 && x.status === 'pending').length, 0);
  }
});

Deno.test('v2 withdraw on Dokan: Dokan not answering the request (an unknown outcome) → the portal request stays pending and says so to the team', async () => {
  const { deps, db } = setupV2(); const posts: any[] = []; const base = dokanWd(true, posts);
  const flaky = async (url: string, init: any = {}) => ((init.method ?? 'GET') === 'POST' ? new Response('{"code":"x"}', { status: 502 }) : base(url, init));
  const r = await call({ ...deps, env: { ...deps.env, WOO_PUSH_ENABLED: '1' }, fetch: flaky as any }, { action: 'request_create', kind: 'withdraw', input: { amount: 1000 } }, await fullTok());
  assertEquals(r.res.status, 200);
  const row = db.rows('portal_requests').find((x: any) => x.id === r.body.request.id);
  assertEquals([row.status, row.reply], ['pending', 'اتبعت لـ Dokan ومااتأكدش — راجع «حسابات المبتكرين» قبل أي طلب سحب تاني']);
  const log = db.rows('woo_sync_log').find((x: any) => x.entity === 'dokan_withdrawals');
  assertEquals([log.kind, log.result], ['push', 'error']);  // the maker cannot cancel it and ask again while it may stand on Dokan
  const c = await call(deps, { action: 'request_cancel', id: row.id }, await fullTok());
  assertEquals([c.res.status, c.body.error], [409, 'checking']);
});

Deno.test('v2 ledger (decision 8): Dokan\'s share and transfer + our moves, the order number for his sub-order, no note; Dokan down = the moves still show', async () => {
  const dokanFetch = (down: boolean) => async (url: string) => {
    const u = new URL(url);
    if (down) return new Response('{"code":"x"}', { status: 500 });
    if (u.pathname.endsWith('/admin/report-logs')) return new Response(JSON.stringify([{ vendor_id: 11, order_id: 181669, order_status: 'wc-completed', vendor_earning: '700', date: '2026-10-20 10:00:00' }, { vendor_id: 12, order_id: 181670, order_status: 'wc-completed', vendor_earning: '50' }]), { status: 200 });
    if (u.pathname.endsWith('/reports/withdraws')) return new Response('[]', { status: 200 });
    if (u.pathname.endsWith('/stores/11/stats')) return new Response(JSON.stringify({ others: { balance: 5000 } }), { status: 200 });
    return new Response('[]', { status: 200 });
  };
  for (const down of [false, true]) {
    const s = setup(); const deps = { ...s.deps, fetch: dokanFetch(down) as any };
    const r = await call(deps, { action: 'ledger', from: '2026-10-01', to: '2026-10-31' }, await fullTok());
    assertEquals(r.res.status, 200);
    assertEquals(r.body.dokan, down ? 'down' : 'ok');
    const kinds = r.body.rows.map((x: any) => x.kind);
    assert(kinds.includes('transport') && kinds.includes('deposit'), 'our moves on him in the range');
    if (!down) { const sh = r.body.rows.find((x: any) => x.kind === 'share'); assertEquals([sh.amount, sh.order], [700, '181668']); assert(!r.body.rows.some((x: any) => x.sub === 181670), 'another maker\'s row'); }
    assert(!JSON.stringify(r.body).includes('9999'), 'another maker\'s move');
  }
  const bad = await call(setup().deps, { action: 'ledger', from: '2025-01-01', to: '2026-10-31' }, await fullTok());
  assertEquals(bad.res.status, 400);
});

Deno.test('v2 line_status (decision 11): his open line «قيد التنفيذ» ↔ «جاهز للشحن» only — never another maker\'s, a closed order or a team route', async () => {
  const { deps, db } = setup(); const tok = await fullTok();
  let r = await call(deps, { action: 'line_status', id: 11, status: 'جاهز للشحن' }, tok);
  assertEquals([r.res.status, r.body.status], [200, 'جاهز للشحن']);
  assertEquals(db.rows('order_items').find((x: any) => x.id === 11).status, 'جاهز للشحن');
  assertEquals(db.rows('activity_log').find((x: any) => x.action === 'portal.line.status').new_value, { from: 'قيد التنفيذ', to: 'جاهز للشحن' });
  r = await call(deps, { action: 'line_status', id: 11, status: 'قيد التنفيذ' }, tok); assertEquals(r.res.status, 200, 'back to «قيد التنفيذ»');
  r = await call(deps, { action: 'line_status', id: 11, status: 'جاهز للشحن من المبتكر للعميل' }, tok); assertEquals(r.res.status, 409, 'the team\'s route');
  r = await call(deps, { action: 'line_status', id: 12, status: 'جاهز للشحن' }, tok); assertEquals(r.res.status, 404, 'another maker\'s line');
  r = await call(deps, { action: 'line_status', id: 13, status: 'جاهز للشحن' }, tok); assertEquals(r.res.status, 409, 'a shipped line');
});

Deno.test('the pilot (Safwat 23 Dec — «مؤكد جديد»): a line nobody set yet starts on a confirmed order (an empty status or null), never on one not confirmed', async () => {
  const s = setup({ more: {
    orders: [{ id: 190001, number: '190001', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', confirm_at: '2026-10-30', placed_at: '2026-10-29T10:00:00Z' },
      { id: 190002, number: '190002', status: 'جاري التنفيذ', confirm: 'في انتظار الرد', placed_at: '2026-10-29T10:00:00Z' }],
    order_items: [{ id: 31, order_id: 190001, vendor_id: V1, name: 'Cushion', qty: 1, total: 500, status: '' },
      { id: 32, order_id: 190001, vendor_id: V1, name: 'Cushion', qty: 1, total: 500, status: null },
      { id: 33, order_id: 190002, vendor_id: V1, name: 'Cushion', qty: 1, total: 500, status: '' }],
  } });
  const tok = await fullTok();
  let r = await call(s.deps, { action: 'line_status', id: 31, status: 'قيد التنفيذ' }, tok);
  assertEquals([r.res.status, s.db.rows('order_items').find((x: any) => x.id === 31).status], [200, 'قيد التنفيذ']);
  r = await call(s.deps, { action: 'line_status', id: 32, status: 'جاهز للشحن' }, tok);
  assertEquals([r.res.status, s.db.rows('order_items').find((x: any) => x.id === 32).status], [200, 'جاهز للشحن'], 'a null status too');
  r = await call(s.deps, { action: 'line_status', id: 33, status: 'قيد التنفيذ' }, tok);
  assertEquals([r.res.status, r.body.error], [409, 'not_allowed'], 'an order not confirmed yet');
  assertEquals(s.db.rows('order_items').find((x: any) => x.id === 33).status, '');
  const o = await call(s.deps, { action: 'orders' }, tok);
  const L = o.body.rows.filter((x: any) => x.order === '190001' || x.order === '190002');
  assertEquals(L.map((x: any) => [x.id, x.confirmed]).sort(), [[31, true], [32, true], [33, false]]);
});

Deno.test('v2 products / price request (decision 9): «سعر المبتكر» from the rates on the server, no rate in the answer; a price request is in his price', async () => {
  const s = setup({ more: {
    products: [{ id: 301, sku: 'IBTBI0999', name: 'Cushion', vendor_id: V1, price: 1000, status: 'publish', lang: 'en', category_ids: [] }],
    vendor_rates: [{ id: 1, vendor_id: V1, rate: 30, flat: 0, since: '2026-01-01', commission_type: 'fixed' }],
  } });
  const tok = await fullTok();
  const r = await call(s.deps, { action: 'products' }, tok);
  assertEquals(r.body.products[0].mp, 700);
  assert(!/"rate"|commission/.test(JSON.stringify(r.body)), 'no rate goes out');
  let q = await call(s.deps, { action: 'request_create', kind: 'price', input: { items: [{ id: 301, to: 700 }], reason: 'cost' } }, tok);
  assertEquals(q.body.error, 'same', 'the same as his price now');
  q = await call(s.deps, { action: 'request_create', kind: 'price', input: { items: [{ id: 301, to: 800 }], reason: 'cost' } }, tok);
  assertEquals(q.res.status, 200);
  const row = s.db.rows('portal_requests').find((x: any) => x.id === q.body.request.id);
  assertEquals([row.details.items[0].from, row.details.items[0].to, row.details.basis], [700, 800, 'maker']);
});

Deno.test('orders (SF-020): the customer\'s photos come on the maker\'s own line, an hour and as a download, and never another maker\'s', async () => {
  const { deps } = setup();
  // the SQL's own answer, and the private bucket signing without a network
  const photos = [
    { id: 'p-1', line: 11, vendor: V1, name: 'photo', path: 'new/aa.jpg' },
    { id: 'p-2', line: 12, vendor: V2, name: 'photo', path: 'new/bb.jpg' },
  ];
  deps.db.rpc = async (name: string, args: any = {}) => {
    if (name !== 'shop_photos_lines') return { data: null, error: null };
    return { data: photos.filter((p) => String(p.vendor) === String(args.p_vendor)
      && (args.p_lines ?? []).includes(Number(p.line))), error: null };
  };
  deps.db.storage = { from: (bucket: string) => ({ createSignedUrl: async (path: string, secs: number, o: any) => ({
    data: { signedUrl: `https://st.test/${bucket}/${path}?s=${secs}&d=${encodeURIComponent(o?.download ?? '')}` } }) }) };
  const tokenV1 = await signToken(SECRET, { sub: V1, scope: 'full', iat: NOW_SEC, exp: NOW_SEC + 3600 });
  const r = await call(deps, { action: 'orders' }, tokenV1);
  const mine = r.body.rows.find((x: any) => x.id === 11);
  const other = r.body.rows.find((x: any) => x.id === 12);
  assertEquals(mine.photos, [{ id: 'p-1', url: 'https://st.test/shop-uploads/new/aa.jpg?s=3600&d=photo' }]);
  assertEquals(other, undefined, 'the other maker\'s line is not in this maker\'s rows at all');
});
