// The system counts its own requests (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 7–10 — Safwat 14 Dec): two
// readings of PostgREST's per-role counters make a measured stretch, the stretches make the billing cycle, and the cycle is held
// against the plan's egress and logs. The counts are exact; the gigabytes an estimate with the backup's own bytes added.
import test from 'node:test';
import assert from 'node:assert/strict';
import { USAGE_DAYS, USAGE_DEFAULTS, cycleOf, readingOf, usageCfg, usageStep, usageView } from '../../supabase/functions/_shared/usage-meter.js';

const at = (day, hour = 7) => day + 'T' + String(hour).padStart(2, '0') + ':00:00Z';
const iso = (day, hour = 7) => day + 'T' + String(hour).padStart(2, '0') + ':00:00.000Z';
const reading = (day, svc, auth, more = {}) => ({ at: at(day), requests: { service_role: svc, authenticated: auth, anon: 10 }, ...more });
const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// n days of readings at 07:00 UTC, `per` requests a day (4 in 5 the server's), starting the day after `from`
function days(from, n, per, more = () => ({})) {
  let state = usageStep(null, reading(from, 1_000_000, 500_000), from).value;
  for (let i = 1; i <= n; i++) {
    const d = addDay(from, i); const last = state.last;
    state = usageStep(state, reading(d, last.svc + per * 0.8, last.auth + per * 0.2, more(d)), d).value;
  }
  return state;
}

test('a reading: the three roles\' counters and the statistics\' reset time, and blind when they could not be read', () => {
  assert.deepEqual(readingOf(reading('2026-12-14', 5, 7)), { at: iso('2026-12-14'), svc: 5, auth: 7, anon: 10, reset: null });
  assert.equal(readingOf(reading('2026-12-14', 5, 7, { reset_at: '2026-12-06T19:00:00+00:00' })).reset, '2026-12-06T19:00:00.000Z');
  assert.equal(readingOf(reading('2026-12-14', 5, 7, { reset_at: '2026-12-20T00:00:00Z' })).reset, null, 'a reset in the future is no reset time');
  assert.equal(readingOf({ at: at('2026-12-14'), requests: null }), null, 'no pg_stat_statements');
  assert.equal(readingOf({ at: at('2026-12-14'), requests: { service_role: 0, authenticated: 0 } }), null, 'PostgREST\'s statement not found is not «no requests»');
  assert.equal(readingOf({ at: 'yesterday', requests: { service_role: 5 } }), null);
  assert.equal(readingOf(null), null);
  assert.deepEqual(readingOf({ at: at('2026-12-14'), requests: { service_role: 9 } }), { at: iso('2026-12-14'), svc: 9, auth: 0, anon: 0, reset: null });
});

test('without a reset time the first reading only starts the count; the second makes a stretch of the difference', () => {
  const a = usageStep(null, reading('2026-12-14', 1000, 400), '2026-12-14');
  assert.deepEqual([a.write, a.first, a.blind], [true, true, false]); assert.deepEqual(a.value.days, []);
  assert.equal(usageView(a.value, {}, '2026-12-14'), null, 'nothing to say before a stretch is counted');
  const b = usageStep(a.value, reading('2026-12-15', 65000, 20400), '2026-12-15');
  assert.deepEqual(b.value.days, [{ d: '2026-12-15', at: iso('2026-12-15'), h: 24, svc: 64000, auth: 20000, anon: 0 }]);
  assert.deepEqual(b.value.last, { at: iso('2026-12-15'), svc: 65000, auth: 20400, anon: 10 });
  assert.deepEqual([b.write, b.first], [true, false]);
});

