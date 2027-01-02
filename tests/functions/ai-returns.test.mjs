import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aboutReturns, returnsData, DATA_KINDS } from '../../supabase/functions/_shared/ai-assistant.js';
import { SEES, BASES, seesOf } from '../../supabase/functions/_shared/ai-agents.js';
// AM-010 v4 (0439): why an order was cancelled and why it came back — the shapes the model reads, and the rules that keep a reason the
// system does not hold out of its answer («مفيش سبب مسجّل», never a guess, and a cancellation's reason never read as a return's).

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

const PERIOD = {
  period: { from: '2026-12-01', to: '2026-12-31' },
  basis: 'السبب من سجل المرتجعات والإلغاءات (returns) — بيتكتب لما حالة الأوردر أو السطر بتتغيّر بسبب.',
  totals: { cancel: 4, refund: 3, itemToStock: 2, itemToVendor: 1, ordersClosed: 9, withoutReason: 2 },
  cancel: { count: 4, withoutReason: 1, missingSample: ['IB-2210'],
    byReason: [{ reason: 'العميل مش بيرد / مش متاح', count: 2, orders: 2 }, { reason: 'أوردر مكرر', count: 1, orders: 1 }, { reason: 'أخرى: العميل سافر', count: 1, orders: 1 }] },
  refund: { count: 3, withoutReason: 1, missingSample: ['IB-2211'],
    byReason: [{ reason: 'العميل رفض الاستلام', count: 2, orders: 2 }, { reason: 'فيه عيب', count: 1, orders: 1 }] },
  items: { count: 3, byReason: [{ kind: 'item_to_stock', reason: 'العميل رفض الاستلام', count: 2, orders: 1 }, { kind: 'item_to_vendor', reason: 'فيه عيب', count: 1, orders: 1 }] },
  recent: [{ order: 'IB-2212', kind: 'order_cancel', label: 'سبب الإلغاء', reason: 'أوردر مكرر', date: '2026-12-28' }],
};

test('the operations assistant reads the reasons; the kind is the header assistant\'s too', () => {
  assert.ok(SEES.includes('returns'), 'the registry allows the kind');
  assert.ok(DATA_KINDS.includes('returns'));
  assert.deepEqual(seesOf({ sees: ['orders', 'inventory', 'returns', 'nope'] }), ['orders', 'inventory', 'returns']);
});

