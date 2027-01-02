// deno-lint-ignore-file no-explicit-any
// «الرد الآلي» with the customers as they really write (docs/superpowers/plans/2026-12-23-autoreply-customers.md stage 1): makers and members on the
// customers' number, the texts that went out with holes, the site's button, a message with no words, and the request a reply promises.
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { trimAll } from '../_shared/ar-answer.js';
import { fakeDb, unsign } from '../_test/fakes.ts';
import SEED from '../../../tools/autoreply-proto/seed.mjs';

const CUST = '00000000-0000-4000-8000-0000000000c1'; const CONV = '00000000-0000-4000-8000-0000000000d1'; const SITE = 'a2940000-0000-4000-8000-000000000001';
const NOW = '2026-12-06T10:00:00.000Z'; // noon in Cairo
const P = { id: 9002, sku: 'IBTANTCH010', name: 'Butterfly Quran', lang: 'en', status: 'publish', price: '1500.00', stock_status: 'instock', manage_stock: false, attrs: { size: ['40 × 60 cm'], colors: [], material: ['Wood'] },
  permalink: 'https://ibtekr.club/product/butterfly-quran/', translation_ids: {} };
const TEXT = 'أهلًا بحضرتك 👋 ده «{المنتج}»\nالسعر: {السعر}\nالمقاسات: {المقاسات}\nالألوان: {الألوان}\nالخامة: {الخامة}\n\nتحب تعرف حاجة تانية عنه؟ اكتبلي هنا 🙏';
const O = (id: number, status = 'جاري التنفيذ') => ({ id, number: String(id), status, status_custom: null, confirm: 'غير مؤكد', confirm_at: null, deposit: 0, total: 1000, placed_at: '2026-12-01T10:00:00.000Z', archived: false });
function setup(o: { orders?: any[]; name?: string; ext?: string; vendors?: any[]; profiles?: any[]; live?: boolean } = {}) {
  const orders = o.orders ?? []; const graph: string[] = [];
  const db = fakeDb({
    settings: [{ section: 'ar', data: { live: o.live ?? true, from: '09:00', to: '22:00', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [], unk: { text: 'الفريق هيتواصل معاك', to: { customers: ['cs', 'all'] } } } }, { section: 'cs', data: { auto: { daily: { wa1: 250 } } } }],
    cs_channels: [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: 'meta', status: 'connected' }],
    cs_customers: [{ id: CUST, phone: '01012345678', name: o.name ?? 'نهى عبد الرحمن', consent: true, auto_consent: true }],
    cs_conversations: [{ id: CONV, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CUST, external_id: o.ext ?? '01012345678', status: 'جديدة', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f1', conversation_id: CONV, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' }],
    vendors: o.vendors ?? [], profiles: o.profiles ?? [], products: [P], roles: [{ id: 'cs', name: 'خدمة العملاء' }], tickets: [], ticket_events: [], ar_approvals: [], shipping_companies: [], order_tracking: [],
    orders: orders.map((x) => ({ ...x, customer_phone: '01012345678', payment_title: 'الدفع نقدًا عند الاستلام' })),
    order_items: orders.map((x, i) => ({ id: i + 1, order_id: x.id, name: 'كرسي خيزران', qty: 1, status: 'قيد التنفيذ', removed: false })),
    ar_items: [...(SEED as any).items.filter((x: any) => x.aud === 'customers'),
      { id: SITE, aud: 'customers', kind: 'ask', name: 'بيانات منتج من الموقع', active: true, spec: { el: 'products', d: 'details', modes: [], keys: ['تفاصيل المنتج'], keysEn: [], after: {}, text: TEXT, choices: [] } }],
  }, { rpc: { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 't', waba_id: '1', phone_id: '5' }) : null), ar_customer_orders: () => orders } });
  const fetchFn = async (url: string, init: RequestInit = {}) => { if (url.startsWith('https://graph.facebook.com/')) { graph.push(String(unsign(JSON.parse(String(init.body))).text.body)); return new Response('{"messages":[{"id":"w' + graph.length + '"}]}', { status: 200, headers: { 'content-type': 'application/json' } }); } return new Response('{}', { status: 404 }); };
  const deps = { env: {}, db, now: () => NOW, fetch: fetchFn as unknown as typeof fetch };
  return { db, graph, say: (text: string) => arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text }) };
}
const HOLE = /\{|«\s*»|\(\s*\)|:\s*[.،]|يا\s*[🙏👋👌—.]|\s[.،]/u;

Deno.test('decision 1: a maker or a member writing on the customers\' number is never answered — by the main or the other number; an archived maker is a customer', async () => {
  const V = { id: 'v1', phone: null, alt_phone: '+20 101 234 5678', archived_at: null };
  for (const o of [{ vendors: [V] }, { vendors: [{ ...V, phone: '01012345678', alt_phone: null }] }, { profiles: [{ id: 'p1', phone: '01012345678', status: 'active' }] }, { vendors: [V], live: false }]) {
    const s = setup(o); const r = await s.say('صباح الخير'); assertEquals([r.what, r.result, r.code], ['hold', 'skipped', 'not_customer']); assertEquals(s.graph.length, 0); assertEquals(s.db.rows('ar_states').length, 0);
  }
  for (const o of [{ vendors: [{ ...V, archived_at: NOW }] }, { profiles: [{ id: 'p1', phone: '01012345678', status: 'inactive' }] }, { vendors: [{ id: 'v2', phone: '01099999999', alt_phone: null, archived_at: null }] }]) {
    const s = setup(o); assertEquals((await s.say('صباح الخير')).result, 'sent');
  }
});

Deno.test('decision 2: every reply and request of the customers goes out with no hole — with no order, one, or several; in Arabic and English', () => {
  const L = (SEED as any).items.filter((x: any) => x.aud === 'customers' && x.kind !== 'ask' && !x.spec.gen); assert(L.length > 25);
  for (const vars of [{}, { 'الاسم': 'نهى' }, { 'الاسم': 'نهى', 'رقم_الأوردر': '#183870', 'المنتجات': 'كرسي خيزران', 'المنتج': 'كرسي خيزران', 'طريقة_الدفع': 'كاش', 'رقم_الطلب': 'TKT-0004', 'حالة_الطلب': 'مفتوح' }]) {
    for (const x of L) for (const [t, en] of [[x.spec.text, false], [x.spec.textEn, true]] as [string, boolean][]) {
      if (!t) continue; const s = trimAll(t, vars, en); assert(s.length > 8, x.name + ': ' + s); assert(!HOLE.test(s), x.name + ': ' + s);
    }
  }
  const f = (n: string, v = {}) => trimAll(L.find((x: any) => x.name === n).spec.text, v);
  assertEquals(f('إلغاء منتجات مبتكر من أوردري', { 'الاسم': 'نهى' }), 'ماشي يا نهى — هتلغي منتجات المبتكر دي من أوردرك. قولّي السبب وهبعته للفريق يراجعه.');
  assertEquals(f('تغيير طريقة الدفع', { 'الاسم': 'نهى' }), 'تمام يا نهى — عايز تغيّرها لإيه؟ والفريق هيأكدلك.');
  assertEquals(f('صور حقيقية'), 'أكيد 🙏 هطلب من الفريق صور حقيقية للمنتج ويبعتوهالك هنا.');
  assertEquals(trimAll('سعر {المنتج} {السعر}.', { 'المنتج': 'كرسي', 'السعر': '5 ج.م' }), 'سعر كرسي 5 ج.م.', 'nothing missing = the text as written');
});

Deno.test('decision 2: a request about his order names it; several open orders = asked which, then the text about that one, and the order\'s number goes with the request', async () => {
  const a = setup({ orders: [O(183870)] }); await a.say('عايز اعدل الاوردر'); assertMatch(a.graph[0], /أوردرك #183870؟/);
  const s = setup({ orders: [O(183870), O(183912)] });
  const c = await s.say('عايز اعدل الاوردر'); assertEquals([c.what, c.code], ['req', 'choose_order']); assertMatch(s.graph[0], /1\) #183870\n2\) #183912/);
  await s.say('2'); assertMatch(s.graph[1], /أوردرك #183912؟/);
  await s.say('عايزة لون اخضر بدل الابيض'); await s.say('تأكيد');
  const ap = s.db.rows('ar_approvals'); assertEquals(ap.length, 1); assertEquals(ap[0].answers.details, 'أوردر #183912 — عايزة لون اخضر بدل الابيض');
  // a stranger's made-up name is not a name
  const n = setup({ name: 'عميل واتساب' }); await n.say('الغي الاوردر'); assertMatch(n.graph[0], /^ماشي — قولّي السبب/);
});

Deno.test('decision 3: the site\'s button — the product\'s facts, what the site doesn\'t say left out; a question beside the link keeps its own answer; a link of no product = the team', async () => {
  const B = 'مرحباً Ibtekr club، أود الاستفسار عن هذا المنتج: Butterfly Quran https://ibtekr.club/product/butterfly-quran/';
  const s = setup(); const r = await s.say(B); assertEquals([r.what, r.result], ['ask', 'sent']); assertEquals(s.db.rows('ar_runs')[0].item_id, SITE);
  assertEquals(s.graph[0], 'أهلًا بحضرتك 👋 ده «Butterfly Quran»\nالسعر: 1,500 ج.م\nالمقاسات: 40 × 60 cm\nالخامة: Wood\n\nتحب تعرف حاجة تانية عنه؟ اكتبلي هنا 🙏');
  await s.say('طب والمقاس؟'); assertMatch(s.graph[1], /مقاسات Butterfly Quran/);
  const l = setup(); await l.say('https://ibtekr.club/product/butterfly-quran/'); assertMatch(l.graph[0], /ده «Butterfly Quran»/);
  const q = setup(); await q.say('بكام ده https://ibtekr.club/product/butterfly-quran/'); assertMatch(q.graph[0], /^سعر Butterfly Quran 1,500/);
  const g = setup(); const z = await g.say('أود الاستفسار عن هذا المنتج: X https://ibtekr.club/product/gone/'); assertEquals([z.what, z.code], ['ask', 'no_data']); assertEquals(g.graph[0], 'الفريق هيتواصل معاك');
});

Deno.test('decision 4: a message with no words — the team told with one line, once; the words after it still answered; an emoji = nothing', async () => {
  const s = setup(); const a = await s.say('[صورة]'); assertEquals([a.what, a.code, a.result], ['handoff', 'file', 'sent']); assertMatch(s.graph[0], /^وصلتنا رسالتك 🙏/);
  for (const t of ['[رسالة صوتية]', '[فويس]', '؟؟', 'https://www.facebook.com/share/1/']) { const r = await s.say(t); assertEquals([r.what, r.code, r.result], ['hold', 'file', 'skipped'], t); }
  const e = await s.say('👍'); assertEquals([e.what, e.code], ['hold', 'no_words']); assertEquals((await s.say('[ستيكر]')).code, 'no_words'); assertEquals(s.graph.length, 1);
  await s.say('بكام ده'); assertMatch(s.graph[1], /ابعتلي اسم المنتج/);
  assertEquals((await s.say('[صورة]')).code, 'file'); await s.say('Butterfly Quran'); assertMatch(s.graph[2], /Butterfly Quran.*1,500/, 'the product\'s name is still waited for');
});

Deno.test('decision 5: a reply that says the team was told opens its request — once a day for the same reply', async () => {
  const s = setup({ orders: [O(183870)] }); const r = await s.say('حولت العربون على رقم 01055555555'); assertEquals([r.what, r.result], ['reply', 'sent']); assertMatch(s.graph[0], /أوردرك #183870/);
  const t = s.db.rows('tickets'); assertEquals(t.length, 1); assertEquals([t[0].assignee_role, t[0].cs_conversation_id, t[0].type], ['خدمة العملاء', CONV, 'internal']);
  assertMatch(t[0].description, /أوردر #183870/); assert(!/01055555555/.test(t[0].description));
  await s.say('حولت'); assertEquals(s.db.rows('tickets').length, 1);
});

Deno.test('decision 6: what he writes after a request\'s question is its details, whatever words it has — a question or another request said first is that', async () => {
  const s = setup(); await s.say('الاوردر فيه مشكلة'); const r = await s.say('المقاس مش مظبوط واللون مختلف'); assertEquals([r.what, r.code], ['req', 'confirm']); assertMatch(s.graph[1], /«المقاس مش مظبوط واللون مختلف»/);
  const q = setup(); await q.say('الاوردر فيه مشكلة'); assertEquals((await q.say('بكام الكرسي')).what, 'ask');
  const c = setup(); await c.say('الاوردر فيه مشكلة'); const o = await c.say('الغي الاوردر'); assertEquals([o.what, o.code], ['req', 'asked']);
});
