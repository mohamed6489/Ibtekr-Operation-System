// Bosta's Wednesday transfer (the shipping plan task 6 — Safwat 7 / 12 Dec, decision 13; 0240): which reminder is due now. The first one
// is at 10 AM on the Wednesday, then every day at 6 PM, until «حولت» is recorded for the week. Each reminder is its own entity
// (`bcash:<week>:<day>:<am|pm>`), so the engine writes it once (an event) and the next one is a new alert. Cairo days and times.

export const FIRST_WEEK = '2026-12-16'; // the first Wednesday after the Bosta money starts (0239 — 12 Dec)

const isoDow = (day) => { const d = new Date(day + 'T00:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const weekOf = (day) => addDays(day, -((isoDow(day) - 3 + 7) % 7)); // the Wednesday on or before the day

// the latest reminder at (day, «HH:MM»): { week, slot } — null before the first week
export function slotOf(day, time) {
  const t = String(time || '00:00').slice(0, 5);
  let at;
  if (isoDow(day) === 3 && t >= '18:00') at = { week: day, slot: day + ':pm' };
  else if (isoDow(day) === 3 && t >= '10:00') at = { week: day, slot: day + ':am' };
  else if (t >= '18:00') at = { week: weekOf(day), slot: day + ':pm' };
  else { const y = addDays(day, -1); at = isoDow(y) === 3 ? { week: y, slot: y + ':pm' } : { week: weekOf(y), slot: y + ':pm' }; }
  if (isoDow(day) === 3 && t < '10:00') at = { week: addDays(day, -7), slot: addDays(day, -1) + ':pm' };
  return at.week < FIRST_WEEK ? null : at;
}