test('the first reading is a measurement when the statistics say when they were reset: the requests since then', () => {
  // 14 Dec as it was read: 495,413 + 157,040 requests since 6 Dec 19:00 UTC
  const r = { at: '2026-12-14T11:00:00Z', reset_at: '2026-12-06T19:00:00Z', requests: { service_role: 495413, authenticated: 157040, anon: 40 } };
  const a = usageStep(null, r, '2026-12-14');
  assert.deepEqual([a.write, a.first], [true, false]);
  assert.deepEqual(a.value.days, [{ d: '2026-12-14', at: '2026-12-14T11:00:00.000Z', h: 184, svc: 495413, auth: 157040, anon: 40 }]);
  const v = usageView(a.value, { cycle_day: 22 }, '2026-12-14');
  assert.deepEqual([v.day.svc, v.day.auth, v.day.total], [Math.round((495413 * 24) / 184), Math.round((157080 * 24) / 184), 85108], '≈ 85 thousand a day — 3 in 4 the server\'s own');
  // the cycle began on 22 Nov: 184 of its 539 hours were counted, the rest goes at the average — and it says so
  assert.equal(v.cycle.partial, true); assert.equal(v.cycle.sofar, Math.round(652493 + (85108 / 24) * (539 - 184)));
  assert.equal(v.level, 'over');
  // a reset minutes ago measures nothing yet
  const soon = usageStep(null, { ...r, reset_at: '2026-12-14T10:40:00Z' }, '2026-12-14');
  assert.deepEqual([soon.first, soon.value.days], [true, []]);
});

test('a reading that could not be made changes nothing; one sooner than an hour adds nothing', () => {
  const a = usageStep(null, reading('2026-12-14', 1000, 400), '2026-12-14');
  const blind = usageStep(a.value, { at: at('2026-12-15'), requests: null }, '2026-12-15');
  assert.deepEqual([blind.write, blind.blind], [false, true]); assert.deepEqual(blind.value, a.value);
  const soon = usageStep(a.value, { at: '2026-12-14T07:20:00Z', requests: { service_role: 1500, authenticated: 400 } }, '2026-12-14');
  assert.deepEqual([soon.write, soon.blind], [false, false]); assert.deepEqual(soon.value.last, a.value.last, 'the earlier reading stays the one to compare with');
  assert.equal(usageStep(a.value, reading('2026-12-15', 2000, 500), 'tomorrow').blind, true, 'a day that is not a date');
});

test('counters that went down were reset: they hold the requests since the reset — from its time when known; two readings in a day add up', () => {
  const a = usageStep(null, reading('2026-12-14', 900000, 300000), '2026-12-14');
  // the reset's time unknown: the stretch is taken from the reading before
  const b = usageStep(a.value, reading('2026-12-15', 30000, 9000), '2026-12-15');
  assert.deepEqual(b.value.days, [{ d: '2026-12-15', at: iso('2026-12-15'), h: 24, svc: 30000, auth: 9000, anon: 10, reset: true }]);
  // known (01:00): the same requests took six hours, not twenty-four
  const k = usageStep(a.value, reading('2026-12-15', 30000, 9000, { reset_at: '2026-12-15T01:00:00Z' }), '2026-12-15');
  assert.deepEqual(k.value.days, [{ d: '2026-12-15', at: iso('2026-12-15'), h: 6, svc: 30000, auth: 9000, anon: 10, reset: true }]);
  assert.equal(usageView(k.value, {}, '2026-12-15').day.total, (39010 * 24) / 6);
  // a reset time older than the reading before is not this drop's (the counters fell for another reason): from the reading before
  assert.equal(usageStep(a.value, reading('2026-12-15', 30000, 9000, { reset_at: '2026-12-01T00:00:00Z' }), '2026-12-15').value.days[0].h, 24);
  const c = usageStep(b.value, { at: '2026-12-15T19:00:00Z', requests: { service_role: 60000, authenticated: 19000, anon: 10 } }, '2026-12-15');
  assert.deepEqual(c.value.days, [{ d: '2026-12-15', at: '2026-12-15T19:00:00.000Z', h: 36, svc: 60000, auth: 19000, anon: 10, reset: true }]);
  const v = usageView(c.value, {}, '2026-12-15');
  assert.equal(v.day.total, Math.round((79010 * 24) / 36), 'the stretch is said as a 24-hour rate'); assert.equal(v.day.reset, true);
});

