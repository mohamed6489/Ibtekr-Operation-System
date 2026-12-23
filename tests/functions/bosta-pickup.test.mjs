import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickupsOf, pickupDay, pickupOpen, pickupPlan, covered, makerLocsOf, oursOf, FIRST_WORDS } from '../../supabase/functions/_shared/bosta-pickup.js';
import { STAGE_OF } from '../../supabase/functions/_shared/bosta.js';

// shipping plan decision 36 (Safwat 19 Dec): «لسه مفيش بيك أب» vs «مستني المندوب» by Bosta's open pickup requests
test('Bosta\'s pickups/search answer → id, location, state, day (Bosta\'s example shape); junk dropped', () => {
  const body = { success: true, data: { list: [
    { _id: '070000001729', puid: '1288478', businessLocationId: 'LOC1', state: 'Requested', scheduledDate: '12/19/2026, 00:00:00' },
    { _id: '070000001730', businessLocationId: 'LOC1', state: 'Canceled', scheduledDate: '2026-12-20T00:00:00.000Z' },
    { _id: 'bad id!', state: 'Requested' }, null, 'x',
  ] } };
  const list = pickupsOf(body);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], { id: '070000001729', puid: '1288478', location: 'LOC1', state: 'requested', day: '2026-12-19', open: true });
  assert.equal(list[1].open, false); assert.equal(list[1].day, '2026-12-20');
  assert.deepEqual(pickupsOf(null), []); assert.deepEqual(pickupsOf({ data: 'x' }), []);
  assert.equal(pickupDay('13/40/2026'), ''); assert.equal(pickupDay(''), '');
  for (const s of ['Requested', 'Route Assigned', 'picking  up']) assert.equal(pickupOpen(s), true, s);
  for (const s of ['Picked up', 'Canceled', 'Exception', '']) assert.equal(pickupOpen(s), false, s);
});

test('the first words are Bosta\'s words for «label» / «waiting» only', () => {
  for (const w of FIRST_WORDS) assert.ok(['label', 'waiting'].includes(STAGE_OF[w]), w);
});

test('a shipment is covered by an open pickup on or after its first day, at our own location — or by our own maker pickup', () => {
  const pickups = pickupsOf({ data: { list: [
    { _id: 'P1', businessLocationId: 'DEF', state: 'Requested', scheduledDate: '12/19/2026, 00:00:00' },
    { _id: 'P2', businessLocationId: 'MAKER', state: 'Route Assigned', scheduledDate: '12/20/2026, 00:00:00' },
  ] } });
  const ours = oursOf([{ pickup_id: 'P2', deliveries: [{ delivery: 'D9', order_id: 9 }] }, { pickup_id: null, deliveries: [{ delivery: 'D8' }] }]);
  assert.deepEqual(ours, { D9: 'P2' });
  const makers = makerLocsOf([{ location_id: 'MAKER' }, { location_id: null }]);
  assert.deepEqual([...makers], ['MAKER']);
  assert.equal(covered({ delivery_id: 'D1', started_at: '2026-12-18T20:00:00Z' }, pickups, makers, ours), true); // 18 Dec 22:00 Cairo — our own 19th's pickup
  assert.equal(covered({ delivery_id: 'D1', started_at: '2026-12-19T23:00:00Z' }, pickups, makers, ours), false); // the 20th (Cairo): the 19th's pickup is before it
  assert.equal(covered({ delivery_id: 'D1', started_at: '2026-12-18T20:00:00Z' }, pickups.filter((p) => p.id !== 'P1'), makers, ours), false); // only a maker's pickup open
  assert.equal(covered({ delivery_id: 'D9', started_at: '2026-12-18T20:00:00Z' }, pickups, makers, ours), true); // our maker pickup P2
  assert.equal(covered({ delivery_id: 'D9', started_at: '2026-12-18T20:00:00Z' }, pickups.filter((p) => p.id !== 'P2'), makers, ours), false); // ours is gone: our own location's pickup is not for it
});

test('the plan: only open rows at label / waiting with a first word; the changed ones only', () => {
  const pickups = pickupsOf({ data: { list: [{ _id: 'P1', businessLocationId: 'DEF', state: 'Requested', scheduledDate: '12/19/2026, 00:00:00' }] } });
  const rows = [
    { order_id: 1, delivery_id: 'D1', stage: 'waiting', carrier_state: 'Pickup requested', started_at: '2026-12-07T10:00:00Z' }, // covered (the 19th ≥ the 7th): stays
    { order_id: 2, delivery_id: 'D2', stage: 'waiting', carrier_state: 'Pickup requested', started_at: '2026-12-20T10:00:00Z' }, // no pickup after the 20th → label
    { order_id: 3, delivery_id: 'D3', stage: 'label', carrier_state: 'Created', started_at: '2026-12-18T10:00:00Z' }, // covered → waiting
    { order_id: 4, delivery_id: 'D4', stage: 'waiting', carrier_state: 'Route Assigned', started_at: '2026-12-20T10:00:00Z' }, // Bosta's own word says a courier: untouched
    { order_id: 5, delivery_id: 'D5', stage: 'transit', carrier_state: 'In transit', started_at: '2026-12-20T10:00:00Z' }, // on the road: untouched
    { order_id: 6, delivery_id: 'D6', stage: 'waiting', carrier_state: 'Pickup requested', started_at: '2026-12-20T10:00:00Z', finished_at: '2026-12-20T11:00:00Z' }, // finished: untouched
  ];
  assert.deepEqual(pickupPlan(rows, pickups, new Set(), {}), [{ order_id: 2, stage: 'label' }, { order_id: 3, stage: 'waiting' }]);
  assert.deepEqual(pickupPlan(rows, [], new Set(), {}).map((x) => x.order_id), [1, 2]); // no open pickup: both «Pickup requested» rows go to «label»
});

test('pickupTotal: Bosta\'s data.total, or null when it does not say', async () => {
  const { pickupTotal } = await import('../../supabase/functions/_shared/bosta-pickup.js');
  assert.equal(pickupTotal({ data: { total: 12, list: [] } }), 12);
  assert.equal(pickupTotal({ data: { list: [] } }), null);
  assert.equal(pickupTotal({ data: { total: 'x' } }), null);
  assert.equal(pickupTotal(null), null);
});

// 0279 (decision 13 — Safwat 21 Dec): every pickup the courier picked up costs the fee once, from FEES_FROM
test('feesDue: picked-up pickups from FEES_FROM, once each — open ones, old ones and recorded ones left out', async () => {
  const { feesDue, FEES_FROM } = await import('../../supabase/functions/_shared/bosta-pickup.js');
  assert.equal(FEES_FROM, '2026-12-22');
  const P = [
    { id: 'a1', state: 'picked up', day: '2026-12-22' },
    { id: 'a2', state: 'route assigned', day: '2026-12-23' },
    { id: 'a3', state: 'picked up', day: '2026-12-21' },
    { id: 'a4', state: 'picked up', day: '2026-12-24' },
    { id: 'a1', state: 'picked up', day: '2026-12-22' },
    { id: 'a5', state: 'picked up', day: '' },
  ];
  assert.deepEqual(feesDue(P, ['a4']), [{ id: 'a1', day: '2026-12-22' }]);
  assert.deepEqual(feesDue(null, []), []);
});
