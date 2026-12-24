// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»: Claude reads what the system did not understand and teaches it (docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 21–31) —
// the runner with a scripted Claude: what goes to him, what of his answer goes out, what is learned, the day's money, and the team's own answers.
// Every message here was written for the test.
import { assert, assertEquals, assertMatch, assertNotMatch } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { brainTick, dayCapOf, hideName, lineFor } from '../_shared/ar-brain-run.ts';
import { handler } from './index.ts';
import { fakeDb } from '../_test/fakes.ts';
import SEED from '../../../tools/autoreply-proto/seed.mjs';
import { customersAfter } from '../../../tests/functions/ar-info.mjs';

const CUST = '00000000-0000-4000-8000-0000000000c1'; const CONV = '00000000-0000-4000-8000-0000000000d1'; const NOW = '2026-12-06T10:00:00.000Z';
const at = (min: number) => new Date(Date.parse(NOW) + min * 60_000).toISOString();
const ITEMS = customersAfter((SEED as any).items) as any[]; const idOf = (name: string) => String(ITEMS.find((x) => x.name === name)!.id);
const LIVE = ITEMS.filter((x) => x.active !== false && !x.spec.gen);
const nOf = (name: string) => LIVE.findIndex((x) => x.name === name) + 1; // the number Claude sees it by
const EMPTY = { act: 'team', items: [], from: [], reply: '', reply_en: '', name: '', asks: [], asks_en: [], phrases: [] };
type Opt = { claude?: (p: any, n: number) => any; unk?: any; ar?: any; ai?: any; budget?: string; key?: string | null; phrases?: any[]; messages?: any[]; learned?: any[]; runs?: any[]; customer?: any; chan?: any; repliesMax?: number; due?: boolean; maxRows?: number };
function setup(o: Opt = {}) {
  const graph: string[] = []; const asked: any[] = []; const waits: number[] = []; const starts: any[] = []; let seq = 0;
  const put = async (t: string, row: any) => { const { error } = await db.from(t).insert(row); if (error) throw new Error(t + ': ' + error.message); };
  const db: any = fakeDb({
    settings: [{ section: 'ar', data: { live: true, from: '09:00', to: '22:00', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [], unk: { text: 'الفريق هيتواصل معاك', to: { customers: ['cs', 'all'] }, ext: true, ...(o.unk ?? {}) }, ...(o.ar ?? {}) } },
      { section: 'cs', data: {} }, { section: 'makers', data: { delay: { lead: 7 } } }, { section: 'ai', data: { model: 'claude-sonnet-5-5', effort: 'medium', ...(o.ai ?? {}) } }],
    cs_channels: [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: 'meta', status: 'connected', ...(o.chan ?? {}) }],
    cs_customers: [{ id: CUST, phone: '01012345678', name: 'نهى عبد الرحمن', consent: true, auto_consent: true, ...(o.customer ?? {}) }],
    cs_conversations: [{ id: CONV, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CUST, external_id: '01012345678', status: 'جديدة', last_in_at: NOW }],
    cs_messages: o.messages ?? [{ id: '00000000-0000-4000-8000-0000000000f1', conversation_id: CONV, kind: 'in', text: 'قبلها', created_at: at(-600) }],
    vendors: [], profiles: [], products: [], roles: [{ id: 'cs', name: 'خدمة العملاء' }], tickets: [], ticket_events: [], ar_approvals: [], orders: [], order_items: [],
    ar_items: ITEMS, ai_phrases: o.phrases ?? [], ar_learned: o.learned ?? [], ar_runs: o.runs ?? [], ai_runs: [],
  }, { ...(o.maxRows ? { maxRows: o.maxRows } : {}), rpc: {
    cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 't', waba_id: '1', phone_id: '5' }) : null), ar_customer_orders: () => [], ar_sale_count: () => 0, ar_ship_cost: () => null,
    app_secret_env: () => (o.key === null ? {} : { ANTHROPIC_API_KEY: o.key ?? 'sk-test' }),
    sync_secret_matches: ({ candidate }: any) => candidate === 'sync', ar_brain_due: () => o.due !== false,
    ar_brain_start: async (a: any) => { starts.push(a); if (o.budget) return { result: o.budget }; const id = 100 + ++seq; await put('ai_runs', { id, action: 'autoreply', status: 'pending', cost_usd: a.p_reserve, ...a.p_row }); return { result: 'ok', id }; },
    ar_phrase_learn: async ({ p_phrase, p_item }: any) => { await put('ai_phrases', { id: ++seq, aud: 'customers', phrase: p_phrase, meaning: p_item, status: 'learned', by_ai: true }); return 'learned'; },
    ar_reply_learn: async ({ p_name, p_spec, p_max }: any) => { if ((o.repliesMax ?? p_max) < 1) return null; const id = '00000000-0000-4000-8000-00000000e00' + ++seq; await put('ar_items', { id, aud: 'customers', kind: 'reply', name: p_name, spec: p_spec, active: true }); return id; },
  } });
  const fetchFn = async (url: string, init: RequestInit = {}) => { if (url.startsWith('https://graph.facebook.com/')) { graph.push(String(JSON.parse(String(init.body)).text.body)); return new Response('{"messages":[{"id":"w' + graph.length + '"}]}', { status: 200 }); } return new Response('{}', { status: 404 }); };
  const claude = async (p: any) => { asked.push(p); const r = await (o.claude ?? (() => ({})))(p, asked.length); if (r?.raw) return r.raw;
    return { model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ ...EMPTY, ...r }) }], usage: { input_tokens: 9000, output_tokens: 600 } }; };
  const deps: any = { env: {}, db, now: () => NOW, fetch: fetchFn, claude, sleep: async (ms: number) => { waits.push(ms); } };
  return { db, deps, graph, asked, waits, starts, put, say: (text: string, x: any = {}) => arInbound(deps, { conversationId: CONV, channel: 'wa1', text, ...x }),
    run: () => db.rows('ar_runs').at(-1), book: () => db.rows('ai_runs').at(-1) };
}
const bad = (status: number) => Object.assign(new Error('x'), { status });
const Q = 'انتوا شركه ولا ورشه';
const ABOUT = { act: 'answer', from: [{ entry: nOf('المعرض والفرع'), quote: 'إحنا دلوقتي أونلاين وبنشحن لكل مصر' }], reply: 'أهلًا بحضرتك 🙏 إحنا دلوقتي أونلاين وبنشحن لكل مصر.', reply_en: 'Welcome 🙏 we are online for now and we ship all over Egypt.',
  name: 'شركة ولا ورشة', asks: ['انتوا مصنع ولا ورشه', 'ابتكر دي ايه'], asks_en: ['are you a workshop'], phrases: ['شركه ولا ورشه'] };

