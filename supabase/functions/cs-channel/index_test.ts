// deno-lint-ignore-file no-explicit-any
// cs-channel handler tests (phase 6.2): the webhook verification and signature, the deliveries (messages, echoes, receipts,
// comments) into the fake database of ../_test/fakes.ts, the members' actions (status, the page link through a fake Graph, send,
// private reply, hide). No network: a fake fetch routes «METHOD path» of graph.facebook.com.
import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { handler, signBody } from './index.ts';
import { ENV, NOW, fakeDb, unsign } from '../_test/fakes.ts';

const U = { admin: '00000000-0000-4000-8000-0000000000c1', reply: '00000000-0000-4000-8000-0000000000c2', view: '00000000-0000-4000-8000-0000000000c3', none: '00000000-0000-4000-8000-0000000000c4', part: '00000000-0000-4000-8000-0000000000c5', manage: '00000000-0000-4000-8000-0000000000c6', partm: '00000000-0000-4000-8000-0000000000c7' };
const MEMBERS: Record<string, { uid: string; admin?: boolean; view?: string; reply?: string; manage?: string }> = {
  'jwt-admin': { uid: U.admin, admin: true }, 'jwt-reply': { uid: U.reply, view: 'F', reply: 'F' }, 'jwt-view': { uid: U.view, view: 'P', reply: 'N' }, 'jwt-none': { uid: U.none, view: 'N', reply: 'N' },
  'jwt-part': { uid: U.part, view: 'P', reply: 'F' }, // sees the conversations assigned to them only
  'jwt-manage': { uid: U.manage, view: 'F', reply: 'F', manage: 'F' }, // 29 Nov: deletes comments
  'jwt-partm': { uid: U.partm, view: 'P', reply: 'F', manage: 'F' }, // manages, but sees only the conversations assigned to them
};
const SECRET = 'app-secret-0123456789abcdef';
const META_ENV = { ...ENV, META_APP_ID: '1234567890', META_APP_SECRET: SECRET, META_VERIFY_TOKEN: 'verify-me' };
const PAGE = { id: '111', name: 'Ibtekr Club', token: 'EAAB'.repeat(12), ig: { id: '777', username: 'ibtekr.club' } };
const CHANNELS = [
  { id: 'wa1', name: 'واتساب 1 · العملاء', audience: 'customers', kind: 'qr' }, { id: 'messenger', name: 'ماسنجر', audience: 'customers', kind: 'meta', cap_per_day: 1000 },
  { id: 'instagram', name: 'إنستجرام', audience: 'customers', kind: 'meta', cap_per_day: 1000 }, { id: 'tiktok', name: 'تيك توك', audience: 'customers', kind: 'none', cap_per_day: 0 },
];
type Route = { status?: number; body?: unknown } | ((call: GraphCall) => { status?: number; body?: unknown });
type GraphCall = { method: string; path: string; query: Record<string, string>; auth: string | null; body: any };
function fakeGraph(routes: Record<string, Route> = {}) {
  const calls: GraphCall[] = [];
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const h = new Headers(init.headers); const ct = h.get('content-type') ?? '';
    const body = !init.body ? undefined : ct.includes('json') ? JSON.parse(String(init.body)) : Object.fromEntries(new URLSearchParams(String(init.body)));
    const call: GraphCall = { method: init.method ?? 'GET', path: url.pathname.replace(/^\/v21\.0\//, ''), query: Object.fromEntries(url.searchParams), auth: h.get('authorization'), body };
    calls.push(call);
    const r = routes[`${call.method} ${call.path}`]; const reply = typeof r === 'function' ? r(call) : r;
    if (!reply) return new Response(JSON.stringify({ error: { message: 'no route', code: 100 } }), { status: 404 });
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}
type Opts = { seed?: Record<string, any[]>; env?: Record<string, string>; vault?: Record<string, string | null>; routes?: Record<string, Route>; fail?: (c: any) => any; dropAnswer?: (ids: string[]) => number };
function setup({ seed = {}, env = META_ENV, vault = {}, routes = {}, fail, dropAnswer }: Opts = {}) {
  const drops: string[][] = [];
  const rpc = {
    cs_secret_get: ({ p_name }: any) => { if (p_name !== 'meta_pages') throw new Error('unknown secret'); return vault.meta_pages ?? null; },
    cs_secret_set: ({ p_name, p_value }: any) => { if (p_name !== 'meta_pages') throw new Error('unknown secret'); if (p_value === null) delete vault.meta_pages; else vault.meta_pages = p_value; return null; },
    sync_secret_matches: ({ candidate }: any) => candidate === 'sync-secret-ok',
    cs_comments_drop: ({ p_ids }: any) => { drops.push(p_ids); return { messages: (dropAnswer ?? ((ids: string[]) => ids.length))(p_ids), conversations: 0 }; }, // 0176 (its SQL: rls_cs_comments_30d)
  };
  const db = fakeDb({ cs_channels: CHANNELS, ...seed }, { rpc, fail });
  const userDb = (jwt: string) => { const m = MEMBERS[jwt]; return fakeDb({}, { rpc: m ? { has_perm: ({ key }: any) => (key === 'cs.view' ? m.view ?? 'N' : key === 'cs.reply' ? m.reply ?? 'N' : key === 'cs.manage' ? m.manage ?? 'N' : 'N'), is_admin: () => m.admin ?? false } : {} }); };
  const g = fakeGraph(routes);
  const deps = { env, db, now: () => NOW, userDb, userId: async (jwt: string) => MEMBERS[jwt]?.uid ?? null, fetch: g.fetch };
  return { deps, db, vault, graph: g, drops };
}
const linked = () => ({ meta_pages: JSON.stringify({ page: PAGE, linked_by: U.admin, linked_at: NOW }) });
async function call(deps: any, body: unknown, jwt: string | null = 'jwt-reply') {
  const res = await handler(new Request('http://x/cs-channel', { method: 'POST', headers: { 'content-type': 'application/json', ...(jwt ? { authorization: 'Bearer ' + jwt } : {}) }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
async function deliver(deps: any, payload: unknown, opts: { secret?: string; raw?: string } = {}) {
  const raw = opts.raw ?? JSON.stringify(payload);
  const sig = await signBody(new TextEncoder().encode(raw), opts.secret ?? SECRET);
  const res = await handler(new Request('http://x/cs-channel', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig }, body: raw }), deps);
  return { res, body: await res.json() };
}
const msgEvent = (userId: string, mid: string, text: string, at: number, extra: any = {}) => ({ sender: { id: userId }, recipient: { id: '111' }, timestamp: at, message: { mid, text, ...extra } });
const page = (...messaging: any[]) => ({ object: 'page', entry: [{ id: '111', time: 1762000000000, messaging }] });
const T = 1762000000000;

Deno.test('GET: the verification answers the challenge for the right token only', async () => {
  const { deps } = setup();
  const ok = await handler(new Request('http://x/cs-channel?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=1234abc'), deps);
  assertEquals([ok.status, await ok.text()], [200, '1234abc']);
  assertEquals((await handler(new Request('http://x/cs-channel?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1'), deps)).status, 403);
  assertEquals((await handler(new Request('http://x/cs-channel?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=1'), setup({ env: { ...META_ENV, META_VERIFY_TOKEN: '' } }).deps)).status, 403);
  assertEquals((await handler(new Request('http://x/cs-channel', { method: 'PUT' }), deps)).status, 405);
});

Deno.test('webhook: no app secret → 500; a bad signature → 401; both logged without content; an unknown object → 200 ignored', async () => {
  const bare = setup({ env: { ...META_ENV, META_APP_SECRET: '' } });
  assertEquals((await deliver(bare.deps, page())).res.status, 500);
  assertEquals(bare.db.rows('cs_channel_events').map((r: any) => [r.status, r.error]), [['error', 'not_configured']]);
  const { deps, db } = setup();
  const bad = await deliver(deps, page(msgEvent('900', 'm.1', 'hi', T)), { secret: 'other-secret' });
  assertEquals([bad.res.status, bad.body], [401, { error: 'bad_signature' }]);
  assertEquals(db.rows('cs_messages').length, 0);
  const unknown = await deliver(deps, { object: 'user', entry: [] });
  assertEquals([unknown.res.status, unknown.body], [200, { status: 'ignored' }]);
  const junk = await deliver(deps, null, { raw: '{not json' });
  assertEquals(junk.res.status, 200);
  assertEquals(db.rows('cs_channel_events').map((r: any) => [r.status, r.error]), [['error', 'bad_signature'], ['ignored', 'unknown_object'], ['error', 'bad_json']]);
});

Deno.test('webhook: a Messenger message makes the customer (named from the profile), the contact, the conversation and the in message; a redelivery is a duplicate; a second message reopens; echoes, delivery and read receipts', async () => {
  const { deps, db, graph } = setup({ vault: linked(), routes: { 'GET 900': { body: { first_name: 'Noha', last_name: 'Hassan', id: '900' } } } });
  const first = await deliver(deps, page(msgEvent('900', 'm.1', 'الأوردر فين؟', T + 1000, { attachments: [{ type: 'image', payload: { url: 'https://cdn/x.jpg' } }] })));
  assertEquals([first.res.status, first.body], [200, { status: 'ok' }]);
  const cu = db.rows('cs_customers')[0];
  assertEquals([cu.name, cu.created_from, cu.source, cu.created_by, cu.phone], ['Noha Hassan', 'channel', 'ماسنجر', null, null]);
  assertEquals(db.rows('cs_contacts').map((c: any) => [c.customer_id, c.platform, c.external_id]), [[cu.id, 'messenger', '900']]);
  const v = db.rows('cs_conversations')[0];
  assertEquals([v.seg, v.platform, v.channel, v.customer_id, v.external_id, v.status, v.created_by], ['customers', 'messenger', 'messenger', cu.id, '900', 'جديدة', null]);
  const m = db.rows('cs_messages')[0];
  assertEquals([m.conversation_id, m.kind, m.text, m.external_id, m.delivery, m.author, m.created_at], [v.id, 'in', 'الأوردر فين؟', 'm.1', null, null, new Date(T + 1000).toISOString()]);
  assertEquals(m.meta.attachments, [{ type: 'image', url: 'https://cdn/x.jpg', title: null }]);
  assertEquals(graph.calls.map((c) => [c.method, c.path, c.auth]), [['GET', '900', 'Bearer ' + PAGE.token]]);
  assertEquals(db.rows('cs_channel_events').map((r: any) => [r.object, r.entry_id, r.status, r.summary]), [['page', '111', 'ok', { messages: 1 }]]);
  // the same delivery again: nothing new, no second profile call
  await deliver(deps, page(msgEvent('900', 'm.1', 'الأوردر فين؟', T + 1000)));
  assertEquals(db.rows('cs_messages').length, 1); assertEquals(db.rows('cs_customers').length, 1); assertEquals(graph.calls.length, 1);
  assertEquals(db.rows('cs_channel_events')[1].summary, { duplicates: 1 });
  // the team closes it; a new message reopens it «مستنية ردنا»
  await db.from('cs_conversations').update({ status: 'اتحلت' }).eq('id', v.id);
  await deliver(deps, page(msgEvent('900', 'm.2', 'لسه مستنية', T + 5000)));
  assertEquals(db.row('cs_conversations', v.id).status, 'مستنية ردنا'); assertEquals(db.rows('cs_messages').length, 2);
  // an echo of a reply sent from Meta's inbox → an out message without an author; the conversation waits for the customer
  await deliver(deps, page({ sender: { id: '111' }, recipient: { id: '900' }, timestamp: T + 6000, message: { mid: 'm.3', text: 'في الطريق', is_echo: true, app_id: 42 } }));
  const echo = db.rows('cs_messages').find((x: any) => x.external_id === 'm.3');
  assertEquals([echo.kind, echo.author, echo.delivery, echo.meta.echo, echo.text], ['out', null, 'sent', true, 'في الطريق']);
  assertEquals(db.row('cs_conversations', v.id).status, 'مستنية العميل');
  // our own send (the mid already on the row) echoes back: ignored
  await db.from('cs_messages').insert({ conversation_id: v.id, kind: 'out', text: 'تمام', author: U.reply, external_id: 'm.4', delivery: 'sent', created_at: new Date(T + 7000).toISOString() });
  const own = await deliver(deps, page({ sender: { id: '111' }, recipient: { id: '900' }, timestamp: T + 7000, message: { mid: 'm.4', text: 'تمام', is_echo: true } }));
  assertEquals(own.body, { status: 'ok' }); assertEquals(db.rows('cs_messages').length, 4);
  assertEquals(db.rows('cs_channel_events').at(-1).summary, { ignored: 1 });
  // our own send whose echo comes before the Send API's answer is written: the member's queued row takes the mid, no duplicate
  await db.from('cs_messages').insert({ id: 'd1000000-0000-4000-8000-0000000000aa', conversation_id: v.id, kind: 'out', text: 'هنبعته بكرة', author: U.reply, external_id: null, delivery: 'queued', created_at: new Date(T + 7100).toISOString() });
  await deliver(deps, page({ sender: { id: '111' }, recipient: { id: '900' }, timestamp: T + 7200, message: { mid: 'm.5', text: 'هنبعته بكرة', is_echo: true } }));
  assertEquals(db.rows('cs_messages').length, 5);
  assertEquals([db.row('cs_messages', 'd1000000-0000-4000-8000-0000000000aa').external_id, db.row('cs_messages', 'd1000000-0000-4000-8000-0000000000aa').delivery], ['m.5', 'sent']);
  await db.from('cs_messages').update({ delivery: 'read' }).eq('id', 'd1000000-0000-4000-8000-0000000000aa'); // out of the way of the receipts below
  // delivery up to a watermark, then read
  await deliver(deps, page({ sender: { id: '900' }, recipient: { id: '111' }, timestamp: T + 8000, delivery: { mids: ['m.3'], watermark: T + 6500 } }));
  assertEquals(db.rows('cs_messages').filter((x: any) => x.kind === 'out').map((x: any) => [x.external_id, x.delivery]), [['m.3', 'delivered'], ['m.4', 'sent'], ['m.5', 'read']]);
  await deliver(deps, page({ sender: { id: '900' }, recipient: { id: '111' }, timestamp: T + 9000, read: { watermark: T + 8000 } }));
  assertEquals(db.rows('cs_messages').filter((x: any) => x.kind === 'out').map((x: any) => [x.external_id, x.delivery]), [['m.3', 'read'], ['m.4', 'read'], ['m.5', 'read']]);
  // a receipt of an unknown thread, a postback: ignored
  const other = await deliver(deps, page({ sender: { id: '901' }, recipient: { id: '111' }, read: { watermark: T } }, { sender: { id: '900' }, recipient: { id: '111' }, postback: { payload: 'x' } }));
  assertEquals(other.body, { status: 'ok' }); assertEquals(db.rows('cs_channel_events').at(-1).status, 'ignored');
});

Deno.test('webhook: no page linked → nothing is written (ignored, not_linked); another page\'s entry → ignored (other_page); a profile the Graph cannot answer → the default name; an Instagram DM lands on the instagram channel with the handle', async () => {
  const { deps, db, graph } = setup({ routes: { 'GET 55': { body: { name: 'Noha', username: 'noha_h' } } } });
  assertEquals((await deliver(deps, page(msgEvent('900', 'm.1', 'hi', T)))).body, { status: 'ignored' });
  assertEquals([db.rows('cs_customers').length, db.rows('cs_messages').length, graph.calls.length], [0, 0, 0]);
  assertEquals(db.rows('cs_channel_events').map((r: any) => [r.status, r.error, r.summary]), [['ignored', 'not_linked', { entries: 1 }]]);
  const other = setup({ vault: linked(), routes: { 'GET 900': { status: 400, body: { error: { code: 100 } } } } });
  await deliver(other.deps, { object: 'page', entry: [{ id: '222', time: T, messaging: [msgEvent('900', 'm.1', 'hi', T)] }] });
  assertEquals(other.db.rows('cs_messages').length, 0);
  assertEquals(other.db.rows('cs_channel_events').map((r: any) => [r.entry_id, r.status, r.error]), [['222', 'ignored', 'other_page']]);
  await deliver(other.deps, page(msgEvent('900', 'm.1', 'hi', T)));
  assertEquals(other.db.rows('cs_customers')[0].name, 'عميل ماسنجر'); assertEquals(other.graph.calls.length, 1);
  const ig = setup({ vault: linked(), routes: { 'GET 55': { body: { name: 'Noha', username: 'noha_h' } } } });
  await deliver(ig.deps, { object: 'instagram', entry: [{ id: '777', time: 1762000000, messaging: [{ sender: { id: '55' }, recipient: { id: '777' }, timestamp: 1762000001, message: { mid: 'ig.1', text: 'بكام؟' } }] }] });
  const cu = ig.db.rows('cs_customers')[0]; const v = ig.db.rows('cs_conversations')[0];
  assertEquals([cu.name, cu.ig, cu.source], ['Noha', '@noha_h', 'إنستجرام']);
  assertEquals([v.platform, v.channel, v.external_id, v.handle], ['instagram', 'instagram', '55', '@noha_h']);
  assertEquals(ig.db.rows('cs_messages')[0].created_at, '2025-11-01T12:26:41.000Z'); // seconds → ms
});

Deno.test('webhook: Facebook feed comments → a comments conversation per post × commenter; the page\'s own reply is an echo on that thread; an edit updates the text; a removal of an id that is no comment id is ignored (a real one leaves the inbox — 29 Nov, below); Instagram comments on the instagram channel', async () => {
  const { deps, db } = setup({ vault: linked() });
  const feed = (value: any) => ({ object: 'page', entry: [{ id: '111', time: 1762000000, changes: [{ field: 'feed', value }] }] });
  await deliver(deps, feed({ item: 'comment', verb: 'add', comment_id: '111_c1', post_id: '111_p1', parent_id: '111_p1', from: { id: '42', name: 'Noha H' }, message: 'السعر؟', created_time: 1762000005 }));
  const v = db.rows('cs_conversations')[0];
  assertEquals([v.seg, v.platform, v.channel, v.external_id, v.handle, v.customer_id, v.status], ['comments', 'facebook', 'messenger', '111_p1:42', 'Noha H', null, 'جديدة']);
  const m = db.rows('cs_messages')[0];
  assertEquals([m.kind, m.text, m.external_id, m.meta.post_id, m.meta.from_id], ['in', 'السعر؟', '111_c1', '111_p1', '42']);
  assertEquals(db.rows('cs_customers').length, 0, 'a commenter is not a customer until a DM');
  await deliver(deps, feed({ item: 'comment', verb: 'add', comment_id: '111_c2', post_id: '111_p1', parent_id: '111_c1', from: { id: '111', name: 'Ibtekr Club' }, message: 'اتفضلي ع الخاص', created_time: 1762000006 }));
  const echo = db.rows('cs_messages')[1];
  assertEquals([echo.conversation_id, echo.kind, echo.author, echo.delivery, echo.meta.echo, echo.external_id], [v.id, 'out', null, 'sent', true, '111_c2']);
  assertEquals(db.rows('cs_conversations').length, 1);
  await deliver(deps, feed({ item: 'comment', verb: 'edited', comment_id: '111_c1', post_id: '111_p1', from: { id: '42', name: 'Noha H' }, message: 'السعر كام؟' }));
  assertEquals(db.rows('cs_messages')[0].text, 'السعر كام؟');
  await deliver(deps, feed({ item: 'comment', verb: 'remove', comment_id: '111_c1', post_id: '111_p1', from: { id: '42' } }));
  assertEquals(db.rows('cs_messages').length, 2);
  // a second comment of the same person on the same post joins the thread; another person opens a new one
  await deliver(deps, feed({ item: 'comment', verb: 'add', comment_id: '111_c3', post_id: '111_p1', parent_id: '111_p1', from: { id: '42', name: 'Noha H' }, message: 'طيب', created_time: 1762000007 }));
  await deliver(deps, feed({ item: 'comment', verb: 'add', comment_id: '111_c4', post_id: '111_p1', parent_id: '111_p1', from: { id: '43', name: 'Ali' }, message: 'عايز واحد', created_time: 1762000008 }));
  assertEquals(db.rows('cs_conversations').map((x: any) => [x.external_id, x.status]), [['111_p1:42', 'مستنية ردنا'], ['111_p1:43', 'جديدة']]);
  // an Instagram comment
  await deliver(deps, { object: 'instagram', entry: [{ id: '777', time: 1762000000, changes: [{ field: 'comments', value: { id: 'c9', text: 'بكام؟', from: { id: '55', username: 'noha_h' }, media: { id: 'med1' } } }] }] });
  const igc = db.rows('cs_conversations').at(-1);
  assertEquals([igc.seg, igc.platform, igc.channel, igc.external_id, igc.handle], ['comments', 'instagram', 'instagram', 'med1:55', '@noha_h']);
  assertEquals(db.rows('cs_channel_events').map((r: any) => r.summary), [{ comments: 1 }, { echoes: 1 }, { edits: 1 }, { 'ignored:removed': 1 }, { comments: 1 }, { comments: 1 }, { comments: 1 }]);
});

Deno.test('webhook: a database failure answers 500 (Meta retries) and logs an error row with a code only', async () => {
  const { deps, db } = setup({ vault: linked(), fail: (c: any) => (c.table === 'cs_messages' && c.op === 'insert' ? { code: '57P01', message: 'down', details: 'the row with the text' } : null) });
  const r = await deliver(deps, page(msgEvent('900', 'm.1', 'سري', T)));
  assertEquals(r.res.status, 500);
  const ev = db.rows('cs_channel_events')[0];
  assertEquals([ev.status, ev.error, ev.summary], ['error', 'cs_messages: 57P01', { errors: 1 }]);
  assertFalse(JSON.stringify(db.rows('cs_channel_events')).includes('سري'));
});

Deno.test('auth: a member JWT only; status for cs.view ≠ N (the admin sees the configuration); connect / disconnect the admin; send cs.reply = F', async () => {
  const { deps } = setup();
  assertEquals((await call(deps, { action: 'status' }, null)).res.status, 401);
  assertEquals((await call(deps, { action: 'status' }, 'jwt-none')).res.status, 401);
  assertEquals((await call(deps, { action: 'nope' })).body, { error: 'unknown_action' });
  const view = await call(deps, { action: 'status' }, 'jwt-view');
  assertEquals(view.body, { result: 'ok', linked: false, channels: [{ id: 'messenger', name: 'ماسنجر', status: 'disconnected', number: null, since: null, last_message_at: null }, { id: 'instagram', name: 'إنستجرام', status: 'disconnected', number: null, since: null, last_message_at: null }] });
  const admin = await call(deps, { action: 'status' }, 'jwt-admin');
  assertEquals(admin.body.login_config, false);
  assertEquals([admin.body.configured, admin.body.verify_configured, admin.body.redirect, admin.body.webhook_url, admin.body.page], [true, true, 'https://operation-system.ibtekr.club/meta-callback.html', 'https://proj.supabase.test/functions/v1/cs-channel', null]);
  for (const action of ['connect_start', 'connect_callback', 'connect_pick', 'disconnect']) assertEquals((await call(deps, { action }, 'jwt-reply')).res.status, 401, action);
  for (const action of ['send', 'comment_private', 'comment_hide']) assertEquals((await call(deps, { action }, 'jwt-view')).res.status, 401, action);
  const bare = setup({ env: { ...META_ENV, META_APP_ID: '' } });
  assertEquals((await call(bare.deps, { action: 'connect_start' }, 'jwt-admin')).body, { error: 'not_configured', configured: false });
  assertEquals((await call(bare.deps, { action: 'status' }, 'jwt-admin')).body.configured, false);
});

Deno.test('connect: the dialog url with a state kept ten minutes; the callback exchanges the code (short → long-lived → pages); one page links at once: subscribed, in Vault, both channels connected, logged', async () => {
  const routes: Record<string, Route> = {
    'GET oauth/access_token': (c) => ({ body: { access_token: c.query.grant_type === 'fb_exchange_token' ? 'LONG-' + 'x'.repeat(30) : 'SHORT-' + 'y'.repeat(30), token_type: 'bearer' } }),
    'GET me/accounts': { body: { data: [{ id: '111', name: 'Ibtekr Club', access_token: PAGE.token, instagram_business_account: { id: '777', username: 'ibtekr.club' } }] } },
    'POST 111/subscribed_apps': { body: { success: true } },
  };
  const { deps, db, vault, graph } = setup({ routes });
  const start = await call(deps, { action: 'connect_start', channel: 'instagram' }, 'jwt-admin');
  assertEquals(start.res.status, 200);
  const st = db.rows('cs_oauth_states')[0];
  assertEquals([st.channel, st.created_by, st.used_at], ['instagram', U.admin, null]); assert(/^[A-Za-z0-9_-]{32,128}$/.test(st.state));
  const u = new URL(start.body.url);
  assertEquals([u.host, u.searchParams.get('client_id'), u.searchParams.get('state'), u.searchParams.get('redirect_uri')], ['www.facebook.com', '1234567890', st.state, 'https://operation-system.ibtekr.club/meta-callback.html']);
  assertEquals([u.searchParams.has('scope'), u.searchParams.has('config_id')], [true, false]);
  assertEquals((await call(deps, { action: 'connect_start', channel: 'tiktok' }, 'jwt-admin')).body, { error: 'bad_request', field: 'channel' });
  // a Business app's Facebook Login for Business configuration: config_id instead of the scopes
  const fl4b = setup({ env: { ...META_ENV, META_LOGIN_CONFIG_ID: '987654321' } });
  const u2 = new URL((await call(fl4b.deps, { action: 'connect_start' }, 'jwt-admin')).body.url);
  assertEquals([u2.searchParams.get('config_id'), u2.searchParams.has('scope')], ['987654321', false]);
  assertEquals((await call(fl4b.deps, { action: 'status' }, 'jwt-admin')).body.login_config, true);
  // the callback: a wrong state, a bad code, then the right pair (spent), then the same pair again
  assertEquals((await call(deps, { action: 'connect_callback', code: 'code-12345678', state: 'x'.repeat(40) }, 'jwt-admin')).body, { error: 'bad_request', field: 'state' });
  assertEquals((await call(deps, { action: 'connect_callback', code: 'bad code', state: st.state }, 'jwt-admin')).body, { error: 'bad_request', field: 'code' });
  const cb = await call(deps, { action: 'connect_callback', code: 'AQD-code-12345678', state: st.state }, 'jwt-admin');
  assertEquals(cb.res.status, 200, JSON.stringify(cb.body));
  assertEquals([cb.body.result, cb.body.linked, cb.body.instagram, cb.body.page], ['ok', true, true, { id: '111', name: 'Ibtekr Club', ig: { id: '777', username: 'ibtekr.club' } }]);
  assertEquals(cb.body.channels.map((c: any) => [c.id, c.status, c.number, c.since]), [['messenger', 'connected', 'Ibtekr Club', NOW], ['instagram', 'connected', '@ibtekr.club', NOW]]);
  assertEquals(graph.calls.map((c) => [c.method, c.path]), [['GET', 'oauth/access_token'], ['GET', 'oauth/access_token'], ['GET', 'me/accounts'], ['POST', '111/subscribed_apps']]);
  assertEquals(graph.calls[0].query.client_secret, SECRET); assertEquals(graph.calls[0].query.code, 'AQD-code-12345678');
  assertEquals(graph.calls[1].query.fb_exchange_token, 'SHORT-' + 'y'.repeat(30)); assertEquals(graph.calls[2].auth, 'Bearer LONG-' + 'x'.repeat(30));
  assertEquals([graph.calls[3].auth, graph.calls[3].body], ['Bearer ' + PAGE.token, { subscribed_fields: 'messages,messaging_postbacks,message_deliveries,message_reads,message_echoes,feed' }]);
  const kept = JSON.parse(vault.meta_pages!);
  assertEquals([kept.page.id, kept.page.token, kept.page.ig.username, kept.linked_by], ['111', PAGE.token, 'ibtekr.club', U.admin]);
  const ch = db.row('cs_channels', 'messenger');
  assertEquals(ch.meta, { page_id: '111', page_name: 'Ibtekr Club', ig_id: '777', ig_username: 'ibtekr.club', fields: ['messages', 'messaging_postbacks', 'message_deliveries', 'message_reads', 'message_echoes', 'feed'] });
  assertFalse(JSON.stringify(db.rows('cs_channels')).includes(PAGE.token), 'no token outside Vault');
  assertEquals(db.rows('activity_log').map((r: any) => [r.actor, r.action, r.entity_id, r.new_value]), [[U.admin, 'cs.channel.connect', 'messenger', 'Ibtekr Club + instagram']]);
  assertEquals(db.row('cs_oauth_states', st.state, 'state').used_at, NOW);
  assertEquals((await call(deps, { action: 'connect_callback', code: 'AQD-code-12345678', state: st.state }, 'jwt-admin')).body, { error: 'bad_request', field: 'state' });
  const status = await call(deps, { action: 'status' }, 'jwt-admin');
  assertEquals([status.body.linked, status.body.page.name], [true, 'Ibtekr Club']);
  assertEquals([status.body.subscribed_fields, status.body.missing_permissions], [null, null], 'no Graph answer for those reads here: null, never an error');
  // disconnect: the subscription removed, the secret gone, both channels back
  const off = await call(deps, { action: 'disconnect' }, 'jwt-admin');
  assertEquals([off.body.linked, off.body.channels.map((c: any) => c.status)], [false, ['disconnected', 'disconnected']]);
  assertEquals(graph.calls.at(-1)!.method + ' ' + graph.calls.at(-1)!.path, 'DELETE 111/subscribed_apps');
  assertEquals(vault.meta_pages, undefined); assertEquals(db.row('cs_channels', 'messenger').meta, {}); assertEquals(db.row('cs_channels', 'instagram').number, null);
});

Deno.test('connect: several pages → choose (no tokens in the answer), then connect_pick links the chosen one; a page without an Instagram account leaves instagram disconnected; a refused subscription keeps nothing', async () => {
  const two = { data: [{ id: '111', name: 'Ibtekr Club', access_token: PAGE.token }, { id: '222', name: 'Side page', access_token: 'EAAC'.repeat(12) }] };
  const routes: Record<string, Route> = { 'GET oauth/access_token': { body: { access_token: 'tok-' + 'z'.repeat(30) } }, 'GET me/accounts': { body: two }, 'POST 111/subscribed_apps': { body: { success: true } }, 'POST 222/subscribed_apps': { status: 400, body: { error: { code: 200, message: 'no permission' } } } };
  const { deps, db, vault } = setup({ routes });
  const st = (await call(deps, { action: 'connect_start' }, 'jwt-admin'), db.rows('cs_oauth_states')[0].state);
  const cb = await call(deps, { action: 'connect_callback', code: 'AQD-code-12345678', state: st }, 'jwt-admin');
  assertEquals(cb.body, { result: 'choose', pages: [{ id: '111', name: 'Ibtekr Club', ig: null }, { id: '222', name: 'Side page', ig: null }] });
  assertEquals(JSON.parse(vault.meta_pages!).candidates.length, 2); assertEquals(db.row('cs_channels', 'messenger').status, 'disconnected');
  assertEquals((await call(deps, { action: 'connect_pick', page_id: '333' }, 'jwt-admin')).body, { error: 'not_found' });
  const refused = await call(deps, { action: 'connect_pick', page_id: '222' }, 'jwt-admin');
  assertEquals([refused.res.status, refused.body.error], [502, 'graph_200']); assertEquals(db.row('cs_channels', 'messenger').status, 'disconnected');
  const pick = await call(deps, { action: 'connect_pick', page_id: '111' }, 'jwt-admin');
  assertEquals([pick.body.result, pick.body.instagram, pick.body.channels.map((c: any) => c.status)], ['ok', false, ['connected', 'disconnected']]);
  assertEquals(JSON.parse(vault.meta_pages!).page.id, '111'); assertEquals(JSON.parse(vault.meta_pages!).candidates, undefined);
  assertEquals(db.row('cs_channels', 'instagram').meta.note, 'no_instagram_account');
  const none = setup({ routes: { ...routes, 'GET me/accounts': { body: { data: [] } } } });
  const st2 = (await call(none.deps, { action: 'connect_start' }, 'jwt-admin'), none.db.rows('cs_oauth_states')[0].state);
  assertEquals((await call(none.deps, { action: 'connect_callback', code: 'AQD-code-12345678', state: st2 }, 'jwt-admin')).body, { error: 'no_pages', seen: 0, granted: null, declined: null, missing: null });
  // nothing anywhere: the diagnosis (a page seen without a token, the permissions granted / declined / missing — names only)
  const perms = { data: [{ permission: 'pages_show_list', status: 'granted' }, { permission: 'pages_messaging', status: 'declined' }, { permission: 'public_profile', status: 'granted' }] };
  const none2 = setup({ routes: { ...routes, 'GET me/accounts': { body: { data: [{ id: '111', name: 'Ibtekr Club' }] } }, 'GET me/businesses': { status: 403, body: { error: { code: 200 } } }, 'GET me/permissions': { body: perms } } });
  const st3 = (await call(none2.deps, { action: 'connect_start' }, 'jwt-admin'), none2.db.rows('cs_oauth_states')[0].state);
  const diag = await call(none2.deps, { action: 'connect_callback', code: 'AQD-code-12345678', state: st3 }, 'jwt-admin');
  assertEquals([diag.res.status, diag.body.error, diag.body.seen, diag.body.granted, diag.body.declined], [400, 'no_pages', 1, ['pages_show_list', 'public_profile'], ['pages_messaging']]);
  assertEquals(diag.body.missing, ['pages_messaging', 'pages_manage_metadata', 'pages_read_engagement', 'pages_read_user_content', 'pages_manage_engagement', 'instagram_basic', 'instagram_manage_messages', 'instagram_manage_comments']);
  assertFalse(JSON.stringify(diag.body).includes('tok-'), 'no token in the diagnosis');
  // a page owned by a Business Portfolio: /me/accounts empty, found through the portfolio's owned pages, linked
  const biz = setup({ routes: { ...routes, 'GET me/accounts': { body: { data: [] } }, 'GET me/businesses': { body: { data: [{ id: '5005' }] } },
    'GET 5005/owned_pages': { body: { data: [{ id: '111', name: 'Ibtekr Club', access_token: PAGE.token, instagram_business_account: { id: '777', username: 'ibtekr.club' } }] } }, 'GET 5005/client_pages': { body: { data: [] } } } });
  const st4 = (await call(biz.deps, { action: 'connect_start' }, 'jwt-admin'), biz.db.rows('cs_oauth_states')[0].state);
  const linked4 = await call(biz.deps, { action: 'connect_callback', code: 'AQD-code-12345678', state: st4 }, 'jwt-admin');
  assertEquals([linked4.body.result, linked4.body.page.id, linked4.body.instagram], ['ok', '111', true]);
});

const V = 'd1000000-0000-4000-8000-000000000001'; const VC = 'd1000000-0000-4000-8000-000000000002'; const M1 = 'd1000000-0000-4000-8000-000000000011'; const M2 = 'd1000000-0000-4000-8000-000000000012';
const CONV_SEED = {
  cs_conversations: [{ id: V, seg: 'customers', platform: 'messenger', channel: 'messenger', external_id: '900', status: 'مستنية ردنا' }, { id: VC, seg: 'comments', platform: 'facebook', channel: 'messenger', external_id: '111_p1:42', handle: 'Noha H', status: 'جديدة' }],
  cs_messages: [
    { id: 'd1000000-0000-4000-8000-000000000010', conversation_id: V, kind: 'in', text: 'فين؟', external_id: 'm.1', created_at: '2026-10-25T11:00:00.000Z' },
    { id: M1, conversation_id: V, kind: 'out', text: 'في الطريق', author: U.reply, delivery: 'queued', created_at: '2026-10-25T11:30:00.000Z' },
    { id: 'd1000000-0000-4000-8000-000000000020', conversation_id: VC, kind: 'in', text: 'السعر؟', external_id: '111_c1', meta: { post_id: '111_p1' }, created_at: '2026-10-25T11:00:00.000Z' },
    { id: 'd1000000-0000-4000-8000-000000000021', conversation_id: VC, kind: 'in', text: 'طيب؟', external_id: '111_c3', meta: { post_id: '111_p1' }, created_at: '2026-10-25T11:10:00.000Z' },
    { id: M2, conversation_id: VC, kind: 'out', text: 'اتفضلي ع الخاص', author: U.reply, delivery: 'queued', created_at: '2026-10-25T11:30:00.000Z' },
  ],
};

Deno.test('send: the queued DM goes through the Send API (RESPONSE, the page token) → sent + Meta\'s id; a refusal → failed + a code, 502; not queued → 409; not linked → 503; another member\'s message → 401', async () => {
  const { deps, db, graph } = setup({ seed: CONV_SEED, vault: linked(), routes: { 'POST me/messages': (c) => (c.body.message.text === 'في الطريق' ? { body: { recipient_id: '900', message_id: 'm_sent1' } } : { status: 400, body: { error: { code: 10, error_subcode: 2018278 } } }) } });
  assertEquals((await call(deps, { action: 'send', message_id: 'nope' })).body, { error: 'bad_request', field: 'message_id' });
  assertEquals((await call(deps, { action: 'send', message_id: 'd1000000-0000-4000-8000-000000000099' })).res.status, 404);
  assertEquals((await call(deps, { action: 'send', message_id: 'd1000000-0000-4000-8000-000000000010' })).body, { error: 'not_queued', delivery: null });
  const r = await call(deps, { action: 'send', message_id: M1 });
  assertEquals(r.body, { result: 'ok', delivery: 'sent', external_id: 'm_sent1' });
  assertEquals(graph.calls.map((c) => [c.method, c.path, c.auth, c.body]), [['POST', 'me/messages', 'Bearer ' + PAGE.token, { recipient: { id: '900' }, messaging_type: 'RESPONSE', message: { text: 'في الطريق' } }]]);
  assertEquals([db.row('cs_messages', M1).delivery, db.row('cs_messages', M1).external_id], ['sent', 'm_sent1']);
  assertEquals(db.rows('activity_log').map((x: any) => [x.action, x.entity_id, x.new_value]), [['cs.channel.send', V, 'messenger']]);
  assertEquals((await call(deps, { action: 'send', message_id: M1 })).body, { error: 'not_queued', delivery: 'sent' });
  // a refused one (outside the 24-hour window): failed with the code only
  await db.from('cs_messages').insert({ id: 'd1000000-0000-4000-8000-000000000013', conversation_id: V, kind: 'out', text: 'متأخر', author: U.reply, delivery: 'queued', created_at: NOW });
  const bad = await call(deps, { action: 'send', message_id: 'd1000000-0000-4000-8000-000000000013' });
  assertEquals([bad.res.status, bad.body], [502, { error: 'graph_10:2018278', status: 400, delivery: 'failed' }]);
  assertEquals([db.row('cs_messages', 'd1000000-0000-4000-8000-000000000013').delivery, db.row('cs_messages', 'd1000000-0000-4000-8000-000000000013').meta.error], ['failed', 'graph_10:2018278']);
  // another member's queued message: the admin may, a colleague may not
  await db.from('cs_messages').insert({ id: 'd1000000-0000-4000-8000-000000000014', conversation_id: V, kind: 'out', text: 'في الطريق', author: U.admin, delivery: 'queued', created_at: NOW });
  assertEquals((await call(deps, { action: 'send', message_id: 'd1000000-0000-4000-8000-000000000014' }, 'jwt-reply')).res.status, 401);
  assertEquals((await call(deps, { action: 'send', message_id: 'd1000000-0000-4000-8000-000000000014' }, 'jwt-admin')).body.delivery, 'sent'); // Meta's id taken already (the fake answers the same one): the delivery alone
  assertEquals([db.row('cs_messages', 'd1000000-0000-4000-8000-000000000014').delivery, db.row('cs_messages', 'd1000000-0000-4000-8000-000000000014').external_id], ['sent', null]);
  const unlinked = setup({ seed: CONV_SEED });
  assertEquals((await call(unlinked.deps, { action: 'send', message_id: M1 })).body, { error: 'not_linked' });
  assertEquals(unlinked.db.row('cs_messages', M1).delivery, 'queued');
  // cs.view = P sees the conversations assigned to them only: another one is not found, for send and for comment_hide
  const part = setup({ seed: { ...CONV_SEED, cs_messages: CONV_SEED.cs_messages.map((m) => (m.id === M1 ? { ...m, author: U.part } : m)) }, vault: linked(), routes: { 'POST me/messages': { body: { message_id: 'x' } } } });
  assertEquals((await call(part.deps, { action: 'send', message_id: M1 }, 'jwt-part')).body, { error: 'not_found' });
  assertEquals((await call(part.deps, { action: 'comment_hide', conversation_id: VC }, 'jwt-part')).body, { error: 'not_found' });
  await part.db.from('cs_conversations').update({ assignee: U.part }).eq('id', V);
  assertEquals((await call(part.deps, { action: 'send', message_id: M1 }, 'jwt-part')).body.delivery, 'sent');
});

Deno.test('comments: send = a public reply on the last incoming comment; comment_private = a private reply through the Send API; comment_hide hides it and leaves an event', async () => {
  const routes: Record<string, Route> = { 'POST 111_c3/comments': { body: { id: '111_c3_r1' } }, 'POST me/messages': { body: { recipient_id: '900', message_id: 'pm_1' } }, 'POST 111_c3': { body: { success: true } } };
  const { deps, db, graph } = setup({ seed: CONV_SEED, vault: linked(), routes });
  const pub = await call(deps, { action: 'send', message_id: M2 });
  assertEquals(pub.body, { result: 'ok', delivery: 'sent', external_id: '111_c3_r1', private: false });
  assertEquals(graph.calls[0].body, { message: 'اتفضلي ع الخاص' }); assertEquals(db.row('cs_messages', M2).meta.reply_to_comment, '111_c3');
  await db.from('cs_messages').insert({ id: 'd1000000-0000-4000-8000-000000000022', conversation_id: VC, kind: 'out', text: 'بعتنالك الكتالوج', author: U.reply, delivery: 'queued', meta: { private: true }, created_at: NOW });
  const priv = await call(deps, { action: 'comment_private', message_id: 'd1000000-0000-4000-8000-000000000022' });
  assertEquals(priv.body, { result: 'ok', delivery: 'sent', external_id: 'pm_1', private: true });
  assertEquals(graph.calls[1].body, { recipient: { comment_id: '111_c3' }, message: { text: 'بعتنالك الكتالوج' } });
  assertEquals((await call(deps, { action: 'comment_private', message_id: M1 })).body, { error: 'bad_request', field: 'conversation' });
  const hide = await call(deps, { action: 'comment_hide', conversation_id: VC });
  assertEquals(hide.body, { result: 'ok', hidden: '111_c3' });
  assertEquals([graph.calls[2].path, graph.calls[2].body], ['111_c3', { is_hidden: true }]);
  const ev = db.rows('cs_messages').at(-1);
  assertEquals([ev.conversation_id, ev.kind, ev.author, ev.meta], [VC, 'event', U.reply, { hidden: '111_c3' }]);
  assertEquals((await call(deps, { action: 'comment_hide', conversation_id: V })).body, { error: 'bad_request', field: 'conversation' });
  assertEquals(db.rows('activity_log').map((x: any) => x.action), ['cs.channel.send', 'cs.channel.private', 'cs.channel.hide']);
});

Deno.test('a real-length mid (88 characters, 3 Nov): kept whole by the webhook, so the echo of our own send is recognised whether it lands after the Send API answer or before it', async () => {
  const MID = 'm_IL1l' + 'x'.repeat(72) + 'TKyfHPYcxg';
  assertEquals(MID.length, 88);
  // after: the member's row already holds the Send API's id → the echo is ignored
  const after = setup({ seed: CONV_SEED, vault: linked(), routes: { 'POST me/messages': { body: { recipient_id: '900', message_id: MID } } } });
  assertEquals((await call(after.deps, { action: 'send', message_id: M1 })).body.external_id, MID);
  await deliver(after.deps, page({ sender: { id: '111' }, recipient: { id: '900' }, timestamp: T, message: { mid: MID, text: 'في الطريق', is_echo: true } }));
  assertEquals(after.db.rows('cs_messages').filter((m: any) => m.kind === 'out').length, 2, 'the seeded queued reply of the comments thread + ours — no echo copy');
  assertEquals(after.db.rows('cs_channel_events').at(-1).summary, { ignored: 1 });
  // before: the echo comes while our row is still queued without an id → our row takes the whole mid, no copy
  const before = setup({ seed: CONV_SEED, vault: linked() });
  await deliver(before.deps, page({ sender: { id: '111' }, recipient: { id: '900' }, timestamp: T, message: { mid: MID, text: 'في الطريق', is_echo: true } }));
  assertEquals([before.db.row('cs_messages', M1).external_id, before.db.row('cs_messages', M1).delivery], [MID, 'sent']);
  assertEquals(before.db.rows('cs_messages').filter((m: any) => m.conversation_id === V && m.kind === 'out').length, 1);
});

Deno.test('status (the admin, a linked page): the page\'s subscribed fields from Graph, re-subscribed once when feed is missing; the permissions the link misses', async () => {
  let fields = ['messages', 'message_echoes'];
  const routes: Record<string, Route> = {
    'GET 111/subscribed_apps': () => ({ body: { data: [{ id: '1234567890', name: 'ibtekr Ops', subscribed_fields: fields }] } }),
    'POST 111/subscribed_apps': (c) => { fields = String(c.body.subscribed_fields).split(','); return { body: { success: true } }; },
    'GET debug_token': { body: { data: { is_valid: true, scopes: ['pages_messaging', 'pages_show_list'] } } },
    'GET 111/feed': { body: { data: [
      { id: '111_1', comments: { data: [{ id: 'c1', created_time: '2026-11-04T05:00:00+0000', from: { id: '42', name: 'X' } }, { id: 'c2', created_time: '2026-11-04T05:10:00+0000' }], summary: { total_count: 2 } } },
      { id: '111_2', comments: { data: [], summary: { total_count: 0 } } },
    ] } },
    'GET 777/media': { status: 400, body: { error: { code: 10, message: 'needs Advanced Access' } } },
    'GET 111': { body: { id: '111', whatsapp_number: '+201000000000' } },
    'GET 111/conversations': { status: 400, body: { error: { code: 100, message: 'platform' } } },
  };
  const { deps, graph, db } = setup({ vault: linked(), routes });
  const s = await call(deps, { action: 'status' }, 'jwt-admin');
  // the WhatsApp probe: whether a number is linked (never the number) and the conversations call's code
  assertEquals(s.body.whatsapp_probe, { number_linked: true, conversations: null, number_error: null, conversations_error: 'graph_100' });
  assert(!JSON.stringify(db.rows('cs_channel_events')).includes('201000000000'), 'no WhatsApp number in the log');
  assertEquals(graph.calls.find((c) => c.path === '111/conversations')!.query.platform, 'whatsapp');
  assertEquals(s.body.resubscribed, true);
  assertEquals(s.body.subscribed_fields, ['messages', 'messaging_postbacks', 'message_deliveries', 'message_reads', 'message_echoes', 'feed']);
  assert(s.body.missing_permissions.includes('pages_read_user_content') && !s.body.missing_permissions.includes('pages_messaging'));
  const dbg = graph.calls.find((c) => c.path === 'debug_token')!;
  assertEquals([dbg.auth, typeof dbg.query.input_token], ['Bearer 1234567890|' + META_ENV.META_APP_SECRET, 'string'], 'the app token in the header, the page token as input_token');
  // the comments probe: counts and dates only, the commenter visible on one of two, Instagram's Graph error as its code
  assertEquals(s.body.comments_probe, { facebook: { posts: 2, comments: 2, sampled: 2, with_from: 1, latest: '2026-11-04T05:10:00+0000', items: [{ at: '2026-11-04T05:10:00+0000', by: 'hidden' }, { at: '2026-11-04T05:00:00+0000', by: 'user' }] }, instagram: { error: 'graph_10' } });
  const ev = db.rows('cs_channel_events').at(-1);
  assertEquals([ev.object, ev.entry_id, ev.status, ev.summary.facebook.with_from, ev.summary.scopes, ev.summary.token_valid], ['probe', '111', 'ok', 1, ['pages_messaging', 'pages_show_list'], true]);
  assert(!JSON.stringify(ev).includes('"X"'), 'no commenter name in the log');
  assertEquals(graph.calls.filter((c) => c.method === 'POST').length, 1);
  const again = await call(deps, { action: 'status' }, 'jwt-admin');
  assertEquals(again.body.resubscribed, undefined, 'complete: no second subscribe');
  const member = await call(deps, { action: 'status' }, 'jwt-reply');
  assertEquals([member.body.subscribed_fields, member.body.missing_permissions], [undefined, undefined], 'a member sees the channels only');
});

Deno.test('status (the admin) — the Instagram DMs probe (29 Nov, decision 6): the app\'s «instagram» subscription, the page\'s Instagram conversations, the last delivery; read-only and no address in the answer or the log', async () => {
  const OURS = ENV.SUPABASE_URL + '/functions/v1/cs-channel';
  const routes: Record<string, Route> = {
    'GET 111/subscribed_apps': { body: { data: [{ id: '1234567890', subscribed_fields: ['messages', 'messaging_postbacks', 'message_deliveries', 'message_reads', 'message_echoes', 'feed'] }] } },
    'GET debug_token': { body: { data: { is_valid: true, scopes: ['instagram_manage_messages', 'pages_messaging'] } } },
    'GET 1234567890/subscriptions': { body: { data: [{ object: 'page', callback_url: 'https://elsewhere.example/hook', active: true, fields: [{ name: 'messages', version: 'v21.0' }] },
      { object: 'instagram', callback_url: OURS + '/', active: true, fields: [{ name: 'comments', version: 'v21.0' }] }] } },
    'GET 111/conversations': (c) => (c.query.platform === 'instagram' ? { status: 400, body: { error: { code: 10, message: 'messaging off' } } } : { body: { data: [] } }),
  };
  const seed = { cs_channel_events: [{ id: 1, received_at: '2026-11-20T10:00:00Z', object: 'instagram', entry_id: '777', status: 'ok', error: null, summary: {} }, { id: 2, received_at: '2026-11-22T10:00:00Z', object: 'page', entry_id: '111', status: 'ok', error: null, summary: {} }] };
  const { deps, graph, db } = setup({ vault: linked(), routes, seed });
  const s = await call(deps, { action: 'status' }, 'jwt-admin');
  // subscribed to «instagram» but without «messages» (the DMs never come), our callback; the page's conversations refused (code 10)
  assertEquals(s.body.ig_probe, { app: { subscribed: true, messages: false, fields: ['comments'], callback_ok: true }, conversations: { error: 'graph_10' }, last_at: '2026-11-20T10:00:00Z' });
  const sub = graph.calls.find((c) => c.path === '1234567890/subscriptions')!;
  assertEquals(sub.auth, 'Bearer 1234567890|' + META_ENV.META_APP_SECRET, 'the app token, in the header');
  assertEquals(graph.calls.find((c) => c.path === '111/conversations' && c.query.platform === 'instagram')!.auth, 'Bearer ' + PAGE.token);
  assertEquals(graph.calls.filter((c) => c.method !== 'GET').length, 0, 'read-only');
  const ev = db.rows('cs_channel_events').at(-1);
  assertEquals([ev.object, ev.summary.ig_dm.app.messages, ev.summary.ig_dm.conversations.error], ['probe', false, 'graph_10']);
  assert(!JSON.stringify(ev).includes('elsewhere.example') && !JSON.stringify(s.body).includes('elsewhere.example'), 'no address');
  // nothing subscribed for «instagram», the conversations read, no delivery yet
  const none = setup({ vault: linked(), routes: { ...routes, 'GET 1234567890/subscriptions': { body: { data: [] } }, 'GET 111/conversations': { body: { data: [{ id: 't1' }] } } } });
  const s2 = await call(none.deps, { action: 'status' }, 'jwt-admin');
  assertEquals(s2.body.ig_probe, { app: { subscribed: false, messages: false, fields: [], callback_ok: null }, conversations: { ok: true, count: 1 }, last_at: null });
  // a member sees no probe
  assertEquals((await call(deps, { action: 'status' }, 'jwt-reply')).body.ig_probe, undefined);
});

Deno.test('an Instagram DM with a long mid (≈ 200 characters) lands; a message without a usable id is counted as ignored:bad_id', async () => {
  const LONG = 'aWdfZAG1faXRlbToxOklHTWVzc2FnZAUlEOjE3ODQx' + 'A'.repeat(160);
  const ig = setup({ vault: linked(), routes: { 'GET 55': { body: { name: 'Noha', username: 'noha_h' } } } });
  await deliver(ig.deps, { object: 'instagram', entry: [{ id: '777', time: 1762000000, messaging: [{ sender: { id: '55' }, recipient: { id: '777' }, timestamp: 1762000001, message: { mid: LONG, text: 'بكام؟' } }, { sender: { id: '55' }, recipient: { id: '777' }, message: { mid: 'bad mid', text: 'x' } }] }] });
  assertEquals(ig.db.rows('cs_messages').map((m: any) => [m.kind, m.external_id.length]), [['in', LONG.length]]);
  assertEquals(ig.db.rows('cs_channel_events').at(-1).summary, { messages: 1, 'ignored:bad_id': 1 });
});

Deno.test('comments pull (decision 18): the cron (X-Sync-Secret) reads the latest posts\' comments into the inbox once; a hidden author opens its own visitor thread; the members cannot run it, the admin can', async () => {
  const at = (minAgo: number) => new Date(Date.parse(NOW) - minAgo * 60000).toISOString().replace('.000Z', '+0000');
  const routes: Record<string, Route> = {
    'GET 111/feed': { body: { data: [{ id: '111_8', message: 'بوست من غير تعليقات', comments: { data: [] } }, { id: '111_9', message: 'كرسي خشب جديد', permalink_url: 'https://www.facebook.com/ibtekr/posts/9', full_picture: 'https://scontent.xx.fbcdn.net/9.jpg', status_type: 'added_photos', created_time: at(600), comments: { data: [
      { id: '9_3', created_time: at(1), from: { id: '42', name: 'Mohamed Gamal' }, message: 'بكام؟' },
      { id: '9_2', created_time: at(3), message: 'متاح؟' }, // a person Graph hides
      { id: '9_4', created_time: at(2), message: 'لونه ايه؟', parent: { id: '9_2' } }, // their reply: the same thread
      { id: '9_5', created_time: at(1), from: { id: '111', name: 'Ibtekr Club' }, message: 'أهلا', parent: { id: '9_3' } }, // the page's own reply: an echo
      { id: '9_1', created_time: at(60 * 24 * 31), message: 'قديم' }, // older than the window (30 days — 29 Nov): left
    ] } }] } },
    'GET 777/media': { body: { data: [{ id: '1801', caption: 'ريل الكرسي', permalink: 'https://www.instagram.com/reel/x/', media_type: 'VIDEO', media_url: 'https://video.cdninstagram.com/v.mp4', thumbnail_url: 'https://scontent.cdninstagram.com/t.jpg', timestamp: at(300), comments: { data: [{ id: '1801_1', timestamp: at(2), from: { id: '77', username: 'mohamed_gamal_257' }, text: 'حلو', replies: { data: [] } }] } }] } },
  };
  const { deps, db } = setup({ vault: linked(), routes });
  const cron = (secret: string, action = 'comments_pull') => handler(new Request('http://x/cs-channel', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-secret': secret }, body: JSON.stringify({ action }) }), deps);
  assertEquals((await cron('wrong')).status, 401);
  assertEquals((await cron('sync-secret-ok', 'send')).status, 401, 'the secret runs the pull only');
  const first = await cron('sync-secret-ok'); const b = await first.json();
  assertEquals([first.status, b.seen], [200, 5]);
  const conv = db.rows('cs_conversations');
  assertEquals(conv.map((c: any) => [c.seg, c.platform, c.external_id, c.handle]).sort(), [
    ['comments', 'facebook', '111_9:42', 'Mohamed Gamal'], ['comments', 'facebook', '111_9:c9_2', 'زائر فيسبوك'], ['comments', 'instagram', '1801:77', '@mohamed_gamal_257'],
  ].sort());
  const msgs = db.rows('cs_messages');
  assertEquals(msgs.filter((m: any) => m.kind === 'in').map((m: any) => m.external_id).sort(), ['1801_1', '9_2', '9_3', '9_4']);
  const visitor = conv.find((c: any) => c.external_id === '111_9:c9_2');
  assertEquals(msgs.filter((m: any) => m.conversation_id === visitor.id).map((m: any) => m.text), ['متاح؟', 'لونه ايه؟']);
  assertEquals(msgs.filter((m: any) => m.kind === 'out').map((m: any) => [m.external_id, m.author]), [['9_5', null]], 'the page\'s reply lands as an echo on the commenter\'s thread');
  assertEquals(db.rows('cs_channel_events').at(-1).object, 'pull');
  // decision 19: the posts that carry comments, with their caption / link / picture (a video's thumbnail, never the video)
  assertEquals(db.rows('cs_posts').map((p: any) => [p.id, p.platform, p.caption, p.permalink, p.thumb, p.kind]).sort(), [
    ['111_9', 'facebook', 'كرسي خشب جديد', 'https://www.facebook.com/ibtekr/posts/9', 'https://scontent.xx.fbcdn.net/9.jpg', 'added_photos'],
    ['1801', 'instagram', 'ريل الكرسي', 'https://www.instagram.com/reel/x/', 'https://scontent.cdninstagram.com/t.jpg', 'video'],
  ]);
  // the next minute: nothing new, nothing written, no log row — and no post row either (decision 22: the deep read and a new comment's post only)
  const events = db.rows('cs_channel_events').length; const postWrites = db.writes('cs_posts').length;
  await cron('sync-secret-ok');
  assertEquals([db.rows('cs_messages').length, db.rows('cs_channel_events').length, db.writes('cs_posts').length], [msgs.length, events, postWrites]);
  assertEquals((await call(deps, { action: 'comments_pull' }, 'jwt-reply')).res.status, 401);
  assertEquals((await call(deps, { action: 'comments_pull' }, 'jwt-admin')).res.status, 200);
});

Deno.test('decision 19: a webhook comment on a post not kept yet reads the post once (caption, link, picture); a Graph failure never stops the comment', async () => {
  let reads = 0;
  const { deps, db } = setup({ vault: linked(), routes: { 'GET 111_500': () => { reads++; return { body: { id: '111_500', message: 'ترابيزة', permalink_url: 'https://www.facebook.com/p/500', full_picture: 'https://scontent.xx.fbcdn.net/500.jpg', status_type: 'added_photos', created_time: '2026-10-24T10:00:00+0000' } }; } } });
  const feed = (value: any) => ({ object: 'page', entry: [{ id: '111', time: 1762000000, changes: [{ field: 'feed', value }] }] });
  await deliver(deps, feed({ item: 'comment', verb: 'add', comment_id: '500_1', post_id: '111_500', parent_id: '111_500', from: { id: '42', name: 'Noha H' }, message: 'بكام؟', created_time: 1762000005 }));
  await deliver(deps, feed({ item: 'comment', verb: 'add', comment_id: '500_2', post_id: '111_500', parent_id: '111_500', from: { id: '43', name: 'Ali' }, message: 'متاح؟', created_time: 1762000006 }));
  assertEquals(reads, 1, 'kept after the first read');
  assertEquals(db.rows('cs_posts').map((p: any) => [p.id, p.platform, p.caption, p.permalink, p.thumb]), [['111_500', 'facebook', 'ترابيزة', 'https://www.facebook.com/p/500', 'https://scontent.xx.fbcdn.net/500.jpg']]);
  // a post Graph refuses: the comment still lands, no post row
  await deliver(deps, feed({ item: 'comment', verb: 'add', comment_id: '600_1', post_id: '111_600', parent_id: '111_600', from: { id: '42', name: 'Noha H' }, message: 'تمام', created_time: 1762000007 }));
  assertEquals([db.rows('cs_messages').length, db.rows('cs_posts').length], [3, 1]);
});

// ---------------------------------------------------------------- attachments (phase 13 T3, decision 6)
Deno.test('send with meta.media: the member\'s file goes to Messenger as an image / file attachment by a signed link, the caption as a second text; Instagram takes images only; another member\'s folder → 401', async () => {
  const MI = 'd1000000-0000-4000-8000-000000000031'; const MF = 'd1000000-0000-4000-8000-000000000032'; const MO = 'd1000000-0000-4000-8000-000000000033'; const IG = 'd1000000-0000-4000-8000-000000000003'; const MIG = 'd1000000-0000-4000-8000-000000000034';
  const seed = { ...CONV_SEED, cs_conversations: [...CONV_SEED.cs_conversations, { id: IG, seg: 'customers', platform: 'instagram', channel: 'instagram', external_id: '901', status: 'مستنية ردنا' }],
    cs_messages: [...CONV_SEED.cs_messages,
      { id: MI, conversation_id: V, kind: 'out', text: 'شوف الصورة دي', author: U.reply, delivery: 'queued', meta: { media: { path: U.reply + '/a1-photo.png', type: 'image/png', name: 'photo.png', size: 10 } }, created_at: NOW },
      { id: MF, conversation_id: V, kind: 'out', text: '📎 فاتورة.pdf', author: U.reply, delivery: 'queued', meta: { media: { path: U.reply + '/b2-invoice.pdf', type: 'application/pdf', name: 'فاتورة.pdf', size: 10 } }, created_at: NOW },
      { id: MO, conversation_id: V, kind: 'out', text: 'x', author: U.reply, delivery: 'queued', meta: { media: { path: U.admin + '/zz.png', type: 'image/png', name: 'zz.png', size: 1 } }, created_at: NOW },
      { id: MIG, conversation_id: IG, kind: 'out', text: '📎 فاتورة.pdf', author: U.reply, delivery: 'queued', meta: { media: { path: U.reply + '/b2-invoice.pdf', type: 'application/pdf', name: 'فاتورة.pdf', size: 10 } }, created_at: NOW }] };
  const sends: any[] = [];
  const { deps, db } = setup({ seed, vault: linked(), routes: { 'POST me/messages': (c) => { sends.push(c.body); return { body: { recipient_id: '900', message_id: 'm_att' + sends.length } }; } } });
  (db as any).storage = fakeDb({}, { storage: { ['cs-media/' + U.reply + '/a1-photo.png']: new Uint8Array([1]), ['cs-media/' + U.reply + '/b2-invoice.pdf']: new Uint8Array([2]) } }).storage;
  const r = await call(deps, { action: 'send', message_id: MI });
  assertEquals([r.res.status, r.body.media, r.body.external_id], [200, true, 'm_att1']);
  assertEquals([sends[0].message.attachment.type, /^https:\/\/signed\.test\/cs-media\//.test(sends[0].message.attachment.payload.url), sends[1].message.text], ['image', true, 'شوف الصورة دي']);
  assertEquals(db.row('cs_messages', MI).delivery, 'sent');
  const f = await call(deps, { action: 'send', message_id: MF });
  assertEquals([f.res.status, sends[2].message.attachment.type, sends.length], [200, 'file', 3], 'the placeholder text is no second message');
  assertEquals((await call(deps, { action: 'send', message_id: MO })).res.status, 401);
  assertEquals((await call(deps, { action: 'send', message_id: MIG })).body, { error: 'ig_file' });
});

// ---------------------------------------------------------------- 29 Nov (Safwat): the comments of the last 30 days, the bulk delete
const cronPull = (deps: any) => handler(new Request('http://x/cs-channel', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-secret': 'sync-secret-ok' }, body: JSON.stringify({ action: 'comments_pull' }) }), deps);
const minsAgo = (m: number) => new Date(Date.parse(NOW) - m * 60000).toISOString().replace('.000Z', '+0000');
const feedChange = (value: any) => ({ object: 'page', entry: [{ id: '111', time: 1762000000, changes: [{ field: 'feed', value }] }] });

Deno.test('29 Nov — the deep read: the feed\'s next page without the token, the posts the inbox knows by id and a full post\'s next page by its cursor; 200 written a run, the rest the next minute, then every 15 minutes', async () => {
  const known = { id: '0000000a-0000-4000-8000-000000000001', seg: 'comments', platform: 'facebook', channel: 'messenger', external_id: '111_70:42', handle: 'Ali', status: 'مستنية العميل', created_at: NOW, updated_at: minsAgo(60 * 24 * 3) };
  const first = Array.from({ length: 100 }, (_, i) => ({ id: '70_' + (300 - i), created_time: minsAgo(10 + i), message: 'جديد ' + i, from: { id: String(5000 + i), name: 'N' + i } }));
  const second = Array.from({ length: 150 }, (_, i) => ({ id: '70_' + (100 - i), created_time: minsAgo(200 + i), message: 'أقدم ' + i, from: { id: String(6000 + i), name: 'M' + i } }));
  const routes: Record<string, Route> = {
    'GET 111/feed': (c) => (c.query.after === 'P2'
      ? { body: { data: [{ id: '111_80', created_time: minsAgo(60), message: 'بوست الصفحة التانية', comments: { data: [{ id: '80_1', created_time: minsAgo(30), from: { id: '77', name: 'Sara' }, message: 'من الصفحة التانية' }] } }] } }
      : { body: { data: [{ id: '111_81', created_time: minsAgo(30), comments: { data: [] } }], paging: { next: 'https://graph.facebook.com/v21.0/111/feed?fields=id&limit=25&after=P2&access_token=SECRET' } } }),
    'GET 777/media': { body: { data: [] } },
    'GET ': (c) => ({ body: c.query.ids === '111_70' ? { '111_70': { id: '111_70', comments: { data: first, paging: { cursors: { after: 'CUR1' } } } } } : {} }),
    'GET 111_70/comments': (c) => ({ body: c.query.after === 'CUR1' ? { data: second } : { data: [] } }),
  };
  const { deps, db, graph } = setup({ vault: linked(), routes, seed: { cs_conversations: [known] } });
  const r1 = await (await cronPull(deps)).json();
  assertEquals([r1.deep, r1.seen, r1.summary.more], [true, 251, 51]);
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'in').length, 200, 'RUN_CAP a run, oldest first');
  assertEquals(db.rows('sync_state').find((r: any) => r.key === 'cs_comments_sync').value.more, true);
  assert(graph.calls.some((c) => c.path === '111/feed' && c.query.after === 'P2'), 'the feed\'s next page');
  assertFalse(graph.calls.some((c) => 'access_token' in c.query), 'the token never in a url');
  assert(graph.calls.every((c) => c.auth === 'Bearer ' + PAGE.token));
  // the next minute: the rest (the backfill has more, so the deep read runs again at once)
  const r2 = await (await cronPull(deps)).json();
  assertEquals([r2.deep, r2.summary.more ?? 0], [true, 0]);
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'in').length, 251);
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'in').some((m: any) => m.external_id === '80_1'), true);
  // then quiet until 15 minutes pass: the minute's read only, no read by id
  const byId = graph.calls.filter((c) => c.path === '').length;
  const r3 = await (await cronPull(deps)).json();
  assertEquals([r3.deep, graph.calls.filter((c) => c.path === '').length], [false, byId]);
});

Deno.test('decision 22: between two deep reads a run asks the inbox about the last 30 minutes of comments only — an older one waits for the deep read, a new one lands at once', async () => {
  const comments = [{ id: '90_1', created_time: minsAgo(45), from: { id: '61', name: 'Old' }, message: 'قديم' }, { id: '90_2', created_time: minsAgo(5), from: { id: '62', name: 'New' }, message: 'جديد' }];
  const routes: Record<string, Route> = { 'GET 111/feed': { body: { data: [{ id: '111_90', created_time: minsAgo(60 * 24), message: 'بوست', comments: { data: comments } }] } }, 'GET 777/media': { body: { data: [] } } };
  const { deps, db } = setup({ vault: linked(), routes, seed: { sync_state: [{ key: 'cs_comments_sync', value: { at: minsAgo(5), more: false } }] } });
  const asked = () => db.calls.filter((c: any) => c.table === 'cs_messages' && c.op === 'select').flatMap((c: any) => c.filters.filter((f: any) => f[0] === 'in').flatMap((f: any) => f[2]));
  const r1 = await (await cronPull(deps)).json();
  assertEquals(r1.deep, false);
  assertEquals(asked(), ['90_2'], 'the inbox asked about the recent comment only');
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'in').map((m: any) => m.external_id), ['90_2'], 'the new one landed at once');
  // the deep read (16 minutes after the last one) asks about every comment of the window: the older one lands
  await db.from('sync_state').upsert({ key: 'cs_comments_sync', value: { at: minsAgo(16), more: false } }, { onConflict: 'key' });
  const r2 = await (await cronPull(deps)).json();
  assertEquals(r2.deep, true);
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'in').map((m: any) => m.external_id).sort(), ['90_1', '90_2']);
});

