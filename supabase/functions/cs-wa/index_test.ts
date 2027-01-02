// deno-lint-ignore-file no-explicit-any
// cs-wa handler tests (phase 6.3 + 6.4): the bridge's secret, its state and QR, the inbound messages (customers on wa1, makers on wa2,
// echoes, opt-out, campaign replies), the outbox with its claim, the campaigns' sending (the live switch, the pacing, the result, the
// auto stop, the send-time re-check) and the admin's actions. The fake database of ../_test/fakes.ts; no network.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';
import { campaignRpcs } from '../_test/campaign-rpcs.ts';
import { CODE_MINUTES, messageOf, sealOf, wordHashOf } from '../_shared/store-code.js';

const SECRET = 'b'.repeat(40);
const ADMIN = '00000000-0000-4000-8000-0000000000d1';
// the bridge's numbers since 0215: WhatsApp 1 and 2 (the orders' number wa3 is gone — Safwat 5 Dec «شيل رقم الاوردرات»)
// 0285: WhatsApp 1 does the campaigns here (the admin's choice on the number — none does by itself)
const CHANNELS = [{ id: 'wa1', name: 'واتساب 1 · العملاء', audience: 'customers', kind: 'qr', status: 'disconnected', campaigns: true }, { id: 'wa2', name: 'واتساب 2 · المبتكرين', audience: 'vendors', kind: 'qr', status: 'disconnected' }];
const STATE = [{ channel: 'wa1', status: 'offline', down_since: null }, { channel: 'wa2', status: 'offline', down_since: null }];
// The usage plan's decision 30 (0305): the bridge's reads in one call each. READS on = the fake database answers 0305's functions
// too, from its own rows by the migration's own rules (bridgeReads) — the same scenarios run again that way (withReads); off = the
// functions are not there (PGRST202) and cs-wa reads as before 0305.
let READS = false;
async function withReads(fn: () => Promise<void>) { READS = true; try { await fn(); } finally { READS = false; } }
function bridgeReads(dbOf: () => any): Record<string, (args: any) => unknown> {
  const num = (ch: unknown) => {
    if (typeof ch !== 'string' || !/^wa[1-9][0-9]?$/.test(ch)) return null;
    const c = dbOf().row('cs_channels', ch);
    return c ? { id: c.id, kind: c.kind, audience: c.audience ?? null, status: c.status ?? null, number: c.number ?? null, since: c.since ?? null } : null;
  };
  const by = (k: string) => (a: any, b: any) => String(a[k] ?? '').localeCompare(String(b[k] ?? ''));
  return {
    cs_wa_state_read: ({ p_channel }: any) => {
      const n = num(p_channel); if (!n) return null;
      const s = dbOf().row('cs_wa_state', p_channel, 'channel');
      return { num: n, state: s ? { status: s.status, command: s.command, down_since: s.down_since, history: s.history, qr_svg: s.qr_svg, phone: s.phone, updated_at: s.updated_at } : null };
    },
    cs_wa_receipt: ({ p_channel, p_ids, p_status }: any) => {
      if (!num(p_channel)) return null;
      const from = p_status === 'read' ? ['sent', 'delivered'] : p_status === 'delivered' ? ['sent'] : null;
      if (!from || !Array.isArray(p_ids) || !p_ids.length || p_ids.length > 100) return null;
      const db = dbOf(); const ks = new Set<string>();
      for (const m of db.rows('cs_messages')) if (p_ids.includes(m.external_id) && m.kind === 'out' && from.includes(m.delivery)) db.patch('cs_messages', m.id, { delivery: p_status });
      for (const r of db.rows('cs_campaign_recipients')) if (p_ids.includes(r.wa_id) && from.includes(r.status)) { db.patch('cs_campaign_recipients', r.id, { status: p_status }); ks.add(String(r.campaign_id)); }
      return { campaigns: [...ks] };
    },
    cs_wa_outbox_read: ({ p_channel }: any) => {
      const n = num(p_channel); if (!n) return null;
      if (n.kind === 'meta') return { num: n };
      const aud = ['customers', 'vendors', 'team'].includes(String(n.audience)) ? n.audience : p_channel === 'wa2' ? 'vendors' : 'customers';
      const db = dbOf(); const convs = db.rows('cs_conversations'); const msgs = db.rows('cs_messages');
      const asked = msgs.filter((m: any) => m.revoke_state === 'queued' && ['out', 'auto'].includes(m.kind)).sort(by('revoke_at')).slice(0, 200)
        .map((m: any) => ({ id: m.id, conversation_id: m.conversation_id, kind: m.kind, external_id: m.external_id, created_at: m.created_at, revoke_at: m.revoke_at }));
      const askedIn = new Set(asked.map((m: any) => m.conversation_id));
      const rconvs = convs.filter((c: any) => c.channel === p_channel && askedIn.has(c.id)).map((c: any) => ({ id: c.id, seg: c.seg, customer_id: c.customer_id, vendor_id: c.vendor_id, member_id: c.member_id, external_id: c.external_id }));
      const open = new Map(convs.filter((c: any) => c.channel === p_channel && c.seg === aud && c.status !== 'اتحلت').map((c: any) => [c.id, c]));
      const queued = msgs.filter((m: any) => open.has(m.conversation_id) && ['out', 'auto'].includes(m.kind) && m.delivery === 'queued').sort(by('created_at')).slice(0, 20)
        .map((m: any) => { const c: any = open.get(m.conversation_id); return { id: m.id, conversation_id: m.conversation_id, kind: m.kind, text: m.text, meta: m.meta, created_at: m.created_at, claimed_at: m.claimed_at, seg: c.seg, customer_id: c.customer_id, vendor_id: c.vendor_id, member_id: c.member_id, conv_external: c.external_id }; });
      return { num: n, aud, revokes: asked, rconvs, queued };
    },
    cs_wa_thread: ({ p_channel, p_phone, p_since }: any) => {
      if (!num(p_channel) || !/^\d{6,15}$/.test(String(p_phone ?? ''))) return null;
      const db = dbOf();
      const cu = db.rows('cs_customers').find((c: any) => c.phone === p_phone);
      const customer = cu ? cu.merged_into || cu.id : null;
      const th = db.rows('cs_conversations').find((v: any) => v.channel === p_channel && v.external_id === p_phone);
      const hits = !!customer && db.rows('cs_campaign_recipients').some((r: any) => r.customer_id === customer && ['sent', 'delivered', 'read'].includes(r.status) && r.at && Date.parse(r.at) >= Date.parse(p_since));
      return { customer, conv: th ? { id: th.id, status: th.status, customer_id: th.customer_id, handle: th.handle } : null, hits };
    },
  };
}
// the requests a call made, in order — «select cs_channels», «rpc cs_wa_thread» …
const seen = (db: any, from: number) => db.calls.slice(from).map((c: any) => (c.op === 'rpc' ? 'rpc ' + c.name : c.op + ' ' + c.table));
function setup(seed: Record<string, any[]> = {}, liveCampaigns = true, open: () => string[] = () => []) {
  const at = { now: NOW }; // a test moves the clock: `at.now` (the senders' and the database's together)
  const db: any = fakeDb({ cs_channels: CHANNELS, cs_wa_state: STATE, settings: [{ section: 'cs', data: { live: { wa: true, campaigns: liveCampaigns } } }], ...seed }, { rpc: { ...campaignRpcs(() => db, () => at.now, open), ...(READS ? bridgeReads(() => db) : {}) } });
  const userDb = (jwt: string) => fakeDb({}, { rpc: { is_admin: () => jwt === 'jwt-admin' } });
  const deps = { env: { ...ENV, WA_BRIDGE_SECRET: SECRET }, db, now: () => at.now, userDb, userId: async (jwt: string) => (jwt === 'jwt-admin' ? ADMIN : jwt === 'jwt-member' ? '00000000-0000-4000-8000-0000000000d2' : null) };
  return { db, deps, at };
}
async function bridge(deps: any, body: any, secret = SECRET) {
  const res = await handler(new Request('http://x/cs-wa', { method: 'POST', headers: { 'content-type': 'application/json', 'x-bridge-secret': secret }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
async function member(deps: any, body: any, jwt: string) {
  const res = await handler(new Request('http://x/cs-wa', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jwt }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
const JID = '201012345678@s.whatsapp.net';

Deno.test('the bridge secret: a wrong or missing one is refused; a member cannot call the bridge actions', async () => {
  const { deps } = setup();
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' }, 'c'.repeat(40))).res.status, 401);
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' }, '')).res.status, 401);
  assertEquals((await member(deps, { action: 'outbox', channel: 'wa1' }, 'jwt-admin')).res.status, 400, 'the bridge actions need the secret');
  const short = setup(); short.deps.env.WA_BRIDGE_SECRET = 'short';
  assertEquals((await bridge(short.deps, { action: 'outbox', channel: 'wa1' }, 'short')).res.status, 401, 'a short secret never matches');
});

Deno.test('state: the QR (a clean SVG) for the admin only, connected → the channel connected with its number; the admin\'s logout reaches the bridge once', async () => {
  const { db, deps } = setup();
  await bridge(deps, { action: 'state', channel: 'wa1', status: 'qr', qr_svg: '<svg viewBox="0 0 4 4"><path d="M0 0h1v1H0z"/></svg>' });
  assertEquals(db.row('cs_wa_state', 'wa1', 'channel').status, 'qr');
  const st = await member(deps, { action: 'wa_status' }, 'jwt-admin');
  assert(st.body.states.find((x: any) => x.channel === 'wa1').qr_svg.startsWith('<svg'));
  assertEquals(st.body.live, { wa: true, campaigns: true });
  assertEquals((await member(deps, { action: 'wa_status' }, 'jwt-member')).res.status, 401, 'members never see the QR');
  await bridge(deps, { action: 'state', channel: 'wa1', status: 'connected', phone: '201000000001' });
  assertEquals([db.row('cs_wa_state', 'wa1', 'channel').qr_svg, db.row('cs_wa_state', 'wa1', 'channel').phone], [null, '01000000001']);
  assertEquals([db.row('cs_channels', 'wa1').status, db.row('cs_channels', 'wa1').number], ['connected', '01000000001']);
  assertEquals((await member(deps, { action: 'wa_logout', channel: 'wa1' }, 'jwt-admin')).res.status, 200);
  assertEquals((await bridge(deps, { action: 'state', channel: 'wa1', status: 'connected', phone: '201000000001' })).body.command, 'logout');
  assertEquals((await bridge(deps, { action: 'state', channel: 'wa1', status: 'logged_out' })).body.command, null, 'once');
  assertEquals([db.row('cs_channels', 'wa1').status, db.row('cs_channels', 'wa1').number], ['disconnected', null]);
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'connected', phone: '201000000002' });
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'offline' });
  assertEquals(db.row('cs_channels', 'wa2').status, 'error', 'a connected channel that drops is an error, not «disconnected»');
});

const inboundWa1 = async () => {
  const { db, deps } = setup({ cs_campaigns: [{ id: 'c0000000-0000-4000-8000-000000000001', name: 'k', channel: 'wa1', body: 'x', status: 'شغالة' }] });
  const ev = { action: 'inbound', channel: 'wa1', jid: JID, id: '3EB0AAA1', name: 'نهى', text: 'بكام؟', at: 1762000000 };
  assertEquals((await bridge(deps, ev)).body.kind, 'in');
  assertEquals((await bridge(deps, ev)).body.kind, 'duplicate');
  const cu = db.rows('cs_customers')[0];
  assertEquals([cu.phone, cu.name, cu.created_from], ['01012345678', 'نهى', 'channel']);
  const v = db.rows('cs_conversations')[0];
  assertEquals([v.seg, v.platform, v.channel, v.external_id, v.customer_id, v.status], ['customers', 'whatsapp', 'wa1', '01012345678', cu.id, 'جديدة']);
  await db.from('cs_campaign_recipients').insert({ id: 9, campaign_id: 'c0000000-0000-4000-8000-000000000001', customer_id: cu.id, phone: '01012345678', status: 'sent', at: NOW });
  await bridge(deps, { ...ev, id: '3EB0AAA2', text: 'طيب ابعتيلي الصور' });
  assertEquals(db.row('cs_conversations', v.id).status, 'مستنية ردنا');
  assertEquals(db.rows('cs_campaign_recipients')[0].status, 'replied');
  await bridge(deps, { ...ev, id: '3EB0AAA3', text: 'إيقاف' });
  assertEquals(db.row('cs_customers', cu.id).consent, false);
  assert(db.rows('cs_messages').some((m: any) => m.kind === 'event' && m.meta.opt_out));
};
Deno.test('inbound on wa1: a new customer by phone + the conversation + the message (once); a reply → «مستنية ردنا»; «إيقاف» opts out; a campaign reply is marked', inboundWa1);
Deno.test('decision 30 (0305), the reads in one call — the same: inbound on wa1: a new customer by phone + the conversation + the message (once); a reply → «مستنية ردنا»; «إيقاف» opts out; a campaign reply is marked', () => withReads(inboundWa1));

const inboundWa2 = async () => {
  const V = '00000000-0000-4000-8000-0000000000e1';
  const { db, deps } = setup({ vendors: [{ id: V, name: 'مبتكر', phone: '+20 101 234 5678', alt_phone: null, aliases: [], status: 'active' }] });
  // Safwat 3 Dec «تظهر برقمه»: an unknown number on the makers' number is a thread by its number (its WhatsApp name), no customer made
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '201099999999@s.whatsapp.net', id: '3EB0BBB1', text: 'x', name: 'ورشة' })).body.kind, 'in');
  const u = db.rows('cs_conversations').find((c: any) => c.external_id === '01099999999');
  assertEquals([u.seg, u.vendor_id, u.customer_id ?? null, u.handle, u.channel], ['vendors', null, null, 'ورشة', 'wa2']);
  assertEquals(db.rows('cs_customers').length, 0);
  await db.from('vendors').insert({ id: '00000000-0000-4000-8000-0000000000e2', name: 'ورشة', phone: '01099999999', alt_phone: null, aliases: [], status: 'active' });
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '201099999999@s.whatsapp.net', id: '3EB0BBB0', text: 'اتسجلت' });
  assertEquals(db.row('cs_conversations', u.id).vendor_id, '00000000-0000-4000-8000-0000000000e2');
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0BBB2', text: 'الأوردر جاهز' });
  const v = db.rows('cs_conversations').find((c: any) => c.vendor_id === V);
  assertEquals([v.seg, v.vendor_id, v.channel], ['vendors', V, 'wa2']);
  await db.from('cs_messages').insert({ id: '00000000-0000-4000-8000-0000000000f1', conversation_id: v.id, kind: 'out', text: 'تمام شكرًا', author: ADMIN, delivery: 'queued', external_id: null, claimed_at: NOW, meta: {}, created_at: NOW });
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0BBB3', fromMe: true, text: 'تمام شكرًا' })).body.kind, 'own');
  assertEquals([db.row('cs_messages', '00000000-0000-4000-8000-0000000000f1').external_id, db.row('cs_messages', '00000000-0000-4000-8000-0000000000f1').delivery], ['3EB0BBB3', 'sent']);
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0BBB4', fromMe: true, text: 'من الموبايل' })).body.kind, 'echo');
  // a kind the bridge does not know (1.2.2): «[رسالة]», with the names of its parts beside it — and nothing else of the body
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0BBB5', kind: 'other', text: '', node: 'eventMessage', extra: 'x' });
  const odd = db.rows('cs_messages').find((m: any) => m.external_id === '3EB0BBB5');
  assertEquals([odd.text, odd.meta], ['[رسالة]', { kind: 'other', node: 'eventMessage' }]);
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0BBB6', fromMe: true, kind: 'other', text: '', node: 'bad name!' });
  assertEquals(db.rows('cs_messages').find((m: any) => m.external_id === '3EB0BBB6').meta, { echo: true, kind: 'other' });
};
Deno.test('inbound on wa2: a maker by phone (or alt phone); an unknown number shows by its number (0214) and takes its maker once registered; an echo of our claimed send takes its id', inboundWa2);
Deno.test('decision 30 (0305), the reads in one call — the same: inbound on wa2: a maker by phone (or alt phone); an unknown number shows by its number (0214) and takes its maker once registered; an echo of our claimed send takes its id', () => withReads(inboundWa2));

