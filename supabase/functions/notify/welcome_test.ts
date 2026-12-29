// deno-lint-ignore-file no-explicit-any
// PW-001 v1 (docs/superpowers/plans/2026-12-29-portal-welcome.md): the makers' welcome message — the row of vendor_logins that the
// temporary password marked (welcome_due) is sent the text of its kind from the «المبتكرين» number, and the row says what came of
// it. No network: the makers' number is on the QR bridge (the row stays queued for it) or on Meta (the graph call is faked), the
// temporary password comes from the Vault's own door, and the text is the settings' over the default one.
import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { portalWelcome, type WelcomeTools } from './welcome.ts';
import { linksOf, makerSend, numbersOf } from '../_shared/cs-auto-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const V = '00000000-0000-4000-8000-000000000007'; const V2 = '00000000-0000-4000-8000-000000000008';
const NOW = '2026-11-08T08:00:00.000Z';
const PW = 'Temp12345';
const WA2 = { id: 'wa2', name: 'واتساب 2 — المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected' };
const META2 = { id: 'wa2', name: 'واتساب 2 — المبتكرين', audience: 'vendors', kind: 'meta', status: 'connected' };
const SETTINGS = [{ section: 'portal', data: {} }, { section: 'general', data: { company: 'شركة تجريبية' } }];
const login = (x: any = {}) => ({ vendor_id: V, username: 'art.craft', email: 'maker@x.test', status: 'active', must_change: true, secret_id: 'sec-1',
  password_set_at: '2026-11-08T07:00:00Z', welcome_due: 'new', welcome_kind: null, welcome_at: null, welcome_result: null, welcome_msg: null,
  last_login_at: null, updated_at: '2026-11-08T07:00:00Z', ...x });
