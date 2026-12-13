// deno-lint-ignore-file no-explicit-any
// «الرد الآلي» answers the team (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c1 — decisions 30–32, _shared/ar-read-team.ts):
// the member's page permission first (N = «ده مش من صلاحياتك», nothing read), «{الوضع}» from his words or asked, then the period,
// the requests he may see only, his own attendance and his own notifications. No network.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const NOW = '2026-12-06T10:00:00.000Z'; // Sunday, noon in Cairo
const ME = '00000000-0000-4000-8000-00000000a001'; const BOSS = '00000000-0000-4000-8000-00000000a002'; const OTHER = '00000000-0000-4000-8000-00000000a003';
const TC = '00000000-0000-4000-8000-00000000d0c1'; const V1 = '00000000-0000-4000-8000-00000000b0c1';
const AR = { live: false, liveFor: ['team'], from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه المواعيد', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [],
  unk: { text: 'الفريق هيتواصل معاك', textEn: 'Our team will reach you', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } };
const T = (n: number, name: string, el: string, d: string, keys: string[], text: string) =>
  ({ id: '00000000-0000-4000-8000-0000000c' + String(n).padStart(4, '0'), aud: 'team', kind: 'ask', name, active: true, spec: { el, d, modes: [], keys, keysEn: [], after: {}, text, choices: [] } });