const outboxClaim = async () => {
  const C = '00000000-0000-4000-8000-0000000000c9'; const K = '00000000-0000-4000-8000-0000000000a9';
  const { db, deps } = setup({
    cs_customers: [{ id: C, phone: '01012345678', name: 'نهى', created_from: 'orders' }],
    cs_conversations: [{ id: K, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: C, external_id: null, status: 'مستنية ردنا' }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000000b1', conversation_id: K, kind: 'out', text: 'أهلا', author: ADMIN, delivery: 'queued', external_id: null, meta: {}, created_at: NOW }],
  });
  const a = await bridge(deps, { action: 'outbox', channel: 'wa1' });
  assertEquals(a.body.items, [{ id: '00000000-0000-4000-8000-0000000000b1', jid: JID, text: 'أهلا' }]);
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' })).body.items, [], 'claimed');
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa2' })).body.items, [], 'another channel');
  await bridge(deps, { action: 'sent', id: '00000000-0000-4000-8000-0000000000b1', ok: true, wa_id: '3EB0CCC1' });
  assertEquals([db.rows('cs_messages')[0].delivery, db.rows('cs_messages')[0].external_id], ['sent', '3EB0CCC1']);
  await bridge(deps, { action: 'receipt', channel: 'wa1', ids: ['3EB0CCC1'], status: 'read' });
  assertEquals(db.rows('cs_messages')[0].delivery, 'read');
};
Deno.test('outbox: the queued messages of the channel with the WhatsApp id, claimed (not handed twice in two minutes); sent / failed', outboxClaim);
Deno.test('decision 30 (0305), the reads in one call — the same: outbox: the queued messages of the channel with the WhatsApp id, claimed (not handed twice in two minutes); sent / failed', () => withReads(outboxClaim));

// The campaigns by QR under the safety settings (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-campaign-safety.md). NOW is 3 PM in Cairo
const K1 = 'c0000000-0000-4000-8000-000000000002'; const K2 = 'c0000000-0000-4000-8000-000000000004';
const cid = (n: number) => '00000000-0000-4000-8000-0000000c' + String(n).padStart(4, '0');
const people = (n: number, more: (i: number) => any = () => ({})) => Array.from({ length: n }, (_, i) => ({ id: cid(i + 1), phone: '0101111' + String(2001 + i), name: ['نهى حسن', 'علي', 'سارة'][i] ?? 'عميل واتساب', consent: true, created_from: 'orders', ...more(i) }));
const queue = (n: number, more: (i: number) => any = () => ({}), k = K1) => Array.from({ length: n }, (_, i) => ({ id: i + 1, campaign_id: k, customer_id: cid(i + 1), phone: '0101111' + String(2001 + i), status: 'queued', ...more(i) }));
const camp = (more: any = {}) => ({ id: K1, name: 'عرض', channel: 'wa1', body: 'أهلا {اسم_العميل} كود {كود_الخصم}', discount_code: 'IB10', status: 'مجدولة', scheduled_at: '2026-10-25T11:00:00.000Z', cap_per_day: 300, ...more });
const plus = (s: number) => new Date(Date.parse(NOW) + s * 1000).toISOString();
const ask = async (deps: any, channel = 'wa1') => (await bridge(deps, { action: 'campaign_next', channel })).body;
const recip = (db: any, id: number) => db.row('cs_campaign_recipients', id);

Deno.test('campaigns: nothing while the sending is off, or on a number without the job; a due one starts, its words filled; the random gap holds the next; the last look; the results; finished', async () => {
  const seed = { cs_customers: people(3, (i) => (i === 1 ? { consent: false } : {})), cs_campaigns: [camp()], cs_campaign_recipients: queue(3) };
  const off = setup(structuredClone(seed), false);
  assertEquals(await ask(off.deps), { result: 'ok', items: [], reason: 'not_live' });
  const none = setup({ ...structuredClone(seed), cs_channels: [{ ...CHANNELS[0], campaigns: false }, CHANNELS[1]] });
  assertEquals(await ask(none.deps), { result: 'ok', items: [], reason: 'audience' }); assertEquals(none.db.row('cs_campaigns', K1).status, 'مجدولة', 'a number without the job starts nothing');
  const { db, deps, at } = setup(structuredClone(seed));
  const first = await ask(deps);
  assertEquals([db.row('cs_campaigns', K1).status, first.items.length, first.items[0].recipient_id, first.items[0].jid], ['شغالة', 1, 1, '201011112001@s.whatsapp.net']);
  assert(first.items[0].text.startsWith('أهلا نهى كود IB10')); assert(first.items[0].text.includes('إيقاف'), 'the opt-out line');
  assertEquals((await ask(deps)).why, 'gap', 'one in flight holds the next');
  await bridge(deps, { action: 'campaign_result', recipient_id: 1, ok: true, wa_id: '3EB0DDD1' });
  at.now = plus(20); const held = await ask(deps); assertEquals([held.items, held.why], [[], 'gap']); assert(held.wait_ms > 0 && held.wait_ms <= 40000, String(held.wait_ms));
  at.now = plus(19.5); assert(Math.abs((await ask(deps)).wait_ms - held.wait_ms - 500) < 5, 'the same gap whenever the bridge asks');
  at.now = plus(61); // the longest gap is over: the one who withdrew since the scheduling is passed over, the next goes
  const next = await ask(deps);
  assertEquals([recip(db, 2).status, next.items[0].recipient_id], ['opted_out', 3]);
  await bridge(deps, { action: 'campaign_result', recipient_id: 3, ok: false, error: 'not_on_whatsapp' });
  const k = db.row('cs_campaigns', K1); assertEquals([k.stats.sent, k.stats.failed, k.stats.opted_out, k.status], [1, 1, 1, 'خلصت']);
  assertEquals((await ask(deps)).reason, 'idle');
});

Deno.test('campaigns: the last look — left out by name, blocked, waiting for an order, an open complaint, a campaign last week, a number that is not on WhatsApp: each passed over with its reason, the rest goes in one ask', async () => {
  const { db, deps } = setup({
    cs_customers: people(8, (i) => (i === 1 ? { blocked_at: NOW } : {})),
    cs_conversations: [{ id: '00000000-0000-4000-8000-0000000000a4', seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: cid(4), external_id: '01011112004', status: 'مستنية العميل', tags: ['شكوى'] }],
    cs_campaigns: [camp({ status: 'شغالة', exclude_ids: [cid(1)] }), camp({ id: K2, name: 'قبلها', status: 'خلصت' })],
    cs_campaign_recipients: [...queue(8), { id: 21, campaign_id: K2, customer_id: cid(5), phone: '01011112005', status: 'read', at: '2026-10-20T10:00:00.000Z' }, { id: 22, campaign_id: K2, customer_id: cid(6), phone: '01011112006', status: 'failed', error: 'not_on_whatsapp', at: '2026-09-20T10:00:00.000Z' }, { id: 23, campaign_id: K2, customer_id: cid(7), phone: '01011112007', status: 'sent', at: '2026-10-10T10:00:00.000Z' }],
  }, true, () => [cid(3)]);
  const got = await ask(deps);
  assertEquals(got.items[0].recipient_id, 7, 'the first who may get it (his last campaign was fifteen days ago)');
  assertEquals([1, 2, 3, 4, 5, 6].map((i) => [recip(db, i).status, recip(db, i).error]), [['skipped', 'excluded'], ['skipped', 'blocked'], ['skipped', 'open_order'], ['skipped', 'complaint'], ['skipped', 'recent'], ['skipped', 'no_whatsapp']]);
  await bridge(deps, { action: 'campaign_result', recipient_id: 7, ok: true, wa_id: '3EB0SSS7' });
  assertEquals([db.row('cs_campaigns', K1).stats.skipped, db.row('cs_campaigns', K1).stats.queued, db.row('cs_campaigns', K1).status], [6, 1, 'شغالة'], 'the ones passed over are counted by themselves, never as failures');
});

Deno.test('campaigns: the number\'s own caps and rests over every campaign on it, the hours, and what holds it is said with how long — 15 minutes or more is «idle» too', async () => {
  const sent = (n: number, min: number, k = K1, from = 100) => Array.from({ length: n }, (_, i) => ({ id: from + i, campaign_id: k, customer_id: null, phone: '010', status: 'sent', at: new Date(Date.parse(NOW) - (min + (n - i) * 0.1) * 60e3).toISOString() }));
  const base = { cs_customers: people(2), cs_campaigns: [camp({ status: 'شغالة' }), camp({ id: K2, name: 'تانية', status: 'خلصت' })] };
  const hour = setup({ ...base, cs_campaign_recipients: [...queue(2), ...sent(25, 30), ...sent(15, 20, K2, 200)] });
  const h = await ask(hour.deps); assertEquals([h.items, h.why, h.reason], [[], 'hour', 'idle'], 'forty in the hour, both campaigns together');
  const rest = setup({ ...base, cs_campaign_recipients: [...queue(2), ...sent(20, 1)] });
  const r = await ask(rest.deps); assertEquals([r.items, r.why, r.reason], [[], 'rest', undefined]); assert(r.wait_ms > 200e3 && r.wait_ms < 300e3, String(r.wait_ms));
  rest.at.now = plus(300); assertEquals((await ask(rest.deps)).items.length, 1, 'after the five minutes');
  const day = setup({ ...base, settings: [{ section: 'cs', data: { live: { campaigns: true } } }, { section: 'campaign_safety', data: { perDay: 30, perHour: 200, batchRest: 0, rest50: 0, rest100: 0 } }], cs_campaign_recipients: [...queue(2), ...sent(30, 120)] });
  const d = await ask(day.deps); assertEquals([d.items, d.why, d.reason], [[], 'day', 'idle']); assertEquals(d.wait_ms, 18 * 3600e3, '9 AM tomorrow, Cairo');
  const night = setup({ ...base, cs_campaign_recipients: queue(2) }); night.at.now = '2026-10-25T20:30:00.000Z';
  assertEquals([(await ask(night.deps)).why, (await ask(night.deps)).items], ['hours', []], 'half past eleven at night: nothing leaves');
  // the campaign\'s own cap of the day: another one on the number goes on
  const own = setup({ cs_customers: people(3), cs_campaigns: [camp({ status: 'شغالة', cap_per_day: 5 }), camp({ id: K2, name: 'تانية', status: 'شغالة', scheduled_at: '2026-10-25T11:30:00.000Z' })],
    cs_campaign_recipients: [...queue(2), ...queue(1, () => ({ id: 50, customer_id: cid(3) }), K2), ...sent(5, 90)] });
  assertEquals((await ask(own.deps)).items[0].recipient_id, 50);
});

Deno.test('campaigns: a send nobody reported is given up as «uncertain» and never sent again; a late word corrects it', async () => {
  const { db, deps, at } = setup({ cs_customers: people(2), cs_campaigns: [camp({ status: 'شغالة' })], cs_campaign_recipients: queue(2) });
  assertEquals((await ask(deps)).items[0].recipient_id, 1);
  at.now = plus(200); const b = await ask(deps);
  assertEquals([recip(db, 1).status, recip(db, 1).error, b.items[0].recipient_id], ['failed', 'uncertain', 2], 'the next one, not the same person twice');
  await bridge(deps, { action: 'campaign_result', recipient_id: 1, ok: true, wa_id: '3EB0LATE' });
  assertEquals([recip(db, 1).status, recip(db, 1).error, recip(db, 1).wa_id], ['sent', null, '3EB0LATE']);
});

Deno.test('campaigns: stopped by themselves — three refused in a row, ten numbers in a row not on WhatsApp, the share of «إيقاف», the number unlinked — with why; one failure among the first does not', async () => {
  const one = setup({ cs_customers: people(5), cs_campaigns: [camp({ status: 'شغالة' })], cs_campaign_recipients: queue(5) });
  for (let i = 1; i <= 3; i += 1) {
    one.at.now = plus(i * 130); assertEquals((await ask(one.deps)).items[0]?.recipient_id, i, 'two minutes after a failure');
    await bridge(one.deps, { action: 'campaign_result', recipient_id: i, ok: false, error: 'send_failed' });
    if (i === 1) { assertEquals(one.db.row('cs_campaigns', K1).status, 'شغالة'); one.at.now = plus(i * 130 + 61); const w = await ask(one.deps); assertEquals([w.items, w.why], [[], 'error'], 'a longer wait after a failure'); }
  }
  assertEquals([one.db.row('cs_campaigns', K1).status, one.db.row('cs_campaigns', K1).stats.stopped], ['متوقفة', 'streak']); one.at.now = plus(900); assertEquals((await ask(one.deps)).items, []);
  const wrong = setup({ cs_customers: people(12), cs_campaigns: [camp({ status: 'شغالة' })], cs_campaign_recipients: queue(12, (i) => (i < 9 ? { status: 'failed', error: 'not_on_whatsapp', at: plus(-900 + i * 60) } : {})) });
  assertEquals((await ask(wrong.deps)).items[0].recipient_id, 10); await bridge(wrong.deps, { action: 'campaign_result', recipient_id: 10, ok: false, error: 'not_on_whatsapp' });
  assertEquals([wrong.db.row('cs_campaigns', K1).status, wrong.db.row('cs_campaigns', K1).stats.stopped], ['متوقفة', 'numbers']);
  const gone = setup({ cs_customers: people(2), cs_campaigns: [camp({ status: 'شغالة' }), camp({ id: K2, name: 'مستنية', status: 'مجدولة', scheduled_at: '2026-10-30T10:00:00.000Z' })], cs_campaign_recipients: queue(2) });
  await bridge(gone.deps, { action: 'state', channel: 'wa1', status: 'logged_out' });
  assertEquals([gone.db.row('cs_campaigns', K1).status, gone.db.row('cs_campaigns', K1).stats.stopped, gone.db.row('cs_campaigns', K2).status], ['متوقفة', 'logged_out', 'مجدولة'], 'WhatsApp unlinked the number: it stops; one for later waits');
});

const campaignEcho = async () => {
  const V = '00000000-0000-4000-8000-0000000000a5'; const words = 'أهلا نهى كود IB10\n\nاكتب «إيقاف» لو مش عايز رسايل عروض.';
  const { db, deps, at } = setup({ cs_customers: people(2), cs_campaigns: [camp({ status: 'شغالة' })], cs_campaign_recipients: queue(2), cs_conversations: [{ id: V, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: cid(1), external_id: '01011112001', status: 'مستنية ردنا', tags: [] }] });
  const it = (await ask(deps)).items[0]; assertEquals(it.text.replace(/\s+/g, ' '), words.replace(/\s+/g, ' '));
  // the echo comes before the result: known by its words on that phone, minutes after it was handed over
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201011112001@s.whatsapp.net', id: '3EB0ECH1', fromMe: true, text: it.text })).body, { result: 'ok', kind: 'campaign' });
  const m = db.rows('cs_messages')[0]; assertEquals([m.kind, m.meta.campaign_id, m.meta.recipient_id, m.external_id, db.row('cs_conversations', V).status, recip(db, 1).wa_id], ['auto', K1, 1, '3EB0ECH1', 'مستنية ردنا', '3EB0ECH1']);
  await bridge(deps, { action: 'campaign_result', recipient_id: 1, ok: true, wa_id: '3EB0ECH1' });
  // typed on the phone meanwhile: a reply as ever
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201011112001@s.whatsapp.net', id: '3EB0TYP1', fromMe: true, text: 'ثواني وهرد — إيقاف التنفيذ لحد بكرة' })).body.kind, 'echo');
  assertEquals(db.row('cs_conversations', V).status, 'مستنية العميل');
  // the second has no thread: none is made …
  at.now = plus(70); const two = (await ask(deps)).items[0]; assertEquals(two.recipient_id, 2);
  await bridge(deps, { action: 'campaign_result', recipient_id: 2, ok: true, wa_id: '3EB0ECH2' });
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201011112002@s.whatsapp.net', id: '3EB0ECH2', fromMe: true, text: two.text })).body.kind, 'campaign');
  assertEquals(db.rows('cs_conversations').length, 1);
  await bridge(deps, { action: 'receipt', channel: 'wa1', ids: ['3EB0ECH2'], status: 'read' }); assertEquals([recip(db, 2).status, db.row('cs_campaigns', K1).stats.read], ['read', 1], 'the figures follow a receipt after the last message too');
  // … until he answers
  at.now = plus(3600); await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201011112002@s.whatsapp.net', id: '3EB0ANS2', text: 'بكام؟', at: Date.parse(at.now) / 1000 });
  const v2 = db.rows('cs_conversations').find((c: any) => c.external_id === '01011112002');
  assertEquals(db.rows('cs_messages').filter((x: any) => x.conversation_id === v2.id).sort((a: any, b: any) => (a.created_at < b.created_at ? -1 : 1)).map((x: any) => [x.kind, x.external_id]), [['auto', '3EB0ECH2'], ['in', '3EB0ANS2']]);
  assertEquals([recip(db, 2).status, recip(db, 2).reply, db.row('cs_campaigns', K1).stats.replies], ['replied', 'بكام؟', 1]);
};
Deno.test('campaigns: what the phone tells back is «رسالة حملة» — no thread for the ones without one, a customer who waits for us still waits; his answer opens the thread with the campaign\'s message before it', campaignEcho);
Deno.test('decision 30 (0305), the reads in one call — the same: campaigns: what the phone tells back is «رسالة حملة» — no thread for the ones without one, a customer who waits for us still waits; his answer opens the thread with the campaign\'s message before it', () => withReads(campaignEcho));

Deno.test('«إيقاف» after a campaign: no more for him from any campaign, it counts against this one, his thread waits for nobody and the auto-reply says nothing', async () => {
  const { db, deps } = setup({ settings: [{ section: 'cs', data: { live: { campaigns: true } } }, { section: 'ar', data: { live: true } }], cs_customers: people(1), cs_campaigns: [camp({ status: 'خلصت' }), camp({ id: K2, name: 'جاية', status: 'مجدولة', scheduled_at: '2026-10-30T10:00:00.000Z' })],
    cs_campaign_recipients: [{ ...queue(1)[0], status: 'delivered', at: '2026-10-25T10:00:00.000Z', wa_id: '3EB0OUT1' }, ...queue(1, () => ({ id: 9 }), K2)] });
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201011112001@s.whatsapp.net', id: '3EB0NO1', text: 'ايقاف العروض' })).body, { result: 'ok', kind: 'in' });
  assertEquals([db.row('cs_customers', cid(1)).consent, recip(db, 9).status, recip(db, 1).status, recip(db, 1).error, db.row('cs_campaigns', K1).stats.stops], [false, 'opted_out', 'replied', 'stop', 1]);
  assertEquals([db.rows('cs_conversations')[0].status, db.rows('ar_runs').length], ['اتحلت', 0], 'nobody is asked to answer it');
  assert(db.rows('cs_messages').some((m: any) => m.kind === 'event' && m.meta.opt_out));
  // in a thread that was waiting for us it stays so
  await db.from('cs_conversations').update({ status: 'مستنية ردنا' }).eq('external_id', '01011112001');
  await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201011112001@s.whatsapp.net', id: '3EB0NO2', text: 'stop' }); assertEquals(db.rows('cs_conversations')[0].status, 'مستنية ردنا');
});

Deno.test('campaigns: a number with nothing running or scheduled is «idle» (0242 — the bridge waits for the poke); a later one is not', async () => {
  const none = setup({ cs_campaigns: [{ id: 'c0000000-0000-4000-8000-000000000009', name: 'x', channel: 'wa1', body: 'x', status: 'خلصت', scheduled_at: '2026-10-20T10:00:00.000Z', cap_per_day: 10, min_delay_s: 20 }] });
  assertEquals((await bridge(none.deps, { action: 'campaign_next', channel: 'wa1' })).body, { result: 'ok', items: [], reason: 'idle' });
  const later = setup({ cs_campaigns: [{ id: 'c0000000-0000-4000-8000-00000000000a', name: 'y', channel: 'wa1', body: 'y', status: 'مجدولة', scheduled_at: '2026-10-30T10:00:00.000Z', cap_per_day: 10, min_delay_s: 20 }] });
  const b = (await bridge(later.deps, { action: 'campaign_next', channel: 'wa1' })).body;
  assertEquals([b.items, b.reason, b.why], [[], 'idle', 'scheduled'], 'a campaign days away: idle too (22 Dec) — the bridge asks every 15 minutes, whatever its version');
  const soon = setup({ cs_campaigns: [{ id: 'c0000000-0000-4000-8000-00000000000c', name: 's', channel: 'wa1', body: 's', status: 'مجدولة', scheduled_at: '2026-10-25T12:05:00.000Z', cap_per_day: 10 }] });
  assertEquals(await ask(soon.deps), { result: 'ok', items: [], why: 'scheduled', wait_ms: 300000 }, 'in five minutes: it waits those');
  // a read that failed is no «idle» (the review): the bridge would sleep 15 minutes on a number whose campaign is running
  const failing = setup();
  failing.deps.db = fakeDb({ cs_channels: CHANNELS, cs_wa_state: STATE, settings: [{ section: 'cs', data: { live: { wa: true, campaigns: true } } }], cs_campaigns: [{ id: 'c0000000-0000-4000-8000-00000000000b', name: 'z', channel: 'wa1', body: 'z', status: 'شغالة', scheduled_at: '2026-10-20T10:00:00.000Z', cap_per_day: 10, min_delay_s: 20 }] }, { fail: (c: any) => (c.table === 'cs_campaigns' && c.op === 'select' ? { code: '57P01', message: 'down' } : null) });
  const out = await bridge(failing.deps, { action: 'campaign_next', channel: 'wa1' });
  assertEquals([out.res.status >= 500, out.body.reason], [true, undefined], JSON.stringify(out.body));
});

Deno.test('decision 26: wa1 on the Cloud API (kind meta) — the bridge neither feeds it, sends from it nor changes its state; its session is told to log out', async () => {
  const { db, deps } = setup({ cs_channels: [{ ...CHANNELS[0], kind: 'meta', status: 'connected', number: '+20 100 000 0001' }, CHANNELS[1]] });
  const inb = await bridge(deps, { action: 'inbound', channel: 'wa1', jid: JID, id: '3EB0CLOUD', fromMe: false, text: 'أهلا' });
  assertEquals(inb.body, { result: 'ignored', reason: 'cloud_channel' });
  assertEquals(db.rows('cs_messages').length, 0);
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' })).body.items, []);
  const st = await bridge(deps, { action: 'state', channel: 'wa1', status: 'offline' });
  assertEquals([st.body.command, db.row('cs_channels', 'wa1').status, db.row('cs_channels', 'wa1').number], ['logout', 'connected', '+20 100 000 0001']);
});

// docs/superpowers/plans/2026-11-30-wa-orders.md decisions 3 and 5 on the makers' number (paced since 0213): one automatic message a
// call, none older than 12 hours
Deno.test('a paced number (wa2): the outbox gives one automatic message a call and drops one older than 12 hours; a reply waits for none', async () => {
  const V = '00000000-0000-4000-8000-0000000000e1'; const K = '00000000-0000-4000-8000-0000000000a3';
  const ago = (h: number) => new Date(Date.parse(NOW) - h * 3600000).toISOString();
  const msg = (n: number, kind: string, at: string) => ({ id: '00000000-0000-4000-8000-0000000000b' + n, conversation_id: K, kind, text: 'رسالة ' + n, author: null, delivery: 'queued', external_id: null, meta: kind === 'auto' ? { auto: true, notif: 'r1' } : {}, created_at: at });
  const { db, deps } = setup({
    vendors: [{ id: V, name: 'مبتكر', phone: '01012345678', alt_phone: null, aliases: [], status: 'active' }],
    cs_conversations: [{ id: K, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V, external_id: '01012345678', status: 'مستنية العميل' }],
    cs_messages: [msg(1, 'auto', ago(13)), msg(2, 'auto', ago(1)), msg(3, 'out', ago(0.5)), msg(4, 'auto', ago(0.2))],
  });
  const a = await bridge(deps, { action: 'outbox', channel: 'wa2' });
  assertEquals(a.body.items, [{ id: '00000000-0000-4000-8000-0000000000b2', jid: JID, text: 'رسالة 2', auto: true }, { id: '00000000-0000-4000-8000-0000000000b3', jid: JID, text: 'رسالة 3' }]);
  const old = db.rows('cs_messages').find((m: any) => m.id.endsWith('b1'));
  assertEquals([old.delivery, old.meta.error, old.meta.auto], ['failed', 'stale', true], 'never sent, still marked automatic');
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa2' })).body.items.map((x: any) => x.text), ['رسالة 4'], 'the next automatic one on the next call');
});

// Safwat 19 Dec «اعمل التصليحين» (docs/superpowers/plans/2026-12-19-wa1-qr.md decisions 10 and 11) — what the customers' number
// showed the day it moved from Meta to the QR
Deno.test('19 Dec: a member\'s reply left queued more than 12 hours never goes out by itself — «فشل الإرسال» (stale), the fresh one goes; one in a closed thread waits for the thread', async () => {
  const C = '00000000-0000-4000-8000-0000000000c9'; const K = '00000000-0000-4000-8000-0000000000a9'; const K2 = '00000000-0000-4000-8000-0000000000aa';
  const ago = (h: number) => new Date(Date.parse(NOW) - h * 3600000).toISOString();
  const out = (n: number, conv: string, at: string, more: any = {}) => ({ id: '00000000-0000-4000-8000-0000000000b' + n, conversation_id: conv, kind: 'out', text: 'رد ' + n, author: ADMIN, delivery: 'queued', external_id: null, meta: {}, created_at: at, ...more });
  const { db, deps } = setup({
    cs_customers: [{ id: C, phone: '01012345678', name: 'نهى', created_from: 'orders' }],
    cs_conversations: [{ id: K, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: C, external_id: '01012345678', status: 'مستنية العميل' },
      { id: K2, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: null, external_id: '01055555555', status: 'اتحلت' }],
    // 17 days old (written while the number was on Meta — its send never ran), 13 hours old with a tag in its meta, an hour old; and one in a closed thread
    cs_messages: [out(1, K, ago(17 * 24)), out(2, K, ago(13), { meta: { tpl: 'x', queued_at: ago(0.1) } }), out(3, K, ago(1)), out(4, K2, ago(30))],
  });
  const a = await bridge(deps, { action: 'outbox', channel: 'wa1' });
  assertEquals(a.body.items, [{ id: '00000000-0000-4000-8000-0000000000b3', jid: JID, text: 'رد 3' }], 'the reply of the last hour only');
  const row = (n: number) => db.row('cs_messages', '00000000-0000-4000-8000-0000000000b' + n);
  assertEquals([row(1).delivery, row(1).meta, row(1).claimed_at ?? null], ['failed', { error: 'stale' }, null], 'never handed to the bridge');
  assertEquals([row(2).delivery, row(2).meta.error, row(2).meta.tpl], ['failed', 'stale', 'x'], 'its meta is kept beside the reason');
  assertEquals([row(4).delivery, row(4).claimed_at ?? null], ['queued', null], 'a closed thread hands nothing');
  // the closed thread opens again (its customer wrote): its old reply is found then — and is too old
  await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201055555555@s.whatsapp.net', id: '3EB0DDD1', text: 'لسه موجودين؟' });
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' })).body.items, [], 'nothing new to hand');
  assertEquals([row(4).delivery, row(4).meta.error], ['failed', 'stale']);
});

const phoneReply = async () => {
  const { db, deps } = setup();
  const T = 1762000000; const ev = (id: string, at: number, more: any = {}) => ({ action: 'inbound', channel: 'wa1', jid: JID, id, text: 'نص ' + id, at, ...more });
  await bridge(deps, ev('3EB0E001', T, { name: 'نهى' })); await bridge(deps, ev('3EB0E002', T + 5));
  const v = db.rows('cs_conversations')[0]; const st = () => db.row('cs_conversations', v.id).status;
  assertEquals(st(), 'مستنية ردنا');
  // the team answers from the phone (WhatsApp Business on the mobile — where they work)
  assertEquals((await bridge(deps, ev('3EB0E003', T + 60, { fromMe: true }))).body.kind, 'echo');
  assertEquals(st(), 'مستنية العميل', 'answered from the phone');
  const echo = db.rows('cs_messages').find((m: any) => m.external_id === '3EB0E003');
  assertEquals([echo.kind, echo.author, echo.delivery, echo.meta.echo], ['out', null, 'sent', true]);
  // the customer writes again → waiting; an OLD reply of ours told late (the bridge back after a break) does not answer the newer message
  await bridge(deps, ev('3EB0E004', T + 600));
  assertEquals(st(), 'مستنية ردنا');
  assertEquals((await bridge(deps, ev('3EB0E005', T + 300, { fromMe: true }))).body.kind, 'echo');
  assertEquals(st(), 'مستنية ردنا', 'an older reply under a newer message of the customer');
  assertEquals((await bridge(deps, ev('3EB0E006', T + 600, { fromMe: true }))).body.kind, 'echo');
  assertEquals(st(), 'مستنية ردنا', 'the same second as the customer\'s message: still his turn to be answered');
  // the same echo told twice moves nothing the second time
  await bridge(deps, ev('3EB0E007', T + 700, { fromMe: true })); assertEquals(st(), 'مستنية العميل');
  await bridge(deps, ev('3EB0E008', T + 800)); assertEquals(st(), 'مستنية ردنا');
  assertEquals((await bridge(deps, ev('3EB0E007', T + 900, { fromMe: true }))).body.kind, 'echo');
  assertEquals([st(), db.rows('cs_messages').filter((m: any) => m.external_id === '3EB0E007').length], ['مستنية ردنا', 1], 'told twice: one row, no move');
  // a snoozed thread: the reply from the phone ends the snooze, as a reply from the system does
  await db.from('cs_conversations').update({ status: 'مؤجلة', snoozed_until: '2026-12-25T08:00:00.000Z' }).eq('id', v.id);
  await bridge(deps, ev('3EB0E009', T + 1000, { fromMe: true }));
  assertEquals([st(), db.row('cs_conversations', v.id).snoozed_until], ['مستنية العميل', null]);
  // a closed thread stays closed (the member ended it; a word from the phone after it is no new chat)
  await db.from('cs_conversations').update({ status: 'اتحلت' }).eq('id', v.id);
  await bridge(deps, ev('3EB0E00A', T + 1100, { fromMe: true }));
  assertEquals(st(), 'اتحلت');
  // a number we wrote to first, from the phone: its thread starts answered — never «جديدة» (nobody is waiting for us)
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201077777777@s.whatsapp.net', id: '3EB0E00B', fromMe: true, text: 'أهلا بيك', at: T + 1200 })).body.kind, 'echo');
  const first = db.rows('cs_conversations').find((c: any) => c.external_id === '01077777777');
  assertEquals([first.status, first.seg, first.channel], ['مستنية العميل', 'customers', 'wa1']);
  // the makers' number and a hidden id's thread: the same rule
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '201099999999@s.whatsapp.net', id: '3EB0E00C', text: 'x', name: 'ورشة', at: T });
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '201099999999@s.whatsapp.net', id: '3EB0E00D', fromMe: true, text: 'تمام', at: T + 30 });
  assertEquals(db.rows('cs_conversations').find((c: any) => c.channel === 'wa2').status, 'مستنية العميل');
  await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '123456789012345@lid', id: '3EB0E00E', text: 'x', name: 'حد', at: T });
  await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '123456789012345@lid', id: '3EB0E00F', fromMe: true, text: 'أيوه', at: T + 30 });
  assertEquals(db.rows('cs_conversations').find((c: any) => String(c.external_id).startsWith('lid:')).status, 'مستنية العميل');
};
Deno.test('19 Dec: a reply written on the phone answers the thread («مستنية العميل») as on a Meta number — not a closed one, not under a newer message of the customer, not twice; a number we wrote to first starts answered', phoneReply);
Deno.test('decision 30 (0305), the reads in one call — the same: 19 Dec: a reply written on the phone answers the thread («مستنية العميل») as on a Meta number — not a closed one, not under a newer message of the customer, not twice; a number we wrote to first starts answered', () => withReads(phoneReply));

