// deno-lint-ignore-file no-explicit-any
// «معلومات إبتكر» with the runner (docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 7–12): the shipping of a governorate, how long a product
// takes, what is on sale, an inquiry about an order he doesn't have, a complaint, a choice that is a request.
import { assert, assertEquals, assertMatch, assertNotMatch } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { fakeDb, unsign } from '../_test/fakes.ts';
import SEED from '../../../tools/autoreply-proto/seed.mjs';
import { customersAfter } from '../../../tests/functions/ar-info.mjs';

const CUST = '00000000-0000-4000-8000-0000000000c1'; const CONV = '00000000-0000-4000-8000-0000000000d1'; const NOW = '2026-12-06T10:00:00.000Z';
const P = { id: 9002, sku: 'IBTANTCH010', name: 'Butterfly Quran', lang: 'en', status: 'publish', price: '1500.00', regular_price: 2000, sale_price: 1500, vendor_id: 'v9', stock_status: 'instock', attrs: {}, permalink: 'https://ibtekr.club/product/butterfly-quran/', translation_ids: {} };
const O = (id: number) => ({ id, number: String(id), status: 'جاري التنفيذ', status_custom: null, confirm: 'غير مؤكد', confirm_at: null, deposit: 0, total: 1000, placed_at: '2026-12-01T10:00:00.000Z', archived: false });
function setup(o: { orders?: any[]; rpc?: any; track?: any[]; talk?: number } = {}) { // talk: a member answered him that many hours ago
  const orders = o.orders ?? []; const graph: string[] = [];
  const db = fakeDb({
    settings: [{ section: 'ar', data: { live: true, from: '09:00', to: '22:00', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [], unk: { text: 'الفريق هيتواصل معاك', to: { customers: ['cs', 'all'] } } } }, { section: 'cs', data: {} }, { section: 'makers', data: { delay: { lead: 7 } } },
      { section: 'notif_eta', data: { mode: 'date', ship: 3, span: 5, off: [5], text: 'من 10 لـ 15 يوم عمل' } }],
    cs_channels: [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: 'meta', status: 'connected' }],
    cs_customers: [{ id: CUST, phone: '01012345678', name: 'نهى عبد الرحمن', consent: true, auto_consent: true }],
    cs_conversations: [{ id: CONV, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CUST, external_id: '01012345678', status: 'جديدة', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000000f1', conversation_id: CONV, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' },
      ...(o.talk ? [{ id: '00000000-0000-4000-8000-0000000000f2', conversation_id: CONV, kind: 'out', text: 'تحت أمرك', delivery: 'sent', meta: {}, created_at: new Date(Date.parse(NOW) - o.talk * 3600_000).toISOString() }] : [])],
    vendors: [{ id: 'v9', name: 'X', phone: null, alt_phone: null, archived_at: NOW, lead_days: 12 }], profiles: [], products: [P], product_lead_days: [], roles: [{ id: 'cs', name: 'خدمة العملاء' }, { id: 'vendors_followup', name: 'متابعة المبتكرين' }], tickets: [], ticket_events: [], ar_approvals: [], shipping_companies: [{ id: 'bosta', name: 'بوسطة', track_url: 'https://bosta.co/t?n={tracking}' }, { id: 'maker', name: 'مندوب المبتكر', track_url: null }], order_tracking: o.track ?? [],
    orders: orders.map((x) => ({ ...x, customer_phone: '01012345678' })), order_items: orders.map((x, i) => ({ id: i + 1, order_id: x.id, vendor_id: 'v9', name: 'كرسي خيزران', qty: 1, status: 'قيد التنفيذ', removed: false })),
    ar_items: [...customersAfter((SEED as any).items), { id: '5922d1e1-4189-438e-a301-3f7c2a7e8c53', aud: 'customers', kind: 'ask', name: 'حالة الشحن', active: true, spec: { el: 'orders', d: 'ship', modes: [], keys: ['حاله الشحن'], keysEn: [], after: {}, choices: [],
      text: 'أوردرك {رقم_الأوردر} مع {شركة_الشحن}: {حالة_الشحن} 🚚 رقم التتبع {رقم_التتبع} — تقدر تتابعه من هنا: {لينك_التتبع}' } }],
  }, { rpc: { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 't', waba_id: '1', phone_id: '5' }) : null), ar_customer_orders: () => orders,
    ar_ship_cost: ({ p_state }: any) => (({ 'EG-02': 160, 'EG-07': 166 }) as any)[p_state] ?? null, ar_sale_count: () => 2493, ...(o.rpc ?? {}) } });
  const fetchFn = async (url: string, init: RequestInit = {}) => { if (url.startsWith('https://graph.facebook.com/')) { graph.push(String(unsign(JSON.parse(String(init.body))).text.body)); return new Response('{"messages":[{"id":"w' + graph.length + '"}]}', { status: 200 }); } return new Response('{}', { status: 404 }); };
  const deps = { env: {}, db, now: () => NOW, fetch: fetchFn as unknown as typeof fetch };
  return { db, graph, say: (text: string) => arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text }) };
}
const HOLE = /\{|«\s*»|\(\s*\)|:\s*[.،]|undefined|null|NaN/;

Deno.test('shipping: the governorate he names — else asked once, the next message is it; one nobody ordered from = no price made up', async () => {
  const a = setup(); await a.say('الشحن بكام لاسكندرية؟'); assertMatch(a.graph[0], /الشحن لمحافظة الإسكندرية: 160 ج\.م \(وبيزيد/);
  const b = setup(); assertEquals((await b.say('الشحن بكام؟')).code, 'need_gov'); assertMatch(b.graph[0], /^الشحن لأي محافظة؟/); await b.say('طنطا'); assertMatch(b.graph[1], /محافظة الغربية: 166 ج\.م/);
  const c = setup(); await c.say('الشحن بكام؟'); await c.say('الوادي الجديد'); assertMatch(c.graph[1], /بنشحن لكل محافظات مصر/); assertNotMatch(c.graph[1], /محافظة|\d+ ج/); assert(!HOLE.test(c.graph[1]), c.graph[1]);
  const d = setup(); await d.say('الشحن بكام؟'); await d.say('مش عارفة والله'); assertEquals(d.graph.length, 2); assert(!HOLE.test(d.graph[1]), d.graph[1]);
  const e = setup(); await e.say('how much is shipping to Alexandria'); assertMatch(e.graph[0], /Shipping to Alexandria: EGP 160/);
});

Deno.test('an inquiry about an order he doesn\'t have falls on the general reply — time, cost and payment; with an order it is still the order\'s', async () => {
  const a = setup(); const r = await a.say('هيوصل امتى؟'); assertEquals([r.what, r.result], ['reply', 'sent']); assertEquals(a.graph[0].split('\n')[0], 'المنتج بيوصلك في خلال من 10 لـ 15 يوم عمل من تأكيد الأوردر (تصنيع وتوصيل) 🙏 وأول ما يخرج هنبلّغك هنا.');
  const b = setup(); await b.say('الشحن'); assertMatch(b.graph[0], /^الشحن لأي محافظة؟/);
  const c = setup(); await c.say('انستاباي؟'); assertMatch(c.graph[0], /بالكارت أو محفظة الموبايل/); assertNotMatch(c.graph[0], /\d{6,}/);
  const d = setup({ orders: [O(183870)] }); await d.say('اخبار الاوردر ايه'); assertEquals(d.graph[0].split('\n')[0], 'أوردرك #183870 حالته «جاري التنفيذ»'); // no confirmation day yet: said without it
});

Deno.test('decision 12: «هيوصل امتى» of an order on its way = its shipment — Bosta with the number and link, the maker\'s courier without; not out yet = the ship day, never a general one', async () => {
  const at = (t: any) => setup({ orders: [{ ...O(183870), confirm: 'مؤكد', confirm_at: '2026-12-05T10:00:00.000Z' }], track: [{ order_id: 183870, vendor_id: null, stage_at: NOW, started_at: NOW, ...t }] });
  const b = at({ company: 'bosta', tracking: '123456', stage: 'out' }); await b.say('هيوصل امتى؟'); assertMatch(b.graph[0], /مع بوسطة: خرجت للتوصيل 🚚 رقم التتبع 123456 — تقدر تتابعه من هنا: https:\/\/bosta\.co\/t\?n=123456/);
  const m = at({ company: 'maker', tracking: null, stage: 'out' }); await m.say('هيوصل امتى؟'); assertMatch(m.graph[0], /^أوردرك #183870 مع مندوب المبتكر: خرجت للتوصيل/); assertNotMatch(m.graph[0], /التتبع|تتابعه/);
  const w = at({ company: 'bosta', tracking: '123456', stage: 'label' }); await w.say('هيوصل امتى؟'); assertMatch(w.graph[0], /متوقع يتشحن يوم/);
  const l = setup({ orders: [{ ...O(183870), confirm: 'مؤكد', confirm_at: '2026-10-01T10:00:00.000Z', placed_at: '2026-10-01T10:00:00.000Z' }] }); const r = await l.say('هيوصل امتى؟'); assertEquals([r.what, r.code], ['ask', 'no_data'], 'a late order: the team, no general promise');
});

Deno.test('how long: the product he talks about — its own making days; the offers: his product, else the shop\'s count', async () => {
  const s = setup(); await s.say('بكام https://ibtekr.club/product/butterfly-quran/'); await s.say('بياخد كام يوم؟'); assertMatch(s.graph[1], /^Butterfly Quran بيوصلك في خلال من 15 لـ 20 يوم عمل/);
  // AM-006 v4 (Safwat 30 Dec — «أي خصم أو تفاوض أو شحن مجاني أو إجمالي أوردر = بشر»): «عليه خصم؟» is no longer answered by itself; the
  // row's own discount line is not sent, one acknowledgement is, and the conversation goes to a person. The shop's count of the
  // products on offer («فيه عروض؟») is not a question about his own money and still answers.
  const d = setup(); await d.say('بكام https://ibtekr.club/product/butterfly-quran/'); const r = await d.say('عليه خصم؟');
  assertEquals([r.what, r.code], ['reply', 'human_only']); assertMatch(d.graph[1], /^وصلتنا رسالتك/); assertNotMatch(d.graph[1], /1,500/);
  const b = setup(); await b.say('فيه عروض؟'); assertMatch(b.graph[0], /^أيوه 🎉 دلوقتي فيه 2,493 منتج عليهم خصم/); assertMatch(b.graph[0], /https:\/\/ibtekr\.club\/ar\/shop\//);
  const z = setup({ rpc: { ar_sale_count: () => 0 } }); await z.say('فيه عروض؟'); assert(!HOLE.test(z.graph[0]), z.graph[0]); assertNotMatch(z.graph[0], /أيوه/);
});

Deno.test('a complaint: one line, the team told, one request opened — then the system is quiet', async () => {
  const s = setup({ orders: [O(183870)] }); const r = await s.say('الجودة وحشة جدا مقابل السعر، رقمي 01055555555'); assertEquals([r.what, r.code, r.result], ['handoff', 'upset', 'sent']); assertMatch(s.graph[0], /^آسفين جدًا/);
  const T = s.db.rows('tickets'); assertEquals(T.length, 1); assertMatch(T[0].title, /شكوى عميل/); assertNotMatch(T[0].description, /01055555555/); assertEquals(T[0].assignee_role, 'خدمة العملاء');
  assertEquals((await s.say('بكام الكرسي')).code, 'handed'); assertEquals(s.db.rows('tickets').length, 1); assertEquals(s.graph.length, 1);
});

Deno.test('a custom size: Safwat\'s terms, then its details and «تأكيد» → the team; «اطلب دلوقتي» opens the order\'s request', async () => {
  const s = setup(); await s.say('ينفع مقاس مخصوص؟'); assertMatch(s.graph[0], /العربون 50%/); await s.say('الكرسي بس عرض 80 سم'); assertMatch(s.graph[1], /«الكرسي بس عرض 80 سم»/); assertEquals((await s.say('تأكيد')).what, 'req'); assertEquals(s.db.rows('tickets').length, 1);
  const b = setup(); await b.say('متاح تقسيط؟'); assertMatch(b.graph[0], /6 شهور من غير فوائد/); const r = await b.say('2'); assertEquals([r.what, r.code], ['req', 'asked']);
  assertEquals((await setup().say('تمام')).code, 'no_words');
});

// ---- stage 2.1 (decisions 13–20): the customers' own words, and what is said to the ones nobody understood
Deno.test('0298: «الأوردر وصل» is good news by his name, the site\'s link, and who wants to sell here — a request for «متابعة المبتكرين», once', async () => {
  const a = setup(); const r = await a.say('الأوردر وصل الحمد لله'); assertEquals([r.what, r.result], ['reply', 'sent']); assertMatch(a.graph[0], /^مبروك عليك يا نهى 🎉/); assertMatch(a.graph[0], /1\) عندي مشكلة/); assert(!HOLE.test(a.graph[0]), a.graph[0]);
  const b = setup(); await b.say('ممكن لينك الموقع لو سمحت'); assertMatch(b.graph[0], /https:\/\/ibtekr\.club\/ar\/shop\//);
  const c = setup(); await c.say('عايزة اعرض شغلي عندكم'); assertMatch(c.graph[0], /يسعدنا إنك تعرض شغلك مع ابتكر/); const T = c.db.rows('tickets'); assertEquals([T.length, T[0].assignee_role], [1, 'متابعة المبتكرين']); assertMatch(T[0].title, /الانضمام كمبتكر/);
  await c.say('انا بعمل شغل هاند ميد وعايزة ابيع معاكم'); assertEquals(c.db.rows('tickets').length, 1);
});

Deno.test('«عندي سؤال»: what he can ask, and the conversation stays open — a number picks, a question typed instead is answered', async () => {
  const s = setup(); const r = await s.say('عندي سؤال'); assertEquals([r.what, r.result], ['reply', 'sent']); assertMatch(s.graph[0], /^أكيد يا نهى 👋 اكتب سؤالك/); assertMatch(s.graph[0], /1\) سعر منتج\n2\) أوردري\n3\) سعر الشحن\n4\) الاسترجاع والاستبدال\n5\) أكلّم حد من الفريق/);
  await s.say('4'); assertMatch(s.graph[1], /14 يوم/); await s.say('والتقسيط؟'); assertMatch(s.graph[2], /6 شهور من غير فوائد/); assertEquals(s.db.rows('tickets').length, 0);
});

