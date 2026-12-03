// The e2e clock (1 Dec — every branch red on the 1st): «هذا الشهر», the default period of the reports, the dashboard, the logs and
// the payroll, is one day long on the 1st of a month, while the mock seeds its rows days back (orders 3 days old, a campaign's week,
// last month's payroll — the oldest row counted in it 10 days old). So the tests run on a clock moved by whole weeks — the weekday
// kept — into days 11–21 of the month; days 11–21 are never moved (2 Dec: day 10 was in the window, and on it the 10-day-old order
// fell in last month — the run of 23:06 in Cairo on the 2nd, started an hour later on the 3rd and moved a week on, to the 10th). The Node side (this worker: the mock and the specs) is moved here, once per process; the page's Date by
// browserShift(page) (installSupabaseMock calls it) — the same number of days on both sides, so every relative window holds.
// Playwright's own clock (page.clock.install / setFixedTime) takes the worker's Date.now(), so it is on the moved clock too.
// Live runs (E2E_SUPABASE_LIVE=1) are never moved: a real server keeps the real time.
//
// The hour is the machine's — the suite passes at any hour: days are Cairo's on both sides (the page's zone is the config's
// timezoneId, the mock's and the specs' days come from cairo.mjs), so the hours when UTC is still on Cairo's yesterday (22:00Z to
// midnight, from 21:00Z in summer — the CI run of 30 Nov) are like any other. Two things about the hour:
// - E2E_NOW=<an instant>: the run starts at that moment instead of the machine's and ticks on from there — how a failure of a
//   certain hour or date is reproduced, and its fix proven:
//     E2E_NOW=2026-11-30T23:30:00Z npm run e2e   (01:30 on 1 Dec in Cairo while UTC still reads 30 Nov)
//     E2E_NOW=2027-07-31T21:30:00Z npm run e2e   (the same in summer, when Cairo is three hours ahead)
//   The move by whole weeks then applies to that moment as it does to the machine's. Not a moment before the mock's own
//   fixed rows (October 2026): they would be in the future there.
// - A run never crosses Cairo's midnight: one that starts in the day's last hour starts an hour later, after it. The specs keep
//   «today» for a whole file (const T = hrToday()) and a test reads the day more than once — a day that turns under them is not
//   what they test. (So the last hour of Cairo's day is the one hour no run is in; E2E_NOW moves the same way.)
// The runner works the start out once and hands it to its workers (E2E_CLOCK_OFFSET), so a whole run is on one clock.
const DAY = 86400000; const HOUR = 3600000;
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const cairo = (ms) => { const p = Object.fromEntries(FMT.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)])); return { day: p.day, hour: p.hour }; };
/** The move for a moment: 0 on days 11–21 (Cairo), else whole weeks into them. */
export function shiftFor(ms) {
  const d = cairo(ms).day;
  if (d < 11) return 7 * Math.ceil((11 - d) / 7) * DAY;
  if (d > 21) return -7 * Math.ceil((d - 21) / 7) * DAY;
  return 0;
}
/** An hour, when the moment is in the last hour of Cairo's day (a run started then would cross midnight); else 0. */
export const midnightSkip = (ms) => (cairo(ms).hour === 23 ? HOUR : 0);
/** The run's start as an offset from the machine's clock: E2E_NOW's moment (the machine's without it), past Cairo's midnight when
 *  that is under an hour away. Worked out by the first process (the runner) and read by the ones it starts (env.E2E_CLOCK_OFFSET). */
export function startOffset(env, nowMs) {
  if (env.E2E_CLOCK_OFFSET == null || env.E2E_CLOCK_OFFSET === '') {
    let off = 0;
    if (env.E2E_NOW) { const t = Date.parse(env.E2E_NOW); if (!Number.isFinite(t)) throw new Error('E2E_NOW is not an instant (like 2026-11-30T23:30:00Z): ' + env.E2E_NOW); off = t - nowMs; }
    env.E2E_CLOCK_OFFSET = String(off + midnightSkip(nowMs + off));
  }
  const off = Number(env.E2E_CLOCK_OFFSET); if (!Number.isFinite(off)) throw new Error('E2E_CLOCK_OFFSET is not a number: ' + env.E2E_CLOCK_OFFSET);
  return off;
}
// the demo copy (tools/demo) runs this file inside a page: no Node there, so no start of its own — only the move by weeks, as before
const node = typeof process === 'object' && !!process && !!process.versions && !!process.versions.node;
const env = typeof process === 'object' && process && process.env ? process.env : {};
const live = env.E2E_SUPABASE_LIVE === '1';
// once per process, whichever file imports this first (the config and the mock both do)
if (!globalThis.__ibClockShift) {
  const RealDate = globalThis.Date; const start = live || !node ? 0 : startOffset(env, RealDate.now());
  const SHIFT = live ? 0 : start + shiftFor(RealDate.now() + start);
  globalThis.__ibClockShift = { ms: SHIFT, RealDate };
  if (SHIFT) {
    globalThis.Date = new Proxy(RealDate, {
      construct: (t, args, nt) => Reflect.construct(t, args.length ? args : [RealDate.now() + SHIFT], nt),
      apply: () => new RealDate(RealDate.now() + SHIFT).toString(),
      get: (t, p, r) => (p === 'now' ? () => RealDate.now() + SHIFT : Reflect.get(t, p, r)),
    });
  }
}
/** The move in milliseconds (0 = the real clock). */
export const SHIFT_MS = globalThis.__ibClockShift.ms;
/** The page runs on the same moved clock: its Date (an init script of its context, before any of the page's own). */
export async function browserShift(page) {
  if (!SHIFT_MS) return;
  await page.context().addInitScript((ms) => { // the context: a second tab of the same test runs on it too
    if (window.__ibClockShift) return; const R = window.Date; window.__ibClockShift = ms;
    window.Date = new Proxy(R, {
      construct: (t, args, nt) => Reflect.construct(t, args.length ? args : [R.now() + ms], nt),
      apply: () => new R(R.now() + ms).toString(),
      get: (t, p, r) => (p === 'now' ? () => R.now() + ms : Reflect.get(t, p, r)),
    });
  }, SHIFT_MS);
}