Deno.test('19 Dec: what the bridge itself sent is no reply from the phone — its echo moves no thread (after «sent»: known already; before it: the row takes the id, an automatic one too)', async () => {
  const C = '00000000-0000-4000-8000-0000000000c9'; const K = '00000000-0000-4000-8000-0000000000a9';
  const { db, deps } = setup({
    cs_customers: [{ id: C, phone: '01012345678', name: 'نهى', created_from: 'orders' }],
    cs_conversations: [{ id: K, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: C, external_id: '01012345678', status: 'مستنية ردنا' }],
    cs_messages: [
      { id: '00000000-0000-4000-8000-0000000000b1', conversation_id: K, kind: 'in', text: 'فين الأوردر؟', author: null, delivery: null, external_id: '3EB0F000', meta: { kind: 'text' }, created_at: NOW },
      // an automatic message the bridge sent and reported («sent» came first — what happens on live)
      { id: '00000000-0000-4000-8000-0000000000b2', conversation_id: K, kind: 'auto', text: 'هنحوّلك لحد من الفريق', author: null, delivery: 'sent', external_id: '3EB0F001', claimed_at: NOW, meta: { auto: true }, created_at: NOW },
      // an automatic message in the bridge's hands: its echo can come before its «sent»
      { id: '00000000-0000-4000-8000-0000000000b3', conversation_id: K, kind: 'auto', text: 'ثواني وهنرد عليك', author: null, delivery: 'queued', external_id: null, claimed_at: NOW, meta: { auto: true }, created_at: NOW },
    ],
  });
  const st = () => db.row('cs_conversations', K).status; const n = () => db.rows('cs_messages').length;
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: JID, id: '3EB0F001', fromMe: true, text: 'هنحوّلك لحد من الفريق' })).body.kind, 'echo');
  assertEquals([st(), n()], ['مستنية ردنا', 3], 'known already: no row, the customer still waits for a person');
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: JID, id: '3EB0F002', fromMe: true, text: 'ثواني وهنرد عليك' })).body.kind, 'own');
  const auto = db.row('cs_messages', '00000000-0000-4000-8000-0000000000b3');
  assertEquals([auto.kind, auto.external_id, auto.delivery, st(), n()], ['auto', '3EB0F002', 'sent', 'مستنية ردنا', 3], 'the automatic row took the id: no second row, no move');
  await bridge(deps, { action: 'sent', id: '00000000-0000-4000-8000-0000000000b3', ok: true, wa_id: '3EB0F002' });
  assertEquals([db.row('cs_messages', '00000000-0000-4000-8000-0000000000b3').delivery, n()], ['sent', 3], '«sent» after the echo: the same row');
});