Deno.test('match: his words are one of our replies — it goes out as itself, and the next customer who says them is answered without Claude', async () => {
  const s = setup({ claude: () => ({ act: 'match', items: [nOf('التقسيط')], phrases: ['بتبيعوا بالاجل'] }) });
  const r = await s.say('بتبيعوا بالاجل'); assertEquals([r.what, r.result], ['reply', 'sent']); assertMatch(s.graph[0], /^أيوه، متاح تقسيط لحد 6 شهور/);
  assertEquals(s.run().item_id, idOf('التقسيط')); assertEquals(s.run().meta.brain, 'match'); assertEquals(s.db.rows('ai_phrases').map((x: any) => [x.phrase, x.meaning]), [['بتبيعوا بالاجل', idOf('التقسيط')]]);
  assertEquals([s.book().status, s.book().action, s.book().output, s.book().model, s.book().cost_usd], ['ok', 'autoreply', { act: 'match' }, 'claude-opus-5-5', 0.048]); assertEquals(s.db.rows('ar_learned').length, 0);
  const b = setup({ phrases: s.db.rows('ai_phrases') }); const r2 = await b.say('مساء الخير هو انتوا بتبيعوا بالاجل؟'); assertEquals([r2.what, b.asked.length], ['reply', 0]); assertMatch(b.graph[0], /تقسيط/); assertEquals(b.run().meta.brain, undefined);
});

Deno.test('more than a thousand phrases learned: the API gives a thousand rows at a time, and the oldest still answers without Claude', async () => {
  const many = Array.from({ length: 1400 }, (_, i) => ({ id: i + 1, aud: 'customers', phrase: i ? 'جمله ' + 'ا'.repeat(1 + (i % 40)) + ' ' + 'ب'.repeat(1 + Math.floor(i / 40)) : 'بتبيعوا بالاجل', meaning: idOf('التقسيط'), status: 'learned' }));
  const s = setup({ phrases: many, maxRows: 1000 }); const r = await s.say('هو انتوا بتبيعوا بالاجل؟'); assertEquals([r.what, s.asked.length], ['reply', 0]); assertMatch(s.graph[0], /تقسيط/);
});

Deno.test('match on an inquiry: the system reads its own data — the product asked for when he named none, once only', async () => {
  const s = setup({ claude: () => ({ act: 'match', items: [nOf('خامة المنتج')] }) }); const r = await s.say('هو الشغل ده بيستحمل في البلكونه'); assertEquals([r.what, r.code], ['ask', 'need_product']); assertEquals(s.graph.length, 1);
  const r2 = await s.say('اللي في اول صوره'); assertEquals(s.asked.length, 2); assertEquals([r2.what, r2.code], ['handoff', 'not_understood'], 'asked once: the team, never the same question again'); assertEquals(s.graph.length, 2);
});

