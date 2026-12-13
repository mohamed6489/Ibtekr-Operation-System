// deno-lint-ignore-file no-explicit-any
// «قواعد المحادثة» (Safwat 13 Dec — docs/superpowers/plans/2026-12-06-autoreply-live.md decision 44): each group's own rules from the
// settings row «ar».rules — at most N requests a day from one conversation (past it: no request is taken, the team carries on), and
// the same reply not again inside its gap (the conversation stays the team's). 0 = no limit. No network.
import { assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { arInbound, convRules } from '../_shared/ar-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const NOW = '2026-12-13T10:00:00.000Z'; // noon in Cairo
const V = '00000000-0000-4000-8000-0000000006b1';
const MCONV = '00000000-0000-4000-8000-0000000006d7';
const DEL = '00000000-0000-4000-8000-0000000006e2'; // «حذف منتج» — no approval: a request for the team
const HI = '00000000-0000-4000-8000-0000000006e3'; // a plain reply
const AR = { live: false, liveFor: ['makers'], from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه', silenceH: 2, maxChain: 9, handoff: ['كلم حد'], dict: [],
  unk: { text: 'الفريق هيتواصل معاك', textEn: 'Our team will reach you', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } };

function setup(rules: unknown, runs: any[] = []) {
  const db = fakeDb({
    settings: [{ section: 'ar', data: { ...AR, rules } }, { section: 'cs', data: { auto: { daily: { wa1: 250, wa2: 150 } } } }],
    cs_channels: [{ id: 'wa2', name: 'واتساب المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected' }],
    vendors: [{ id: V, name: 'ورشة النول', phone: '01099900011' }],
    roles: [{ id: 'vendors_followup', name: 'متابعة المبتكرين' }],
    cs_conversations: [{ id: MCONV, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', vendor_id: V, external_id: '201099900011', status: 'مستنية ردنا', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000006f1', conversation_id: MCONV, kind: 'in', text: 'السلام عليكم', created_at: '2026-12-13T09:00:00.000Z' }],
    notif_ext_out: [], ar_approvals: [], tickets: [], ticket_events: [], ar_runs: runs,
    ar_items: [
      { id: DEL, aud: 'makers', kind: 'req', name: 'حذف منتج', active: true, spec: { el: 'product', d: 'delete', keys: ['امسح منتجي'], keysEn: [], text: 'قولّي اسم المنتج.', textEn: '', team: 'vendors_followup', choices: [],
        approval: { on: false, roles: ['vendors_followup'], level: 'manager', timeout: 15, after: [], channels: ['bell'] } } },
      { id: HI, aud: 'makers', kind: 'reply', name: 'مواعيد الشغل', active: true, spec: { keys: ['مواعيدكم'], keysEn: [], text: 'من 9 لـ 10 بالليل.', textEn: '', first: false, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } },
    ],
  }, { rpc: {} });
  const deps = { env: {}, db, now: () => NOW, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch };
  const said = () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto').map((m: any) => String(m.text));
  const say = (text: string) => arInbound(deps as any, { conversationId: MCONV, channel: 'wa2', text });
  return { db, said, say };
}
// a request already taken today from this conversation (what the engine logs on «تأكيد»)
const taken = (n: number) => Array.from({ length: n }, (_, i) => ({ id: '00000000-0000-4000-8000-00000000070' + i, aud: 'makers', channel: 'wa2', conversation_id: MCONV, item_id: DEL, what: 'req', result: 'sent', code: null, meta: { req: 'ticket' }, at: '2026-12-13T08:0' + i + ':00.000Z' }));

Deno.test('conversation rules: each group its own, 5 / 10 by default, 0 = none, kept to 50 / 240', () => {
  assertEquals(convRules({}, 'makers'), { req: 5, rep: 10 });
  assertEquals(convRules({ rules: { makers: { req: 2, rep: 0 }, team: { req: 0, rep: 30 } } }, 'makers'), { req: 2, rep: 0 });
  assertEquals(convRules({ rules: { makers: { req: 2, rep: 0 }, team: { req: 0, rep: 30 } } }, 'team'), { req: 0, rep: 30 });
  assertEquals(convRules({ rules: { customers: { req: 999, rep: 9999 } } }, 'customers'), { req: 50, rep: 240 });
  assertEquals(convRules({ rules: { customers: { req: -1, rep: 'x' } } }, 'customers'), { req: 5, rep: 10 });
});

Deno.test('conversation rules: past the day\'s requests a confirmed request writes nothing and the person is told the team carries on', async () => {
  const s = setup({ makers: { req: 2, rep: 10 } }, taken(2));
  await s.say('امسح منتجي'); await s.say('الكرسي'); await s.say('تأكيد');
  assertEquals(s.db.rows('tickets').length + s.db.rows('ar_approvals').length, 0);
  assertMatch(s.said()[2], /وصلتنا طلباتك النهارده/);
  assertEquals(s.db.rows('ar_runs').some((r: any) => r.code === 'req_limit'), true);
});

Deno.test('conversation rules: under the limit (or 0 = none) the request is taken', async () => {
  for (const rules of [{ makers: { req: 3 } }, { makers: { req: 0 } }]) {
    const s = setup(rules, taken(2));
    await s.say('امسح منتجي'); await s.say('الكرسي'); await s.say('تأكيد');
    assertEquals(s.db.rows('tickets').length, 1);
  }
  // yesterday's requests don't count
  const y = setup({ makers: { req: 2 } }, taken(2).map((r) => ({ ...r, at: '2026-12-12T08:00:00.000Z' })));
  await y.say('امسح منتجي'); await y.say('الكرسي'); await y.say('تأكيد'); assertEquals(y.db.rows('tickets').length, 1);
});

Deno.test('conversation rules: the same reply inside its gap is not sent again («repeat»); with 0 it is', async () => {
  const s = setup({ makers: { req: 5, rep: 10 } });
  await s.say('مواعيدكم'); await s.say('مواعيدكم');
  assertEquals(s.said().filter((t) => t === 'من 9 لـ 10 بالليل.').length, 1);
  assertEquals(s.db.rows('ar_runs').filter((r: any) => r.code === 'repeat').length, 1);
  const n = setup({ makers: { rep: 0 } });
  await n.say('مواعيدكم'); await n.say('مواعيدكم');
  assertEquals(n.said().filter((t) => t === 'من 9 لـ 10 بالليل.').length, 2);
});