Deno.test('29 Nov — a reply written on Facebook itself answers the thread («مستنية العميل»); our own reply that comes back before its answer takes its comment id, no second row', async () => {
  const { deps, db } = setup({ vault: linked(), routes: { 'GET 111_500': { body: { id: '111_500', message: 'ترابيزة', created_time: '2026-10-24T10:00:00+0000' } } } });
  await deliver(deps, feedChange({ item: 'comment', verb: 'add', comment_id: '500_1', post_id: '111_500', parent_id: '111_500', from: { id: '42', name: 'Noha H' }, message: 'بكام؟', created_time: 1762000005 }));
  const conv = db.rows('cs_conversations')[0];
  assertEquals(conv.status, 'جديدة');
  await deliver(deps, feedChange({ item: 'comment', verb: 'add', comment_id: '500_2', post_id: '111_500', parent_id: '500_1', from: { id: '111', name: 'Ibtekr Club' }, message: 'بـ 1200', created_time: 1762000050 }));
  assertEquals(db.rows('cs_conversations')[0].status, 'مستنية العميل', 'answered from Facebook');
  await db.from('cs_messages').insert({ conversation_id: conv.id, kind: 'out', text: 'تمام', author: U.reply, external_id: null, delivery: 'queued', meta: {}, created_at: NOW });
  await deliver(deps, feedChange({ item: 'comment', verb: 'add', comment_id: '500_3', post_id: '111_500', parent_id: '500_1', from: { id: '111', name: 'Ibtekr Club' }, message: 'تمام', created_time: 1762000060 }));
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'out').map((m: any) => [m.external_id, m.author, m.delivery]), [['500_2', null, 'sent'], ['500_3', U.reply, 'sent']]);
});