Deno.test('found by one word among many the reply doesn\'t know: he reads it first, that reply never goes out by itself — and the next customer is answered without him', async () => {
  const T = 'الكرسي اللي عندي لونه بهت بعد شهرين'; const back = idOf('الاسترجاع والاستبدال'); const color = idOf('ألوان المنتج');
  const s = setup({ claude: () => ({ act: 'match', items: [nOf('الاسترجاع والاستبدال')], phrases: ['لونه بهت بعد شهرين', 'بهت بعد شهرين'] }) }); const r = await s.say(T);
  assertEquals([r.what, r.result, s.asked.length, s.graph.length], ['reply', 'sent', 1, 1]); assertMatch(s.graph[0], /14 يوم/); assertEquals([s.run().item_id, s.run().meta.brain, s.run().meta.doubt], [back, 'match', color]);
  assertEquals(s.db.rows('ai_phrases').map((x: any) => x.phrase), ['بهت بعد شهرين'], 'a piece that starts with the colour\'s own word is the colour\'s');
  const b = setup({ phrases: s.db.rows('ai_phrases') }); assertEquals([(await b.say('صباح الخير الستاره لونها بهت بعد شهرين بس')).what, b.asked.length, b.run().item_id, b.run().meta.doubt], ['reply', 0, back, undefined]);
  // he is off, or the day's money is gone: the team — and the question is kept for a reply
  for (const o of [{ unk: { ext: false } }, { budget: 'day' }] as Opt[]) { const x = setup(o); const q = await x.say(T); assertEquals([q.what, q.code, x.graph.length, x.run().meta.doubt, x.db.rows('ar_learned').length], ['handoff', 'not_understood', 1, color, 1]); assertMatch(x.graph[0], /^وصلتنا رسالتك/); }
  // a complaint is his to read too; without him it still asks for its details
  const c = setup({ budget: 'day' }); const r2 = await c.say('استلمت الاوردر بس ناقص حاجه'); assertEquals([r2.what, r2.code, c.run().item_id], ['req', 'asked', idOf('منتج تالف')]);
  // an English inquiry in doubt whose data isn't there keeps the message for him
  const e = setup({ claude: () => ({ act: 'team', name: 'شكوى من المندوب' }) }); const r3 = await e.say('the delivery guy never called me back yesterday'); assertEquals([r3.what, r3.code, e.asked.length, e.db.rows('ar_learned')[0].suggestion], ['handoff', 'not_understood', 1, { about: 'شكوى من المندوب' }]); assertMatch(e.graph[0], /^We got your message/);
});

Deno.test('the first message of a customer: two words that name something are read before they are taken for a hello — and a hello is still a hello', async () => {
  const s = setup({ claude: () => ({ act: 'match', items: [nOf('التقسيط')] }) }); await s.say('بتبيعوا بالاجل'); assertMatch(s.graph[0], /تقسيط/);
  const n = setup({ claude: () => ({ act: 'none' }) }); await n.say('البيت نور بيكم'); assertMatch(n.graph[0], /^أهلًا بحضرتك/); assertEquals(n.run().meta.brain, 'none');
  const off = setup({ unk: { ext: false } }); await off.say('بتبيعوا بالاجل'); assertMatch(off.graph[0], /^أهلًا بحضرتك/);
  const one = setup({}); await one.say('مهتم'); assertEquals(one.asked.length, 0); assertMatch(one.graph[0], /^أهلًا بحضرتك/);
});

Deno.test('answer: a line from our own replies goes out, becomes a reply with Claude\'s sign, and answers the next one by itself', async () => {
  const s = setup({ claude: () => ABOUT }); const r = await s.say(Q); assertEquals([r.what, r.result], ['ext', 'sent']); assertEquals(s.graph, [ABOUT.reply]);
  const it = s.db.rows('ar_items').at(-1); assertEquals([it.name, it.spec.by, it.spec.el, it.spec.text, it.spec.from], ['شركة ولا ورشة', 'claude', '', ABOUT.reply, [idOf('المعرض والفرع')]]); assert(it.spec.keys.includes('شركه ولا ورشه'), JSON.stringify(it.spec.keys)); assertEquals(s.run().item_id, it.id);
  const r2 = await s.say('هو انتوا شركه ولا ورشه يعني؟'); assertEquals([r2.what, s.asked.length], ['reply', 1]); assertEquals(s.run().item_id, it.id);
  // English: the English line; the day's five are in, or nothing of it is clear alone: it still goes out, and waits for «ضيف»
  const e = setup({ claude: () => ({ ...ABOUT, phrases: [] }) }); await e.say('are you guys a real company or what'); assertEquals(e.graph, [ABOUT.reply_en]);
  const m = setup({ claude: () => ABOUT, repliesMax: 0 }); assertEquals((await m.say(Q)).what, 'ext'); const w = m.db.rows('ar_learned')[0]; assertEquals([w.how, w.suggestion.t, w.suggestion.by, w.reply], ['ext', 'new', 'claude', ABOUT.reply]); assertEquals(m.run().item_id, null);
});

