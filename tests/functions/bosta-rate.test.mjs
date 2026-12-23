// _shared/bosta-rate.js — the customer's delivery success rate on Bosta (Safwat 22 Dec — «نسبة نجاح استلام العميل من بوسطة»;
// docs/superpowers/plans/2026-12-22-bosta-rate.md): the request of the site's Bosta plugin (consignee/ranking), its answer, the arrow,
// and the writes of a run — each order keeps the rate it took, the customer the latest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ratePhone, phoneKey, rateBody, rateBatches, ratesOf, rateEntries, rateOf, trendOf, ratePlan, askRow, rateBusy, RATE_BATCH, RATE_TRIES, RATE_PATH, RATE_BUSY, RATE_PAUSE_MS } from '../../supabase/functions/_shared/bosta-rate.js';

test('the phone the way the plugin sends it (+20 and the mobile without its 0); anything but an Egyptian mobile → null', () => {
  assert.equal(RATE_PATH, '/consignee/ranking');
  assert.equal(ratePhone('01274336254'), '+201274336254');
  assert.equal(ratePhone('0127 433 6254'), '+201274336254');
  assert.equal(ratePhone('+201274336254'), '+201274336254');
  assert.equal(ratePhone('00201274336254'), '+201274336254');
  assert.equal(ratePhone('1274336254'), '+201274336254');
  assert.equal(ratePhone('٠١٢٧٤٣٣٦٢٥٤'), null, 'Arabic digits are not what the site stores'); // phoneOf reads Latin digits (the site's billing phone)
  assert.equal(ratePhone('966501234567'), null);
  assert.equal(ratePhone(''), null);
  assert.equal(ratePhone(null), null);
  assert.equal(phoneKey('+201274336254'), '01274336254', 'our key = cs_customers.phone (norm_phone)');
});

test('the body: each phone once, at most a batch; the batches of a list', () => {
  assert.deepEqual(rateBody(['+201000000001', '+201000000001', '', null, '+201000000002']), { phoneNumbers: ['+201000000001', '+201000000002'] });
  const many = Array.from({ length: 45 }, (_, i) => '+2010000000' + String(i).padStart(2, '0'));
  const b = rateBatches(many.concat(many.slice(0, 3)));
  assert.deepEqual(b.map((x) => x.length), [RATE_BATCH, RATE_BATCH, 5]);
  assert.equal(rateBody(many).phoneNumbers.length, RATE_BATCH);
});

test('Bosta\'s answer: the phones it lists with their rate; anything else is not an answer (never read as «new»)', () => {
  const m = ratesOf({ success: true, message: 'Done', data: { consigneesRanking: [
    { consigneePhone: '+201274336254', deliverySuccessRate: 85 },
    { consigneePhone: '+201000000002', deliverySuccessRate: 66.66666 },
    { consigneePhone: '201000000003', deliverySuccessRate: '40' },
    { consigneePhone: '+201000000004', deliverySuccessRate: null },
    { consigneePhone: '+201000000005', deliverySuccessRate: 140 },
    { consigneePhone: 'nope', deliverySuccessRate: 10 },
    null,
  ] } });
  assert.equal(m.get('+201274336254'), 85);
  assert.equal(m.get('+201000000002'), 66.67);
  assert.equal(m.get('+201000000003'), 40, 'a phone Bosta writes without + is the same phone');
  assert.equal(m.get('+201000000004'), null);
  assert.equal(m.get('+201000000005'), null, 'out of 0–100 is no number');
  assert.equal(m.size, 5);
  assert.equal(ratesOf({ success: false, message: 'x' }), null);
  assert.equal(ratesOf({ success: true, data: {} }), null);
  assert.equal(ratesOf({ success: true, data: { consigneesRanking: {} } }), null);
  assert.equal(ratesOf(null), null);
  assert.deepEqual([...ratesOf({ success: true, data: { consigneesRanking: [] } })], [], 'an empty list = everybody asked is new');
  // one phone: listed → rated; not listed or listed without a number → new
  assert.deepEqual(rateOf(m, '+201274336254'), { state: 'rated', rate: 85 });
  assert.deepEqual(rateOf(m, '+201000000004'), { state: 'new', rate: null });
  assert.deepEqual(rateOf(m, '+201999999999'), { state: 'new', rate: null });
});

