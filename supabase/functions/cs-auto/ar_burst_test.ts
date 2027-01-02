// deno-lint-ignore-file no-explicit-any
// One reply for a run of messages (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-autoreply-burst.md). The first live customer wrote
// four messages in forty seconds and got six automatic ones in a mixed order: each message decided at once, then waited its own 20–60 s.
// Now, on the live road, the run waits first; a newer message of the person's takes the turn (`newer`), and the one left answers all he
// wrote since the last decision as one message — sent at once, on what the conversation is then. No network.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { arInbound, settleOf } from '../_shared/ar-run.ts';
import { fakeDb, unsign } from '../_test/fakes.ts';

const CUST = '00000000-0000-4000-8000-0000000000c1'; const CONV = '00000000-0000-4000-8000-0000000000d1';
const W = '00000000-0000-4000-8000-0000000000e1'; const PRICE = '00000000-0000-4000-8000-0000000000e2'; const GEN = '00000000-0000-4000-8000-0000000000e3';
const HOURS = '00000000-0000-4000-8000-0000000000e4';
const T0 = '2026-12-15T16:00:59.000Z'; // 6 pm in Cairo — the customer's first message
const at = (sec: number) => new Date(Date.parse(T0) + sec * 1000).toISOString();
const mid = (n: number) => '00000000-0000-4000-8000-00000000f' + String(n).padStart(3, '0');
const AR = { live: true, liveFor: [], from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه المواعيد', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [], gapMin: 20, gapMax: 60,
  unk: { text: 'الفريق هيتواصل معاك', textEn: '', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } };

function setup(over: { ar?: Record<string, unknown>; kind?: string; channel?: string; platform?: string } = {}) {
  const graph: any[] = []; const channel = over.channel ?? 'wa1';
  const db = fakeDb({
    settings: [{ section: 'ar', data: { ...AR, ...(over.ar ?? {}) } }, { section: 'cs', data: { auto: { daily: { wa1: 250, wa2: 150 } } } }],
    cs_channels: [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: over.kind ?? 'meta', status: 'connected' }],
    cs_customers: [{ id: CUST, phone: '01012345678', name: 'نهى عبد الرحمن', consent: true, auto_consent: true, created_from: 'orders' }],
    cs_conversations: [{ id: CONV, seg: 'customers', platform: over.platform ?? 'whatsapp', channel, customer_id: CUST, external_id: '01012345678', status: 'مستنية ردنا', last_in_at: T0 }],
    cs_messages: [], products: [], orders: [], order_items: [], notif_ext_out: [], ai_phrases: [], ar_runs: [], ar_states: [], ar_learned: [],
    ar_items: [
      { id: W, aud: 'customers', kind: 'reply', name: 'رد ترحيبي', active: true, spec: { keys: ['السلام عليكم'], keysEn: [], text: 'أهلًا بحضرتك 👋 تحب تسأل عن إيه؟', textEn: '', first: true, after: { act: 'none' }, timing: { mode: 'instant' },
        choices: [{ label: 'سعر منتج', to: 'ask:products:details:price' }, { label: 'أوردري', to: 'reply:' + HOURS }, { label: 'عندي مشكلة', to: 'human' }] } },
      { id: PRICE, aud: 'customers', kind: 'ask', name: 'سعر المنتج', active: true, spec: { el: 'products', d: 'details', modes: ['price'], keys: ['بكام'], keysEn: [], after: {}, text: 'سعر {المنتج} {السعر}.', textEn: '', choices: [] } },
      { id: GEN, aud: 'customers', kind: 'ask', name: 'استفسار عام', active: true, spec: { keys: ['عندي سؤال'], keysEn: [], gen: true, after: {} } },
      { id: HOURS, aud: 'customers', kind: 'reply', name: 'مواعيد الشغل', active: true, spec: { keys: ['مواعيدكم'], keysEn: [], text: 'من 9 الصبح لـ 10 بالليل.', textEn: '', first: false, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } },
    ],
  }, { rpc: { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 'wa-token-1', waba_id: '1', phone_id: '555' }) : null), ar_customer_orders: () => [] } });
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('https://graph.facebook.com/')) { graph.push({ url, body: unsign(JSON.parse(String(init.body))), at: clock }); return new Response('{"messages":[{"id":"wamid.out' + graph.length + '"}]}', { status: 200, headers: { 'content-type': 'application/json' } }); }
    return new Response('{}', { status: 404 });
  };
  let clock = T0; const waits: number[] = []; let during: () => Promise<void> | void = () => {};
  // the wait as the live road hands it: the time passes, and what the test says happens in those seconds
  const arWait = async (ms: number) => { waits.push(ms); const hook = during; during = () => {}; await hook(); clock = new Date(Date.parse(clock) + ms).toISOString(); };
  const deps: any = { env: {}, db, now: () => clock, rand: () => 0.5, fetch: fetchFn as unknown as typeof fetch, arWait };
  // a message of the customer's as its webhook stores it (its own id on the channel, its own time)
  const msg = async (n: number, text: string, sec: number) => { await db.from('cs_messages').insert({ id: mid(n), conversation_id: CONV, kind: 'in', text, external_id: 'wamid.in' + n, delivery: null, meta: {}, created_at: at(sec) }); };
  // … and its run, started when it came
  const run = (n: number, text: string, sec: number) => { clock = at(sec + 2); return arInbound(deps, { conversationId: CONV, channel, text, messageId: 'wamid.in' + n }); };
  const said = (i: number) => String(graph[i].body.text.body);
  return { db, deps, graph, waits, msg, run, said, whileWaiting: (f: () => Promise<void> | void) => { during = f; }, setClock: (t: string) => { clock = t; },
    runs: () => db.rows('ar_runs'), autos: () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto'), flags: () => db.rows('ar_states')[0]?.flags ?? null };
}

