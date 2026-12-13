// deno-lint-ignore-file no-explicit-any
// «الرد الآلي» answers the team's last inquiries (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2b2 — decision 40,
// _shared/ar-read-more.ts): the messages as he sees them (0247's ar_member_convs — no name, no words), an assistant's notes only when he
// may see it (0247's ar_member_agent_can), the links (settings.view), the team's updates (hr.view P = him and his own). No network.
import { assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const NOW = '2026-12-13T10:00:00.000Z'; // Sunday, noon in Cairo
const ME = '00000000-0000-4000-8000-00000000b101';
const HIM = '00000000-0000-4000-8000-00000000b102'; // works under me
const OTHER = '00000000-0000-4000-8000-00000000b103';
const TC = '00000000-0000-4000-8000-00000000d2c1';
const AR = { live: false, liveFor: ['team'], from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه المواعيد', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [],
  unk: { text: 'الفريق هيتواصل معاك', textEn: 'Our team will reach you', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } };
const T = (n: number, el: string, d: string, keys: string[], text: string) =>
  ({ id: '00000000-0000-4000-8000-0000000e' + String(n).padStart(4, '0'), aud: 'team', kind: 'ask', name: el + '.' + d, active: true, spec: { el, d, modes: [], keys, keysEn: [], after: {}, text, choices: [], file: false } });
const ago = (min: number) => new Date(Date.parse(NOW) - min * 60000).toISOString();
const CONVS = [
  { id: 'v1', platform: 'whatsapp', channel: 'wa1', status: 'مستنية ردنا', unread: 1, waiting_since: ago(130), last_in_at: ago(130) },
  { id: 'v2', platform: 'instagram', channel: null, status: 'مستنية ردنا', unread: 0, waiting_since: ago(20), last_in_at: ago(20) },
  { id: 'v3', platform: 'messenger', channel: null, status: 'جديدة', unread: 2, waiting_since: null, last_in_at: ago(5) },
];

function setup(o: { perm?: Record<string, string>; agent?: boolean; convs?: any[] } = {}) {
  const perm = o.perm ?? { 'cs.view': 'F', 'settings.view': 'F', 'hr.view': 'F' };
  const db = fakeDb({
    settings: [{ section: 'ar', data: AR }, { section: 'cs', data: { sla_late_min: 60, auto: { daily: { wa1: 250, wa2: 150 } } } }, { section: 'general', data: { week: 'السبت' } },
      { section: 'integrations', data: { paused: { ads_tiktok: '2026-12-20T10:00:00Z', openai: '2026-12-01T10:00:00Z' } } }],
    cs_channels: [{ id: 'wa4', name: 'واتساب الفريق', audience: 'team', kind: 'qr', status: 'connected', cap_per_day: 200 }],
    profiles: [{ id: ME, name: 'منى', phone: '01011114444', role_id: 'cs', extra_roles: [], level: 'manager', manager_id: null, status: 'active' },
      { id: HIM, name: 'كريم', role_id: 'cs', extra_roles: [], level: 'employee', manager_id: ME, status: 'active' },
      { id: OTHER, name: 'سارة', role_id: 'ops', extra_roles: [], level: 'employee', manager_id: null, status: 'active' }],
    roles: [{ id: 'cs', name: 'خدمة العملاء' }],
    cs_conversations: [{ id: TC, seg: 'team', platform: 'whatsapp', channel: 'wa4', member_id: ME, external_id: '201011114444', status: 'مستنية ردنا', last_in_at: NOW }],
    cs_messages: [], notif_ext_out: [],
    ai_agents: [{ id: 'dev', name: 'المبرمج الذكي' }, { id: 'manager', name: 'المدير العام' }],
    ai_agent_notes: [
      { id: 1, agent: 'dev', title: 'تحديث ووردبريس 6.9 متاح', ref: 'dev:wp:core', created_at: ago(60) },
      { id: 2, agent: 'dev', title: 'مهمة مجدولة وقفت', ref: 'dev:cron:busy', created_at: ago(30) },
      { id: 3, agent: 'manager', title: 'قاعدة اتضافت للميديا باير', ref: 'upd:rule:add:x', created_at: ago(90) }],
    mkt_ad_objects: [{ platform: 'google', kind: 'account', meta: { error: 'auth' }, updated_at: ago(300) }],
    woo_sync_log: [],
    hr_attendance: [{ id: 1, member_id: HIM, day: '2026-12-13', in_at: ago(120), out_at: null }, { id: 2, member_id: OTHER, day: '2026-12-13', in_at: ago(100), out_at: null },
      { id: 3, member_id: ME, day: '2026-12-12', in_at: '2026-12-12T07:00:00Z', out_at: '2026-12-12T15:00:00Z' }],
    sync_state: [{ key: 'team_changes', value: { L: [{ k: 'member_add', id: OTHER, n: 'سارة', at: ago(1440) }] } }],
    ar_items: [
      T(1, 'messages', 'customers', ['رسايل العملاء', 'رسايل العملاء المتاخره'], '{العدد} محادثة عملاء «{الوضع}» على {القنوات} — أقدمها من {أقدم_رسالة}.'),
      T(2, 'ai', 'info', ['اعطال النظام', 'تحديثات ووردبريس'], '«{الوضع}» من {المساعد_المختص} ({الفترة}): {الملخص}.'),
      T(3, 'ai', 'update', ['تحديثات المساعدين', 'قاعده اتضافت'], '{الفترة}: {العدد} «{الوضع}» — عند {المساعد_المختص}.'),
      T(4, 'system', 'links', ['الربط بالمنصات', 'منصه وقفت', 'موقوف مؤقتا'], '«{الوضع}»: {المنصات_الواقفة} — من {من_إمتى}.'),
      T(5, 'team', 'update', ['تحديثات الفريق', 'مين حاضر', 'عضو اتضاف'], '{الفترة}: {العدد} «{الوضع}» — {الأعضاء}.'),
    ],
  }, { rpc: {
    member_perm_raw: ({ p_member, key }: any) => (p_member === ME ? perm[key] ?? 'N' : 'N'),
    ar_member_convs: ({ p_member }: any) => (p_member === ME && (perm['cs.view'] ?? 'N') !== 'N' ? (o.convs ?? CONVS) : []),
    ar_member_agent_can: ({ p_member }: any) => p_member === ME && o.agent !== false,
    storage_usage: () => ({ db_bytes: 0, files_bytes: 0 }),
  }, storage: {} });
  const deps = { env: {}, db, now: () => NOW, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch };
  const sent = () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto').map((m: any) => String(m.text));
  return { db, deps, sent };
}
const ask = (deps: any, text: string) => arInbound(deps, { conversationId: TC, channel: 'wa4', text });

Deno.test('4c2b2: the messages — the conversations he sees, by platform and the oldest wait, never a name', async () => {
  const s = setup(); await ask(s.deps, 'رسايل العملاء');
  assertEquals(s.sent()[0], '2 محادثة عملاء «مستنية ردنا» على واتساب · إنستجرام — أقدمها من ساعتين.');
  const l = setup(); await ask(l.deps, 'رسايل العملاء المتاخره');
  assertEquals(l.sent()[0], '1 محادثة عملاء «متأخرة» على واتساب — أقدمها من ساعتين.');
  const n = setup({ perm: {} }); const r = await ask(n.deps, 'رسايل العملاء'); assertEquals(r.code, 'no_perm');
  assertEquals((n.db.calls as any[]).filter((c: any) => c.op === 'rpc' && c.name === 'ar_member_convs').length, 0);
  const e = setup({ convs: [] }); await ask(e.deps, 'رسايل العملاء'); assertEquals(e.sent()[0], 'مفيش محادثات «مستنية ردنا» دلوقتي 👌');
});

Deno.test('4c2b2: the assistants — only one he may see; the period asked; the notes of the mode', async () => {
  const s = setup(); const a = await ask(s.deps, 'اعطال النظام'); assertEquals(a.code, 'choose_period');
  const p = setup(); await ask(p.deps, 'اعطال النظام النهارده');
  assertEquals(p.sent()[0], '«أعطال النظام» من المبرمج الذكي (النهارده): 1 تنبيه — آخرها: مهمة مجدولة وقفت.');
  const w = setup(); await ask(w.deps, 'تحديثات ووردبريس النهارده');
  assertMatch(w.sent()[0], /تحديث ووردبريس 6\.9 متاح/);
  const u = setup(); await ask(u.deps, 'قاعده اتضافت النهارده');
  assertEquals(u.sent()[0], 'النهارده: 1 «القواعد» — عند المدير العام.');
  const no = setup({ agent: false }); const r = await ask(no.deps, 'اعطال النظام النهارده'); assertEquals(r.code, 'no_perm');
});

Deno.test('4c2b2: the links — what stopped, what is paused (the past pause not counted), settings.view only', async () => {
  const s = setup(); await ask(s.deps, 'منصه وقفت');
  assertEquals(s.sent()[0], '«الربط الواقف»: إعلانات جوجل — من 13/12.');
  const p = setup(); await ask(p.deps, 'موقوف مؤقتا');
  assertEquals(p.sent()[0], 'موقوف مؤقتًا: إعلانات تيك توك — لحد 20/12 ⏸️');
  const n = setup({ perm: { 'cs.view': 'F' } }); const r = await ask(n.deps, 'منصه وقفت'); assertEquals(r.code, 'no_perm');
});

Deno.test('4c2b2: the team — on shift now needs no period; P = him and the ones he manages; the members\' changes from the team log', async () => {
  const s = setup(); await ask(s.deps, 'مين حاضر');
  assertEquals(s.sent()[0], 'دلوقتي: 2 «في الدوام دلوقتي» — كريم، سارة.');
  const p = setup({ perm: { 'hr.view': 'P' } }); await ask(p.deps, 'مين حاضر');
  assertEquals(p.sent()[0], 'دلوقتي: 1 «في الدوام دلوقتي» — كريم.', 'سارة is not his');
  const a = setup(); await ask(a.deps, 'عضو اتضاف الاسبوع ده');
  assertEquals(a.sent()[0], 'الأسبوع ده: 1 «اتضافوا للفريق» — سارة.');
});
