/* IBDetailsTools — a search, a filter and the columns in every «التفاصيل» popup (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-details-tools.md):
   «اي تفاصيل تقرير مختصر يبقا في البوباب فلتر و بحث و تحكم في ظهور الاعمدة».

   The details popup of a number card (IBUI.DetailsModal — block 10: every card of «التقارير المختصرة» and its own «التفاصيل») draws its
   table through mount(): above the table one row like the report popup's (IBReportAsk.result) —
   - «ابحث في التفاصيل»: any cell, Arabic letters folded (أ/إ/آ = ا · ة = ه · ى = ي);
   - «فلتر»: the kit's FilterMenu — a tab for each column whose values repeat (2–30 values, not a name a row, a date, a number or an amount),
     and a «من / لحد» tab for each number / amount column (Safwat 19 Dec «فلتر المبتكرين مش جايب غير النسبة» — the numbers had no filter);
   - «الأعمدة»: the system's own «أعمدة الجدول» (IBKit.customizeColumns — order / show / hide, the first column fixed) kept for the member
     per popup (user_prefs «table.cols», key «dt:‹the popup's title without its numbers›»);
   - «مسح الفلاتر» while a search or a pick is on.
   The rows left keep their click (the row's index is the page's own), the total row adds up the rows left (a column it can't add —
   a percent, a text — is left empty while filtered), and «مشاركة» takes the rows and the columns shown (shown()). Not a block. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IBDetailsTools = api;
})(typeof window !== 'undefined' ? window : null, function (w) {
  const FILTER_MAX = 30; // more different values than this is no filter (a list to search instead)
  const SKIP_COL = /تاريخ|يوم|اليوم|الرقم|رقم|آخر|التليفون|الموبايل|الإيميل/;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const fold = (s) => String(s == null ? '' : s).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();
  /** A cell as text (a node's own text — a link, a chip). */
  const textOf = (c) => (c == null ? '' : typeof c === 'string' || typeof c === 'number' ? String(c) : String(c.textContent || '')).replace(/\s+/g, ' ').trim();
  /** A cell as a number, or null («1,234.50» · «٣٠٠ ج.م» · «-5»); a percent is not a number to add. */
  const numOf = (c) => { if (typeof c === 'number') return Number.isFinite(c) ? c : null; const s = textOf(c); if (!s || /%/.test(s)) return null;
    const v = s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/ج\.م|جنيه|,|٬|\s/g, ''); return /^-?\d+(\.\d+)?$/.test(v) ? parseFloat(v) : null; };
  const isNum = (c) => typeof c === 'number' || numOf(c) !== null;
  /** The columns a pick list filters: values that repeat — 2 to 30 of them, fewer than the rows; not a date / a number / an amount column. */
  const NUM_SKIP = /تاريخ|يوم|اليوم|الرقم|رقم|التليفون|الموبايل|الإيميل/;
  /** The number / amount columns a «من / لحد» filters: a number in every row (a «—» row is left out of it) and two values at least. */
  function numCols(headers, rows) {
    const H = arr(headers); const R = arr(rows); if (R.length < 2) return [];
    return H.map((label, col) => ({ col, label: textOf(label), num: true })).filter(({ col, label }) => {
      if (!label || NUM_SKIP.test(label) || col === 0) return false;
      const vals = R.map((r) => arr(r)[col]).filter((c) => { const t = textOf(c); return t && t !== '—'; });
      return vals.length >= 2 && vals.every(isNum) && new Set(vals.map(numOf)).size >= 2;
    });
  }
  function filterCols(headers, rows) {
    const H = arr(headers); const R = arr(rows); if (R.length < 2) return [];
    return H.map((label, col) => ({ col, label: textOf(label) })).filter(({ col, label }) => {
      if (!label || SKIP_COL.test(label)) return false;
      const vals = R.map((r) => arr(r)[col]); if (vals.every(isNum)) return false;
      const set = new Set(vals.map(textOf).filter((v) => v && v !== '—'));
      return set.size >= 2 && set.size <= FILTER_MAX && set.size < vals.length;
    }).map(({ col, label }) => ({ col, label, options: [...new Set(R.map((r) => textOf(arr(r)[col])).filter((v) => v && v !== '—'))].sort((x, y) => x.localeCompare(y, 'ar')) }));
  }
  /** The rows' indexes a search (any cell) and the picks ({ col: [values] }) keep. */
  function keep(rows, view) {
    const v = view || {}; const q = fold(v.q || ''); const picks = v.picks || {}; const out = [];
    arr(rows).forEach((r, i) => {
      if (q && !arr(r).some((c) => fold(textOf(c)).includes(q))) return;
      for (const col of Object.keys(picks)) { const want = arr(picks[col]); if (!want.length) continue;
        if (v.nums && v.nums.has(String(col))) { const n = numOf(arr(r)[col]); const lo = want[0] === '' || want[0] == null ? null : Number(want[0]); const hi = want[1] === '' || want[1] == null ? null : Number(want[1]);
          if ((lo != null && Number.isFinite(lo)) || (hi != null && Number.isFinite(hi))) { if (n == null) return; if (lo != null && Number.isFinite(lo) && n < lo) return; if (hi != null && Number.isFinite(hi) && n > hi) return; }
          continue; }
        if (!want.includes(textOf(arr(r)[col]))) return; }
      out.push(i);
    });
    return out;
  }
  const fmtLike = (n, like) => { const s = textOf(like); const dec = /\.\d/.test(s) ? 2 : 0; return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
  /** The total row over the rows kept: the page's own when every row is kept; else each column the page added up (a number in its total
   *  and a number in every row) added again, its label (the first cell) as it was, and the rest empty. */
  function totalOf(total, rows, idx) {
    const T = arr(total); if (!T.length) return null; const R = arr(rows);
    if (idx.length === R.length) return T;
    return T.map((c, j) => { if (j === 0) return c; if (!isNum(c) || !idx.every((i) => isNum(arr(R[i])[j]))) return '';
      const n = idx.reduce((a, i) => a + numOf(arr(R[i])[j]), 0); return fmtLike(Math.round(n * 100) / 100, c); });
  }
  /** The member's columns key for a popup: its title without its numbers («المبتكرين النشطين — 33» → «dt:المبتكرين النشطين»). */
  const keyOf = (title) => 'dt:' + String(title || '').replace(/[\d٠-٩,.٬]+/g, '').replace(/[—–-]\s*$/g, '').replace(/\s+/g, ' ').trim();

  /** Draws the table with its tools. s = DetailsModal's normalized details ({ title, headers, rows, total }); o.table(idx, total) = the
   *  table element for those rows (the popup's own rows, their click and look). → { el, shown(), view } */
  function mount(s, o) {
    const U = w && w.IBUI; const K = w && w.IBKit; const h = U.h; const { Button, Icon } = U; const opt = o || {};
    const headers = arr(s.headers); const rows = arr(s.rows); const key = keyOf(opt.key || s.title); const name = String(opt.key || s.title || 'التفاصيل').replace(/[\d٠-٩,.٬]+/g, '').replace(/[—–-]\s*$/g, '').trim();
    const cols = filterCols(headers, rows).concat(numCols(headers, rows)).sort((a, b) => a.col - b.col); const view = { q: '', picks: {}, nums: new Set(cols.filter((c) => c.num).map((c) => String(c.col))) };
    const tblBox = h('div', { 'data-dt-tbl-box': '' }); const fBox = h('span', { 'data-dt-filter-box': '' }); const line = h('p', { class: 't-small help', 'data-dt-line': '', hidden: true });
    const picked = () => Object.keys(view.picks).filter((c) => arr(view.picks[c]).some((x) => x !== '' && x != null)).length;
    let clr = null; let idx = rows.map((r, i) => i);
    const tbl = () => tblBox.querySelector('table');
    const drawTable = () => {
      idx = keep(rows, view);
      if (idx.length) { tblBox.replaceChildren(opt.table(idx, totalOf(s.total, rows, idx))); const t = tbl(); if (t && K && K.applyColumnPrefs) K.applyColumnPrefs(key, t); }
      else tblBox.replaceChildren(h('p', { class: 't-small help', 'data-dt-empty': '' }, 'مفيش صفوف بالفلتر ده — غيّر البحث أو الفلتر أو امسحهم.'));
      line.hidden = idx.length === rows.length; line.textContent = idx.length + ' من ' + rows.length + (rows.length === 1 ? ' صف' : ' صفوف');
      if (clr) clr.hidden = !(picked() || view.q);
    };
    // Safwat 19 Dec («عايز الفلتر يشتغل زي بقيت الفلاتر»): the kit's own «فلتر» (IBKit.FilterMenu) — one button, the columns as tabs, ticks,
    // «مسح» and «اعرض N صف» — like every table's filter (was a row of drop-downs under the tools)
    const drawFilter = () => {
      if (!cols.length || !K || !K.FilterMenu) { fBox.replaceChildren(); return; }
      const fm = K.FilterMenu({ id: key, label: 'فلتر ' + name, groups: cols.map((c) => (c.num ? { key: String(c.col), label: c.label, span: true, labels: ['من', 'لحد'] } : { key: String(c.col), label: c.label, options: c.options.map((x) => [x, x]) })), value: view.picks,
        noun: 'صف', count: (d) => keep(rows, { q: view.q, picks: d, nums: view.nums }).length, onApply: (d) => { view.picks = d; drawFilter(); drawTable(); } });
      const b = fm.querySelector('[data-fm-btn]'); if (b) b.setAttribute('data-dt-filter', '');
      fBox.replaceChildren(fm);
    };
    const search = rows.length >= 2 ? h('label', { class: 'rq-search' }, Icon('search', 'sm'), h('input', { class: 'input', type: 'search', placeholder: 'ابحث في التفاصيل', 'aria-label': 'ابحث في ' + name, 'data-dt-q': '',
      onInput: (e) => { view.q = e.target.value; drawTable(); } })) : null;
    const colsBtn = headers.length > 1 && K && K.customizeColumns ? Button({ size: 'sm', icon: 'sliders', label: 'الأعمدة', attrs: { 'data-dt-cols': '', title: 'رتّب الأعمدة وأظهر أو اخفي اللي عايزه' },
      onClick: () => K.customizeColumns(key, name, tbl(), () => drawTable()) }) : null;
    clr = Button({ size: 'sm', type: 'text', label: 'مسح الفلاتر', attrs: { 'data-dt-clear': '' }, onClick: () => { view.q = ''; view.picks = {}; const q = el.querySelector('[data-dt-q]'); if (q) q.value = ''; drawFilter(); drawTable(); } });
    const tools = search || cols.length || colsBtn ? h('div', { class: 'rq-tools dt-tools', 'data-dt-tools': '' }, search, cols.length ? fBox : null, colsBtn, clr) : null;
    const el = h('div', { class: 'dt-tbl', 'data-dt': key }, tools, line, tblBox);
    drawFilter(); drawTable();
    /** What is shown now: the rows' indexes, the columns in their order on the screen (hidden ones out), the total over them. */
    const shown = () => { const t = tbl(); const ths = t ? [...t.querySelectorAll(':scope > thead > tr > th')] : [];
      const order = ths.filter((th) => !th.hidden).map((th) => Number(th.getAttribute('data-col'))).filter((n) => Number.isInteger(n) && n >= 0 && n < headers.length);
      return { idx: idx.slice(), cols: order.length ? order : headers.map((x, i) => i), total: totalOf(s.total, rows, idx) }; };
    return { el, shown, view };
  }
  return Object.freeze({ textOf, numOf, filterCols, numCols, keep, totalOf, keyOf, mount, FILTER_MAX });
});
