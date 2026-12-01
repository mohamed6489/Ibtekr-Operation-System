import { test } from 'node:test';
import assert from 'node:assert/strict';

// The e2e clock (tests/e2e/clock.mjs — 1 Dec, every branch red on a month's first days): days 10–21 of a month (Cairo) are never
// moved; the others move by whole weeks (the weekday kept) into them — so «هذا الشهر» always holds the mock's rows from the days before.
const { shiftFor } = await import('../e2e/clock.mjs');
const DAY = 86400000;
const at = (iso) => Date.parse(iso + 'T10:00:00Z'); // noon in Cairo
const cairo = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); // YYYY-MM-DD

test('days 10–21 stay; the others move by whole weeks into them, the weekday kept, in the same month', () => {
  for (const month of ['2026-02', '2026-11', '2026-12', '2027-04']) {
    const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
    for (let d = 1; d <= days; d++) {
      const iso = month + '-' + String(d).padStart(2, '0'); const ms = at(iso); const s = shiftFor(ms);
      if (d >= 10 && d <= 21) { assert.equal(s, 0, iso); continue; }
      assert.equal(Math.abs(s) % (7 * DAY), 0, iso + ": whole weeks");
      const moved = new Date(ms + s); const md = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', day: '2-digit' }).format(moved));
      assert.ok(md >= 10 && md <= 21, iso + ' → ' + cairo(ms + s));
      assert.equal(cairo(ms + s).slice(0, 7), month, iso + ': the same month');
      assert.equal(new Date(ms).getUTCDay(), moved.getUTCDay(), iso + ': the same weekday');
    }
  }
});

test('the 1st of December (the day it broke) moves two weeks on, to the 15th', () => {
  assert.equal(shiftFor(at('2026-12-01')), 14 * DAY);
  assert.equal(shiftFor(at('2026-11-30')), -14 * DAY);
});
