/* Ibtekr — the saved reports' engine (Safwat 1 Dec [#15, #16, #17, #19] — docs/superpowers/plans/2026-12-01-dec1-requests.md
   المرحلة 4). Not a block. One definition (IBReportDefs — 0195): the elements › data type › states, the shape, who sees it and, when it
   is sent too, its time. ONE engine computes it wherever it shows — in a page (the custom report, on the page's own period) and from
   the bell (the smart report, on the period it was sent for): the rows are IBReportAsk.rowsOf on the pages' own functions
   (IBAgentReady.READERS over IBAgentDetails.gather / gatherFor — e.g. the sales by IbtekrDomain.liveSeed on accounts_sales), never a copy.

     shape  رقم   a number card (IBUI.KpiTile) — the rows' count, or the reader's main column (the sales' value); counted in the page's 8
            رسم   bars (a bar per state — or per its most repeated column), or a line when one state changes over time (its rows have days)
            جدول  the rows, the money columns' total under them
     home   «reports:<tab>» — the reports page's tab of its first element (an orders report shows in the orders tab) [#15]

     IBReports.homeOf(spec) · tabOf(key) · numberOf(parts, range) · chartOf(parts, range, perState) · series(dates, range) — pure
     IBReports.rangeFor(key)                 the host page's own period ({ from, to } | null = no period)
     IBReports.mount(key, root, { range, redraw, hidden })   draws the reports of a page into it (a kit page: from IBKit.applyPanelPrefs)
     IBReports.openForm({ key, def, pre, onSaved })           «+ تقرير مخصص» / «تعديل» — from the form, or from the words («من المساعد»)
     IBReports.pickExisting(key, done)       «إضافة تقرير موجود»: a saved report, or a block of a reports tab, put in this page
     IBReports.panelExtras(key, ctx) / rowActions(key, id, ctx)   the customization popup's two buttons and a report row's actions
     IBReports.openResult(def, range) / openById(id, range)       the report in full (IBReportAsk.result) */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBReports = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const w = root || {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const SHAPES = [['number', 'رقم'], ['chart', 'رسم'], ['table', 'جدول']];
  const SHAPE_KIND = { number: 'رقم', chart: 'رسم', table: 'جدول' };
  // an element's tab in the reports page (its report shows there by default)
  const ELEMENT_TAB = { orders: 'orders', subs: 'orders', daily: 'orders', makers: 'vendors', accounts: 'accounts', custody: 'accounts', products: 'products', team: 'staff', tickets: 'tickets',
    inventory: 'inventory', messages: 'cs', customers: 'cs', ai: 'orders', system: 'orders', faults: 'orders', storage: 'orders' };
  const homeOf = (spec) => 'reports:' + (ELEMENT_TAB[String(((arr(spec && spec.parts)[0]) || {}).element || '')] || 'orders');
  const tabOf = (key) => { const m = /^reports:([a-z]+)$/.exec(String(key || '')); return m ? m[1] : null; };
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  // what a row of an element is (a number card's word): «3 أوردر», «12 عميل»
  const ROW_UNIT = { orders: 'أوردر', subs: 'منتج', makers: 'مبتكر', products: 'منتج', tickets: 'طلب', customers: 'عميل', messages: 'محادثة', inventory: 'قطعة', accounts: 'حركة', custody: 'حركة' };
  const unitOf = (p) => (p && p.r && p.r.unit) || ROW_UNIT[String((p && p.key) || '').split('.')[0]] || 'صف';
  const RA = () => w.IBReportAsk;
  const keepIdx = (r, range) => (r ? RA().keep(r, { range: range && range.from && range.to ? range : null }) : []);

  // ---- pure: the number, the chart
  /** A part's own figure in a period: its main column's total (the sales' value) or its rows' count. */
  function figure(r, range) {
    if (!r) return { value: 0, count: 0, unit: '' };
    const idx = keepIdx(r, range); const use = RA().inTotal ? RA().inTotal(r, idx) : idx;
    if (r.main != null) return { value: round2(use.reduce((t, i) => t + (Number(r.rows[i][r.main]) || 0), 0)), count: idx.length, unit: 'ج.م', money: true };
    return { value: idx.length, count: idx.length, unit: r.unit || 'صف' };
  }
  /** The number card of a report: { value, unit, note }. */
  function numberOf(parts, range) {
    const L = arr(parts).filter((p) => p && p.r); if (!L.length) return { value: 0, unit: '', note: 'مفيش بيانات تقدر تشوفها هنا' };
    if (L.length === 1) {
      const r = L[0].r; const f = figure(r, range);
      if (f.money) { const idx = keepIdx(r, range); const use = RA().inTotal ? RA().inTotal(r, idx) : idx; const oc = arr(r.sum)[0]; const orders = oc == null || oc === r.main ? null : use.reduce((t, i) => t + (Number(r.rows[i][oc]) || 0), 0);
        return { value: f.value, unit: f.unit, note: (orders == null ? '' : 'من ' + orders + ' أوردر · ') + arr(use.map((i) => String(r.rows[i][0]))).join(' + ') }; }
      return { value: f.value, unit: unitOf(L[0]), note: r.title || '' };
    }
    const figs = L.map((p) => figure(p.r, range)); const units = new Set(L.map(unitOf));
    return { value: figs.reduce((t, f) => t + f.count, 0), unit: units.size === 1 ? [...units][0] : 'صف', note: L.map((p, i) => String(p.label).split(' › ').slice(-1)[0] + ': ' + figs[i].count).join(' · ') };
  }
  const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  /** The rows' days as a series over a period: a point a day (up to 31 days), a week (up to 26 weeks) or a month. */
  function series(dates, range) {
    const L = arr(dates).filter((d) => /^\d{4}-\d{2}-\d{2}/.test(String(d))).map((d) => String(d).slice(0, 10)).sort(); if (!L.length && !(range && range.from)) return { step: 'day', points: [] };
    const from = range && range.from ? range.from : L[0]; const to = range && range.to ? range.to : L[L.length - 1]; const days = dayDiff(to, from) + 1; if (!(days >= 1)) return { step: 'day', points: [] };
    const step = days <= 31 ? 'day' : days <= 182 ? 'week' : 'month'; const pts = []; const at = new Map();
    const keyOf = (d) => (step === 'day' ? d : step === 'week' ? addDays(from, Math.floor(dayDiff(d, from) / 7) * 7) : d.slice(0, 7) + '-01');
    for (let d = from; d <= to; d = step === 'day' ? addDays(d, 1) : step === 'week' ? addDays(d, 7) : (() => { const y = Number(d.slice(0, 4)); const m = Number(d.slice(5, 7)); return (m === 12 ? y + 1 : y) + '-' + String(m === 12 ? 1 : m + 1).padStart(2, '0') + '-01'; })()) {
      const k = keyOf(d); if (!at.has(k)) { const p = { day: k, n: 0 }; at.set(k, p); pts.push(p); } if (pts.length > 400) break; }
    L.forEach((d) => { if (d < from || d > to) return; const p = at.get(keyOf(d)); if (p) p.n += 1; });
    return { step, points: pts };
  }
  /** The chart of a report: { kind: 'line', step, points } | { kind: 'bars', bars: [{ label, value }] }. perState(part, state) → its rows. */
  function chartOf(parts, range, perState) {
    const L = arr(parts).filter((p) => p && p.r); const states = arr(parts).reduce((n, p) => n + arr(p.states).length, 0);
    if (states > 1 && typeof perState === 'function') {
      const many = new Set(arr(parts).map((p) => p.element)).size > 1; const bars = [];
      arr(parts).forEach((p) => arr(p.states).forEach((st) => { const x = perState(p, st); if (!x || !x.r) return; const f = figure(x.r, range);
        bars.push({ label: (many ? String(x.label).split(' › ')[0] + ' — ' : '') + String(x.label).split(' › ').slice(-1)[0], value: f.value, unit: f.unit }); }));
      return { kind: 'bars', bars };
    }
    if (!L.length) return { kind: 'bars', bars: [] };
    const r = L[0].r; const idx = keepIdx(r, range);
    if (r.dates) return Object.assign({ kind: 'line' }, series(idx.map((i) => r.dates[i]), range));
    // one row of money columns (a sales state): a bar per column; else its most repeated text column
    if (idx.length === 1 && arr(r.sum).length > 1) return { kind: 'bars', bars: arr(r.sum).map((c) => ({ label: r.headers[c], value: round2(r.rows[idx[0]][c]) })) };
    const cols = RA().filterCols({ headers: r.headers, rows: idx.map((i) => r.rows[i]), sum: r.sum });
    if (!cols.length) return { kind: 'bars', bars: [{ label: r.title || 'النتايج', value: idx.length, unit: r.unit || '' }] };
    const col = cols[0].col; const by = new Map(); idx.forEach((i) => { const k = String(r.rows[i][col]); by.set(k, (by.get(k) || 0) + 1); });
    return { kind: 'bars', by: cols[0].label, bars: [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value })) };
  }

  // ---- the browser
  const U = () => w.IBUI; const K = () => w.IBKit; const Defs = () => w.IBReportDefs;
  const fmt = (d) => { const D = w.IbtekrDomain; return D && D.formatDateNumeric ? D.formatDateNumeric(d) : d; };
  const perText = (range) => (range && range.from && range.to ? fmt(range.from) + ' – ' + fmt(range.to) : 'كل الفترات');
  // the host page's own period: the reports page's tabs and the pages on its period, the dashboard's, the accounts' and the makers';
  // a page with no period filter has none (its reports take every day)
  const PERIOD_TARGET = [[/^reports:cs$/, null], [/^reports:/, 'reports'], [/^dashboard$/, 'dash'], [/^accounts(:|$)/, 'accounts'], [/^makers(:overview)?$/, 'per:makers-ov'], [/^makers:accounts$/, 'per:makers-acc'],
    [/^(products|marketing):/, 'reports']];
  function rangeFor(key) {
    const B = w.IBReportBlocks; const hit = PERIOD_TARGET.find(([re]) => re.test(String(key || ''))); if (!hit || !hit[1] || !B || !B.rangeOf) return null;
    try { const r = B.rangeOf(hit[1]); return r && r.from && r.to ? { from: r.from, to: r.to, preset: r.preset || 'custom' } : null; } catch (e) { return null; }
  }

  // the rows behind a report in a period: the pages' own rows at once, and the reads a part needs beyond them (the sales, the
  // customers before their page opened …) once per report and period — kept a minute, asked again after it
  const cache = new Map(); let gSrc = null; let gAt = 0; const TTL = 60000;
  const src = () => { const D = w.IBAgentDetails; if (!D || !D.gather) return {}; if (!gSrc || Date.now() - gAt > 1500) { gSrc = D.gather(); gAt = Date.now(); } return gSrc; };
  const hosts = new Map(); let redrawT = null;
  // the pages on the screen draw again (a page that is not shown draws itself when it opens — and the reports page drawn behind another
  // one says «ib:reports-data» each time, which would call it again and again); `only` = the hosts holding such a thing
  const shownHost = (hst) => !!(hst.root && hst.root.isConnected && hst.root.offsetParent !== null);
  const redrawSome = (only) => { clearTimeout(redrawT); redrawT = setTimeout(() => { hosts.forEach((hst, key) => {
    if (!hst.root || !hst.root.isConnected) { hosts.delete(key); return; }
    if (!shownHost(hst) || typeof hst.redraw !== 'function' || (only && !hst.root.querySelector(only))) return;
    try { hst.redraw(); } catch (e) { /* the page is gone */ } }); }, 40); };
  const redrawAll = () => redrawSome('');
  const redrawTabs = () => redrawSome('[data-rep^="tab:"]'); // a reports tab's rows landed: the pages showing one of its blocks
  function dataFor(def, range) {
    const A = w.IBAgentReady; const D = w.IBAgentDetails; const P0 = RA().partsOf(def.spec);
    const needs = !!(A && A.needsOf && P0.some((p) => p.states.some((st) => A.needsOf({ element: p.element, type: p.type, state: st }).length)));
    if (!needs || !D || !D.gatherFor) { const s = src(); return { parts: RA().rowsOf(def.spec, s), src: s, P0, loading: false }; }
    const k = def.id + '|' + JSON.stringify(def.spec) + '|' + (range ? range.from + '|' + range.to : '');
    let c = cache.get(k);
    if (c && !c.loading && Date.now() - c.at > TTL) { c = null; }
    if (!c) {
      const s0 = src(); const old = cache.get(k); c = { parts: old ? old.parts : RA().rowsOf(def.spec, s0), src: old ? old.src : s0, P0, loading: true, at: Date.now() }; cache.set(k, c);
      D.gatherFor(P0, range || null).then((s) => { c.parts = RA().rowsOf(def.spec, s); c.src = s; }).catch(() => { /* the pages' rows stay */ }).then(() => { c.loading = false; c.at = Date.now(); redrawAll(); });
      if (cache.size > 80) cache.delete(cache.keys().next().value);
    }
    return c;
  }
  const perStateOf = (data) => (p, st) => RA().rowsOf({ parts: [Object.assign({}, p, { states: [st] })] }, data.src)[0] || null;
  const specFor = (def, range) => Object.assign({ parts: RA().partsOf(def.spec), saved: true, title: def.name }, range && range.from && range.to ? { period: { preset: 'custom', from: range.from, to: range.to } } : {});
  const openResult = (def, range) => (def && RA() ? RA().result(specFor(def, range)) : null);
  function openById(id, range) {
    const D0 = Defs(); if (!D0) return null; const go = () => { const d = D0.get(id); if (d) return openResult(d, range); if (K() && K().toast) K().toast('التقرير ده مابقاش متاح ليك (اتمسح أو مابقاش متشارك معاك)', 'error'); return null; };
    if (D0.state() === 'ready') return go(); return D0.load().then(go);
  }

  // ---- the shapes
  const n0 = (v) => (K() && K().n0 ? K().n0(v) : String(v));
  const mark = (el, def, kind) => { el.setAttribute('data-rep', def.id); el.setAttribute('data-pn-id', 'rep:' + def.id); el.setAttribute('data-pn-label', def.name); el.setAttribute('data-pn-kind', kind); return el; };
  function tile(def, data, range) {
    const u = U(); const n = numberOf(data.parts, range);
    const el = u.KpiTile({ label: def.name, value: data.loading && !n.value ? '…' : n0(n.value), unit: n.unit, compare: 'off', note: (n.note ? n.note + ' · ' : '') + (data.parts.some((p) => p.r && (p.r.dates || p.r.ranged)) ? perText(range) : 'دلوقتي') });
    el.append(u.h('button', { type: 'button', class: 'kpi-more kpi-details', 'aria-label': 'تفاصيل ' + def.name, 'data-rep-open': def.id, onClick: (e) => { e.stopPropagation(); openResult(def, range); } }, 'التفاصيل', u.Icon('chevL', 'sm')));
    return mark(el, def, 'رقم');
  }
  // a line over time: an inline SVG on the system's own colours (no library), its points named for a screen reader
  function lineSvg(name, s) {
    const u = U(); const pts = s.points; const W = 600; const H = 170; const padX = 12; const padT = 14; const padB = 26; const max = Math.max(1, ...pts.map((p) => p.n));
    const x = (i) => (pts.length === 1 ? W / 2 : padX + (i * (W - 2 * padX)) / (pts.length - 1)); const y = (n) => padT + (1 - n / max) * (H - padT - padB);
    const line = pts.map((p, i) => x(i).toFixed(1) + ',' + y(p.n).toFixed(1)).join(' ');
    const lab = (d) => (s.step === 'month' ? d.slice(5, 7) + '/' + d.slice(0, 4) : d.slice(8, 10) + '/' + d.slice(5, 7));
    const top = pts.reduce((b, p) => (p.n > b.n ? p : b), pts[0]); const total = pts.reduce((t, p) => t + p.n, 0);
    const NS = 'http://www.w3.org/2000/svg'; const el = (tag, at, txt) => { const e = document.createElementNS(NS, tag); Object.keys(at || {}).forEach((k) => e.setAttribute(k, at[k])); if (txt != null) e.textContent = txt; return e; };
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'rep-line', role: 'img', preserveAspectRatio: 'none', 'aria-label': name + ' — ' + total + ' على ' + pts.length + ' ' + ({ day: 'يوم', week: 'أسبوع', month: 'شهر' }[s.step]) + '، أعلى قيمة ' + top.n + ' (' + lab(top.day) + ')' });
    svg.append(el('line', { x1: padX, x2: W - padX, y1: H - padB, y2: H - padB, class: 'rep-axis' }), el('line', { x1: padX, x2: W - padX, y1: padT, y2: padT, class: 'rep-grid' }));
    if (pts.length > 1) svg.append(el('polygon', { points: padX + ',' + (H - padB) + ' ' + line + ' ' + (W - padX) + ',' + (H - padB), class: 'rep-area' }), el('polyline', { points: line, class: 'rep-path' }));
    pts.forEach((p, i) => { if (pts.length <= 31 || p === top) svg.append(el('circle', { cx: x(i).toFixed(1), cy: y(p.n).toFixed(1), r: p === top ? 4 : 2.5, class: 'rep-dot' + (p === top ? ' top' : '') })); });
    const wrap = u.h('div', { class: 'rep-chart', 'data-rep-chart': 'line' }, svg,
      u.h('div', { class: 'rep-x t-small help', 'aria-hidden': 'true' }, u.h('span', { dir: 'ltr' }, lab(pts[0].day)), pts.length > 2 ? u.h('span', { dir: 'ltr' }, lab(pts[Math.floor(pts.length / 2)].day)) : null, pts.length > 1 ? u.h('span', { dir: 'ltr' }, lab(pts[pts.length - 1].day)) : null),
      u.h('p', { class: 't-small help rep-cap' }, 'الإجمالي ' + n0(total) + ' · أعلى ' + ({ day: 'يوم', week: 'أسبوع', month: 'شهر' }[s.step]) + ': ' + n0(top.n) + ' (' + lab(top.day) + ')'));
    return wrap;
  }
  function chart(def, data, range) {
    const u = U(); const c = chartOf(data.parts.map((p, i) => Object.assign({}, data.P0[i] || {}, p)), range, perStateOf(data)); let body = null; let sub = '';
    if (c.kind === 'line') { sub = { day: 'يوم بيوم', week: 'أسبوع بأسبوع', month: 'شهر بشهر' }[c.step] + ' · ' + perText(range); body = c.points.length && c.points.some((p) => p.n) ? lineSvg(def.name, c) : u.EmptyState('مفيش بيانات في الفترة دي', 'غيّر فترة الصفحة من فوق.'); }
    else { const max = Math.max(1, ...c.bars.map((b) => Math.abs(Number(b.value) || 0))); sub = (c.by ? 'حسب ' + c.by + ' · ' : '') + (data.parts.some((p) => p.r && (p.r.dates || p.r.ranged)) ? perText(range) : 'دلوقتي');
      body = c.bars.length ? u.h('div', { class: 'bars', 'data-rep-chart': 'bars' }, c.bars.map((b, i) => u.BarRow({ tone: i === 0 ? 'brand' : i < 3 ? 'gold' : 'neutral', label: b.label, value: n0(b.value), pct: Math.abs(Number(b.value) || 0) / max }))) : u.EmptyState('مفيش بيانات', 'مفيش صفوف تقدر تشوفها هنا دلوقتي.'); }
    const el = u.ChartCard({ title: def.name, subtitle: sub, body, footnote: u.h('button', { type: 'button', class: 'link-btn', 'data-rep-open': def.id, onClick: () => openResult(def, range) }, 'افتح التقرير كامل') });
    return mark(el, def, 'رسم');
  }
  const TABLE_MAX = 50;
  function table(def, data, range) {
    const u = U(); const k = K(); const L = data.parts.filter((p) => p.r); const st = (table.at = table.at || {}); const at = Math.min(st[def.id] || 0, Math.max(0, L.length - 1)); const x = L[at] || null;
    const open = u.Button({ size: 'sm', icon: 'expand', label: 'افتح التقرير', attrs: { 'data-rep-open': def.id }, onClick: () => openResult(def, range) });
    let body;
    if (!x) body = u.EmptyState(data.loading ? 'بنحمّل بيانات التقرير…' : 'مفيش بيانات', data.loading ? '' : 'مفيش صفوف تقدر تشوفها هنا دلوقتي — ممكن الصفحة لسه بتتحمّل أو مش من صلاحياتك.');
    else {
      const r = x.r; const idx = keepIdx(r, range); const sums = RA().totals(r, idx); const cell = (c) => (typeof c === 'number' ? n0(c) : String(c));
      const rows = idx.slice(0, TABLE_MAX).map((i) => r.rows[i].map((c, col) => (col === 0 && r.tot && r.tot[i] === false ? u.h('span', { 'data-ft-skip': true }, cell(c)) : cell(c))));
      body = u.h('div', null,
        L.length > 1 ? u.h('div', { class: 'chips', role: 'group', 'aria-label': 'العنصر', style: 'margin:0 0 10px' }, L.map((p, i) => u.h('button', { type: 'button', class: 'chip' + (i === at ? ' on' : ''), 'aria-pressed': String(i === at), 'data-rep-part': String(i),
          onClick: () => { st[def.id] = i; redrawAll(); } }, String(p.label).split(' › ').slice(0, 2).join(' › ') + ' (' + p.r.rows.length + ')'))) : null,
        idx.length ? u.Table({ cls: 'rp-custom', headers: r.headers, rows, totalRow: sums.length ? r.headers.map((c, col) => { const t = sums.find((z) => z[0] === col); return t ? cell(t[1]) : col === 0 ? 'الإجمالي' : ''; }) : null })
          : u.EmptyState('مفيش صفوف في الفترة دي', r.dates ? 'غيّر فترة الصفحة من فوق.' : 'مفيش حاجة في الوضع ده دلوقتي.'),
        idx.length > TABLE_MAX ? u.h('p', { class: 't-small help', 'data-rep-more': '' }, 'أول ' + TABLE_MAX + ' صف من ' + n0(idx.length) + ' — «افتح التقرير» يعرضهم كلهم بالبحث والفلتر والمشاركة.') : null);
    }
    const el = k.TableSection({ title: def.name, sub: x ? x.label + (x.r.dates || x.r.ranged ? ' · ' + perText(range) : ' · دلوقتي') : '', actions: [open], body, cls: 'rep-table' });
    return mark(el, def, 'جدول');
  }
  const DRAW = { number: tile, chart, table };
  // a report the member hid for himself: a light stand-in, so «تخصيص التقارير» still lists it (and brings it back) and nothing is read for it
  const standIn = (def) => { const u = U(); const el = u.h('div', { class: def.shape === 'number' ? 'card kpi' : 'card', hidden: true }); return mark(el, def, SHAPE_KIND[def.shape] || 'جدول'); };

  /** What shows in a page: the reports whose home it is (the member's, the company's, his roles') and what he put there himself. */
  function itemsFor(key) {
    const D0 = Defs(); if (!D0) return []; const out = []; const seen = new Set();
    D0.mine().filter((d) => d.home === key).forEach((d) => { seen.add(d.id); out.push({ ref: 'rep:' + d.id, def: d }); });
    D0.placed(key).forEach((ref) => {
      if (ref.indexOf('rep:') === 0) { const d = D0.get(ref.slice(4)); if (d && !seen.has(d.id)) { seen.add(d.id); out.push({ ref, def: d, placed: true }); } }
      else { const m = /^tab:([a-z]+):(.+)$/.exec(ref); if (m) out.push({ ref, tab: m[1], block: m[2], placed: true }); }
    });
    return out;
  }
  const hiddenOf = (key, o) => (o && Array.isArray(o.hidden) ? o.hidden : K() && K().panelHidden ? K().panelHidden(key) : []);
  function mount(key, root0, o) {
    const u = U(); const k = K(); if (!root0 || !u || !k || !w.IBReportDefs || !RA()) return;
    const opt = o || {}; const prev = hosts.get(key); hosts.set(key, { root: root0, at: Date.now(), redraw: opt.redraw || (prev && prev.redraw) || (() => { const P = w.IBPages; if (P && P.current && P.render) P.render(P.current); }) });
    root0.querySelectorAll('[data-rep], [data-rep-zone]').forEach((n) => n.remove()); // drawn again from the start (a page calls this after each render)
    if (!Defs().ensure()) return; // loading: ib:reports draws the page again
    const list = itemsFor(key); if (!list.length) return;
    const range = opt.range !== undefined ? opt.range : rangeFor(key); const hidden = hiddenOf(key, opt);
    const direct = (cls) => [...root0.children].find((c) => c.classList.contains(cls) && !c.hasAttribute('data-rep-zone')) || null;
    const tail = () => [...root0.children].find((c) => c.classList.contains('source') || c.classList.contains('src-note')) || null;
    let cards = direct('cards'); let charts = direct('charts');
    const zone = (cls, before) => { const z = u.h('div', { class: cls, 'data-rep-zone': '' }); if (before) root0.insertBefore(z, before); else if (tail()) root0.insertBefore(z, tail()); else root0.append(z); return z; };
    const put = (el, kind) => {
      if (kind === 'رقم') { cards = cards || zone('cards', root0.firstElementChild && !root0.firstElementChild.classList.contains('toolbar') ? root0.firstElementChild : null); cards.append(el); }
      else if (kind === 'رسم') { charts = charts || zone('charts', null); charts.append(el); }
      else if (tail()) root0.insertBefore(el, tail()); else root0.append(el);
    };
    const T = w.IBReportTabs; const blocks = new Map();
    list.forEach((it) => {
      if (it.def) { const def = it.def; const kind = SHAPE_KIND[def.shape] || 'جدول';
        if (hidden.includes('rep:' + def.id)) { put(standIn(def), kind); return; }
        let el; try { el = (DRAW[def.shape] || table)(def, dataFor(def, range), range); } catch (e) { el = mark(u.h('div', { class: 'card' }, u.InlineNote({ kind: 'error', children: 'التقرير «' + def.name + '» مقدرناش نحسبه — افتح «تخصيص التقارير» وعدّله.' })), def, kind); }
        if (it.placed) el.setAttribute('data-rep-placed', it.ref); put(el, kind); return; }
      // a block of a reports tab put here («إضافة تقرير موجود»): the tab's own block, computed by the tab's own view for this page's period
      if (!T || !T.blocks) return;
      if (!blocks.has(it.tab)) { let L = []; try { L = hidden.includes(it.ref) ? [] : T.blocks(it.tab, range); } catch (e) { L = []; } blocks.set(it.tab, L); }
      const b = blocks.get(it.tab).find((x) => x.id === it.block); const label = (b && b.label) || it.block.replace(/^(رقم|رسم|جدول) · /, '');
      const el = b ? b.el : u.h('div', { class: 'card', hidden: hidden.includes(it.ref) || null });
      if (!b && !hidden.includes(it.ref)) el.append(u.InlineNote({ children: 'التقرير «' + label + '» مش متاح دلوقتي (بيتحمّل، أو مش من صلاحياتك).' }));
      el.setAttribute('data-rep', it.ref); el.setAttribute('data-pn-id', it.ref); el.setAttribute('data-pn-label', label); el.setAttribute('data-pn-kind', (b && b.kind) || 'جدول'); el.setAttribute('data-rep-placed', it.ref);
      put(el, (b && b.kind) || 'جدول');
    });
  }
  // the rows behind a report changed (an order, a move, a conversation …): a page that shows reports and did not draw itself again for
  // that change is drawn again — its reports are of every element, not only its own
  const DATA_EVENTS = ['ib:orders', 'ib:orders-ready', 'ib:accounts', 'ib:cs', 'ib:tickets', 'ib:hr', 'ib:inventory', 'ib:products', 'ib:vendors'];
  let dataT = null;
  const onData = () => { const at = Date.now(); gSrc = null; clearTimeout(dataT);
    dataT = setTimeout(() => { hosts.forEach((hst, key) => {
      if (!hst.root || !hst.root.isConnected) { hosts.delete(key); return; }
      if (hst.at >= at || hst.root.offsetParent === null || !hst.root.querySelector('[data-rep]:not([hidden])')) return; // drawn since, not on the screen, or no report in it
      try { hst.redraw(); } catch (e) { /* the page is gone */ } }); }, 600); };
  try { if (w.document && w.document.addEventListener) { w.document.addEventListener('ib:reports', redrawAll); w.document.addEventListener('ib:reports-data', redrawTabs); DATA_EVENTS.forEach((ev) => w.document.addEventListener(ev, onData)); } } catch (e) { /* no document (a test) */ }

  // ---- «+ تقرير مخصص» / «تعديل تقرير»: from the form, or from the words («من المساعد»)
  // «الأوردرات الرئيسية — متأخر» (the element and its state: two said «متأخر وقابل للتأخير», more «متأخر و2 غيره»; a second element
  // «+ عنصر تاني») — until the member types a name of his own
  const autoName = (f) => { const p = arr(f.parts)[0]; if (!p || !p.element) return ''; const l = RA().partLabel(p).split(' › '); const sts = (l[2] || '').split('، ').filter(Boolean);
    // «العملاء» (his drawing, 2 Dec): the first data type picked names it («العملاء — القنوات: فيسبوك»)
    // …and a typed number names it the same way («الأوردرات الرئيسية — القيم: أكبر من 1,000 ج.م» — IBAgentReady.numType)
    // …and «المنتجات › التفاصيل» too («المنتجات — التفاصيل: السعر من 1,000 لحد 3,000 ج.م · الألوان: بيج» — IBAgentReady.detType, Safwat 5 Dec)
    const CF = w.IBCustomerFilters; const A0 = w.IBAgentReady; const nt = A0 && A0.numType ? A0.numType(p.element, p.type) : null;
    const dt = !nt && A0 && A0.detType ? A0.detType(p.element, p.type) : null;
    const said = p.element === 'customers' && CF && CF.partSpec && p.type && p.type !== 'list' ? CF.describe(CF.fromParts([CF.partSpec(p)]))[0] || '' : (nt || dt) && l[2] ? l[1] + ': ' + l[2] : '';
    const states = sts.length === 1 ? sts[0] : sts.length === 2 ? sts[0] + ' و' + sts[1] : sts.length ? sts[0] + ' و' + (sts.length - 1) + ' غيره' : '';
    const more = arr(f.parts).length - 1;
    return (l[0] + (said ? ' — ' + said : states && !(p.element === 'customers') ? ' — ' + states : '') + (more === 1 ? ' + عنصر تاني' : more > 1 ? ' + ' + more + ' عناصر' : '')).slice(0, 80); };
  function openForm(o) {
    const u = U(); const k = K(); const D0 = Defs(); const S = w.IBReportSend; const ST = w.IBSendTime; if (!u || !k || !D0 || !RA() || !RA().ready()) return null;
    const opt = o || {}; const def = opt.def || null; const { h, Button } = u;
    const sc = D0.scopes(); const scVal = (d) => (!d ? (sc.find((x) => x.value === 'me') || sc[0]).value : d.scope === 'role' ? 'role:' + d.roleId : d.scope);
    const f = RA().formState(def ? def.spec : opt.pre || { parts: [] });
    const st = { name: def ? def.name : '', named: !!def, shape: def ? def.shape : 'table', scope: scVal(def), smart: !!(def && def.send), mode: opt.mode || 'form', words: '', err: '', busy: false,
      send: Object.assign({ at: '09:00', repeat: 'daily', days: [], period: 'yesterday' }, def && def.send ? def.send : {}), tdraft: {}, atErr: null };
    if (def && !sc.some((x) => x.value === st.scope)) sc.unshift({ value: st.scope, label: D0.scopeLabel(def) }); // an edit keeps what it had
    // another member's report (the admin's edit): «ليا بس» stays its maker's — said by his name, as the lists say it
    const others = !!def && !!D0.own && !D0.own(def);
    if (others) { const i = sc.findIndex((x) => x.value === 'me'); if (i >= 0) sc[i] = { value: 'me', label: D0.scopeLabel(Object.assign({}, def, { scope: 'me' })) }; }
    let m = null; const box = h('div', { class: 'rep-form', 'data-rep-form': '' });
    const seg = (name, items, cur, pick, attr) => h('div', { class: 'st-seg', role: 'radiogroup', 'aria-label': name }, items.map(([v, l]) => h('button', { type: 'button', role: 'radio', class: 'st-opt' + (cur === v ? ' on' : ''), 'aria-checked': String(cur === v), [attr]: v, onClick: () => pick(v) }, l)));
    const build = () => { const pre = RA().preOf(st.words); const got = RA().formState(pre); if (!arr(pre.parts).length || !got.parts[0].element) { st.err = 'مافهمتش التقرير من الكلام ده — اكتب العنصر (أوردرات، مبتكرين، عملاء، مبيعات …) واللي عايزه منه، أو املاه من الفورم.'; draw(); return; }
      f.parts = got.parts; st.mode = 'form'; st.err = ''; st.built = true; draw(); };
    const draw = () => {
      if (!st.named && st.mode === 'form') st.name = autoName(f);
      const head = def ? null : h('div', { class: 'rep-mode' }, seg('طريقة عمل التقرير', [['form', 'من فورم'], ['words', 'من المساعد']], st.mode, (v) => { st.mode = v; st.err = ''; draw(); }, 'data-rep-mode'));
      if (st.mode === 'words') {
        const ta = h('textarea', { id: 'rep-words', class: 'input', rows: '3', placeholder: 'مثلاً: العملاء اللي اشتروا أكتر من 5000 من واتساب — أو: الأوردرات المتأخرة — أو: مبيعات مكتمل ومرتجع', 'aria-label': 'اكتب التقرير اللي عايزه' }); ta.value = st.words;
        ta.addEventListener('input', () => { st.words = ta.value; });
        box.replaceChildren(...[head, h('label', { class: 'field' }, h('span', { class: 'flabel' }, 'اكتب التقرير اللي عايزه'), ta, h('span', { class: 'help' }, 'المساعد بيبنيه من كلامك (من غير موديل خارجي) — وانت تراجعه وتوافق قبل ما يتحفظ.')),
          st.err ? u.InlineNote({ kind: 'error', children: st.err }) : null].filter(Boolean));
        if (m) m.setFooter(Button({ type: 'primary', icon: 'sparkle', label: 'ابنيه', attrs: { 'data-rep-build': '' }, onClick: build }), Button({ label: 'إلغاء', onClick: () => m.close() }));
        return;
      }
      const name = h('input', { id: 'rep-name', class: 'input', type: 'text', maxlength: '80', value: st.name, placeholder: 'اسم التقرير', 'aria-label': 'اسم التقرير' }); name.addEventListener('input', () => { st.name = name.value; st.named = true; });
      const days = !st.smart || st.send.repeat === 'daily' ? null : h('div', { class: 'chips rep-days', role: 'group', 'aria-label': st.send.repeat === 'weekly' ? 'أيام الأسبوع' : 'أيام الشهر' },
        (st.send.repeat === 'weekly' ? S.WEEK : Array.from({ length: S.MONTH_MAX }, (x, i) => [i + 1, String(i + 1)])).map(([v, l]) => { const on = arr(st.send.days).includes(v);
          return h('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-rep-day': String(v), onClick: () => { st.send.days = on ? st.send.days.filter((x) => x !== v) : arr(st.send.days).concat([v]); draw(); } }, l); }));
      const sendBox = !st.smart || !S || !ST ? null : h('div', { class: 'rep-send', 'data-rep-send': '' },
        ST.field({ id: 'rep-at', label: 'ساعة الإرسال', value: { instant: false, at: st.send.at }, draft: st.tdraft, instant: false, note: 'التقرير بميعاد ثابت — بيتبعت «في ميعاد» بس.', touched: !!st.atErr,
          onChange: (v) => { st.atErr = v.error; if (v.at) st.send.at = v.at; } }),
        h('div', { class: 'row cols2' },
          u.Select({ id: 'rep-repeat', label: 'التكرار', options: S.REPEATS.map(([v, l]) => ({ value: v, label: l })), value: st.send.repeat, search: false, onChange: (v) => { st.send.repeat = v; st.send.days = []; draw(); } }),
          u.Select({ id: 'rep-period', label: 'فترة التقرير', options: S.PERIODS.map(([v, l]) => ({ value: v, label: l })), value: st.send.period, search: false, onChange: (v) => { st.send.period = v; } })),
        days ? h('div', { class: 'field' }, h('span', { class: 'flabel' }, st.send.repeat === 'weekly' ? 'أنهي أيام في الأسبوع' : 'أنهي أيام في الشهر'), days) : null,
        h('p', { class: 't-small help', style: 'margin:0' }, 'بيوصل في الجرس للي التقرير متشارك معاهم، وبيتحسب عن الفترة دي يوم ما يتبعت.'));
      box.replaceChildren(...[head, st.built ? u.InlineNote({ kind: 'success', children: 'المساعد بنى التقرير من كلامك — راجعه تحت وعدّل اللي عايزه، وبعدين «حفظ».' }) : null,
        h('label', { class: 'field' }, h('span', { class: 'flabel' }, 'اسم التقرير'), name),
        RA().fields(f, draw, { period: false, intro: false, onPick: () => { if (!st.named) { st.name = autoName(f); const n = box.querySelector('#rep-name'); if (n) n.value = st.name; } } }),
        h('div', { class: 'row cols2 rep-how' },
          h('div', { class: 'field' }, h('span', { class: 'flabel', id: 'rep-shape-l' }, 'الشكل'), seg('الشكل', SHAPES, st.shape, (v) => { st.shape = v; draw(); }, 'data-rep-shape'),
            h('span', { class: 'help' }, st.shape === 'number' ? 'كارت رقم عادي — بيتحسب ضمن حد الـ 8 كروت.' : st.shape === 'chart' ? 'أعمدة، أو خط لما التقرير بيعرض تغيّر مع الوقت.' : 'جدول بالصفوف وإجمالي أعمدة الفلوس.')),
          u.Select({ id: 'rep-scope', label: 'مين يشوفه', options: sc, value: st.scope, search: false, onChange: (v) => { st.scope = v; }, help: sc.length === 1 ? 'التقرير ليك انت بس.'
            : others ? 'ده تقرير ' + (def.ownerName || 'عضو تاني') + ': لو شاركته أوسع من اللي يقدر يشاركه هو، تعديله ومسحه بيبقوا عندك انت (الأدمن) بس.'
              : 'اللي متشارك معاهم يقدروا يخفوه من عندهم بس — التعديل والمسح ليك وللأدمن.' })),
        h('p', { class: 't-small help rep-period-note' }, 'مفيش فترة للتقرير: هو مربوط بفلتر الفترة بتاع الصفحة اللي ظاهر فيها.'),
        k.Switch({ id: 'rep-smart', label: 'ابعته كمان في ميعاد (تقرير ذكي)', help: 'نفس التقرير بيتبعت في الجرس في ميعاده، بفترته.', checked: st.smart, onChange: (v) => { st.smart = v; draw(); } }),
        sendBox, st.err ? u.InlineNote({ kind: 'error', children: st.err }) : null].filter(Boolean));
      if (m) m.setFooter(...[Button({ type: 'primary', label: def ? 'حفظ التعديل' : 'حفظ التقرير', attrs: { 'data-rep-save': '' }, onClick: save }), Button({ label: 'إلغاء', onClick: () => m.close() }),
        def && def.canEdit ? h('span', { class: 'rp-del' }, Button({ type: 'text', label: 'مسح التقرير', attrs: { 'data-rep-delete': '' }, onClick: () => removeAsk(def, () => { m.close(); if (opt.onSaved) opt.onSaved(null); }) })) : null].filter(Boolean));
    };
    const save = async () => {
      if (st.busy) return; st.err = RA().check(f);
      const name = String(st.name || '').trim() || autoName(f);
      if (!st.err && (!name || name.length > 80 || /[<>]/.test(name))) st.err = D0.MESSAGES.name;
      let send = null;
      if (!st.err && st.smart) { if (st.atErr) st.err = st.atErr; else { send = S.clean(st.send); if (!send) st.err = S.error(st.send) || D0.MESSAGES.send; } }
      if (st.err) { draw(); return; }
      const spec = RA().specOf(f); delete spec.period; const role = /^role:/.test(st.scope) ? st.scope.slice(5) : null;
      st.busy = true;
      const r = await D0.save({ id: def ? def.id : undefined, name, spec, shape: st.shape, scope: role ? 'role' : st.scope, roleId: role, home: homeOf(spec), send });
      st.busy = false;
      if (!r.ok) { st.err = r.message || D0.MESSAGES.server; draw(); return; }
      // made from another page's popup: it shows in its element's tab for everyone, and here too for whoever made it
      if (!def && opt.key && opt.key !== homeOf(spec)) D0.place(opt.key, 'rep:' + r.id);
      m.close(); if (k.toast) k.toast(def ? 'اتحفظ تعديل التقرير' : 'اتحفظ التقرير — هتلاقيه في ' + whereOf(homeOf(spec)), 'success');
      if (opt.onSaved) opt.onSaved(r.id); redrawAll();
    };
    draw();
    m = u.Modal({ title: def ? 'تعديل تقرير — ' + def.name : 'تقرير مخصص', body: [box], footer: [] });
    if (m && m.el) { m.el.classList.add('wide'); m.el.setAttribute('data-rep-modal', ''); }
    draw();
    return m;
  }
  const whereOf = (home) => { const T = w.IBReportTabs; const t = tabOf(home); const hit = T && T.list ? T.list().find((x) => x.id === t) : null; return hit ? '«التقارير › ' + hit.label + '»' : 'صفحة التقارير'; };
  function removeAsk(def, done) {
    const u = U(); const k = K(); if (!u) return; let m = null;
    const go = async () => { const r = await Defs().remove(def.id); if (!r.ok) { if (k.toast) k.toast(r.message || 'معرفناش نمسحه', 'error'); return; } m.close(); if (k.toast) k.toast('اتمسح التقرير', 'success'); if (done) done(); redrawAll(); };
    m = u.Modal({ title: 'مسح التقرير «' + def.name + '»؟', body: [u.h('p', { style: 'margin:0' }, def.scope === 'me' ? 'هيتمسح من عندك.' : 'هيتمسح عند كل اللي متشارك معاهم (' + Defs().scopeLabel(def) + ').'), def.send ? u.h('p', { class: 't-small help', style: 'margin:8px 0 0' }, 'ومش هيتبعت تاني في ميعاده.') : null],
      footer: [u.Button({ type: 'danger', label: 'امسح التقرير', attrs: { 'data-rep-delete-yes': '' }, onClick: go }), u.Button({ label: 'إلغاء', onClick: () => m.close() })] });
  }

  // ---- «إضافة تقرير موجود»: a saved report from another page, or a block of a reports tab, put here (for this member)
  function pickExisting(key, done) {
    const u = U(); const k = K(); const D0 = Defs(); if (!u || !D0) return null; const { h } = u; const T = w.IBReportTabs; let m = null; let q = '';
    const here = new Set(itemsFor(key).map((x) => x.ref));
    const saved = () => D0.all().filter((d) => !here.has('rep:' + d.id)).map((d) => ({ ref: 'rep:' + d.id, label: d.name, kind: SHAPE_KIND[d.shape], from: 'تقرير محفوظ · ' + whereOf(d.home).replace(/[«»]/g, '') + ' · ' + D0.scopeLabel(d) }));
    const range = rangeFor(key); const cur = tabOf(key);
    const built = () => { const out = []; if (!T || !T.list || !T.blocks) return out;
      T.list().filter((t) => t.id !== cur).forEach((t) => { let L = []; try { L = T.blocks(t.id, range); } catch (e) { L = []; } L.forEach((b) => { const ref = 'tab:' + t.id + ':' + b.id; if (!here.has(ref) && ref.length <= 170) out.push({ ref, label: b.label, kind: b.kind, from: t.label }); }); });
      return out; };
    const all = saved().concat(built()); const box = h('div', { class: 'rep-pick', 'data-rep-pick': '' });
    const fold = (s) => (k.foldAr ? k.foldAr(s) : String(s).toLowerCase());
    const draw = () => { const L = all.filter((x) => !q || fold(x.label + ' ' + x.from).includes(fold(q)));
      box.replaceChildren(h('label', { class: 'input rep-pick-q' }, u.Icon('search', 'sm'), (() => { const i = h('input', { type: 'search', placeholder: 'دوّر على تقرير…', 'aria-label': 'دوّر على تقرير', value: q, 'data-rep-pick-q': '' }); i.addEventListener('input', () => { q = i.value; const pos = i.selectionStart; draw(); const n = box.querySelector('[data-rep-pick-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* */ } } }); return i; })()),
        L.length ? h('div', { class: 'rep-pick-list', role: 'list' }, L.slice(0, 120).map((x) => h('button', { type: 'button', class: 'rep-pick-row', role: 'listitem', 'data-rep-pick-ref': x.ref,
          onClick: () => { D0.place(key, x.ref); m.close(); if (k.toast) k.toast('اتضاف «' + x.label + '» للصفحة', 'success'); if (done) done(); redrawAll(); } },
          h('span', { class: 'dc-l' }, h('b', null, x.label), h('small', { class: 't-small help' }, x.kind + ' · ' + x.from)), u.Icon('plus', 'sm'))))
          : u.EmptyState(all.length ? 'مفيش تقرير بالاسم ده' : 'مفيش تقارير تتضاف', all.length ? 'جرّب كلمة تانية.' : 'كل التقارير المتاحة ليك موجودة هنا بالفعل — أو اعمل «+ تقرير مخصص».')); };
    draw();
    m = u.Modal({ title: 'إضافة تقرير موجود', body: [h('p', { class: 't-small help', style: 'margin:0 0 10px' }, 'اختار تقرير من صفحة تانية وحطه هنا — بيتحسب على فترة الصفحة دي، وبيظهر عندك انت بس.'), box], footer: [u.Button({ label: 'إلغاء', onClick: () => m.close() })] });
    if (m && m.el) m.el.setAttribute('data-rep-pick-modal', '');
    return m;
  }
  /** The customization popup's own two buttons [#19] — ctx.close() closes it, ctx.done() draws the page again. */
  function panelExtras(key, ctx) {
    const u = U(); const c = ctx || {}; if (!u || !Defs() || !RA()) return null;
    const after = () => { if (c.done) c.done(); if (c.reopen) c.reopen(); };
    return u.h('div', { class: 'rep-extras', 'data-rep-extras': '' },
      u.Button({ size: 'sm', type: 'brand', icon: 'plus', label: 'تقرير مخصص', attrs: { 'data-rep-new': '' }, onClick: () => { if (c.close) c.close(); openForm({ key, onSaved: after }); } }),
      u.Button({ size: 'sm', icon: 'plus', label: 'إضافة تقرير موجود', attrs: { 'data-rep-existing': '' }, onClick: () => { if (c.close) c.close(); pickExisting(key, after); } }));
  }
  /** A report row's own actions in the customization list: edit (the admin, and its maker while he may give its «مين يشوفه» — 0205;
   *  his own report shared beyond that says so in the button's place), and off this page for what he put here. */
  function rowActions(key, id, ctx) {
    const u = U(); const D0 = Defs(); const c = ctx || {}; if (!u || !D0) return null; const out = [];
    const after = () => { if (c.done) c.done(); if (c.reopen) c.reopen(); };
    if (String(id).indexOf('rep:') === 0) { const d = D0.get(String(id).slice(4));
      if (d && d.canEdit) out.push(u.Button({ size: 'sm', type: 'text', icon: 'edit', label: 'تعديل', attrs: { 'data-rep-edit': d.id }, onClick: () => { if (c.close) c.close(); openForm({ key, def: d, onSaved: after }); } }));
      else if (d && D0.beyond && D0.beyond(d)) out.push(u.h('small', { class: 't-small help rep-held', 'data-rep-held': d.id, title: heldWhy(d) }, 'تعديله عند الأدمن')); }
    if (D0.placed(key).includes(String(id))) out.push(u.Button({ size: 'sm', type: 'text', label: 'شيله من الصفحة', attrs: { 'data-rep-unplace': String(id) }, onClick: () => { D0.unplace(key, String(id)); if (c.close) c.close(); after(); } }));
    return out.length ? u.h('span', { class: 'rep-row-acts' }, out) : null;
  }
  // his own report, shared beyond what he may give (the admin shared it wider, or he manages that team no more — 0205)
  const heldWhy = (d) => 'التقرير ده متشارك مع «' + Defs().scopeLabel(d) + '» — أوسع من اللي تقدر تشاركه، فتعديله ومسحه عند الأدمن.';
  // ---- a saved report opened from a list (the settings, «إجراءات ذكية»): a smart one on its own days counted from today, a custom
  // one on every day — the popup's own period filter changes it
  const today = () => { const A = w.IBActivity; const iso = new Date().toISOString(); return A && A.cairoDay ? A.cairoDay(iso) : iso.slice(0, 10); };
  function sendRange(def) { const S = w.IBReportSend; const ST = w.IBSettings; if (!def || !def.send || !S || !S.range) return null; let ws = 6; try { ws = ST && ST.weekStart ? ST.weekStart() : 6; } catch (e) { ws = 6; } return S.range(def.send, today(), ws); }
  function openSaved(id) { const D0 = Defs(); if (!D0) return null; const go = () => openById(id, sendRange(D0.get(id)) || undefined); return D0.state() === 'ready' ? go() : D0.load().then(go); }
  /** What a saved report is, in a line: «ذكي — كل يوم الساعة 9:05 ص · عن أمس» or «مخصص — في «التقارير › الأوردرات»». */
  function kindLine(def) { const S = w.IBReportSend; const t = def && def.send && S && S.text ? S.text(def.send) : ''; return t ? 'ذكي — ' + t : 'مخصص — في ' + whereOf(def.home); }
  /** «التقارير المحفوظة» (الإعدادات › التنبيهات): every report the member reads — the admin everyone's, to manage them — with open,
   *  edit and delete (whoever may change it — the server's `can_edit`: the admin, and its maker while he may give its «مين يشوفه»),
   *  and «+ تقرير». */
  function settingsSection(redraw) {
    const u = U(); const k = K(); const D0 = Defs(); if (!u || !k || !k.Section || !D0 || !RA()) return null; const { h } = u;
    const after = () => { if (typeof redraw === 'function') redraw(); };
    const row = (d) => h('div', { class: 'rep-set-row', role: 'listitem', 'data-rep-set': d.id },
      h('span', { class: 'rep-set-ic' + (d.send ? ' smart' : '') }, u.Icon(d.send ? 'bell' : d.shape === 'table' ? 'sheet' : 'chart', 'sm')),
      h('div', { class: 'rep-set-t' }, h('b', null, d.name), h('small', { class: 't-small help', 'data-rep-set-kind': d.send ? 'smart' : 'custom' }, kindLine(d)),
        h('small', { class: 't-small help' }, (SHAPE_KIND[d.shape] || 'جدول') + ' · ' + D0.scopeLabel(d) + (d.mine || !d.ownerName ? '' : ' · بواسطة ' + d.ownerName))),
      h('span', { class: 'rep-set-acts' },
        u.Button({ size: 'sm', type: 'text', icon: 'eye', label: 'افتح', attrs: { 'data-rep-set-open': d.id }, onClick: () => openSaved(d.id) }),
        d.canEdit ? u.Button({ size: 'sm', type: 'text', icon: 'edit', label: 'تعديل', attrs: { 'data-rep-set-edit': d.id }, onClick: () => openForm({ def: d, onSaved: after }) }) : null,
        d.canEdit ? u.Button({ size: 'sm', type: 'text', icon: 'trash', label: 'مسح', attrs: { 'data-rep-set-del': d.id }, onClick: () => removeAsk(d, after) }) : null));
    let body;
    if (!D0.ensure()) body = [h('p', { class: 'nr-empty' }, 'بنحمّل التقارير…')];
    else {
      const L = D0.all().slice().sort((a, b) => ((a.send ? 0 : 1) - (b.send ? 0 : 1)) || String(a.name).localeCompare(String(b.name), 'ar'));
      body = [h('p', { class: 'nr-intro' }, u.Icon('chart', 'sm'), h('span', null, 'كل تقرير اتحفظ — من «تخصيص التقارير» في أي صفحة أو من أي مساعد بعد ما توافق عليه. «ذكي» بيتبعت للجرس في ميعاده، و«مخصص» بيظهر في صفحته على فترتها.')),
        L.length ? h('div', { class: 'rep-set', role: 'list', 'data-rep-set-list': '' }, L.map(row))
          : h('p', { class: 'nr-empty' }, u.Icon('chart', 'sm'), h('span', null, 'مفيش تقارير محفوظة — «+ تقرير» يضيف واحد، أو اطلبه من أي مساعد واحفظه.'))];
    }
    const sec = k.Section('التقارير المحفوظة', body, [u.Button({ type: 'primary', icon: 'plus', label: 'تقرير', attrs: { 'data-rep-set-add': '' }, onClick: () => openForm({ onSaved: after }) })], { th: false });
    if (sec && sec.setAttribute) sec.setAttribute('data-rep-settings', '');
    return sec;
  }
  const drop = () => { cache.clear(); gSrc = null; };
  return { SHAPES, SHAPE_KIND, ELEMENT_TAB, homeOf, tabOf, figure, numberOf, series, chartOf, rangeFor, mount, itemsFor, openForm, pickExisting, panelExtras, rowActions, openResult, openById, openSaved, sendRange, kindLine, settingsSection, removeAsk, redrawAll, drop };
});