test('the backup\'s bytes join the stretch its run fell in — once', () => {
  const a = usageStep(null, reading('2026-12-14', 1000, 400), '2026-12-14');
  const run = { at: '2026-12-15T00:17:00Z', raw_bytes: 41_000_000 };
  const b = usageStep(a.value, reading('2026-12-15', 65000, 20400, { backup: run }), '2026-12-15');
  assert.equal(b.value.days[0].bk, 41_000_000);
  const c = usageStep(b.value, reading('2026-12-16', 129000, 40400, { backup: run }), '2026-12-16');
  assert.equal(c.value.days[1].bk, undefined, 'the same run is not counted again the day after');
  const d = usageStep(c.value, reading('2026-12-17', 193000, 60400, { backup: { at: '2026-12-16T22:17:00Z' } }), '2026-12-17');
  assert.equal(d.value.days[2].bk, undefined, 'a beat without a size adds nothing');
});

test('only the last days are kept, in order', () => {
  const s = days('2026-01-01', USAGE_DAYS + 9, 1000);
  assert.equal(s.days.length, USAGE_DAYS); assert.equal(s.days[0].d, addDay('2026-01-01', 10)); assert.equal(s.days.at(-1).d, addDay('2026-01-01', USAGE_DAYS + 9));
  assert.ok(s.days.every((e, i) => i === 0 || s.days[i - 1].d < e.d));
});

test('the billing cycle a day falls in', () => {
  assert.deepEqual(cycleOf('2026-12-15', 22), { from: '2026-11-22', to: '2026-12-22', days: 30, elapsed: 23, left: 7 });
  assert.deepEqual(cycleOf('2026-12-22', 22), { from: '2026-12-22', to: '2027-01-22', days: 31, elapsed: 0, left: 31 });
  assert.deepEqual(cycleOf('2027-01-05', 22), { from: '2026-12-22', to: '2027-01-22', days: 31, elapsed: 14, left: 17 });
  assert.deepEqual(cycleOf('2026-03-10', 1), { from: '2026-03-01', to: '2026-04-01', days: 31, elapsed: 9, left: 22 });
});

test('the settings: the Free plan when absent, a value out of range falls back', () => {
  assert.deepEqual(usageCfg(null), USAGE_DEFAULTS);
  assert.deepEqual(usageCfg({ cycle_day: 22, egress_gb: 250, logs_gb: 100, logs_grace: false }), { ...USAGE_DEFAULTS, cycle_day: 22, egress_gb: 250, logs_gb: 100, logs_grace: false });
  assert.deepEqual(usageCfg({ cycle_day: 31, egress_gb: -1, warn_pct: 500, req_bytes: 'x', logs_grace: 'no' }), USAGE_DEFAULTS, 'a cycle day past the 28th, a negative limit, a percent past 100');
});

test('a whole cycle counted: so far is what was counted, the rest of the cycle at the last days\' rate, each limit its own level', () => {
  // from the 1st: 14 days at 10 thousand a day, read at 07:00 — the 7 hours before the first reading go at the average
  const s = days('2026-03-01', 14, 10000);
  const v = usageView(s, { cycle_day: 1 }, '2026-03-15');
  assert.deepEqual(v.cycle, { from: '2026-03-01', to: '2026-04-01', days: 31, elapsed: 14, left: 17, sofar: 142917, projected: 310000, partial: false });
  assert.deepEqual([v.day.svc, v.day.auth, v.day.total, v.avg], [8000, 2000, 10000, 10000]);
  assert.equal(v.egress.projected_gb, Math.round(((310000 * USAGE_DEFAULTS.req_bytes) / 1e9) * 100) / 100);
  assert.deepEqual([v.egress.level, v.logs.level, v.level, v.over], ['ok', 'ok', 'ok', []]);
  assert.equal(v.logs.allow, Math.floor(1e9 / USAGE_DEFAULTS.log_bytes / 31), 'the requests a day that fit the logs\' limit');
  // the same month at 20 thousand a day: the logs pass their limit (in grace = a warning), the egress stays inside
  const w = usageView(days('2026-03-01', 14, 20000), { cycle_day: 1 }, '2026-03-15');
  assert.deepEqual([w.egress.level, w.logs.level, w.level, w.over], ['ok', 'over', 'warn', ['logs']]);
  assert.equal(usageView(days('2026-03-01', 14, 20000), { cycle_day: 1, logs_grace: false }, '2026-03-15').level, 'over', 'once Supabase enforces the logs\' limit');
  // … and at 60 thousand the egress passes its own
  const x = usageView(days('2026-03-01', 14, 60000), { cycle_day: 1 }, '2026-03-15');
  assert.deepEqual([x.egress.level, x.level, x.over], ['over', 'over', ['logs', 'egress']]);
  // close to the egress limit: 80% of it or more
  const near = usageView(days('2026-03-01', 14, 48000), { cycle_day: 1, logs_gb: 100 }, '2026-03-15');
  assert.deepEqual([near.egress.level, near.level, near.over], ['warn', 'warn', ['egress']]); assert.ok(near.egress.pct >= 80 && near.egress.pct < 100);
});

