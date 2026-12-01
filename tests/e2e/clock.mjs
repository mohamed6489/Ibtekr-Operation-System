// The e2e clock (1 Dec — every branch red on the 1st): «هذا الشهر», the default period of the reports, the dashboard, the logs and
// the payroll, is one day long on the 1st of a month, while the mock seeds its rows days back (orders 3 days old, a campaign's week,
// last month's payroll). So the tests run on a clock moved by whole weeks — the weekday kept — into days 10–21 of the month; days
// 10–21 are never moved. The Node side (this worker: the mock and the specs) is moved here, once per process; the page's Date by
// browserShift(page) (installSupabaseMock calls it) — the same number of days on both sides, so every relative window holds.
// Playwright's own clock (page.clock.install / setFixedTime) takes the worker's Date.now(), so it is on the moved clock too.
// Live runs (E2E_SUPABASE_LIVE=1) are never moved: a real server keeps the real time.
const DAY = 86400000;
const cairoDay = (ms) => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', day: '2-digit' }).format(new Date(ms)));
/** The move for a moment: 0 on days 10–21 (Cairo), else whole weeks into them. */
export function shiftFor(ms) {
  const d = cairoDay(ms);
  if (d < 10) return 7 * Math.ceil((10 - d) / 7) * DAY;
  if (d > 21) return -7 * Math.ceil((d - 21) / 7) * DAY;
  return 0;
}
const live = process.env.E2E_SUPABASE_LIVE === '1';
// once per process, whichever file imports this first (the config and the mock both do)
if (!globalThis.__ibClockShift) {
  const RealDate = globalThis.Date; const SHIFT = live ? 0 : shiftFor(RealDate.now());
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