// 0215 (Safwat 5 Dec — docs/superpowers/plans/2026-12-05-wa-three-kinds.md): the team's numbers; on the bridge when WhatsApp 1 or 2 is the team's
const teamNumber = async () => {
  const M = '00000000-0000-4000-8000-0000000000f7';
  const { db, deps } = setup({ cs_channels: [CHANNELS[0], { ...CHANNELS[1], audience: 'team', name: 'واتساب 2 · الفريق' }],
    profiles: [{ id: M, member_code: 'M07', name: 'عضو', email: 'm7@x.local', phone: '01012345678', role_id: 'ops', status: 'active' }],
    cs_campaigns: [{ id: 'c0000000-0000-4000-8000-000000000215', name: 'k', channel: 'wa2', body: 'x', status: 'شغالة', scheduled_at: '2026-10-25T10:00:00.000Z' }] });
  const r = await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0TTT1', name: 'عضو', text: 'تمام وصلني' });
  assertEquals(r.body, { result: 'ok', kind: 'in' });
  const t = db.rows('cs_conversations').find((c: any) => c.channel === 'wa2' && c.external_id === '01012345678');
  assertEquals([t.seg, t.member_id, t.customer_id, t.vendor_id], ['team', M, null, null]);
  assertEquals(db.rows('cs_customers').length, 0, 'a member never becomes a customer');
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '201099999999@s.whatsapp.net', id: '3EB0TTT2', name: 'حد', text: 'مين معايا؟' });
  const u = db.rows('cs_conversations').find((c: any) => c.external_id === '01099999999');
  assertEquals([u.seg, u.member_id, u.handle], ['team', null, 'حد'], 'unknown: the number\'s own thread');
  // registered since: his thread takes him with his next message
  await db.from('profiles').insert({ id: '00000000-0000-4000-8000-0000000000f8', member_code: 'M08', name: 'جديد', email: 'm8@x.local', phone: '01099999999', role_id: 'ops', status: 'active' });
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '201099999999@s.whatsapp.net', id: '3EB0TTT3', text: 'أنا اتسجلت' });
  assertEquals(db.rows('cs_conversations').find((c: any) => c.external_id === '01099999999').member_id, '00000000-0000-4000-8000-0000000000f8');
  // an alert queued on his thread (notify's teamSend) goes to his phone — one automatic one a call on the paced number
  await db.from('cs_messages').insert({ id: '00000000-0000-4000-8000-0000000000b9', conversation_id: t.id, kind: 'auto', text: 'طلب سلفة مستني قرارك', author: null, delivery: 'queued', meta: { auto: true, team: true }, created_at: NOW });
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa2' })).body.items, [{ id: '00000000-0000-4000-8000-0000000000b9', jid: JID, text: 'طلب سلفة مستني قرارك', auto: true }]);
  assertEquals((await bridge(deps, { action: 'campaign_next', channel: 'wa2' })).body, { result: 'ok', items: [], reason: 'audience' }, 'campaigns on a customers\' number only');
  // the security review: a customers' thread left on the team's number (a kind change kept it) is never written from it
  const { data: left } = await db.from('cs_conversations').insert({ seg: 'customers', platform: 'whatsapp', channel: 'wa2', external_id: '01055555555', status: 'مستنية العميل' }).select('id').single();
  await db.from('cs_messages').insert({ id: '00000000-0000-4000-8000-0000000000ba', conversation_id: left.id, kind: 'out', text: 'عرض', author: null, delivery: 'queued', meta: {}, created_at: NOW });
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa2' })).body.items, [], 'nothing of another kind\'s thread');
  assertEquals(db.row('cs_messages', '00000000-0000-4000-8000-0000000000ba').delivery, 'queued');
};
Deno.test('0215: a team number by QR — a member writes by the phone on his profile (the team\'s thread with his id), an unknown phone the number\'s own thread; his queued alert goes to his phone; no campaign on it', teamNumber);
Deno.test('decision 30 (0305), the reads in one call — the same: 0215: a team number by QR — a member writes by the phone on his profile (the team\'s thread with his id), an unknown phone the number\'s own thread; his queued alert goes to his phone; no campaign on it', () => withReads(teamNumber));

Deno.test('0215: the orders\' number is gone — the bridge\'s wa3 is refused (state, inbound, outbox, receipt)', async () => {
  const { db, deps } = setup();
  assertEquals((await bridge(deps, { action: 'state', channel: 'wa3', status: 'qr', qr_svg: '<svg viewBox="0 0 4 4"></svg>' })).res.status, 400);
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa3', jid: JID, id: '3EB0OOO1', text: 'أهلا' })).res.status, 400);
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa3' })).res.status, 400);
  assertEquals((await bridge(deps, { action: 'receipt', channel: 'wa3', ids: ['3EB0OOO1'], status: 'read' })).res.status, 400);
  assertEquals([db.rows('cs_conversations').length, db.rows('cs_messages').length], [0, 0]);
});

Deno.test('down_since: a linked number that drops keeps the start of the outage; back = cleared; a never-linked one has none', async () => {
  const { db, deps } = setup();
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'qr', qr_svg: '<svg viewBox="0 0 4 4"></svg>' });
  assertEquals(db.row('cs_wa_state', 'wa2', 'channel').down_since, null, 'never linked');
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'connected', phone: '201000000002' });
  assertEquals([db.row('cs_channels', 'wa2').status, db.row('cs_channels', 'wa2').number], ['connected', '01000000002']);
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'offline' });
  assertEquals(db.row('cs_wa_state', 'wa2', 'channel').down_since, NOW);
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'offline' });
  assertEquals(db.row('cs_wa_state', 'wa2', 'channel').down_since, NOW, 'kept while down');
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'connected', phone: '201000000002' });
  assertEquals(db.row('cs_wa_state', 'wa2', 'channel').down_since, null, 'back');
  assertEquals((await member(deps, { action: 'wa_logout', channel: 'wa2' }, 'jwt-admin')).res.status, 200, 'the admin can unlink it');
  assertEquals(db.row('cs_wa_state', 'wa2', 'channel').logout_at, NOW, 'the server marks the admin\'s unlink (no fault for it)');
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'connected', phone: '201000000002' }); // the heartbeat that takes the command
  assertEquals(db.row('cs_wa_state', 'wa2', 'channel').logout_at, NOW, 'still the same link: kept');
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'logged_out' });
  assertEquals(db.row('cs_wa_state', 'wa2', 'channel').down_since, NOW);
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'qr', qr_svg: '<svg viewBox="0 0 4 4"></svg>' });
  await bridge(deps, { action: 'state', channel: 'wa2', status: 'connected', phone: '201000000002' });
  assertEquals([db.row('cs_wa_state', 'wa2', 'channel').logout_at, db.row('cs_wa_state', 'wa2', 'channel').down_since], [null, null], 'linked again: both cleared');
});

Deno.test('decision 22: campaign_next on a number with no campaign scheduled or running is «idle» after one look — the switch and the number\'s job are not read; the outbox reads the number\'s row once', async () => {
  const { db, deps } = setup();
  let from = db.calls.length;
  assertEquals((await bridge(deps, { action: 'campaign_next', channel: 'wa1' })).body, { result: 'ok', items: [], reason: 'idle' });
  assertEquals(db.calls.slice(from).map((c: any) => c.table), ['cs_channels', 'cs_campaigns']);
  from = db.calls.length;
  await bridge(deps, { action: 'outbox', channel: 'wa1' });
  assertEquals(db.calls.slice(from).filter((c: any) => c.table === 'cs_channels').length, 1, 'its audience comes with its row');
});

const heartbeat = async () => {
  const { db, deps, at } = setup();
  const later = (msAhead: number) => new Date(Date.parse(at.now) + msAhead).toISOString();
  const writes = () => db.writes().filter((c: any) => c.table === 'cs_wa_state' || c.table === 'cs_channels').map((c: any) => c.table);
  const beat = () => bridge(deps, { action: 'state', channel: 'wa1', status: 'connected', phone: '201000000001' });
  await beat();
  assertEquals(writes(), ['cs_wa_state', 'cs_channels'], 'linked: both rows');
  at.now = later(60_000); await beat(); // a line back on its one-minute beat
  assertEquals(writes().length, 2, 'a minute later: nothing written');
  at.now = later(3 * 60_000); await beat();
  assertEquals(writes().length, 2, '4 minutes after the last write: still nothing (decision 23 — 9 minutes)');
  at.now = later(5 * 60_000); await beat();
  assertEquals(writes().slice(2), ['cs_wa_state'], '9 minutes after the last write: the state row again — the channel row did not move');
  assertEquals(db.row('cs_wa_state', 'wa1', 'channel').updated_at, at.now, 'notify\'s «silent bridge» reads this time');
  at.now = later(5 * 60_000); await beat(); // a proven line beats every 5 minutes: this one writes nothing…
  assertEquals(writes().length, 3, 'a proven line: 5 minutes after the last write nothing');
  at.now = later(5 * 60_000); await beat(); // …and the next one writes (10 minutes old — notify waits 16)
  assertEquals(writes().slice(3), ['cs_wa_state']);
  // the admin's unlink reaches the very next beat, which clears the command at once
  assertEquals((await member(deps, { action: 'wa_logout', channel: 'wa1' }, 'jwt-admin')).res.status, 200);
  const k = writes().length;
  at.now = later(30_000);
  assertEquals((await beat()).body.command, 'logout');
  assertEquals(writes().slice(k), ['cs_wa_state']);
  assertEquals(db.row('cs_wa_state', 'wa1', 'channel').command, null);
  // a new phone on the same link, then a drop: written at once, both rows
  at.now = later(30_000); await bridge(deps, { action: 'state', channel: 'wa1', status: 'connected', phone: '201000000009' });
  assertEquals(writes().slice(k + 1), ['cs_wa_state', 'cs_channels']);
  assertEquals(db.row('cs_channels', 'wa1').number, '01000000009');
  at.now = later(30_000); await bridge(deps, { action: 'state', channel: 'wa1', status: 'offline' });
  assertEquals(writes().slice(k + 3), ['cs_wa_state', 'cs_channels']);
  assertEquals([db.row('cs_wa_state', 'wa1', 'channel').status, db.row('cs_channels', 'wa1').status], ['offline', 'error']);
  // a number waiting for a scan: every new QR is written (the page shows a QR a minute old at most), the unchanged channel row is not
  const q = writes().length;
  for (const svg of ['<svg viewBox="0 0 4 4"></svg>', '<svg viewBox="0 0 5 5"></svg>']) { at.now = later(20_000); await bridge(deps, { action: 'state', channel: 'wa2', status: 'qr', qr_svg: svg }); }
  assertEquals(writes().slice(q), ['cs_wa_state', 'cs_wa_state']);
};
Deno.test('decisions 22 and 23: a connected heartbeat that changes nothing writes the state row every 9 minutes at most and the channel row not at all; any change writes at once', heartbeat);
Deno.test('decision 30 (0305), the reads in one call — the same: decisions 22 and 23: a connected heartbeat that changes nothing writes the state row every 9 minutes at most and the channel row not at all; any change writes at once', () => withReads(heartbeat));

Deno.test('0214: a number\'s role is its own — wa2 turned the customers\' makes customers; wa1 turned the makers\' keeps a maker\'s thread', async () => {
  const { db, deps } = setup({ cs_channels: CHANNELS.map((c) => (c.id === 'wa2' ? { ...c, audience: 'customers' } : c.id === 'wa1' ? { ...c, audience: 'vendors' } : c)),
    vendors: [{ id: '00000000-0000-4000-8000-0000000000e3', name: 'مبتكر', phone: '01012345678', alt_phone: null, aliases: [], status: 'active' }] });
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '201055550000@s.whatsapp.net', id: '3EB0CCC1', text: 'عايز أطلب' });
  const c2 = db.rows('cs_conversations').find((c: any) => c.channel === 'wa2');
  assert(c2.seg === 'customers' && c2.customer_id && !c2.vendor_id, 'a customers\' number makes a customer');
  await bridge(deps, { action: 'inbound', channel: 'wa1', jid: '201012345678@s.whatsapp.net', id: '3EB0CCC2', text: 'جاهز' });
  const c1 = db.rows('cs_conversations').find((c: any) => c.channel === 'wa1');
  assertEquals([c1.seg, c1.vendor_id], ['vendors', '00000000-0000-4000-8000-0000000000e3']);
});

Deno.test('phase B (the security review): «channels» answers 503 when its own read failed — never an empty list that would end the numbers the bridge runs', async () => {
  const { deps } = setup();
  deps.db = fakeDb({ cs_channels: CHANNELS, cs_wa_state: STATE }, { fail: (c: any) => (c.table === 'cs_channels' && c.op === 'select' ? { code: '57P01', message: 'down' } : null) });
  const out = await bridge(deps, { action: 'channels' });
  assertEquals([out.res.status, out.body], [503, { error: 'unavailable' }]);
});