Deno.test('an answer that says more than its sources goes nowhere: the team, and the reason in the log — a price, a promise, a source that isn\'t there, instructions of his', async () => {
  for (const [bad, why] of [[{ reply: 'أيوه، وعندنا ضمان سنة على كل المنتجات 🙏' }, 'claim'], [{ reply: 'أيوه، وسعره 500 جنيه بس لحضرتك.' }, 'number'], [{ reply: 'أكيد، وهنكلمك بنفسنا ونقولك كل حاجة.' }, 'promise'],
    [{ from: [{ entry: nOf('المعرض والفرع'), quote: 'عندنا ورشة كبيرة في المعادي' }] }, 'no_source'], [{ from: [] }, 'no_source'], [{ reply: 'شوف https://x.com واطلب' }, 'marks'], [{ reply: 'Yes we are a company my friend' }, 'lang']] as any[]) {
    const s = setup({ claude: () => ({ ...ABOUT, ...bad }) }); const r = await s.say(Q); assertEquals([r.what, r.code], ['handoff', 'not_understood'], why); assertEquals(s.run().meta.brain, 'team'); assertEquals(s.book().output, { act: 'team', why }); assertEquals(s.db.rows('ar_items').length, ITEMS.length);
  }
});

Deno.test('choose · upset · none · team: the engine\'s own roads — and what he asked is on the row the team reads', async () => {
  const c = setup({ claude: () => ({ act: 'choose', items: [nOf('التقسيط'), nOf('طرق الدفع')] }) }); const r = await c.say('بتبيعوا بالاجل'); assertEquals([r.what, r.code], ['menu', 'meaning']); assertMatch(c.graph[0], /1\) التقسيط\n2\) طرق الدفع/);
  await c.say('1'); assertMatch(c.graph[1], /متاح تقسيط/); assertEquals(c.asked.length, 1);
  const u = setup({ claude: () => ({ act: 'upset' }) }); const r2 = await u.say('خيبتوا املي فيكم'); assertEquals([r2.what, r2.code], ['handoff', 'upset']); assertEquals(u.db.rows('tickets').length, 1);
  const n = setup({ claude: () => ({ act: 'none' }) }); await n.say('مساء الخير'); const r3 = await n.say('انا بتفرج على الكراسي كده بس'); assertEquals([r3.what, r3.result, r3.code], ['hold', 'skipped', 'info']); assertEquals([n.graph.length, n.db.rows('ar_learned').length], [1, 0]);
  const t = setup({ claude: () => ({ act: 'team', name: 'تغليف الهدايا' }) }); const r4 = await t.say('الحاجه بتيجي متفككه ولا جاهزه'); assertEquals([r4.what, r4.code], ['handoff', 'not_understood']); assertEquals(t.db.rows('ar_learned').map((x: any) => [x.how, x.suggestion]), [['human', { about: 'تغليف الهدايا' }]]);
});

