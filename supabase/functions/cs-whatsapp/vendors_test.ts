// deno-lint-ignore-file no-explicit-any
// cs-whatsapp — «واتساب المبتكرين» (wa2) on the Cloud API (docs/superpowers/plans/2026-12-02-wa-vendors.md, 0201): the makers' number
// beside WhatsApp 1. Its own link (Vault meta_wa2); the webhook routes each event by its WABA and phone number id (the two numbers may
// share a WABA, and one entry may carry both); a maker's message → the maker by phone → the wa2 conversation; the history of the makers'
// threads only; the send from the makers' number; one number never on both channels; a disconnect keeps a shared WABA subscribed.
// WhatsApp 1's own tests stay in index_test.ts, untouched. No network: a fake fetch routes «METHOD path» of Graph.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { handler, signBody } from './index.ts';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';

const U = { admin: '00000000-0000-4000-8000-0000000002d1', reply: '00000000-0000-4000-8000-0000000002d2' };
const MEMBERS: Record<string, { uid: string; admin?: boolean; view?: string; reply?: string }> = {
  'jwt-admin': { uid: U.admin, admin: true }, 'jwt-reply': { uid: U.reply, view: 'F', reply: 'F' },
};
const SECRET = 'app-secret-0123456789abcdef';
const WA_ENV = { ...ENV, META_APP_ID: '1234567890', META_APP_SECRET: SECRET, META_VERIFY_TOKEN: 'verify-me', META_WA_CONFIG_ID: '5550001112' };
const WABA = '1029384756'; const PHONE1 = '5566778899'; const PHONE2 = '5566778800';
const TOKEN1 = 'EAAW'.repeat(12); const TOKEN2 = 'EAAV'.repeat(12);
const LINK1 = { token: TOKEN1, waba_id: WABA, phone_id: PHONE1, display: '+20 100 000 0001', name: 'Ibtekr', linked_by: U.admin, linked_at: NOW };
const LINK2 = { token: TOKEN2, waba_id: WABA, phone_id: PHONE2, display: '+20 100 000 0002', name: 'Ibtekr Makers', linked_by: U.admin, linked_at: NOW };
const CHANNELS = [{ id: 'wa1', name: 'واتساب 1 · العملاء', audience: 'customers', kind: 'meta' }, { id: 'wa2', name: 'واتساب المبتكرين', audience: 'vendors', kind: 'meta', cap_per_day: 150 }];
const V = { a: '00000000-0000-4000-8000-0000000002a1', b: '00000000-0000-4000-8000-0000000002a2', gone: '00000000-0000-4000-8000-0000000002a3' };
const VENDORS = [
  { id: V.a, name: 'ورشة الخشب', phone: '01011112222', alt_phone: null },
  { id: V.b, name: 'نسيج', phone: '01099990000', alt_phone: '+20 122 333 4444' },
  { id: V.gone, name: 'مؤرشف', phone: '01055556666', archived_at: NOW },
];
type Route = { status?: number; body?: unknown } | ((call: any) => { status?: number; body?: unknown });
function fakeGraph(routes: Record<string, Route> = {}) {
  const calls: any[] = [];
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const h = new Headers(init.headers);
    const call = { method: init.method ?? 'GET', path: url.pathname.replace(/^\/v25\.0\//, ''), query: Object.fromEntries(url.searchParams), auth: h.get('authorization'), body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const r = routes[`${call.method} ${call.path}`]; const reply = typeof r === 'function' ? r(call) : r;
    if (!reply) return new Response(JSON.stringify({ error: { message: 'no route', code: 100 } }), { status: 404 });
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}
const NAMES = ['meta_wa', 'meta_wa2'];
function setup({ seed = {}, vault = {} as Record<string, string | null>, routes = {} as Record<string, Route> } = {}) {
  const rpc = {
    cs_secret_get: ({ p_name }: any) => { if (!NAMES.includes(p_name)) throw new Error('unknown secret'); return vault[p_name] ?? null; },
    cs_secret_set: ({ p_name, p_value }: any) => { if (!NAMES.includes(p_name)) throw new Error('unknown secret'); if (p_value === null) delete vault[p_name]; else vault[p_name] = p_value; return null; },
  };
  const db = fakeDb({ cs_channels: CHANNELS, vendors: VENDORS, ...seed }, { rpc });
  const userDb = (jwt: string) => { const m = MEMBERS[jwt]; return fakeDb({}, { rpc: m ? { has_perm: ({ key }: any) => (key === 'cs.view' ? m.view ?? 'N' : key === 'cs.reply' ? m.reply ?? 'N' : 'N'), is_admin: () => m.admin ?? false } : {} }); };
  const g = fakeGraph(routes);
  return { deps: { env: WA_ENV, db, now: () => NOW, userDb, userId: async (jwt: string) => MEMBERS[jwt]?.uid ?? null, fetch: g.fetch }, db, vault, graph: g };
}
const both = () => ({ meta_wa: JSON.stringify(LINK1), meta_wa2: JSON.stringify(LINK2) });
async function call(deps: any, body: unknown, jwt: string | null = 'jwt-reply') {
  const res = await handler(new Request('http://x/cs-whatsapp', { method: 'POST', headers: { 'content-type': 'application/json', ...(jwt ? { authorization: 'Bearer ' + jwt } : {}) }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
async function deliver(deps: any, payload: unknown) {
  const raw = JSON.stringify(payload);
  const res = await handler(new Request('http://x/cs-whatsapp', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': await signBody(new TextEncoder().encode(raw), SECRET) }, body: raw }), deps);
  return { res, body: await res.json() };
}
const change = (field: string, value: any, phoneId: string) => ({ field, value: { messaging_product: 'whatsapp', metadata: { display_phone_number: '201000000001', phone_number_id: phoneId }, ...value } });
const wa = (changes: any[], waba = WABA) => ({ object: 'whatsapp_business_account', entry: [{ id: waba, changes }] });
const msg = (from: string, id: string, body: string, ts = '1762250000') => ({ from, id, timestamp: ts, type: 'text', text: { body } });

Deno.test('one entry, two numbers on one WABA: the customer\'s message goes to wa1, the maker\'s to wa2 (by phone or alt phone); an unknown or archived number is ignored and counted', async () => {
  const { deps, db } = setup({ vault: both() });
  const r = await deliver(deps, wa([
    change('messages', { contacts: [{ wa_id: '201012345678', profile: { name: 'منى' } }], messages: [msg('201012345678', 'wamid.C1', 'عندكم توصيل؟')] }, PHONE1),
    change('messages', { messages: [msg('201011112222', 'wamid.V1', 'الأوردر جاهز'), msg('201223334444', 'wamid.V2', 'من رقمي التاني'), msg('201077778888', 'wamid.X', 'مين معايا؟'), msg('201055556666', 'wamid.G', 'أنا مؤرشف')] }, PHONE2),
  ]));
  assertEquals(r.res.status, 200);
  const convs = db.rows('cs_conversations');
  const c1 = convs.find((c: any) => c.channel === 'wa1');
  assertEquals([c1.seg, c1.external_id], ['customers', '01012345678']);
  const mk = convs.filter((c: any) => c.channel === 'wa2').map((c: any) => [c.seg, c.vendor_id, c.customer_id ?? null, c.external_id, c.status]);
  assertEquals(mk, [['vendors', V.a, null, '01011112222', 'جديدة'], ['vendors', V.b, null, '01223334444', 'جديدة']]);
  assertEquals(db.rows('cs_messages').map((m: any) => m.external_id).sort(), ['wamid.C1', 'wamid.V1', 'wamid.V2']);
  assertEquals(db.rows('cs_customers').length, 1, 'no customer is made from a maker\'s number');
  const ev = db.rows('cs_channel_events');
  const wa2ev = ev.find((e: any) => e.summary && e.summary.channel === 'wa2');
  assertEquals([wa2ev.status, wa2ev.summary.messages, wa2ev.summary['ignored:unknown_maker']], ['ok', 2, 2]);
  assert(!JSON.stringify(ev).includes('01077778888') && !JSON.stringify(ev).includes('مين معايا'), 'no number or text in the log');
  // a redelivery is a duplicate; the next message of a maker reopens his conversation for a reply
  await deliver(deps, wa([change('messages', { messages: [msg('201011112222', 'wamid.V1', 'الأوردر جاهز'), msg('201011112222', 'wamid.V3', 'تمام؟')] }, PHONE2)]));
  assertEquals(db.rows('cs_messages').filter((m: any) => m.external_id === 'wamid.V1').length, 1);
  assertEquals(db.rows('cs_conversations').find((c: any) => c.vendor_id === V.a).status, 'مستنية ردنا');
});

Deno.test('the makers\' number alone: its entries are taken with no WhatsApp 1 link; another WABA or another number is not ours', async () => {
  const { deps, db } = setup({ vault: { meta_wa2: JSON.stringify(LINK2) } });
  await deliver(deps, wa([change('messages', { messages: [msg('201011112222', 'wamid.V1', 'صباح الخير')] }, PHONE2)]));
  assertEquals(db.rows('cs_conversations').map((c: any) => [c.channel, c.vendor_id]), [['wa2', V.a]]);
  await deliver(deps, wa([change('messages', { messages: [msg('201011112222', 'wamid.V9', 'x')] }, PHONE1)]));
  await deliver(deps, wa([change('messages', { messages: [msg('201011112222', 'wamid.V8', 'x')] }, PHONE2)], '999999999'));
  assertEquals(db.rows('cs_messages').length, 1);
  assertEquals(db.rows('cs_channel_events').slice(-2).map((e: any) => e.error), ['other_account', 'other_account']);
});

Deno.test('a maker\'s conversation a member opened by hand takes the number; an echo from the phone; a maker\'s history (his threads only, closed); the phone\'s contacts change nothing', async () => {
  const manual = { id: '00000000-0000-4000-8000-0000000002c1', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V.a, external_id: null, status: 'مستنية العميل', created_at: NOW };
  const { deps, db } = setup({ vault: both(), seed: { cs_conversations: [manual] } });
  await deliver(deps, wa([change('messages', { messages: [msg('201011112222', 'wamid.V1', 'وصلت رسالتكم')] }, PHONE2)]));
  assertEquals(db.rows('cs_conversations').length, 1, 'no second conversation');
  assertEquals([db.row('cs_conversations', manual.id).external_id, db.row('cs_conversations', manual.id).status], ['01011112222', 'مستنية ردنا']);
  await deliver(deps, wa([change('smb_message_echoes', { message_echoes: [{ from: '201000000002', to: '201011112222', id: 'wamid.E1', timestamp: '1762250100', type: 'text', text: { body: 'تمام هنبعت المندوب' } }] }, PHONE2)]));
  const echo = db.rows('cs_messages').find((m: any) => m.external_id === 'wamid.E1');
  assertEquals([echo.conversation_id, echo.kind, echo.author ?? null, echo.delivery], [manual.id, 'out', null, 'sent']);
  await deliver(deps, wa([change('history', { history: [{ metadata: { phase: 0, chunk_order: 1, progress: 100 }, threads: [
    { id: '201099990000', messages: [{ from: '201099990000', id: 'wamid.H1', timestamp: '1750000000', type: 'text', text: { body: 'القماش وصل' } }, { from: '201000000002', to: '201099990000', id: 'wamid.H2', timestamp: '1750000060', type: 'text', text: { body: 'تمام' } }] },
    { id: '201077778888', messages: [{ from: '201077778888', id: 'wamid.H3', timestamp: '1750000100', type: 'text', text: { body: 'عميل مش مبتكر' } }] },
  ] }] }, PHONE2)]));
  const hc = db.rows('cs_conversations').find((c: any) => c.vendor_id === V.b);
  assertEquals([hc.channel, hc.status, hc.external_id], ['wa2', 'اتحلت', '01099990000']);
  const hm = db.rows('cs_messages').filter((m: any) => m.meta && m.meta.history);
  assertEquals(hm.map((m: any) => [m.external_id, m.kind]), [['wamid.H1', 'in'], ['wamid.H2', 'out']]);
  assertEquals(db.row('cs_channels', 'wa2').meta.history.progress, 100);
  assertEquals(db.row('cs_channels', 'wa1').meta.history ?? null, null, 'WhatsApp 1\'s progress untouched');
  await deliver(deps, wa([change('smb_app_state_sync', { state_sync: [{ type: 'contact', contact: { full_name: 'أي اسم', phone_number: '+20 101 111 2222' }, action: 'add' }] }, PHONE2)]));
  assertEquals(db.rows('cs_channel_events').at(-1).summary['ignored:contact'], 1);
});

Deno.test('the link of the makers\' number: connect_start for wa2 (an unknown channel 400); the callback keeps WhatsApp 1\'s number out, stores meta_wa2, wa2 connected, its syncs; the same number → 409', async () => {
  const routes: Record<string, Route> = {
    'GET oauth/access_token': { body: { access_token: TOKEN2 } },
    'GET debug_token': { body: { data: { granular_scopes: [{ scope: 'whatsapp_business_management', target_ids: [WABA] }] } } },
    ['GET ' + WABA + '/phone_numbers']: { body: { data: [{ id: PHONE1, display_phone_number: '+20 100 000 0001', verified_name: 'Ibtekr', is_on_biz_app: true }, { id: PHONE2, display_phone_number: '+20 100 000 0002', verified_name: 'Ibtekr Makers', is_on_biz_app: true }] } },
    ['POST ' + WABA + '/subscribed_apps']: { body: { success: true } },
    ['POST ' + PHONE2 + '/smb_app_data']: (c: any) => ({ body: { request_id: 'req2-' + c.body.sync_type } }),
  };
  const { deps, db, vault, graph } = setup({ vault: { meta_wa: JSON.stringify(LINK1) }, routes });
  assertEquals((await call(deps, { action: 'connect_start', channel: 'wa3' }, 'jwt-admin')).body.field, 'channel');
  assertEquals((await call(deps, { action: 'connect_start', channel: 'wa2' }, 'jwt-reply')).res.status, 401);
  const s = await call(deps, { action: 'connect_start', channel: 'wa2' }, 'jwt-admin');
  assertEquals(s.body.channel, 'wa2');
  assertEquals(db.rows('cs_oauth_states')[0].channel, 'wa2');
  const cb = await call(deps, { action: 'connect_callback', code: 'code-123456', state: s.body.state, sdk: true }, 'jwt-admin');
  assertEquals([cb.res.status, cb.body.linked, cb.body.channel_id, cb.body.number.display], [200, true, 'wa2', '+20 100 000 0002']);
  assertEquals([JSON.parse(vault.meta_wa2!).phone_id, JSON.parse(vault.meta_wa!).phone_id], [PHONE2, PHONE1], 'WhatsApp 1\'s link stays');
  const ch = db.row('cs_channels', 'wa2');
  assertEquals([ch.kind, ch.status, ch.number, ch.meta.phone_id, ch.meta.history.request_id], ['meta', 'connected', '+20 100 000 0002', PHONE2, 'req2-history']);
  assertEquals(db.row('cs_channels', 'wa1').status, 'disconnected', 'WhatsApp 1\'s row untouched');
  assertEquals(graph.calls.filter((c: any) => c.path.endsWith('/smb_app_data')).map((c: any) => c.path), [PHONE2 + '/smb_app_data', PHONE2 + '/smb_app_data']);
  assertEquals(db.rows('activity_log').at(-1).entity_id, 'wa2');
  // the session info naming WhatsApp 1's number: refused, nothing stored
  const s2 = await call(deps, { action: 'connect_start', channel: 'wa2' }, 'jwt-admin');
  delete vault.meta_wa2;
  const same = await call(deps, { action: 'connect_callback', code: 'code-123456', state: s2.body.state, sdk: true, phone_id: PHONE1 }, 'jwt-admin');
  assertEquals([same.res.status, same.body.error, same.body.channel], [409, 'same_number', 'wa1']);
  assertEquals(vault.meta_wa2 ?? null, null);
  // the manual link (connect_token) too
  const tok = await call(deps, { action: 'connect_token', channel: 'wa2', token: TOKEN2, waba_id: WABA, phone_id: PHONE1 }, 'jwt-admin');
  assertEquals([tok.res.status, tok.body.error], [409, 'same_number']);
});

Deno.test('send from the makers\' number (a conversation by hand takes the maker\'s phone); status answers both numbers; sync and disconnect per number keep a shared WABA subscribed', async () => {
  const conv = { id: '00000000-0000-4000-8000-0000000002f1', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V.a, external_id: '01011112222', status: 'مستنية ردنا' };
  const hand = { id: '00000000-0000-4000-8000-0000000002f4', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V.b, external_id: null, status: 'مستنية العميل' };
  const m1 = { id: '00000000-0000-4000-8000-0000000002f2', conversation_id: conv.id, kind: 'out', text: 'تمام يا فنان', author: U.reply, delivery: 'queued' };
  const m2 = { id: '00000000-0000-4000-8000-0000000002f3', conversation_id: hand.id, kind: 'out', text: 'محتاجين نأكد معاك', author: U.reply, delivery: 'queued' };
  const routes: Record<string, Route> = {
    ['POST ' + PHONE2 + '/messages']: (c: any) => ({ body: { messages: [{ id: 'wamid.S-' + c.body.to }] } }),
    ['GET ' + PHONE1]: { body: { id: PHONE1, display_phone_number: '+20 100 000 0001', is_on_biz_app: true } },
    ['GET ' + PHONE2]: { body: { id: PHONE2, display_phone_number: '+20 100 000 0002', is_on_biz_app: true, platform_type: 'CLOUD_API' } },
    ['POST ' + PHONE2 + '/smb_app_data']: { body: { request_id: 'again' } },
    ['DELETE ' + WABA + '/subscribed_apps']: { body: { success: true } },
  };
  const { deps, db, vault, graph } = setup({ vault: both(), routes, seed: { cs_conversations: [conv, hand], cs_messages: [m1, m2] } });
  const ok = await call(deps, { action: 'send', message_id: m1.id });
  assertEquals([ok.res.status, ok.body.external_id], [200, 'wamid.S-201011112222']);
  const sent = graph.calls.find((c: any) => c.path === PHONE2 + '/messages');
  assertEquals([sent.body.text.body, sent.auth], ['تمام يا فنان', 'Bearer ' + TOKEN2]);
  assertEquals((await call(deps, { action: 'send', message_id: m2.id })).body.external_id, 'wamid.S-201099990000');
  // status: WhatsApp 1 at the top level as before, the makers' number in wa2
  const st = await call(deps, { action: 'status' }, 'jwt-admin');
  assertEquals([st.body.linked, st.body.channel.id, st.body.wa2.linked, st.body.wa2.channel.id, st.body.wa2.number.display, st.body.wa2.number.biz_app], [true, 'wa1', true, 'wa2', '+20 100 000 0002', true]);
  const member = await call(deps, { action: 'status' }, 'jwt-reply');
  assertEquals([member.body.wa2.linked, member.body.wa2.number ?? null], [true, null], 'a member sees the state, not the number details');
  assert(!JSON.stringify(st.body).includes(TOKEN2));
  assertEquals((await call(deps, { action: 'sync', type: 'history', channel: 'wa2' }, 'jwt-admin')).body.type, 'history');
  assertEquals(db.row('cs_channels', 'wa2').meta.history.request_id, 'again');
  // the makers' number goes: the WABA stays subscribed (WhatsApp 1 is on it); then WhatsApp 1 goes too: now it is left
  await call(deps, { action: 'disconnect', channel: 'wa2' }, 'jwt-admin');
  assertEquals([vault.meta_wa2 ?? null, db.row('cs_channels', 'wa2').status], [null, 'disconnected']);
  assert(!!vault.meta_wa, 'WhatsApp 1 still linked');
  assertEquals(graph.calls.filter((c: any) => c.method === 'DELETE').length, 0);
  await call(deps, { action: 'disconnect' }, 'jwt-admin');
  assertEquals(graph.calls.filter((c: any) => c.method === 'DELETE').map((c: any) => [c.path, c.auth]), [[WABA + '/subscribed_apps', 'Bearer ' + TOKEN1]]);
});

Deno.test('WhatsApp 1 going while the makers\' number shares its WABA: the app stays subscribed; a maker\'s media is fetched with the makers\' token', async () => {
  const conv = { id: '00000000-0000-4000-8000-0000000002e1', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V.a, external_id: '01011112222', status: 'جديدة' };
  const inMsg = { id: '00000000-0000-4000-8000-0000000002e2', conversation_id: conv.id, kind: 'in', text: '[صورة]', delivery: null, meta: { kind: 'image', media_id: '778899001122', mime: 'image/jpeg' } };
  const routes: Record<string, Route> = {
    ['DELETE ' + WABA + '/subscribed_apps']: { body: { success: true } },
    'GET 778899001122': { body: { url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1', mime_type: 'image/jpeg', file_size: 10 } },
    'GET whatsapp_business/attachments/': { body: {} },
  };
  const { deps, vault, graph } = setup({ vault: both(), routes, seed: { cs_conversations: [conv], cs_messages: [inMsg] } });
  await call(deps, { action: 'disconnect' }, 'jwt-admin');
  assertEquals([vault.meta_wa ?? null, !!vault.meta_wa2], [null, true]);
  assertEquals(graph.calls.filter((c: any) => c.method === 'DELETE').length, 0, 'the makers\' number keeps the WABA subscribed');
  await call(deps, { action: 'media_url', message_id: inMsg.id });
  assertEquals(graph.calls.find((c: any) => c.path === '778899001122').auth, 'Bearer ' + TOKEN2);
});