Deno.test('decision 16: words nobody understood = one polite line, kept in «السيستم اتعلّم» — said once in the silence\'s hours, and a question after it is answered', async () => {
  const s = setup(); const a = await s.say('ينفع تتغلف هدية لعيد ميلاد'); assertEquals([a.what, a.code, a.result], ['handoff', 'not_understood', 'sent']); assertMatch(s.graph[0], /^وصلتنا رسالتك 🙏/); assertNotMatch(s.graph[0], /مش فاهم/);
  const b = await s.say('بشريطة ستان يعني وكده'); assertEquals([b.what, b.result], ['hold', 'skipped']); assertEquals(s.graph.length, 1); assertEquals(s.db.rows('ar_learned').length, 2, 'both are learnt');
  const c = await s.say('طب فيه تقسيط؟'); assertEquals([c.what, c.result], ['reply', 'sent']); assertMatch(s.graph[1], /6 شهور/);
});

Deno.test('decision 16: his address in the middle of a talk with the team is not a question — one line, nothing learnt; decision 18: another business\'s broadcast is never answered', async () => {
  const s = setup({ talk: 5 }); const a = await s.say('مدينة نصر شارع عباس العقاد عمارة 12 شقة 5'); assertEquals([a.what, a.code], ['handoff', 'info']); assertMatch(s.graph[0], /^وصلتنا رسالتك/); assertEquals(s.db.rows('ar_learned').length, 0); assertEquals(s.db.rows('tickets').length, 0);
  await s.say('الدور التالت'); assertEquals(s.graph.length, 1);
  const b = setup(); const r = await b.say('عملاءنا الكرام، يسرنا إعلان خصومات نهاية العام على كل الفروع'); assertEquals([r.what, r.code, r.result], ['hold', 'bot', 'skipped']); assertEquals(b.graph.length, 0); assertEquals(b.db.rows('ar_learned').length, 0);
});

