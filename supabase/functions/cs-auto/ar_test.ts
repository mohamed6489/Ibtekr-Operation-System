// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»'s runner (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 3 — decisions 15–17, phase 4 — 19–23, _shared/ar-run.ts): one inbound
// message → the engine's decision written. The switch off logs what it would have done and nothing else; on, it sends on the
// conversation's own number, keeps the flags, and learns the message nobody understood — masked. No network.
import { assert, assertEquals, assertNotMatch } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { fakeDb, unsign } from '../_test/fakes.ts';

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
    ai_phrases: more.ai_phrases ?? [],
    ar_items: [
      { id: W, aud: 'customers', kind: 'reply', name: 'رد ترحيبي', active: true, spec: { keys: ['صباح الخير'], keysEn: ['hello'], text: 'أهلًا يا {الاسم} 👋 تحب تسأل عن إيه؟', textEn: 'Welcome', first: true, after: { act: 'none' }, timing: { mode: 'instant' },
        choices: [{ label: 'سعر منتج', to: 'ask:products:details:price' }] } },
      { id: ASK, aud: 'customers', kind: 'ask', name: 'سعر المنتج', active: true, spec: { keys: ['بكام', 'سعر الكرسي الهزاز'], keysEn: [], after: {} } },
      { id: GEN, aud: 'customers', kind: 'ask', name: 'استفسار عام', active: true, spec: { keys: ['عندي سؤال'], keysEn: [], gen: true, after: {} } },
    ],
  }, { rpc: { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 'wa-token-1', waba_id: '1', phone_id: '555' }) : null) } });
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('https://graph.facebook.com/')) { graph.push({ url, body: unsign(JSON.parse(String(init.body))) }); return new Response('{"messages":[{"id":"wamid.' + graph.length + '"}]}', { status: 200, headers: { 'content-type': 'application/json' } }); }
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
  // an inquiry with nothing the system can read for it (phase 4): what it would have done is the team (`no_data`) — still nothing sent
  const a = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'بكام ده' }); assertEquals([a.what, a.code], ['ask', 'off']);
  assertEquals(db.rows('ar_runs')[1].meta.code, 'no_data');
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

Deno.test('nobody understood it: one polite line and the team told, once — learnt once, masked, and the next words he writes are still answered; a team number nobody has; the comments never', async () => {
  const { db, deps, graph } = setup(true, 250, { cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f2', conversation_id: CONV, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' }] });
  // (2026-12-23-autoreply-customers.md decision 16: a customer's — no «مش فاهمك», and the conversation stays open)
  const m = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'ممكن تشوفولي الموضوع بتاع 01012345678' }); assertEquals([m.what, m.code, m.result], ['handoff', 'not_understood', 'sent']);
  assert(String(graph[0].body.text.body).startsWith('وصلتنا رسالتك 🙏'), graph[0].body.text.body);
  const l = db.rows('ar_learned'); assertEquals(l.length, 1); assert(!/\d/.test(l[0].message), l[0].message); assertEquals(l[0].how, 'human');
  const h = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'ممكن تشوفولي الموضوع بتاع 01012345678' }); assertEquals([h.what, h.code, h.result], ['hold', 'not_understood', 'skipped']); assertEquals(graph.length, 1, 'said once');
  assertEquals(db.rows('ar_learned').length, 1, 'the same masked message is pending once');
  const w = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'صباح الخير' }); assertEquals([w.what, w.result], ['reply', 'sent'], 'not handed over: the system still answers');
  const t1 = await arInbound(deps as any, { conversationId: TCONV, channel: 'wa1', text: 'مين معايا' }); assertEquals([t1.what, t1.code, t1.result], ['scope', 'not_member', 'sent']);
  const t2 = await arInbound(deps as any, { conversationId: TCONV, channel: 'wa1', text: 'تاني' }); assertEquals(t2.result, 'skipped');
  const n = graph.length; const cm = await arInbound(deps as any, { conversationId: COMM, channel: 'messenger', text: 'بكام' }); assertEquals(cm.code, 'seg'); assertEquals(graph.length, n);
});

