// deno-lint-ignore-file no-explicit-any
// «الرد الآلي» phase 5 (docs/superpowers/plans/2026-12-06-autoreply-live.md decision 41): a maker's request on the makers' QR number — the
// details, «تأكيد», then the approval row (the item's roles × level) or, needing none, a request for the item's team; the tick tells him
// the decision (approved · rejected — the conversation to the team · done when the team's request is solved · expired → the team). No network.
import { assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { approvalsTick, toldLine } from '../_shared/ar-approvals.ts';
import { fakeDb } from '../_test/fakes.ts';

const NOW = '2026-12-13T10:00:00.000Z'; // noon in Cairo
const V = '00000000-0000-4000-8000-0000000005b1';
const MCONV = '00000000-0000-4000-8000-0000000005d7';
const WD = '00000000-0000-4000-8000-0000000005e1'; // «طلب سحب» — an approval by «الحسابات»
const DEL = '00000000-0000-4000-8000-0000000005e2'; // «حذف منتج» — no approval: the team
const AR = { live: false, liveFor: ['makers'], from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [],
  unk: { text: 'الفريق هيتواصل معاك', textEn: 'Our team will reach you', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } };

function setup(ar: Record<string, unknown> = AR, more: { approvals?: any[]; tickets?: any[] } = {}) {
  const db = fakeDb({
    settings: [{ section: 'ar', data: ar }, { section: 'cs', data: { auto: { daily: { wa1: 250, wa2: 150 } } } }],
    cs_channels: [{ id: 'wa2', name: 'واتساب المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected' }],
    vendors: [{ id: V, name: 'ورشة النول', phone: '01099900011' }],
    roles: [{ id: 'accounts', name: 'الحسابات' }, { id: 'vendors_followup', name: 'متابعة المبتكرين' }],
    cs_conversations: [{ id: MCONV, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V, external_id: '201099900011', status: 'مستنية ردنا', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000005f1', conversation_id: MCONV, kind: 'in', text: 'السلام عليكم', created_at: '2026-12-13T09:00:00.000Z' },
      { id: '00000000-0000-4000-8000-0000000005f2', conversation_id: MCONV, kind: 'in', text: 'تمام', created_at: '2026-12-13T09:10:00.000Z' }],
    notif_ext_out: [], ar_approvals: more.approvals ?? [], tickets: more.tickets ?? [], ticket_events: [],
    ar_items: [
      { id: WD, aud: 'makers', kind: 'req', name: 'طلب سحب', active: true, spec: { el: 'withdraw', d: 'add', keys: ['عايز اسحب'], keysEn: [], text: 'تمام يا {المبتكر} — قولّي المبلغ.', textEn: '', team: 'accounts', choices: [],
        approval: { on: true, roles: ['accounts'], level: 'manager', timeout: 15, after: ['admin', 'auto'], channels: ['bell', 'wa'] } } },
      { id: DEL, aud: 'makers', kind: 'req', name: 'حذف منتج', active: true, spec: { el: 'product', d: 'delete', keys: ['امسح منتجي'], keysEn: [], text: 'قولّي اسم المنتج.', textEn: '', team: 'vendors_followup', choices: [],
        approval: { on: false, roles: ['vendors_followup'], level: 'manager', timeout: 15, after: [], channels: ['bell'] } } },
    ],
  }, { rpc: {} });
  const deps = { env: {}, db, now: () => NOW, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch };
  const said = () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto').map((m: any) => String(m.text));
  const say = (text: string) => arInbound(deps as any, { conversationId: MCONV, channel: 'wa2', text });
  return { db, deps, said, say };
}

Deno.test('phase 5: «طلب سحب» — the details, «تأكيد», then the approval row for «الحسابات» (manager), never a phone in it', async () => {
  const { db, said, say } = setup();
  await say('عايز اسحب فلوسي');
  assertEquals(said()[0], 'تمام يا ورشة النول — قولّي المبلغ.');
  await say('5000 جنيه على رقم 01099998888');
  assertMatch(said()[1], /هبعت طلبك «طلب سحب» للفريق/); assertMatch(said()[1], /1\) تأكيد\n2\) إلغاء$/);
  assertEquals(said()[1].includes('01099998888'), false);
  await say('1');
  assertMatch(said()[2], /اتبعت/);
  const a = db.rows('ar_approvals'); assertEquals(a.length, 1);
  assertEquals([a[0].aud, a[0].vendor_id, a[0].title, a[0].level, a[0].roles, a[0].status, a[0].item_id], ['makers', V, 'طلب سحب', 'manager', ['accounts'], 'pending', WD]);
  assertMatch(a[0].answers.details, /^5000 جنيه/); assertEquals(String(a[0].answers.details).includes('01099998888'), false);
  assertEquals(Date.parse(a[0].timeout_at) - Date.parse(NOW), 15 * 60000);
  assertEquals(db.rows('tickets').length, 0);
});

