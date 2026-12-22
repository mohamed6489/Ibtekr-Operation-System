import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../supabase/functions/_shared/campaign-safety.js';
// The campaigns' safety rules (Safwat 22 Dec «زود اعدادات منع الحظر دي» — docs/superpowers/plans/2026-12-22-campaign-safety.md): one file in
// two copies letter for letter — the page's and the senders'.
const R = globalThis.IBCampSafety; const D = R.DEFAULTS;
const at = (hhmm, day = '2026-12-22') => Date.parse(day + 'T' + hhmm + ':00+02:00'); // Cairo in winter
const ago = (now, s) => new Date(now - s * 1000).toISOString();

test('the page\'s copy and the senders\' copy are the same file', () => {
  const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
  assert.equal(read('app/js/pages/campaign-safety.js'), read('supabase/functions/_shared/campaign-safety.js'));
});

test('the start is the calm one Safwat agreed to; whatever is saved is kept inside the limits', () => {
  assert.deepEqual({ ...D }, { on: true, gapMin: 25, gapMax: 60, batch: 20, batchRest: 300, rest50: 600, rest100: 1200, perHour: 40, perDay: 200, errorWait: 120, from: '09:00', to: '22:00', complaint: true, againDays: 7, stopPct: 5 });
  for (const v of [null, undefined, 'x', [], {}]) assert.deepEqual(R.clean(v), { ...D });
  const low = R.clean({ gapMin: 2, gapMax: 5, batch: 1, perHour: 0, perDay: -4, errorWait: 0, stopPct: 0, againDays: -1 }); // the picture's 2–5 s are under the floor
  assert.deepEqual([low.gapMin, low.gapMax, low.batch, low.perHour, low.perDay, low.errorWait, low.stopPct, low.againDays], [20, 20, 5, 1, 1, 5, 1, 0]);
  const high = R.clean({ gapMin: 9999, gapMax: 30, batch: 5000, perHour: 9999, perDay: 1e9, batchRest: 1e9, rest100: 1e9 });
  assert.deepEqual([high.gapMin, high.gapMax, high.batch, high.perHour, high.perDay, high.batchRest, high.rest100], [600, 600, 100, 200, 1000, 7200, 14400], 'the longest is never under the shortest');
  assert.deepEqual([R.clean({ from: '22:00', to: '09:00' }).from, R.clean({ from: 'x' }).from, R.clean({ from: '10:30', to: '20:00' }).from], ['09:00', '09:00', '10:30']);
  assert.equal(R.clean({ on: 'yes' }).on, true); assert.equal(R.clean({ on: false }).on, false);
});

test('the form\'s words: every field by its own limit, the longest gap and the last hour after the first', () => {
  assert.deepEqual(R.errors(D), {});
  const e = R.errors({ ...D, gapMin: 5, gapMax: '', batch: '12.5', perHour: 'abc', againDays: 100 });
  assert.deepEqual([e.gapMin, e.gapMax, e.batch, e.perHour, e.againDays], ['من 20 لـ 600', 'اكتب رقم', 'اكتب رقم', 'اكتب رقم', 'من 0 لـ 60']);
  assert.equal(R.errors({ ...D, gapMin: 60, gapMax: 30 }).gapMax, 'لازم يبقى قد الحد الأدنى أو أكتر');
  assert.equal(R.errors({ ...D, from: '10:00', to: '10:00' }).to, 'لازم يبقى بعد أول ميعاد'); assert.equal(R.errors({ ...D, from: '' }).from, 'اختار الميعاد');
});

test('the hours by Cairo, and how long to the next one', () => {
  assert.deepEqual(R.hours(at('09:00'), D), { open: true, waitMs: 0 }); assert.equal(R.hours(at('21:59'), D).open, true);
  assert.deepEqual(R.hours(at('22:00'), D), { open: false, waitMs: 11 * 3600e3 }); assert.deepEqual(R.hours(at('08:30'), D), { open: false, waitMs: 1800e3 });
  assert.equal(R.hours(Date.parse('2026-07-04T06:30:00Z'), D).open, true, '9:30 in summer (+3)');
  assert.equal(R.tomorrow(at('20:00'), D), 13 * 3600e3);
});

test('the gap: random between the two, and the same one however many times the bridge asks', () => {
  const g = Array.from({ length: 2000 }, (_, i) => R.gapOf(i + 1, D));
  assert.ok(Math.min(...g) === 25 && Math.max(...g) === 60, 'inside the two, both reached');
  const avg = g.reduce((a, b) => a + b, 0) / g.length; assert.ok(avg > 41 && avg < 44, 'evenly: ' + avg);
  assert.ok(new Set(g.slice(0, 40)).size > 15, 'not a pattern'); assert.equal(R.gapOf(77, D), R.gapOf(77, D));
  assert.equal(R.gapOf(77, { on: false }), R.FLOOR, 'the protection off: 20 seconds, never less');
});