Deno.test('0260 (decision 5): nothing matched — «قصدك:» with the replies his few words nearly say (a customer\'s: decision 16 of 2026-12-23); the pick routes it and is taught (ar_phrase_teach); a learned phrase routes it straight', async () => {
  const { db, deps, graph } = setup(true, 250, { cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f2', conversation_id: CONV, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' }],
  });
  const taught = () => (db.calls as any[]).filter((c) => c.op === 'rpc' && c.name === 'ar_phrase_teach').map((c) => c.args);
  const m = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'الكرسي الهزاز عاجبني اوي' });
  assertEquals([m.what, m.code], ['menu', 'meaning']);
  const body = String(graph[0].body.text.body); assert(body.startsWith('قصدك'), body); assert(body.includes('1) سعر المنتج'), body); assert(body.includes('لأ، حاجة تانية'), body);
  assertEquals(db.rows('ar_learned').length, 0, 'an offer is not learnt yet');
  const p = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: '1' }); assertEquals(p.what, 'ask');
  const t = taught(); assertEquals(t.length, 1); assertEquals([t[0].p_aud, t[0].p_item, t[0].p_conv], ['customers', ASK, CONV]); assertEquals(t[0].p_phrase, 'الكرسي الهزاز عاجبني اوي');
  // a phrase learned for this audience: the reply it means, with no offer (a phrase still in review is not read)
  // (a fresh conversation — this one went to the team after the pick, the inquiry having nothing to read)
  const f = setup(true, 250, { ai_phrases: [{ id: 1, aud: 'customers', phrase: 'غالي اوي', meaning: ASK, status: 'learned', others: [], picks: 2, seen_by: [] }] });
  const l = await arInbound(f.deps as any, { conversationId: CONV, channel: 'wa1', text: 'ده غالي اوي' }); assertEquals(l.what, 'ask');
  const r = await arInbound(setup(true, 250, { ai_phrases: [{ id: 2, aud: 'customers', phrase: 'غالي اوي', meaning: ASK, status: 'review', others: [], picks: 1, seen_by: [] }] }).deps as any,
    { conversationId: CONV, channel: 'wa1', text: 'ده غالي اوي' }); assert(r.what !== 'ask', 'a phrase still in review is not read');
});

Deno.test('the daily cap of a number counts every automatic line it sent today — the alerts\' messages and this engine\'s lines — not its runs', async () => {
  const { deps, graph } = setup(true, 2, { notif_ext_out: [{ id: 1, ch: 'whatsapp', channel: 'wa1', result: 'sent', sent_at: '2026-12-06T08:00:00.000Z', title: '', at: '2026-12-06T08:00:00.000Z' }] });
  const a = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'صباح الخير' }); assertEquals(a.result, 'sent'); // 1 + 1 = the cap
  const b = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'كلم حد' }); assertEquals([b.result, b.code], ['skipped', 'cap']); assertEquals(graph.length, 1);
});

// ---------------------------------------------------------------- phase 4 (4a): the customers' inquiries from the system's data
const PRICE = '00000000-0000-4000-8000-0000000000a1'; const SIZE = '00000000-0000-4000-8000-0000000000a2'; const STAT = '00000000-0000-4000-8000-0000000000a3';
const PAY = '00000000-0000-4000-8000-0000000000a4';
const P_AR = { id: 9001, sku: 'IBTANTCH010-BUR', name: 'نجفة مكرمية بشبك وشرّابات', lang: 'ar', status: 'publish', price: '17500.00', stock_status: 'instock', manage_stock: false,
  attrs: { size: ['ارتفاع 120 × قطر 80 سم'], colors: ['ابيض', 'اخضر'] }, permalink: 'https://ibtekr.club/ar/product/%d9%86%d8%ac%d9%81%d8%a9/', translation_ids: { en: 9002 } };
const P_EN = { id: 9002, sku: 'IBTANTCH010-BUR', name: 'Macrame chandelier with tassels', lang: 'en', status: 'publish', price: '17500.00', stock_status: 'instock', manage_stock: false,
  attrs: { size: ['120 × 80 cm'] }, permalink: 'https://ibtekr.club/product/macrame-chandelier/', translation_ids: { ar: 9001 } };