test('the period: each kind counted on its own, the most frequent reason first, and what closed with nothing written', () => {
  const d = returnsData(PERIOD, { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(d.period, { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(d.totals, { cancel: 4, refund: 3, itemToStock: 2, itemToVendor: 1, ordersClosed: 9, withoutReason: 2 });
  assert.equal(d.cancel.count, 4);
  assert.equal(d.cancel.top.reason, 'العميل مش بيرد / مش متاح', 'the most frequent, in the system\'s own words');
  assert.equal(d.cancel.top.count, 2);
  assert.deepEqual(d.cancel.byReason.map((r) => r.reason), ['العميل مش بيرد / مش متاح', 'أوردر مكرر', 'أخرى: العميل سافر'], 'most frequent first, «أخرى: …» kept as the team wrote it');
  assert.equal(d.refund.top.reason, 'العميل رفض الاستلام', 'a return\'s reason, apart from the cancellation\'s');
  assert.notEqual(d.cancel.top.reason, d.refund.top.reason);
  assert.equal(d.cancel.withoutReason, 1); assert.deepEqual(d.cancel.missingSample, ['IB-2210'], 'the orders that closed with no reason are named, not given one');
  assert.equal(d.refund.withoutReason, 1); assert.deepEqual(d.refund.missingSample, ['IB-2211']);
  assert.equal(d.items.count, 3); assert.equal(d.items.byReason[0].kind, 'item_to_stock');
  assert.deepEqual(d.recent[0], { order: 'IB-2212', label: 'سبب الإلغاء', reason: 'أوردر مكرر', date: '2026-12-28' });
  assert.match(d.basis, /سجل المرتجعات والإلغاءات/);
});

test('one order: its own reason at the order level and each line\'s, a line that took the order\'s reason marked once', () => {
  const d = returnsData({
    found: true,
    order: { id: 2210, number: 'IB-2210', status: 'استرجاع', total: 1250, placed: '2026-12-04' },
    recorded: true, cancel: null,
    refund: { label: 'سبب الاسترجاع', reason: 'مقاس/لون غلط', note: 'العميل عايز مقاس أكبر', date: '2026-12-20' },
    items: [{ item: 5, name: 'سجادة', status: 'مرتجع للمخزن', kind: 'item_to_stock', label: 'سبب مرتجع للمخزن', reason: 'مقاس/لون غلط', note: null, date: '2026-12-20', sameAsOrder: true }],
    missing: [],
  }, { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(d.order, { id: 2210, number: 'IB-2210', status: 'استرجاع', placed: '2026-12-04' }, 'no amount: the consent card says so');
  assert.equal(d.recorded, true);
  assert.equal(d.cancel, null, 'an order on «استرجاع» has no cancellation reason — and none is invented for it');
  assert.equal(d.refund.reason, 'مقاس/لون غلط'); assert.equal(d.refund.label, 'سبب الاسترجاع');
  assert.equal(d.items[0].sameAsOrder, true, 'the line went back for the order\'s own reason: one cause, not two');
  assert.deepEqual(d.missing, []);
  assert.equal(d.note, 'السبب اللي كتبه الفريق — من غير تخمين');
});

test('a case with nothing written says so — no reason, no guess', () => {
  const d = returnsData({ found: true, order: { id: 2211, number: 'IB-2211', status: 'ملغي', total: 400, placed: '2026-12-10' },
    recorded: false, cancel: null, refund: null, items: [], missing: ['سبب الإلغاء'], note: 'مفيش سبب مسجّل للأوردر ده' }, { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(d.cancel, null); assert.equal(d.refund, null);
  assert.deepEqual(d.missing, ['سبب الإلغاء']);
  assert.match(d.note, /مفيش سبب مسجّل/);
  const none = returnsData({ found: false, order: 9999, note: 'مفيش أوردر بالرقم ده' }, { from: 'a', to: 'b' });
  assert.equal(none.found, false); assert.equal(none.note, 'مفيش أوردر بالرقم ده');
});

test('an empty or refused answer is not a reason: no top, no byReason, no invented text', () => {
  const d = returnsData({}, { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(d.totals.cancel, 0); assert.equal(d.totals.withoutReason, 0);
  assert.equal(d.cancel.top, null); assert.deepEqual(d.cancel.byReason, []); assert.deepEqual(d.refund.byReason, []);
  assert.deepEqual(d.period, { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(returnsData(null).cancel.top, null);
});

test('the operations assistant\'s prompt: reads the reason before it answers, keeps the two apart, says «مفيش سبب مسجّل»', () => {
  const p = BASES.stock;
  assert.match(p, /why an order was cancelled and why it came back/);
  assert.match(p, /a cancellation's reason is not a return's/);
  assert.match(p, /مفيش سبب مسجّل/);
  assert.match(p, /instead of guessing one/);
});

test('the migration: one read, guarded by orders.view, granted to the member and nobody else — and it never writes the ledger', () => {
  const sql = read('supabase/migrations/0439_returns_reasons.sql');
  assert.match(sql, /create or replace function public\.returns_reasons\(p_from date, p_to date, p_order bigint default null\)/);
  assert.match(sql, /orders\.view is needed/);
  assert.match(sql, /revoke execute on function public\.returns_reasons\(date, date, bigint\) from public, anon/);
  assert.match(sql, /grant execute on function public\.returns_reasons\(date, date, bigint\) to authenticated, service_role/);
  for (const k of ['order_cancel', 'order_refund', 'item_to_stock', 'item_to_vendor']) assert.match(sql, new RegExp("'" + k + "'"), k + ' is named, so the four kinds stay apart');
  assert.match(sql, /sales_orders_base\(\)/, 'the closed-without-reason list uses the day the sales count with');
  assert.equal(/insert into public\.returns|update public\.returns|delete from public\.returns/.test(sql), false, 'the ledger is written by its triggers only');
  assert.match(sql, /'returns'/, 'the kind is in the allowed list');
  assert.match(sql, /where id = 'stock' and builtin/);
  assert.match(sql, /'stock\.reasons'/);
});

test('v4 #6: the reasons are asked for — a return or a cancellation, and never a warehouse question', () => {
  for (const q of ['إيه أكتر سبب مرتجع؟', 'ليه الأوردر اتلغى؟', 'سبب الاسترجاع إيه؟', 'الأوردر رجع ليه؟', 'why was it cancelled?'])
    assert.equal(aboutReturns(q), true, q);
  for (const q of ['إيه اللي في المخزن؟', 'كام قطعة عندنا؟', 'مين المتأخر؟', 'مبيعات الشهر كام'])
    assert.equal(aboutReturns(q), false, q);
  assert.equal(aboutReturns(''), false);
});

test('v4 #7: the reason and the note are the team\'s own words — a phone in one of them never reaches the model', () => {
  const d = returnsData({
    found: true, recorded: true,
    order: { id: 7, number: 'IB-7', status: 'ملغي', total: 100, placed: '2026-12-01' },
    cancel: { label: 'سبب الإلغاء', reason: 'العميل مش بيرد — كلمته على 01001234567', note: 'اتصلت تاني على 012 3456 7890', date: '2026-12-02' },
    items: [{ item: 3, name: 'سجادة', status: 'مرتجع للمخزن', kind: 'item_to_stock', label: 'سبب مرتجع للمخزن', reason: 'رجع على 01001234567', note: 'العميل بعت على test@example.com', date: '2026-12-02', sameAsOrder: false }],
    recent: [{ order: 'IB-7', kind: 'order_cancel', label: 'سبب الإلغاء', reason: 'اتصل على 01001234567', date: '2026-12-02' }],
  }, { from: '2026-12-01', to: '2026-12-31' });
  const all = JSON.stringify(d);
  assert.equal(all.includes('01001234567'), false, 'no phone in the reason');
  assert.equal(all.includes('3456'), false, 'no phone with spaces in the note');
  assert.equal(all.includes('test@example.com'), false, 'no e-mail in a line\'s note');
  assert.match(d.cancel.reason, /العميل مش بيرد/, 'the words stay, the number goes');
});

test('an address in a reason or a note never reaches the model, and the kind asks for approval', async () => {
  const at = 'العنوان: 12 شارع التحرير، الدور 3 شقة 5، الدقي';
  const d = returnsData({ found: true, recorded: true, order: { id: 7, number: 'IB-7', status: 'ملغي' }, cancel: { label: 'سبب الإلغاء', reason: at, note: at, date: '2026-12-02' } }, {});
  assert.equal(JSON.stringify(d).includes('التحرير'), false);
  assert.equal(d.cancel.reason, '[عنوان]'); assert.equal(d.cancel.note, '[عنوان]');
  assert.equal(returnsData({ cancel: { byReason: [{ reason: 'العميل مش بيرد / مش متاح', count: 1 }] } }, {}).cancel.byReason[0].reason, 'العميل مش بيرد / مش متاح', 'the list reasons stay as they are');
  const page = (await import('node:fs')).readFileSync(new URL('../../app/js/pages/brain-share.js', import.meta.url), 'utf8');
  assert.match(page, /const SENSITIVE = \[[^\]]*'returns'/);
});
