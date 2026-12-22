// deno-lint-ignore-file no-explicit-any
// Phase 8 prep (Safwat 13 Dec — «ابدء»; docs/superpowers/plans/2026-12-06-autoreply-live.md decision 45): each number's own switch
// (settings «ar».chans.<id>.on) and cap (.cap), a fixed reply past the cap held for tomorrow's opening hour and sent then by arSendDue
// (unless the conversation moved on), and the 20–60 s wait on a Meta number (live road only). No network.
import { assertEquals } from 'jsr:@std/assert@1';
import { arInbound, arSendDue, chanOf, gapOf, morningAfter } from '../_shared/ar-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const NOW = '2026-12-13T10:00:00.000Z'; // noon in Cairo
const NEXT = '2026-12-14T07:05:00.000Z'; // 09:05 the next morning in Cairo
const V = '00000000-0000-4000-8000-0000000007b1';
const MCONV = '00000000-0000-4000-8000-0000000007d7';
const HI = '00000000-0000-4000-8000-0000000007e3'; // a plain reply
const AR = { live: false, liveFor: ['makers'], from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه', silenceH: 2, maxChain: 9, handoff: ['كلم حد'], dict: [], gapMin: 20, gapMax: 60,
  unk: { text: 'الفريق هيتواصل معاك', textEn: '', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } };
// a line the number already sent today (what the engine logs — `meta.n` lines a run)
const sentToday = (n: number, at = '2026-12-13T08:00:00.000Z', channel = 'wa2') => ({ id: n + (at > '2026-12-14' ? 50 : 0), aud: 'makers', channel, conversation_id: MCONV, item_id: null, what: 'reply', result: 'sent', code: null, meta: { n }, at }); // another reply (no «repeat»)