test('the arrow: up / down at one decimal, nothing for the first, the same, a new customer', () => {
  assert.equal(trendOf(90, 60), 'down');
  assert.equal(trendOf(60, 90), 'up');
  assert.equal(trendOf(66.66, 66.67), null, 'the same at one decimal');
  assert.equal(trendOf(66.6, 66.7), 'up');
  assert.equal(trendOf(null, 80), null);
  assert.equal(trendOf(80, null), null);
});

test('a run\'s writes: each order its own rate and arrow (oldest first), the customer the last; a missing answer waits, then fails', () => {
  const at = '2026-12-22T10:00:00Z';
  const orders = [
    { id: 1, phone: '01000000001', tries: 0 }, // a customer at 90 before → now 60: down
    { id: 2, phone: '01000000001', tries: 0 }, // the same customer's next order in the same run → 60 again: no arrow
    { id: 3, phone: '01000000003', tries: 0 }, // first time: no arrow
    { id: 4, phone: '01000000004', tries: 0 }, // Bosta has no history
    { id: 5, phone: '01000000005', tries: 2 }, // its call failed: waits, tries 3
    { id: 6, phone: '01000000006', tries: RATE_TRIES - 1 }, // its call failed on the last try: failed
    { id: 7, phone: '', tries: 0 }, // no phone
    { id: 8, phone: '966501234567', tries: 0 }, // not an Egyptian mobile
  ];
  const known = new Map([['01000000001', 90]]);
  const answers = new Map([
    ['+201000000001', { state: 'rated', rate: 60 }],
    ['+201000000003', { state: 'rated', rate: 77.5 }],
    ['+201000000004', { state: 'new', rate: null }],
  ]);
  const p = ratePlan(orders, known, answers, at);
  const byId = Object.fromEntries(p.orders.map((o) => [o.id, o]));
  assert.deepEqual(byId[1], { id: 1, rate: 60, state: 'rated', trend: 'down', at, tries: 1 });
  assert.deepEqual(byId[2], { id: 2, rate: 60, state: 'rated', trend: null, at, tries: 1 });
  assert.deepEqual(byId[3], { id: 3, rate: 77.5, state: 'rated', trend: null, at, tries: 1 });
  assert.deepEqual(byId[4], { id: 4, rate: null, state: 'new', trend: null, at, tries: 1 });
  assert.deepEqual(byId[5], { id: 5, rate: null, state: null, trend: null, at: null, tries: 3 }, 'waits for the next run');
  assert.deepEqual(byId[6], { id: 6, rate: null, state: 'failed', trend: null, at, tries: RATE_TRIES });
  assert.deepEqual(byId[7], { id: 7, rate: null, state: 'none', trend: null, at, tries: 1 });
  assert.deepEqual(byId[8], { id: 8, rate: null, state: 'none', trend: null, at, tries: 1 });
  // the customers: the last order decides (order 2 for the first customer), a «new» one too; nothing for the waiting / failed / none
  const cu = Object.fromEntries(p.customers.map((c) => [c.phone, c]));
  assert.deepEqual(cu['01000000001'], { phone: '01000000001', rate: 60, state: 'rated', trend: null, at, order_id: 2 });
  assert.deepEqual(cu['01000000003'], { phone: '01000000003', rate: 77.5, state: 'rated', trend: null, at, order_id: 3 });
  assert.deepEqual(cu['01000000004'], { phone: '01000000004', rate: null, state: 'new', trend: null, at, order_id: 4 });
  assert.equal(p.customers.length, 3);
  assert.deepEqual(p.counts, { rated: 3, new: 1, none: 2, waiting: 1, failed: 1, later: 0 });
});