Deno.test('29 Nov — a comment or a reply the deep read brings late never moves its thread backwards: an old comment under our newer reply stays «مستنية العميل», an old page reply under a newer comment stays «مستنية ردنا»', async () => {
  const { deps, db } = setup({ vault: linked(), routes: { 'GET 111_500': { body: { id: '111_500', message: 'ترابيزة', created_time: '2026-10-24T10:00:00+0000' } } } });
  const c = (id: string, parent: string, from: string, t: number, message = 'كلام') => feedChange({ item: 'comment', verb: 'add', comment_id: id, post_id: '111_500', parent_id: parent, from: from === '111' ? { id: '111', name: 'Ibtekr Club' } : { id: from, name: 'Noha H' }, message, created_time: t });
  await deliver(deps, c('500_1', '111_500', '42', 1762000005));
  await deliver(deps, c('500_2', '500_1', '111', 1762000050));
  assertEquals(db.rows('cs_conversations')[0].status, 'مستنية العميل');
  // an older comment of hers, brought late: kept, the thread still answered
  await deliver(deps, c('500_0', '111_500', '42', 1762000001, 'سؤال قديم'));
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'in').map((m: any) => m.external_id).sort(), ['500_0', '500_1']);
  assertEquals(db.rows('cs_conversations')[0].status, 'مستنية العميل', 'an old comment under our newer reply');
  // a newer comment: waiting for us
  await deliver(deps, c('500_3', '111_500', '42', 1762000100, 'طيب والتوصيل؟'));
  assertEquals(db.rows('cs_conversations')[0].status, 'مستنية ردنا');
  // an older reply of the page, brought late: kept, the thread still waiting for us
  await deliver(deps, c('500_9', '500_1', '111', 1762000070, 'رد قديم'));
  assert(db.rows('cs_messages').some((m: any) => m.external_id === '500_9' && m.kind === 'out'));
  assertEquals(db.rows('cs_conversations')[0].status, 'مستنية ردنا', 'an old reply under a newer comment');
});