Deno.test('the money: past the day\'s or the month\'s, no key, a refusal, a failure — the system says what it said before, and nobody waits', async () => {
  for (const [o, why] of [[{ budget: 'day' }, 'cap'], [{ budget: 'cap' }, 'month'], [{ budget: 'busy' }, 'busy'], [{ key: null }, 'off']] as [Opt, string][]) {
    const s = setup(o); const r = await s.say(Q); assertEquals([r.what, r.code, r.result], ['handoff', 'not_understood', 'sent'], why); assertEquals([s.run().meta.brain, s.asked.length], [why, 0]); assertEquals(s.db.rows('ar_learned').length, 1);
  }
  const f = setup({ claude: () => ({ raw: { model: 'claude-opus-5-5', stop_reason: 'refusal', content: [], usage: { input_tokens: 9000, output_tokens: 1 } } }) }); await f.say(Q); assertEquals([f.run().meta.brain, f.book().status, f.graph.length], ['refused', 'refused', 1]);
  const d = setup({ claude: () => { throw bad(529); } }); await d.say(Q); assertEquals([d.run().meta.brain, d.asked.length, d.book().cost_usd, d.waits], ['error', 2, 0, [2000]]); assertEquals(d.graph.length, 1);
  const k = setup({ claude: () => { throw bad(401); } }); await k.say(Q); assertEquals([k.run().meta.brain, k.asked.length, k.book().error], ['off', 1, 'not_configured']);
  const t = setup({ claude: () => { throw new Error('timeout'); } }); await t.say(Q); assertEquals([t.run().meta.brain, t.asked.length], ['error', 1], 'a call with no answer may have run: not paid for twice'); assert(t.book().cost_usd > 0.1);
  const o = setup({ claude: (_p, n) => { if (n === 1) throw bad(429); return ABOUT; } }); assertEquals((await o.say(Q)).what, 'ext');
  const m = setup({ claude: () => ABOUT }); await m.say(Q); const c = m.starts[0]; assertEquals([c.p_day, c.p_month, c.p_row.source, c.p_row.model, c.p_throttle], [1, null, 'chat', 'claude-opus-5-5', null]); assert(c.p_reserve > 0.1 && c.p_reserve < 0.4, String(c.p_reserve));
  assertEquals([dayCapOf({}), dayCapOf({ unk: { day: 0.5 } }), dayCapOf({ unk: { day: 0 } }), dayCapOf({ unk: { day: 900 } }), dayCapOf({ unk: { day: 'x' } })], [1, 0.5, 1, 20, 1]);
});

Deno.test('what goes to him: the words and the hour\'s last lines — no number, no link, no name, no address; nothing a customer wrote is kept in ai_runs', async () => {
  const M = [{ kind: 'in', text: 'سلام قديم من الصبح', m: -300 }, { kind: 'in', text: 'رقمي 01012345678', m: -45 }, { kind: 'in', text: 'شوفت ده https://x.com/a من 3 ايام وعجبني', m: -40 }, { kind: 'in', text: 'العنوان شارع 9 عمارة 12 الدور التالت شقة 4 المعادي', m: -30 }, { kind: 'out', text: 'أهلا يا نهى، الأوردر 183870 اتأكد', m: -20 }]
    .map((x, i) => ({ id: '00000000-0000-4000-8000-0000000000a' + i, conversation_id: CONV, kind: x.kind, text: x.text, delivery: x.kind === 'out' ? 'sent' : null, created_at: at(x.m) }));
  const s = setup({ messages: M, ar: { silenceH: 0.1 }, claude: () => ({ act: 'team' }) }); await s.put('cs_messages', { id: '00000000-0000-4000-8000-0000000000b1', conversation_id: CONV, kind: 'in', text: 'انا نهى، ' + Q + '؟', external_id: 'w-in', created_at: at(-1) });
  await s.say('انا نهى، ' + Q + '؟', { messageId: 'w-in' }); assertEquals(s.asked.length, 1); const p = s.asked[0]; const text = p.messages[0].content[0].text;
  assertMatch(text, /<message>\nانا ••• انتوا شركه ولا ورشه؟\n<\/message>/); assertMatch(text, /<conversation>\ncustomer: شوفت ده ••• من ••• ايام وعجبني\nibtekr: أهلا يا ••• الأوردر ••• اتأكد\n<\/conversation>/); assertNotMatch(text, /01012345678|183870|نهى|شارع|رقمي|x\.com|قديم/);
  assertEquals([p.model, p.output_config.effort, p.fallbacks, p.betas], ['claude-opus-5-5', 'medium', 'default', ['server-side-fallback-2026-07-01']]); assertMatch(p.system[1].text, /التقسيط/); assertNotMatch(JSON.stringify(s.db.rows('ai_runs')), /شركه|ورشه|نهى/); assertNotMatch(JSON.stringify(s.db.rows('ar_runs')), /شركه|ورشه|نهى/);
  // an address: never sent — a message that is one, one of several read together, the street inside a question; nor a name he gives
  const A = 'العنوان شارع النور عمارة 5 الدور التالت شقة 4 هتلاقوا الباب الأخضر على الشمال'; const only = setup({}); await only.say(A); assertEquals([only.asked.length, only.run().what, only.run().code], [0, 'handoff', 'info']);
  const two = setup({ claude: () => ({ act: 'team' }), messages: [{ id: '00000000-0000-4000-8000-0000000000b1', conversation_id: CONV, kind: 'in', text: A, external_id: 'w1', created_at: at(-1) }, { id: '00000000-0000-4000-8000-0000000000b2', conversation_id: CONV, kind: 'in', text: Q + '؟', external_id: 'w2', created_at: at(-0.5) }] });
  await two.say(Q + '؟', { messageId: 'w2' }); assertEquals(two.asked.length, 1); const t2 = two.asked[0].messages[0].content[0].text; assertMatch(t2, /<message>\nانتوا شركه ولا ورشه؟\n<\/message>/); assertNotMatch(JSON.stringify(two.asked[0].messages), /النور|عمارة|الأخضر/);
  const mid = setup({ claude: () => ({ act: 'team' }) }); await mid.say('اسمي سعاد محمود وساكنة في شارع عباس العقاد برج السلام، بتبيعوا بالاجل؟'); assertMatch(mid.asked[0].messages[0].content[0].text, /<message>\nاسمي ••• وساكنة في شارع ••• برج ••• بتبيعوا بالاجل؟\n<\/message>/);
  const hurt = setup({ claude: () => ({ act: 'team' }) }); await hurt.say('استلمت الاوردر في شارع النور عمارة 5 الدور التالت بس ناقص حاجه'); assertEquals([hurt.asked.length, hurt.run().what, hurt.run().item_id], [0, 'req', idOf('منتج تالف')], 'a complaint with an address in it asks for its details, without him');
  // … a hello with his phone beside it: the team's, he reads nothing and nothing is kept to read later
  const hi = setup({ claude: () => ({ act: 'team' }) }); await hi.say('السلام عليكم انا رقمي 01012345678 سعاد من المعادي'); assertEquals([hi.asked.length, hi.graph.length, hi.db.rows('ar_learned').length], [0, 1, 0]); assertNotMatch(JSON.stringify(hi.db.rows('ar_runs')), /01012345678|سعاد/);
  // … and what is kept for the team («السيستم اتعلّم») has no address in it either
  const off = setup({ unk: { ext: false }, messages: [{ id: '00000000-0000-4000-8000-0000000000b1', conversation_id: CONV, kind: 'in', text: A, external_id: 'w1', created_at: at(-1) }, { id: '00000000-0000-4000-8000-0000000000b2', conversation_id: CONV, kind: 'in', text: Q + '؟', external_id: 'w2', created_at: at(-0.5) }] });
  await off.say(Q + '؟', { messageId: 'w2' }); assertEquals(off.db.rows('ar_learned').map((x: any) => x.message), [Q + '؟']);
  assertEquals(hideName('عايز اكلم كريم', 'كريم'), 'عايز اكلم •••'); assertEquals(hideName('عميل واتساب', 'عميل واتساب'), 'عميل واتساب'); assertEquals([lineFor('01012345678', ''), lineFor('', '')], ['', '']);
});