Deno.test('decision 14: a greeting never hides the question beside it, and one nobody understood is answered with a greeting', async () => {
  const s = setup(); await s.say('السلام عليكم، بتشحنوا لاسكندرية؟'); assertMatch(s.graph[0], /الشحن لمحافظة الإسكندرية/);
  const b = setup(); const r = await b.say('صباح الخير، ينفع تتغلف هدية لعيد ميلاد'); assertEquals([r.what, r.code], ['handoff', 'not_understood']); assertMatch(b.graph[0], /^أهلًا بحضرتك 👋 وصلتنا رسالتك/);
});

Deno.test('shipping outside Egypt is said at once, without asking for a governorate — and never with a price', async () => {
  const s = setup(); const r = await s.say('بتشحنوا للسعودية؟'); assertEquals([r.what, r.result], ['reply', 'sent']); assertMatch(s.graph[0], /بنشحن لكل محافظات مصر/); assertNotMatch(s.graph[0], /\d+ ج|لأي محافظة/); assert(!HOLE.test(s.graph[0]), s.graph[0]);
  const b = setup(); await b.say('الشحن لشارع السودان بكام؟'); assertMatch(b.graph[0], /^الشحن لأي محافظة؟|محافظة/);
});

Deno.test('0298: «الجملة» · a big quantity = its own reply and one request for «خدمة العملاء», the way a shop\'s order is asked for', async () => {
  const s = setup(); const r = await s.say('بتبيعوا جملة؟ عايزة كمية لشركة'); assertEquals([r.what, r.result], ['reply', 'sent']); assertMatch(s.graph[0], /للكميات والجملة ابعتلنا هنا اسم المنتج/); assert(!HOLE.test(s.graph[0]), s.graph[0]);
  const T = s.db.rows('tickets'); assertEquals([T.length, T[0].assignee_role], [1, 'خدمة العملاء']); assertMatch(T[0].title, /كميات وجملة/); await s.say('سعر الجملة كام'); assertEquals(s.db.rows('tickets').length, 1);
});

Deno.test('«محتاجها ضروري» before he orders = how long it takes, not what the shipping costs; with an order it is the order\'s', async () => {
  for (const t of ['محتاجاها ضروري', 'انا مستعجلة عليها', 'هتلحق قبل العيد؟']) { const s = setup(); const r = await s.say(t); assertEquals([r.what, r.result], ['reply', 'sent'], t); assertMatch(s.graph[0], /بيوصلك في خلال/, t); assertNotMatch(s.graph[0], /لأي محافظة/, t); }
  const o = setup({ orders: [{ ...O(183870), confirm: 'مؤكد', confirm_at: '2026-12-05T10:00:00.000Z' }] }); await o.say('محتاجاها ضروري'); assertMatch(o.graph[0], /183870/);
});