Deno.test('0216: any number by QR — «channels» lists the numbers whose kind is «qr» (never one on Meta); a new one gets its bridge state row on its first state; its messages and queue work like WhatsApp 1 / 2', async () => {
  const { db, deps } = setup({ cs_channels: [{ ...CHANNELS[0], kind: 'meta' }, CHANNELS[1], { id: 'wa12', name: 'واتساب 12 · العملاء', audience: 'customers', kind: 'qr', status: 'disconnected' }, { id: 'wa4', name: 'واتساب 4 · الفريق', audience: 'team', kind: 'qr', status: 'disconnected' }, { id: 'wa5', name: 'واتساب 5 · العملاء', audience: 'customers', kind: 'meta', status: 'connected' }] });
  assertEquals((await bridge(deps, { action: 'channels' })).body, { result: 'ok', channels: ['wa2', 'wa4', 'wa12'] }, 'the QR numbers only, in their order');
  // wa12 has no bridge state row yet: its first state makes it
  assertEquals(db.row('cs_wa_state', 'wa12', 'channel'), null);
  await bridge(deps, { action: 'state', channel: 'wa12', status: 'qr', qr_svg: '<svg viewBox="0 0 4 4"></svg>' });
  assertEquals(db.row('cs_wa_state', 'wa12', 'channel').status, 'qr');
  await bridge(deps, { action: 'state', channel: 'wa12', status: 'connected', phone: '201000000012' });
  assertEquals([db.row('cs_channels', 'wa12').status, db.row('cs_channels', 'wa12').number], ['connected', '01000000012']);
  // a customer writes to it: his thread on wa12; a reply queued there goes out through the bridge
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa12', jid: JID, id: '3EB0Q12A', name: 'عميل', text: 'متاح؟' })).body, { result: 'ok', kind: 'in' });
  const t = db.rows('cs_conversations').find((c: any) => c.channel === 'wa12');
  assertEquals([t.seg, t.external_id], ['customers', '01012345678']);
  await db.from('cs_messages').insert({ id: '00000000-0000-4000-8000-000000000c12', conversation_id: t.id, kind: 'out', text: 'أيوه متاح', author: null, delivery: 'queued', meta: {}, created_at: NOW });
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa12' })).body.items, [{ id: '00000000-0000-4000-8000-000000000c12', jid: JID, text: 'أيوه متاح' }]);
  // the admin's «فصل» on a QR number; a number on Meta is unlinked in cs-whatsapp, never here
  assertEquals((await member(deps, { action: 'wa_logout', channel: 'wa12' }, 'jwt-admin')).res.status, 200);
  assertEquals((await member(deps, { action: 'wa_logout', channel: 'wa5' }, 'jwt-admin')).res.status, 409);
  // a number on Meta: its old bridge session is told to log out, nothing of it is fed
  assertEquals((await bridge(deps, { action: 'state', channel: 'wa5', status: 'connected', phone: '201000000005' })).body.command, 'logout');
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa5', jid: JID, id: '3EB0Q05A', text: 'أهلا' })).body, { result: 'ignored', reason: 'cloud_channel' });
  // a number that is not there (removed, or never added): refused
  for (const a of [{ action: 'state', channel: 'wa9', status: 'qr', qr_svg: '<svg viewBox="0 0 4 4"></svg>' }, { action: 'inbound', channel: 'wa9', jid: JID, id: '3EB0Q09A', text: 'x' }, { action: 'outbox', channel: 'wa9' }, { action: 'campaign_next', channel: 'wa9' }]) {
    assertEquals((await bridge(deps, a)).res.status, 400, a.action);
  }
  assertEquals(db.row('cs_wa_state', 'wa9', 'channel'), null);
});

const hiddenId = async () => {
  const { db, deps } = setup();
  const LID = '99887766554433@lid';
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: LID, id: '3EB0HID1', name: 'عميل جديد', text: 'السعر كام؟' })).body.kind, 'in');
  const t = db.rows('cs_conversations')[0];
  assertEquals([t.seg, t.channel, t.external_id, t.handle, t.vendor_id ?? null, t.customer_id ?? null, t.status], ['vendors', 'wa2', 'lid:99887766554433', 'عميل جديد', null, null, 'جديدة']);
  assertEquals([db.rows('cs_customers').length, db.rows('cs_conversations').length], [0, 1]);
  // the same person again (another device of his): the same thread, waiting for us
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '99887766554433:3@lid', id: '3EB0HID2', name: 'عميل جديد', text: 'موجود؟' })).body.kind, 'in');
  assertEquals([db.rows('cs_conversations').length, db.row('cs_conversations', t.id).status], [1, 'مستنية ردنا']);
  // our reply from the inbox goes to the hidden id itself
  await db.from('cs_messages').insert({ id: '00000000-0000-4000-8000-0000000000a7', conversation_id: t.id, kind: 'out', text: 'أهلا بيك', author: ADMIN, delivery: 'queued', external_id: null, claimed_at: null, meta: {}, created_at: NOW });
  const box = await bridge(deps, { action: 'outbox', channel: 'wa2' });
  assertEquals(box.body.items.map((x: any) => [x.jid, x.text]), [['99887766554433@lid', 'أهلا بيك']]);
  // what our own phone wrote there first (no name yet), then his answer names the thread
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '5550001112223@lid', id: '3EB0HID3', fromMe: true, text: 'مساء الخير' })).body.kind, 'echo');
  const o = db.rows('cs_conversations').find((c: any) => c.external_id === 'lid:5550001112223');
  assertEquals(o.handle ?? null, null);
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '5550001112223@lid', id: '3EB0HID4', name: 'ورشة النور', text: 'مساء النور' });
  assertEquals(db.row('cs_conversations', o.id).handle, 'ورشة النور');
  // on a customers' number: the id's own thread too — no customer is made from an id
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: LID, id: '3EB0HID5', name: 'زبون', text: 'x' })).body.kind, 'in');
  const c1 = db.rows('cs_conversations').find((c: any) => c.channel === 'wa1');
  assertEquals([c1.seg, c1.external_id, c1.customer_id ?? null, c1.handle, db.rows('cs_customers').length], ['customers', 'lid:99887766554433', null, 'زبون', 0]);
  // nothing that is not a person's id
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '1203630@g.us', id: '3EB0HID6', text: 'x' })).res.status, 400);
};
Deno.test('5 Dec «يستقبل جميع الرسائل من جميع البشر»: a hidden WhatsApp id is its own thread by the person\'s name — no customer, maker or member guessed; the reply goes back to the id', hiddenId);
Deno.test('decision 30 (0305), the reads in one call — the same: 5 Dec «يستقبل جميع الرسائل من جميع البشر»: a hidden WhatsApp id is its own thread by the person\'s name — no customer, maker or member guessed; the reply goes back to the id', () => withReads(hiddenId));

const handOpened = async () => {
  const V = '00000000-0000-4000-8000-0000000000e1';
  const { db, deps } = setup({ vendors: [{ id: V, name: 'مبتكر', phone: '01012345678', alt_phone: null, aliases: [], status: 'active' }],
    cs_conversations: [{ id: '00000000-0000-4000-8000-0000000000b1', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V, external_id: null, status: 'مستنية العميل', created_by: ADMIN, created_at: NOW },
      { id: '00000000-0000-4000-8000-0000000000b2', seg: 'vendors', platform: 'whatsapp', channel: 'wa1', vendor_id: V, external_id: null, status: 'جديدة', created_by: ADMIN, created_at: NOW }] });
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0OWN1', name: 'مبتكر', text: 'تمام' })).body.kind, 'in');
  assertEquals(db.rows('cs_conversations').length, 2, 'no new thread');
  const t = db.row('cs_conversations', '00000000-0000-4000-8000-0000000000b1');
  assertEquals([t.external_id, t.status], ['01012345678', 'مستنية ردنا']);
  assertEquals(db.row('cs_conversations', '00000000-0000-4000-8000-0000000000b2').external_id, null, 'another number\'s thread is not touched');
  assertEquals(db.rows('cs_messages').find((m: any) => m.external_id === '3EB0OWN1').conversation_id, t.id);
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0OWN2', text: 'وكمان' });
  assertEquals(db.rows('cs_conversations').length, 2);
};
Deno.test('5 Dec: a thread a member opened by hand takes the person\'s first message — the maker\'s reply does not land in a second thread', handOpened);
Deno.test('decision 30 (0305), the reads in one call — the same: 5 Dec: a thread a member opened by hand takes the person\'s first message — the maker\'s reply does not land in a second thread', () => withReads(handOpened));

// 0220 («رسالة جديدة» to any number): a customers' thread a member opened by a number that was nobody's has no customer — the
// person's first reply makes him (as any first message does) and the same thread takes him
const openedByNumber = async () => {
  const T = '00000000-0000-4000-8000-0000000000c1';
  const { db, deps } = setup({ cs_conversations: [{ id: T, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: null, vendor_id: null, external_id: '01012345678', status: 'مستنية العميل', created_by: ADMIN, created_at: NOW }] });
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa1', jid: JID, id: '3EB0NUM1', name: 'منى', text: 'أهلًا' })).body.kind, 'in');
  assertEquals(db.rows('cs_conversations').length, 1, 'no new thread');
  const cu = db.rows('cs_customers').find((c: any) => c.phone === '01012345678');
  assert(cu, 'the person\'s first message makes the customer');
  const t = db.row('cs_conversations', T);
  assertEquals([t.customer_id, t.status], [cu.id, 'مستنية ردنا']);
};
Deno.test('0220: a customers\' thread opened by its number takes its customer with the person\'s first reply — no second thread', openedByNumber);
Deno.test('decision 30 (0305), the reads in one call — the same: 0220: a customers\' thread opened by its number takes its customer with the person\'s first reply — no second thread', () => withReads(openedByNumber));

// 0219 (Safwat 5 Dec «عايز زرار لتحميل المحادثات القديمة»): the admin asks for a number's old conversations — the number is unlinked,
// the answer to «state» says the days, and what the bridge sends after the next scan is kept at its own time, closed, nothing unread
Deno.test('0219: the old conversations — the admin\'s ask unlinks the number and says the days; after the scan the batches are kept at their own time (a new thread closed, no duplicate), then «done»; never without an ask', async () => {
  const V = '00000000-0000-4000-8000-0000000000e9'; const T = Math.floor(Date.parse(NOW) / 1000);
  const { db, deps } = setup({ vendors: [{ id: V, name: 'مبتكر قديم', phone: '01012345678', alt_phone: null, aliases: [], status: 'active' }],
    cs_wa_state: [{ channel: 'wa1', status: 'offline', down_since: null }, { channel: 'wa2', status: 'connected', phone: '201000000002', down_since: null }] });
  const item = (jid: string, id: string, ago: number, text: string, fromMe = false, name: string | null = null) => ({ jid, id, fromMe, name, kind: 'text', text, at: T - ago });
  // no ask: nothing is taken
  assertEquals((await bridge(deps, { action: 'history', channel: 'wa2', items: [item(JID, '3EB0H000', 60, 'قديم')] })).res.status, 409);
  // the ask is the admin's, for 7 / 30 / 90 days, on a QR number
  assertEquals((await member(deps, { action: 'wa_history', channel: 'wa2', days: 30 }, 'jwt-member')).res.status, 401);
  assertEquals((await member(deps, { action: 'wa_history', channel: 'wa2', days: 45 }, 'jwt-admin')).res.status, 400);
  assertEquals((await member(deps, { action: 'wa_history', channel: 'wa2', days: 30 }, 'jwt-admin')).body, { result: 'ok', days: 30 });
  assertEquals((await member(deps, { action: 'wa_history', channel: 'wa2', days: 7 }, 'jwt-admin')).res.status, 409, 'one ask at a time');
  const asked = db.row('cs_wa_state', 'wa2', 'channel');
  assertEquals([asked.command, asked.history.state, asked.history.days], ['logout', 'asked', 30]);
  assert(asked.logout_at, 'the unlink is the admin\'s own — no fault');
  // the heartbeat takes the logout and the days; the next link turns the ask to «loading»
  const beat = (await bridge(deps, { action: 'state', channel: 'wa2', status: 'connected', phone: '201000000002' })).body;
  assertEquals([beat.command, beat.history], ['logout', 30]);
  assertEquals((await bridge(deps, { action: 'state', channel: 'wa2', status: 'logged_out' })).body.history, 30);
  assertEquals((await bridge(deps, { action: 'state', channel: 'wa2', status: 'connected', phone: '201000000002' })).body.history, 30);
  assertEquals(db.row('cs_wa_state', 'wa2', 'channel').history.state, 'loading');
  // a batch: the maker's chat (by his number), a stranger's chat by its name, a hidden id's chat, one message older than the days
  const r = (await bridge(deps, { action: 'history', channel: 'wa2', items: [
    item(JID, '3EB0H001', 3 * 86400, 'السلام عليكم'), item(JID, '3EB0H002', 3 * 86400 - 60, 'وعليكم السلام', true),
    item('201155555555@s.whatsapp.net', '3EB0H003', 86400, 'عندكم توصيل؟', false, 'ورشة النور'),
    item('99887766554433@lid', '3EB0H004', 7200, 'مساء الخير', false, 'سلمى'),
    item(JID, '3EB0H005', 40 * 86400, 'أقدم من المطلوب')] })).body;
  assertEquals([r.kept, r.chats], [4, 3]);
  const convs = db.rows('cs_conversations');
  assertEquals(convs.length, 3);
  const mk = convs.find((c: any) => c.vendor_id === V);
  assertEquals([mk.seg, mk.external_id, mk.status, mk.created_at], ['vendors', '01012345678', 'اتحلت', new Date((T - 3 * 86400) * 1000).toISOString()]);
  assertEquals(convs.find((c: any) => c.external_id === '01155555555').handle, 'ورشة النور');
  assertEquals(convs.find((c: any) => c.external_id === 'lid:99887766554433').handle, 'سلمى');
  const msgs = db.rows('cs_messages');
  assertEquals(msgs.length, 4);
  const mine = msgs.find((m: any) => m.external_id === '3EB0H002');
  assertEquals([mine.kind, mine.delivery, mine.meta.history, mine.created_at], ['out', 'sent', true, new Date((T - 3 * 86400 + 60) * 1000).toISOString()]);
  assertEquals(msgs.find((m: any) => m.external_id === '3EB0H001').kind, 'in');
  // the same batch again: nothing twice; then the end
  assertEquals((await bridge(deps, { action: 'history', channel: 'wa2', items: [item(JID, '3EB0H001', 3 * 86400, 'السلام عليكم')] })).body.kept, 0);
  await bridge(deps, { action: 'history', channel: 'wa2', items: [], done: true });
  const end = db.row('cs_wa_state', 'wa2', 'channel').history;
  assertEquals([end.state, end.count, end.chats], ['done', 4, 3]);
  assertEquals((await bridge(deps, { action: 'state', channel: 'wa2', status: 'connected', phone: '201000000002' })).body.history, null, 'no days once it is over');
  assertEquals((await bridge(deps, { action: 'history', channel: 'wa2', items: [item(JID, '3EB0H009', 60, 'بعد النهاية')] })).res.status, 409);
  // the admin reads where it stands — days, state and counts only
  const seen = (await member(deps, { action: 'wa_status' }, 'jwt-admin')).body.states.find((x: any) => x.channel === 'wa2');
  assertEquals(seen.history, { days: 30, state: 'done', count: 4, chats: 3 });
  assertEquals(db.rows('activity_log').filter((x: any) => x.action === 'cs.wa.history').map((x: any) => x.new_value), ['30']);
});

// ---------------------------------------------------------------- the instant line (0225 — Safwat 6 Dec «ما نخليه لحظي»)

Deno.test('the instant line: «channels» hands the bridge where to listen (the address, the public key, the secret topic) — behind the secret only; no row = no line', async () => {
  const TOPIC = 'wa-' + 'a1'.repeat(32);
  const { deps } = setup({ cs_wa_poke: [{ id: true, topic: TOPIC }] });
  const env = { ...deps.env, SUPABASE_URL: 'https://proj.supabase.co/', SUPABASE_ANON_KEY: 'anon-' + 'k'.repeat(40), SUPABASE_SERVICE_ROLE_KEY: 'service-' + 's'.repeat(40) };
  const a = await bridge({ ...deps, env }, { action: 'channels' });
  assertEquals(a.body.channels, ['wa1', 'wa2']);
  assertEquals(a.body.live, { url: 'https://proj.supabase.co', key: 'anon-' + 'k'.repeat(40), topic: TOPIC });
  assert(!JSON.stringify(a.body).includes(env.SUPABASE_SERVICE_ROLE_KEY), 'never the service key');
  assertEquals((await bridge({ ...deps, env }, { action: 'channels' }, 'c'.repeat(40))).res.status, 401, 'a wrong secret learns nothing');
  assertEquals((await member({ ...deps, env }, { action: 'channels' }, 'jwt-admin')).res.status, 400, 'the admin neither');
  // before 0225 (no row), a topic of another shape, or a function with no address / key: the list alone — the bridge asks every 3 s
  assertEquals('live' in (await bridge({ ...setup().deps, env }, { action: 'channels' })).body, false);
  assertEquals('live' in (await bridge({ ...setup({ cs_wa_poke: [{ id: true, topic: 'cs-inbox' }] }).deps, env }, { action: 'channels' })).body, false);
  assertEquals('live' in (await bridge({ ...deps, env: { ...env, SUPABASE_URL: 'http://proj.supabase.co' } }, { action: 'channels' })).body, false);
  assertEquals('live' in (await bridge({ ...deps, env: { ...env, SUPABASE_ANON_KEY: '' } }, { action: 'channels' })).body, false);
});