Deno.test('the wait before a run decides: a Meta number and the page\'s DMs between gapMin and gapMax, a QR number the lower end (its bridge types on its own)', () => {
  assertEquals([settleOf({}, false, 0), settleOf({}, false, 0.5), settleOf({}, false, 1)], [20_000, 40_000, 60_000]);
  assertEquals([settleOf({}, true, 0), settleOf({}, true, 1)], [20_000, 20_000]);
  assertEquals(settleOf({ gapMin: 0, gapMax: 0 }, false, 0.7), 0); // the admin's «no wait»: each message answered at once, in its order
});

Deno.test('four messages in forty seconds (the first live customer): one reply — after he stopped writing, on all he wrote', async () => {
  const s = setup();
  await s.msg(1, 'السلام عليكم', 0);
  s.whileWaiting(() => s.msg(2, 'ممكن تفاصيل الفاتوره التانيه', 18)); // he wrote again while the first one waited
  const r1 = await s.run(1, 'السلام عليكم', 0);
  s.whileWaiting(() => s.msg(3, 'الكوشن و الكوستر بكام', 28));
  const r2 = await s.run(2, 'ممكن تفاصيل الفاتوره التانيه', 18);
  s.whileWaiting(() => s.msg(4, 'هو الشحن محسوب', 37));
  const r3 = await s.run(3, 'الكوشن و الكوستر بكام', 28);
  for (const r of [r1, r2, r3]) assertEquals([r.what, r.result, r.code], ['hold', 'skipped', 'newer']);
  assertEquals([s.graph.length, s.autos().length, s.flags()], [0, 0, null], 'nothing sent, kept or decided while he was still writing');

  const r4 = await s.run(4, 'هو الشحن محسوب', 37); // nobody wrote after it
  assertEquals(s.waits, [40_000, 40_000, 40_000, 40_000]);
  // «بكام» is in his third message: the four read as one — the price asked, no product named
  assertEquals([r4.what, r4.code, r4.result], ['ask', 'need_product', 'sent']);
  assertEquals([s.graph.length, s.autos().length], [1, 1], 'one automatic message for the four');
  assert(s.said(0).includes('ابعتلي اسم المنتج'), s.said(0));
  assertEquals(s.graph[0].at, at(37 + 2 + 40), 'sent when its wait ended — not before');
  assertEquals(s.flags().upTo, { at: at(37), id: mid(4) });
  assertEquals(s.runs().map((r: any) => r.code), ['newer', 'newer', 'newer', 'need_product']);
});

