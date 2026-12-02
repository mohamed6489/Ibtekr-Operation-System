// The e2e calendar: Cairo's. The app counts its days there — the server by the zone's name (every RPC's «النهارده»,
// `(ts at time zone 'Africa/Cairo')::date`), IBKit and the adapters by Intl's 'Africa/Cairo', IBOrders.today() by the browser's own
// clock (the team's browsers are in Cairo; the tests' page is too — the config's timezoneId). The mock and the specs date their
// rows the same way, with the helpers below and never with the UTC slice of an instant (new Date().toISOString().slice(0, 10)):
// from 22:00Z — 21:00Z in summer — until UTC's midnight it is already tomorrow in Cairo, so that slice names Cairo's yesterday
// (the CI run of 30 Nov that crossed 22:00Z seeded «today» as 30 Nov under pages whose «هذا الشهر» was December).
// A day here is 'YYYY-MM-DD' on Cairo's calendar; an instant inside a day comes from Cairo's wall clock (cairoAt / cairoStamp),
// never from UTC hours or a fixed +2. tests/tools/e2e-days.test.mjs keeps the UTC day of an instant out of tests/e2e.
// «Now» is the process's own clock: the moved one in a run (the config imports clock.mjs in every worker before any spec), the
// machine's wherever this file is used alone (the unit tests of rules-mock.mjs). Nothing is imported here.

export const ZONE = 'Africa/Cairo';
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// an instant = a Date, milliseconds or an ISO string; left out = now (format() without a date would read the unmoved clock)
const partsOf = (at) => { const d = at === undefined ? new Date() : new Date(at); if (at === null || at === '' || isNaN(d)) throw new Error('cairo: not an instant — ' + at); return Object.fromEntries(FMT.formatToParts(d).map((x) => [x.type, x.value])); };
const dayMs = (day) => { const s = String(day); const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN; if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== s) throw new Error('cairo: a day is YYYY-MM-DD — ' + day); return t; }; // 30 Feb parses (as 2 March): not a day

/** Cairo's clock at an instant (now when left out): { day: 'YYYY-MM-DD', hm: 'HH:MM', min: minutes since midnight }. */
export function cairoClock(at) { const p = partsOf(at); return { day: p.year + '-' + p.month + '-' + p.day, hm: p.hour + ':' + p.minute, min: Number(p.hour) * 60 + Number(p.minute) }; }
/** The Cairo day an instant falls on (now when left out) — the server's `(ts at time zone 'Africa/Cairo')::date`. */
export const cairoDayOf = (at) => cairoClock(at).day;
/** Is it a day of the calendar, written 'YYYY-MM-DD'? (Not 30 Feb, not an instant.) */
export const isDay = (v) => { try { dayMs(v); return true; } catch (e) { return false; } };
/** A day moved by n days on the calendar — no clock, no zone: addDays('2026-11-30', 1) = '2026-12-01'. */
export const addDays = (day, n) => new Date(dayMs(day) + n * 86400000).toISOString().slice(0, 10);
/** A month ('YYYY-MM', or a day of it) moved by n months: addMonths('2026-11', 2) = '2027-01'. */
export function addMonths(month, n) { const d = new Date(dayMs(String(month).slice(0, 7) + '-01')); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); }
/** The last day of a month ('YYYY-MM', or a day of it): monthEnd('2028-02') = '2028-02-29'. */
export function monthEnd(month) { const d = new Date(dayMs(String(month).slice(0, 7) + '-01')); d.setUTCMonth(d.getUTCMonth() + 1, 0); return d.toISOString().slice(0, 10); }
/** A day's weekday, 0 = Sunday … 6 = Saturday. */
export const weekday = (day) => new Date(dayMs(day)).getUTCDay();
/** Cairo's today moved by n days: cairoDay() today, cairoDay(-3) three days ago, cairoDay(20) in 20 days. */
export const cairoDay = (n = 0) => addDays(cairoDayOf(), n);
/** Cairo's month now ('YYYY-MM') moved by n months. */
export const cairoMonth = (n = 0) => addMonths(cairoDayOf(), n);
// the zone's offset at an instant, in ms (+2 h, +3 h in summer)
const offsetAt = (ms) => { const p = partsOf(ms); return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute)) - Math.floor(ms / 60000) * 60000; };
/** The instant Cairo's clock reads `time` ('HH:MM' or 'HH:MM:SS'; noon when left out) on `day`, as an ISO string. */
export function cairoAt(day, time = '12:00') {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(time)); if (!m) throw new Error('cairo: a time is HH:MM — ' + time);
  const wall = dayMs(day) + ((Number(m[1]) * 60 + Number(m[2])) * 60 + Number(m[3] || 0)) * 1000;
  return new Date(wall - offsetAt(wall - offsetAt(wall))).toISOString(); // twice: the offset of the instant itself, not of its UTC namesake
}
/** n days from Cairo's today at `time` on Cairo's clock: cairoStamp(-3) three days ago at noon, cairoStamp(0, '09:15') this morning. */
export const cairoStamp = (n = 0, time = '12:00') => cairoAt(cairoDay(n), time);
