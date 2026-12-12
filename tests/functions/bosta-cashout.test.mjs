// _shared/bosta-cashout.js — the shipping plan task 6: Bosta's Wednesday transfer reminder slots (10 AM Wednesday, 6 PM every day)
import test from 'node:test';
import assert from 'node:assert/strict';
import { slotOf, weekOf, FIRST_WEEK } from '../../supabase/functions/_shared/bosta-cashout.js';

test('weekOf: the Wednesday on or before the day', () => {
  assert.equal(weekOf('2026-12-16'), '2026-12-16');
  assert.equal(weekOf('2026-12-17'), '2026-12-16');
  assert.equal(weekOf('2026-12-22'), '2026-12-16');
  assert.equal(weekOf('2026-12-23'), '2026-12-23');
});

test('slotOf: 10 AM Wednesday, then 6 PM every day — the latest slot; nothing before the first week', () => {
  assert.equal(slotOf('2026-12-12', '12:00'), null, 'before the first Wednesday');
  assert.equal(slotOf('2026-12-16', '09:59'), null, 'the first Wednesday before 10 AM');
  assert.deepEqual(slotOf('2026-12-16', '10:00'), { week: '2026-12-16', slot: '2026-12-16:am' });
  assert.deepEqual(slotOf('2026-12-16', '17:59'), { week: '2026-12-16', slot: '2026-12-16:am' });
  assert.deepEqual(slotOf('2026-12-16', '18:00'), { week: '2026-12-16', slot: '2026-12-16:pm' });
  assert.deepEqual(slotOf('2026-12-17', '09:00'), { week: '2026-12-16', slot: '2026-12-16:pm' });
  assert.deepEqual(slotOf('2026-12-17', '18:30'), { week: '2026-12-16', slot: '2026-12-17:pm' });
  assert.deepEqual(slotOf('2026-12-22', '20:00'), { week: '2026-12-16', slot: '2026-12-22:pm' });
  assert.deepEqual(slotOf('2026-12-23', '08:00'), { week: '2026-12-16', slot: '2026-12-22:pm' }, 'the next Wednesday before 10 AM: still last week');
  assert.deepEqual(slotOf('2026-12-23', '10:15'), { week: '2026-12-23', slot: '2026-12-23:am' });
  assert.equal(FIRST_WEEK, '2026-12-16');
});