Deno.test('the line\'s test: «poke» has the database broadcast the bridge\'s nonce — a clean nonce only, behind the secret; a database that fails says so', async () => {
  const sent: any[] = [];
  const mk = (fail = false) => {
    const db = fakeDb({ cs_channels: CHANNELS, cs_wa_state: STATE }, { rpc: { wa_poke: (args: any) => { if (fail) throw Object.assign(new Error('down'), { code: 'XX000' }); sent.push(args); return null; } } });
    return { env: { ...ENV, WA_BRIDGE_SECRET: SECRET }, db, now: () => NOW, userDb: () => fakeDb({}, { rpc: { is_admin: () => true } }), userId: async () => ADMIN };
  };
  const ok = await bridge(mk(), { action: 'poke', nonce: 'abcd1234efgh5678' });
  assertEquals([ok.res.status, ok.body.result], [200, 'ok']);
  assertEquals(sent, [{ p_ch: 't:abcd1234efgh5678' }]);
  for (const nonce of [undefined, '', 'short', 'HAS-UPPER-12345', 'wa2', 'a'.repeat(33), 'abcd1234; drop', 7]) {
    assertEquals((await bridge(mk(), { action: 'poke', nonce })).res.status, 400);
  }
  assertEquals(sent.length, 1, 'nothing else reached the database');
  assertEquals((await bridge(mk(), { action: 'poke', nonce: 'abcd1234efgh5678' }, 'c'.repeat(40))).res.status, 401);
  assertEquals((await member(mk(), { action: 'poke', nonce: 'abcd1234efgh5678' }, 'jwt-admin')).res.status, 400, 'a member sends no poke');
  assertEquals((await bridge(mk(true), { action: 'poke', nonce: 'abcd1234efgh5678' })).res.status, 503, 'not said «ok» when nothing was sent');
});


// Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها»: the bytes of a message «inbound» took, kept once in the private bucket
Deno.test('media: a voice note / a picture of an incoming message is kept as inbound/<message id>.<ext> by what its bytes say; nothing for another number\'s message, an echo, an unknown id or a type we do not keep', async () => {
  const { db, deps } = setup({ vendors: [{ id: 'f0000000-0000-4000-8000-000000000001', name: 'مبتكر', phone: '01012345678', alt_phone: null }] });
  const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes, ...new Array(Math.max(0, 24 - bytes.length)).fill(0)));
  const OGG = b64([0x4f, 0x67, 0x67, 0x53]); const JPG = b64([0xff, 0xd8, 0xff, 0xe0]); const HTML = b64([...'<!doctype html><script>'].map((c) => c.charCodeAt(0)));
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0VOICE1', kind: 'audio', text: '', at: 1762000000 });
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0PIC001', kind: 'image', text: 'شوف دي', at: 1762000050 });
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0MINE01', fromMe: true, kind: 'image', text: '', at: 1762000060 });
  const voice = db.rows('cs_messages').find((m: any) => m.external_id === '3EB0VOICE1'); const pic = db.rows('cs_messages').find((m: any) => m.external_id === '3EB0PIC001');
  assertEquals([voice.kind, voice.text, voice.meta.media_path ?? null], ['in', '[رسالة صوتية]', null]);

  const r1 = await bridge(deps, { action: 'media', channel: 'wa2', id: '3EB0VOICE1', mime: 'audio/ogg; codecs=opus', data: OGG });
  assertEquals([r1.res.status, r1.body], [200, { result: 'ok', type: 'audio/ogg' }]);
  const up = db.calls.filter((c: any) => c.op === 'upload');
  assertEquals(up.map((c: any) => [c.table, c.args.path, c.args.contentType]), [['cs-media', 'inbound/' + voice.id + '.ogg', 'audio/ogg']]);
  assertEquals(db.row('cs_messages', voice.id).meta, { kind: 'audio', media_path: 'inbound/' + voice.id + '.ogg', mime: 'audio/ogg' });
  // the picture: the type is the bytes' (a JPEG said to be a PNG), the caption stays the message's text
  await bridge(deps, { action: 'media', channel: 'wa2', id: '3EB0PIC001', mime: 'image/png', data: JPG });
  assertEquals([db.row('cs_messages', pic.id).meta.media_path, db.row('cs_messages', pic.id).meta.mime, db.row('cs_messages', pic.id).text], ['inbound/' + pic.id + '.jpg', 'image/jpeg', 'شوف دي']);
  // once: the same file again changes nothing
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa2', id: '3EB0VOICE1', mime: 'audio/ogg', data: OGG })).body, { result: 'ok', kind: 'duplicate' });
  assertEquals(db.calls.filter((c: any) => c.op === 'upload').length, 2);
  // not kept: a page said to be a picture, another number's message, what our own phone sent, an id nobody took, a Meta number
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0PAGE01', kind: 'image', text: '', at: 1762000070 });
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa2', id: '3EB0PAGE01', mime: 'image/jpeg', data: HTML })).body, { result: 'ignored', reason: 'type' });
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa1', id: '3EB0PAGE01', mime: 'image/jpeg', data: JPG })).body, { result: 'ignored', reason: 'no_message' });
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa2', id: '3EB0MINE01', mime: 'image/jpeg', data: JPG })).body, { result: 'ignored', reason: 'no_message' });
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa2', id: '3EB0NOBODY', mime: 'image/jpeg', data: JPG })).body, { result: 'ignored', reason: 'no_message' });
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa2', id: '3EB0PAGE01', mime: 'image/jpeg', data: 'x' })).res.status, 400);
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa9', id: '3EB0PAGE01', mime: 'image/jpeg', data: JPG })).res.status, 400, 'a number that is not there');
  assertEquals(db.calls.filter((c: any) => c.op === 'upload').length, 2, 'nothing else reached the bucket');
  assertEquals((await member(deps, { action: 'media', channel: 'wa2', id: '3EB0PAGE01', data: JPG }, 'jwt-admin')).res.status, 400, 'the bridge\'s secret only');
  // a number on Meta is cs-whatsapp's
  const cloud = setup({ cs_channels: CHANNELS.map((c) => (c.id === 'wa2' ? { ...c, kind: 'meta' } : c)) });
  assertEquals((await bridge(cloud.deps, { action: 'media', channel: 'wa2', id: '3EB0PAGE01', mime: 'image/jpeg', data: JPG })).body, { result: 'ignored', reason: 'cloud_channel' });
  assertEquals(cloud.db.calls.filter((c: any) => c.op === 'upload').length, 0);
});

Deno.test('the HD copy of a picture (7 Dec — «الصورة اتكررت مرتين»): no second message and no second answer; its file sits beside the first one, once — nothing of the first is removed; «of» counts only in the same thread, direction, kind and caption, within two minutes', async () => {
  const V = 'f0000000-0000-4000-8000-000000000002';
  const { db, deps } = setup({ vendors: [{ id: V, name: 'مبتكر', phone: '01012345678', alt_phone: null }] });
  const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes, ...new Array(Math.max(0, 24 - bytes.length)).fill(0)));
  const JPG = b64([0xff, 0xd8, 0xff, 0xe0]); const PNG = b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); const OGG = b64([0x4f, 0x67, 0x67, 0x53]);
  const T = 1762000000;
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DLIGHT1', kind: 'image', text: '', at: T });
  await bridge(deps, { action: 'media', channel: 'wa2', id: 'AC0DLIGHT1', mime: 'image/jpeg', data: JPG });
  const first = db.rows('cs_messages').find((m: any) => m.external_id === 'AC0DLIGHT1');
  const before = db.rows('cs_messages').length;
  // the HD copy names the first message: one message stays
  const r = await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC3DHDCOPY', kind: 'image', text: '', at: T + 2, of: 'AC0DLIGHT1' });
  assertEquals(r.body, { result: 'ok', kind: 'copy', id: 'AC0DLIGHT1' });
  assertEquals(db.rows('cs_messages').length, before);
  // its file beside the first one: the light file and its path stay, nothing is removed; once
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa2', id: 'AC0DLIGHT1', mime: 'audio/ogg', data: OGG, replace: true })).body, { result: 'ignored', reason: 'type' }, 'a picture\'s copy is a picture');
  const m1 = await bridge(deps, { action: 'media', channel: 'wa2', id: 'AC0DLIGHT1', mime: 'image/png', data: PNG, replace: true });
  assertEquals(m1.body, { result: 'ok', type: 'image/png' });
  assertEquals(db.row('cs_messages', first.id).meta, { kind: 'image', media_path: 'inbound/' + first.id + '.jpg', mime: 'image/jpeg', hd_path: 'inbound/' + first.id + '.hd.png', hd_mime: 'image/png' });
  assertEquals(db.calls.filter((c: any) => c.op === 'remove').length, 0);
  assertEquals(db.calls.filter((c: any) => c.op === 'upload').map((c: any) => c.args.path), ['inbound/' + first.id + '.jpg', 'inbound/' + first.id + '.hd.png']);
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa2', id: 'AC0DLIGHT1', mime: 'image/jpeg', data: JPG, replace: true })).body, { result: 'ok', kind: 'duplicate' });
  // without «replace» a kept file stays (the same file sent twice); with it and no first file: the message's own file
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DPLAIN1', kind: 'image', text: '', at: T + 10 });
  await bridge(deps, { action: 'media', channel: 'wa2', id: 'AC0DPLAIN1', mime: 'image/jpeg', data: JPG });
  assertEquals((await bridge(deps, { action: 'media', channel: 'wa2', id: 'AC0DPLAIN1', mime: 'image/jpeg', data: JPG })).body, { result: 'ok', kind: 'duplicate' });
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DNOFILE', kind: 'image', text: '', at: T + 11 });
  await bridge(deps, { action: 'media', channel: 'wa2', id: 'AC0DNOFILE', mime: 'image/jpeg', data: JPG, replace: true });
  const nofile = db.rows('cs_messages').find((m: any) => m.external_id === 'AC0DNOFILE');
  assertEquals([nofile.meta.media_path, nofile.meta.hd_path ?? null], ['inbound/' + nofile.id + '.jpg', null]);
  // a copy of a message we do not have (an album's picture, a first one that never arrived): its own message
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DALBUM1', kind: 'image', text: '', at: T + 20, of: 'AC0DNOBODY' })).body.kind, 'in');
  // «of» is the sender's word: an old picture (more than two minutes), another caption, another kind or another thread's message is never taken over
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DLATE01', kind: 'image', text: '', at: T + 121, of: 'AC0DLIGHT1' })).body.kind, 'in', 'later than two minutes');
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DEARLY1', kind: 'image', text: '', at: T - 60, of: 'AC0DLIGHT1' })).body.kind, 'in', 'before its own first');
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DCAPT01', kind: 'image', text: 'إيصال التحويل', at: T + 3, of: 'AC0DLIGHT1' })).body.kind, 'in', 'another caption');
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DTEXT01', text: 'نص', at: T + 30 });
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DAFTER1', kind: 'image', text: '', at: T + 31, of: 'AC0DTEXT01' })).body.kind, 'in');
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: '201099999999@s.whatsapp.net', id: 'AC0DOTHER1', kind: 'image', text: '', at: T + 4, of: 'AC0DLIGHT1' })).body.kind, 'in');
  // what our own phone sent twice: one echo
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DMINE01', fromMe: true, kind: 'image', text: '', at: T + 50 });
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DMINE02', fromMe: true, kind: 'image', text: '', at: T + 52, of: 'AC0DMINE01' })).body, { result: 'ok', kind: 'copy', id: 'AC0DMINE01' });
  assertEquals((await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: 'AC0DMINE03', kind: 'image', text: '', at: T + 53, of: 'AC0DMINE01' })).body.kind, 'in', 'a person\'s message is no copy of ours');
});