test('the customer keeps the arrow of the order that moved it; a «new» answer never wipes a known number', () => {
  const at = '2026-12-22T10:00:00Z';
  const p = ratePlan([{ id: 9, phone: '01000000009', tries: 0 }], new Map([['01000000009', 50]]), new Map([['+201000000009', { state: 'rated', rate: 75 }]]), at);
  assert.equal(p.orders[0].trend, 'up');
  assert.equal(p.customers[0].trend, 'up');
  const q = ratePlan([{ id: 10, phone: '01000000009', tries: 0 }], new Map([['01000000009', 50]]), new Map([['+201000000009', { state: 'new', rate: null }]]), at);
  assert.equal(q.orders[0].state, 'new', 'the order says what Bosta said');
  assert.deepEqual(q.customers, [], 'the customer keeps 50');
});

test('the one ask of a customer: by its id; an answer → rated / new; no Egyptian mobile → none (never asked again)', () => {
  const at = '2026-12-22T10:00:00Z';
  assert.deepEqual(askRow('c-1', { state: 'rated', rate: 85 }, at), { id: 'c-1', phone: null, rate: 85, state: 'rated', trend: null, at, order_id: null });
  assert.deepEqual(askRow('c-1', { state: 'new', rate: null }, at), { id: 'c-1', phone: null, rate: null, state: 'new', trend: null, at, order_id: null });
  assert.deepEqual(askRow('c-1', null, at), { id: 'c-1', phone: null, rate: null, state: 'none', trend: null, at, order_id: null });
  assert.equal(askRow('', null, at), null);
});

test('decision 8 — Bosta\'s «too many»: the route rests RATE_PAUSE_MS after a 429 mark; no mark, a bad one or an old one is no rest', () => {
  assert.equal(RATE_BUSY, 'bosta_rate_busy');
  assert.equal(RATE_PAUSE_MS, 90000);
  const at = '2026-12-22T15:09:13.000Z'; const t = Date.parse(at);
  assert.equal(rateBusy({ at }, t), true);
  assert.equal(rateBusy({ at }, t + RATE_PAUSE_MS - 1), true);
  assert.equal(rateBusy({ at }, t + RATE_PAUSE_MS), false);
  assert.equal(rateBusy({}, t), false);
  assert.equal(rateBusy(null, t), false);
  assert.equal(rateBusy({ at: 'x' }, t), false);
});

test('decision 8 — a run Bosta stopped (429): the phones it never asked are left as they are, no try counted (counts.later); the rest as ever', () => {
  const at = '2026-12-22T15:09:13.000Z';
  const orders = [{ id: 1, phone: '01000000001', tries: 0 }, { id: 2, phone: '01000000002', tries: 2 }, { id: 3, phone: '', tries: 0 }];
  const answers = new Map([['+201000000001', { state: 'rated', rate: 80 }]]);
  const p = ratePlan(orders, new Map(), answers, at, { unasked: new Set(['+201000000002']) });
  assert.deepEqual(p.orders.map((o) => [o.id, o.state, o.tries]), [[1, 'rated', 1], [3, 'none', 1]]);
  assert.deepEqual([p.counts.rated, p.counts.none, p.counts.later, p.counts.waiting], [1, 1, 1, 0]);
  // without the set a missing answer still counts a try (a call that failed for another reason)
  const q = ratePlan(orders, new Map(), answers, at);
  assert.deepEqual(q.orders.find((o) => o.id === 2), { id: 2, rate: null, state: null, trend: null, at: null, tries: 3 });
});

test('decision 9 — a phone Bosta lists twice: every entry in its order for the probe, and the FIRST for the rate (the plugin\'s loop stops at the first match)', () => {
  const body = { success: true, data: { consigneesRanking: [
    { consigneePhone: '+201000000001', deliverySuccessRate: 96.3 },
    { consigneePhone: '+201000000002', deliverySuccessRate: 50 },
    { consigneePhone: '+201000000001', deliverySuccessRate: 0 },
  ] } };
  assert.deepEqual([...rateEntries(body)], [['+201000000001', [96.3, 0]], ['+201000000002', [50]]]);
  assert.deepEqual([...ratesOf(body)], [['+201000000001', 96.3], ['+201000000002', 50]]);
  assert.equal(rateEntries({ success: true, data: {} }), null);
});