const ORDERS = [
  { id: 183870, number: '183870', status: 'جاري التنفيذ', status_custom: null, confirm: 'مؤكد بعربون', confirm_at: '2026-12-02', deposit: 500, total: 4200, placed_at: '2026-12-01T10:00:00.000Z', archived: false },
  { id: 183912, number: '183912', status: 'جاهز للشحن', status_custom: null, confirm: 'غير مؤكد', confirm_at: null, deposit: 0, total: 2600, placed_at: '2026-12-04T10:00:00.000Z', archived: false },
];
function setup4(orders: any[], ar: Record<string, unknown> = {}) {
  const graph: any[] = [];
  const db = fakeDb({
    settings: [{ section: 'ar', data: { ...AR(true), ...ar } }, { section: 'cs', data: { auto: { daily: { wa1: 250 } } } }],
    cs_channels: [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: 'meta', status: 'connected' }],
    cs_customers: [{ id: CUST, phone: '01012345678', name: 'نهى عبد الرحمن', consent: true, auto_consent: true, created_from: 'orders' }],
    cs_conversations: [{ id: CONV, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CUST, external_id: '01012345678', status: 'جديدة', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f1', conversation_id: CONV, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' }],
    products: [P_AR, P_EN],
    orders: orders.map((o) => ({ id: o.id, number: o.number, customer_name: 'x', customer_phone: '01012345678', status: o.status, confirm: o.confirm, confirm_at: o.confirm_at, deposit: o.deposit, total: o.total, placed_at: o.placed_at })),
    order_items: [{ id: 1, order_id: 183870, name: 'كرسي هزاز خيزران', qty: 1, status: 'قيد التنفيذ', removed: false }],
    ar_items: [
      { id: PRICE, aud: 'customers', kind: 'ask', name: 'سعر المنتج', active: true, spec: { el: 'products', d: 'details', modes: ['price'], keys: ['بكام'], keysEn: ['price'], after: {},
        text: 'سعر {المنتج} {السعر}.', textEn: '{المنتج} is {السعر}.', choices: [{ label: 'المقاس', to: 'ask:products:details:size' }] } },
      { id: SIZE, aud: 'customers', kind: 'ask', name: 'مقاس المنتج', active: true, spec: { el: 'products', d: 'details', modes: ['size'], keys: ['مقاس'], keysEn: [], after: {}, text: 'مقاسات {المنتج}: {المقاسات}.' } },
      { id: STAT, aud: 'customers', kind: 'ask', name: 'حالة الأوردر', active: true, spec: { el: 'orders', d: 'status', modes: [], keys: ['حالة الاوردر'], keysEn: [], after: {},
        text: 'أوردرك {رقم_الأوردر} حالته «{حالة_الأوردر}»، والمنتجات: {حالة_المنتجات}.' } },
      { id: PAY, aud: 'customers', kind: 'ask', name: 'طريقة الدفع', active: true, spec: { el: 'orders', d: 'pay', modes: [], keys: ['ادفع ازاي'], keysEn: [], after: {}, text: 'تقدر تدفع العربون {العربون} بـ: {طرق_الدفع}.' } },
    ],
  }, { rpc: { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 'wa-token-1', waba_id: '1', phone_id: '555' }) : null),
    ar_customer_orders: ({ p_customer }: any) => (p_customer === CUST ? orders : []) } });
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('https://graph.facebook.com/')) { graph.push({ url, body: unsign(JSON.parse(String(init.body))) }); return new Response('{"messages":[{"id":"wamid.' + graph.length + '"}]}', { status: 200, headers: { 'content-type': 'application/json' } }); }
    return new Response('{}', { status: 404 });
  };
  return { db, graph, deps: { env: {}, db, now: () => NOW, fetch: fetchFn as unknown as typeof fetch } };
}
const said = (g: any[], i: number) => String(g[i].body.text.body);

Deno.test('4a: a product\'s price by its name — the answer from the product itself; its follow-up «المقاس» is about the same product', async () => {
  const { db, graph, deps } = setup4(ORDERS);
  const r = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'النجفة المكرمية بكام' });
  assertEquals([r.what, r.result, r.code], ['ask', 'sent', null]); assert(said(graph, 0).startsWith('سعر نجفة مكرمية بشبك وشرّابات 17,500 ج.م.'), said(graph, 0));
  assertEquals(db.rows('ar_states')[0].flags.ctx.product, 9001);
  const s = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: '1' });
  assertEquals([s.what, s.result], ['ask', 'sent']); assertEquals(said(graph, 1), 'مقاسات نجفة مكرمية بشبك وشرّابات: ارتفاع 120 × قطر 80 سم.');
  // English → the product's English row and its English text
  const e = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'price of IBTANTCH010-BUR' }); assertEquals(e.result, 'sent');
  assert(said(graph, 2).startsWith('Macrame chandelier with tassels is EGP 17,500.'), said(graph, 2));
});

Deno.test('4a: no product named → «ابعتلي اسم المنتج» once; the next message is the product, or what nobody understood', async () => {
  const { db, graph, deps } = setup4(ORDERS);
  const r = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'بكام لو سمحت' }); assertEquals([r.what, r.code], ['ask', 'need_product']);
  assert(said(graph, 0).includes('ابعتلي اسم المنتج'), said(graph, 0)); assertEquals(db.rows('ar_states')[0].flags.need, 'product');
  const p = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'نجفة مكرمية بشبك' }); assertEquals([p.what, p.result, p.code], ['ask', 'sent', null]);
  assert(said(graph, 1).includes('17,500'), said(graph, 1));
  const r2 = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'بكام بقى' }); assertEquals(r2.code, null, 'the product talked about');
  const { graph: g2, deps: d2 } = setup4(ORDERS);
  await arInbound(d2 as any, { conversationId: CONV, channel: 'wa1', text: 'بكام لو سمحت' });
  // still not found → what nobody understood (no general inquiry here → the team, and learnt)
  const x = await arInbound(d2 as any, { conversationId: CONV, channel: 'wa1', text: 'كرسي خشب كبير' }); assertEquals([x.what, x.code], ['handoff', 'not_understood']); assertEquals(g2.length, 2);
});