Deno.test('the next message after the reply is read on its own — never with what was answered already', async () => {
  const s = setup();
  await s.msg(1, 'السلام عليكم', 0); await s.msg(2, 'الكوشن بكام', 9);
  await s.run(1, 'السلام عليكم', 0); // (the second was in before its wait ended)
  const a = await s.run(2, 'الكوشن بكام', 9);
  assertEquals([a.what, a.code], ['ask', 'need_product']);
  // three minutes later, another thing — its own keyword, its own reply; «بكام» of before is not read again
  await s.msg(3, 'مواعيدكم', 200);
  const b = await s.run(3, 'مواعيدكم', 200);
  assertEquals([b.what, b.result, s.said(1)], ['reply', 'sent', 'من 9 الصبح لـ 10 بالليل.']);
  assertEquals(s.flags().upTo, { at: at(200), id: mid(3) });
});

Deno.test('a message a decision read already — and said nothing to — is not read again with the next one', async () => {
  const s = setup();
  // a member answered two hours less a minute ago: the system keeps quiet («بكام ده» is decided on, nothing sent)
  await s.db.from('cs_messages').insert({ id: mid(90), conversation_id: CONV, kind: 'out', text: 'تحت أمرك', delivery: 'sent', meta: {}, created_at: new Date(Date.parse(T0) - (2 * 3600 - 80) * 1000).toISOString() });
  await s.msg(1, 'بكام ده', 0);
  const a = await s.run(1, 'بكام ده', 0);
  assertEquals([a.what, a.result, a.code], ['hold', 'skipped', 'member']);
  assertEquals(s.flags().upTo, { at: at(0), id: mid(1) });
  // two minutes later the silence is over: «الجو حر النهارده» alone is nothing the system knows — «بكام ده» is not joined to it
  await s.msg(2, 'الجو حر النهارده', 120);
  // (2026-12-23-autoreply-customers.md decision 16: most likely the rest of his talk with the member — one polite line, the team told)
  const b = await s.run(2, 'الجو حر النهارده', 120);
  assertEquals([b.what, b.code], ['handoff', 'info']);
  assertEquals(s.graph.length, 1); assert(s.said(0).startsWith('وصلتنا رسالتك'), s.said(0));
});

Deno.test('a number typed on its own among a run is his pick of the choices he was sent', async () => {
  const s = setup();
  await s.msg(1, 'السلام عليكم', 0);
  const w = await s.run(1, 'السلام عليكم', 0);
  assertEquals([w.what, w.result], ['reply', 'sent']); // the welcome and its three choices
  assertEquals(s.flags().choices.length, 3);
  // «3», then what he means in the next message — the run is read as one, and «3» alone is «عندي مشكلة»
  await s.msg(2, '3', 70); await s.msg(3, 'تفاصيل الفاتوره', 76);
  const y = await s.run(2, '3', 70);
  assertEquals(y.code, 'newer');
  const p = await s.run(3, 'تفاصيل الفاتوره', 76);
  assertEquals([p.what, p.code, p.result], ['handoff', 'asked', 'sent']);
  assertEquals(s.said(1), 'الفريق هيتواصل معاك');
  assertEquals(s.graph.length, 2, 'the welcome, then one line for the two messages');
});

Deno.test('two messages of the same second: exactly one of their runs answers', async () => {
  const s = setup();
  await s.msg(1, 'السلام عليكم', 0); await s.msg(2, 'مواعيدكم', 0);
  const a = await s.run(1, 'السلام عليكم', 0); const b = await s.run(2, 'مواعيدكم', 0);
  assertEquals([a.code, b.what, b.result], ['newer', 'reply', 'sent']);
  assertEquals([s.graph.length, s.said(0)], [1, 'من 9 الصبح لـ 10 بالليل.']);
});