// ---------------------------------------------------------------- 15 Dec: a run of messages = one reply (docs/superpowers/plans/2026-12-15-autoreply-burst.md)
Deno.test('«الرد الآلي» on a QR number: a second message while the first one waits — one queued reply for the two, the first run gives its turn (`newer`)', async () => {
  const V = '00000000-0000-4000-8000-0000000007b1';
  const { db, deps: d0 } = setup({ cs_channels: CHANNELS.map((c) => (c.id === 'wa2' ? { ...c, status: 'connected' } : c)), vendors: [{ id: V, name: 'ورشة النول', phone: '01012345678' }],
    settings: [{ section: 'cs', data: { live: { wa: true, campaigns: true }, auto: { daily: { wa2: 150 } } } },
      { section: 'ar', data: { live: false, liveFor: ['makers'], from: '00:00', to: '00:00', gapMin: 20, gapMax: 60, silenceH: 2, unk: { text: 'الفريق هيتواصل معاك', to: { makers: ['vendors_followup', 'all'] } } } }],
    ar_items: [
      { id: '00000000-0000-4000-8000-00000000a7e1', aud: 'makers', kind: 'reply', name: 'رد ترحيبي', active: true, spec: { keys: ['السلام عليكم'], keysEn: [], text: 'أهلًا 👋', textEn: '', first: true, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } },
      { id: '00000000-0000-4000-8000-00000000a7e2', aud: 'makers', kind: 'reply', name: 'مواعيد الشغل', active: true, spec: { keys: ['مواعيدكم'], keysEn: [], text: 'من 9 الصبح لـ 10 بالليل.', textEn: '', first: false, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } }] });
  const waits: number[] = []; let again = true;
  const deps: any = { ...d0, rand: () => 1, sleep: async (ms: number) => { waits.push(ms);
    if (again) { again = false; await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0RUN2', text: 'مواعيدكم', at: 1762000010 }); } } };
  await bridge(deps, { action: 'inbound', channel: 'wa2', jid: JID, id: '3EB0RUN1', name: 'ورشة', text: 'السلام عليكم', at: 1762000000 });
  assertEquals(waits, [20_000, 20_000], 'a QR number waits the gap\'s lower end — its bridge types on its own');
  const autos = db.rows('cs_messages').filter((m: any) => m.kind === 'auto');
  assertEquals(autos.map((m: any) => [m.text, m.delivery]), [['من 9 الصبح لـ 10 بالليل.', 'queued']]);
  assertEquals(db.rows('ar_runs').map((r: any) => [r.what, r.result, r.code]), [['reply', 'queued', null], ['hold', 'skipped', 'newer']]);
});

// ---------------------------------------------------------------- deleting a message (Safwat 19 Dec — 0272, 2026-12-19-chat-delete.md)
// the server's functions of 0272, played on the fake database: gone = the row becomes a hidden trace; the others record their call
function withDelete(seed: Record<string, any[]>) {
  const said: any[] = [];
  const box: any = {};
  const db = fakeDb({ cs_channels: CHANNELS.map((c) => ({ ...c, status: 'connected' })), cs_wa_state: STATE, settings: [{ section: 'cs', data: { live: { wa: true, campaigns: true } } }], ...seed }, { rpc: {
    cs_messages_gone: async (a: any) => { said.push(['gone', a.p_ids]); for (const id of a.p_ids) await box.db.from('cs_messages').update({ kind: 'gone', text: '—', meta: {}, delivery: null, revoke_state: null, revoke_at: null }).eq('id', id).in('kind', ['in', 'out', 'auto', 'note']); return a.p_ids.length; },
    cs_messages_revoke_failed: async (a: any) => { said.push(['failed', a.p_ids, a.p_error]); for (const id of a.p_ids) await box.db.from('cs_messages').update({ revoke_state: 'failed' }).eq('id', id).eq('revoke_state', 'queued'); return a.p_ids.length; },
    cs_messages_revoked: (a: any) => { said.push(['marked', a.p_ids]); return a.p_ids.length; },
    ...(READS ? bridgeReads(() => box.db) : {}),
  } });
  box.db = db;
  const deps = { env: { ...ENV, WA_BRIDGE_SECRET: SECRET }, db, now: () => NOW, userDb: () => fakeDb({}), userId: async () => null };
  return { db, deps, said };
}
const ago = (ms: number) => new Date(Date.parse(NOW) - ms).toISOString();
const DC = '00000000-0000-4000-8000-0000000d00c1'; const DK1 = '00000000-0000-4000-8000-0000000d00a1'; const DK2 = '00000000-0000-4000-8000-0000000d00a2'; const DK3 = '00000000-0000-4000-8000-0000000d00a3';
const dm = (n: number) => '00000000-0000-4000-8000-0000000d0b' + String(n).padStart(2, '0');
const DSEED = () => ({
  cs_customers: [{ id: DC, phone: '01012345678', name: 'نهى', created_from: 'orders' }],
  cs_conversations: [
    { id: DK1, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: DC, external_id: '01012345678', status: 'اتحلت' }, // a closed thread: a revoke is no message
    { id: DK2, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', external_id: '01098765432', status: 'مستنية ردنا' },
    { id: DK3, seg: 'customers', platform: 'whatsapp', channel: 'wa1', external_id: 'lid:123456789012', status: 'مستنية ردنا' },
  ],
});

const revokesOutbox = async () => {
  const { db, deps, said } = withDelete({ ...DSEED(), cs_messages: [
    { id: dm(1), conversation_id: DK1, kind: 'out', text: 'رد غلط', delivery: 'delivered', external_id: '3EB0D0000001', created_at: ago(3600e3), revoke_state: 'queued', revoke_at: ago(4e3) },
    { id: dm(2), conversation_id: DK3, kind: 'auto', text: 'رسالة تلقائية', delivery: 'sent', external_id: '3EB0D0000002', created_at: ago(7200e3), revoke_state: 'queued', revoke_at: ago(9e3) },
    { id: dm(3), conversation_id: DK1, kind: 'out', text: 'اتطلب من بدري', delivery: 'read', external_id: '3EB0D0000003', created_at: ago(3600e3), revoke_state: 'queued', revoke_at: ago(21 * 60e3) },
    { id: dm(4), conversation_id: DK1, kind: 'out', text: 'عدّى يومين', delivery: 'read', external_id: '3EB0D0000004', created_at: ago(49 * 3600e3), revoke_state: 'queued', revoke_at: ago(4e3) },
    { id: dm(5), conversation_id: DK2, kind: 'out', text: 'رد للمبتكر', delivery: 'sent', external_id: '3EB0D0000005', created_at: ago(3600e3), revoke_state: 'queued', revoke_at: ago(4e3) },
    { id: dm(6), conversation_id: DK1, kind: 'out', text: 'محدش طلب مسحه', delivery: 'sent', external_id: '3EB0D0000006', created_at: ago(3600e3) },
    { id: dm(7), conversation_id: DK1, kind: 'out', text: 'طلب فشل قبل كده', delivery: 'sent', external_id: '3EB0D0000007', created_at: ago(3600e3), revoke_state: 'failed' },
  ] });
  const a = await bridge(deps, { action: 'outbox', channel: 'wa1' });
  assertEquals(a.body.items, [], 'no reply waits');
  assertEquals(a.body.revokes, [{ id: dm(2), jid: '123456789012@lid', wa_id: '3EB0D0000002' }, { id: dm(1), jid: JID, wa_id: '3EB0D0000001' }], 'this number\'s, the oldest ask first — a hidden id answers to itself');
  assertEquals(said.filter((x) => x[0] === 'failed').map((x) => [x[1], x[2]]).sort(), [[[dm(3)], 'timeout'], [[dm(4)], 'late']].sort());
  assertEquals([db.row('cs_messages', dm(3)).revoke_state, db.row('cs_messages', dm(4)).revoke_state], ['failed', 'failed']);
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa2' })).body.revokes, [{ id: dm(5), jid: '201098765432@s.whatsapp.net', wa_id: '3EB0D0000005' }], 'the makers\' number takes its own');
  // nothing asked: the answer is as it always was
  const none = withDelete({ ...DSEED(), cs_messages: [{ id: dm(6), conversation_id: DK1, kind: 'out', text: 'عادي', delivery: 'sent', external_id: '3EB0D0000006', created_at: ago(3600e3) }] });
  assertEquals((await bridge(none.deps, { action: 'outbox', channel: 'wa1' })).body, { result: 'ok', items: [] });
};
Deno.test('19 Dec «امسح رسالة من الجميع»: the outbox hands the bridge the revokes asked on its own number — beside the replies, a closed thread too; an ask left too long or past the window ends «failed»', revokesOutbox);
Deno.test('decision 30 (0305), the reads in one call — the same: 19 Dec «امسح رسالة من الجميع»: the outbox hands the bridge the revokes asked on its own number — beside the replies, a closed thread too; an ask left too long or past the window ends «failed»', () => withReads(revokesOutbox));

Deno.test('19 Dec: «revoked» — the bridge says how the ask ended: done = the message is gone here too; not done = the ask ends «failed» with a code; a row nobody asked about is never touched', async () => {
  const { db, deps, said } = withDelete({ ...DSEED(), cs_messages: [
    { id: dm(1), conversation_id: DK1, kind: 'out', text: 'رد غلط', delivery: 'delivered', external_id: '3EB0D0000001', created_at: ago(3600e3), revoke_state: 'queued', revoke_at: ago(4e3) },
    { id: dm(2), conversation_id: DK1, kind: 'out', text: 'رد تاني', delivery: 'sent', external_id: '3EB0D0000002', created_at: ago(3600e3), revoke_state: 'queued', revoke_at: ago(4e3) },
    { id: dm(3), conversation_id: DK1, kind: 'out', text: 'محدش طلب مسحه', delivery: 'sent', external_id: '3EB0D0000003', created_at: ago(3600e3) },
    { id: dm(4), conversation_id: DK1, kind: 'out', text: 'فشل بالوقت وبعدين اتمسح', delivery: 'sent', external_id: '3EB0D0000004', created_at: ago(3600e3), revoke_state: 'failed' },
  ] });
  assertEquals((await bridge(deps, { action: 'revoked', id: dm(1), ok: true })).body, { result: 'ok', kind: 'gone' });
  assertEquals(db.row('cs_messages', dm(1)).kind, 'gone');
  assertEquals((await bridge(deps, { action: 'revoked', id: dm(2), ok: false, error: 'send failed <x>' })).body, { result: 'ok', kind: 'failed' });
  assertEquals(said.find((x) => x[0] === 'failed'), ['failed', [dm(2)], 'sendfailedx'], 'a code, never words');
  assertEquals([db.row('cs_messages', dm(2)).kind, db.row('cs_messages', dm(2)).revoke_state, db.row('cs_messages', dm(2)).text], ['out', 'failed', 'رد تاني'], 'the message stays');
  // an ask that had timed out here, and the bridge did it after all: WhatsApp deleted it — it is gone here as well
  assertEquals((await bridge(deps, { action: 'revoked', id: dm(4), ok: true })).body.kind, 'gone');
  // a row nobody asked about, a row that is not there, an id that is none
  assertEquals((await bridge(deps, { action: 'revoked', id: dm(3), ok: true })).body, { result: 'ignored', reason: 'not_asked' });
  assertEquals(db.row('cs_messages', dm(3)).kind, 'out');
  assertEquals((await bridge(deps, { action: 'revoked', id: dm(9), ok: true })).body, { result: 'ignored', reason: 'not_asked' });
  assertEquals((await bridge(deps, { action: 'revoked', id: 'nope', ok: true })).res.status, 400);
  assertEquals(said.filter((x) => x[0] === 'gone').map((x) => x[1]), [[dm(1)], [dm(4)]]);
});

Deno.test('19 Dec «لو مسحتها من الموبايل تتمسح من السيستم»: «deleted» — ours and «for me» are gone here, the person\'s own delete is a mark; this number\'s messages only, never a Meta number\'s', async () => {
  const seed = () => ({ ...DSEED(), cs_messages: [
    { id: dm(1), conversation_id: DK1, kind: 'in', text: 'رسالة العميل', external_id: 'IN0000000001', created_at: ago(3600e3) },
    { id: dm(2), conversation_id: DK1, kind: 'out', text: 'رد من الموبايل', delivery: 'read', external_id: 'OUT000000002', created_at: ago(3000e3), meta: { echo: true } },
    { id: dm(3), conversation_id: DK1, kind: 'in', text: 'العميل مسحها', external_id: 'IN0000000003', created_at: ago(2000e3) },
    { id: dm(4), conversation_id: DK1, kind: 'out', text: 'اتمسحت من عند الجميع', delivery: 'read', external_id: 'OUT000000004', created_at: ago(1000e3) },
    { id: dm(5), conversation_id: DK2, kind: 'in', text: 'رسالة مبتكر على رقم تاني', external_id: 'IN0000000005', created_at: ago(1000e3) },
    { id: dm(6), conversation_id: DK1, kind: 'in', text: 'فضلت', external_id: 'IN0000000006', created_at: ago(500e3) },
  ] });
  const { db, deps, said } = withDelete(seed());
  const r = await bridge(deps, { action: 'deleted', channel: 'wa1', items: [
    { id: 'IN0000000001', scope: 'me' }, { id: 'OUT000000002', scope: 'me' },            // deleted on the phone, for us
    { id: 'IN0000000003', scope: 'everyone', by: 'them' },                                 // the customer deleted his own
    { id: 'OUT000000004', scope: 'everyone', by: 'us' },                                   // we deleted ours for everyone, from the phone
    { id: 'IN0000000005', scope: 'me' },                                                   // another number's message: not this number's to delete
    { id: 'NOTHERE00001', scope: 'me' }, { id: 'IN0000000006', scope: 'everyone', by: 'us' }, // not here; «by us» on a message of his
  ] });
  assertEquals(r.body, { result: 'ok', gone: 3, marked: 1 });
  assertEquals(said, [['gone', [dm(1), dm(2), dm(4)]], ['marked', [dm(3)]]]);
  assertEquals([1, 2, 3, 4, 5, 6].map((n) => db.row('cs_messages', dm(n)).kind), ['gone', 'gone', 'in', 'gone', 'in', 'in']);
  // told twice: nothing more
  const again = await bridge(deps, { action: 'deleted', channel: 'wa1', items: [{ id: 'IN0000000001', scope: 'me' }] });
  assertEquals(again.body, { result: 'ok', gone: 0, marked: 0 });
  // a body that says nothing, a number that is not the bridge's, a number on Meta
  assertEquals((await bridge(deps, { action: 'deleted', channel: 'wa1', items: [] })).res.status, 400);
  assertEquals((await bridge(deps, { action: 'deleted', channel: 'wa3', items: [{ id: 'IN0000000006', scope: 'me' }] })).res.status, 400);
  const meta = withDelete(seed()); await meta.db.from('cs_channels').update({ kind: 'meta' }).eq('id', 'wa1');
  assertEquals((await bridge(meta.deps, { action: 'deleted', channel: 'wa1', items: [{ id: 'IN0000000006', scope: 'me' }] })).body, { result: 'ignored', reason: 'cloud_channel' });
  assertEquals(meta.said, []);
  // the database could not: the bridge is told, and tells it again
  const down = withDelete(seed()); (down.deps.db as any).rpc = async () => ({ data: null, error: { code: '57P01', message: 'down' } });
  assertEquals((await bridge(down.deps, { action: 'deleted', channel: 'wa1', items: [{ id: 'IN0000000006', scope: 'me' }] })).res.status, 500);
});
Deno.test('19 Dec: before 0272 (the functions are not on the database yet) the bridge\'s «deleted» and «revoked» are answered «not_ready» — never a 500 it would tell again and again, holding the number\'s incoming line', async () => {
  const seed = () => ({ ...DSEED(), cs_messages: [
    { id: dm(1), conversation_id: DK1, kind: 'in', text: 'رسالة العميل', external_id: 'IN0000000001', created_at: ago(3600e3) },
    { id: dm(2), conversation_id: DK1, kind: 'out', text: 'رد مننا', delivery: 'read', external_id: 'OUT000000002', created_at: ago(3000e3), revoke_state: 'queued', revoke_at: ago(60e3) },
  ] });
  for (const code of ['PGRST202', '42883']) {
    const { db, deps } = withDelete(seed()); (deps.db as any).rpc = async () => ({ data: null, error: { code, message: 'no such function' } });
    assertEquals((await bridge(deps, { action: 'deleted', channel: 'wa1', items: [{ id: 'IN0000000001', scope: 'me' }] })).body, { result: 'ignored', reason: 'not_ready' });
    assertEquals((await bridge(deps, { action: 'deleted', channel: 'wa1', items: [{ id: 'IN0000000001', scope: 'everyone', by: 'them' }] })).body, { result: 'ignored', reason: 'not_ready' });
    assertEquals((await bridge(deps, { action: 'revoked', id: dm(2), ok: true })).body, { result: 'ignored', reason: 'not_ready' });
    assertEquals((await bridge(deps, { action: 'revoked', id: dm(2), ok: false, error: 'send_failed' })).body, { result: 'ignored', reason: 'not_ready' });
    assertEquals([db.row('cs_messages', dm(1)).kind, db.row('cs_messages', dm(2)).kind, db.row('cs_messages', dm(2)).revoke_state], ['in', 'out', 'queued']);
  }
});

Deno.test('19 Dec: a reply deleted before the bridge took it is never handed out — the claim takes a row that still waits, and only a claimed row goes; a deleted message never comes back as its HD copy', async () => {
  const mk = (extra: any = {}) => fakeDb({ cs_channels: CHANNELS, cs_wa_state: STATE, settings: [{ section: 'cs', data: { live: { wa: true, campaigns: true } } }], ...DSEED(),
    cs_conversations: [{ id: DK1, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: DC, external_id: '01012345678', status: 'مستنية ردنا' }],
    cs_messages: [{ id: dm(1), conversation_id: DK1, kind: 'out', text: 'أهلا', author: ADMIN, delivery: 'queued', external_id: null, meta: {}, created_at: NOW }] }, extra);
  // the row went (a member deleted it) between the read and the claim: the claim finds nothing — nothing is handed
  const gone = mk({ fail: (c: any) => (c.table === 'cs_messages' && c.op === 'update' && c.patch && 'claimed_at' in c.patch ? { code: 'PGRST116', message: 'no row' } : null) });
  assertEquals((await bridge({ env: { ...ENV, WA_BRIDGE_SECRET: SECRET }, db: gone, now: () => NOW }, { action: 'outbox', channel: 'wa1' })).body.items, []);
  const db = mk();
  const deps = { env: { ...ENV, WA_BRIDGE_SECRET: SECRET }, db, now: () => NOW };
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' })).body.items, [{ id: dm(1), jid: JID, text: 'أهلا' }]);
  const claim = db.calls.find((c: any) => c.table === 'cs_messages' && c.op === 'update' && c.patch && 'claimed_at' in c.patch)!;
  assert(JSON.stringify(claim.filters).includes('"delivery","queued"') && JSON.stringify(claim.filters).includes('"kind"'), 'a row that still waits, a message of ours');
  // the HD copy of a picture that was deleted here: no new message
  const pic = fakeDb({ cs_channels: CHANNELS, cs_wa_state: STATE, settings: [{ section: 'cs', data: { live: { wa: true, campaigns: true } } }], ...DSEED(),
    cs_messages: [{ id: dm(2), conversation_id: DK1, kind: 'gone', text: '—', external_id: 'PIC000000001', meta: {}, created_at: ago(20e3) }] });
  const r = await bridge({ env: { ...ENV, WA_BRIDGE_SECRET: SECRET }, db: pic, now: () => NOW }, { action: 'inbound', channel: 'wa1', jid: JID, id: 'PIC000000002', of: 'PIC000000001', kind: 'image', text: '', at: Math.floor(Date.parse(NOW) / 1000) });
  assertEquals(r.body, { result: 'ok', kind: 'duplicate' });
  assertEquals(pic.rows('cs_messages').length, 1, 'no second row');
});

// the usage plan's step 3 (docs/superpowers/plans/2026-12-14-usage-architecture.md decision 18, 23 Dec): three QR numbers nobody linked
// (wa5 and wa4 unlinked 20 Dec, wa6 22 Dec) kept their sessions on the bridge — a new QR every ~20 s, 4–5 requests each — and doubled the
// server's requests. A number waiting for a scan leaves «channels» unless an admin looked at the numbers in the last 15 minutes; the
// first look after a quiet time pokes the bridge («n»); an old QR is never shown (the number reads «connecting» while it starts again)
Deno.test('decision 18: a number waiting for a scan is parked while no admin looks; the admin\'s look brings it back at once; an old QR is never shown', async () => {
  const later = (min: number) => new Date(Date.parse(NOW) + min * 60000).toISOString();
  const chans = [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: 'qr', status: 'connected' }, { id: 'wa2', name: 'واتساب 2', audience: 'vendors', kind: 'qr', status: 'disconnected' },
    { id: 'wa4', name: 'واتساب 4', audience: 'team', kind: 'qr', status: 'disconnected' }, { id: 'wa6', name: 'واتساب 6', audience: 'customers', kind: 'qr', status: 'disconnected' },
    { id: 'wa7', name: 'واتساب 7', audience: 'customers', kind: 'qr', status: 'disconnected' }, { id: 'wa9', name: 'واتساب 9', audience: 'customers', kind: 'meta', status: 'connected' }];
  const states = [{ channel: 'wa1', status: 'connected', down_since: null, updated_at: NOW }, { channel: 'wa2', status: 'offline', down_since: null, updated_at: NOW },
    { channel: 'wa4', status: 'qr', qr_svg: '<svg viewBox="0 0 4 4"></svg>', down_since: '2026-10-20T13:29:00Z', logout_at: '2026-10-20T13:29:00Z', updated_at: NOW },
    { channel: 'wa6', status: 'logged_out', down_since: '2026-10-22T13:33:00Z', updated_at: NOW }];
  const { db, deps, at } = setup({ cs_channels: chans, cs_wa_state: states, sync_state: [] });
  const list = async () => (await bridge(deps, { action: 'channels' })).body.channels;
  const pokes = () => db.calls.filter((c: any) => c.op === 'rpc' && c.name === 'wa_poke').map((c: any) => c.args.p_ch);
  // nobody looked: the two waiting for a scan are parked; the linked, the offline and the one the bridge never reached run
  assertEquals(await list(), ['wa1', 'wa2', 'wa7']);
  // the admin looks (the settings' cards / the QR popup): a mark, and the bridge reads its list at once
  at.now = later(1);
  const st = await member(deps, { action: 'wa_status' }, 'jwt-admin');
  assertEquals(st.res.status, 200);
  assertEquals(pokes(), ['n']);
  assertEquals(db.row('sync_state', 'wa_wanted', 'key').value, { at: later(1) });
  assertEquals(await list(), ['wa1', 'wa2', 'wa4', 'wa6', 'wa7']);
  // the stored QR is 1 minute old … still good; at 2 minutes it is dead: «connecting», no QR
  assertEquals(st.body.states.find((x: any) => x.channel === 'wa4').qr_svg, '<svg viewBox="0 0 4 4"></svg>');
  at.now = later(2);
  const old = (await member(deps, { action: 'wa_status' }, 'jwt-admin')).body.states.find((x: any) => x.channel === 'wa4');
  assertEquals([old.status, old.qr_svg], ['connecting', null]);
  assertEquals(pokes(), ['n'], 'a look a minute later: no new poke');
  assertEquals(db.row('sync_state', 'wa_wanted', 'key').value, { at: later(2) }, 'the mark moves a minute at a time');
  // its session again: a fresh QR is shown
  await bridge(deps, { action: 'state', channel: 'wa4', status: 'qr', qr_svg: '<svg viewBox="0 0 8 8"></svg>' });
  const fresh = (await member(deps, { action: 'wa_status' }, 'jwt-admin')).body.states.find((x: any) => x.channel === 'wa4');
  assertEquals([fresh.status, fresh.qr_svg], ['qr', '<svg viewBox="0 0 8 8"></svg>']);
  // 15 minutes with nobody looking: parked again at the bridge's next read; the next look pokes again
  at.now = later(18);
  assertEquals(await list(), ['wa1', 'wa2', 'wa7']);
  await member(deps, { action: 'wa_status' }, 'jwt-admin');
  assertEquals(pokes(), ['n', 'n']);
  assertEquals(await list(), ['wa1', 'wa2', 'wa4', 'wa6', 'wa7']);
  assertEquals((await member(deps, { action: 'wa_status' }, 'jwt-member')).res.status, 401, 'a member never marks');
});

Deno.test('decision 18: a read that fails parks nothing — the list as it was', async () => {
  const states = [{ channel: 'wa1', status: 'qr', down_since: null, updated_at: NOW }, { channel: 'wa2', status: 'logged_out', down_since: null, updated_at: NOW }];
  for (const table of ['cs_wa_state', 'sync_state']) {
    const { deps } = setup();
    deps.db = fakeDb({ cs_channels: CHANNELS, cs_wa_state: states, sync_state: [] }, { fail: (c: any) => (c.table === table && c.op === 'select' ? { code: '57P01', message: 'down' } : null) });
    assertEquals((await bridge(deps, { action: 'channels' })).body.channels, ['wa1', 'wa2'], table);
  }
});

Deno.test('decision 30 (0305): each of the bridge\'s calls reads in one request — a heartbeat, a customer\'s message and a reply typed on the phone, a receipt, the outbox; a number that is not there is refused as before', () => withReads(async () => {
  const { db, deps, at } = setup();
  const later = (s: number) => { at.now = new Date(Date.parse(at.now) + s * 1000).toISOString(); };
  const T = 1762000000; const ev = (id: string, t: number, more: any = {}) => ({ action: 'inbound', channel: 'wa1', jid: JID, id, text: 'نص ' + id, at: t, ...more });
  let from = db.calls.length;
  await bridge(deps, { action: 'state', channel: 'wa1', status: 'connected', phone: '201000000001' });
  assertEquals(seen(db, from), ['rpc cs_wa_state_read', 'update cs_wa_state', 'update cs_channels'], 'linked: one read, then its writes');
  later(60); from = db.calls.length;
  await bridge(deps, { action: 'state', channel: 'wa1', status: 'connected', phone: '201000000001' });
  assertEquals(seen(db, from), ['rpc cs_wa_state_read'], 'a beat that changes nothing: one read, nothing written');
  // a customer: his first message makes him and his thread (as before); his next one is found with the thread in the same call
  await bridge(deps, ev('3EB0F301', T, { name: 'نهى' }));
  const v = db.rows('cs_conversations')[0];
  from = db.calls.length;
  assertEquals((await bridge(deps, ev('3EB0F302', T + 30))).body.kind, 'in');
  const next = seen(db, from);
  assertEquals(next.slice(0, 4), ['select cs_channels', 'rpc cs_wa_thread', 'insert cs_messages', 'update cs_conversations'], 'no customer read, no thread read, no «take its customer»');
  assertEquals(db.calls.slice(from).filter((c: any) => c.table === 'cs_campaign_recipients').length, 0, 'no campaign reached him: none read');
  assertEquals(db.row('cs_conversations', v.id).status, 'مستنية ردنا');
  // a reply typed on the phone (where the team answers): the same call, then its own rows as before
  from = db.calls.length;
  assertEquals((await bridge(deps, ev('3EB0F303', T + 90, { fromMe: true }))).body.kind, 'echo');
  assertEquals(seen(db, from), ['select cs_channels', 'rpc cs_wa_thread', 'select cs_messages', 'insert cs_messages', 'select cs_messages', 'update cs_conversations']);
  assertEquals(db.row('cs_conversations', v.id).status, 'مستنية العميل');
  // its receipts: one request each
  from = db.calls.length;
  assertEquals((await bridge(deps, { action: 'receipt', channel: 'wa1', ids: ['3EB0F303', '3EB0F302'], status: 'delivered' })).body, { result: 'ok' });
  assertEquals(seen(db, from), ['rpc cs_wa_receipt']);
  const msg = (id: string) => db.rows('cs_messages').find((m: any) => m.external_id === id);
  assertEquals([msg('3EB0F303').delivery, msg('3EB0F302').delivery], ['delivered', null], 'ours moves; his own message has no receipt');
  await bridge(deps, { action: 'receipt', channel: 'wa1', ids: ['3EB0F303'], status: 'read' });
  assertEquals(msg('3EB0F303').delivery, 'read');
  // the outbox: nothing waiting = one read; a reply from the system = the read and its claim
  from = db.calls.length;
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' })).body, { result: 'ok', items: [] });
  assertEquals(seen(db, from), ['rpc cs_wa_outbox_read']);
  await db.from('cs_messages').insert({ id: '00000000-0000-4000-8000-0000000f3b01', conversation_id: v.id, kind: 'out', text: 'أهلا', author: ADMIN, delivery: 'queued', external_id: null, meta: {}, created_at: at.now });
  from = db.calls.length;
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' })).body.items, [{ id: '00000000-0000-4000-8000-0000000f3b01', jid: JID, text: 'أهلا' }]);
  assertEquals(seen(db, from), ['rpc cs_wa_outbox_read', 'update cs_messages']);
  // a number that is not there — refused, as the separate reads refused it
  for (const action of ['state', 'receipt', 'outbox']) {
    const r = await bridge(deps, { action, channel: 'wa9', status: action === 'state' ? 'connected' : 'read', phone: '201000000001', ids: ['3EB0F303'] });
    assertEquals(r.res.status, 400, action);
  }
}));

Deno.test('decision 30 (0305): the outbox takes the one call\'s rows only when its kind of threads is cs-wa\'s own (audienceOf) — else the separate reads, as before 0305', () => withReads(async () => {
  const C = '00000000-0000-4000-8000-0000000f3c01'; const K = '00000000-0000-4000-8000-0000000f3a01';
  const { db, deps } = setup({
    cs_customers: [{ id: C, phone: '01012345678', name: 'نهى', created_from: 'orders' }],
    cs_conversations: [{ id: K, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: C, external_id: '01012345678', status: 'مستنية ردنا' }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000f3b02', conversation_id: K, kind: 'out', text: 'أهلا', author: ADMIN, delivery: 'queued', external_id: null, meta: {}, created_at: NOW }],
  });
  const real = db.rpc;
  db.rpc = async (name: string, args: any) => { const r = await real(name, args); if (name === 'cs_wa_outbox_read' && r.data) r.data = { ...r.data, aud: 'vendors' }; return r; };
  const from = db.calls.length;
  assertEquals((await bridge(deps, { action: 'outbox', channel: 'wa1' })).body.items, [{ id: '00000000-0000-4000-8000-0000000f3b02', jid: JID, text: 'أهلا' }], 'the reply still goes');
  const reads = seen(db, from);
  assert(reads.includes('select cs_conversations') && reads.includes('select cs_messages'), 'the separate reads: ' + reads.join(', '));
}));

// ---------------------------------------------------------------- the sign-in code (SF-019)
const SHOP_CODE = 'c'.repeat(32);
const SHOP_SEAL = 's'.repeat(32);
const ROW_ID = '11111111-1111-1111-1111-111111111111';

/**
 * The shop's four functions, added to a test's database; every call is written down. An answer comes wrapped as the
 * client's own `{ data, error }`, because cs-wa reads `data` — a bare value here would pass a test the function fails.
 */
function withShop(base: { db: any; deps: any }, answers: Record<string, (args: any) => unknown> = {}) {
  const inner = base.db.rpc;
  const calls: string[] = [];
  base.db.rpc = async (name: string, args: any) => {
    if (name.startsWith('shop_code')) calls.push(name);
    if (name in answers) return { data: answers[name](args), error: null };
    return inner(name, args);
  };
  base.deps.env.STORE_CODE_SECRET = SHOP_CODE;
  base.deps.env.STORE_SEAL_SECRET = SHOP_SEAL;
  return { ...base, calls };
}

/** A code as it waits in its row: sealed, and only the seal says what it is. */
const sealedOf = (code: string) => sealOf(SHOP_SEAL, ROW_ID, code);

Deno.test('19.3 · codes: a waiting row is claimed and its text built now; a row with no phone fails', async () => {
  const base = setup();
  const sealed = await sealedOf('482913');
  const sent: any[] = [];
  const shop = withShop(base, {
    shop_code_claim: () => [
      { id: ROW_ID, phone: '01012345678', sealed, lang: 'ar' },
      { id: '22222222-2222-2222-2222-222222222222', phone: null, sealed, lang: 'en' },
    ],
    shop_code_sent: (args) => {
      sent.push(args);
      return true;
    },
  });
  const { res, body } = await bridge(shop.deps, { action: 'codes', channel: 'wa1' });
  assertEquals(res.status, 200);
  assertEquals(body.items.length, 1, 'the row with no phone is not sent');
  assertEquals(body.items[0].id, ROW_ID);
  assertEquals(body.items[0].jid, '201012345678@s.whatsapp.net');
  assertEquals(body.items[0].text, messageOf('ar', '482913'), 'the code is opened from its seal');
  assertEquals(sent.length, 1, 'the failed row is told as failed');
  assertEquals(sent[0].p_ok, false);
  assertEquals(sent[0].p_channel, 'wa1');
});

Deno.test('19.3 · code_sent: sent or failed, on the number that asked', async () => {
  const base = setup();
  const sent: any[] = [];
  const shop = withShop(base, {
    shop_code_sent: (args) => {
      sent.push(args);
      return true;
    },
  });
  const { body } = await bridge(shop.deps, { action: 'code_sent', channel: 'wa1', id: ROW_ID, ok: true });
  assertEquals(body.result, 'ok');
  assertEquals([sent[0].p_id, sent[0].p_ok, sent[0].p_channel], [ROW_ID, true, 'wa1']);
  const bad = await bridge(shop.deps, { action: 'code_sent', channel: 'wa1', id: 'nope', ok: true });
  assertEquals(bad.res.status, 400);
});

Deno.test('19.2 · «دخول» from the same phone makes a code and opens nothing; from another phone, nothing', async () => {
  const base = setup();
  const word = 'ABCDEFGH';
  const wordHash = await wordHashOf(SHOP_CODE, word);
  const wordCalls: any[] = [];
  const shop = withShop(base, {
    shop_code_asked: (args) => {
      assertEquals(args.p_word_hash, wordHash, 'the word is hashed, never stored as itself');
      return { id: ROW_ID, phone: '01012345678', phone_tag: 't', lang: 'ar' };
    },
    shop_code_word: (args) => {
      wordCalls.push(args);
      return ROW_ID;
    },
  });
  const ev = { action: 'inbound', channel: 'wa1', jid: JID, id: '3EB0W1', name: 'نهى', at: 1762000000 };
  const mine = await bridge(shop.deps, { ...ev, text: 'دخول ' + word });
  assertEquals(mine.body.result, 'ok');
  assertEquals(mine.body.reason, 'word');
  assertEquals(wordCalls.length, 1, 'one code for one word');
  assertEquals(wordCalls[0].p_minutes, CODE_MINUTES);
  assertEquals(base.db.rows('cs_customers').length, 0, 'no customer is made from a login');
  assertEquals(base.db.rows('cs_messages').length, 0, 'nothing reaches the inbox');
  const otherJid = '201099999999@s.whatsapp.net';
  const other = await bridge(shop.deps, { ...ev, jid: otherJid, id: '3EB0W2', text: 'دخول ' + word });
  assertEquals(other.body.reason, 'other_phone');
  assertEquals(wordCalls.length, 1, 'a forwarded word makes no code for whoever forwarded it');
});

Deno.test('19.6 · our own code coming back is not a message: no thread, no inbox row', async () => {
  const base = setup();
  const shop = withShop(base);
  const text = messageOf('ar', '482913');
  const echo = await bridge(shop.deps, {
    action: 'inbound', channel: 'wa1', jid: JID, id: '3EB0E1', fromMe: true, text, at: 1762000000,
  });
  assertEquals(echo.body.reason, 'code_echo');
  assertEquals(base.db.rows('cs_messages').length, 0);
  assertEquals(base.db.rows('cs_conversations').length, 0);
});