test('may the number send now: hours, the day, the hour, a send in flight, the gap, an error, the rests', () => {
  const now = at('12:00'); const gap = R.gapOf(9, D);
  const f = { day: 3, hour: 3, hour_at: ago(now, 900), last_id: 9, last_at: ago(now, 100), sent_at: ago(now, 100), last_bad: false, claimed_at: null };
  assert.deepEqual(R.pace({}, D, now), { ok: true }, 'nothing went yet'); assert.deepEqual(R.pace(f, D, now), { ok: true });
  assert.deepEqual(R.pace(f, D, at('23:00')), { ok: false, why: 'hours', waitMs: 10 * 3600e3 });
  assert.deepEqual(R.pace({ ...f, day: 200 }, D, now), { ok: false, why: 'day', waitMs: 21 * 3600e3 });
  assert.deepEqual(R.pace({ ...f, hour: 40 }, D, now), { ok: false, why: 'hour', waitMs: 2700e3 }, 'until the hour\'s first one leaves it');
  assert.deepEqual(R.pace({ ...f, last_at: ago(now, 10), sent_at: ago(now, 10) }, D, now), { ok: false, why: 'gap', waitMs: (gap - 10) * 1000 });
  assert.deepEqual(R.pace({ ...f, last_bad: true }, D, now), { ok: false, why: 'error', waitMs: 20e3 }, 'two minutes after one that failed');
  assert.deepEqual([R.pace({ ...f, claimed_at: ago(now, 5) }, D, now).ok, R.pace({ ...f, claimed_at: ago(now, 121) }, D, now).ok], [false, true], 'one in flight holds the next — for two minutes');
  // the rests: after the batch / 50 / 100, the longest wins, counted from the last message that went (a number looked up since does not move it)
  assert.deepEqual([R.restOf(19, D), R.restOf(20, D), R.restOf(50, D), R.restOf(100, D), R.restOf(0, D)], [0, 300, 600, 1200, 0]);
  assert.deepEqual(R.pace({ ...f, day: 20, sent_at: ago(now, 100), last_at: ago(now, 70) }, D, now), { ok: false, why: 'rest', waitMs: 200e3 });
  assert.equal(R.pace({ ...f, day: 20, sent_at: ago(now, 301), last_at: ago(now, 301) }, D, now).ok, true);
  // off: 20 seconds, and the hours stay
  const off = { ...D, on: false };
  assert.equal(R.pace({ ...f, day: 5000, hour: 900, last_at: ago(now, 21), sent_at: ago(now, 21) }, off, now).ok, true); assert.equal(R.pace(f, off, at('23:00')).why, 'hours');
});

test('a campaign stops by itself: three refused in a row, ten numbers in a row not on WhatsApp, or the share of the refused and the «إيقاف» after twenty', () => {
  const s = (r) => R.stopWhy(r, D);
  assert.equal(s({ tried: 3, refused: 3, stops: 0, streak: 3 }), 'streak'); assert.equal(s({ tried: 2, refused: 2, streak: 2 }), null);
  assert.equal(s({ tried: 0, misses: 10 }), 'numbers'); assert.equal(s({ tried: 40, misses: 9 }), null);
  assert.equal(s({ tried: 19, refused: 0, stops: 5, streak: 0 }), null, 'one failure in the first twenty does not stop it (it did)');
  assert.equal(s({ tried: 20, refused: 0, stops: 1, streak: 0 }), null, '5% is not over 5%'); assert.equal(s({ tried: 20, refused: 0, stops: 2 }), 'stops'); assert.equal(s({ tried: 40, refused: 2, stops: 1 }), 'refused');
  assert.equal(R.stopWhy({ tried: 100, refused: 0, stops: 6 }, { on: false }), 'stops', 'the protection off: it still stops');
  for (const k of ['streak', 'numbers', 'stops', 'refused', 'logged_out', 'no_template']) assert.ok(R.STOP_WHY[k], k);
});

test('how long it takes, in words', () => {
  assert.deepEqual([R.human(0), R.human(45), R.human(60), R.human(300), R.human(1200), R.human(3660), R.human(7200)], ['من غير', '45 ثانية', 'دقيقة', '5 دقايق', '20 دقيقة', 'ساعة ودقيقة', 'ساعتين']);
  assert.deepEqual([R.t12('09:00'), R.t12('22:00'), R.t12('00:05'), R.t12('12:30')], ['9:00 ص', '10:00 م', '12:05 ص', '12:30 م']);
  const w = R.describe(D); assert.match(w[0], /من 25 لـ 60 ثانية عشوائي/); assert.match(w.join(' '), /راحة 5 دقايق بعد كل 20 رسالة/); assert.match(w.join(' '), /40 رسالة في الساعة و200 في اليوم/); assert.match(w.at(-1), /من 9:00 ص لـ 10:00 م/);
  assert.match(R.describe({ on: false })[0], /الحماية مقفولة/);
  const e = R.estimate(124, D, { startMs: at('10:00'), cap: 200 }); assert.deepEqual(e.days, [124]); assert.ok(e.seconds > 3 * 3600 && e.seconds < 4 * 3600, String(e.seconds));
  assert.deepEqual(R.estimate(300, D, { startMs: at('09:00'), cap: 1000 }).days, [200, 100], 'the number\'s cap of the day'); assert.deepEqual(R.estimate(10, D, { startMs: at('09:00'), cap: 4 }).days, [4, 4, 2], 'the campaign\'s own');
  assert.deepEqual(R.estimate(30, D, { startMs: at('12:00'), cap: 500, sentToday: 190 }).days, [10, 20], 'what the number sent today counts'); assert.deepEqual(R.estimate(0, D), { days: [], seconds: 0 });
});
