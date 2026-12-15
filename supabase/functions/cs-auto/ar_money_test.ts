// deno-lint-ignore-file no-explicit-any
// «الرد الآلي» answers the team about money (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2 — decisions 29, 33–36,
// _shared/ar-read-money.ts): the accounts page's own numbers by accounts.view (P without «المرتبات»), the payroll by sensitive.salaries = F,
// a maker's net balance (his name asked for when not said), a product's maker price by sensitive.commission = F, and «محتاج شيت؟» → an
// Excel file in the private bucket sent as a link signed for an hour. No network.
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const NOW = '2026-12-06T10:00:00.000Z'; // Sunday, noon in Cairo
const ME = '00000000-0000-4000-8000-00000000a001'; const BOSS = '00000000-0000-4000-8000-00000000a002';
const TC = '00000000-0000-4000-8000-00000000d0c1'; const V1 = '00000000-0000-4000-8000-00000000b0c1'; const V2 = '00000000-0000-4000-8000-00000000b0c2';
const AR = { live: false, liveFor: ['team'], from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه المواعيد', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [],
  unk: { text: 'الفريق هيتواصل معاك', textEn: 'Our team will reach you', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } };
const T = (n: number, name: string, el: string, d: string, keys: string[], text: string, file = true) =>
  ({ id: '00000000-0000-4000-8000-0000000e' + String(n).padStart(4, '0'), aud: 'team', kind: 'ask', name, active: true, spec: { el, d, modes: [], keys, keysEn: [], after: {}, text, choices: [], file } });

