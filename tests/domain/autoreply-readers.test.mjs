// Safwat 6 Dec — «الرد الآلي» in the notifications (docs/superpowers/plans/2026-12-06-autoreply-alerts.md): every state of the element is a
// report in «الإجراءات الذكية» — the auto-reply page's own rows under the member's rights (IBAgentDetails FETCH «autoreply»): the request's
// title and who asked (a name — never digits that may be a phone), the channel by its name, the engine's code in words; never a customer's
// words nor a reply's text; the moments in Cairo with their hour.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const D = loadUmd(new URL('../../app/js/pages/agent-details.js', import.meta.url));
const C = loadUmd(new URL('../../app/js/pages/notif-catalog.js', import.meta.url));
globalThis.IBAgentDetails = D; globalThis.IBNotifCatalog = C;
const R = loadUmd(new URL('../../app/js/pages/agent-ready.js', import.meta.url));
const P = (type, state) => ({ element: 'autoreply', type, state });
const NOW = Date.parse('2026-12-06T10:00:00Z');
const ap = (x) => ({ title: 'إلغاء الأوردر #1001', party: 'منى', aud: 'customers', status: 'pending', timeout: null, at: '2026-12-06T09:00:00Z', decidedBy: null, ...x });
const run = (x) => ({ at: '2026-12-06T09:30:00Z', aud: 'customers', channel: 'wa1', conv: 'c1', item: null, what: 'reply', result: 'sent', code: null, ...x });
const src = {
  nowMs: NOW, actorName: (id) => (id === 'u1' ? 'سلمى' : null), arChannel: (id) => ({ wa1: 'واتساب 1', wa5: 'رقم الفريق' })[id] || id,
  arApprovals: [ap({ timeout: '2026-12-06T10:05:00Z' }), ap({ title: 'استرجاع #1002', timeout: '2026-12-06T11:00:00Z', party: '01012345678' }),
    ap({ title: 'تعديل بياناتي', aud: 'makers', party: 'آرت كرافت', timeout: '2026-12-06T09:50:00Z' }), ap({ title: 'سحب', aud: 'makers', status: 'expired', party: 'جلودي' }),
    ap({ title: 'إجازة', aud: 'team', status: 'approved', party: 'أحمد', decidedBy: 'u1' }), ap({ title: 'شكوى', status: 'rejected', decidedBy: 'u1' }), ap({ title: 'تم', status: 'done' })],
  arLearned: [{ aud: 'customers', how: 'ai', status: 'pending', at: '2026-12-06T22:30:00Z' }, { aud: 'team', how: 'mgr', status: 'pending', at: '2026-12-06T08:00:00Z' },
    { aud: 'makers', how: 'menu', status: 'pending', at: '2026-12-05T08:00:00Z' }],
  arRuns: [run({ result: 'failed', code: 'window' }), run({ result: 'failed', code: '131047', channel: 'wa5', aud: 'team', conv: 'c9' }),
    run({ what: 'handoff', code: 'asked', aud: 'makers', conv: 'c2' }), run({ what: 'ext' }),
    run({ item: 'i1', result: 'held', code: 'hours', at: '2026-12-06T07:00:00Z' }), run({ conv: 'c3', item: 'i2', result: 'held', code: 'cap', at: '2026-12-06T09:56:00Z' }),
    run({ conv: 'c3', item: 'i3', result: 'held', code: 'hours', at: '2026-12-06T06:00:00Z' }), run({ conv: 'c3', item: 'i3', result: 'sent', at: '2026-12-06T06:30:00Z' })],
};
const col = (r, i) => r.rows.map((x) => x[i]);