Deno.test('4a: «my order» — the number he wrote if it is his, else his one open order, else a choice between them; never another\'s', async () => {
  const { graph, deps, db } = setup4(ORDERS);
  const r = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'حالة الاوردر 183870' }); assertEquals([r.what, r.result], ['ask', 'sent']);
  assertEquals(said(graph, 0), 'أوردرك #183870 حالته «جاري التنفيذ»، والمنتجات: كرسي هزاز خيزران — قيد التنفيذ.');
  // two open orders, no number → which one; picking it answers
  const { graph: g, deps: d, db: b } = setup4(ORDERS);
  const c = await arInbound(d as any, { conversationId: CONV, channel: 'wa1', text: 'حالة الاوردر' }); assertEquals(c.code, 'choose_order');
  assert(said(g, 0).includes('1) #183870') && said(g, 0).includes('2) #183912'), said(g, 0));
  const pk = await arInbound(d as any, { conversationId: CONV, channel: 'wa1', text: '1' }); assertEquals([pk.what, pk.result], ['ask', 'sent']); assert(said(g, 1).startsWith('أوردرك #183870'), said(g, 1));
  assertEquals(b.rows('ar_states')[0].flags.ctx.order, 183870);
  // a number that isn't his = not written → the choice again
  const { deps: d3 } = setup4(ORDERS); const o = await arInbound(d3 as any, { conversationId: CONV, channel: 'wa1', text: 'حالة الاوردر 555555' }); assertEquals(o.code, 'choose_order');
  // no order at all → the team
  const { deps: d4 } = setup4([]); const n = await arInbound(d4 as any, { conversationId: CONV, channel: 'wa1', text: 'حالة الاوردر' }); assertEquals([n.what, n.code], ['ask', 'no_data']);
  assertEquals(db.rows('cs_messages').filter((m: any) => m.kind === 'auto').length, 1);
});

Deno.test('4a: a variable with no value never goes out — {طرق_الدفع} empty in the settings = customer service (decision 23)', async () => {
  const one = [ORDERS[0]];
  // AM-006 v4: a question whose purpose is «pay» is money (the scope's own list, Safwat 30 Dec «ولا على حاجة فيها فلوس») — the row's
  // line is not sent, one acknowledgement is, and the conversation goes to a person. The variable's rule of decision 23 still holds
  // inside the answer: nothing goes out of an empty {طرق_الدفع} (the row that would have said it is the one the gate now holds).
  const { graph, deps } = setup4(one); const r = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'ادفع ازاي' });
  assertEquals([r.what, r.code], ['reply', 'human_only']); assertEquals(said(graph, 0), 'وصلتنا رسالتك 🙏 الفريق هيراجعها ويرد عليك هنا. ولو عندك سؤال تاني اكتبه.');
  const { graph: g, deps: d } = setup4(one, { payMethods: 'إنستاباي · فودافون كاش' }); const ok = await arInbound(d as any, { conversationId: CONV, channel: 'wa1', text: 'ادفع ازاي' });
  assertEquals([ok.result, ok.code], ['sent', 'human_only']); assertEquals(said(g, 0), 'وصلتنا رسالتك 🙏 الفريق هيراجعها ويرد عليك هنا. ولو عندك سؤال تاني اكتبه.');
  assertNotMatch(said(g, 0), /فودافون/);
});

// AM-006 v4 (Safwat 30 Dec — «الحالات اللي مفيش كلمة مسكتها → موديل fallback»): the model answers what no keyword caught, twice a day from one
// conversation at most (a refused answer counts), it never reads an address, and its reply leaves the conversation open to the engine
Deno.test('the fallback model: two calls a day, a refused answer is the team\'s, an address is never sent', async () => {
  const run = (line: string) => {
    const s4 = setup4([ORDERS[0]]); const calls: any[] = []; const graphFetch = s4.deps.fetch;
    s4.deps.env = { ANTHROPIC_API_KEY: 'k' } as any;
    s4.deps.fetch = (async (url: string, init: RequestInit = {}) => {
      if (url.startsWith('https://api.anthropic.com/')) { calls.push(JSON.parse(String(init.body))); return new Response(JSON.stringify({ content: [{ type: 'text', text: line }] }), { status: 200 }); }
      return graphFetch(url, init);
    }) as unknown as typeof fetch;
    return { ...s4, calls, say: (text: string) => arInbound(s4.deps as any, { conversationId: CONV, channel: 'wa1', text }) };
  };
  const ok = run('أيوه، بنعمل ورش للمبتدئين.'); const r = await ok.say('بتعملوا ورش رسم للاطفال؟');
  assertEquals([r.what, r.result, r.code], ['reply', 'sent', 'model']); assert(said(ok.graph, 0).startsWith('أيوه، بنعمل ورش للمبتدئين.'), said(ok.graph, 0));
  assertEquals(ok.db.rows('ar_states')[0].flags.handed, false);
  const r2 = await ok.say('وبتعملوا ورش خزف كمان؟'); assertEquals(r2.code, 'model');
  const third = await ok.say('وبتعملوا ورش نجارة؟'); assertEquals([third.what, third.code], ['handoff', 'not_understood']); assertEquals(ok.calls.length, 2);
  const no = run('ESCALATE'); const x = await no.say('بتعملوا ورش رسم للاطفال؟'); assertEquals([x.what, x.code], ['handoff', 'not_understood']);
  assertEquals(no.db.rows('ar_runs').at(-1).meta.model, 1, 'a refused answer is a call of the day');
  const adr = run('تمام'); await adr.say('ممكن حد يعدي ياخد حاجة من شارع النصر عمارة بجد؟'); assertEquals(adr.calls.length, 0);
});