function setup(perms: Record<string, string> = {}) {
  const db = fakeDb({
    settings: [{ section: 'ar', data: AR }, { section: 'cs', data: { auto: { daily: { wa1: 250, wa2: 150 } } } }, { section: 'general', data: { week: 'السبت' } },
      { section: 'hr', data: { payDay: 25 } }, { section: 'lists', data: {} }],
    cs_channels: [{ id: 'wa4', name: 'واتساب الفريق', audience: 'team', kind: 'qr', status: 'connected', cap_per_day: 200 }],
    profiles: [{ id: ME, name: 'سارة علي', phone: '01011112222', role_id: 'accounts', extra_roles: [], level: 'employee', manager_id: BOSS, status: 'active' },
      { id: BOSS, name: 'أحمد', role_id: 'accounts', extra_roles: [], level: 'manager', manager_id: null, status: 'active' }],
    roles: [{ id: 'accounts', name: 'الحسابات' }],
    cs_conversations: [{ id: TC, seg: 'team', platform: 'whatsapp', channel: 'wa4', member_id: ME, external_id: '201011112222', status: 'مستنية ردنا', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-00000000f0c1', conversation_id: TC, kind: 'in', text: 'قبلها', created_at: '2026-12-06T09:00:00.000Z' }],
    notif_ext_out: [],
    acc_expenses: [
      { id: 1, on_date: '2026-12-02', direction: 'withdraw', category: 'المصروفات', amount: 1500, voided_at: null },
      { id: 2, on_date: '2026-12-03', direction: 'withdraw', category: 'المرتبات', amount: 40000, voided_at: null },
      { id: 3, on_date: '2026-12-04', direction: 'deposit', category: 'المصروفات', amount: 300, voided_at: null },
      { id: 4, on_date: '2026-11-20', direction: 'withdraw', category: 'المصروفات', amount: 999, voided_at: null }, // last month
      { id: 5, on_date: '2026-12-05', direction: 'withdraw', category: 'المصروفات', amount: 700, voided_at: '2026-12-05T12:00:00Z' }, // voided
      { id: 8, on_date: '2026-12-05', direction: 'withdraw', category: 'المصروفات', amount: 650, voided_at: null, recovered_at: '2026-12-13T10:00:00Z' }, // 0250: «مصاريف مستردة» — no expense
      { id: 6, on_date: '2026-11-10', direction: 'withdraw', category: 'الاشتراكات', amount: 1200, sub_name: 'Canva', sub_ends: '2026-12-20', voided_at: null },
      { id: 7, on_date: '2026-06-01', direction: 'withdraw', category: 'الاشتراكات', amount: 5000, sub_name: 'Shopify', sub_ends: '2026-12-15', voided_at: null },
    ],
    acc_subscriptions: [{ name_key: 'shopify', status: 'paused', hold_until: null, deleted_at: null, cycle: null }],
    mkt_ad_stats: [{ platform: 'meta', level: 'campaign', object_id: 'c1', day: '2026-12-01', spend: 2000 }, { platform: 'meta', level: 'ad', object_id: 'a1', day: '2026-12-01', spend: 2000 },
      { platform: 'tiktok', level: 'campaign', object_id: 'c2', day: '2026-12-02', spend: 500 }],
    acc_account_moves: [
      { id: 1, account: 'حساب البنك', on_date: '2026-12-01', direction: 'deposit', amount: 10000, pair_id: null, voided_at: null },
      { id: 2, account: 'حساب البنك', on_date: '2026-12-02', direction: 'withdraw', amount: 3000, pair_id: 3, voided_at: null },
      { id: 3, account: 'أوبريشن', on_date: '2026-12-02', direction: 'deposit', amount: 3000, pair_id: 2, voided_at: null },
      { id: 4, account: 'أوبريشن', on_date: '2026-12-04', direction: 'withdraw', amount: 450, pair_id: null, voided_at: null },
    ],
    vendors: [{ id: V1, name: 'ورشة النول', archived_at: null }, { id: V2, name: 'Clay Home', archived_at: null }],
    dokan_balances: [{ vendor_id: V1, woo_vendor_id: 11, balance: 5000 }, { vendor_id: V2, woo_vendor_id: 12, balance: 800 }],
    acc_vendor_moves: [{ id: 1, vendor_id: V1, direction: 'withdraw', kind: 'عربون', amount: 1000, voided_at: null, settled_by: null }],
    acc_vendor_settlements: [],
    dokan_withdrawals: [{ id: 501, woo_vendor_id: 11, vendor_id: V1, amount: 2500, status: 'pending', requested_at: '2026-12-03T10:00:00' }],
    hr_payroll: [{ month: '2026-12-01', status: 'مراجعة' }],
    hr_payroll_lines: [{ month: '2026-12-01', member_id: ME, name: 'سارة', salary: 1, holdback: 0, paid: 1 }, { month: '2026-12-01', member_id: BOSS, name: 'أحمد', salary: 1, holdback: 0, paid: 1 }],
    products: [{ id: 77, sku: 'IBTART0999', name: 'كرسي خيزران', lang: 'ar', status: 'publish', trashed_at: null, price: 3450, sale_price: 3450, regular_price: 4200, vendor_id: V1, category_ids: [5], translation_ids: {} }],
    product_commissions: [], vendor_rates: [{ id: 1, vendor_id: V1, rate: 20, flat: 10, since: '2026-01-01', commission_type: 'fixed' }], woo_categories: [], vendor_category_rates: [],
    ar_items: [
      T(1, 'المصاريف', 'accounts', 'expenses', ['المصاريف', 'صرفنا كام'], '{الفترة}: المصاريف {إجمالي_المصاريف} — أكبر بند {أكبر_نوع}.'),
      T(2, 'المرتبات', 'accounts', 'payroll', ['كشف المرتبات'], 'كشف مرتبات {الشهر}: «{حالة_الكشف}» — يوم الصرف {يوم_الصرف}، و{عدد_الموظفين} على الكشف.'),
      T(3, 'الحساب الفعلي', 'accounts', 'actual', ['الحساب الفعلي', 'رصيد البنك', 'فلوسنا كام'], 'رصيد «{الحساب}» دلوقتي {الرصيد}.'),
      T(4, 'حسابات المبتكرين', 'makers', 'accounts', ['رصيد مبتكر'], 'رصيد {المبتكر} {الرصيد}، وآخر طلب سحب {طلب_السحب} — {حالة_الطلب}.'),
      T(5, 'المبيعات', 'accounts', 'sales', ['المبيعات'], '{الفترة}: المبيعات المكتملة {المبيعات_المكتملة} من {عدد_الأوردرات} أوردر · المرتجع {المرتجع}.'),
      T(6, 'سعر منتج', 'products', 'details', ['سعر منتج'], 'سعر {المنتج} ({SKU}): سعر البيع {السعر} · سعر المبتكر {سعر_المبتكر}.', false),
      T(7, 'عهدة التشغيل', 'custody', 'balance', ['العهده'], 'رصيد عهدة التشغيل {رصيد_العهدة} — آخر حركة: {آخر_حركة}.'),
      T(8, 'الحركة المالية', 'accounts', 'summary', ['دخل وطلع كام'], '{الفترة}: دخل {الإيداع} · طلع {السحب} · الصافي {الصافي}.'),
      T(9, 'الاشتراكات', 'accounts', 'subs', ['الاشتراكات'], '{العدد} اشتراك «{الوضع}» ({الفترة}) بإجمالي {إجمالي_القيمة} — أقرب تجديد: {أقرب_تجديد}.'),
      T(10, 'صرف الإعلانات', 'accounts', 'ads', ['صرف الاعلانات'], '{الفترة}: صرف الإعلانات {صرف_الإعلانات} على {المنصات}.'),
    ],
  }, { rpc: {
    member_perm_raw: ({ p_member, key }: any) => (p_member === ME ? (perms[key] ?? 'F') : 'N'),
    ar_member_sales: ({ p_member, p_from, p_to }: any) => (p_member === ME && p_from === '2026-12-01' && p_to === '2026-12-06'
      ? [{ grp: 'completed', orders: 12, sales: 84500 }, { grp: 'refunded', orders: 1, sales: 1200 }, { grp: 'placed', orders: 30, sales: 99999 }] : []),
  }, storage: {} });
  const deps = { env: {}, db, now: () => NOW, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch };
  const sent = () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto').map((m: any) => String(m.text));
  return { db, deps, sent };
}
const ask = (deps: any, text: string) => arInbound(deps, { conversationId: TC, channel: 'wa4', text });

Deno.test('4c2: the expenses of the period — P without the salaries, the voided and last month out, a deposit back, the platforms\' spend in «الإعلانات»', async () => {
  const { deps, sent } = setup({ 'accounts.view': 'P' });
  const r = await ask(deps, 'صرفنا كام الشهر ده'); assertEquals([r.what, r.result], ['ask', 'queued']);
  assertEquals(sent()[0], 'الشهر ده: المصاريف 3,700 ج.م — أكبر بند الإعلانات (2,500 ج.م).', '1,500 − 300 + Meta 2,000 + TikTok 500; no salaries for P');
  assertEquals(sent()[1], 'محتاج المعلومات دي في شيت؟\n\n1) أيوه\n2) لأ');
  const F = setup({ 'accounts.view': 'F' }); await ask(F.deps, 'صرفنا كام الشهر ده');
  assertEquals(F.sent()[0], 'الشهر ده: المصاريف 43,700 ج.م — أكبر بند المرتبات (40,000 ج.م).');
});

Deno.test('4c2 sheet: «أيوه» → the answer\'s rows as an .xlsx in «ar-sheets», a link signed for an hour; «لأ» = nothing', async () => {
  const { db, deps, sent } = setup({ 'accounts.view': 'P' });
  await ask(deps, 'صرفنا كام الشهر ده');
  const r = await ask(deps, 'ايوه'); assertEquals([r.what, r.result], ['sheet', 'queued']);
  const calls = db.calls as any[]; const up = calls.filter((c: any) => c.op === 'upload'); assertEquals(up.length, 1);
  assertEquals(up[0].table, 'ar-sheets'); assertMatch(up[0].args.path, /^2026-12-06\/[0-9a-f-]{36}\.xlsx$/);
  assertEquals(calls.find((c: any) => c.op === 'sign').args.seconds, 3600);
  assertMatch(sent()[2], /^اتفضل — المعلومات في الشيت ده 👇 \(اللينك شغّال ساعة\)\nhttps:\/\/signed\.test\/ar-sheets\/2026-12-06\//);
  const b = (await db.storage.from('ar-sheets').download(up[0].args.path)).data as Blob; const t = new TextDecoder().decode(new Uint8Array(await b.arrayBuffer()));
  assert(t.startsWith('PK')); assert(t.includes('المصاريف') && t.includes('الإعلانات') && !t.includes('المرتبات'), 'the rows the member may see');
  const G = setup({ 'accounts.view': 'P' }); await ask(G.deps, 'صرفنا كام الشهر ده');
  const n = await ask(G.deps, '2'); assertEquals([n.what, n.code], ['hold', 'sheet_no']); assertEquals(G.sent().length, 2);
});

Deno.test('4c2: the payroll for sensitive.salaries = F only — its state, pay day and head count, never a figure', async () => {
  const no = setup({ 'sensitive.salaries': 'P' }); const r = await ask(no.deps, 'كشف المرتبات'); assertEquals(r.code, 'no_perm');
  const { sent } = setup({ 'sensitive.salaries': 'F' }); const s2 = setup({ 'sensitive.salaries': 'F' }); await ask(s2.deps, 'كشف المرتبات');
  assertEquals(s2.sent()[0], 'كشف مرتبات ديسمبر 2026: «في المراجعة» — يوم الصرف 25 ديسمبر، و2 على الكشف.'); assertEquals(sent().length, 0);
});

Deno.test('4c2: an account — named, else which one (the six — 0262 adds InstaPay); its balance by its moves; the custody and the summary (our own transfers out)', async () => {
  const { deps, sent } = setup();
  const c = await ask(deps, 'فلوسنا كام'); assertEquals(c.code, 'choose_mode');
  assertMatch(sent()[0], /^تقصد أنهي؟\n\n1\) حساب البنك\n2\) حساب بوسطة\n3\) حساب باي موب\n4\) المحفظة الإلكترونية\n5\) حساب انستاباي\n6\) عهدة التشغيل \(أوبريشن\)$/);
  await ask(deps, '1'); assertEquals(sent()[1], 'رصيد «حساب البنك» دلوقتي 7,000 ج.م.');
  const k = setup(); await ask(k.deps, 'العهده');
  assertEquals(k.sent()[0], 'رصيد عهدة التشغيل 2,550 ج.م — آخر حركة: سحب 450 ج.م يوم 4 ديسمبر.');
  const s = setup(); await ask(s.deps, 'دخل وطلع كام الشهر ده');
  assertEquals(s.sent()[0], 'الشهر ده: دخل 10,000 ج.م · طلع 450 ج.م · الصافي 9,550 ج.م.', 'the bank → custody transfer is neither in nor out');
});