test('«مستني موافقة»: each state its own rows — pending · ten minutes or less left · its time passed · approved and not saved · rejected', () => {
  assert.deepEqual(col(R.rowsOfPart(P('approvals', 'new'), src), 0).sort(), ['إلغاء الأوردر #1001', 'استرجاع #1002', 'تعديل بياناتي']);
  assert.deepEqual(col(R.rowsOfPart(P('approvals', 'near'), src), 0), ['إلغاء الأوردر #1001']);
  assert.deepEqual(col(R.rowsOfPart(P('approvals', 'expired'), src), 0).sort(), ['تعديل بياناتي', 'سحب']);
  const un = R.rowsOfPart(P('approvals', 'unsaved'), src); assert.deepEqual(col(un, 0), ['إجازة']); assert.equal(un.rows[0][6], 'سلمى'); assert.equal(un.rows[0][2], 'الفريق');
  assert.deepEqual(col(R.rowsOfPart(P('approvals', 'rejected'), src), 0), ['شكوى']);
  const nw = R.rowsOfPart(P('approvals', 'new'), src);
  assert.deepEqual(nw.headers, ['الطلب', 'من', 'لـ', 'الحالة', 'المهلة', 'اتطلب', 'القرار من']);
  assert.equal(nw.rows.find((x) => x[0] === 'استرجاع #1002')[1], 'عميل', 'a phone for a name: «عميل»');
  assert.match(nw.rows.find((x) => x[0] === 'إلغاء الأوردر #1001')[4], /12:05/, 'the deadline with its hour in Cairo (10:05 UTC)');
});

test('«السيستم اتعلّم»: who and what was done — never the message; the suggestions counted per audience', () => {
  const u = R.rowsOfPart(P('learned', 'unknown'), src);
  assert.deepEqual(u.headers, ['من', 'اتعمل فيها إيه', 'الوقت']); assert.deepEqual(u.rows[0].slice(0, 2), ['العملاء', 'المساعد فهمها ورد']);
  assert.equal(u.dates[0], '2026-12-07', 'its day in Cairo: 22:30 UTC is past midnight there'); assert.match(u.rows[0][2], /^2026-12-07 (00:30|12:30)/, 'and its hour');
  const p = R.rowsOfPart(P('learned', 'pending'), src);
  assert.deepEqual(p.rows, [['العملاء', 1], ['المبتكرين', 1], ['الفريق', 1]]); assert.deepEqual(p.sum, [1]);
});

test('«الإرسال»: failed with its reason in words · still held (no later row) · the daily cap · handed to a member · the outside assistant — the channel by name', () => {
  const f = R.rowsOfPart(P('sending', 'failed'), src);
  assert.deepEqual(f.headers, ['الوقت', 'القناة', 'لـ', 'السبب']); assert.ok(f.ranged, 'read again with the period');
  assert.deepEqual(f.rows.map((x) => x.slice(1)).sort(), [['رقم الفريق', 'الفريق', 'الكود 131047'], ['واتساب 1', 'العملاء', 'برّه نافذة الـ 24 ساعة ومفيش قالب']].sort());
  const h = R.rowsOfPart(P('sending', 'held'), src); assert.deepEqual(h.rows.map((x) => x[3]).sort(), ['برّه المواعيد', 'بعد الحد اليومي'], 'the one sent later is not held');
  assert.deepEqual(col(R.rowsOfPart(P('sending', 'cap'), src), 1), ['واتساب 1']);
  assert.deepEqual(R.rowsOfPart(P('sending', 'handoff'), src).rows.map((x) => x.slice(1)), [['واتساب 1', 'المبتكرين', 'طلب يكلّم حد']]);
  assert.equal(R.rowsOfPart(P('sending', 'ext'), src).rows.length, 1);
});

test('«تحديث» = the alerts the member got; every state reportable, no phone and no number of ours anywhere', () => {
  for (const t of C.el('autoreply').types) for (const s of t.states) assert.ok(R.reportable('autoreply', t.id, s.id), t.id + '.' + s.id);
  assert.deepEqual(R.needsOf(P('sending', 'held')), ['autoreply']); assert.deepEqual(R.needsOf(P('update', 'item_add')), []);
  const all = JSON.stringify(C.el('autoreply').types.flatMap((t) => t.states.map((s) => R.rowsOfPart(P(t.id, s.id), src))));
  assert.doesNotMatch(all, /0101234|2010000/);
});