Deno.test('the scope: handed to a person means quiet till the team answers after it — an older answer of theirs does not open it', async () => {
  const s4 = setup4([ORDERS[0]]);
  await s4.db.from('cs_messages').insert({ conversation_id: CONV, kind: 'out', text: 'أهلًا بيك', created_at: '2026-12-04T09:30:00.000Z' });
  const r = await arInbound(s4.deps as any, { conversationId: CONV, channel: 'wa1', text: 'ادفع ازاي' }); assertEquals(r.code, 'human_only');
  const next = await arInbound(s4.deps as any, { conversationId: CONV, channel: 'wa1', text: 'النجفة المكرمية بكام' }); assertEquals([next.what, next.code], ['hold', 'handed']); assertEquals(s4.graph.length, 1);
});

// a row that already hands him to a person keeps the line the page wrote
Deno.test('the scope: «بعد الرد: بشري» is said as it is written, not replaced by the acknowledgement', async () => {
  const s4 = setup4([ORDERS[0]]);
  await s4.db.from('ar_items').insert({ id: '00000000-0000-4000-8000-0000000000e9', aud: 'customers', kind: 'reply', name: 'محدش رد عليا', active: true, spec: { el: '', d: null, modes: [], keys: ['محدش رد عليا'], keysEn: [], after: { act: 'human' }, text: 'حاضر، حد من الفريق هيكلمك.' } });
  const r = await arInbound(s4.deps as any, { conversationId: CONV, channel: 'wa1', text: 'محدش رد عليا' });
  assertEquals(r.what, 'reply'); assert(said(s4.graph, 0).startsWith('حاضر، حد من الفريق هيكلمك.'), said(s4.graph, 0)); assertEquals(s4.db.rows('ar_states')[0].flags.handed, true);
});

// Safwat 6 Dec («عايز اشغله علي المبتكرين بس الاول يبقي من واتس المبتكرين» — decision 24): `liveFor` turns the engine on for the
// makers only, the master switch still off
Deno.test('liveFor makers: a maker on the makers\' QR number gets the welcome (a queued row for the bridge), and a customer\'s message stays logged-only', async () => {
  const V = '00000000-0000-4000-8000-0000000000b1'; const MCONV = '00000000-0000-4000-8000-0000000000d7'; const MW = '00000000-0000-4000-8000-0000000000e7';
  const graph: any[] = [];
  const db = fakeDb({
    settings: [{ section: 'ar', data: { ...AR(false), liveFor: ['makers'] } }, { section: 'cs', data: { auto: { daily: { wa1: 250, wa2: 150 } } } }],
    cs_channels: [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: 'meta', status: 'connected' }, { id: 'wa2', name: 'واتساب المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected' }],
    vendors: [{ id: V, name: 'ورشة النول', phone: '01099900011' }],
    cs_customers: [{ id: CUST, phone: '01012345678', name: 'نهى عبد الرحمن', consent: true, auto_consent: true, created_from: 'orders' }],
    cs_conversations: [{ id: MCONV, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V, external_id: '201099900011', status: 'مستنية ردنا', last_in_at: NOW },
      { id: CONV, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CUST, external_id: '01012345678', status: 'جديدة', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f7', conversation_id: MCONV, kind: 'in', text: 'السلام عليكم', created_at: NOW }],
    notif_ext_out: [],
    ar_items: [
      { id: MW, aud: 'makers', kind: 'reply', name: 'رد ترحيبي', active: true, spec: { keys: ['السلام عليكم'], keysEn: ['hello'], text: 'أهلًا {المبتكر} 👋 أقدر أساعدك في إيه؟', textEn: 'Welcome', first: true, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } },
      { id: W, aud: 'customers', kind: 'reply', name: 'رد ترحيبي', active: true, spec: { keys: ['صباح الخير'], keysEn: [], text: 'أهلًا يا {الاسم} 👋', textEn: 'Welcome', first: true, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } },
    ],
  }, { rpc: { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 'wa-token-1', waba_id: '1', phone_id: '555' }) : null) } });
  const fetchFn = async (url: string, init: RequestInit = {}) => { graph.push({ url, body: init.body }); return new Response('{}', { status: 404 }); };
  const deps = { env: {}, db, now: () => NOW, fetch: fetchFn as unknown as typeof fetch };
  const m = await arInbound(deps as any, { conversationId: MCONV, channel: 'wa2', text: 'السلام عليكم' });
  assertEquals([m.what, m.result, m.code], ['reply', 'queued', null]);
  const auto = db.rows('cs_messages').filter((x: any) => x.kind === 'auto');
  assertEquals(auto.length, 1); assertEquals([auto[0].conversation_id, auto[0].delivery, auto[0].text], [MCONV, 'queued', 'أهلًا ورشة النول 👋 أقدر أساعدك في إيه؟']);
  assertEquals(db.rows('ar_states').map((x: any) => x.conversation_id), [MCONV]);
  // the customers: the master switch is off — logged, nothing sent, no state
  const c = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'صباح الخير' });
  assertEquals([c.what, c.result, c.code], ['reply', 'skipped', 'off']);
  assertEquals(db.rows('cs_messages').filter((x: any) => x.kind === 'auto').length, 1); assertEquals(db.rows('ar_states').length, 1); assertEquals(graph.length, 0);
  // a list that names nobody known, or is no list: off for everybody
  for (const bad of [['vendors'], 'makers', null]) {
    await db.from('settings').update({ data: { ...AR(false), liveFor: bad } }).eq('section', 'ar');
    const x = await arInbound(deps as any, { conversationId: MCONV, channel: 'wa2', text: 'السلام عليكم' }); assertEquals([x.result, x.code], ['skipped', 'off']);
  }
});