Deno.test('4c2: a maker\'s balance — his name asked for once, then his net (Dokan − the unsettled) and his last withdrawal', async () => {
  const { deps, sent } = setup();
  const a = await ask(deps, 'رصيد مبتكر'); assertEquals(a.code, 'need_maker'); assertEquals(sent()[0], 'ابعتلي اسم المبتكر 🙏');
  const b = await ask(deps, 'ورشة النول'); assertEquals([b.what, b.result], ['ask', 'queued']);
  assertEquals(sent()[1], 'رصيد ورشة النول 4,000 ج.م ليك، وآخر طلب سحب 2,500 ج.م — طلب جديد.');
  const c = setup(); await ask(c.deps, 'رصيد مبتكر'); await ask(c.deps, 'حد مش موجود');
  assertEquals(c.sent()[1], 'مالقيتش مبتكر بالاسم ده 🙏 ابعتلي اسمه زي ما هو على السيستم.');
});

Deno.test('4c2: the sales are accounts_sales read as the member (ar_member_sales); the subscriptions ahead skip a paused one; the ads by platform', async () => {
  const { deps, sent } = setup();
  await ask(deps, 'المبيعات الشهر ده'); assertEquals(sent()[0], 'الشهر ده: المبيعات المكتملة 84,500 ج.م من 12 أوردر · المرتجع 1,200 ج.م.');
  const s = setup(); await ask(s.deps, 'الاشتراكات اللي هتتجدد الشهر ده');
  assertEquals(s.sent()[0], '1 اشتراك «قرب يتجدد» (الشهر ده) بإجمالي 1,200 ج.م — أقرب تجديد: Canva — 20 ديسمبر.', 'Shopify is paused');
  const a = setup(); await ask(a.deps, 'صرف الاعلانات الشهر ده');
  assertEquals(a.sent()[0], 'الشهر ده: صرف الإعلانات 2,500 ج.م على ميتا 2,000 ج.م، تيك توك 500 ج.م.', 'the campaigns\' level only');
});

Deno.test('4c2: a product\'s price — its maker price for sensitive.commission = F only; no sheet question on it (file: false)', async () => {
  const no = setup({ 'sensitive.commission': 'N' }); await ask(no.deps, 'سعر منتج IBTART0999');
  assertEquals(no.sent(), ['سعر كرسي خيزران (IBTART0999): سعر البيع 3,450 ج.م · سعر المبتكر مش من صلاحياتك.']);
  const ok = setup(); await ask(ok.deps, 'سعر منتج IBTART0999');
  assertEquals(ok.sent(), ['سعر كرسي خيزران (IBTART0999): سعر البيع 3,450 ج.م · سعر المبتكر 2,750 ج.م.'], '3,450 − (20% + 10)');
});
