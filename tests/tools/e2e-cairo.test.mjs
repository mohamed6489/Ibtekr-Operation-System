import { test } from 'node:test';
import assert from 'node:assert/strict';

// The e2e calendar (tests/e2e/cairo.mjs): the mock and the specs date their rows by Cairo's day, as the app and the server count
// them — never by the UTC day of an instant, which is Cairo's yesterday from 22:00Z (21:00Z in summer) until UTC's midnight. On
// 30 Nov the CI run that crossed 22:00Z seeded «today» as 30 Nov under pages whose «هذا الشهر» was already December.
const { addDays, addMonths, cairoAt, cairoClock, cairoDay, cairoDayOf, cairoMonth, cairoStamp, isDay, monthEnd, weekday } = await import('../e2e/cairo.mjs');

test('the Cairo day of an instant: tomorrow from 22:00Z in winter and from 21:00Z in summer', () => {
  assert.equal(cairoDayOf('2026-11-30T21:59:59Z'), '2026-11-30');
  assert.equal(cairoDayOf('2026-11-30T22:00:00Z'), '2026-12-01'); // the run of 30 Nov: 1 Dec in Cairo, 30 Nov by the UTC slice
  assert.equal(cairoDayOf('2026-11-30T23:30:00Z'), '2026-12-01');
  assert.equal(cairoDayOf('2026-12-31T22:30:00Z'), '2027-01-01'); // and the year with it
  assert.equal(cairoDayOf('2026-07-31T20:59:59Z'), '2026-07-31'); // summer: three hours ahead
  assert.equal(cairoDayOf('2026-07-31T21:00:00Z'), '2026-08-01');
  assert.equal(cairoDayOf(Date.parse('2026-12-01T10:00:00Z')), '2026-12-01'); // milliseconds and a Date too
  assert.equal(cairoDayOf(new Date('2026-12-01T10:00:00Z')), '2026-12-01');
  assert.deepEqual(cairoClock('2026-07-31T21:30:00Z'), { day: '2026-08-01', hm: '00:30', min: 30 });
  assert.deepEqual(cairoClock('2026-11-30T15:05:00Z'), { day: '2026-11-30', hm: '17:05', min: 17 * 60 + 5 });
});

test('«now» is read on the same clock as the specs: today, N days from it, this month', () => {
  const today = cairoDayOf(new Date()); // the moved clock's (clock.mjs), which this file shares with the helper
  assert.equal(cairoDay(), today); assert.equal(cairoDay(0), today);
  assert.equal(cairoDay(-3), addDays(today, -3)); assert.equal(cairoDay(20), addDays(today, 20));
  assert.equal(cairoMonth(), today.slice(0, 7)); assert.equal(cairoMonth(-1), addMonths(today, -1));
  assert.equal(cairoDayOf(cairoStamp()), today); assert.equal(cairoClock(cairoStamp()).hm, '12:00');
  assert.equal(cairoDayOf(cairoStamp(-6)), addDays(today, -6)); assert.equal(cairoClock(cairoStamp(-1, '09:05')).hm, '09:05');
});

test('days on the calendar: no clock and no zone in the arithmetic', () => {
  assert.equal(addDays('2026-11-30', 1), '2026-12-01'); assert.equal(addDays('2026-12-01', -1), '2026-11-30');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28'); assert.equal(addDays('2028-03-01', -1), '2028-02-29'); assert.equal(addDays('2026-12-25', 10), '2027-01-04');
  assert.equal(addDays('2026-04-23', 2), '2026-04-25'); assert.equal(addDays('2026-10-29', 2), '2026-10-31'); // across the zone's clock changes
  assert.equal(addMonths('2026-11', 2), '2027-01'); assert.equal(addMonths('2026-01-31', 1), '2026-02'); assert.equal(addMonths('2026-03', -3), '2025-12');
  assert.equal(monthEnd('2026-11'), '2026-11-30'); assert.equal(monthEnd('2026-12-15'), '2026-12-31'); assert.equal(monthEnd('2028-02'), '2028-02-29');
  assert.equal(weekday('2026-12-01'), 2); assert.equal(weekday('2026-12-04'), 5); // a Tuesday, a Friday
  for (const bad of ['', 'today', '2026-13-01', '2026-02-30', '2026-11-30T10:00:00Z', null]) { assert.throws(() => addDays(bad, 1), /YYYY-MM-DD/, String(bad)); assert.equal(isDay(bad), false, String(bad)); }
  assert.equal(isDay('2028-02-29'), true); assert.equal(isDay('2026-02-29'), false);
});

test('an instant inside a Cairo day comes from Cairo\'s wall clock: +2 in winter, +3 in summer, right on the days the clock changes', () => {
  assert.equal(cairoAt('2026-12-01'), '2026-12-01T10:00:00.000Z'); // noon when no time is given
  assert.equal(cairoAt('2026-07-15'), '2026-07-15T09:00:00.000Z');
  assert.equal(cairoAt('2026-12-01', '00:30'), '2026-11-30T22:30:00.000Z'); // inside Cairo's day, on UTC's day before
  assert.equal(cairoAt('2026-08-01', '00:30'), '2026-07-31T21:30:00.000Z');
  assert.equal(cairoAt('2026-12-01', '23:59:30'), '2026-12-01T21:59:30.000Z');
  // 2026: summer time from Friday 24 Apr (00:00 → 01:00) to Thursday 29 Oct (24:00 → 23:00)
  for (const day of ['2026-04-23', '2026-04-24', '2026-04-25', '2026-10-29', '2026-10-30', '2026-10-31']) for (const time of ['01:00', '09:15', '12:00', '22:59']) {
    const c = cairoClock(cairoAt(day, time)); assert.equal(c.day + ' ' + c.hm, day + ' ' + time);
  }
  assert.throws(() => cairoAt('2026-12-01', 'noon'), /HH:MM/); assert.throws(() => cairoAt('1 Dec', '12:00'), /YYYY-MM-DD/); assert.throws(() => cairoDayOf('nope'), /instant/); assert.throws(() => cairoDayOf(null), /instant/); // a row without its timestamp is not «now»
});

test('a row seeded «today» is today for the page at any hour — the UTC slice was not, two (three) hours a night', () => {
  for (const now of ['2026-11-30T10:00:00Z', '2026-11-30T21:59:00Z', '2026-11-30T22:00:00Z', '2026-11-30T23:30:00Z', '2026-12-01T00:10:00Z', '2026-07-31T20:30:00Z', '2026-07-31T21:30:00Z', '2026-07-31T23:59:00Z']) {
    const today = cairoDayOf(now); const utc = new Date(now).toISOString().slice(0, 10); const hour = new Date(now).getUTCHours(); const summer = now.slice(5, 7) === '07';
    assert.equal(utc === today, hour < (summer ? 21 : 22), now); // the window the old seeds missed
    assert.equal(cairoDayOf(cairoAt(today, '12:00')), today, now); assert.equal(cairoDayOf(cairoAt(addDays(today, -3), '12:00')), addDays(today, -3), now);
  }
});