Deno.test('29 Nov — a comment deleted on Facebook leaves the inbox (0176 cs_comments_drop with its id); one we never had = ignored:removed', async () => {
  const { deps, db, drops } = setup({ vault: linked(), dropAnswer: (ids) => (ids.includes('500_1') ? 2 : 0) });
  await deliver(deps, feedChange({ item: 'comment', verb: 'remove', comment_id: '500_1', post_id: '111_500', parent_id: '111_500', from: { id: '42', name: 'Noha H' }, created_time: 1762000005 }));
  await deliver(deps, feedChange({ item: 'comment', verb: 'remove', comment_id: '500_9', post_id: '111_500', created_time: 1762000006 }));
  assertEquals(drops, [['500_1'], ['500_9']]);
  assertEquals(db.rows('cs_channel_events').map((e: any) => [e.status, e.summary]), [['ok', { removed: 1 }], ['ignored', { 'ignored:removed': 1 }]]);
});

Deno.test('29 Nov — comments_delete: cs.manage F only; the customer\'s comments then the page\'s replies deleted on Graph (never a private reply), «gone already» counts, a refused one keeps its thread; 0176 drops what went', async () => {
  const C1 = '0000000c-0000-4000-8000-000000000001', C2 = '0000000c-0000-4000-8000-000000000002', C3 = '0000000c-0000-4000-8000-000000000003';
  const conv = (id: string, x: any) => ({ id, status: 'مستنية ردنا', created_at: NOW, updated_at: NOW, assignee: null, ...x });
  const seed = {
    cs_conversations: [conv(C1, { seg: 'comments', platform: 'facebook', channel: 'messenger', external_id: '111_9:42' }), conv(C2, { seg: 'comments', platform: 'instagram', channel: 'instagram', external_id: '1801:77' }), conv(C3, { seg: 'customers', platform: 'messenger', channel: 'messenger', external_id: '900' })],
    cs_messages: [
      { conversation_id: C1, kind: 'in', text: 'بكام؟', external_id: '9_1', meta: { comment_id: '9_1' }, created_at: NOW },
      { conversation_id: C1, kind: 'out', text: 'أهلا', author: U.manage, external_id: '9_3', delivery: 'sent', meta: { reply_to_comment: '9_1' }, created_at: NOW },
      { conversation_id: C1, kind: 'out', text: 'على الخاص', author: U.manage, external_id: 'm_private', delivery: 'sent', meta: { private: true }, created_at: NOW },
      { conversation_id: C2, kind: 'in', text: 'حلو', external_id: '1801_5', meta: { comment_id: '1801_5' }, created_at: NOW },
    ],
  };
  const routes: Record<string, Route> = {
    'DELETE 9_1': { body: { success: true } },
    'DELETE 9_3': { status: 400, body: { error: { code: 100, error_subcode: 33, message: 'does not exist' } } }, // went with its comment
    'DELETE 1801_5': { status: 403, body: { error: { code: 200, message: 'Permissions error' } } },
  };
  const { deps, db, graph, drops } = setup({ vault: linked(), routes, seed });
  assertEquals((await call(deps, { action: 'comments_delete', conversation_ids: [C1] }, 'jwt-reply')).res.status, 401, 'cs.reply is not enough');
  const r = await call(deps, { action: 'comments_delete', conversation_ids: [C1, C2, C3] }, 'jwt-manage');
  assertEquals([r.res.status, r.body.result, r.body.deleted, r.body.comments], [200, 'partial', [C1], 2]);
  assertEquals(r.body.failed, [{ id: C3, error: 'not_found' }, { id: C2, error: 'graph_200' }]);
  assertEquals(graph.calls.filter((c) => c.method === 'DELETE').map((c) => c.path), ['9_1', '9_3', '1801_5'], 'the private reply never');
  assert(graph.calls.every((c) => c.auth === 'Bearer ' + PAGE.token));
  assertEquals(drops, [['9_1', '9_3']]);
  const log = db.rows('activity_log').at(-1);
  assertEquals([log.action, log.new_value], ['cs.comment.delete', '1 · 2']);
  // a member who sees only the threads assigned to them: nothing done, 502
  const p = await call(deps, { action: 'comments_delete', conversation_ids: [C2] }, 'jwt-partm');
  assertEquals([p.res.status, p.body.result, p.body.failed], [502, 'failed', [{ id: C2, error: 'not_found' }]]);
  // the input: 1 … 25 ids; a page linked
  for (const bad of [[], ['x'], Array.from({ length: 26 }, (_, i) => '0000000c-0000-4000-8000-0000000001' + String(i).padStart(2, '0'))]) assertEquals((await call(deps, { action: 'comments_delete', conversation_ids: bad }, 'jwt-manage')).res.status, 400);
  assertEquals((await call(setup({ seed }).deps, { action: 'comments_delete', conversation_ids: [C1] }, 'jwt-manage')).res.status, 503);
});

