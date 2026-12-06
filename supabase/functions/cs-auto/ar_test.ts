// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»'s runner (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 3 — decisions 15–17, _shared/ar-run.ts): one inbound
// message → the engine's decision written. The switch off logs what it would have done and nothing else; on, it sends on the
// conversation's own number, keeps the flags, and learns the message nobody understood — masked. No network.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const CUST = '00000000-0000-4000-8000-0000000000c1'; const CONV = '00000000-0000-4000-8000-0000000000d1';
const TCONV = '00000000-0000-4000-8000-0000000000d2'; const COMM = '00000000-0000-4000-8000-0000000000d3';
const W = '00000000-0000-4000-8000-0000000000e1'; const ASK = '00000000-0000-4000-8000-0000000000e2'; const GEN = '00000000-0000-4000-8000-0000000000e3';
const NOW = '2026-12-06T10:00:00.000Z'; // noon in Cairo
const AR = (live: boolean) => ({ live, from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه المواعيد', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [],
  unk: { text: 'الفريق هيتواصل معاك', textEn: 'Our team will reach you', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } });
function setup(live: boolean, cap = 250, more: Record<string, any[]> = {}) {
  const graph: any[] = [];
  const db = fakeDb({
    settings: [{ section: 'ar', data: AR(live) }, { section: 'cs', data: { auto: { daily: { wa1: cap, wa2: 150 } } } }],
    cs_channels: [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: 'meta', status: 'connected' }],
    cs_customers: [{ id: CUST, phone: '01012345678', name: 'نهى عبد الرحمن', consent: true, auto_consent: true, created_from: 'orders' }],
    cs_conversations: [{ id: CONV, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CUST, external_id: '01012345678', status: 'جديدة', last_in_at: NOW },
      { id: TCONV, seg: 'team', platform: 'whatsapp', channel: 'wa1', member_id: null, external_id: '01099999999', status: 'جديدة', last_in_at: NOW },
      { id: COMM, seg: 'comments', platform: 'facebook', channel: 'messenger', customer_id: CUST, external_id: 'p_1', status: 'جديدة', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f1', conversation_id: CONV, kind: 'in', text: 'صباح الخير', created_at: NOW }, ...(more.cs_messages ?? [])],
    notif_ext_out: more.notif_ext_out ?? [],
    ar_items: [
      { id: W, aud: 'customers', kind: 'reply', name: 'رد ترحيبي', active: true, spec: { keys: ['صباح الخير'], keysEn: ['hello'], text: 'أهلًا يا {الاسم} 👋 تحب تسأل عن إيه؟', textEn: 'Welcome', first: true, after: { act: 'none' }, timing: { mode: 'instant' },
        choices: [{ label: 'سعر منتج', to: 'ask:products:details:price' }] } },
      { id: ASK, aud: 'customers', kind: 'ask', name: 'سعر المنتج', active: true, spec: { keys: ['بكام'], keysEn: [], after: {} } },
      { id: GEN, aud: 'customers', kind: 'ask', name: 'استفسار عام', active: true, spec: { keys: ['عندي سؤال'], keysEn: [], gen: true, after: {} } },
    ],
  }, { rpc: { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 'wa-token-1', waba_id: '1', phone_id: '555' }) : null) } });
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('https://graph.facebook.com/')) { graph.push({ url, body: JSON.parse(String(init.body)) }); return new Response('{"messages":[{"id":"wamid.' + graph.length + '"}]}', { status: 200, headers: { 'content-type': 'application/json' } }); }
    return new Response('{}', { status: 404 });
  };
  const deps = { env: {}, db, now: () => NOW, fetch: fetchFn as unknown as typeof fetch };
  return { db, deps, graph };
}

Deno.test('the switch off: one ar_runs row of what it would have done — skipped/off — and nothing sent, kept or learnt', async () => {
  const { db, deps, graph } = setup(false);
  const r = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'صباح الخير' });
  assertEquals([r.what, r.result, r.code], ['reply', 'skipped', 'off']);
  const runs = db.rows('ar_runs'); assertEquals(runs.length, 1); assertEquals(runs[0].item_id, W); assertEquals(runs[0].meta.n, 1);
  assertEquals(graph.length, 0); assertEquals(db.rows('ar_states').length, 0); assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'auto').length, 0);
  // an inquiry: what it would have done is a handoff for later — still nothing sent
  const a = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'بكام ده' }); assertEquals([a.what, a.code], ['ask', 'off']);
  assertEquals(db.rows('ar_runs')[1].meta.code, 'later');
});

Deno.test('the switch on: the welcome sent on the number by its own link, the first name filled and the choices numbered; the flags kept', async () => {
  const { db, deps, graph } = setup(true);
  const r = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'صباح الخير' });
  assertEquals([r.what, r.result], ['reply', 'sent']); assertEquals(graph.length, 1);
  const body = String(graph[0].body.text.body); assert(body.startsWith('أهلًا يا نهى 👋'), body); assert(body.includes('\n1) سعر منتج'), body);
  const st = db.rows('ar_states'); assertEquals(st.length, 1); assertEquals(st[0].flags.seen, true); assertEquals(st[0].flags.choices.length, 1);
  // its choice typed back by number → the inquiry, handed over (`later`) with the handoff message
  const c = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: '1' }); assertEquals([c.what, c.code], ['ask', 'later']);
  assertEquals(String(graph[1].body.text.body), 'الفريق هيتواصل معاك');
  // with the team now: quiet
  const q = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'لسه مستني' }); assertEquals([q.what, q.code, q.result], ['hold', 'handed', 'skipped']); assertEquals(graph.length, 2);
});

Deno.test('nobody understood it: the choices once, then the team — learnt once, masked; a team number nobody has; the comments never', async () => {
  const { db, deps, graph } = setup(true, 250, { cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f2', conversation_id: CONV, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' }] });
  const m = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'كلمني على 01012345678 بخصوص حاجة' }); assertEquals([m.what, m.code], ['menu', 'not_understood']);
  const l = db.rows('ar_learned'); assertEquals(l.length, 1); assert(!/\d/.test(l[0].message), l[0].message); assertEquals(l[0].how, 'menu');
  const h = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'كلمني على 01012345678 بخصوص حاجة' }); assertEquals([h.what, h.code], ['handoff', 'not_understood']);
  assertEquals(db.rows('ar_learned').length, 1, 'the same masked message is pending once');
  const t1 = await arInbound(deps as any, { conversationId: TCONV, channel: 'wa1', text: 'مين معايا' }); assertEquals([t1.what, t1.code, t1.result], ['scope', 'not_member', 'sent']);
  const t2 = await arInbound(deps as any, { conversationId: TCONV, channel: 'wa1', text: 'تاني' }); assertEquals(t2.result, 'skipped');
  const n = graph.length; const cm = await arInbound(deps as any, { conversationId: COMM, channel: 'messenger', text: 'بكام' }); assertEquals(cm.code, 'seg'); assertEquals(graph.length, n);
});

Deno.test('the daily cap of a number counts every automatic line it sent today — the alerts\' messages and this engine\'s lines — not its runs', async () => {
  const { deps, graph } = setup(true, 2, { notif_ext_out: [{ id: 1, ch: 'whatsapp', channel: 'wa1', result: 'sent', sent_at: '2026-12-06T08:00:00.000Z', title: '', at: '2026-12-06T08:00:00.000Z' }] });
  const a = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'صباح الخير' }); assertEquals(a.result, 'sent'); // 1 + 1 = the cap
  const b = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'كلم حد' }); assertEquals([b.result, b.code], ['skipped', 'cap']); assertEquals(graph.length, 1);
});