Deno.test('phase 5: a request with no approval → a request for its team at once; «إلغاء» writes nothing', async () => {
  const s = setup(); await s.say('امسح منتجي'); await s.say('الكرسي الخشب'); await s.say('تأكيد');
  const t = s.db.rows('tickets'); assertEquals(t.length, 1); assertEquals([t[0].type, t[0].assignee_role, t[0].vendor_id], ['internal', 'متابعة المبتكرين', V]);
  assertMatch(t[0].description, /الكرسي الخشب/); assertEquals(s.db.rows('ar_approvals').length, 0); assertMatch(s.said()[2], /اتبعت للفريق/);
  const n = setup(); await n.say('امسح منتجي'); await n.say('الكرسي'); await n.say('إلغاء');
  assertEquals(n.db.rows('tickets').length + n.db.rows('ar_approvals').length, 0); assertMatch(n.said()[2], /لغيت الطلب/);
});

Deno.test('phase 5: the switch off for the makers — the request is logged only: nothing written', async () => {
  const s = setup({ ...AR, liveFor: [] });
  await s.say('عايز اسحب فلوسي');
  assertEquals(s.db.rows('ar_approvals').length + s.db.rows('tickets').length + s.said().length, 0);
});

const BASE = { aud: 'makers', conversation_id: MCONV, vendor_id: V, item_id: WD, title: 'طلب سحب', answers: { details: '5000' }, roles: ['accounts'], level: 'manager', channels: ['bell'], after: ['auto'], created_at: NOW, updated_at: NOW };
Deno.test('phase 5 tick: approved / rejected told once; rejected hands the conversation to the team; done after its request is solved; late + «auto» → the team', async () => {
  const s = setup(AR, { approvals: [{ ...BASE, id: 'a1', status: 'approved', ticket_id: 77, told: null, timeout_at: NOW },
    { ...BASE, id: 'a2', status: 'rejected', note: 'المبلغ أكبر من الرصيد', told: null, timeout_at: NOW },
    { ...BASE, id: 'a3', status: 'pending', told: null, timeout_at: '2026-12-13T09:00:00.000Z' }], tickets: [{ id: 77, type: 'internal', title: 'x', description: 'x', status: 'open' }] });
  const r1 = await approvalsTick(s.deps as any);
  assertEquals([r1.told, r1.expired, r1.done], [3, 1, 0]);
  assertEquals(s.said().length, 3);
  assertMatch(s.said()[0], /اتوافق على طلبك «طلب سحب»/);
  assertMatch(s.said()[1], /مانقدرش ننفّذ طلبك «طلب سحب».*المبلغ أكبر من الرصيد/);
  assertMatch(s.said()[2], /اتحوّل للفريق/);
  const st = s.db.rows('ar_states').find((x: any) => x.conversation_id === MCONV); assertEquals(st.flags.handed, true);
  assertEquals(s.db.row('ar_approvals', 'a3').status, 'expired');
  assertEquals(s.db.rows('tickets').length, 2); // the expired one's request for «الحسابات»
  // the next tick: nothing again
  const r2 = await approvalsTick(s.deps as any); assertEquals(r2.told, 0); assertEquals(s.said().length, 3);
  // the team solved its request → done and «تم»
  await s.db.from('tickets').update({ status: 'resolved' }).eq('id', 77);
  const r3 = await approvalsTick(s.deps as any); assertEquals([r3.done, r3.told], [1, 1]); assertMatch(s.said()[3], /^تم ✅/);
});

