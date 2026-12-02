import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Safwat 2 Dec (0202 acc_subscriptions): a subscription's own state on the «الاشتراكات» tab — stopped, held until a day, deleted; the
// renewal cycle and a year's cost. IBSubs is pure (app/js/pages/subs-state.js).
const src = readFileSync(new URL('../../app/js/pages/subs-state.js', import.meta.url), 'utf8');
const ctx = { window: {} }; runInNewContext(src, ctx); const S = ctx.window.IBSubs;
const plain = (v) => JSON.parse(JSON.stringify(v));

test('the key is the name trimmed and in small letters — the server\'s lower(btrim(name))', () => {
  assert.equal(S.keyOf('  Figma '), 'figma'); assert.equal(S.keyOf('WP Rocket'), 'wp rocket'); assert.equal(S.keyOf(null), '');
});

test('a hold: a month, two, three, six or a year from today; the 31st into a short month is its last day; a picked day must be after today and within 3 years', () => {
  assert.equal(S.holdUntil('m1', '2026-12-02'), '2027-01-02');
  assert.equal(S.holdUntil('m2', '2026-12-02'), '2027-02-02');
  assert.equal(S.holdUntil('y1', '2026-12-02'), '2027-12-02');
  assert.equal(S.holdUntil('m1', '2027-01-31'), '2027-02-28');
  assert.equal(S.holdUntil('nope', '2026-12-02'), '');
  assert.equal(S.holdOk('2026-12-03', '2026-12-02'), true);
  assert.equal(S.holdOk('2026-12-02', '2026-12-02'), false, 'today is no hold');
  assert.equal(S.holdOk('2029-12-03', '2026-12-02'), false, 'over 3 years');
  assert.equal(S.holdOk('03/12/2026', '2026-12-02'), false);
});

test('the state today: no row = active; stopped; held until a day still to come; a hold whose day came is active again; deleted is said apart', () => {
  const T = '2026-12-02';
  assert.deepEqual(plain(S.stateOf(null, T)), { kind: 'active', until: '', deleted: false });
  assert.deepEqual(plain(S.stateOf({ status: 'paused' }, T)), { kind: 'paused', until: '', deleted: false });
  assert.deepEqual(plain(S.stateOf({ status: 'hold', hold_until: '2027-02-02' }, T)), { kind: 'hold', until: '2027-02-02', deleted: false });
  assert.equal(S.stateOf({ status: 'hold', hold_until: '2026-12-02' }, T).kind, 'active', 'the hold ends on its day');
  assert.equal(S.stateOf({ status: 'active', deleted_at: '2026-12-01T10:00:00Z' }, T).deleted, true);
  assert.equal(S.quiet(null, T), false);
  assert.equal(S.quiet({ status: 'paused' }, T), true);
  assert.equal(S.quiet({ status: 'hold', hold_until: '2027-01-01' }, T), true);
  assert.equal(S.quiet({ status: 'hold', hold_until: '2026-11-30' }, T), false);
  assert.equal(S.quiet({ status: 'active', deleted_at: 'x' }, T), true);
});

test('the cycle: the row\'s own, else «شهري» in the note = a month, else a year; the next end by the cycle', () => {
  assert.equal(S.cycleOf({ cycle: 'quarter' }, 'شهري'), 'quarter');
  assert.equal(S.cycleOf(null, 'شهري · 19 USD'), 'month');
  assert.equal(S.cycleOf({ cycle: null }, 'Software · سنوي'), 'year');
  assert.equal(S.nextEnd('2026-04-30', 'year'), '2027-04-30');
  assert.equal(S.nextEnd('2026-01-31', 'month'), '2026-02-28');
  assert.equal(S.nextEnd('2026-11-15', 'quarter'), '2027-02-15');
  assert.equal(S.cycleName('quarter'), 'كل 3 شهور');
});

test('a year of it: paid several years ahead = its share; monthly × 12; every 3 months × 4; yearly as it is', () => {
  assert.equal(S.yearly(10788.8, 'year', 'دومين · مدفوع 10 سنين'), 1078.88);
  assert.equal(S.yearly(9170.45, 'year', 'دومين · مدفوع ٥ سنين'), 1834.09);
  assert.equal(S.yearly(1000, 'month', 'شهري'), 12000);
  assert.equal(S.yearly(300, 'quarter', ''), 1200);
  assert.equal(S.yearly(33175.5, 'year', 'سنوي'), 33175.5);
});
