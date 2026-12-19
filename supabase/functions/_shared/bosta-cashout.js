// Bosta's transfer reminders (the shipping plan task 6 — Safwat 7 / 12 Dec, decision 13; 0240) — by period (Safwat 15 Dec,
// docs/superpowers/plans/2026-12-15-ship-money-pickup.md decisions 1–4; 0267): «weekly» (every Wednesday — as before) or «daily»
// (every day but Friday), from settings «bosta».cashout. A period starts on its day at 10 AM, then 6 PM every day until «حولت» is
// recorded; the next period's 10 AM stops the old one's reminders (decision 3). Each reminder is its own entity
// (`bcash:<period day>:<day>:<am|pm>`), so the engine writes it once (an event) and the next one is a new alert. Cairo days and times.
// The money of a period is the server's (bosta_cashout_info: after the last transfer → the day before), so a switch mid-week neither
// loses nor counts a shipment twice.

export const FIRST_WEEK = '2026-12-16'; // the first Wednesday after the Bosta money starts (0239 — 12 Dec)
export const MODES = ['weekly', 'daily'];
export const modeOf = (v) => (v === 'daily' ? 'daily' : 'weekly');

const isoDow = (day) => { const d = new Date(day + 'T00:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const weekOf = (day) => addDays(day, -((isoDow(day) - 3 + 7) % 7)); // the Wednesday on or before the day
// the day a period starts, on or before the day: weekly — its Wednesday; daily — the day itself, a Friday its Thursday (no transfer)
export const periodStart = (day, mode) => (modeOf(mode) === 'daily' ? (isoDow(day) === 5 ? addDays(day, -1) : day) : weekOf(day));

// the latest reminder at (day, «HH:MM», mode): { week: the period's day, slot } — null before the first week
export function slotOf(day, time, mode) {
  const t = String(time || '00:00').slice(0, 5); const start = periodStart(day, mode); const y = addDays(day, -1);
  let at;
  if (day === start && t >= '18:00') at = { week: day, slot: day + ':pm' };
  else if (day === start && t >= '10:00') at = { week: day, slot: day + ':am' };
  else if (day === start) at = { week: periodStart(y, mode), slot: y + ':pm' }; // before 10 AM: the last period's 6 PM
  else if (t >= '18:00') at = { week: start, slot: day + ':pm' };
  else at = { week: start, slot: y + ':pm' };
  return at.week < FIRST_WEEK ? null : at;
}
