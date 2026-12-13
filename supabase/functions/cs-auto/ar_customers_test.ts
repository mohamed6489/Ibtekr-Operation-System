// deno-lint-ignore-file no-explicit-any
// «الرد الآلي» answers the team about the customers (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2b — decisions 36–37,
// _shared/ar-customers.js): cs.view = the page's own figures read as the member (0233's ar_member_customers — no phone, no address), the
// customer-service page's own filters, the period = the customers active in it, «{الوضع}» from his words else asked. No network.
import { assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const NOW = '2026-12-06T10:00:00.000Z'; // Sunday, noon in Cairo
const ME = '00000000-0000-4000-8000-00000000a101';
const TC = '00000000-0000-4000-8000-00000000d1c1';
const AR = { live: false, liveFor: ['team'], from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه المواعيد', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [],
  unk: { text: 'الفريق هيتواصل معاك', textEn: 'Our team will reach you', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } };
const T = (n: number, name: string, d: string, keys: string[], text: string) =>
  ({ id: '00000000-0000-4000-8000-0000000f' + String(n).padStart(4, '0'), aud: 'team', kind: 'ask', name, active: true, spec: { el: 'customers', d, modes: [], keys, keysEn: [], after: {}, text, choices: [], file: true } });
const C = (o: any) => ({ id: o.id, name: o.name, mood: o.mood ?? null, created_from: 'orders', created_at: o.created ?? '2026-01-01T10:00:00Z', orders: o.orders ?? 0, total: o.total ?? 0,
  last_order_at: o.lastOrder ?? null, refused: 0, returned: 0, open_complaints: 0, late_open: 0, conversations: 1, last_active_at: o.active ?? null,
  rating_sat: null, rating_manners: null, rating_count: 0, override_stars: null, payments: [], confirms: [], sources: [], channels: o.chans ?? [] });
const CUSTOMERS = [
  C({ id: 'c1', name: 'أحمد', orders: 12, total: 15000, lastOrder: '2026-12-02T09:00:00Z', active: '2026-12-05T09:00:00Z', chans: ['whatsapp'], created: '2026-12-01T08:00:00Z' }),
  C({ id: 'c2', name: 'بسمة', orders: 2, total: 3000, lastOrder: '2026-10-01T09:00:00Z', active: '2026-12-04T09:00:00Z', chans: ['messenger'] }),
  C({ id: 'c3', name: 'كريم', orders: 1, total: 800, lastOrder: '2026-09-01T09:00:00Z', active: '2026-09-02T09:00:00Z', chans: ['whatsapp'] }),
];

function setup(perm = 'F') {
  const db = fakeDb({
    settings: [{ section: 'ar', data: AR }, { section: 'cs', data: { auto: { daily: { wa1: 250, wa2: 150 } } } }, { section: 'general', data: { week: 'السبت' } }],
    cs_channels: [{ id: 'wa4', name: 'واتساب الفريق', audience: 'team', kind: 'qr', status: 'connected', cap_per_day: 200 }],
    profiles: [{ id: ME, name: 'منى', phone: '01011113333', role_id: 'cs', extra_roles: [], level: 'employee', manager_id: null, status: 'active' }],
    roles: [{ id: 'cs', name: 'خدمة العملاء' }],
    cs_conversations: [{ id: TC, seg: 'team', platform: 'whatsapp', channel: 'wa4', member_id: ME, external_id: '201011113333', status: 'مستنية ردنا', last_in_at: NOW }],
    cs_messages: [], notif_ext_out: [],
    ar_items: [
      T(1, 'كل العملاء', 'all', ['كل العملاء'], 'عندنا {العدد} عميل — منهم {الجداد} جداد ({الفترة}).'),
      T(2, 'العملاء حسب القناة', 'chans', ['العملاء حسب القناة', 'عملاء القناة'], '{العدد} عميل «{الوضع}» ({الفترة}) — منهم: {العملاء}.'),
      T(3, 'إجمالي الشراء', 'total', ['اجمالي الشراء', 'اشتروا باكتر من'], '{العدد} عميل «{الوضع}» ({الفترة}) — منهم: {العملاء}.'),
      T(4, 'آخر أوردر', 'last_order', ['اخر اوردر', 'مااشتروش من'], '{العدد} عميل «{الوضع}» ({الفترة}) — منهم: {العملاء}.'),
    ],
  }, { rpc: {
    member_perm_raw: ({ p_member, key }: any) => (p_member === ME && key === 'cs.view' ? perm : 'N'),
    ar_member_customers: ({ p_member }: any) => (p_member === ME && perm !== 'N' ? CUSTOMERS : []),
  }, storage: {} });
  const deps = { env: {}, db, now: () => NOW, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch };
  const sent = () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto').map((m: any) => String(m.text));
  return { db, deps, sent };
}
const ask = (deps: any, text: string) => arInbound(deps, { conversationId: TC, channel: 'wa4', text });

Deno.test('4c2b: no cs.view = «ده مش من صلاحياتك», the customers never read', async () => {
  const { db, deps } = setup('N');
  const r = await ask(deps, 'كل العملاء الشهر ده'); assertEquals(r.code, 'no_perm');
  assertEquals((db.calls as any[]).filter((c: any) => c.op === 'rpc' && c.name === 'ar_member_customers').length, 0);
});

Deno.test('4c2b: «كل العملاء» = all of them and the new ones made in the period', async () => {
  const { sent } = setup(); const s = setup(); await ask(s.deps, 'كل العملاء الشهر ده');
  assertEquals(s.sent()[0], 'عندنا 3 عميل — منهم 1 جداد (الشهر ده).'); assertEquals(sent().length, 0);
});

Deno.test('4c2b: a channel — named, else asked; the period = the customers active in it (كريم isn\'t)', async () => {
  const { deps, sent } = setup();
  const a = await ask(deps, 'العملاء حسب القناة'); assertEquals(a.code, 'choose_mode');
  assertMatch(sent()[0], /^تقصد أنهي؟\n\n1\) إكس\n2\) سناب شات\n3\) فيسبوك/);
  const s = setup(); await ask(s.deps, 'عملاء القناة واتساب الشهر ده');
  assertEquals(s.sent()[0], '1 عميل «واتساب» (الشهر ده) — منهم: أحمد.');
  const f = setup(); await ask(f.deps, 'عملاء القناة فيسبوك الشهر ده');
  assertEquals(f.sent()[0], '1 عميل «فيسبوك» (الشهر ده) — منهم: بسمة.', 'ماسنجر = فيسبوك');
});

Deno.test('4c2b: a typed filter needs its number; «من N يوم أو أكتر» needs no period', async () => {
  const { sent, deps } = setup(); await ask(deps, 'اجمالي الشراء');
  assertEquals(sent()[0], 'ابعتلي الرقم 🙏 زي «أكبر من 5000» أو «أصغر من 3».');
  const s = setup(); await ask(s.deps, 'اشتروا باكتر من 2000 الشهر ده');
  assertEquals(s.sent()[0], '2 عميل «أكبر من 2,000 ج.م» (الشهر ده) — منهم: أحمد، بسمة.');
  const o = setup(); await ask(o.deps, 'مااشتروش من 60 يوم');
  assertEquals(o.sent()[0], '2 عميل «من 60 يوم أو أكتر» (لحد النهارده) — منهم: بسمة، كريم.');
});