function setup(over: { chans?: any; runs?: any[]; channel?: string; kind?: string; uses?: string } = {}) {
  const channel = over.channel ?? 'wa2';
  const db = fakeDb({
    settings: [{ section: 'ar', data: { ...AR, ...(over.chans ? { chans: over.chans } : {}) } }, { section: 'cs', data: { auto: { daily: { wa1: 250, wa2: 150 } } } }],
    cs_channels: [{ id: channel, name: 'واتساب المبتكرين', audience: 'vendors', kind: over.kind ?? 'qr', status: 'connected', ...(over.uses ? { uses: over.uses } : {}) }],
    vendors: [{ id: V, name: 'ورشة النول', phone: '01099900011' }],
    roles: [{ id: 'vendors_followup', name: 'متابعة المبتكرين' }],
    cs_conversations: [{ id: MCONV, seg: 'vendors', platform: 'whatsapp', channel, vendor_id: V, external_id: '201099900011', status: 'مستنية ردنا', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000007f1', conversation_id: MCONV, kind: 'in', text: 'مواعيدكم', created_at: '2026-12-13T09:59:00.000Z' }],
    notif_ext_out: [], ar_approvals: [], tickets: [], ticket_events: [], ar_runs: over.runs ?? [], cs_auto_runs: [],
    ar_items: [{ id: HI, aud: 'makers', kind: 'reply', name: 'مواعيد الشغل', active: true, spec: { keys: ['مواعيدكم'], keysEn: [], text: 'من 9 لـ 10 بالليل.', textEn: '', first: false, after: { act: 'none' }, timing: { mode: 'instant' }, choices: [] } }],
  }, { rpc: {} });
  let at = NOW;
  const deps: any = { env: {}, db, now: () => at, rand: () => 0.5, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch };
  const autos = () => db.rows('cs_messages').filter((m: any) => m.kind === 'auto');
  const runs = () => db.rows('ar_runs').filter((r: any) => r.item_id === HI && r.id > 900);
  const say = (text = 'مواعيدكم') => arInbound(deps, { conversationId: MCONV, channel, text });
  return { db, deps, autos, runs, say, setNow: (t: string) => { at = t; } };
}

Deno.test('the number\'s row: {} when the page never saved it; the wait between gapMin and gapMax (20–60 s by default, 120 at most)', () => {
  assertEquals(chanOf({}, 'wa2'), {});
  assertEquals(chanOf({ chans: { wa2: { on: false, cap: 30 } } }, 'wa2'), { on: false, cap: 30 });
  assertEquals(gapOf({}, 0), 20_000); assertEquals(gapOf({}, 1), 60_000); assertEquals(gapOf({}, 0.5), 40_000);
  assertEquals(gapOf({ gapMin: 5, gapMax: 999 }, 1), 120_000);
  assertEquals(gapOf({ gapMin: 50, gapMax: 10 }, 1), 50_000); // max never under min
});

Deno.test('tomorrow\'s opening hour in Cairo: «from» (09:00 by default)', () => {
  assertEquals(morningAfter({}, Date.parse(NOW)), '2026-12-14T07:00:00.000Z');
  assertEquals(morningAfter({ from: '10:30' }, Date.parse(NOW)), '2026-12-14T08:30:00.000Z');
  assertEquals(morningAfter({}, Date.parse('2026-12-13T22:30:00.000Z')), '2026-12-15T07:00:00.000Z'); // 00:30 on the 14th in Cairo
});

Deno.test('a number switched off on the page sends nothing (`chan_off`); no entry = on', async () => {
  const off = setup({ chans: { wa2: { on: false } } });
  await off.say();
  assertEquals(off.autos().length, 0);
  assertEquals(off.runs()[0]?.code, 'chan_off');
  const on = setup({ chans: { wa1: { on: false } } });
  await on.say();
  assertEquals(on.autos().length, 1);
});

Deno.test('a fixed reply past the number\'s own cap is held for tomorrow morning — the row kept with no delivery', async () => {
  const s = setup({ chans: { wa2: { cap: 3 } }, runs: [sentToday(3)] });
  await s.say();
  const r = s.runs()[0];
  assertEquals([r.result, r.code, r.meta.due], ['held', 'cap', '2026-12-14T07:00:00.000Z']);
  const m = s.autos()[0];
  assertEquals([m.delivery, m.meta.due_at], [null, '2026-12-14T07:00:00.000Z']);
  assertEquals(r.meta.msgs, [m.id]);
  // under the page's cap the same reply goes at once
  const u = setup({ chans: { wa2: { cap: 10 } }, runs: [sentToday(3)] });
  await u.say();
  assertEquals(u.runs()[0].result === 'held', false);
});

Deno.test('arSendDue: nothing before its morning; at its morning it goes out and the run reads as sent then', async () => {
  const s = setup({ chans: { wa2: { cap: 3 } }, runs: [sentToday(3)] });
  await s.say();
  assertEquals(await arSendDue(s.deps), { sent: 0, dropped: 0, later: 0 });
  s.setNow(NEXT);
  assertEquals(await arSendDue(s.deps), { sent: 1, dropped: 0, later: 0 });
  const r = s.runs()[0]; const m = s.autos()[0];
  assertEquals(r.result === 'sent' || r.result === 'queued', true);
  assertEquals([r.at, r.meta.held_at], [NEXT, NOW]);
  assertEquals(m.delivery, 'queued'); // the bridge's outbox takes it
  assertEquals(await arSendDue(s.deps), { sent: 0, dropped: 0, later: 0 }); // once
});

Deno.test('arSendDue: the conversation moved on since (a message in or out after it) — dropped as `stale`, the row says why', async () => {
  const s = setup({ chans: { wa2: { cap: 3 } }, runs: [sentToday(3)] });
  await s.say();
  await s.db.from('cs_messages').insert({ id: '00000000-0000-4000-8000-0000000007f9', conversation_id: MCONV, kind: 'out', text: 'تمام', delivery: 'sent', meta: {}, created_at: '2026-12-13T11:00:00.000Z' });
  s.setNow(NEXT);
  assertEquals(await arSendDue(s.deps), { sent: 0, dropped: 1, later: 0 });
  assertEquals([s.runs()[0].result, s.runs()[0].code], ['skipped', 'stale']);
  const m = s.autos()[0];
  assertEquals([m.delivery, m.meta.error, m.meta.due_at], ['failed', 'stale', null]);
});

// Safwat 15 Dec (docs/superpowers/plans/2026-12-15-autoreply-switch.md decision 2): the team closed the chat since the reply was held —
// it moved on too; the held reply is not sent and the chat stays closed
Deno.test('arSendDue: the chat closed by the team since — dropped as `stale`, the chat stays closed', async () => {
  const s = setup({ chans: { wa2: { cap: 3 } }, runs: [sentToday(3)] });
  await s.say();
  assertEquals(s.db.row('cs_conversations', MCONV).status, 'مستنية ردنا'); // a held line opens nothing
  await s.db.from('cs_conversations').update({ status: 'اتحلت' }).eq('id', MCONV);
  s.setNow(NEXT);
  assertEquals(await arSendDue(s.deps), { sent: 0, dropped: 1, later: 0 });
  assertEquals([s.runs()[0].result, s.runs()[0].code], ['skipped', 'stale']);
  const m = s.autos()[0];
  assertEquals([m.delivery, m.meta.error], ['failed', 'stale']);
  assertEquals(s.db.row('cs_conversations', MCONV).status, 'اتحلت');
});

Deno.test('arSendDue: the switch turned off meanwhile — dropped as `off`; still over the cap the next morning — one more day', async () => {
  const s = setup({ chans: { wa2: { cap: 3 } }, runs: [sentToday(3)] });
  await s.say();
  await s.db.from('settings').update({ data: { ...AR, chans: { wa2: { on: false } } } }).eq('section', 'ar');
  s.setNow(NEXT);
  assertEquals(await arSendDue(s.deps), { sent: 0, dropped: 1, later: 0 });
  assertEquals(s.runs()[0].code, 'off');

  const c = setup({ chans: { wa2: { cap: 3 } }, runs: [sentToday(3), sentToday(3, '2026-12-14T07:01:00.000Z')] });
  await c.say();
  c.setNow(NEXT);
  assertEquals(await arSendDue(c.deps), { sent: 0, dropped: 0, later: 1 });
  assertEquals([c.runs()[0].result, c.runs()[0].meta.due], ['held', '2026-12-15T07:00:00.000Z']);
});

// 15 Dec (docs/superpowers/plans/2026-12-15-autoreply-burst.md): the wait comes before the decision, on every channel — the person may
// still be writing (ar_burst_test.ts has the run of messages); a member who answered or closed the chat in it wins, and then nothing
// is decided or kept
Deno.test('the live road waits before it decides — a Meta number 20–60 s, a QR number the lower end; a member who answered meanwhile wins (`answered`)', async () => {
  const last = (x: any) => x.db.rows('ar_runs').filter((r: any) => r.id > 900).slice(-1)[0];
  const s = setup({ channel: 'wa4', kind: 'meta' });
  const waits: number[] = [];
  s.deps.arWait = async (ms: number) => {
    waits.push(ms);
    await s.db.from('cs_messages').insert({ id: '00000000-0000-4000-8000-0000000007fa', conversation_id: MCONV, kind: 'out', text: 'أهلا', delivery: 'sent', meta: {}, created_at: '2026-12-13T10:00:30.000Z' });
  };
  await s.say();
  assertEquals(waits, [40_000]);
  assertEquals([last(s).what, last(s).result, last(s).code], ['hold', 'skipped', 'answered']);
  assertEquals([s.autos().length, s.db.rows('ar_states').length], [0, 0]);

  // the team closed the chat in those seconds: the same — the reply would open it again (15 Dec)
  const c = setup({ channel: 'wa4', kind: 'meta' });
  c.deps.arWait = async () => { await c.db.from('cs_conversations').update({ status: 'اتحلت' }).eq('id', MCONV); };
  await c.say();
  assertEquals([last(c).result, last(c).code], ['skipped', 'answered']);
  assertEquals([c.autos().length, c.db.row('cs_conversations', MCONV).status], [0, 'اتحلت']);
  // nobody touched it: the reply goes, on the open chat as it is
  const g = setup({ channel: 'wa4', kind: 'meta' });
  g.deps.arWait = async () => {};
  await g.say();
  assertEquals([g.autos().length, g.db.row('cs_conversations', MCONV).status], [1, 'مستنية ردنا']);

  // a QR number: the gap's lower end — its bridge then types the reply on its own
  const q = setup();
  const w2: number[] = []; q.deps.arWait = async (ms: number) => { w2.push(ms); };
  await q.say();
  assertEquals(w2, [20_000]);
  assertEquals(q.autos().length, 1);
});

Deno.test('arSendDue: the same gates at the sending moment — the number no longer the maker\'s alone (`party`)', async () => {
  const s = setup({ chans: { wa2: { cap: 3 } }, runs: [sentToday(3)] });
  await s.say();
  await s.db.from('vendors').insert({ id: '00000000-0000-4000-8000-0000000007b2', name: 'ورشة تانية', phone: '01099900011' });
  s.setNow(NEXT);
  assertEquals(await arSendDue(s.deps), { sent: 0, dropped: 1, later: 0 });
  assertEquals(s.runs()[0].code, 'party');
  assertEquals(s.autos()[0].delivery, 'failed');
});

// 0283 (Safwat 22 Dec — «تنبيهات او رد الي او الاتنين سوا»): a number set to the alerts alone never answers by itself, whatever the
// page's own switch says; one set to the auto-reply (or with no column at all) answers as before
Deno.test('0283: a number set to the alerts alone answers nothing (`chan_off`); «رد آلي» and a number with no job answer', async () => {
  const alerts = setup({ uses: 'alerts' });
  await alerts.say();
  assertEquals(alerts.autos().length, 0);
  assertEquals(alerts.runs()[0]?.code, 'chan_off');
  const auto = setup({ uses: 'auto' });
  await auto.say();
  assertEquals(auto.autos().length, 1);
  const both = setup({ uses: 'both' });
  await both.say();
  assertEquals(both.autos().length, 1);
});