function setup(perms: Record<string, string> = {}) {
  const db = fakeDb({
    settings: [{ section: 'ar', data: AR }, { section: 'cs', data: { auto: { daily: { wa1: 250, wa2: 150 } } } }, { section: 'general', data: { week: 'السبت' } }],
    cs_channels: [{ id: 'wa4', name: 'واتساب الفريق', audience: 'team', kind: 'qr', status: 'connected', cap_per_day: 200 }],
    profiles: [{ id: ME, name: 'سارة علي', phone: '01011112222', role_id: 'ops', extra_roles: [], level: 'employee', manager_id: BOSS, status: 'active' },
      { id: BOSS, name: 'أحمد', role_id: 'ops', extra_roles: [], level: 'manager', manager_id: null, status: 'active' },
      { id: OTHER, name: 'منى', role_id: 'cs', extra_roles: [], level: 'employee', manager_id: null, status: 'active' }],
    roles: [{ id: 'ops', name: 'العمليات والشحن' }, { id: 'cs', name: 'خدمة العملاء' }],
    cs_conversations: [{ id: TC, seg: 'team', platform: 'whatsapp', channel: 'wa4', member_id: ME, external_id: '201011112222', status: 'مستنية ردنا', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-00000000f0c1', conversation_id: TC, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' }],
    notif_ext_out: [],
    orders: [
      { id: 900, number: '184001', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', confirm_at: '2026-12-02', placed_at: '2026-12-02T10:00:00.000Z', total: 3000, deposit: 500, deleted_at: null },
      { id: 901, number: '184002', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', confirm_at: '2026-11-03', placed_at: '2026-11-03T10:00:00.000Z', total: 9000, deposit: 1000, deleted_at: null },
      { id: 902, number: '184003', status: 'ملغي', confirm: 'غير مؤكد', confirm_at: null, placed_at: '2026-12-04T10:00:00.000Z', total: 700, deposit: 0, deleted_at: null },
      { id: 903, number: '184004', status: 'جاري التنفيذ', confirm: 'غير مؤكد', confirm_at: null, placed_at: '2026-12-05T10:00:00.000Z', total: 1200, deposit: 0, deleted_at: null },
      { id: 904, number: '150001', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', confirm_at: '2026-07-01', placed_at: '2026-07-01T10:00:00.000Z', total: 100, deposit: 0, deleted_at: null }, // legacy
    ],
    order_items: [{ id: 30, order_id: 900, sub_order_id: 3, vendor_id: V1, product_id: 55, name: 'كرسي', qty: 2, total: 3000, status: 'قيد التنفيذ', expected_at: null, removed: false },
      { id: 31, order_id: 901, sub_order_id: 4, vendor_id: V1, product_id: null, name: 'سجادة', qty: 1, total: 9000, status: 'مؤكد', expected_at: null, removed: false }],
    sub_orders: [{ id: 3, order_id: 900, vendor_id: V1, woo_order_id: 184011, woo_status: 'processing' }, { id: 4, order_id: 901, vendor_id: V1, woo_order_id: 184021, woo_status: 'processing' }],
    product_lead_days: [{ product_id: 55, days: 2 }], vendors: [{ id: V1, name: 'ورشة النول', lead_days: 7 }],
    tickets: [
      { id: 7, status: 'open', assignee_role: 'العمليات والشحن', assignee_member: null, created_by: OTHER, members: [], follow_up: '2026-12-01', created_at: '2026-12-01T10:00:00Z' },
      { id: 8, status: 'in_progress', assignee_role: 'خدمة العملاء', assignee_member: ME, created_by: OTHER, members: [], follow_up: null, created_at: '2026-12-03T10:00:00Z' },
      { id: 9, status: 'open', assignee_role: 'خدمة العملاء', assignee_member: null, created_by: OTHER, members: [], follow_up: null, created_at: '2026-12-04T10:00:00Z' }, // not hers
    ],
    hr_attendance: [{ member_id: ME, day: '2026-12-01', in_at: '2026-12-01T07:00:00Z', out_at: '2026-12-01T15:00:00Z' },
      { member_id: ME, day: '2026-12-02', in_at: '2026-12-02T07:00:00Z', out_at: '2026-12-02T11:00:00Z' },
      { member_id: ME, day: '2026-12-06', in_at: '2026-12-06T08:00:00Z', out_at: null },
      { member_id: OTHER, day: '2026-12-03', in_at: '2026-12-03T07:00:00Z', out_at: '2026-12-03T19:00:00Z' }],
    hr_holidays: [], hr_requests: [],
    alerts: [{ id: 1, user_id: ME, title: 'طلب جديد لدورك 01099998888', at: '2026-12-05T08:00:00Z', read_at: null },
      { id: 2, user_id: ME, title: 'اتقرت', at: '2026-12-04T08:00:00Z', read_at: null },
      { id: 3, user_id: OTHER, title: 'مش ليها', at: '2026-12-05T09:00:00Z', read_at: null }],
    alert_reads: [{ alert_id: 2, user_id: ME, read_at: '2026-12-04T09:00:00Z' }],
    ar_items: [
      T(1, 'حالة الأوردرات', 'orders', 'status', ['حالة الاوردرات', 'الاوردرات الملغيه'], '{العدد} أوردر «{الوضع}» ({الفترة}) بإجمالي {إجمالي_القيمة}: {أرقام_الأوردرات}.'),
      T(2, 'حالة التأكيد', 'orders', 'confirm', ['الاوردرات المؤكده'], '{العدد} أوردر «{الوضع}» ({الفترة}) — إجمالي {إجمالي_القيمة} والعربون {العربون}: {أرقام_الأوردرات}.'),
      T(3, 'طلبات مستنياني', 'tickets', 'kind', ['طلبات مستنياني'], 'عندك {المفتوحة} طلبات مفتوحة لدورك ({المتأخرة} متأخر) · و{المستنياك} مستنيينك إنت.'),
      T(4, 'حضوري', 'team', 'state', ['حضوري'], '{الفترة}: اشتغلت {الساعات} ساعة من {المطلوب} — والغياب: {الغياب}.'),
      T(6, 'ملخص اليوم', 'daily', 'summary', ['ملخص اليوم'], 'ملخص النهارده يا {العضو}: {الأوردرات_الجديدة} أوردر جديد · {المتأخر} متأخر · {القابل_للتأخير} قابل للتأخير · {المستني_موافقتك} مستني موافقتك.'),
      T(7, 'حالة التصنيع', 'makers', 'making', ['حالة التصنيع'], '{العدد} «{الوضع}» عند {المبتكرين} ({الفترة}) — {القطع}.'),
      T(5, 'إشعاراتي', 'mine', 'personal', ['اشعاراتي'], 'عندك {العدد} إشعارات «{الوضع}» ({الفترة}) — آخرها: {آخر_إشعار}.'),
    ],
  }, { rpc: {
    member_perm_raw: ({ p_member, key }: any) => (p_member === ME ? (perms[key] ?? 'F') : 'N'),
    hr_member_dows: () => [1, 2, 3, 4, 7], hr_day_minutes: () => 480,
  } });
  const deps = { env: {}, db, now: () => NOW, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch };
  const sent = () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto').map((m: any) => String(m.text));
  return { db, deps, sent };
}
const ask = (deps: any, text: string) => arInbound(deps, { conversationId: TC, channel: 'wa4', text });

Deno.test('4c: no view permission on the page → «ده مش من صلاحياتك» and nothing read; his own attendance needs none', async () => {
  const { db, deps, sent } = setup({ 'orders.view': 'N' });
  const r = await ask(deps, 'الاوردرات الملغيه الشهر ده'); assertEquals(r.code, 'no_perm');
  assertEquals(sent()[0], 'ده مش من صلاحياتك يا سارة 🙏 لو محتاجه كلّم مديرك.');
  const h = await ask(deps, 'حضوري الشهر ده'); assertEquals([h.what, h.result], ['ask', 'queued']);
  assertEquals(sent()[1], 'الشهر ده: اشتغلت 14 ساعة من 32 — والغياب: يوم واحد.', 'Dec 1·2·6 worked (8 + 4 + 2 so far), Dec 3 absent; Fri/Sat off');
  assertEquals(db.rows('ar_runs').filter((x: any) => x.code === 'no_perm').length, 1);
});

Deno.test('4c: «{الوضع}» from his words with the period; no mode said = asked, kept while the period is asked next', async () => {
  const { deps, sent } = setup();
  await ask(deps, 'الاوردرات الملغيه الشهر ده'); assertEquals(sent()[0], '1 أوردر «ملغية» (الشهر ده) بإجمالي 700 ج.م: #184003.');
  const c = await ask(deps, 'الاوردرات المؤكده'); assertEquals(c.code, 'choose_mode');
  assert(sent()[1].startsWith('تقصد أنهي؟') && sent()[1].includes('3) مؤكدة بعربون'), sent()[1]);
  const p = await ask(deps, '3'); assertEquals(p.code, 'choose_period'); assert(sent()[2].includes('2) الشهر ده'), sent()[2]);
  await ask(deps, '2'); assertEquals(sent()[3], '1 أوردر «مؤكدة بعربون» (الشهر ده) — إجمالي 3,000 ج.م والعربون 500 ج.م: #184001.', 'not November\'s, not the imported old one');
  // nothing in the mode = its plain line, never «0 أوردر: .»
  await ask(deps, 'الاوردرات المؤكده في انتظار الرد النهارده'); assertEquals(sent()[4], 'مفيش حاجة «في انتظار الرد» النهارده 👌');
});

Deno.test('4c: the requests he may see only (his role\'s, his own); his own notifications — unread by alerts.read_at and alert_reads, no phone', async () => {
  const { deps, sent } = setup({ 'tickets.view': 'P' });
  await ask(deps, 'طلبات مستنياني'); assertEquals(sent()[0], 'عندك 1 طلبات مفتوحة لدورك (1 متأخر) · و1 مستنيينك إنت.');
  await ask(deps, 'اشعاراتي الشهر ده'); assertEquals(sent()[1], 'عندك 1 إشعارات «مش مقروءة» (الشهر ده) — آخرها: طلب جديد لدورك.');
});

Deno.test('4c: the day\'s summary and the makers\' making — each line on its own making days (the product\'s, else the maker\'s)', async () => {
  const { deps, sent } = setup();
  await ask(deps, 'ملخص اليوم'); assertEquals(sent()[0], 'ملخص النهارده يا سارة: 0 أوردر جديد · 2 متأخر · 0 قابل للتأخير · 0 مستني موافقتك.', '184001 on 2 making days, 184002 on 7; the imported one never');
  await ask(deps, 'حالة التصنيع المتأخر الشهر ده'); assertEquals(sent()[1], '1 «متأخر» عند ورشة النول (الشهر ده) — قطعتين.', 'November\'s late line is outside the month');
  const n = await ask(deps, 'حالة التصنيع اتلغى النهارده'); assertEquals(n.code, 'nothing'); assertEquals(sent()[2], 'مفيش حاجة «اتلغى» النهارده 👌');
});

// «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): the shipments by stage — the open ones now, «stuck» = failed or > 3 days
Deno.test('4c: «الأوردرات الرئيسية › حالة الشحن» — the stage from his words, the open shipments now, the company most of them are with', async () => {
  const { db, deps, sent } = setup();
  await db.from('ar_items').insert(T(9, 'حالة الشحن', 'orders', 'ship', ['الشحنات'], 'عندك {العدد} شحنة «{الوضع}» — أغلبهم مع {شركة_الشحن}: {أرقام_الأوردرات}.'));
  await db.from('shipping_companies').insert({ id: 'bosta', name: 'بوسطة' });
  await db.from('order_tracking').insert([
    { order_id: 900, company: 'bosta', tracking: 'T1', stage: 'out', stage_at: '2026-12-06T07:00:00Z', started_at: '2026-12-04T10:00:00Z', finished_at: null },
    { order_id: 901, company: 'bosta', tracking: 'T2', stage: 'transit', stage_at: '2026-12-01T07:00:00Z', started_at: '2026-11-30T10:00:00Z', finished_at: null },
    { order_id: 904, company: 'bosta', tracking: 'T3', stage: 'out', stage_at: '2026-12-06T07:00:00Z', started_at: '2026-12-04T10:00:00Z', finished_at: null }]); // a legacy order
  const r = await ask(deps, 'الشحنات اللي خرجت للتوصيل'); assertEquals([r.what, r.result], ['ask', 'queued']);
  assertEquals(sent()[0], 'عندك 1 شحنة «خرجت للتوصيل» — أغلبهم مع بوسطة: #184001.');
  const s = await ask(deps, 'الشحنات الواقفة'); assertEquals(s.result, 'queued');
  assertEquals(sent()[1], 'عندك 1 شحنة «متأخر / مشكلة» — أغلبهم مع بوسطة: #184002.', 'in transit 5 days');
});
