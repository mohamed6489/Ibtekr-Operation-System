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
  assert.deepEqual(Object.keys(FAST_EVENTS), ['orders', 'approvals'], 'two events, no more');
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