Deno.test('he is not asked: the switch off, the number\'s own switch or job, a customer with no automatic messages, words the team took off, past six a day, a maker', async () => {
  const no = async (o: Opt, brain: string | undefined, text = Q) => { const s = setup({ claude: () => ABOUT, ...o }); await s.say(text); assertEquals(s.asked.length, 0, String(brain)); assertEquals(s.run().meta.brain, brain); return s; };
  await no({ unk: { ext: false } }, undefined); await no({ ar: { live: false, liveFor: ['makers'] } }, undefined); await no({ ar: { chans: { wa1: { on: false } } } }, 'chan'); await no({ chan: { uses: 'alerts' } }, 'chan'); await no({ customer: { auto_consent: false } }, 'blocked');
  const d = await no({ phrases: [{ id: 1, aud: 'customers', phrase: 'شركه ولا ورشه', meaning: 'gone', status: 'dismissed' }] }, 'dismissed'); assertEquals(d.graph.length, 1);
  const six = Array.from({ length: 6 }, (_x, i) => ({ id: i + 1, at: at(-60), aud: 'customers', conversation_id: CONV, what: 'ext', result: 'sent', meta: { brain: 'answer' } })); await no({ runs: six }, 'limit'); await no({ runs: six.map((x, i) => ({ ...x, what: 'handoff', meta: { brain: i % 2 ? 'refused' : 'error' } })) }, 'limit'); // a call that came back empty was paid for too
  const free = setup({ claude: () => ABOUT, runs: six.map((x) => ({ ...x, meta: { brain: 'cap' } })) }); await free.say(Q); assertEquals(free.asked.length, 1, 'no call was made of those');
  const ok = setup({ claude: () => ABOUT, runs: six.map((x) => ({ ...x, at: at(-60 * 24) })) }); await ok.say(Q); assertEquals(ok.asked.length, 1, 'yesterday\'s don\'t count');
  await no({ ar: { chans: { wa1: { on: true, cap: 1 } } }, runs: [{ id: 1, at: at(-60), aud: 'customers', channel: 'wa1', conversation_id: 'x', what: 'reply', result: 'sent', meta: { n: 1 } }] }, 'full');
  for (const t of ['تمام', '[صورة]', 'شارع 9 عمارة 12 الدور التالت شقة 4 المعادي', '01012345678', 'كلم حد', 'بكام الكرسي']) await no({}, undefined, t);
});

