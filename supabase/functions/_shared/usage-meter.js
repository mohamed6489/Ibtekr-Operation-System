// The system counts its own requests (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 7–10 — Safwat 14 Dec: the Free
// plan's egress stood at 97% and its logs at 361% before anyone was told). Once a day notify reads usage_read() (0255): how many
// requests PostgREST has served each role since the statistics were last reset — the server's own functions (service_role) and the
// team's pages (authenticated) — and this module turns the difference from the reading before into the day's count, the billing
// cycle's so far and where it is heading. Pure: no I/O.
//
// The request counts are exact. The gigabytes are an estimate — requests × the bytes one counted request cost between 6 and 14 Dec
// (652 thousand counted requests · ≈1.93 GB of egress, storage downloads included · ≈1.39 GB of logs → ≈2.9 KB and ≈2.1 KB), plus what
// the nightly backup pulled (its beat says how many bytes). The true numbers are on Supabase › Usage; when they drift, the two
// «…_bytes» in settings «system».usage are the knobs.

// Supabase's Free plan. logs_grace: the logs' limit is not enforced yet (the Usage page, 14 Dec: «billing starts after the grace
// period ends in early 2027») — over it is a warning, not a problem; false once it is enforced
export const USAGE_DEFAULTS = { egress_gb: 5, logs_gb: 1, cycle_day: 1, req_bytes: 2900, log_bytes: 2100, warn_pct: 80, logs_grace: true };
export const USAGE_DAYS = 62; // the days kept
export const USAGE_MIN_HOURS = 1; // a second reading sooner than this adds nothing
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null; };
const ms = (v) => { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : null; };
const dayMs = (d) => Date.parse(d + 'T00:00:00Z');
const addMonth = (y, m) => (m === 12 ? [y + 1, 1] : [y, m + 1]);
const pad = (n) => String(n).padStart(2, '0');

/** settings «system».usage over the defaults; anything out of range falls back to its default. */
export function usageCfg(set) {
  const s = isObj(set) ? set : {}; const out = { ...USAGE_DEFAULTS };
  for (const k of ['egress_gb', 'logs_gb', 'req_bytes', 'log_bytes']) { const n = Number(s[k]); if (Number.isFinite(n) && n > 0) out[k] = n; }
  const c = Number(s.cycle_day); if (Number.isInteger(c) && c >= 1 && c <= 28) out.cycle_day = c;
  const w = Number(s.warn_pct); if (Number.isFinite(w) && w >= 10 && w <= 100) out.warn_pct = w;
  if (s.logs_grace === false || s.logs_grace === true) out.logs_grace = s.logs_grace;
  return out;
}

/** usage_read()'s answer → { at, svc, auth, anon }; null when the counters could not be read (no pg_stat_statements, or nothing counted). */
export function readingOf(r) {
  if (!isObj(r) || !isObj(r.requests) || ms(r.at) == null) return null;
  const svc = count(r.requests.service_role), auth = count(r.requests.authenticated), anon = count(r.requests.anon) ?? 0;
  if (svc == null && auth == null) return null;
  if ((svc ?? 0) + (auth ?? 0) === 0) return null; // PostgREST's statement was not found: blind, not «no requests»
  return { at: new Date(ms(r.at)).toISOString(), svc: svc ?? 0, auth: auth ?? 0, anon };
}

const cleanDays = (list) => (Array.isArray(list) ? list : []).filter((e) => isObj(e) && DAY.test(String(e.d)) && count(e.svc) != null && count(e.auth) != null && Number(e.h) > 0)
  .map((e) => ({ d: String(e.d), h: Number(e.h), svc: count(e.svc), auth: count(e.auth), anon: count(e.anon) ?? 0, ...(count(e.bk) ? { bk: count(e.bk) } : {}), ...(e.reset ? { reset: true } : {}) }));

/**
 * One reading into the kept state. kept: { last: { at, svc, auth, anon }, days: [{ d, h, svc, auth, anon, bk?, reset? }] } | null; reading:
 * usage_read()'s answer; day: Cairo's date of the reading. → { value (what to keep), write (did it change), blind (the counters could
 * not be read), first (nothing to compare with yet) }. A day's entry holds the requests since the reading before it, the hours they
 * took and the bytes a backup pulled in them (bk — the beat's raw_bytes when its run fell between the two readings); counters that
 * went down (the statistics were reset, the database restarted) start again from the new numbers and say so.
 */
