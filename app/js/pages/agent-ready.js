/* The rows behind a report's element › type › state (0171 — Safwat 25 Nov; docs/superpowers/plans/2026-11-25-agent-chat-flows.md,
   phase 3). Not a block. The chat header's ready requests / reports menu it drew is now «إجراءات ذكية» (IBSmartActions —
   2026-11-28-smart-actions.md); what stays here is the reading: a report = element › data type › state rows from the notifications'
   catalog (IBNotifCatalog), each read from the member's own pages under his own rights (IBAgentDetails.gather) — no model behind it.
   Only the states with a list behind them can be in a report (READERS).
     IBAgentReady.reportable(element, type, state) → a list exists
     IBAgentReady.rowsOfPart(part, src)            → pure: { title, headers, rows } | null
     IBAgentReady.partLabel(part, lists)           → «الأوردرات › حالة التأخير › متأخر»
     IBAgentReady.requestPre(item, lists)          → { title, details } for the request popup
     IBAgentReady.numType / numPair / numJoin / numText / numClean → a number typed with a state («القيم» — أكبر من / أصغر من) */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBAgentReady = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const C = () => w.IBNotifCatalog; const DT = () => w.IBAgentDetails;
  const CLOSED = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
  const arr = (v) => (Array.isArray(v) ? v : []);
  const n0 = (v) => Math.round(Number(v) || 0);
  const confirmed = (cf) => /^مؤكد/.test(String(cf == null ? '' : cf));
  const openOrders = (s) => arr(s.orders).filter((o) => !CLOSED.includes(o.status));
  // a metric's list of the details popup (phase 2) under the report's own title
  const viaMetric = (key, title) => (s) => { const D = DT(); const r = D && D.rowsOf ? D.rowsOf(key, s) : null; return r ? { title: title || r.title, headers: r.headers, rows: r.rows } : null; };
  const PROD_HEAD = ['المنتج', 'SKU', 'القسم', 'الكمية', 'المبتكر'];
  const prodRows = (s, title, ok) => ({ title, headers: PROD_HEAD, rows: arr(s.products).filter(ok).map((p) => [p.name || '', p.sku || '', arr(p.cats).join('، '), p.stock == null ? '—' : n0(p.stock), (s.vendorName && p.vendorId != null && s.vendorName(p.vendorId)) || '—']) });
  const HR_WAIT = ['جديد', 'قيد المراجعة'];
  const bare = (t) => String(t == null ? '' : t).replace(/[\u064B-\u0652]/g, ''); // the harakat out: the advance's type is «سُلفة»
  const hrRows = (s, title, re) => { const ok = typeof re === 'function' ? re : (t) => re.test(bare(t)); const L = arr(s.hrRequests).filter((r) => HR_WAIT.includes(r.status) && ok(String(r.type || '')));
    return { title, headers: ['الموظف', 'النوع', 'من', 'إلى', 'الحالة'], dates: L.map((r) => String(r.from || '').slice(0, 10)), rows: L.map((r) => [(s.memberName && s.memberName(r.member)) || r.member || '', r.type || '', r.from || '', r.to || '', r.status || '']) }; };
  const LATE_MIN = 60; // «رسايل متأخرة» = waiting an hour or more (the SLA's default — settings.cs.sla_late_min)
  // the report popup (Safwat 28 Nov — «يطلع بكل البيانات اللي ليها علاقة بالعناصر و نوع البيانات و الوضع … و اختيار الفترة»): every column
  // the element's rows have on the member's pages (no phone and no address — the report goes out by «مشاركة»), each row's day in
  // `dates` (the period filters by it; none = a «now» list with no period) and the money columns in `sum` (their total under the table)
  const day = (v) => String(v == null ? '' : v).slice(0, 10);
  const fmt = (v) => { const d = day(v); const D = w.IbtekrDomain; return !d ? '—' : D && D.formatDateNumeric ? D.formatDateNumeric(d) : d; };
  const DELAY_NAME = { late: 'متأخر', risk: 'قابل للتأخير', ok: 'في الميعاد' };
  const infoOf = (s, id) => (s.orderOf ? s.orderOf(id) : null) || {};
  const SHIP_FULL = ['رقم الأوردر', 'العميل', 'شركة الشحن', 'رقم التتبع', 'المرحلة', 'كلمة الشركة', 'من يوم', 'بقالها (يوم)', 'المبتكرين'];
  const ORDER_FULL = ['رقم الأوردر', 'العميل', 'المحافظة', 'الحالة', 'التأكيد', 'تاريخ الأوردر', 'تاريخ التأكيد', 'عمره (يوم)', 'المبتكرين', 'أوردرات فرعية', 'القطع', 'التأخير', 'العربون', 'الإجمالي'];
  // ---- a number typed with a state, outside the customers (Safwat 2 Dec — «القيم» of «الأوردرات الرئيسية»: «أكبر من» / «أصغر من» like the
  // customers' «إجمالي الشراء»; docs/superpowers/plans/2026-12-02-orders-value.md). The catalogue's type says `typed: 'num'`; a kept state
  // is 'gt:1000' / 'lt:5000', and the two of one part are read together ('gt:1000&lt:5000' = between them — neither bound counts)
  const NUM_OPS = [['gt', 'أكبر من'], ['lt', 'أصغر من']];
  const NUM_RE = /^\d{1,9}(\.\d{1,2})?$/;
  /** What was typed as a number: Arabic digits and separators read — '' when empty, null when it is no number. */
  const numClean = (v) => { const d = String(v == null ? '' : v).replace(/[٠-٩]/g, (x) => String(x.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (x) => String(x.charCodeAt(0) - 0x06F0)).replace(/[,،٬\s]/g, '').replace(/٫/g, '.').trim();
    return d === '' ? '' : NUM_RE.test(d) ? String(Number(d)) : null; };
  const numType = (element, type) => { const c = C(); const t = element && element !== 'customers' && c && c.typeOf ? c.typeOf(element, type) : null; return t && t.typed === 'num' ? t : null; };
  /** 'gt:1000' · 'lt:5000' · 'gt:1000&lt:5000' (or a list of them) → { gt, lt }: the numbers typed, null for a bound not given. */
  function numPair(state) {
    const out = { gt: null, lt: null };
    [].concat(state == null ? [] : state).forEach((s0) => String(s0).split('&').forEach((x) => { const i = x.indexOf(':'); if (i < 1) return; const op = x.slice(0, i); const d = numClean(x.slice(i + 1)); if ((op === 'gt' || op === 'lt') && d) out[op] = Number(d); }));
    return out;
  }
  /** The states of one part as they are read: one state for its two bounds ('' when no number is typed). */
  const numJoin = (states) => { const p = numPair(arr(states)); return [p.gt != null ? 'gt:' + p.gt : '', p.lt != null ? 'lt:' + p.lt : ''].filter(Boolean).join('&'); };
  const numOk = (state) => { const p = numPair(state); return (v) => { const n = Number(v) || 0; return (p.gt == null || n > p.gt) && (p.lt == null || n < p.lt); }; };
  /** «أكبر من 1,000 ج.م وأصغر من 5,000 ج.م» — the state's own name when no number is typed with it. */
  function numText(state, unit) {
    const s = String(state == null ? '' : state); const p = numPair(s); const u = unit ? ' ' + unit : '';
    const nf = (n) => { try { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); } catch (e) { return String(n); } };
    const said = [p.gt != null ? 'أكبر من ' + nf(p.gt) + u : '', p.lt != null ? 'أصغر من ' + nf(p.lt) + u : ''].filter(Boolean);
    if (said.length) return said.join(' و'); const op = NUM_OPS.find((x) => x[0] === s.split(':')[0]); return op ? op[1] : s;
  }
  // ---- «المنتجات › التفاصيل» (Safwat 5 Dec — «في التقرير نطبق ده بشكل منظم»; 2026-12-05-products-types.md phase B): a detail with its
  // values. The catalogue's type says `typed: 'det'`; a kept state is the detail alone ('price' — every product, its column shown) or with
  // what was picked under it ('price:1000..3000' — from / to, either may be left out, both bounds count; 'colors:Black|Beige' — any of
  // them). The details of one part are read together as one state joined by '&' (detJoin): a product shows when it passes all of them
  const DET_KEYS = ['price', 'size', 'colors', 'material', 'weight', 'style'];
  const DET_UNIT = { price: 'ج.م', weight: 'كجم' };
  const DET_NAME = { price: 'السعر', size: 'المقاس', colors: 'الألوان', material: 'الخامة', weight: 'الوزن', style: 'الستايل' };
  const DET_LEN = 400; // report_spec_ok (0221): a state up to 400 characters
  const detType = (element, type) => { const c = C(); const t = element && c && c.typeOf ? c.typeOf(element, type) : null; return t && t.typed === 'det' ? t : null; };
  const detVal = (v) => String(v == null ? '' : v).replace(/[<>|&\u0000-\u001f]/g, '').trim(); // a picked name inside the state
  /** 'price:1000..3000&colors:Black|Beige&size' (or a list of states) → { price: { from: 1000, to: 3000 }, colors: ['Black', 'Beige'], size: true }. */
  function detParse(state) {
    const out = {};
    [].concat(state == null ? [] : state).forEach((s0) => String(s0).split('&').forEach((x) => {
      const i = x.indexOf(':'); const k = (i < 0 ? x : x.slice(0, i)).trim(); if (!DET_KEYS.includes(k)) return; const v = i < 0 ? '' : x.slice(i + 1);
      if (DET_UNIT[k]) { const [a, b] = v.split('..'); const f0 = numClean(a); const t0 = numClean(b); const from = f0 ? Number(f0) : null; const to = t0 ? Number(t0) : null;
        out[k] = from == null && to == null ? true : { from, to }; return; }
      const L = [...new Set(v.split('|').map(detVal).filter(Boolean))]; out[k] = L.length ? L : true;
    }));
    return out;
  }
  /** One detail as it is kept: 'price' · 'price:1000..' · 'colors:Black|Beige'. */
  const detState = (k, v) => (v === true || v == null ? k : DET_UNIT[k] ? k + ':' + (v.from == null ? '' : v.from) + '..' + (v.to == null ? '' : v.to) : k + ':' + arr(v).join('|'));
  /** The states of one part as they are read: one state for all its details (DET_KEYS' order). */
  const detJoin = (states) => { const p = detParse(arr(states)); return DET_KEYS.filter((k) => p[k]).map((k) => detState(k, p[k])).join('&'); };
  /** «السعر من 1,000 لحد 3,000 ج.م · الألوان: Black، Beige · المقاس». */
  function detText(state) {
    const p = detParse(state); const nf = (n) => { try { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); } catch (e) { return String(n); } };
    return DET_KEYS.filter((k) => p[k]).map((k) => { const v = p[k]; if (v === true) return DET_NAME[k];
      if (DET_UNIT[k]) return DET_NAME[k] + [v.from != null ? ' من ' + nf(v.from) : '', v.to != null ? ' لحد ' + nf(v.to) : ''].join('') + ' ' + DET_UNIT[k];
      return DET_NAME[k] + ': ' + v.join('، '); }).join(' · ');
  }
  const DET_HEAD = { price: 'السعر', size: 'المقاس', colors: 'الألوان', material: 'الخامة', weight: 'الوزن (كجم)', style: 'الستايل' };
  const weightOf = (v) => { const d = numClean(String(v == null ? '' : v).replace(/[^\d.,٠-٩۰-۹٫]/g, '')); return d ? Number(d) : null; };
  const priceOf = (x) => (x && x.price != null && Number.isFinite(Number(x.price)) ? Number(x.price) : null);
  /** The products by their details: the ones that pass every detail's values, a column for each detail picked. */
  function detRows(s, st) {
    const p = detParse(st); const keys = DET_KEYS.filter((k) => p[k]); if (!keys.length) return null; const lc = (v) => String(v).trim().toLowerCase();
    const numOf = (x, k) => (k === 'price' ? priceOf(x) : weightOf(x.weight));
    const ok = (x) => keys.every((k) => { const want = p[k]; if (want === true) return true;
      if (DET_UNIT[k]) { const n = numOf(x, k); return n != null && (want.from == null || n >= want.from) && (want.to == null || n <= want.to); }
      const have = arr(x.attrs && x.attrs[k]).map(lc); return want.some((w0) => have.includes(lc(w0))); });
    const cell = (x, k) => { if (DET_UNIT[k]) { const n = numOf(x, k); return n == null ? '—' : n; } return arr(x.attrs && x.attrs[k]).join('، ') || '—'; };
    const L = arr(s.products).filter(ok);
    return { title: 'تفاصيل المنتجات — ' + detText(st), headers: ['المنتج', 'SKU', 'القسم'].concat(keys.map((k) => DET_HEAD[k]), ['المبتكر']),
      rows: L.map((x) => [x.name || '', x.sku || '', arr(x.cats).join('، ')].concat(keys.map((k) => cell(x, k)), [(s.vendorName && x.vendorId != null && s.vendorName(x.vendorId)) || '—'])) };
  }
  function ordersFull(s, L, title) {
    const list = L.slice().sort((a, b) => (Number(b.ageDays) || 0) - (Number(a.ageDays) || 0));
    return { title, headers: ORDER_FULL, sum: [12, 13], dates: list.map((o) => day(infoOf(s, o.id).date)),
      rows: list.map((o) => { const d = infoOf(s, o.id); const subs = arr(d.subs);
        const groups = new Set(subs.map((x) => (x.sid && String(x.sid) !== String(o.id) ? 's' + x.sid : 'v' + (x.vendor || ''))));
        return ['#' + o.id, o.customer || '', d.stateName || d.city || '—', o.status || '', o.confirm || '', fmt(d.date), fmt(d.confAt), n0(o.ageDays), arr(o.vendors).join('، ') || '—',
          subs.length ? groups.size : arr(o.vendors).length, subs.length ? subs.reduce((t, x) => t + (Number(x.qty) || 1), 0) : arr(o.lines).length, DELAY_NAME[o.delivery] || '—', n0(d.dep), n0(o.total)]; }) };
  }
  // a maker's late / at-risk products: a row per product line (its order, sub-order, product and status) — the picked makers' lines only
  const LINE_FULL = ['المبتكر', 'رقم الأوردر', 'الأوردر الفرعي', 'المنتج', 'SKU', 'الكمية', 'حالة المنتج', 'العميل', 'تاريخ الأوردر', 'عمره (يوم)'];
  function linesFull(s, want, title) {
    const rows = []; const dates = [];
    for (const o of openOrders(s)) {
      const d = infoOf(s, o.id); const subs = arr(d.subs);
      arr(o.lines).forEach((ln, i) => {
        if (!ln || ln.delivery !== want) return; const x = subs[i] || {};
        if (s.makersPicked && !s.makersPicked.has(String(x.vendor || ''))) return;
        rows.push([x.vendor || '—', '#' + o.id, x.sid && String(x.sid) !== String(o.id) ? '#' + x.sid : '—', x.prod || '—', x.sku || '—', n0(x.qty || 1), x.ss || '—', o.customer || '', fmt(d.date), n0(o.ageDays)]);
        dates.push(day(d.date));
      });
    }
    return { title, headers: LINE_FULL, rows, dates };
  }
  const TT = () => w.IbtekrTickets;
  const tkName = (list, v) => { const l = (TT() && TT()[list]) || []; return ((l.find((x) => x[0] === v) || [])[1]) || v || '—'; };
  const TK_FULL = ['الرقم', 'العنوان', 'النوع', 'الأولوية', 'الحالة', 'المسؤول', 'فتحه', 'اتفتح يوم', 'المتابعة'];
  const TK_OPEN = ['open', 'in_progress', 'waiting', 'reopened'];
  // a request's kind (Safwat 29 Nov — «طلبات الفريق» by kind): the catalog's reqKindOf on what the member's pages hold (src.reqKind)
  const kindOfT = (s, t) => { if (s.reqKind) return s.reqKind(t); const c = C(); return c && c.reqKindOf ? c.reqKindOf(t.type, null, [], t.title) : 'special'; };
  const kindName = (k) => { const c = C(); return ((c && c.REQ_KINDS ? c.REQ_KINDS : []).find((x) => x[0] === k) || [])[1] || '—'; };
  const ticketsFull = (s, L, title, dateOf) => ({ title, headers: TK_FULL, dates: L.map((t) => day(dateOf ? dateOf(t) : t.createdAt)),
    rows: L.map((t) => [String(t.id), t.title || '', kindName(kindOfT(s, t)), s.priorityName ? s.priorityName(t.priority) : t.priority || '', tkName('STATUSES', t.status),
      t.assigneeMemberName || t.assigneeRole || '', (t.createdBy && t.createdBy.name) || '', fmt(t.createdAt), t.followUp ? fmt(t.followUp) : '—']) });
  // «طلبات متأخرة» = the alert's own rule (notify/rules.ts): open, and its follow-up day passed or nothing changed on it for 48 hours
  const STALE_MS = 48 * 3600000;
  const tkLate = (s, t) => TK_OPEN.includes(t.status) && ((t.followUp && day(t.followUp) < day(s.today)) || (t.lastUpdate && Date.parse(t.lastUpdate) < (Number(s.nowMs) || Date.now()) - STALE_MS));
  const tkNew = (t) => t.status === 'open';
  // «تحديث» — an edit on a request (an event that is not a status — the engine's «تعديل طلب»), a row per edit
  const TK_STATUS_VALUES = ['open', 'in_progress', 'waiting', 'resolved', 'closed'];
  function ticketEdits(s) {
    const rows = []; const dates = [];
    for (const t of arr(s.tickets)) for (const e of arr(s.ticketEvents ? s.ticketEvents(t) : [])) {
      if (!e || e.kind !== 'event' || TK_STATUS_VALUES.includes(String(e.newValue))) continue;
      rows.push([String(t.id), t.title || '', kindName(kindOfT(s, t)), e.text || '—', (e.actor && e.actor.name) || '—', fmt(e.at)]); dates.push(day(e.at));
    }
    return { title: 'طلبات اتعدّلت', headers: ['الرقم', 'العنوان', 'النوع', 'التعديل', 'بواسطة', 'اليوم'], rows, dates };
  }
  // ---- «أعضاء الفريق» (Safwat 29 Nov): the HR page's own rows — the attendance days (minutes from midnight), today's state per member, the
  // staff (IBHR.team), the evaluations — under the member's rights; times on the 12-hour clock
  const t12 = (min) => { const v = Math.round(Number(min)); if (min == null || !Number.isFinite(v)) return '—'; const x = String(Math.floor(v / 60) % 24).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');
    const K = w.IBKit; return K && K.t12 ? K.t12(x) : x; };
  const hrsOf = (mins) => (Number(mins) > 0 ? Math.round(Number(mins) / 6) / 10 : 0);
  const minOfHm = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const name = (s, code) => (s.memberName && s.memberName(code)) || code || '';
  const AWAY = ['holiday', 'off', 'leave'];
  function noIn(s) { // a work day, no clock-in yet, his start time passed (not on leave / a day off / a holiday) — the admin is not on the clock
    const now = Number(s.nowMin); const L = arr(s.staff).filter((m) => { if (m.admin) return false; const x = (s.hrToday || {})[m.code] || {};
      if (x.in != null || AWAY.includes(x.kind)) return false; const st = minOfHm(s.startOf ? s.startOf(m.uid) : ''); return !Number.isFinite(now) || st == null || now >= st; });
    return { title: 'لم يسجل حضور النهارده', headers: ['الموظف', 'الدور', 'ميعاده', 'الحالة'],
      rows: L.map((m) => { const x = (s.hrToday || {})[m.code] || {}; return [m.name, m.role || '—', t12(minOfHm(s.startOf ? s.startOf(m.uid) : '')), x.kind === 'absent' ? 'غايب' : 'لسه ماسجّلش']; }) };
  }
  function noOut(s) { // an open session from an earlier day, or today's an hour after his end time (the engine's rule)
    const t = day(s.today); const now = Number(s.nowMin);
    const L = arr(s.attendance).filter((a) => a.out == null && a.in != null && (a.date < t || (a.date === t && Number.isFinite(now) && (() => { const e = minOfHm(s.endOf ? s.endOf(a.memberUid) : ''); return e != null && now >= e + 60; })())))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    return { title: 'لم يسجل انصراف', headers: ['الموظف', 'اليوم', 'دخل الساعة'], dates: L.map((a) => a.date), rows: L.map((a) => [name(s, a.member), fmt(a.date), t12(a.openIn != null ? a.openIn : a.in)]) };
  }
  const otStart = (s) => { const L = arr(s.overtime).filter((o) => o.kind !== 'rest_day').sort((a, b) => (a.date < b.date ? 1 : -1));
    return { title: 'الوقت الإضافي', headers: ['الموظف', 'اليوم', 'من', 'لحد', 'المدة (دقيقة)', 'الحالة'], dates: L.map((o) => day(o.date)),
      rows: L.map((o) => [name(s, o.member), fmt(o.date), o.start ? t12(minOfHm(o.start)) : '—', o.end ? t12(minOfHm(o.end)) : '—', n0(o.minutes), o.status || '—']) }; };
  const evalDue = (s) => { const mk = day(s.today).slice(0, 7); const L = arr(s.staff).filter((m) => !((s.evals || {})[m.code] || {})[mk]);
    return { title: 'التقييم الشهري — لسه ماتقيّموش (' + mk + ')', headers: ['الموظف', 'الدور'], rows: L.map((m) => [m.name, m.role || '—']) }; };
  const attIn = (s) => { const L = arr(s.attendance).filter((a) => a.in != null).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return { title: 'تسجيل الحضور', headers: ['الموظف', 'اليوم', 'الحضور', 'الانصراف', 'الساعات', 'الحالة'], dates: L.map((a) => a.date),
      rows: L.map((a) => [name(s, a.member), fmt(a.date), t12(a.in), a.out == null ? '—' : t12(a.out), hrsOf(a.mins), a.status || '—']) }; };
  const attOut = (s) => { const L = arr(s.attendance).filter((a) => a.out != null).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return { title: 'تسجيل الانصراف', headers: ['الموظف', 'اليوم', 'الانصراف', 'الساعات'], dates: L.map((a) => a.date), rows: L.map((a) => [name(s, a.member), fmt(a.date), t12(a.out), hrsOf(a.mins)]) }; };
  const isLeaveT = (s, t) => /اجاز|إجاز/.test(bare(t)) || arr(s.leaveTypes).includes(t);
  const RET_WAIT = 'بانتظار الفحص';
  const returnsFull = (s) => { const L = arr(s.returns).filter((r) => r.status === RET_WAIT);
    return { title: 'مرتجعات مستنية الفحص', headers: ['المنتج', 'المبتكر', 'SKU', 'الأوردر الفرعي', 'النوع', 'السبب', 'الملكية', 'رجع يوم'], dates: L.map((r) => day(r.at)),
      rows: L.map((r) => [r.name || '', r.vendor || '', r.sku || '', r.sub || '—', r.type || '—', r.reason || '—', r.mode || '—', fmt(r.at)]) }; };
  const WD_NAME = { pending: 'مستني الموافقة', approved: 'اتوافق عليه', cancelled: 'اترفض' };
  const withdrawFull = (s) => { const L = arr(s.withdrawals).filter((x) => x.status === 'pending');
    return { title: 'طلبات سحب مستنية الموافقة', headers: ['الرقم', 'المبتكر', 'المبلغ', 'الحالة', 'التاريخ'], sum: [2], dates: L.map((x) => day(x.at)),
      rows: L.map((x) => ['#' + x.id, (s.vendorName && s.vendorName(x.vendorId)) || '', n0(x.amount), WD_NAME[x.status] || x.status || '', fmt(x.at)]) }; };
  // the maker portal's requests (0287 — FETCH.portal under the member's rights: the bank kind behind vendor_bank): the kind and the maker's
  // own line, never a bank note (2026-12-23-maker-portal-v2.md phase 3)
  const PREQ_KIND = { newprod: 'إضافة منتجات جديدة', price: 'تغيير السعر', stock: 'تحديث المخزون', lead: 'مدة التصنيع', capacity: 'الحد الأقصى للتصنيع', delivery: 'قيمة التوصيل', withdraw: 'طلب سحب', bank: 'تعديل الحساب البنكي', other: 'طلب آخر' };
  const PREQ_ST = { pending: 'مستني', done: 'اتنفّذ', rejected: 'اترفض', cancelled: 'المبتكر لغاه' };
  const portalRows = (s, title, ok) => { const L = arr(s.portalRequests).filter(ok);
    return { title, headers: ['الطلب', 'المبتكر', 'النوع', 'التفاصيل', 'الحالة', 'التاريخ'], dates: L.map((x) => day(x.created_at)),
      rows: L.map((x) => ['REQ-' + x.id, (s.vendorName && s.vendorName(x.vendor_id)) || '', PREQ_KIND[x.kind] || x.kind || '', x.kind === 'bank' ? '' : String(x.summary || '').slice(0, 160), PREQ_ST[x.status] || x.status || '', fmt(x.created_at)]) }; };
  const subsFull = (s) => { const t = day(s.today); const t0 = Date.parse(t + 'T00:00:00Z');
    const L = arr(s.expenses).filter((e) => !e.voided && e.subEnds && day(e.subEnds) >= t).sort((a, b) => (day(a.subEnds) < day(b.subEnds) ? -1 : 1));
    return { title: 'الاشتراكات اللي لسه شغّالة', headers: ['الاشتراك', 'النوع', 'بيخلص يوم', 'فاضل (يوم)'], dates: L.map((e) => day(e.subEnds)),
      rows: L.map((e) => [e.subName || e.category || '', e.category || '—', fmt(e.subEnds), Math.round((Date.parse(day(e.subEnds) + 'T00:00:00Z') - t0) / 86400000)]) }; };
  const OT_NAME = { 'مستني': 'مستني موافقة' };
  const overtimeFull = (s) => { const L = arr(s.overtime).filter((o) => o.status === 'مستني');
    return { title: 'وقت إضافي مستني موافقة', headers: ['الموظف', 'اليوم', 'المدة (دقيقة)', 'الحالة'], dates: L.map((o) => day(o.date)),
      rows: L.map((o) => [(s.memberName && s.memberName(o.member)) || o.member || '', fmt(o.date), n0(o.minutes), OT_NAME[o.status] || o.status || '']) }; };

  // 0178 (Safwat 29 Nov — docs/superpowers/plans/2026-11-29-maker-labels.md): «المبتكرين › حالة المتابعة» — the makers on a label now
  // («any» = on any label), the newest first; never the note (a free text — it may hold a phone, and a report is shared)
  const makerLabels = (s, st) => { const L = arr(s.makers).filter((m) => m && m.label && (st === 'any' || m.label === st)).sort((a, b) => (String(a.at) < String(b.at) ? 1 : -1));
    const nm = st === 'any' ? 'أي حالة متابعة' : (s.labelName && s.labelName(st)) || (L[0] && L[0].labelName) || st;
    return { title: 'المبتكرين على حالة المتابعة «' + nm + '»', headers: ['المبتكر', 'حالة المتابعة', 'من يوم'], dates: L.map((m) => day(m.at)), rows: L.map((m) => [m.name || '', m.labelName || '—', fmt(m.at)]) }; };

  // ---- every data type of the catalog (Safwat 29 Nov — «ف التقارير ف الذكاء الاصطناعي المفروض يبقي كل انواع البيانات تبان - بنفس فكرة
  // التنبيهات», his drawings of each element; docs/superpowers/plans/2026-11-29-alerts-reports.md decision 4): what the member's pages hold,
  // a few reads more under his own rights (needsOf → IBAgentDetails.gatherFor), and for a state no page holds the alerts of it he got
  const CUSTODY = 'أوبريشن'; // = notify/rules.ts CUSTODY (0141 — the operations' custody account)
  const BASE_EXP = ['المرتبات', 'الاشتراكات', 'الإعلانات']; // «مصاريف» = any expense kind but these (the added kinds too)
  // an expense kind by the name it shows by (Safwat 2 Dec: the kind «المصروفات» shows as «المصاريف» — «المصروفات» is the whole section)
  const kindL = (k) => (!k ? '' : w.IBSettings && w.IBSettings.statusLabel ? w.IBSettings.statusLabel('expense', k) : k === 'المصروفات' ? 'المصاريف' : k);
  const DIR = { deposit: 'إيداع', withdraw: 'سحب' };
  const by = (x) => x.createdBy || '—';
  const sortDay = (L, f) => L.slice().sort((a, b) => (String(f(a)) < String(f(b)) ? 1 : String(f(a)) > String(f(b)) ? -1 : 0));
  const expRows = (s, title, ok, extra) => { const L = sortDay(arr(s.expenses).filter((e) => !e.voided && ok(e)), (e) => e.date);
    const head = ['اليوم', 'النوع', 'المبلغ', 'المستفيد', 'الحساب', 'بواسطة'].concat(extra ? extra.head : []);
    return { title, headers: head, sum: [2], dates: L.map((e) => day(e.date)), rows: L.map((e) => [fmt(e.date), kindL(e.category), n0(e.amount), e.platform || e.beneficiaryName || e.source || '—', e.account || '—', by(e)].concat(extra ? extra.row(e) : [])) }; };
  const accMoves = (s, title, ok) => { const L = sortDay(arr(s.accountMoves).filter(ok), (m) => m.date);
    return { title, headers: ['اليوم', 'الحساب', 'الحركة', 'المبلغ', 'المستفيد', 'بواسطة'], sum: [3], dates: L.map((m) => day(m.date)), rows: L.map((m) => [fmt(m.date), m.account || '', DIR[m.direction] || '', n0(m.amount), m.beneficiary || '—', by(m)]) }; };
  const balances = (s) => { const b = new Map(); for (const m of arr(s.accountMoves)) b.set(m.account, (b.get(m.account) || 0) + (m.direction === 'deposit' ? 1 : -1) * (Number(m.amount) || 0)); return b; };
  // a line of an order (the orders page's own rows): its order, sub-order, product and status — `test(order, line, info)` picks it
  function linesWhere(s, test, title, dateOf) {
    const rows = []; const dates = [];
    for (const o of arr(s.orders)) {
      const d = infoOf(s, o.id); const subs = arr(d.subs);
      arr(subs.length ? subs : o.lines).forEach((x0, i) => {
        const x = subs[i] || {}; const ln = arr(o.lines)[i] || {};
        if (!test(o, ln, x)) return; if (s.makersPicked && !s.makersPicked.has(String(x.vendor || ''))) return;
        rows.push([x.vendor || '—', '#' + o.id, x.sid && String(x.sid) !== String(o.id) ? '#' + x.sid : '—', x.prod || '—', x.sku || '—', n0(x.qty || 1), x.ss || '—', o.customer || '', fmt(d.date), n0(o.ageDays)]);
        dates.push(day(dateOf ? dateOf(o, d) : d.date));
      });
    }
    return { title, headers: LINE_FULL, rows, dates };
  }
  const isOpen = (o) => !CLOSED.includes(o.status);
  // a sub-order = a maker's lines in one order (its number on the site, else the order's)
  function subOrders(s, title) {
    const out = new Map();
    for (const o of arr(s.orders)) { const d = infoOf(s, o.id);
      for (const x of arr(d.subs)) { if (s.makersPicked && !s.makersPicked.has(String(x.vendor || ''))) continue;
        const k = o.id + '|' + (x.sid && String(x.sid) !== String(o.id) ? 's' + x.sid : 'v' + (x.vendor || '')); const g = out.get(k) || { o, d, x, n: 0, pcs: 0, st: new Set() };
        g.n++; g.pcs += Number(x.qty) || 1; if (x.ss) g.st.add(x.ss); out.set(k, g); } }
    const L = sortDay([...out.values()], (g) => day(g.d.date));
    return { title, headers: ['المبتكر', 'رقم الأوردر', 'الأوردر الفرعي', 'المنتجات', 'القطع', 'حالة المنتجات', 'العميل', 'تاريخ الأوردر'], dates: L.map((g) => day(g.d.date)),
      rows: L.map((g) => [g.x.vendor || '—', '#' + g.o.id, g.x.sid && String(g.x.sid) !== String(g.o.id) ? '#' + g.x.sid : '—', g.n, g.pcs, [...g.st].join('، ') || '—', g.o.customer || '', fmt(g.d.date)]) };
  }
  // the order's own changes a member made (order_events — orders.view): the status, the confirmation, the deposit… — a free text (the
  // note, a reason) never its words
  const EV_NAME = { status: 'الحالة', woo_status: 'الحالة على الموقع', confirm: 'التأكيد', deposit: 'العربون', note: 'الملاحظة', cancel: 'الإلغاء', ret: 'الاسترجاع', phone: 'التليفون',
    item_status: 'حالة المنتج', item_expected_at: 'تاريخ تبليغ المبتكر', item_waybill: 'البوليصة', item_pulled: 'السحب من المخزن' };
  const EV_VALUES = ['status', 'woo_status', 'confirm', 'deposit', 'item_status', 'item_expected_at'];
  const evVal = (e, v) => (EV_VALUES.includes(e.kind) && v != null && v !== '' ? String(v).slice(0, 40) : '—');
  function orderEdits(s, items) {
    const L = arr(s.orderEvents).filter((e) => (items ? e.item_id != null : e.item_id == null) && EV_NAME[e.kind]);
    const rows = []; const dates = [];
    for (const e of L) {
      const d = infoOf(s, e.order_id); const x = items ? arr(d.subs).find((y) => String(y.itemId) === String(e.item_id)) || {} : {};
      if (items && s.makersPicked && !s.makersPicked.has(String(x.vendor || ''))) continue;
      rows.push(items ? ['#' + e.order_id, x.sid && String(x.sid) !== String(e.order_id) ? '#' + x.sid : '—', x.prod || '—', x.vendor || '—', EV_NAME[e.kind], evVal(e, e.old_value), evVal(e, e.new_value), (s.actorName && s.actorName(e.actor)) || '—', fmt(e.at)]
        : ['#' + e.order_id, EV_NAME[e.kind], evVal(e, e.old_value), evVal(e, e.new_value), (s.actorName && s.actorName(e.actor)) || '—', fmt(e.at)]);
      dates.push(day(e.at));
    }
    return { title: items ? 'تعديلات الأوردرات الفرعية' : 'تعديلات الأوردرات', headers: items ? ['رقم الأوردر', 'الأوردر الفرعي', 'المنتج', 'المبتكر', 'التعديل', 'من', 'إلى', 'بواسطة', 'اليوم'] : ['رقم الأوردر', 'التعديل', 'من', 'إلى', 'بواسطة', 'اليوم'], rows, dates };
  }
  // the activity log under the member's rights (settings.view, else his own rows) — the actions of the engine (notify/rules.ts), the
  // field names only (never a value)
  const LOG_ACTIONS = {
    'products.update': { trash: ['product.trash'], batch: ['product.create', 'product.duplicate'], draft: ['product.save', 'product.bulk'], edit: ['product.save', 'product.bulk', 'product.images.add'],
      move: ['product.bulk'], cat_add: ['product.category.create'], cat_delete: ['product.category.delete'], cat_edit: ['product.category.update', 'product.category.order'] },
    'makers.update': { add: ['vendor.create'], delete: ['vendor.delete', 'vendor.archive', 'vendor.remove'], edit: ['vendor.update', 'vendor.bank', 'vendor.contract', 'vendor.photo'],
      brand: ['vendor.brand', 'vendor.brand.site'], move: ['product.bulk'], status: ['vendor.status'] },
  };
  const textOf = (v) => (typeof v === 'string' ? v : JSON.stringify(v == null ? '' : v));
  function logRows(s, key, st, title, maker) {
    const acts = (LOG_ACTIONS[key] || {})[st] || []; let L = arr(s.log).filter((l) => acts.includes(l.action));
    if (st === 'move') L = L.filter((l) => /\bvendor\b/.test(textOf(l.new_value))); if (st === 'draft') L = L.filter((l) => /\bstatus\b/.test(textOf(l.new_value)));
    const what = (l) => textOf(l.new_value).replace(/["\\[\]{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '—';
    return { title, headers: [maker ? 'المبتكر' : 'العنصر', 'الإجراء', 'التفاصيل', 'بواسطة', 'اليوم'], dates: L.map((l) => day(l.at)),
      rows: L.map((l) => [maker && st !== 'move' ? (s.vendorName && s.vendorName(l.entity_id)) || String(l.entity_id || '—') : String(l.entity_id || '—'), String(l.action || ''), what(l), (s.actorName && s.actorName(l.actor)) || '—', fmt(l.at)]) };
  }
  // the conversations of a segment (the customer-service page's own rows): «جديدة» = unread or still new, «متأخرة» = waiting ≥ the SLA
  const SEG_NAME = { customers: 'العملاء', vendors: 'المبتكرين', comments: 'التعليقات' };
  function convRows(s, seg, st) {
    const L0 = arr(s.convs).filter((c) => c.seg === seg && (st === 'new' ? c.status === 'جديدة' || Number(c.unread) > 0 : st === 'waiting' ? c.status === 'مستنية ردنا' : c.status === 'مستنية ردنا' && Number(c.waiting) >= LATE_MIN));
    const L = st === 'new' ? sortDay(L0, (c) => c.lastAt) : L0.slice().sort((a, b) => (Number(b.waiting) || 0) - (Number(a.waiting) || 0)); // the longest wait first

    const title = 'رسايل ' + SEG_NAME[seg] + ' — ' + (st === 'new' ? 'جديدة' : st === 'waiting' ? 'في انتظار الرد' : 'متأخرة (ساعة أو أكتر)');
    return { title, headers: ['الاسم', 'القناة', 'الحالة', 'غير مقروء', 'مستنية من (دقيقة)', 'المسؤول', 'آخر رسالة'], dates: L.map((c) => day(c.lastAt)),
      rows: L.map((c) => [c.handle || '—', c.platform || '', c.status || '', n0(c.unread), n0(c.waiting), c.assignee || '—', fmt(c.lastAt)]) };
  }
  // an assistant's notes (the bell's «المساعدين» — what the member sees of each one), by the engine's own ref patterns
  // «الذكاء الاصطناعي › معلومات / تحديث» (Safwat 1 Dec — 2026-12-02-ai-alerts.md): each state the notes of the assistant it belongs to;
  // «تحديث» = the general manager's notes of a change (ref «upd:<rule|skill|agent>:<add|delete|edit>:…» — notify's ai-changes.js)
  const NOTE_OF = {
    'ai.info.wp': ['dev', /^dev:wp:/], 'ai.info.speed': ['dev', /^dev:speed:/], 'ai.info.api': ['dev', /^dev:(?!wp:|speed:)/], 'ai.info.pixel': ['buyer', /^pixel:/], 'ai.info.campaigns': ['buyer', /^(daily|rule):/],
  };
  const UPDATE_ST = ['rule_add', 'rule_delete', 'rule_edit', 'skill_add', 'skill_delete', 'skill_edit', 'agent_add', 'agent_edit', 'agent_delete', 'post_edit', 'post_delete'];
  const UPDATE_WORD = { rule: 'القواعد', skill: 'السكيلز', agent: 'المساعدين', post: 'البوستات', add: 'اللي اتضاف', delete: 'اللي اتمسح', edit: 'اللي اتعدّل' };
  const KIND_NAME = { problem: 'مشكلة', idea: 'فكرة', update: 'تحديث', report: 'تقرير', alert: 'تنبيه' };
  function noteRows(s, agent, re, title) {
    const L = arr(s.notes).filter((n) => (!agent || n.agent === agent) && (!re || re.test(String(n.ref || ''))));
    return { title, headers: ['المساعد', 'النوع', 'التنبيه', 'اليوم'], dates: L.map((n) => day(n.at)), rows: L.map((n) => [(s.agentName && s.agentName(n.agent)) || n.agent || '', KIND_NAME[n.kind] || n.kind || '', String(n.title || '').slice(0, 120), fmt(n.at)]) };
  }
  const DAILY_HEAD = ['البند', 'العدد'];
  function dailySummary(s) {
    const open = openOrders(s); const n = (L) => L.length;
    const rows = [['أوردرات مفتوحة', n(open)], ['أوردرات غير مؤكدة', n(open.filter((o) => !confirmed(o.confirm)))], ['أوردرات متأخرة', n(open.filter((o) => o.delivery === 'late'))],
      ['أوردرات قابلة للتأخير', n(open.filter((o) => o.delivery === 'risk'))], ['طلبات فريق مفتوحة', n(arr(s.tickets).filter((t) => TK_OPEN.includes(t.status)))],
      ['رسايل مستنية ردنا', n(arr(s.convs).filter((c) => c.status === 'مستنية ردنا'))], ['طلبات سحب مستنية', n(arr(s.withdrawals).filter((x) => x.status === 'pending'))],
      ['مرتجعات مستنية الفحص', n(arr(s.returns).filter((r) => r.status === RET_WAIT))]];
    return { title: 'ملخص اليوم — ' + fmt(s.today), headers: DAILY_HEAD, rows };
  }
  const tkDecided = (s, ok) => {
    const rq = arr(s.hrRequests).filter((r) => r.status === (ok ? 'موافق' : 'مرفوض')); const ot = arr(s.overtime).filter((o) => (ok ? o.status === 'اتضاف' : /اترفض/.test(String(o.status || ''))));
    const L = rq.map((r) => ({ who: r.member, what: r.type || 'طلب', by: r.by, at: r.decidedAt || r.atIso || '' })).concat(ot.map((o) => ({ who: o.member, what: o.kind === 'rest_day' ? 'شغل يوم راحة' : 'وقت إضافي', by: o.by, at: o.decidedAt || o.date || '' })));
    const S = sortDay(L, (x) => x.at);
    return { title: ok ? 'طلبات اتوافق عليها' : 'طلبات اترفضت', headers: ['الموظف', 'الطلب', 'القرار', 'بواسطة', 'اليوم'], dates: S.map((x) => day(x.at)), rows: S.map((x) => [name(s, x.who), x.what, ok ? 'موافقة' : 'رفض', x.by || '—', fmt(x.at)]) };
  };

  /** element.type.state (or element.type.* for the lists the statuses come from) → the rows behind it on the member's pages. */
  const READERS = {
    'daily.summary.day': dailySummary,
    'custody.balance.deposit': (s) => accMoves(s, 'إيداعات عهدة التشغيل', (m) => m.account === CUSTODY && m.direction === 'deposit'),
    'custody.balance.withdraw': (s) => accMoves(s, 'سحوبات عهدة التشغيل', (m) => m.account === CUSTODY && m.direction === 'withdraw'),
    'custody.balance.low': (s) => ({ title: 'رصيد عهدة التشغيل دلوقتي', headers: ['الحساب', 'الرصيد', 'الحد'], sum: [1], rows: [[CUSTODY, n0(balances(s).get(CUSTODY) || 0), 200]] }),
    'orders.delay.late': (s) => ordersFull(s, openOrders(s).filter((o) => o.delivery === 'late'), 'الأوردرات المتأخرة'),
    'orders.delay.risk': (s) => ordersFull(s, openOrders(s).filter((o) => o.delivery === 'risk'), 'الأوردرات القابلة للتأخير'),
    'orders.delay.ok': (s) => ordersFull(s, openOrders(s).filter((o) => o.delivery !== 'late' && o.delivery !== 'risk'), 'الأوردرات المفتوحة غير المتأخرة'),
    'orders.confirm.*': (s, st) => ordersFull(s, openOrders(s).filter((o) => (st === 'غير مؤكد' ? !confirmed(o.confirm) : String(o.confirm || '') === st)), 'أوردرات مفتوحة — ' + st),
    'orders.status.*': (s, st) => ordersFull(s, arr(s.orders).filter((o) => o.status === st), 'أوردرات «' + st + '»'),
    // «القيم» (Safwat 2 Dec): the orders whose total is over / under the number typed — both bounds = between them
    'orders.value.*': (s, st) => ordersFull(s, arr(s.orders).filter((o) => numOk(st)(o.total)), 'أوردرات قيمتها ' + numText(st, 'ج.م')),
    'orders.update.new': (s) => ordersFull(s, arr(s.orders), 'الأوردرات الجديدة (بيوم الأوردر)'),
    'orders.update.edit': (s) => orderEdits(s, false),
    'orders.update.delete': (s) => { const L = sortDay(arr(s.deletedOrders), (o) => o.deleted_at);
      return { title: 'الأوردرات اللي اتمسحت', headers: ['رقم الأوردر', 'العميل', 'الحالة', 'اتمسح يوم', 'السبب'], dates: L.map((o) => day(o.deleted_at)), rows: L.map((o) => ['#' + o.id, o.customer_name || '', o.status || '', fmt(o.deleted_at), String(o.delete_reason || '—').slice(0, 80)]) }; },
    // «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): the shipments in the stage (FETCH.ships — the open ones and the ones whose
    // stage started in the period), «stuck» = open and a failed attempt or standing more than 3 days; no phone, no address
    'orders.ship.*': (s, st) => { const L = arr(s.shipRows).filter((r) => (st === 'stuck' ? r.stuck : r.stage === st)).sort((a, b) => b.days - a.days);
      return { title: 'الشحنات — ' + (st === 'stuck' ? 'متأخر / مشكلة' : (L[0] && L[0].stageName) || st), headers: SHIP_FULL, dates: L.map((r) => day(r.at)),
        rows: L.map((r) => ['#' + r.order, r.customer || '—', r.company || '—', r.tracking || '—', r.stageName || '—', r.carrier || '—', fmt(r.at), n0(r.days), arr(r.makers).join('، ') || '—']) }; },
    'orders.shipping.no_bosta': (s) => ordersFull(s, arr(s.orders).filter((o) => o.status === 'جاهز للشحن' && !infoOf(s, o.id).trk), 'جاهز للشحن ومااتبعتش لبوسطة'),
    'orders.shipping.cod_error': (s) => ordersFull(s, arr(s.orders).filter((o) => !!infoOf(s, o.id).bcodErr), 'تحصيل بوسطة مااتحدثش'),
    'subs.status.*': (s, st) => linesWhere(s, (o, ln, x) => x.ss === st, 'منتجات «' + st + '» في الأوردرات الفرعية'),
    'subs.delay.late': (s) => linesFull(s, 'late', 'منتجات متأخرة في الأوردرات الفرعية'),
    'subs.delay.risk': (s) => linesFull(s, 'risk', 'منتجات قابلة للتأخير في الأوردرات الفرعية'),
    'subs.delay.ok': (s) => linesWhere(s, (o, ln) => isOpen(o) && ln.delivery !== 'late' && ln.delivery !== 'risk', 'منتجات غير متأخرة في الأوردرات الفرعية'),
    'subs.update.new': (s) => subOrders(s, 'الأوردرات الفرعية (بيوم الأوردر)'),
    'subs.update.edit': (s) => orderEdits(s, true),
    'subs.update.delete': (s) => { const L = sortDay(arr(s.removedLines).filter((x) => !s.makersPicked || s.makersPicked.has(String((s.vendorName && s.vendorName(x.vendor_id)) || ''))), (x) => x.updated_at);
      return { title: 'منتجات اتشالت من الأوردرات الفرعية', headers: ['المبتكر', 'رقم الأوردر', 'المنتج', 'SKU', 'الكمية', 'اتشال يوم'], dates: L.map((x) => day(x.updated_at)),
        rows: L.map((x) => [(s.vendorName && s.vendorName(x.vendor_id)) || '—', '#' + x.order_id, x.name || '—', x.sku || '—', n0(x.qty || 1), fmt(x.updated_at)]) }; },
    'makers.making.late': (s) => linesFull(s, 'late', 'المبتكرين المتأخرين — منتجاتهم المتأخرة'),
    'makers.making.risk': (s) => linesFull(s, 'risk', 'المبتكرين القابلين للتأخير — منتجاتهم'),
    // Safwat 2 Dec (2026-12-02-maker-subs.md): the makers' products by their status now — «مؤكد» · «قيد التنفيذ» · every status
    // «مؤكد جديد» = the order confirmed (was «حالة التصنيع › أوردرات مؤكدة جديدة» — moved()) or the product «مؤكد»
    // Safwat 21 Dec (0278): a state for every product status — «مؤكد» keeps its own reader (the order's confirmation counts, by its day)
    'makers.subs.مؤكد': (s) => linesWhere(s, (o, ln, x) => x.ss !== 'ملغي' && (x.ss === 'مؤكد' || (confirmed(o.confirm) && isOpen(o))), 'أوردرات مؤكدة عند المبتكرين (بيوم التأكيد)', (o, d) => d.confAt || d.date),
    'makers.subs.*': (s, st) => linesWhere(s, (o, ln, x) => x.ss === st, 'منتجات المبتكرين «' + st + '»'),
    'makers.accounts.withdraw_wait': withdrawFull,
    'makers.portal.new': (s) => portalRows(s, 'طلبات البوابة', () => true),
    'makers.portal.wait': (s) => { const t = Date.parse(day(s.today) + 'T00:00:00Z'); return portalRows(s, 'طلبات البوابة المستنية قرار', (x) => x.status === 'pending' && t - Date.parse(day(x.created_at) + 'T00:00:00Z') >= 2 * 86400000); },
    'makers.accounts.withdraw': (s) => { const L = sortDay(arr(s.withdrawals), (x) => x.at);
      return { title: 'طلبات السحب', headers: ['الرقم', 'المبتكر', 'المبلغ', 'الحالة', 'التاريخ'], sum: [2], dates: L.map((x) => day(x.at)), rows: L.map((x) => ['#' + x.id, (s.vendorName && s.vendorName(x.vendorId)) || '', n0(x.amount), WD_NAME[x.status] || x.status || '', fmt(x.at)]) }; },
    'makers.accounts.settle': (s) => { const L = sortDay(arr(s.settlements), (x) => x.settledOn || x.createdAt);
      return { title: 'تقفيل حسابات المبتكرين', headers: ['المبتكر', 'طلب السحب', 'المبلغ', 'اتحوّل', 'اتغطّى من الحركات', 'اليوم'], sum: [2, 3, 4], dates: L.map((x) => day(x.settledOn || x.createdAt)),
        rows: L.map((x) => [(s.vendorName && s.vendorName(x.vendorId)) || '', '#' + x.withdrawId, n0(x.amount), n0(x.cash), n0(x.consumed), fmt(x.settledOn || x.createdAt)]) }; },
    'makers.update.*': (s, st) => logRows(s, 'makers.update', st, 'تحديثات المبتكرين', true),
    'makers.label.*': makerLabels, // 0178
    // «تحديث › مرتجع يحتاج فحص» (Safwat 5 Dec — «المرتجعات» was its own type; a report kept on it reads as this — IBNotifCatalog.moved)
    'products.update.wait': returnsFull,
    'products.stock.out': (s) => prodRows(s, 'المنتجات اللي كميتها نفدت', (p) => p.out),
    'products.stock.left1': (s) => prodRows(s, 'منتجات باقي منها 1', (p) => p.stock === 1),
    'products.stock.left3': (s) => prodRows(s, 'منتجات باقي منها 3 أو أقل', (p) => p.stock != null && p.stock > 0 && p.stock <= 3),
    'products.update.*': (s, st) => logRows(s, 'products.update', st, 'تحديثات المنتجات', false),
    'products.details.*': detRows, // Safwat 5 Dec — «التفاصيل» (0221)
    'accounts.expenses.*': (s, st) => expRows(s, (st === 'deposit' ? 'إيداعات' : 'سحوبات') + ' المصاريف', (e) => e.direction === st && !BASE_EXP.includes(e.category)),
    'accounts.payroll.withdraw': (s) => expRows(s, 'المرتبات', (e) => e.direction === 'withdraw' && e.category === 'المرتبات'),
    'accounts.payroll.due': (s) => { const d = s.payDay || ''; const left = d ? Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(day(s.today) + 'T00:00:00Z')) / 86400000) : null;
      return { title: 'يوم صرف المرتبات', headers: ['الشهر', 'يوم الصرف', 'فاضل (يوم)'], rows: d ? [[d.slice(0, 7), fmt(d), left]] : [] }; },
    'accounts.subs.withdraw': (s) => expRows(s, 'الاشتراكات', (e) => e.direction === 'withdraw' && e.category === 'الاشتراكات', { head: ['الاشتراك', 'بيخلص يوم'], row: (e) => [e.subName || '—', e.subEnds ? fmt(e.subEnds) : '—'] }),
    'accounts.subs.due': subsFull,
    'accounts.ads.*': (s, st) => expRows(s, (st === 'deposit' ? 'إيداعات' : 'صرف') + ' الإعلانات', (e) => e.direction === st && e.category === 'الإعلانات'),
    'accounts.makers.close_due': (s) => { const L = arr(s.balances).filter((b) => b.balance != null && (!s.makersPicked || s.makersPicked.has(String((s.vendorName && s.vendorName(b.vendorId)) || ''))));
      return { title: 'أرصدة المبتكرين قبل تقفيل الحسابات', headers: ['المبتكر', 'رصيد Dokan'], sum: [1], rows: L.map((b) => [(s.vendorName && s.vendorName(b.vendorId)) || '', n0(b.balance)]) }; },
    'accounts.makers.*': (s, st) => { const L = sortDay(arr(s.vendorMoves).filter((m) => m.direction === st), (m) => m.date);
      return { title: (st === 'deposit' ? 'إيداعات' : 'سحوبات') + ' حسابات المبتكرين', headers: ['اليوم', 'المبتكر', 'النوع', 'المبلغ', 'الحساب', 'بواسطة'], sum: [3], dates: L.map((m) => day(m.date)),
        rows: L.map((m) => [fmt(m.date), m.vendor || '', m.typeName || m.type || '', n0(m.amount), m.account || '—', by(m)]) }; },
    'accounts.real.negative': (s) => { const L = [...balances(s).entries()].filter(([, b]) => b < 0);
      return { title: 'حسابات رصيدها بالسالب', headers: ['الحساب', 'الرصيد'], sum: [1], rows: L.map(([a, b]) => [a, n0(b)]) }; },
    'accounts.real.*': (s, st) => accMoves(s, (st === 'deposit' ? 'إيداعات' : 'سحوبات') + ' الحساب الفعلي', (m) => m.direction === st),
    // the shipping plan task 6: Bosta's Wednesday transfers — «حساب بوسطة»'s transfers out (0240 writes them; a correction by hand too)
    'accounts.bosta.cashout': (s) => accMoves(s, 'تحويلات بوسطة', (m) => m.account === 'حساب بوسطة' && m.direction === 'withdraw'),
    'accounts.summary.day': (s) => { const per = new Map(); for (const m of arr(s.accountMoves)) { const d = day(m.date); const x = per.get(d) || [0, 0, 0]; x[m.direction === 'deposit' ? 0 : 1] += Number(m.amount) || 0; x[2]++; per.set(d, x); }
      const L = [...per.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
      return { title: 'الحركة المالية — يوم بيوم', headers: ['اليوم', 'إيداعات', 'سحوبات', 'عدد الحركات'], sum: [1, 2], dates: L.map(([d]) => d), rows: L.map(([d, x]) => [fmt(d), n0(x[0]), n0(x[1]), x[2]]) }; },
    // «أعضاء الفريق» (Safwat 29 Nov — his drawing): «حالة» and «تحديث» (the attendance)
    'team.status.eval_due': evalDue,
    'team.status.no_in': noIn,
    'team.status.ot_start': otStart,
    'team.status.no_out': noOut,
    'team.update.clock_in': attIn,
    'team.update.clock_out': attOut,
    // «طلبات الفريق» (his second drawing): «النوع» = the requests of a kind (any status); «تحديث» = their changes and the decisions
    'tickets.kind.*': (s, st) => ticketsFull(s, arr(s.tickets).filter((t) => kindOfT(s, t) === st), kindName(st)),
    'tickets.update.new': (s) => ticketsFull(s, arr(s.tickets).filter(tkNew), 'طلبات الفريق الجديدة'),
    'tickets.update.late': (s) => ticketsFull(s, arr(s.tickets).filter((t) => tkLate(s, t)), 'طلبات متأخرة (عدّى ميعاد متابعتها أو حالتها ماتغيّرتش يومين)'),
    'tickets.update.approve': (s) => tkDecided(s, true),
    'tickets.update.reject': (s) => tkDecided(s, false),
    'tickets.update.edit': ticketEdits,
    'tickets.update.in_progress': (s) => ticketsFull(s, arr(s.tickets).filter((t) => t.status === 'in_progress'), 'طلبات جاري العمل عليها'),
    'tickets.update.waiting': (s) => ticketsFull(s, arr(s.tickets).filter((t) => t.status === 'waiting'), 'طلبات في انتظار الرد'),
    'tickets.update.resolved': (s) => ticketsFull(s, arr(s.tickets).filter((t) => t.status === 'resolved' || (t.status === 'closed' && t.resolution)), 'طلبات اتحلت',
      (t) => (t.resolution && t.resolution.at) || t.closedAt || t.lastUpdate),
    'messages.customers.waiting': viaMetric('cs_waiting'), // the details popup's own list (the metric «cs_waiting»)
    'messages.customers.late': (s) => { const r = viaMetric('cs_waiting')(s); return r ? { title: 'رسايل عملاء متأخرة (ساعة أو أكتر)', headers: r.headers, rows: r.rows.filter((x) => Number(x[2]) >= LATE_MIN) } : null; },
    'messages.customers.*': (s, st) => convRows(s, 'customers', st),
    'messages.vendors.*': (s, st) => convRows(s, 'vendors', st),
    'messages.comments.*': (s, st) => convRows(s, 'comments', st),
    'ai.info.campaigns': (s) => { const n = noteRows(s, 'buyer', /^(daily|rule):/, ''); const L = sortDay(arr(s.suggestions), (x) => x.created_at);
      const rows = n.rows.concat(L.map((x) => [(s.agentName && s.agentName('buyer')) || 'الميديا باير', 'اقتراح', String(x.title || x.kind || '') + (x.campaign_name ? ' — ' + x.campaign_name : ''), fmt(x.created_at)]));
      return { title: 'أداء الحملات الإعلانية — تنبيهات واقتراحات الميديا باير', headers: n.headers, rows, dates: n.dates.concat(L.map((x) => day(x.created_at))) }; },
    // the competitors' ads the system stored (mkt_rival_ads — 0191): the page, the ad's title and when it began — its link opens it in Meta's library
    'ai.info.rival_ads': (s) => { const L = sortDay(arr(s.rivalAds), (x) => x.found_at);
      return { title: 'إعلانات المنافسين', headers: ['المنافس', 'الإعلان', 'بدأ يوم', 'اتلقى يوم'], dates: L.map((x) => day(x.found_at)),
        rows: L.map((x) => [String(x.page_name || '').slice(0, 80), String(x.title || '—').slice(0, 120), x.started_on ? fmt(x.started_on) : '—', fmt(x.found_at)]) }; },
    // Safwat 2 Dec (his second drawing): «تحديث › نشر بوست» = the posts published (was the media buyer's «نشر بوست» — moved())
    'ai.update.post_publish': (s) => { const L = sortDay(arr(s.posts).filter((p) => p.published_at && !p.deleted_at), (p) => p.published_at);
      return { title: 'البوستات اللي اتنشرت', headers: ['البوست', 'المنصة', 'النوع', 'المصدر', 'اتنشر يوم'], dates: L.map((p) => day(p.published_at)),
        rows: L.map((p) => [String(p.name || p.kind || 'بوست').slice(0, 80), p.platform || '', p.kind || '', p.src === 'platform' ? 'من المنصة مباشرة' : 'من السيستم', fmt(p.published_at)]) }; },
    // «معلومات › أداء المنشورات (السوشيال ميديا)»: each post published and its numbers (mkt_posts — the stats sync's), the newest first
    'ai.info.posts': (s) => { const L = sortDay(arr(s.posts).filter((p) => p.published_at && !p.deleted_at), (p) => p.published_at); const n = (x) => Math.round(Number(x) || 0);
      const rate = (p) => { const base = n(p.reach) || n(p.views); const e = n(p.eng) || n(p.likes) + n(p.comments) + n(p.shares); return base > 0 ? ((e / base) * 100).toFixed(1) + '%' : '—'; };
      return { title: 'أداء المنشورات (السوشيال ميديا)', headers: ['البوست', 'المنصة', 'النوع', 'اتنشر يوم', 'المشاهدات', 'الوصول', 'التفاعل', 'نسبة التفاعل'], dates: L.map((p) => day(p.published_at)),
        rows: L.map((p) => [String(p.name || p.kind || 'بوست').slice(0, 80), p.platform || '', p.kind || '', fmt(p.published_at), n(p.views), n(p.reach), n(p.eng) || n(p.likes) + n(p.comments) + n(p.shares), rate(p)]) }; },
    'ai.info.trends': (s) => trendRows(s),
    'inventory.consolidation.late': (s) => { const lim = Number(s.consDays) || 5; const L = arr(s.consolidations).filter((c) => c.since && Math.round((Date.parse(day(s.today) + 'T00:00:00Z') - Date.parse(day(c.since) + 'T00:00:00Z')) / 86400000) >= lim);
      return { title: 'تجميع أوردرات عدّى مدته (' + lim + ' أيام أو أكتر)', headers: ['رقم الأوردر', 'العميل', 'المنطقة', 'من يوم', 'القطع'], dates: L.map((c) => day(c.since)), rows: L.map((c) => ['#' + c.order, c.customer || '', c.zone || '—', fmt(c.since), arr(c.subs).length]) }; },
    'inventory.lost.new': (s) => { const L = sortDay(arr(s.stock).filter((l) => l.status === 'مفقود'), (l) => l.since);
      return { title: 'قطع اتعلّمت مفقودة', headers: ['المنتج', 'SKU', 'المبتكر', 'الأوردر الفرعي', 'من يوم'], dates: L.map((l) => day(l.since)), rows: L.map((l) => [l.name || '', l.sku || '', l.vendor || '—', l.sub || '—', fmt(l.since)]) }; },
    'system.links.down': (s) => { const L = arr(s.links).filter((x) => x.down);
      return { title: 'ربط منصات واقف', headers: ['المنصة', 'الحالة', 'آخر فحص'], dates: L.map((x) => day(x.at)), rows: L.map((x) => [x.name, x.why || 'واقف', x.at ? fmt(x.at) : '—']) }; },
    'ai.info.faults': (s) => { const L = sortDay(arr(s.faults), (x) => x.at);
      return { title: 'أعطال النظام', headers: ['المصدر', 'التفاصيل', 'اليوم'], dates: L.map((x) => day(x.at)), rows: L.map((x) => [x.source, x.what || '—', fmt(x.at)]) }; },
  };
  // Safwat 1 Dec [#2, #3] (docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4):
  // «العملاء» — the customer-service page's customers (no phone, no address), narrowed by the part's filters (IBCustomerFilters — the
  // same six as the customers' table and a segment's conditions); a list of «now», no period
  // Safwat 2 Dec (his drawing — 2026-12-02-customers-element.md): every piece of the drawing is a column — the team's rating, the last
  // activity, the payment methods and the confirmations of his orders too (the last two read with 0199 — «—» before it)
  const CUST_HEAD = ['العميل', 'القنوات', 'تقييم العميل', 'الحالة', 'عدد الأوردرات', 'إجمالي الشراء', 'آخر أوردر', 'التقييم', 'تقييم الفريق', 'آخر نشاط', 'طريقة الدفع', 'حالة التأكيد', 'المحافظة'];
  function customersFull(s) {
    const F = w.IBCustomerFilters; const f = s.custFilters || null; const t = day(s.today);
    const L = arr(s.customers).filter((cu) => !F || !f || F.match(cu, f, t)).sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0));
    const said = F && f ? F.describe(f) : [];
    const list = (l, name) => arr(l).map(name).join('، ') || '—'; const num = (v) => (v == null ? '—' : Number(v));
    return { title: 'العملاء' + (said.length ? ' — ' + said.join(' · ') : ''), headers: CUST_HEAD, sum: [5], unit: 'عميل',
      rows: L.map((cu) => [cu.name || '', F ? list(F.chansOf(cu), F.chanLabel) : list(cu.channels, (c) => c), F ? F.moodLabel(F.moodOf(cu)) : cu.mood || '', F ? F.stageOf(cu) : '', n0(cu.orders), n0(cu.total),
        cu.lastOrderDays == null ? '—' : 'من ' + cu.lastOrderDays + ' يوم', F ? num(F.rateOf(cu)) : '—', F ? num(F.teamOf(cu)) : '—', cu.lastActive ? fmt(cu.lastActive) : '—',
        F ? list(F.paysOf(cu), F.payLabel) : '—', F ? list(F.confirmsOf(cu), F.confirmLabel) : '—', cu.province && cu.province !== '—' ? cu.province : '—']) };
  }
  // «الحسابات › مبيعات» — the sales of the period by the order's status, by the accounts page's own function (IbtekrDomain.liveSeed on
  // accounts_sales, 0193 — s.salesSeed is its answer for the report's period): a row per state with the orders, the sales, Ibtekr's
  // share and the makers'. «تحت التنفيذ» and «معلق» are the state now («دلوقتي») and «أوردرات الفترة» every order placed — the three
  // are beside the period's total, never in it (`tot`); the reader is `ranged`: its rows are read again for another period
  const SALES_HEAD = ['الوضع', 'عدد الأوردرات', 'إجمالي قيمة المبيعات', 'حصة إبتكر', 'حصة المبتكرين'];
  const SALES_PERIOD = ['completed', 'refunded', 'cancelled', 'failed'];
  function salesRows(s, st) {
    const seed = s.salesSeed || null; const c = C(); const x = c && c.stateOf ? c.stateOf('accounts', 'sales', st, {}) : null; const label = (x && x.label) || st;
    const g = !seed ? null : st === 'placed' ? seed.placed : arr(seed.sales).find((r) => r.group === st) || null;
    const now = st === 'in_progress' || st === 'on_hold';
    const out = { title: 'المبيعات حسب حالة الأوردر', headers: SALES_HEAD, sum: [1, 2, 3, 4], ranged: true, unit: 'أوردر', main: 2, rows: [], tot: [] };
    if (!g) return out;
    const sales = Math.round((Number(g.sales) || 0) * 100) / 100; const share = Math.round((Number(g.share) || 0) * 100) / 100;
    out.rows.push([label + (now ? ' (دلوقتي)' : ''), n0(g.orders), sales, share, Math.round((sales - share) * 100) / 100]); out.tot.push(SALES_PERIOD.includes(st));
    return out;
  }
  function trendRows(s) { const L = sortDay(arr(s.trends), (t) => t.found_at);
    return { title: 'آخر التريندات', headers: ['التريند', 'المصدر', 'اتلقى يوم'], dates: L.map((t) => day(t.found_at)), rows: L.map((t) => [String(t.title || '').slice(0, 120), t.platform || '', fmt(t.found_at)]) }; }
  READERS['customers.list.all'] = customersFull;
  // a customers' data type read on its own (a report reads the customers' parts together — IBReportAsk.partsOf; this is one state alone)
  for (const k of ['chans', 'moods', 'stages', 'total', 'orders', 'stars', 'team', 'last_order', 'last_active', 'pay', 'confirm'])
    READERS['customers.' + k + '.*'] = (s, st) => customersFull(Object.assign({}, s, { custFilters: { [k]: [st] } }));
  READERS['accounts.sales.*'] = salesRows;
  // «الرد الآلي» (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-autoreply-alerts.md): the auto-reply page's own rows (IBAgentDetails FETCH
  // «autoreply», under the member's rights) — the request's title and who asked, the channel's name, how a message was handled and the
  // engine's code; never a customer's words or a reply's text. «تحديث» = the alerts the member got (no page holds the changes)
  const AR_TO = { customers: 'العملاء', makers: 'المبتكرين', team: 'الفريق' };
  const AR_STATUS = { pending: 'مستني موافقة', approved: 'اتوافق عليه', rejected: 'اترفض', expired: 'المهلة خلصت', done: 'اتنفّذ', cancelled: 'اتلغى' };
  const AR_HOW = { ai: 'المساعد فهمها ورد', menu: 'اتبعتله القايمة', human: 'اتحوّلت للفريق', mgr: 'اتبعتت لمدير دوره', ext: 'المساعد الخارجي رد' };
  const AR_WHY = { asked: 'طلب يكلّم حد', not_understood: 'المساعد مافهمش', meaning: 'سأل «قصدك: …؟»', not_customer: 'مبتكر أو عضو بيكتب على رقم العملاء (مااتردّش)', upset: 'عميل متضايق — راح للفريق على طول', need_gov: 'سأل عن المحافظة', file: 'صورة أو فويس أو لينك من غير كلام', info: 'عنوان أو رقم أو كلام مع الفريق — مش سؤال', bot: 'رسالة آلية من شركة تانية (مااتردّش)', no_words: 'إيموجي أو ستيكر', later: 'استفسار أو طلب لسه الرد الآلي مابيجاوبهوش', no_data: 'السيستم مالقاش بيانات الاستفسار', need_product: 'سأل على اسم المنتج', need_maker: 'سأل على اسم المبتكر', sheet_no: 'قال مش محتاج شيت', sheet_fail: 'الشيت ماتعملش', choose_order: 'سأل أنهي أوردر', choose_period: 'سأل أنهي فترة', choose_mode: 'سأل يقصد أنهي', no_perm: 'مش من صلاحياته', party: 'الرقم مش لشخص واحد بس (مااتردّش)', req_limit: 'وصل لحد الطلبات في اليوم', repeat: 'نفس الرد اتبعتله من شوية', nothing: 'جاوب إن مفيش حاجة', off: 'المفتاح الرئيسي مقفول', not_member: 'رقم مش لعضو', complaint: 'شكوى', out_of_role: 'مش من شغل دوره', no_reply: 'محدش رد في المهلة', link: 'لينك للسيستم',
    window: 'برّه نافذة الـ 24 ساعة ومفيش قالب', not_linked: 'الرقم مش مربوط', blocked: 'قافل الرسايل التلقائية', cap: 'بعد الحد اليومي', hours: 'برّه المواعيد', gap: 'مستنية دورها',
    chan_off: 'الرقم مقفول عليه الرد الآلي', human_only: 'شكوى أو فلوس أو أوردر متأخر — راح لبشري مش للرد الآلي', answered: 'حد من الفريق رد قبله', newer: 'كتب تاني — الرد على كلامه كله مرة واحدة', stale: 'المحادثة اتحركت قبل ما الرد المستني يطلع', lost: 'المحادثة أو الرسالة المستنية اتشالت' };
  const arWhy = (c) => AR_WHY[c] || (c ? 'الكود ' + String(c).replace(/[^\w.:-]/g, '').slice(0, 30) : '—');
  // who asked, by name — never digits that may be a phone (a WhatsApp / Messenger profile name can be one)
  const AR_WHO = { customers: 'عميل', makers: 'مبتكر', team: 'عضو' };
  const arWho = (a) => { const t = String(a.party || '').replace(/[<>]/g, '').trim().slice(0, 60); return !t || /\d[\d\s()+-]{5,}\d/.test(t) ? AR_WHO[a.aud] || '—' : t; };
  const AR_NEAR_MS = 10 * 60000; const tms = (x) => Date.parse(String(x || ''));
  // a moment's day and time in Cairo (the approvals and the engine's log are moments, not days)
  const cairoOf = (v) => { const t = Date.parse(String(v || '')); if (!Number.isFinite(t)) return null;
    try { const d = new Date(t); const hm = d.toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).split(':').map(Number);
      return { day: d.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }), min: hm[0] * 60 + hm[1] }; } catch (e) { return null; } };
  const arDay = (v) => { const c = cairoOf(v); return c ? c.day : day(v); };
  const arAt = (v) => { const c = cairoOf(v); return c ? fmt(c.day) + ' ' + t12(c.min) : '—'; };
  function arApprovals(s, test, title) {
    const now = Number(s.nowMs) || Date.now(); const L = sortDay(arr(s.arApprovals).filter((a) => test(a, now)), (a) => a.at);
    return { title, headers: ['الطلب', 'من', 'لـ', 'الحالة', 'المهلة', 'اتطلب', 'القرار من'], dates: L.map((a) => arDay(a.at)),
      rows: L.map((a) => [String(a.title || '').slice(0, 80), arWho(a), AR_TO[a.aud] || '—', AR_STATUS[a.status] || a.status || '', a.timeout ? arAt(a.timeout) : '—', arAt(a.at),
        a.decidedBy ? (s.actorName && s.actorName(a.decidedBy)) || '—' : '—']) };
  }
  // the engine's log of the report's period (read again when the period changes — `ranged`)
  function arRunRows(s, test, title, why) {
    const L = sortDay(arr(s.arRuns).filter(test), (r) => r.at); const ch = (id) => (s.arChannel ? s.arChannel(id) : id || '—');
    return { title, headers: ['الوقت', 'القناة', 'لـ'].concat(why ? ['السبب'] : []), dates: L.map((r) => arDay(r.at)), ranged: true,
      rows: L.map((r) => [arAt(r.at), ch(r.channel), AR_TO[r.aud] || '—'].concat(why ? [arWhy(r.code)] : [])) };
  }
  // a held message is still held while no later row of the log is for the same conversation and reply (the plan's contract)
  const arHeld = (s) => { const L = arr(s.arRuns); const key = (r) => String(r.conv || '') + '|' + String(r.item || ''); const after = new Map();
    for (const r of L) if (r.result !== 'held') { const k = key(r); if (String(r.at) > (after.get(k) || '')) after.set(k, String(r.at)); }
    return arRunRows(s, (r) => r.result === 'held' && !((after.get(key(r)) || '') > String(r.at)), 'رسايل محجوزة لسه مااتبعتتش', true); };
  READERS['autoreply.approvals.new'] = (s) => arApprovals(s, (a) => a.status === 'pending', 'طلبات مستنية موافقة');
  READERS['autoreply.approvals.near'] = (s) => arApprovals(s, (a, now) => a.status === 'pending' && tms(a.timeout) >= now && tms(a.timeout) - now <= AR_NEAR_MS, 'طلبات مهلتها قرّبت تخلص (10 دقايق أو أقل)');
  READERS['autoreply.approvals.expired'] = (s) => arApprovals(s, (a, now) => a.status === 'expired' || (a.status === 'pending' && tms(a.timeout) < now), 'طلبات مهلتها خلصت ومحدش وافق');
  READERS['autoreply.approvals.unsaved'] = (s) => arApprovals(s, (a) => a.status === 'approved', 'طلبات اتوافق عليها ولسه محدش داس «حفظ»');
  READERS['autoreply.approvals.rejected'] = (s) => arApprovals(s, (a) => a.status === 'rejected', 'طلبات اترفضت');
  READERS['autoreply.learned.unknown'] = (s) => { const L = sortDay(arr(s.arLearned), (x) => x.at);
    return { title: 'رسايل مالهاش كلمة مفتاحية (مستنية قرارك في «السيستم اتعلّم»)', headers: ['من', 'اتعمل فيها إيه', 'الوقت'], dates: L.map((x) => arDay(x.at)), rows: L.map((x) => [AR_TO[x.aud] || '—', AR_HOW[x.how] || '—', arAt(x.at)]) }; };
  READERS['autoreply.learned.pending'] = (s) => { const n = { customers: 0, makers: 0, team: 0 }; for (const x of arr(s.arLearned)) if (n[x.aud] != null && x.status === 'pending') n[x.aud]++;
    return { title: 'اقتراحات «السيستم اتعلّم» المستنية قرارك', headers: ['لـ', 'العدد'], sum: [1], rows: Object.keys(n).map((k) => [AR_TO[k], n[k]]) }; };
  READERS['autoreply.sending.failed'] = (s) => arRunRows(s, (r) => r.result === 'failed', 'رسايل آلية فشلت', true);
  READERS['autoreply.sending.held'] = arHeld;
  READERS['autoreply.sending.cap'] = (s) => arRunRows(s, (r) => r.result === 'held' && r.code === 'cap', 'الحد اليومي خلص على رقم', false);
  READERS['autoreply.sending.handoff'] = (s) => arRunRows(s, (r) => r.what === 'handoff', 'محادثات اتحوّلت لعضو من الفريق', true);
  READERS['autoreply.sending.ext'] = (s) => arRunRows(s, (r) => r.what === 'ext', 'ردود المساعد الخارجي', false);
  for (const k of Object.keys(NOTE_OF)) READERS[k] = READERS[k] || ((s) => noteRows(s, NOTE_OF[k][0], NOTE_OF[k][1], 'تنبيهات ' + ((s.agentName && s.agentName(NOTE_OF[k][0])) || NOTE_OF[k][0])));
  for (const st of UPDATE_ST) { const [what, op] = st.split('_'); READERS['ai.update.' + st] = (s) => noteRows(s, 'manager', new RegExp('^upd:' + what + ':' + op + ':'), UPDATE_WORD[what] + ' — ' + UPDATE_WORD[op]); }
  // a state no page holds (storage, …): the alerts of it the member got (the bell's own rows — IBAlerts), the newest first
  const fromAlerts = (p) => (s) => { const L = arr(s.alertsOf ? s.alertsOf(p.element, p.type, p.state) : []);
    return { title: 'التنبيهات اللي وصلتك', headers: ['التنبيه', 'التفاصيل', 'الوقت'], dates: L.map((a) => day(a.at)), rows: L.map((a) => [String(a.title || '').slice(0, 120), String(a.body || '').slice(0, 160), fmt(a.at)]) }; };
  // the automatic pull from the warehouse has no page log (2026-12-02-direct-alerts.md): the alerts of it the member got
  READERS['products.update.pulled'] = fromAlerts({ element: 'products', type: 'update', state: 'pulled' });
  // the reads a part needs beyond the pages (IBAgentDetails.gatherFor — each under the member's own rights)
  const NEEDS = { 'orders.update.edit': ['orderEvents'], 'subs.update.edit': ['orderEvents'], 'orders.update.delete': ['deletedOrders'], 'subs.update.delete': ['removedLines'],
    'products.update': ['log'], 'products.update.wait': [], 'makers.update': ['log'], 'ai.info.campaigns': ['mkt'], 'ai.update.post_publish': ['mkt'], 'ai.info.posts': ['mkt'], 'ai.info.trends': ['mkt'],
    'ai.info.rival_ads': ['rival'], 'makers.portal': ['portal'], 'system.links': ['links'], 'ai.info.faults': ['faults'],
    'accounts.sales': ['sales'], 'orders.ship': ['ships'], 'customers.list': ['customers'], 'autoreply.approvals': ['autoreply'], 'autoreply.learned': ['autoreply'], 'autoreply.sending': ['autoreply'] };
  ['chans', 'moods', 'stages', 'total', 'orders', 'stars', 'team', 'last_order', 'last_active', 'pay', 'confirm'].forEach((k) => { NEEDS['customers.' + k] = ['customers']; });
  // a part whose rows are read for a period (the sales): the report reads them again when its period changes
  const RANGED = ['accounts.sales', 'autoreply.sending', 'orders.ship'];
  const rangedOf = (p) => !!p && RANGED.includes(p.element + '.' + p.type);
  const needsOf = (p) => (p ? NEEDS[p.element + '.' + p.type + '.' + p.state] || NEEDS[p.element + '.' + p.type] || [] : []);
  const readerOf = (p) => { if (!p) return null; const k = p.element + '.' + p.type; const c = C();
    const known = c && c.stateOf ? !!c.stateOf(p.element, p.type, p.state, lists()) || READERS[k + '.' + p.state] || READERS[k + '.*'] : true;
    return READERS[k + '.' + p.state] || READERS[k + '.*'] || (known ? fromAlerts(p) : null); };
  const reportable = (element, type, state) => !!readerOf({ element, type, state });
  function rowsOfPart(part, src) {
    const f = readerOf(part); if (!f) return null; const r = f(src || {}, part.state); if (!r) return null;
    const out = { title: r.title, headers: r.headers, rows: r.rows };
    if (Array.isArray(r.dates) && r.dates.length === r.rows.length) out.dates = r.dates; if (Array.isArray(r.sum)) out.sum = r.sum;
    // `tot`: which rows count in the totals (none said = all) · `ranged`: read for a period · `unit` / `main`: a number card's word and column
    if (Array.isArray(r.tot) && r.tot.length === r.rows.length) out.tot = r.tot; if (r.ranged) out.ranged = true; if (r.unit) out.unit = r.unit; if (r.main != null) out.main = r.main;
    return out;
  }

  const lists = () => { const S = w.IBSettings; try { return S && S.notifLists ? S.notifLists() : {}; } catch (e) { return {}; } };
  /** «الأوردرات › حالة التأخير › متأخر» — the catalog's own names, the stored ids if it does not know them. */
  function partLabel(p, L) {
    const c = C(); if (!c) return [p.element, p.type, p.state].join(' › ');
    const e = c.el(p.element); const t = c.typeOf(p.element, p.type); const s = c.stateOf(p.element, p.type, p.state, L || lists());
    // a customers' typed state says what was typed with it («أكبر من 1,000 ج.م»)
    const F = w.IBCustomerFilters; const nt = numType(p.element, p.type); // …and a typed number of another element too («أكبر من 2,000 ج.م»)
    const typed = p.element === 'customers' && F && F.stateLabel ? F.stateLabel(p.type, p.state) : nt ? numText(p.state, nt.unit) : detType(p.element, p.type) ? detText(p.state) : '';
    return [(e && e.label) || p.element, (t && t.label) || p.type, typed || (s && s.label) || p.state].join(' › ');
  }
  function requestPre(item, L) {
    const parts = arr(item && item.parts);
    return { title: String((item && item.name) || '').slice(0, 80), details: parts.length ? 'العناصر:\n' + parts.map((p) => '• ' + partLabel(p, L)).join('\n') : '' };
  }

  const LOG_ACTS = [...new Set(Object.values(LOG_ACTIONS).flatMap((m) => Object.values(m).flat()))];
  return Object.freeze({ reportable, rowsOfPart, partLabel, requestPre, needsOf, rangedOf, LOG_ACTS, NUM_OPS, numType, numClean, numPair, numJoin, numText,
    DET_KEYS, DET_UNIT, DET_NAME, DET_LEN, detType, detVal, detParse, detState, detJoin, detText, _test: { READERS } });
});
