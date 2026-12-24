/* بوابة المبتكر v2 — core: the prototype's helpers (the artifact «بوابة المبتكر», src/maker/js/core.js) on real data — the sample
   generator is gone; data.js builds the same rows from the Edge Function `portal`. TODAY is Cairo's day; the delay is the server's. */
(function (root) {
  'use strict';
  const IB = root.IB = root.IB || {};
  // Cairo's day when the page opens (the portal reloads with the maker's next visit)
  const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  IB.TODAY = TODAY;

  // ---------- dates (ISO yyyy-mm-dd, UTC-safe) ----------
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const D = (iso) => new Date(iso + 'T00:00:00Z');
  const addDays = (iso, n) => { const d = D(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const diffDays = (a, b) => Math.round((D(a) - D(b)) / 864e5); // a − b
  const dShort = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '—');
  const dLong = (iso) => (iso ? (+iso.slice(8, 10)) + ' ' + MONTHS[+iso.slice(5, 7) - 1] + ' ' + iso.slice(0, 4) : '—');
  const monthKey = (iso) => iso.slice(0, 7);
  const monthName = (key) => MONTHS[+key.slice(5, 7) - 1];
  // a moment on Cairo's clock: its day, and the hour as people say it (12:12 + ص / م)
  const CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit', hourCycle: 'h12' });
  const stamp = (ms) => { const p = Object.fromEntries(CLOCK.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return { day: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute, am: /^a/i.test(p.dayPeriod) }; };
  Object.assign(IB, { MONTHS, addDays, diffDays, dShort, dLong, monthKey, monthName, stamp });

  // ---------- money (EGP, 2 decimals stored; shown without .00 when whole) ----------
  const r2 = (n) => Math.round(n * 100) / 100;
  const fmt0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const fmt2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (n) => { const v = r2(Math.abs(n)); const s = Number.isInteger(v) ? fmt0.format(v) : fmt2.format(v); return (n < 0 ? '−' : '') + s; };
  Object.assign(IB, { r2, money });

  // ---------- domain constants (configurable, like the system's SLA settings) ----------
  const RISK_DAYS = 3;                 // قابل للتأخير = آخر 3 أيام من مدة التصنيع
  const OPEN = ['مؤكد جديد', 'قيد التصنيع', 'جاهز للشحن', 'في الشحن']; // «غير مؤكد» is not his work yet
  const STATUS_TONE = {
    // the pilot (Safwat 23 Dec): «مؤكد جديد» green like «مؤكد» in the system's orders page; «غير مؤكد» an order not confirmed yet
    'غير مؤكد': ['neutral', 'clockc'], 'مؤكد جديد': ['success', 'bell'],
    'قيد التصنيع': ['info', 'gear'], 'جاهز للشحن': ['gold', 'package'], 'في الشحن': ['brand', 'truck'],
    'مكتمل': ['success', 'check'], 'ملغي': ['neutral', 'close'], 'مرتجع': ['orange', 'undo'], 'مفقود': ['error', 'alert'], 'استبدال': ['info', 'refresh'],
  };
  const PROD_TONE = { 'منشور': 'success', 'قيد المراجعة': 'info', 'نفد المخزون': 'orange', 'متوقف': 'neutral', 'مسودة': 'gold' };
  const PROD_STATUSES = ['منشور', 'قيد المراجعة', 'نفد المخزون', 'متوقف', 'مسودة'];
  Object.assign(IB, { RISK_DAYS, OPEN, STATUS_TONE, PROD_TONE, PROD_STATUSES });

  // delay of an open line: the server's (portal `orders` — the settings' delay rules), never recomputed here
  function delayOf(o) {
    if ((o.status !== 'مؤكد جديد' && o.status !== 'قيد التصنيع') || !o.dl) return null;
    const el = o.dl.days == null ? 0 : o.dl.days; const left = o.dl.lead - el;
    return { state: o.dl.state, elapsed: el, lead: o.dl.lead, over: Math.max(0, -left), left };
  }
  IB.delayOf = delayOf;

  // ---------- account summary since the last transfer (المستحق − الديون = الرصيد) ----------
  IB.accountSummary = function (data) {
    const since = data.lastPayout ? data.lastPayout.date : '0000';
    const cur = data.ledger.filter((e) => e.date > since);
    const sum = (k) => r2(cur.filter((e) => e.kind === k).reduce((s, e) => s + e.amount, 0));
    const cnt = (k) => cur.filter((e) => e.kind === k).length;
    const shareIn = r2(cur.filter((e) => e.kind === 'share' && e.amount > 0).reduce((s, e) => s + e.amount, 0));
    const shareBack = r2(cur.filter((e) => e.kind === 'share' && e.amount < 0).reduce((s, e) => s + e.amount, 0));
    const dues = r2(shareIn + shareBack);
    const debts = r2(-(sum('deposit') + sum('transport') + sum('external')));
    // the running balance of the statement; without Dokan's opening balance (or no rows) the account's own net (portal `account`)
    const last = data.ledger.length ? data.ledger[data.ledger.length - 1].balance : null;
    const balance = last != null ? last : data.net != null ? data.net : 0;
    return {
      since, dues, debts, balance, shareIn, shareBack,
      sharesN: cur.filter((e) => e.kind === 'share' && e.amount > 0).length, backN: cur.filter((e) => e.kind === 'share' && e.amount < 0).length,
      deposit: -sum('deposit'), depositN: cnt('deposit'), transport: -sum('transport'), transportN: cnt('transport'), external: -sum('external'), externalN: cnt('external'),
      paidTotal: r2(-data.ledger.filter((e) => e.kind === 'payout').reduce((s, e) => s + e.amount, 0)), paidN: data.ledger.filter((e) => e.kind === 'payout').length,
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