// ---------------------------------------------------------------- 30 Nov — the Instagram DMs pull (docs/superpowers/plans/2026-11-30-ig-dms-pull.md)
const cronDms = (deps: any, secret = 'sync-secret-ok') => handler(new Request('http://x/cs-channel', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-secret': secret }, body: JSON.stringify({ action: 'dms_pull' }) }), deps);
const isoAgo = (m: number) => new Date(Date.parse(NOW) - m * 60000).toISOString();
const dmConvs = () => ({ data: [
  { id: 'c1', updated_time: minsAgo(2), messages: { data: [
    { id: 'mid_c1_3', created_time: minsAgo(2), from: { id: '777', username: 'ibtekr.club' }, to: { data: [{ id: '501', username: 'noha_h' }] }, message: 'أهلا بيكي' },
    { id: 'mid_c1_2', created_time: minsAgo(5), from: { id: '501', username: 'noha_h' }, to: { data: [{ id: '777', username: 'ibtekr.club' }] }, message: 'بكام الكرسي؟' },
    { id: 'mid_c1_1', created_time: minsAgo(60 * 30), from: { id: '501', username: 'noha_h' }, to: { data: [{ id: '777', username: 'ibtekr.club' }] }, message: 'مساء الخير' },
  ] } },
  { id: 'c2', updated_time: minsAgo(60 * 24 * 3), messages: { data: [
    { id: 'mid_c2_2', created_time: minsAgo(60 * 24 * 3), from: { id: '777', username: 'ibtekr.club' }, to: { data: [{ id: '502', username: 'ali.k' }] }, message: 'تمام' },
    { id: 'mid_c2_1', created_time: minsAgo(60 * 24 * 3 + 5), from: { id: '502', username: 'ali.k' }, to: { data: [{ id: '777' }] }, message: 'ممكن السعر؟' },
  ] } },
  { id: 'c3', updated_time: minsAgo(60 * 24 * 45), messages: { data: [] } }, // past the 30 days: the read stops
] });

Deno.test('30 Nov — dms_pull: the first run reads the last 30 days, the latest conversations first; past 24 hours = history («اتحلت», no auto rule), the last day new; the page\'s own message an echo; the next minute writes nothing', async () => {
  let autoChecks = 0;
  const routes: Record<string, Route> = {
    'GET 111/conversations': (c) => (c.query.platform === 'instagram' && /messages\.limit\(20\)/.test(c.query.fields) ? { body: dmConvs() } : { status: 400, body: { error: { code: 100 } } }),
    'GET 501': { body: { name: 'Noha H', username: 'noha_h' } },
    'GET 502': { status: 400, body: { error: { code: 230, message: 'no profile' } } },
  };
  const { deps, db, graph } = setup({ vault: linked(), routes, fail: (c) => { if (c.table === 'settings' && c.op === 'select') autoChecks++; return null; } });
  assertEquals((await cronDms(deps, 'wrong')).status, 401);
  const r = await (await cronDms(deps)).json();
  assertEquals([r.result, r.convs, r.seen, r.scanning], ['ok', 2, 5, false]);
  const convs = db.rows('cs_conversations');
  const noha = convs.find((c: any) => c.external_id === '501'); const ali = convs.find((c: any) => c.external_id === '502');
  assertEquals([noha.channel, noha.platform, noha.seg, noha.status, ali.status], ['instagram', 'instagram', 'customers', 'مستنية العميل', 'اتحلت']);
  assertEquals(ali.created_at, isoAgo(60 * 24 * 3 + 5), 'a history conversation opens at its first message\'s own time');
  const msgs = db.rows('cs_messages'); const by = (id: string) => msgs.find((m: any) => m.external_id === id);
  assertEquals(msgs.length, 5);
  assertEquals([by('mid_c1_1').kind, by('mid_c1_1').meta.history, by('mid_c1_2').meta.history, by('mid_c1_3').kind, by('mid_c1_3').author, by('mid_c1_3').meta.echo], ['in', true, undefined, 'out', null, true]);
  assertEquals([by('mid_c2_1').meta.history, by('mid_c2_2').meta.history, by('mid_c2_2').kind], [true, true, 'out']);
  assert(msgs.every((m: any) => m.meta.pulled === true));
  assertEquals(by('mid_c1_2').created_at, isoAgo(5), 'its own time');
  // the customers: the profile's name, else the conversation's @username
  assertEquals(db.rows('cs_customers').map((c: any) => [c.name, c.ig, c.created_from, c.source]).sort(), [['Noha H', '@noha_h', 'channel', 'إنستجرام'], ['ali.k', '@ali.k', 'channel', 'إنستجرام']].sort());
  assertEquals(autoChecks, 1, 'the auto rules for the one fresh incoming message only');
  const st = db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync').value;
  assertEquals([st.cursor, st.scan, st.basic], [isoAgo(2), null, false]);
  const ev = db.rows('cs_channel_events').at(-1);
  assertEquals([ev.object, ev.entry_id, ev.status, ev.summary.messages, ev.summary.history, ev.summary.echoes, ev.summary.convs], ['dm_pull', '777', 'ok', 1, 3, 1, 2]);
  assert(!JSON.stringify(ev).includes('الكرسي') && !JSON.stringify(ev).includes('noha'), 'no text, no name in the log');
  assertFalse(graph.calls.some((c) => 'access_token' in c.query), 'the token never in a url');
  assert(graph.calls.filter((c) => c.path === '111/conversations').every((c) => c.auth === 'Bearer ' + PAGE.token));
  assertEquals(graph.calls.filter((c) => c.method !== 'GET').length, 0, 'read-only');
  // the next minute: the conversations since the cursor only, nothing written, no log row
  const before = [db.rows('cs_messages').length, db.rows('cs_channel_events').length];
  const r2 = await (await cronDms(deps)).json();
  assertEquals([r2.scanning, r2.convs], [false, 1]);
  assertEquals([db.rows('cs_messages').length, db.rows('cs_channel_events').length], before);
  // the admin by hand; a member never
  assertEquals((await call(deps, { action: 'dms_pull' }, 'jwt-reply')).res.status, 401);
  assertEquals((await call(deps, { action: 'dms_pull' }, 'jwt-admin')).res.status, 200);
  // the admin's Instagram card: the last message in is the pull's
  const probe = setup({ vault: linked(), seed: { cs_channel_events: db.rows('cs_channel_events') }, routes: { 'GET 1234567890/subscriptions': { body: { data: [] } }, 'GET 111/conversations': { body: { data: [] } } } });
  assertEquals((await call(probe.deps, { action: 'status' }, 'jwt-admin')).body.ig_probe.last_at, ev.received_at);
});

Deno.test('30 Nov — dms_pull: our own send is no second message; a refused field falls back to the basic ones (remembered); a person Graph hides is counted, never guessed; not linked / no Instagram → skipped', async () => {
  const CONV = 'd2000000-0000-4000-8000-000000000001';
  const seed = { cs_conversations: [{ id: CONV, seg: 'customers', platform: 'instagram', channel: 'instagram', external_id: '501', status: 'مستنية العميل', created_at: NOW, updated_at: NOW }],
    cs_messages: [{ id: 'd2000000-0000-4000-8000-000000000002', conversation_id: CONV, kind: 'out', text: 'أهلا بيكي', author: U.reply, external_id: 'm_send_1', delivery: 'sent', meta: {}, created_at: isoAgo(3) }] };
  const body = { data: [{ id: 'c1', updated_time: minsAgo(2), messages: { data: [
    { id: 'mid_c1_3', created_time: minsAgo(2), from: { id: '777', username: 'ibtekr.club' }, to: { data: [{ id: '501', username: 'noha_h' }] }, message: 'أهلا بيكي' }, // our own send, another id
    { id: 'mid_c1_x', created_time: minsAgo(3), from: { username: 'someone' }, message: 'من غير id' }, // Graph hides the person
  ] } }] };
  const routes: Record<string, Route> = { 'GET 111/conversations': (c) => (/attachments/.test(c.query.fields) ? { status: 400, body: { error: { code: 100, message: 'Tried accessing nonexisting field (story)' } } } : { body }) };
  const { deps, db, graph } = setup({ vault: linked(), routes, seed });
  const r = await (await cronDms(deps)).json();
  assertEquals([r.summary.basic_fields, r.summary.ignored, r.summary.hidden], [1, 1, 1]);
  assertEquals(db.rows('cs_messages').length, 1, 'no echo row for our own send');
  assertEquals(db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync').value.basic, true);
  assertEquals(db.rows('cs_channel_events').at(-1).status, 'ignored');
  graph.calls.length = 0;
  await cronDms(deps);
  assert(graph.calls.length === 1 && !/attachments/.test(graph.calls[0].query.fields), 'the basic fields straight away');
  // not linked; a page without an Instagram account
  assertEquals(await (await cronDms(setup({ routes }).deps)).json(), { result: 'skipped', reason: 'not_linked' });
  const noIg = { meta_pages: JSON.stringify({ page: { ...PAGE, ig: null }, linked_by: U.admin, linked_at: NOW }) };
  assertEquals(await (await cronDms(setup({ vault: noIg, routes }).deps)).json(), { result: 'skipped', reason: 'no_instagram' });
});

Deno.test('30 Nov — dms_pull: DM_CAP new messages a run (the latest conversations first), the rest the next minute; a Graph refusal keeps the cursor and logs its code', async () => {
  const conv = (k: number) => ({ id: 'cc' + k, updated_time: minsAgo(20 + k), messages: { data: Array.from({ length: 20 }, (_, i) => ({ id: `mid_${k}_${i}`, created_time: minsAgo(40 + k + i), from: { id: String(600 + k), username: 'u' + k }, message: 'رسالة ' + i })) } });
  let refuse = false;
  const routes: Record<string, Route> = { 'GET 111/conversations': () => (refuse ? { status: 400, body: { error: { code: 10, message: 'no access' } } } : { body: { data: Array.from({ length: 11 }, (_, k) => conv(k)) } }) };
  const { deps, db } = setup({ vault: linked(), routes });
  const r1 = await (await cronDms(deps)).json();
  assertEquals([r1.seen, r1.summary.messages, r1.summary.more], [220, 200, 20]);
  const ins = () => db.rows('cs_messages').filter((m: any) => m.kind === 'in');
  assertFalse(ins().some((m: any) => m.external_id.startsWith('mid_10_')), 'the oldest conversation waits');
  const st1 = db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync').value;
  assertEquals([st1.scan, st1.cursor], [null, null], 'what is left keeps the scan where it was');
  const r2 = await (await cronDms(deps)).json();
  assertEquals([r2.scanning, r2.summary.messages, r2.summary.more ?? 0, ins().length], [false, 20, 0, 220]);
  const st2 = db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync').value;
  assertEquals([st2.scan, st2.cursor], [null, isoAgo(20)]);
  // Meta refuses: the cursor stays, the code in the log
  refuse = true;
  await cronDms(deps);
  const st3 = db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync').value;
  assertEquals(st3.cursor, isoAgo(20));
  const ev = db.rows('cs_channel_events').at(-1);
  assertEquals([ev.object, ev.status, ev.error], ['dm_pull', 'error', 'graph_10']);
});

Deno.test('30 Nov — dms_pull reads a page a minute: the scan\'s next page kept for the next run (never the token), the newest page read too while it runs; a failed read keeps the scan where it is', async () => {
  const conv = (id: string, user: string, mins: number, msgs: [string, number][]) => ({ id, updated_time: minsAgo(mins), messages: { data: msgs.map(([m, at]) => ({ id: m, created_time: minsAgo(at), from: { id: user, username: 'u' + user }, message: 'رسالة ' + m })) } });
  const NEXT = 'https://graph.facebook.com/v21.0/111/conversations?platform=instagram&limit=10&after=P2&access_token=SECRET';
  const make = () => {
    const flags = { newMsg: false, failP2: false };
    const routes: Record<string, Route> = {
      'GET 111/conversations': (c) => {
        if (c.query.after === 'P2') return flags.failP2 ? { status: 500, body: { error: { code: 2 } } } : { body: { data: [conv('c3', '603', 50, [['m3', 50]]), conv('c4', '604', 60, [['m4', 60]])] } };
        const c1 = flags.newMsg ? conv('c1', '601', 1, [['m1b', 1], ['m1', 10]]) : conv('c1', '601', 10, [['m1', 10]]);
        return { body: { data: [c1, conv('c2', '602', 20, [['m2', 20]])], paging: { next: NEXT } } };
      },
    };
    return { flags, ...setup({ vault: linked(), routes }) };
  };
  const a = make();
  const st = () => a.db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync').value;
  const ins = () => a.db.rows('cs_messages').filter((m: any) => m.kind === 'in').map((m: any) => m.external_id).sort();
  const r1 = await (await cronDms(a.deps)).json();
  assertEquals([r1.convs, r1.seen, r1.scanning], [2, 2, true]);
  assert(st().scan.next.includes('after=P2') && !st().scan.next.includes('SECRET'), 'the next page kept, never the token');
  assertEquals([st().cursor, st().scan.pages], [null, 1]);
  // the next minute: the scan's second page, and the newest page for what came in meanwhile (a new message in c1)
  a.flags.newMsg = true;
  const reads = () => a.graph.calls.filter((c) => c.path === '111/conversations');
  const before = reads().length;
  const r2 = await (await cronDms(a.deps)).json();
  assertEquals([r2.scanning, reads().length - before], [false, 2], 'the scan\'s page and the newest page');
  assertEquals(reads().slice(-2).map((c) => c.query.after ?? null), ['P2', null]);
  assert(reads().every((c) => c.auth === 'Bearer ' + PAGE.token && !('access_token' in c.query)));
  assertEquals(ins(), ['m1', 'm1b', 'm2', 'm3', 'm4']);
  assertEquals([st().scan, st().cursor], [null, isoAgo(1)], 'the scan done: the cursor at the newest conversation read');
  // a failed read: the scan stays where it was, the code in the log
  const b = make();
  await cronDms(b.deps);
  b.flags.failP2 = true;
  await cronDms(b.deps);
  const sb = b.db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync').value;
  assert(sb.scan && sb.scan.next.includes('after=P2') && sb.scan.pages === 1);
  const ev = b.db.rows('cs_channel_events').at(-1);
  assertEquals([ev.object, ev.status, ev.error], ['dm_pull', 'error', 'graph_2']);
  b.flags.failP2 = false;
  const r3 = await (await cronDms(b.deps)).json();
  assertEquals(r3.scanning, false);
  assertEquals(b.db.rows('cs_messages').filter((m: any) => m.kind === 'in').length, 4);
});

Deno.test('30 Nov — dms_pull: one run at a time — a run notes its start before its first read and clears it at its end; a minute that finds one going steps aside (no Graph read); a stale start (the function killed) does not hold the pull; a run that falls over clears its start', async () => {
  let sawRun: unknown = null; let dbRef: any = null;
  const stateOf = (db: any) => db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync')?.value;
  const routes: Record<string, Route> = { 'GET 111/conversations': () => { sawRun = stateOf(dbRef)?.run ?? null; return { body: dmConvs() }; } };
  const seed = (run: string) => ({ sync_state: [{ key: 'cs_ig_dms_sync', value: { cursor: null, scan: null, basic: false, run }, updated_at: NOW }] });
  // another run started a minute ago and is still going: this one steps aside
  const busy = setup({ vault: linked(), routes, seed: seed(isoAgo(1)) });
  dbRef = busy.db;
  assertEquals(await (await cronDms(busy.deps)).json(), { result: 'skipped', reason: 'running' });
  assertEquals(busy.graph.calls.length, 0, 'no Graph read');
  assertEquals([stateOf(busy.db).run, busy.db.rows('cs_channel_events').length], [isoAgo(1), 0], 'its start untouched, no log row');
  // a start three minutes old (the function killed mid-run): the pull goes on — its own start noted before the read, cleared at its end
  const stale = setup({ vault: linked(), routes, seed: seed(isoAgo(3)) });
  dbRef = stale.db;
  assertEquals((await (await cronDms(stale.deps)).json()).result, 'ok');
  assertEquals(sawRun, NOW, 'the start written before the first read');
  assertFalse('run' in stateOf(stale.db), 'cleared at the end');
  assertEquals(stale.db.rows('cs_messages').length, 5);
  // a run that falls over (the inbox read fails): 500, and its start cleared so the next minute runs
  const down = setup({ vault: linked(), routes, fail: (c: any) => (c.table === 'cs_messages' && c.op === 'select' ? { code: '57P01', message: 'down' } : null) });
  dbRef = down.db;
  assertEquals((await cronDms(down.deps)).status, 500);
  assertEquals(sawRun, NOW);
  assertFalse('run' in stateOf(down.db));
});

// ---------------------------------------------------------------- 15 Dec: a run of messages = one reply (docs/superpowers/plans/2026-12-15-autoreply-burst.md)
// ---------------------------------------------------------------- decision 23 (usage plan): the one Meta pull
const cronMeta = (deps: any, secret = 'sync-secret-ok') => handler(new Request('http://x/cs-channel', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-secret': secret }, body: JSON.stringify({ action: 'meta_pull' }) }), deps);
const metaRoutes = (): Record<string, Route> => ({
  'GET 111/feed': { body: { data: [{ id: '111_95', created_time: minsAgo(60), message: 'بوست', comments: { data: [{ id: '95_1', created_time: minsAgo(3), from: { id: '63', name: 'Mona' }, message: 'بكام؟' }] } }] } },
  'GET 777/media': { body: { data: [] } },
  'GET 111/conversations': (c) => (c.query.platform === 'instagram' ? { body: dmConvs() } : { status: 400, body: { error: { code: 100 } } }),
  'GET 501': { body: { name: 'Noha H', username: 'noha_h' } },
  'GET 502': { status: 400, body: { error: { code: 230, message: 'no profile' } } },
});
Deno.test('decision 23: meta_pull runs the comments pull and the DMs pull side by side — one secret check, one read of the page\'s token, one read of both states; each pull answers and keeps its own state; the members never', async () => {
  const { deps, db } = setup({ vault: linked(), routes: metaRoutes() });
  assertEquals((await cronMeta(deps, 'wrong')).status, 401);
  const n0 = db.calls.length;
  const res = await cronMeta(deps); const b = await res.json();
  assertEquals([res.status, b.result, b.comments.status, b.comments.result, b.comments.deep, b.dms.status, b.dms.result, b.dms.convs], [200, 'ok', 200, 'ok', true, 200, 'ok', 2]);
  const run = db.calls.slice(n0);
  assertEquals(run.filter((c: any) => c.op === 'rpc').map((c: any) => c.name), ['sync_secret_matches', 'cs_secret_get'], 'one secret check, one read of the page\'s token');
  const stateReads = run.filter((c: any) => c.table === 'sync_state' && c.op === 'select');
  assertEquals(stateReads.length, 1, 'both states in one read');
  assertEquals(((stateReads[0] as any).filters.find((x: any) => x[0] === 'in')[2] as string[]).slice().sort(), ['cs_comments_sync', 'cs_ig_dms_sync']);
  const ins = db.rows('cs_messages').filter((m: any) => m.kind === 'in').map((m: any) => m.external_id).sort();
  assertEquals(ins, ['95_1', 'mid_c1_1', 'mid_c1_2', 'mid_c2_1'], 'the comment and the DMs both landed');
  const st = (k: string) => db.rows('sync_state').find((x: any) => x.key === k)?.value;
  assertEquals([st('cs_comments_sync')?.at, st('cs_ig_dms_sync')?.cursor, st('cs_ig_dms_sync')?.run], [NOW, isoAgo(2), undefined], 'each pull keeps its own state; the DMs run\'s start is cleared');
  // the next run: the comments pull is not deep (its state was read with the DMs\' one), nothing new is written, still one state read
  const n1 = db.calls.length; const msgs = db.rows('cs_messages').length;
  const b2 = await (await cronMeta(deps)).json();
  assertEquals([b2.comments.deep, b2.dms.result, db.rows('cs_messages').length], [false, 'ok', msgs]);
  assertEquals(db.calls.slice(n1).filter((c: any) => c.table === 'sync_state' && c.op === 'select').length, 1);
  // a member (even the admin) cannot run it: the sync secret only
  assertEquals((await call(deps, { action: 'meta_pull' }, 'jwt-admin')).res.status, 400);
});
Deno.test('decision 23: one pull falling over never stops the other — the DMs\' inbox read fails, the comments land, the DMs\' state goes back as it was', async () => {
  const fail = (c: any) => (c.table === 'cs_messages' && c.op === 'select' && JSON.stringify(c.filters ?? []).includes('mid_') ? { code: 'XX000', message: 'boom' } : null);
  const { deps, db } = setup({ vault: linked(), routes: metaRoutes(), fail, seed: { sync_state: [{ key: 'cs_ig_dms_sync', value: { at: isoAgo(5), cursor: isoAgo(60 * 24), scan: null, basic: false } }] } });
  const b = await (await cronMeta(deps)).json();
  assertEquals([b.result, b.comments.result, b.dms.status, b.dms.result], ['ok', 'ok', 500, 'failed']);
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'in').map((m: any) => m.external_id), ['95_1']);
  const dm = db.rows('sync_state').find((x: any) => x.key === 'cs_ig_dms_sync').value;
  assertEquals([dm.cursor, dm.run], [isoAgo(60 * 24), undefined], 'the cursor kept, the run\'s start cleared — the next run tries again');
});
Deno.test('decision 23: meta_pull with no page linked → skipped before any state read; a failed state read leaves each pull to read its own', async () => {
  const none = setup({ routes: metaRoutes() });
  const r0 = await (await cronMeta(none.deps)).json();
  assertEquals([r0.result, r0.reason], ['skipped', 'not_linked']);
  assertEquals(none.db.calls.filter((c: any) => c.table === 'sync_state').length, 0);
  let failed = false;
  const fail = (c: any) => (!failed && c.table === 'sync_state' && c.op === 'select' && (c.filters ?? []).some((x: any) => x[0] === 'in') ? (failed = true, { code: '57014', message: 'timeout' }) : null);
  const { deps, db } = setup({ vault: linked(), routes: metaRoutes(), fail });
  const b = await (await cronMeta(deps)).json();
  assertEquals([b.comments.result, b.dms.result], ['ok', 'ok']);
  assertEquals(db.calls.filter((c: any) => c.table === 'sync_state' && c.op === 'select' && (c.filters ?? []).some((x: any) => x[0] === 'eq')).length, 2, 'each pull read its own state');
});

Deno.test('«الرد الآلي» on Messenger: a second message while the first one waits — one reply for the two, the first run gives its turn (`newer`)', async () => {
  const sends: any[] = [];
  const s = setup({ vault: linked(), routes: { 'POST me/messages': (c) => { sends.push(c.body); return { body: { recipient_id: '900', message_id: 'm_auto' + sends.length } }; } },
    seed: { cs_channels: CHANNELS.map((c) => (c.id === 'messenger' ? { ...c, status: 'connected' } : c)),
      settings: [{ section: 'ar', data: { live: true, liveFor: [], from: '00:00', to: '00:00', gapMin: 20, gapMax: 60, silenceH: 2, unk: { text: 'الفريق هيتواصل معاك', to: { customers: ['cs', 'all'] } } } }, { section: 'cs', data: { auto: {} } }],
      ar_items: [
        { id: '00000000-0000-4000-8000-00000000a7e1', aud: 'customers', kind: 'reply', name: 'رد ترحيبي', active: true, spec: { keys: ['السلام عليكم'], keysEn: [], text: 'أهلًا بحضرتك 👋', textEn: '', first: true, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } },
        { id: '00000000-0000-4000-8000-00000000a7e2', aud: 'customers', kind: 'reply', name: 'مواعيد الشغل', active: true, spec: { keys: ['مواعيدكم'], keysEn: [], text: 'من 9 الصبح لـ 10 بالليل.', textEn: '', first: false, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } }] } });
  const waits: number[] = []; let again = true; const at = Date.parse(NOW) - 60_000;
  const deps: any = { ...s.deps, rand: () => 0.5, sleep: async (ms: number) => { waits.push(ms);
    if (again) { again = false; await deliver(deps, page(msgEvent('900', 'm_run2', 'مواعيدكم', at + 9000))); } } };
  await deliver(deps, page(msgEvent('900', 'm_run1', 'السلام عليكم', at)));
  assertEquals(waits, [40_000, 40_000], 'the page\'s DMs wait between gapMin and gapMax, like a Meta number');
  assertEquals(sends.length, 1, 'one automatic message for the two');
  assertEquals(unsign(sends[0]).message.text, 'من 9 الصبح لـ 10 بالليل.');
  assertEquals(s.db.rows('ar_runs').map((r: any) => [r.what, r.result, r.code]), [['reply', 'sent', null], ['hold', 'skipped', 'newer']]);
});