// ---------------------------------------------------------------- phase 4 (4b): the makers' own (decisions 25–28)
const MV = '00000000-0000-4000-8000-0000000000b2'; const OTHER = '00000000-0000-4000-8000-0000000000b3'; const MC = '00000000-0000-4000-8000-0000000000d8';
const MK = (id: string, name: string, el: string, d: string, keys: string[], text: string, extra: Record<string, unknown> = {}) =>
  ({ id, aud: 'makers', kind: 'ask', name, active: true, spec: { el, d, modes: [], keys, keysEn: [], after: {}, text, choices: [], ...extra } });
function setupMaker(more: Record<string, any[]> = {}) {
  const db = fakeDb({
    settings: [{ section: 'ar', data: { ...AR(false), liveFor: ['makers'] } }, { section: 'cs', data: { auto: { daily: { wa2: 150 } } } }, { section: 'payments', data: { payout: { days: [1, 16] } } }],
    cs_channels: [{ id: 'wa2', name: 'واتساب المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected' }],
    vendors: [{ id: MV, name: 'ورشة النول', lead_days: 7, phone: '01099900011' }, { id: OTHER, name: 'غيره', lead_days: 7 }],
    cs_conversations: [{ id: MC, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: MV, external_id: '201099900011', status: 'مستنية ردنا', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f8', conversation_id: MC, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' }],
    notif_ext_out: [],
    orders: [
      { id: 500, number: '183870', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', confirm_at: '2026-12-02', placed_at: '2026-12-01T10:00:00.000Z', deleted_at: null, archived_at: null },
      { id: 501, number: '183880', status: 'جاري التنفيذ', confirm: 'مؤكد بدون عربون', confirm_at: '2026-11-10', placed_at: '2026-11-09T10:00:00.000Z', deleted_at: null, archived_at: null },
      { id: 502, number: '183890', status: 'جاري التنفيذ', confirm: 'غير مؤكد', confirm_at: null, placed_at: '2026-12-05T10:00:00.000Z', deleted_at: null, archived_at: null },
      { id: 503, number: '150001', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', confirm_at: '2026-07-01', placed_at: '2026-07-01T10:00:00.000Z', deleted_at: null, archived_at: null }, // legacy
    ],
    sub_orders: [{ id: 1, order_id: 500, vendor_id: MV, woo_order_id: 183871, woo_status: 'processing' }, { id: 2, order_id: 501, vendor_id: MV, woo_order_id: 183881, woo_status: 'processing' }],
    order_items: [
      { id: 10, order_id: 500, sub_order_id: 1, vendor_id: MV, product_id: null, name: 'كرسي هزاز', qty: 1, total: 3000, status: 'مؤكد', expected_at: null, removed: false },
      { id: 11, order_id: 501, sub_order_id: 2, vendor_id: MV, product_id: null, name: 'سجادة', qty: 1, total: 900, status: 'قيد التنفيذ', expected_at: '2026-11-12', removed: false },
      { id: 12, order_id: 502, sub_order_id: null, vendor_id: MV, product_id: null, name: 'مخدة', qty: 1, total: 200, status: '', expected_at: null, removed: false },
      { id: 13, order_id: 503, sub_order_id: null, vendor_id: MV, product_id: null, name: 'قديم', qty: 1, total: 200, status: '', expected_at: null, removed: false },
      { id: 14, order_id: 500, sub_order_id: null, vendor_id: OTHER, product_id: null, name: 'مش بتاعه', qty: 1, total: 100, status: '', expected_at: null, removed: false },
    ],
    product_lead_days: [],
    dokan_balances: [{ vendor_id: MV, woo_vendor_id: 11, balance: 5000 }],
    acc_vendor_moves: [{ id: 1, vendor_id: MV, direction: 'withdraw', kind: 'عربون', amount: 1000, on_date: '2026-12-03', voided_at: null, settled_by: null },
      { id: 2, vendor_id: MV, direction: 'withdraw', kind: 'مواصلات', amount: 150, on_date: '2026-12-06', voided_at: null, settled_by: null },
      { id: 3, vendor_id: OTHER, direction: 'withdraw', kind: 'عربون', amount: 9999, on_date: '2026-12-06', voided_at: null, settled_by: null }],
    acc_vendor_settlements: [{ id: 1, vendor_id: MV, withdraw_id: 501, cash: 1400, carry_out: 100 }],
    dokan_withdrawals: [{ id: 701, woo_vendor_id: 11, vendor_id: MV, amount: 2000, status: 'pending', requested_at: '2026-12-01T13:00:00' }],
    bosta_pickups: more.bosta_pickups ?? [],
    products: [{ id: 801, vendor_id: MV, sku: 'IBTNOL001', name: 'كرسي هزاز خيزران', lang: 'ar', status: 'publish', price: '3200.00', stock_status: 'instock', manage_stock: true, stock_quantity: 2, attrs: {}, permalink: 'https://ibtekr.club/ar/product/x/', translation_ids: {} },
      { id: 802, vendor_id: OTHER, sku: 'IBTOTH001', name: 'نجفة نحاس', lang: 'ar', status: 'publish', price: '9000.00', stock_status: 'instock', manage_stock: false, attrs: {}, permalink: 'https://ibtekr.club/ar/product/y/', translation_ids: {} }],
    inv_lots: [{ id: 'l1', vendor_id: MV, name: 'كرسي هزاز', status: 'مفقود', since: '2026-12-04', created_at: '2026-12-04T10:00:00Z' }],
    tickets: [{ id: 12, vendor_id: MV, type: 'vendor', status: 'open', created_at: '2026-12-05T10:00:00Z', created_by: '00000000-0000-4000-8000-00000000aaaa' }],
    ar_items: [
      MK('00000000-0000-4000-8000-0000000000c1', 'الأوردرات الجديدة', 'subs', 'status', ['اوردر جديد'], 'عندك {الجديد} أوردر فرعي جديد: {أرقام_الأوردرات}.', { choices: [{ label: 'المتأخر', to: 'ask:subs:delay' }] }),
      MK('00000000-0000-4000-8000-0000000000c2', 'الأوردرات المتأخرة', 'subs', 'delay', ['متاخر'], 'عندك {المتأخر} أوردر فرعي متأخر: {أرقام_المتأخر}.'),
      MK('00000000-0000-4000-8000-0000000000c3', 'البيك أب الجاي', 'subs', 'shipping', ['البيك اب'], 'البيك أب الجاي {ميعاد_البيك_أب}.'),
      MK('00000000-0000-4000-8000-0000000000c4', 'الرصيد', 'accounts', 'balance', ['رصيدي'], 'رصيدك دلوقتي {الرصيد}.'),
      MK('00000000-0000-4000-8000-0000000000c5', 'حالة طلب السحب', 'accounts', 'withdraw', ['طلب السحب'], 'آخر طلب سحب: {مبلغ_الطلب} — {حالة_الطلب} (اتعمل يوم {تاريخ_الطلب}).'),
      MK('00000000-0000-4000-8000-0000000000c6', 'ميعاد التحويل', 'accounts', 'transfer', ['امتي التحويل'], 'التحويل بيتم {ميعاد_التحويل} على حسابك البنكي.'),
      MK('00000000-0000-4000-8000-0000000000c7', 'حركات حسابي', 'accounts', 'moves', ['حركات حسابي'], '{الفترة}: اتسجّل على حسابك {الحركات} — عرابين {العرابين} · مواصلات {المواصلات}.'),
      MK('00000000-0000-4000-8000-0000000000c8', 'قطعة مفقودة', 'inventory', 'lost', ['مفقود'], 'عندك {المفقودات} اتعلّمت مفقودة ({الفترة}): {المنتجات}.'),
      MK('00000000-0000-4000-8000-0000000000ca', 'سعر منتجي', 'products', 'details', ['منتجي بكام'], 'سعر {منتج_المبتكر} على الموقع {القيمة}.', { modes: ['price'] }),
      MK('00000000-0000-4000-8000-0000000000cb', 'كمية منتجي', 'products', 'stock', ['منتجي متاح'], '{منتج_المبتكر} على الموقع: {القيمة}.'),
      MK('00000000-0000-4000-8000-0000000000c9', 'حالة طلبي', 'tickets', 'status', ['حاله طلبي'], 'طلبك {رقم_الطلب} حالته «{حالة_الطلب_الفريق}».'),
    ],
  }, { rpc: {} });
  const deps = { env: {}, db, now: () => NOW, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch };
  const sent = () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto').map((m: any) => String(m.text));
  return { db, deps, sent };
}
const ask = (deps: any, text: string) => arInbound(deps, { conversationId: MC, channel: 'wa2', text });

Deno.test('4b: his new sub-orders (confirmed, not told yet), his late ones, his net balance, his last request and the payout day — his own rows only', async () => {
  const { deps, sent } = setupMaker();
  assertEquals((await ask(deps, 'في اوردر جديد؟')).result, 'queued');
  assertEquals(sent()[0], 'عندك 1 أوردر فرعي جديد: #183871.\n\n1) المتأخر', 'not the unconfirmed one, not the imported old one, not another maker\'s line');
  await ask(deps, '1'); assertEquals(sent()[1], 'عندك 1 أوردر فرعي متأخر: #183881.', 'notified 12 Nov on 7 making days');
  await ask(deps, 'رصيدي كام'); assertEquals(sent()[2], 'رصيدك دلوقتي 3,750 ج.م ليك.', 'Dokan 5,000 − 1,000 − 150 − the carry 100');
  await ask(deps, 'طلب السحب وصل فين'); assertEquals(sent()[3], 'آخر طلب سحب: 2,000 ج.م — طلب جديد — مستني الموافقة (اتعمل يوم ١ ديسمبر).');
  await ask(deps, 'امتي التحويل'); assertEquals(sent()[4], 'التحويل بيتم يوم ١٦ ديسمبر على حسابك البنكي.');
});

Deno.test('4b: a period asked when not said («النهارده · الشهر ده · آخر أسبوعين»), then answered; nothing to list = its plain line, never «0 …: .»', async () => {
  const { db, deps, sent } = setupMaker();
  const c = await ask(deps, 'حركات حسابي'); assertEquals(c.code, 'choose_period'); assert(sent()[0].includes('1) النهارده') && sent()[0].includes('3) آخر أسبوعين'), sent()[0]);
  const m = await ask(deps, '2'); assertEquals([m.what, m.result], ['ask', 'queued']);
  assertEquals(sent()[1], 'الشهر ده: اتسجّل على حسابك حركتين — عرابين 1,000 ج.م · مواصلات 150 ج.م.');
  await ask(deps, 'المفقود النهارده'); assertEquals(sent()[2], 'مفيش قطع اتعلّمت مفقودة ليك النهارده 👌');
  await ask(deps, 'المفقود الشهر ده'); assertEquals(sent()[3], 'عندك قطعة واحدة اتعلّمت مفقودة (الشهر ده): كرسي هزاز.');
  const p = await ask(deps, 'البيك اب امتى'); assertEquals(p.code, 'nothing'); assertEquals(sent()[4], 'مفيش بيك أب متحدد ليك لسه — هنبلغك أول ما يتحدد.');
  // a request the team opened about him is never his «طلبي» → the team (no_data)
  const t = await ask(deps, 'حاله طلبي'); assertEquals(t.code, 'no_data');
  assertEquals(db.rows('ar_runs').filter((r: any) => r.code === 'no_data').length, 1);
});

Deno.test('4b: the next pickup — today or later, not a failed one — its day and slot', async () => {
  const { deps, sent } = setupMaker({ bosta_pickups: [{ id: 1, vendor_id: MV, scheduled_date: '2026-12-01', slot: '10:00 to 13:00', state: 'sent' },
    { id: 2, vendor_id: MV, scheduled_date: '2026-12-08', slot: '10:00 to 13:00', state: 'failed' }, { id: 3, vendor_id: MV, scheduled_date: '2026-12-09', slot: '13:00 to 16:00', state: 'sent' }] });
  await ask(deps, 'البيك اب'); assertEquals(sent()[0], 'البيك أب الجاي الأربعاء، ٩ ديسمبر، من 1 الضهر لـ 4 العصر.');
});

Deno.test('4b: his own published product — its price, then its stock; another maker\'s product is never his (asked for its name)', async () => {
  const { deps, sent } = setupMaker();
  await ask(deps, 'منتجي بكام الكرسي الهزاز'); assertEquals(sent()[0], 'سعر كرسي هزاز خيزران على الموقع 3,200 ج.م.');
  await ask(deps, 'منتجي متاح'); assertEquals(sent()[1], 'كرسي هزاز خيزران على الموقع: متاح، وفاضل منه 2.', 'the product talked about');
  const { deps: d2, sent: s2 } = setupMaker();
  const o = await ask(d2, 'منتجي بكام النجفة النحاس'); assertEquals(o.code, 'need_product'); assert(s2()[0].includes('ابعتلي اسم المنتج'), s2()[0]);
});