export function usageStep(kept, reading, day) {
  const k = isObj(kept) ? kept : {}; const days = cleanDays(k.days); const prev = isObj(k.last) && ms(k.last.at) != null && count(k.last.svc) != null && count(k.last.auth) != null ? k.last : null;
  const cur = readingOf(reading);
  if (!cur || !DAY.test(String(day))) return { value: { last: prev, days }, write: false, blind: true, first: false };
  if (!prev) return { value: { last: cur, days }, write: true, blind: false, first: true };
  const h = (ms(cur.at) - ms(prev.at)) / 3600000;
  if (!(h >= USAGE_MIN_HOURS)) return { value: { last: prev, days }, write: false, blind: false, first: !days.length };
  const reset = cur.svc < prev.svc || cur.auth < prev.auth;
  const d = (a, b) => (reset ? a : Math.max(0, a - (count(b) ?? 0)));
  const b = isObj(reading.backup) ? reading.backup : {}; const bAt = ms(b.at);
  const bk = bAt != null && bAt > ms(prev.at) && bAt <= ms(cur.at) ? count(b.raw_bytes) ?? 0 : 0;
  const add = { svc: d(cur.svc, prev.svc), auth: d(cur.auth, prev.auth), anon: d(cur.anon, prev.anon) };
  const at = days.findIndex((e) => e.d === day);
  const flags = (e) => ({ ...((e.bk || 0) + bk ? { bk: (e.bk || 0) + bk } : {}), ...(e.reset || reset ? { reset: true } : {}) });
  if (at >= 0) { const e = days[at]; days[at] = { d: e.d, h: Math.round((e.h + h) * 100) / 100, svc: e.svc + add.svc, auth: e.auth + add.auth, anon: e.anon + add.anon, ...flags(e) }; }
  else days.push({ d: String(day), h: Math.round(h * 100) / 100, ...add, ...flags({}) });
  days.sort((a, b2) => (a.d < b2.d ? -1 : 1));
  return { value: { last: cur, days: days.slice(-USAGE_DAYS) }, write: true, blind: false, first: false };
}

/** The billing cycle a day falls in: { from, to (the next cycle's first day), days, elapsed, left }. */
export function cycleOf(day, cycleDay) {
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)), dd = Number(day.slice(8, 10));
  let [fy, fm] = [y, m]; if (dd < cycleDay) { fm -= 1; if (fm === 0) { fm = 12; fy -= 1; } }
  const [ty, tm] = addMonth(fy, fm);
  const from = fy + '-' + pad(fm) + '-' + pad(cycleDay), to = ty + '-' + pad(tm) + '-' + pad(cycleDay);
  const days = Math.round((dayMs(to) - dayMs(from)) / 864e5), elapsed = Math.round((dayMs(day) - dayMs(from)) / 864e5);
  return { from, to, days, elapsed, left: Math.max(0, days - elapsed) };
}

/**
 * What the kept days say on `day`: null before the first full day. → { day: { d, hours, svc, auth, total, reset } (the last entry's
 * requests, as a 24-hour rate), avg (requests a day over the last 3 entries), cycle: { from, to, days, elapsed, left, sofar,
 * projected, partial }, egress / logs: { quota_gb, sofar_gb, projected_gb, pct, allow (requests a day that stay inside the quota),
 * level: ok | warn | over }, egress.backup_gb (the backups' share of the projection), logs.grace, level: ok | warn | over (the worse
 * of the two — the logs over their limit while in grace count as warn), over: ['egress' | 'logs'] (at warn_pct or more, the worst first) }
 */
export function usageView(value, cfg, day) {
  const c = usageCfg(cfg); const days = cleanDays(isObj(value) ? value.days : null);
  if (!days.length || !DAY.test(String(day))) return null;
  const total = (e) => e.svc + e.auth + e.anon; const rate = (n, h) => Math.round((n * 24) / Math.max(h, USAGE_MIN_HOURS));
  const lastE = days[days.length - 1]; const tail = days.slice(-3);
  const avg = rate(tail.reduce((a, e) => a + total(e), 0), tail.reduce((a, e) => a + e.h, 0));
  const cy = cycleOf(String(day), c.cycle_day);
  const inCycle = days.filter((e) => e.d > cy.from && e.d <= day);
  const known = inCycle.reduce((a, e) => a + total(e), 0); const covered = inCycle.reduce((a, e) => a + e.h, 0) / 24;
  const missing = Math.max(0, cy.elapsed - covered);
  const sofar = Math.round(known + avg * missing); const projected = Math.round(sofar + avg * cy.left);
  // the backups: what they pulled in this cycle, and one a day of the last size seen for the days left
  const bkSofar = inCycle.reduce((a, e) => a + (e.bk || 0), 0); const bkDaily = Math.max(0, ...tail.map((e) => e.bk || 0));
  const gb = (bytes) => Math.round((bytes / 1e9) * 100) / 100;
  const part = (quota, bytes, extraSofar, extraDaily) => {
    const p = gb(projected * bytes + extraSofar + extraDaily * cy.left); const pct = Math.round((p / quota) * 100);
    return { quota_gb: quota, sofar_gb: gb(sofar * bytes + extraSofar), projected_gb: p, pct, allow: Math.max(0, Math.floor(((quota * 1e9) / cy.days - extraDaily) / bytes)),
      level: pct >= 100 ? 'over' : pct >= c.warn_pct ? 'warn' : 'ok' };
  };
  const egress = { ...part(c.egress_gb, c.req_bytes, bkSofar, bkDaily), backup_gb: gb(bkSofar + bkDaily * cy.left) };
  const logs = { ...part(c.logs_gb, c.log_bytes, 0, 0), grace: c.logs_grace };
  const over = [['egress', egress], ['logs', logs]].filter(([, x]) => x.level !== 'ok').sort((a, b) => b[1].pct - a[1].pct).map(([k]) => k);
  const level = egress.level === 'over' || (logs.level === 'over' && !c.logs_grace) ? 'over' : over.length ? 'warn' : 'ok';
  return { day: { d: lastE.d, hours: lastE.h, svc: rate(lastE.svc, lastE.h), auth: rate(lastE.auth + lastE.anon, lastE.h), total: rate(total(lastE), lastE.h), reset: !!lastE.reset },
    avg, cycle: { ...cy, sofar, projected, partial: missing >= 1 }, egress, logs, level, over };
}
