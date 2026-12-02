// IBSubs — a subscription's own state on the accounts' «الاشتراكات» tab (Safwat 2 Dec — 0203 acc_subscriptions): active, stopped
// («متوقف»), held until a day («معلّق»), deleted; its renewal cycle and what a year of it costs. Pure: the page passes the rows.
// The same rule as the server's alerts (notify `accounts.subs` skips what `quiet` says here).
(function () {
  'use strict';
  const keyOf = (name) => String(name == null ? '' : name).trim().toLowerCase();
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  // a day plus n months (the 31st into a shorter month = its last day)
  function addMonths(iso, n) {
    if (!ISO.test(String(iso || ''))) return '';
    const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(d, last)); return t.toISOString().slice(0, 10);
  }
  // the hold's lengths the menus offer, and «لحد تاريخ» (a day the member picks)
  const HOLDS = Object.freeze([['m1', 'شهر', 1], ['m2', 'شهرين', 2], ['m3', '3 شهور', 3], ['m6', '6 شهور', 6], ['y1', 'سنة', 12]]);
  const holdUntil = (preset, today) => { const p = HOLDS.find((x) => x[0] === preset); return p ? addMonths(today, p[2]) : ''; };
  const holdOk = (until, today) => ISO.test(String(until || '')) && until > today && until <= addMonths(today, 36);
  // the renewal cycles (null = auto: «شهري» in the note → a month, else a year — what the page did before 0203)
  const CYCLES = Object.freeze([['month', 'شهري', 1], ['quarter', 'كل 3 شهور', 3], ['year', 'سنوي', 12]]);
  const cycleOf = (row, note) => (row && CYCLES.some((c) => c[0] === row.cycle) ? row.cycle : /شهري/.test(String(note || '')) ? 'month' : 'year');
  const cycleName = (c) => (CYCLES.find((x) => x[0] === c) || [, 'سنوي'])[1];
  const nextEnd = (ends, cycle) => addMonths(ends, (CYCLES.find((x) => x[0] === cycle) || [, , 12])[2]);
  // a year of it: a payment for several years ahead («مدفوع 10 سنين» in the note — Safwat's sheet, 1 Dec) is its share; else by the cycle
  function paidYears(note) { const m = /مدفوع\s*([0-9٠-٩]{1,2})\s*سن/.exec(String(note || '')); const n = m ? Number(m[1].replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) : 0; return n >= 2 ? n : 1; }
  function yearly(amount, cycle, note) {
    const a = Number(amount) || 0; const n = paidYears(note);
    if (n > 1) return Math.round((a / n) * 100) / 100;
    return cycle === 'month' ? a * 12 : cycle === 'quarter' ? a * 4 : a;
  }
  // the state today: { kind: 'active' | 'paused' | 'hold', until, deleted } — a hold whose day came is active again
  function stateOf(row, today) {
    const r = row || {}; const deleted = !!r.deleted_at;
    if (r.status === 'paused') return { kind: 'paused', until: '', deleted };
    if (r.status === 'hold' && r.hold_until && r.hold_until > today) return { kind: 'hold', until: r.hold_until, deleted };
    return { kind: 'active', until: '', deleted };
  }
  const quiet = (row, today) => { const s = stateOf(row, today); return s.deleted || s.kind !== 'active'; }; // no alert, not «محتاجة تجديد»
  const STATE_NAMES = { active: 'نشط', paused: 'متوقف', hold: 'معلّق' };
  const api = { keyOf, addMonths, HOLDS, holdUntil, holdOk, CYCLES, cycleOf, cycleName, nextEnd, paidYears, yearly, stateOf, quiet, STATE_NAMES };
  if (typeof window !== 'undefined') window.IBSubs = api;
})();