const seed = (x: any = {}) => ({
  vendors: [{ id: V, name: 'آرت كرافت', phone: '01099999999', status: 'active', archived_at: null }],
  vendor_logins: [login()], cs_channels: [{ ...WA2 }], cs_conversations: [], cs_messages: [], settings: SETTINGS, ...x,
});
type Opt = { pw?: string | null; meta?: boolean; lastInAt?: string | null; graphFails?: boolean };
function setup(x: any = {}, o: Opt = {}) {
  const graph: any[] = [];
  const db = fakeDb(seed(x), { rpc: {
    cs_secret_get: ({ p_name }: any) => (o.meta && p_name === 'meta_wa_wa2' ? JSON.stringify({ token: 'wa-token-2', waba_id: '2', phone_id: '777' }) : null),
    vendor_login_temp_for_send: () => (o.pw === undefined ? PW : o.pw),
  } });
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    graph.push({ url, body: init.body ? JSON.parse(String(init.body)) : null });
    return o.graphFails ? new Response('{"error":{"code":131047}}', { status: 400, headers: { 'content-type': 'application/json' } })
      : new Response('{"messages":[{"id":"wamid.1"}]}', { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const deps = { env: {}, db, now: () => NOW, fetch: fetchFn as unknown as typeof fetch };
  return { db, deps, graph };
}
const tools = (x: Partial<WelcomeTools> = {}): WelcomeTools => ({ cap: async () => 20, template: 'ibtekr_alert', prefer: [null, null], portalUrl: 'https://portal.test/portal/', ...x });
const ctx = (settings: any = { portal: {}, general: { company: 'شركة تجريبية' } }) => ({ now: NOW, nowMs: Date.parse(NOW), settings });
const run = (s: ReturnType<typeof setup>, t: WelcomeTools = tools(), c: any = ctx()) => portalWelcome(s.deps as any, c, t);
const lg = (s: any, id = V) => s.db.rows('vendor_logins').find((r: any) => r.vendor_id === id) || {}; // the table has no id of its own

Deno.test('PW-001 1: a new account on the makers\' number on the bridge — one queued message with the filled text, and the row says queued', async () => {
  const s = setup();
  const out = await run(s);
  assertEquals([out.picked, out.queued, out.sent, out.failed], [1, 1, 0, 0]);
  const conv = s.db.rows('cs_conversations'); assertEquals(conv.map((c: any) => [c.channel, c.seg, c.vendor_id, c.external_id]), [['wa2', 'vendors', V, '01099999999']]);
  const msg = s.db.rows('cs_messages');
  assertEquals(msg.length, 1);
  assertEquals([msg[0].conversation_id, msg[0].kind, msg[0].delivery, msg[0].author, msg[0].meta.notif], [conv[0].id, 'auto', 'queued', null, 'portal-welcome']);
  assertEquals(msg[0].text, 'أهلًا آرت كرافت\nدلوقتي على شركة تجريبية تقدر تتابع أوردراتك من اللينك ده:\nhttps://portal.test/portal/\n\nبيانات الدخول:\nاسم المستخدم: art.craft\nالباسورد المؤقت: Temp12345\n\nأول ما تدخل هيطلب منك تعمل باسورد جديد.');
  const row = lg(s);
  assertEquals([row.welcome_due, row.welcome_result, row.welcome_kind, row.welcome_msg, row.welcome_at], [null, 'queued', 'new', msg[0].id, NOW]);
});

Deno.test('PW-001 2: the makers\' number on Meta — the message goes out at once and the row says sent', async () => {
  const s = setup({ cs_channels: [{ ...META2 }] }, { meta: true, lastInAt: '2026-11-08T07:30:00Z' });
  const out = await run(s);
  assertEquals([out.sent, out.queued], [1, 0]);
  assertEquals(s.graph.length, 1);
  assertEquals(s.graph[0].url, 'https://graph.facebook.com/v25.0/777/messages');
  assert(JSON.stringify(s.graph[0].body).includes('Temp12345'), 'the password travels in the message itself');
  assertEquals(s.db.rows('cs_messages').map((m: any) => [m.delivery, m.external_id]), [['sent', 'wamid.1']]);
  assertEquals(lg(s).welcome_result, 'sent');
});

Deno.test('PW-001 3: no phone — no_phone, and no conversation is made for nothing', async () => {
  const s = setup({ vendors: [{ id: V, name: 'آرت كرافت', phone: null, status: 'active', archived_at: null }] });
  const out = await run(s);
  assertEquals([out.no_phone, out.queued], [1, 0]);
  assertEquals([s.db.rows('cs_conversations').length, s.db.rows('cs_messages').length], [0, 0]);
  assertEquals(lg(s).welcome_result, 'no_phone');
});

Deno.test('PW-001 4: no makers\' number linked — not_linked, nothing made', async () => {
  // the makers' number set to the auto-replies alone: the alerts have no makers' number to go out from (0283)
  const s = setup({ cs_channels: [{ id: 'wa2', name: 'واتساب 2 — المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected', uses: 'auto' }] });
  const out = await run(s);
  assertEquals([out.not_linked, out.queued], [1, 0]);
  assertEquals([s.db.rows('cs_conversations').length, s.db.rows('cs_messages').length], [0, 0]);
  assertEquals(lg(s).welcome_result, 'not_linked');
});

Deno.test('PW-001 5: an archived or stopped maker, or a stopped account — disabled, nothing made', async () => {
  const archived = setup({ vendors: [{ id: V, name: 'آرت كرافت', phone: '01099999999', status: 'active', archived_at: '2026-11-01T00:00:00Z' }] });
  assertEquals((await run(archived)).disabled, 1);
  const inactive = setup({ vendors: [{ id: V, name: 'آرت كرافت', phone: '01099999999', status: 'inactive', archived_at: null }] });
  assertEquals((await run(inactive)).disabled, 1);
  const stopped = setup({ vendor_logins: [login({ status: 'disabled' })] });
  assertEquals((await run(stopped)).disabled, 1);
  const gone = setup({ vendors: [] });
  assertEquals((await run(gone)).disabled, 1);
  for (const s of [archived, inactive, stopped, gone]) assertEquals([s.db.rows('cs_conversations').length, s.db.rows('cs_messages').length], [0, 0]);
});

Deno.test('PW-001 6: the day\'s cap is spent — capped and the row waits; it is not written twice; when the cap frees, it goes', async () => {
  const s = setup();
  const none = await run(s, tools({ cap: async () => 0 }));
  assertEquals(none.capped, 1);
  const row = lg(s);
  assertEquals([row.welcome_due, row.welcome_result], ['new', 'capped'], 'the row is not lost');
  const again = await run(s, tools({ cap: async () => 0 }));
  assertEquals(again.capped, 1);
  assertEquals(lg(s).welcome_at, NOW, 'the capped row is not marked again and again');
  const later = await run(s, tools({ cap: async () => 1 }));
  assertEquals([later.queued, later.capped], [1, 0]);
  assertEquals(s.db.rows('cs_messages').length, 1);
});

Deno.test('PW-001 7: no temporary password in the Vault — no_password, and no message', async () => {
  const s = setup({}, { pw: null });
  const out = await run(s);
  assertEquals([out.no_password, out.queued], [1, 0]);
  assertEquals([s.db.rows('cs_messages').length, s.db.rows('cs_conversations').length], [0, 0]);
  assertEquals(lg(s).welcome_result, 'no_password');
});

Deno.test('PW-001 8: the text the admin wrote is the one that goes, and a line whose variables are all empty is dropped', async () => {
  const text = 'أهلًا {المبتكر}\n{لينك_البوابة}\n{اسم_المستخدم} / {الباسورد}\n{الإيميل}';
  const s = setup({ vendor_logins: [login({ email: null })] });
  await run(s, tools(), ctx({ portal: { welcome: { new: { on: true, text } } }, general: { company: 'شركة تجريبية' } }));
  assertEquals(s.db.rows('cs_messages')[0].text, 'أهلًا آرت كرافت\nhttps://portal.test/portal/\nart.craft / Temp12345');
});

Deno.test('PW-001 9: the password lives in the message alone — not in the answer, not in a log, not in sync_state', async () => {
  const seen: string[] = []; const orig = { error: console.error, log: console.log, warn: console.warn };
  console.error = (...a: any[]) => { seen.push(a.map(String).join(' ')); }; console.log = console.error; console.warn = console.error;
  try {
    const s = setup({ vendor_logins: [login({ welcome_due: 'new' }), login({ vendor_id: V2, username: 'x.y', welcome_due: 'reset' })] });
    const out = await run(s);
    assert(out.queued >= 1);
    assertFalse(JSON.stringify(out).includes(PW), 'not in the answer');
    assertFalse(seen.join(' ').includes(PW), 'not in a log');
    assertFalse(JSON.stringify(s.db.rows('sync_state')).includes(PW), 'not in sync_state');
    assert(s.db.rows('cs_messages').some((m: any) => String(m.text).includes(PW)), 'only in the message itself');
  } finally { console.error = orig.error; console.log = orig.log; console.warn = orig.warn; }
});

Deno.test('PW-001 12: two runs on the same row — one message; the second finds nothing to take', async () => {
  const s = setup();
  const a = await run(s); const b = await run(s);
  assertEquals([a.queued, b.picked], [1, 0]);
  assertEquals(s.db.rows('cs_messages').length, 1);
});

Deno.test('PW-001 13: the bridge sent it before welcome_msg was written — the row still says sent', async () => {
  const s = setup();
  // the delivery comes back before the read: the message row says sent when welcome.ts looks at it
  const raced = { ...s.deps, from: undefined, db: { ...s.db, from: (t: string) => { const b = s.db.from(t); if (t !== 'cs_messages') return b;
    const sel = b.select.bind(b);
    b.select = (c: string) => { const q = sel(c); if (String(c) === 'delivery') { const th = q.then.bind(q); q.then = (ok: any, ko?: any) => th(() => ok({ data: [{ delivery: 'sent' }], error: null }), ko); } return q; };
    return b; } } };
  const out = await portalWelcome(raced as any, ctx(), tools());
  assertEquals([out.sent, out.queued], [1, 0]);
  assertEquals(lg(s).welcome_result, 'sent');
});

Deno.test('PW-001 14: makerSend returns the message\'s number in queued, sent and failed', async () => {
  const queued = setup();
  const nums = await numbersOf(queued.deps as any); const links = await linksOf(queued.deps as any, nums);
  const vendor = queued.db.row('vendors', V);
  const q = await makerSend(queued.deps as any, links, vendor, 'أهلًا', 'portal-welcome', 'ibtekr_alert', 'ar', { prefer: [null, null] });
  assertEquals([q.status, typeof q.msg], ['queued', 'string']);
  assertEquals(q.msg, queued.db.rows('cs_messages')[0].id);
  // on Meta, with the link: sent, and the same number
  const sent = setup({ cs_channels: [{ ...META2 }] }, { meta: true });
  const nums2 = await numbersOf(sent.deps as any); const links2 = await linksOf(sent.deps as any, nums2);
  const r2 = await makerSend(sent.deps as any, links2, sent.db.row('vendors', V), 'أهلًا', 'portal-welcome', 'ibtekr_alert', 'ar', { prefer: [null, null] });
  assertEquals([r2.status, r2.msg], ['sent', sent.db.rows('cs_messages')[0].id]);
  // the graph refuses: failed, and the number of the row that failed is still there
  const bad = setup({ cs_channels: [{ ...META2 }] }, { meta: true, graphFails: true });
  const nums3 = await numbersOf(bad.deps as any); const links3 = await linksOf(bad.deps as any, nums3);
  const r3 = await makerSend(bad.deps as any, links3, bad.db.row('vendors', V), 'أهلًا', 'portal-welcome', 'ibtekr_alert', 'ar', { prefer: [null, null] });
  assertEquals([r3.status, typeof r3.msg], ['failed', 'string']);
});