// Safwat 15 Dec (docs/superpowers/plans/2026-12-15-autoreply-switch.md decision 1): the outcome comes hours after the maker's message — on a
// chat the team closed meanwhile it used to stay `queued` for good on a QR number (the bridge's outbox hands out the open chats' rows
// only). The chat opens again «مستنية العميل» before the row is written, so the poke finds it open
Deno.test('phase 5 tick: the outcome on a chat closed meanwhile opens it again — before the row the bridge takes', async () => {
  const s = setup(AR, { approvals: [{ ...BASE, id: 'c1', status: 'approved', ticket_id: 78, told: null, timeout_at: NOW }], tickets: [{ id: 78, type: 'internal', title: 'x', description: 'x', status: 'open' }] });
  await s.db.from('cs_conversations').update({ status: 'اتحلت' }).eq('id', MCONV);
  const ops: string[] = []; const from = s.db.from.bind(s.db);
  (s.db as any).from = (t: string) => {
    const b: any = from(t); const ins = b.insert.bind(b); const upd = b.update.bind(b);
    b.insert = (v: any) => { ops.push(t + ':insert'); return ins(v); };
    b.update = (v: any) => { ops.push(t + ':update' + (v && v.status ? ':' + v.status : '')); return upd(v); };
    return b;
  };
  const r = await approvalsTick(s.deps as any);
  assertEquals(r.told, 1);
  assertEquals(s.db.row('cs_conversations', MCONV).status, 'مستنية العميل');
  const m = s.db.rows('cs_messages').find((x: any) => x.kind === 'auto');
  assertEquals(m.delivery, 'queued'); assertMatch(String(m.text), /اتوافق على طلبك/);
  const opened = ops.indexOf('cs_conversations:update:مستنية العميل'); const wrote = ops.indexOf('cs_messages:insert');
  assertEquals(opened >= 0 && wrote > opened, true);
  // an open chat is left as it is («مستنية ردنا» stays the team's)
  const o = setup(AR, { approvals: [{ ...BASE, id: 'c2', status: 'rejected', told: null, timeout_at: NOW }] });
  await approvalsTick(o.deps as any);
  assertEquals(o.db.row('cs_conversations', MCONV).status, 'مستنية ردنا');
});

Deno.test('phase 5 tick: the auto-reply off for the audience → not told («off»), never later', async () => {
  const s = setup({ ...AR, liveFor: [] }, { approvals: [{ ...BASE, id: 'b1', status: 'approved', told: null, timeout_at: NOW }] });
  const r = await approvalsTick(s.deps as any); assertEquals(r.off, 1); assertEquals(s.said().length, 0);
  assertEquals(s.db.row('ar_approvals', 'b1').told, 'off');
  assertEquals(toldLine('rejected', 'طلب {x} <b>', '0101234567890 مش هينفع', false).includes('0101234567890'), false);
});

// phase 7 (the security review — decision 43): the daily cap before the request — a number past its cap takes no request it couldn't confirm
Deno.test('phase 7: past the number\'s daily cap a confirmed request writes nothing (no ticket, no approval)', async () => {
  const s = setup(); await s.say('امسح منتجي'); await s.say('الكرسي الخشب');
  await s.db.from('settings').update({ data: { auto: { daily: { wa1: 250, wa2: 2 } } } }).eq('section', 'cs');
  const r = await s.say('تأكيد');
  assertEquals([r.result, r.code], ['skipped', 'cap']);
  assertEquals(s.db.rows('tickets').length, 0); assertEquals(s.db.rows('ar_approvals').length, 0);
});
