// «التنبيه يتبعت لحظة الحدث» (Safwat 20 Dec — docs/superpowers/plans/2026-12-20-instant-alerts.md): the database pokes the engine the
// moment an order comes in or a request waits for approval, and that run takes the event's own «لحظي» rules alone — so a poke never
// runs the whole round, and a rule that is not «لحظي» keeps waiting for its time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAST_EVENTS, fastRules } from '../../supabase/functions/_shared/notif-engine.js';

const R = (id, x) => ({ id, name: 'تنبيه', element: 'customers', type: 'order_status', state: 'new', instant: true, active: true, channels: ['whatsapp'], ...x });

test('the order\'s event takes the customer\'s «أوردر جديد» alone — and the approvals\' its own', () => {
  const rules = [R('new-order'), R('shipped', { state: 'قيد الشحن' }), R('approval', { element: 'autoreply', type: 'approvals' }),
    R('late', { element: 'orders', type: 'late', state: 'late' })];
  assert.deepEqual(fastRules(rules, 'orders').map((r) => r.id), ['new-order']);
  assert.deepEqual(fastRules(rules, 'approvals').map((r) => r.id), ['approval']);
  assert.deepEqual(fastRules(rules, 'nothing_of_ours'), [], 'an event we do not know runs nothing');
  assert.deepEqual(fastRules(null, 'orders'), []);
  assert.deepEqual(Object.keys(FAST_EVENTS), ['orders', 'approvals', 'makers'], 'three events, no more');
});

// Safwat 21 Dec («خلي النغزة اللحظية علي تنبيهات المبتكرين كمان» — 0280): the orders' status log pokes the engine, and that run takes
// the maker's «الأوردرات الفرعية» whatever product status it is on (a status the admin adds is a state of its own — 0278)
test('the status log\'s event takes the maker\'s sub-orders, on any product status', () => {
  const M = (id, state) => R(id, { element: 'makers', type: 'subs', state });
  const rules = [M('confirmed', 'مؤكد'), M('cancelled', 'ملغي'), M('added', 'حالة الأدمن'),
    R('late', { element: 'makers', type: 'making', state: 'late' }), R('new-order')];
  assert.deepEqual(fastRules(rules, 'makers').map((r) => r.id), ['confirmed', 'cancelled', 'added']);
  assert.deepEqual(fastRules(rules, 'orders').map((r) => r.id), ['new-order'], 'the order\'s event stays its own');
  assert.deepEqual(fastRules([M('off', 'مؤكد')].map((r) => ({ ...r, active: false })), 'makers'), [], 'a stopped rule');
  assert.deepEqual(fastRules([R('timed', { element: 'makers', type: 'subs', state: 'مؤكد', instant: false, at: '09:00' })], 'makers'), [],
    '«في ميعاد» is the round\'s');
});

test('a rule that is not «لحظي», a stopped one and a report keep waiting for the round', () => {
  assert.deepEqual(fastRules([R('timed', { instant: false, at: '09:00' })], 'orders'), [], '«في ميعاد» is the round\'s');
  assert.deepEqual(fastRules([R('off', { active: false })], 'orders'), [], 'a stopped rule');
  assert.deepEqual(fastRules([R('report', { mode: 'report' })], 'orders'), [], 'a report has a fixed time');
});

test('an extra element counts: the event may be the rule\'s second part', () => {
  const r = R('both', { element: 'orders', type: 'late', state: 'late', conds: [{ element: 'customers', type: 'order_status', state: 'new' }] });
  assert.deepEqual(fastRules([r], 'orders').map((x) => x.id), ['both']);
  assert.deepEqual(fastRules([r], 'approvals'), []);
});

test('a rule saved on the old «أوردر جديد» (customers › order_new) counts as its moved one', async () => {
  const { catalogue } = await import('../../supabase/functions/_shared/notif-engine.js');
  const old = catalogue.movedRule(R('old', { type: 'order_new' })); // notify/rules.ts moves every rule before it runs
  assert.deepEqual([old.element, old.type, old.state], ['customers', 'order_status', 'new']);
  assert.deepEqual(fastRules([old], 'orders').map((r) => r.id), ['old']);
});