Deno.test('while he reads: a member answered or the customer wrote again — nothing goes out, and what was learned stays learned', async () => {
  const a = setup({ claude: async () => { await a.put('cs_messages', { id: '00000000-0000-4000-8000-0000000000c9', conversation_id: CONV, kind: 'out', text: 'أهلًا', created_at: at(1) }); return { act: 'match', items: [nOf('التقسيط')], phrases: ['بتبيعوا بالاجل'] }; } });
  const r = await a.say('بتبيعوا بالاجل'); assertEquals([r.what, r.code, a.graph.length], ['hold', 'answered', 0]); assertEquals([a.run().meta.brain, a.db.rows('ai_phrases').length], ['match', 1]);
  const b = setup({ messages: [{ id: '00000000-0000-4000-8000-0000000000b1', conversation_id: CONV, kind: 'in', text: 'بتبيعوا بالاجل', external_id: 'w1', created_at: at(-1) }], claude: async () => { await b.put('cs_messages', { id: '00000000-0000-4000-8000-0000000000b2', conversation_id: CONV, kind: 'in', text: 'ولا كاش بس', external_id: 'w2', created_at: at(0) }); return { act: 'match', items: [nOf('التقسيط')], phrases: ['بتبيعوا بالاجل'] }; } });
  const r2 = await b.say('بتبيعوا بالاجل', { messageId: 'w1' }); assertEquals([r2.code, b.graph.length], ['newer', 0]); assertEquals(b.db.rows('ar_states').length, 0, 'the next run reads both messages');
});

Deno.test('«يضيف اللي اتعلّمه لوحده» off: he still answers, and every word and reply waits for «ضيف»', async () => {
  const s = setup({ unk: { learn: false }, claude: () => ({ act: 'match', items: [nOf('التقسيط')], phrases: ['بتبيعوا بالاجل'] }) }); assertEquals((await s.say('بتبيعوا بالاجل')).what, 'reply'); assertEquals(s.db.rows('ai_phrases').length, 0);
  assertEquals(s.db.rows('ar_learned').map((x: any) => [x.how, x.message, x.suggestion]), [['ext', 'بتبيعوا بالاجل', { t: 'kw', by: 'claude', rule: 'التقسيط', item: idOf('التقسيط'), words: ['بتبيعوا بالاجل'], wordsEn: [] }]]);
  const a = setup({ unk: { learn: false }, claude: () => ABOUT }); assertEquals((await a.say(Q)).what, 'ext'); assertEquals([a.db.rows('ar_items').length, a.db.rows('ar_learned')[0].suggestion.t], [ITEMS.length, 'new']);
});