Deno.test('a new person\'s first two quick lines are still his first message (the welcome); a picture with no words after the question leaves the words read', async () => {
  const s = setup();
  await s.msg(1, 'هاي', 0); await s.msg(2, 'ازيكم', 5);
  assertEquals((await s.run(1, 'هاي', 0)).code, 'newer');
  const w = await s.run(2, 'ازيكم', 5);
  assertEquals([w.what, w.result], ['reply', 'sent']);
  assert(s.said(0).startsWith('أهلًا بحضرتك 👋'), s.said(0)); // no known word in either — a hello: the first-message welcome

  const p = setup();
  await p.msg(1, 'مواعيدكم', 0); await p.msg(2, '', 5); // the second: a picture, no caption
  assertEquals((await p.run(1, 'مواعيدكم', 0)).code, 'newer');
  const r = await p.run(2, '', 5);
  assertEquals([r.what, r.result, p.said(0)], ['reply', 'sent', 'من 9 الصبح لـ 10 بالليل.']);
});

Deno.test('one message alone: its own text, one reply after its wait — as before', async () => {
  const s = setup();
  await s.msg(1, 'مواعيدكم', 0);
  const r = await s.run(1, 'مواعيدكم', 0);
  assertEquals([r.what, r.result, s.waits.length, s.graph.length], ['reply', 'sent', 1, 1]);
  assertEquals(s.graph[0].at, at(42));
});

Deno.test('a member answered in those seconds, or closed the chat: nothing is decided, kept or sent (`answered`)', async () => {
  const s = setup();
  await s.msg(1, 'مواعيدكم', 0);
  s.whileWaiting(async () => { await s.db.from('cs_messages').insert({ id: mid(91), conversation_id: CONV, kind: 'out', text: 'أهلا بحضرتك', delivery: 'sent', meta: {}, created_at: at(20) }); });
  const r = await s.run(1, 'مواعيدكم', 0);
  assertEquals([r.what, r.result, r.code], ['hold', 'skipped', 'answered']);
  assertEquals([s.graph.length, s.flags()], [0, null]);

  const c = setup();
  await c.msg(1, 'مواعيدكم', 0);
  c.whileWaiting(async () => { await c.db.from('cs_conversations').update({ status: 'اتحلت' }).eq('id', CONV); });
  const x = await c.run(1, 'مواعيدكم', 0);
  assertEquals([x.result, x.code, c.graph.length, c.db.row('cs_conversations', CONV).status], ['skipped', 'answered', 0, 'اتحلت']);
});

Deno.test('the switch off, or the number\'s own switch off: no wait — the message is logged at once, each on its own', async () => {
  const off = setup({ ar: { live: false, liveFor: ['makers'] } });
  await off.msg(1, 'السلام عليكم', 0); await off.msg(2, 'الكوشن بكام', 9);
  const a = await off.run(1, 'السلام عليكم', 0); const b = await off.run(2, 'الكوشن بكام', 9);
  assertEquals([a.what, a.code, b.what, b.code], ['reply', 'off', 'ask', 'off']);
  assertEquals([off.waits.length, off.graph.length], [0, 0]);

  const ch = setup({ ar: { chans: { wa1: { on: false } } } });
  await ch.msg(1, 'مواعيدكم', 0);
  const r = await ch.run(1, 'مواعيدكم', 0);
  assertEquals([r.code, ch.waits.length, ch.graph.length], ['chan_off', 0, 0]);
});

Deno.test('a run without its message\'s id (an older caller): its own text, no turn given away', async () => {
  const s = setup();
  await s.msg(1, 'مواعيدكم', 0); await s.msg(2, 'السلام عليكم', 5);
  s.setClock(at(2));
  const r = await arInbound(s.deps, { conversationId: CONV, channel: 'wa1', text: 'مواعيدكم' });
  assertEquals([r.what, r.result, s.said(0)], ['reply', 'sent', 'من 9 الصبح لـ 10 بالليل.']);
});
