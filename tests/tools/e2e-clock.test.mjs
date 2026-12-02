import { test } from 'node:test';
import assert from 'node:assert/strict';

// The e2e clock (tests/e2e/clock.mjs — 1 Dec, every branch red on a month's first days): days 10–21 of a month (Cairo) are never
// moved; the others move by whole weeks (the weekday kept) into them — so «هذا الشهر» always holds the mock's rows from the days before.
const { midnightSkip, shiftFor, startOffset } = await import('../e2e/clock.mjs');
const DAY = 86400000; const HOUR = 3600000;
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

// The hour (30 Nov — the run that crossed Cairo's midnight): E2E_NOW starts the run at a chosen moment, and no run crosses Cairo's
// midnight — one that starts in the day's last hour starts an hour later. The runner works it out once; its workers read it.
test('E2E_NOW: the run starts at that moment — the offset worked out once, by the first process, and the same for the ones it starts', () => {
  const machine = Date.parse('2026-12-01T10:00:00Z'); const env = { E2E_NOW: '2026-11-30T23:30:00Z' };
  const off = startOffset(env, machine);
  assert.equal(machine + off, Date.parse('2026-11-30T23:30:00Z')); assert.equal(env.E2E_CLOCK_OFFSET, String(off));
  assert.equal(startOffset(env, machine + 90000), off); // a worker started a minute and a half later: the same clock, still ticking
  assert.equal(startOffset({ E2E_CLOCK_OFFSET: String(off) }, machine + 5000), off); // what a worker inherits is enough
  assert.equal(startOffset({}, machine), 0); // without it: the machine's hour
  assert.throws(() => startOffset({ E2E_NOW: 'tonight' }, machine), /E2E_NOW/); assert.throws(() => startOffset({ E2E_CLOCK_OFFSET: 'x' }, machine), /E2E_CLOCK_OFFSET/);
});

test('a run never crosses Cairo\'s midnight: in the day\'s last hour it starts an hour later — winter and summer, the machine\'s hour and E2E_NOW\'s', () => {
  const at = (iso) => Date.parse(iso);
  assert.equal(midnightSkip(at('2026-11-30T20:59:59Z')), 0); // 22:59 in Cairo
  assert.equal(midnightSkip(at('2026-11-30T21:00:00Z')), HOUR); // 23:00 → starts at 00:00
  assert.equal(midnightSkip(at('2026-11-30T21:54:00Z')), HOUR); // the run of 30 Nov (21:54Z – 22:14Z): now 00:54 – 01:14, a day that does not turn
  assert.equal(midnightSkip(at('2026-11-30T22:00:00Z')), 0); // already after it
  assert.equal(midnightSkip(at('2026-07-31T19:59:00Z')), 0); assert.equal(midnightSkip(at('2026-07-31T20:30:00Z')), HOUR); assert.equal(midnightSkip(at('2026-07-31T21:00:00Z')), 0); // summer: Cairo is three hours ahead
  const day = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  for (const now of ['2026-11-30T21:00:00Z', '2026-11-30T21:54:00Z', '2026-11-30T21:59:59Z', '2026-07-31T20:00:00Z', '2026-07-31T20:59:59Z']) {
    const start = at(now) + startOffset({}, at(now)); // the machine's own hour
    assert.equal(day(start), day(start + 59 * 60000), now + ': an hour of the run stays on one Cairo day'); assert.notEqual(day(start), day(at(now)), now);
    assert.equal(startOffset({ E2E_NOW: now }, at('2026-12-01T10:00:00Z')), at(now) - at('2026-12-01T10:00:00Z') + HOUR, now + ': E2E_NOW moves the same way');
  }
  // the whole move of a moment: the start, then the weeks — 23:30 in Cairo on 30 Nov is 00:30 on 15 Dec
  const real = at('2026-11-30T21:30:00Z'); const start = real + startOffset({}, real);
  assert.equal(new Date(start + shiftFor(start)).toISOString(), '2026-12-14T22:30:00.000Z');
});