Deno.test('the team\'s own answers (cs-auto\'s tick): read once ten minutes after, the numbers hidden — a reply to look at, words for one we have, or nothing', async () => {
  const L = (id: string, message: string, conv = CONV, min = -60) => ({ id, aud: 'customers', message, how: 'human', conversation_id: conv, status: 'pending', suggestion: { about: 'التركيب' }, created_at: at(min) });
  const OUT = (text: string, min: number) => ({ id: crypto.randomUUID(), conversation_id: CONV, kind: 'out', text, delivery: 'sent', created_at: at(min) });
  const T = { act: 'reply', entry: 0, text: 'أيوه حضرتك، فريقنا بيركّبه عندك في البيت والتركيب بـ ••• جنيه.', text_en: '', name: 'التركيب في البيت', asks: ['التركيب عليكم', 'بتركبوا عندنا في البيت'], asks_en: [], phrases: ['بتركبوه عندي'] };
  const s = setup({ learned: [L('00000000-0000-4000-8000-000000000001', 'انا نهى، بتركبوه عندي في البيت ولا بركبه انا')], messages: [OUT('أيوه يا نهى بنركبه في البيت', -30), OUT('والتركيب بـ 250 جنيه', -28), OUT('كلام بعدها بكتير', -12)], claude: () => T });
  assertEquals(await brainTick(s.deps), { read: 1, kept: 1 }); const p = s.asked[0].messages[0].content[0].text; assertMatch(p, /<team>\nأيوه يا ••• بنركبه في البيت\nوالتركيب بـ ••• جنيه\n<\/team>/); assertNotMatch(p, /نهى/, 'his name is hidden in the question too');
  const row = s.db.rows('ar_learned')[0]; assertEquals([row.status, row.suggestion.t, row.suggestion.name, row.suggestion.about], ['pending', 'new', 'التركيب في البيت', 'التركيب']); assertMatch(row.suggestion.text, /بـ \[…\] جنيه/); assert(row.suggestion.words.length >= 1); assertEquals(s.book().source, 'template');
  assertEquals(await brainTick(s.deps), { read: 0, kept: 0 }, 'once a question'); assertEquals(s.db.rows('ar_items').length, ITEMS.length, 'never added by itself');
  // a row kept before with an address in it: that line isn't his to read; nothing else in it = nothing asked
  const kept = setup({ learned: [L('00000000-0000-4000-8000-000000000001', 'العنوان شارع النور عمارة ••• الدور التالت شقة •••\nبتركبوه عندي في البيت ولا بركبه انا')], messages: s.db.rows('cs_messages'), claude: () => ({ act: 'own' }) }); assertEquals((await brainTick(kept.deps)).read, 1); assertMatch(kept.asked[0].messages[0].content[0].text, /<customer>\nبتركبوه عندي في البيت ولا بركبه انا\n<\/customer>/);
  const all = setup({ learned: [L('00000000-0000-4000-8000-000000000001', 'العنوان شارع النور عمارة ••• الدور التالت شقة •••')], messages: s.db.rows('cs_messages') }); assertEquals([(await brainTick(all.deps)).read, all.asked.length, all.db.rows('ar_learned')[0].suggestion.t], [0, 0, 'none']);
  const q = [L('00000000-0000-4000-8000-000000000001', 'بتركبوه عندي في البيت ولا بركبه انا')]; const go = async (o: Opt) => { const x = setup({ learned: structuredClone(q), ...o }); const r = await brainTick(x.deps); return { x, r, row: x.db.rows('ar_learned')[0] }; };
  const idle = await go({ messages: [OUT('أيوه بنركبه في البيت', -30)], claude: () => T, due: false }); assertEquals([idle.r.read, idle.x.db.calls.filter((c: any) => c.op === 'select').length], [0, 0], 'the database says nothing waits: nothing is read');
  assertEquals((await go({ messages: [OUT('أيوه بنركبه في البيت', -5)], claude: () => T })).r.read, 0, 'he may still be typing'); assertEquals((await go({ messages: [], claude: () => T })).r.read, 0);
  const own = await go({ messages: [OUT('أيوه بنركبه في البيت', -30)], claude: () => ({ act: 'own' }) }); assertEquals([own.r, own.row.suggestion], [{ read: 1, kept: 0 }, { t: 'none', by: 'claude', about: 'التركيب' }]);
  const short = await go({ messages: [OUT('01012345678', -30)], claude: () => T }); assertEquals([short.x.asked.length, short.row.suggestion.t], [0, 'none']);
  const cap = await go({ messages: [OUT('أيوه بنركبه في البيت', -30)], budget: 'day' }); assertEquals([cap.x.asked.length, cap.row.suggestion], [0, { about: 'التركيب' }], 'tomorrow, then');
  assertEquals((await go({ messages: [OUT('أيوه بنركبه في البيت', -30)], claude: () => T, unk: { ext: false } })).r.read, 0); assertEquals((await go({ messages: [OUT('أيوه بنركبه في البيت', -30)], claude: () => T, ar: { live: false, liveFor: ['makers'] } })).r.read, 0);
});

Deno.test('«شوف رد Claude»: who runs the replies — a real answer, nothing sent and nothing learned', async () => {
  const s = setup({ claude: () => ABOUT }); s.deps.userId = async (jwt: string) => 'uid-' + jwt;
  s.deps.userDb = (jwt: string) => fakeDb({}, { rpc: { is_admin: () => jwt === 'admin', has_perm: ({ key }: any) => (jwt === 'cs' || (jwt === 'view' && key === 'cs.view') ? 'F' : 'N') } });
  const call = async (jwt: string, body: any) => { const r = await handler(new Request('https://x', { method: 'POST', headers: { authorization: 'Bearer ' + jwt }, body: JSON.stringify({ action: 'try', ...body }) }), s.deps); return [r.status, await r.json()] as [number, any]; };
  const [st, r] = await call('cs', { text: Q }); assertEquals([st, r.result, r.act, r.text, r.from], [200, 'ok', 'answer', ABOUT.reply, ['المعرض والفرع']]); assert(r.cost_usd > 0); assertEquals([s.book().source, s.book().created_by], ['tool', 'uid-cs']);
  assertEquals([s.graph.length, s.db.rows('ar_items').length, s.db.rows('ai_phrases').length, s.db.rows('ar_learned').length, s.db.rows('ar_runs').length], [0, ITEMS.length, 0, 0, 0]);
  assertEquals((await call('admin', { text: Q }))[0], 200); assertEquals((await call('view', { text: Q }))[0], 401); assertEquals((await call('cs', { text: '' }))[0], 400); assertEquals((await call('cs', { text: 'x'.repeat(501) }))[0], 400);
});
