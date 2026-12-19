// _shared/bosta-cashout.js — the shipping plan task 6: Bosta's Wednesday transfer reminder slots (10 AM Wednesday, 6 PM every day)
import test from 'node:test';
import assert from 'node:assert/strict';
import { slotOf, weekOf, periodStart, modeOf, FIRST_WEEK } from '../../supabase/functions/_shared/bosta-cashout.js';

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

// 0267 (Safwat 15 Dec — decisions 1–4): «daily» = every day but Friday, 10 AM then 6 PM; the next day's 10 AM starts a new period
test('slotOf daily: every day but Friday at 10 AM, 6 PM the same day and the next until the next period; Friday has none of its own', () => {
  assert.deepEqual(slotOf('2026-12-17', '09:00', 'daily'), { week: '2026-12-16', slot: '2026-12-16:pm' }, 'Thursday before 10: Wednesday\'s 6 PM');
  assert.deepEqual(slotOf('2026-12-17', '10:00', 'daily'), { week: '2026-12-17', slot: '2026-12-17:am' });
  assert.deepEqual(slotOf('2026-12-17', '18:00', 'daily'), { week: '2026-12-17', slot: '2026-12-17:pm' });
  // Friday 18 Dec: no transfer — Thursday's reminder repeats at 6 PM
  assert.deepEqual(slotOf('2026-12-18', '10:30', 'daily'), { week: '2026-12-17', slot: '2026-12-17:pm' });
  assert.deepEqual(slotOf('2026-12-18', '18:10', 'daily'), { week: '2026-12-17', slot: '2026-12-18:pm' });
  // Saturday before 10 AM: Friday's 6 PM (Thursday's period); at 10 AM a new period
  assert.deepEqual(slotOf('2026-12-19', '09:59', 'daily'), { week: '2026-12-17', slot: '2026-12-18:pm' });
  assert.deepEqual(slotOf('2026-12-19', '10:00', 'daily'), { week: '2026-12-19', slot: '2026-12-19:am' });
  assert.equal(periodStart('2026-12-18', 'daily'), '2026-12-17'); assert.equal(periodStart('2026-12-20', 'weekly'), '2026-12-16');
  assert.equal(modeOf('x'), 'weekly'); assert.equal(modeOf(undefined), 'weekly'); assert.equal(modeOf('daily'), 'daily');
});

test('slotOf: weekly is the default and as it was; a switch mid-week just moves the period day (the money is the server\'s, after the last transfer)', () => {
  for (const [d, t] of [['2026-12-17', '09:00'], ['2026-12-22', '20:00'], ['2026-12-23', '08:00'], ['2026-12-23', '10:15']]) assert.deepEqual(slotOf(d, t, 'weekly'), slotOf(d, t));
  assert.deepEqual(slotOf('2026-12-19', '12:00', 'weekly'), { week: '2026-12-16', slot: '2026-12-18:pm' });
  assert.deepEqual(slotOf('2026-12-19', '12:00', 'daily'), { week: '2026-12-19', slot: '2026-12-19:am' });
});