test('a cycle the count joined in the middle: the hours before it are taken at the average, and it says so', () => {
  const s = days('2026-12-14', 1, 84000);
  const v = usageView(s, { cycle_day: 22 }, '2026-12-15');
  assert.equal(v.cycle.partial, true); assert.equal(v.cycle.sofar, (84000 * (23 * 24 + 7)) / 24, '23 days and 7 hours of the cycle at 84 thousand a day'); assert.equal(v.cycle.projected, 84000 * 30);
  // the day the cycle turns only the hours past midnight count — the stretch that straddles the turn is split
  const t = usageView(days('2026-12-14', 8, 84000), { cycle_day: 22 }, '2026-12-22');
  assert.deepEqual([t.cycle.from, t.cycle.elapsed, t.cycle.sofar, t.cycle.partial], ['2026-12-22', 0, (84000 * 7) / 24, false]);
  const u = usageView(days('2026-12-14', 9, 84000), { cycle_day: 22 }, '2026-12-23');
  assert.deepEqual([u.cycle.elapsed, u.cycle.sofar, u.cycle.partial], [1, (84000 * 31) / 24, false]);
});

test('a long first stretch counts only its part inside the cycle', () => {
  // ten days of requests known from the reset time, read the day after the cycle turned
  const a = usageStep(null, { at: '2026-12-23T07:00:00Z', reset_at: '2026-12-13T07:00:00Z', requests: { service_role: 640000, authenticated: 200000, anon: 0 } }, '2026-12-23');
  assert.equal(a.value.days[0].h, 240);
  const v = usageView(a.value, { cycle_day: 22 }, '2026-12-23');
  assert.deepEqual([v.day.total, v.cycle.sofar, v.cycle.partial], [84000, (840000 * 31) / 240, false], '31 of its 240 hours are this cycle\'s');
  assert.equal(v.cycle.projected, Math.round(108500 + 84000 * (30 - 7 / 24)));
});

test('the backups\' bytes are added to the egress — what they pulled so far, and one a day for the days left', () => {
  const plain = usageView(days('2026-03-01', 14, 10000), { cycle_day: 1 }, '2026-03-15');
  const withBk = usageView(days('2026-03-01', 14, 10000, (d) => ({ backup: { at: d + 'T00:17:00Z', raw_bytes: 40_000_000 } })), { cycle_day: 1 }, '2026-03-15');
  assert.equal(withBk.egress.backup_gb, 1.23, '14 nights so far + the 16.7 days to come, 40 MB each');
  assert.equal(Math.round((withBk.egress.projected_gb - plain.egress.projected_gb) * 100) / 100, 1.23);
  assert.equal(Math.round((withBk.egress.sofar_gb - plain.egress.sofar_gb) * 100) / 100, 0.56);
  assert.equal(withBk.logs.projected_gb, plain.logs.projected_gb, 'a dump writes no API log');
  assert.ok(withBk.egress.allow < plain.egress.allow, 'the backup takes its share of the day\'s allowance');
  assert.equal(plain.egress.backup_gb, 0);
});

test('the view of nothing; an entry kept without its time is taken at the check\'s hour', () => {
  assert.equal(usageView(null, {}, '2026-12-15'), null); assert.equal(usageView({ days: [] }, {}, '2026-12-15'), null);
  assert.equal(usageView({ days: [{ d: 'x', h: 24, svc: 1, auth: 1 }] }, {}, '2026-12-15'), null, 'an entry that is not a day is dropped');
  const v = usageView({ days: [{ d: '2026-03-15', h: 24, svc: 8000, auth: 2000 }] }, { cycle_day: 1 }, '2026-03-15');
  assert.deepEqual([v.day.total, v.cycle.partial], [10000, true]);
});
