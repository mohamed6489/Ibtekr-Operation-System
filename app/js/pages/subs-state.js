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
  // the renewal cycle = N + a unit (Safwat 2 Dec — «تبقى مرنة أكتر وأقدر أحدد المدة اللي أنا عايزها»): '1m' monthly · '3m' · '6m' ·
  // '1y' yearly, or any count of days / weeks / months / years ('45d', '2w', '2y'); the first cycles' words (month / quarter / year) are
  // still read. null = auto: «شهري» in the note → a month, else a year (what the page did before 0203).
  const UNITS = Object.freeze([['d', 'يوم', 1095], ['w', 'أسبوع', 156], ['m', 'شهر', 36], ['y', 'سنة', 10]]);
  const CYCLES = Object.freeze([['1m', 'شهري'], ['3m', 'كل 3 شهور'], ['6m', 'كل 6 شهور'], ['1y', 'سنوي']]);
  const OLD = { month: '1m', quarter: '3m', year: '1y' };
  function cycleParts(c) {
    const m = /^([1-9][0-9]{0,3})([dwmy])$/.exec(String(OLD[c] || c || ''));
    if (!m) return null; const n = Number(m[1]); const u = UNITS.find((x) => x[0] === m[2]);
    return n <= u[2] ? { n, u: m[2] } : null;
  }
  // 0208 (Safwat 2 Dec — «ضفلنا في الاشتراكات إني أعمل اشتراك مدى الحياة»): 'life' — no renewal, no alert, out of the yearly cost
  const LIFE = 'life';
  const isLife = (c) => c === LIFE;
  const normCycle = (c) => { if (isLife(c)) return LIFE; const p = cycleParts(c); return p ? p.n + p.u : null; };
  const cycleOk = (c) => isLife(c) || !!cycleParts(c);
  const cycleOf = (row, note) => (row && normCycle(row.cycle)) || (/شهري/.test(String(note || '')) ? '1m' : '1y');
  const WORDS = { d: ['يوم', 'يومين', 'أيام'], w: ['أسبوعي', 'أسبوعين', 'أسابيع', 'أسبوع'], m: ['شهري', 'شهرين', 'شهور', 'شهر'], y: ['سنوي', 'سنتين', 'سنين', 'سنة'] };
  function cycleName(c) {
    if (isLife(c)) return 'مدى الحياة';
    const p = cycleParts(c); if (!p) return 'سنوي';
    const pre = CYCLES.find((x) => x[0] === p.n + p.u); if (pre) return pre[1];
    const w = WORDS[p.u];
    if (p.n === 1) return p.u === 'd' ? 'كل يوم' : w[0];
    if (p.n === 2) return 'كل ' + w[1];
    return 'كل ' + p.n + ' ' + (p.n <= 10 ? w[2] : (w[3] || w[0]));
  }
  function addDays(iso, n) { if (!ISO.test(String(iso || ''))) return ''; const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function nextEnd(ends, cycle) {
    if (isLife(cycle)) return '';
    const p = cycleParts(cycle) || { n: 1, u: 'y' };
    return p.u === 'd' ? addDays(ends, p.n) : p.u === 'w' ? addDays(ends, 7 * p.n) : addMonths(ends, p.u === 'y' ? 12 * p.n : p.n);
  }
  // a year of it: a payment for several years ahead («مدفوع 10 سنين» in the note — Safwat's sheet, 1 Dec) is its share; else by the cycle
  function paidYears(note) { const m = /مدفوع\s*([0-9٠-٩]{1,2})\s*سن/.exec(String(note || '')); const n = m ? Number(m[1].replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) : 0; return n >= 2 ? n : 1; }
  function yearly(amount, cycle, note) {
    if (isLife(cycle)) return 0;
    const a = Number(amount) || 0; const n = paidYears(note);
    if (n > 1) return Math.round((a / n) * 100) / 100;
    const p = cycleParts(cycle) || { n: 1, u: 'y' };
    const per = p.u === 'd' ? 365 / p.n : p.u === 'w' ? 52 / p.n : p.u === 'm' ? 12 / p.n : 1 / p.n;
    return Math.round(a * per * 100) / 100;
  }
  // the state today: { kind: 'active' | 'paused' | 'hold', until, deleted } — a hold whose day came is active again
  function stateOf(row, today) {
    const r = row || {}; const deleted = !!r.deleted_at;
    if (r.status === 'paused') return { kind: 'paused', until: '', deleted };
    if (r.status === 'hold' && r.hold_until && r.hold_until > today) return { kind: 'hold', until: r.hold_until, deleted };
    return { kind: 'active', until: '', deleted };
  }
  const quiet = (row, today) => { const s = stateOf(row, today); return s.deleted || s.kind !== 'active' || isLife(row && row.cycle); }; // no alert, not «محتاجة تجديد»
  const STATE_NAMES = { active: 'نشط', paused: 'متوقف', hold: 'معلّق' };
  const api = { keyOf, addMonths, addDays, HOLDS, holdUntil, holdOk, UNITS, CYCLES, LIFE, isLife, cycleParts, normCycle, cycleOk, cycleOf, cycleName, nextEnd, paidYears, yearly, stateOf, quiet, STATE_NAMES };
  if (typeof window !== 'undefined') window.IBSubs = api;
})();
