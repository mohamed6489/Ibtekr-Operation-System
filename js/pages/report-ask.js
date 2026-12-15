/* «املا التفاصيل من اللينك ده» — a report asked of any assistant (Safwat 28 Nov; docs/superpowers/plans/2026-11-28-ask-popups.md, phase A).
   Not a block. A message that asks for a report («تقرير» / «تقارير» — not the sales / expenses read-outs the system already says) gets a
   link; its popup picks, per element, the data type, one state or more and the items under it (the makers, the categories, the members,
   the expense kinds — none picked = all of them), «+ عنصر» for another; «ابعت» = the member's message and the assistant's «البيانات
   جاهزة في اللينك ده», whose popup lists the rows behind each element from the member's own pages under his own rights
   (IBAgentDetails.gather → IBAgentReady.rowsOfPart) with «مشاركة / تحميل» (IBShare). No model behind it, and nothing is kept.
     IBReportAsk.detect(text)          → a report is asked
     IBReportAsk.preOf(text)           → { parts } the element / state said in the words, or { parts: [] }
     IBReportAsk.summary(spec)         → the member's message line
     IBReportAsk.narrow(src, el, items)→ pure: the sources an element's picked items keep
     IBReportAsk.rowsOf(spec, src)     → pure: [{ label, r: { title, headers, rows } | null }]
     IBReportAsk.formState(pre) / check(f) / specOf(f) / fields(f, redraw) → the popup's part (the «إضافة طلب ذكي» popup uses it too)
     IBReportAsk.open({ pre, onSend }) / result(spec) → the popups (browser only) */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBReportAsk = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[؟?!.,،:;()«»"]/g, ' ').replace(/\s+/g, ' ').trim();
  const AR = () => w.IBAgentReady; const C = () => w.IBNotifCatalog;

  // the list under each element (his answer 2): none = the element has no list (the customers, the messages)
  const LIST_OF = { orders: 'makers', subs: 'makers', makers: 'makers', products: 'cats', team: 'members', tickets: 'members', accounts: 'kinds' };
  const LIST_NAME = { makers: 'المبتكرين', cats: 'الأقسام', members: 'أعضاء الفريق', kinds: 'أنواع المصروفات' };
  const ASK = /(^|\s)(ال)?(تقرير|تقارير|report|reports)(\s|$)/;
  const MONEY = /(مبيعات|مصروفات|مصاريف|sales|expenses|revenue)/; // the period's money read-outs stay the system's own (decision 1)
  const detect = (text) => { const t = norm(text); return !!t && ASK.test(t) && !MONEY.test(t); };

  const PRE_EL = [['subs', /(اوردر|اوردرات) فرعي|فرعيه|sub ?orders?/], ['orders', /اوردر|order/], ['makers', /مبتكر|maker|vendor/], ['products', /منتج|مخزون|ستوك|product|stock/],
    ['tickets', /طلبات الفريق|طلب/], ['team', /موظف|فريق|اجاز|سلف|team/], ['messages', /رسايل|رسائل|محادث|message/], ['accounts', /اشتراك|حساب/]];
  // Safwat 1 Dec [#2, #3] (dec1-requests 4.2 / 4.3): «العملاء» with the filters said in the words (IBCustomerFilters.fromText) and
  // «مبيعات» with the states said (none said = مكتمل) — asked before the others («عملاء عندهم أكتر من 3 أوردرات» is a customers' report)
  const SALES_SAID = [['completed', /مكتمل/], ['refunded', /مرتجع|استرجاع/], ['cancelled', /ملغي|ملغى|اتلغ/], ['failed', /فشل|فاشل/], ['on_hold', /معلق/], ['in_progress', /تحت التنفيذ|قيد التنفيذ|جاري التنفيذ/], ['placed', /اوردرات الفتره|كل الاوردرات/]];
  function preOf(text) {
    const t = norm(text);
    // «العملاء» (Safwat 2 Dec — his drawing): each filter said is its own part (نوع البيانات › الوضع); nothing said = «كل العملاء»
    if (/عملاء|عميل|customers?/.test(t) && !/رسايل|رسائل|محادث/.test(t)) { const F = w.IBCustomerFilters; return { parts: F && F.toParts ? F.toParts(F.fromText(text)) : [{ element: 'customers', type: 'list', states: ['all'], items: [] }] }; }
    if (/مبيعات|sales/.test(t)) { const st = SALES_SAID.filter(([, re]) => re.test(t)).map(([k]) => k); return { parts: [{ element: 'accounts', type: 'sales', states: st.length ? st : ['completed'], items: [] }] }; }
    const e = (PRE_EL.find(([, re]) => re.test(t)) || [])[0]; if (!e) return { parts: [] };
    // «القيم» said with its number (Safwat 2 Dec — «الأوردرات اللي قيمتها أكبر من 2000»): the value part with what was said
    if (e === 'orders' && /قيم|اجمالي|مبلغ/.test(t) && AR() && AR().numClean && AR().reportable('orders', 'value', 'gt')) {
      const raw = String(text == null ? '' : text).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي'); const NUM = '([\\d٠-٩۰-۹][\\d٠-٩۰-۹.,٬٫]*)';
      const said = (re) => { const m = new RegExp('(?:' + re + ')\\s*(?:من)?\\s*' + NUM).exec(raw); return m ? AR().numClean(m[1].replace(/[.,٬٫]+$/, '')) || '' : ''; };
      const gt = said('اكبر|اكتر|اعلي|فوق'); const lt = said('اصغر|اقل|تحت');
      const states = [gt ? 'gt:' + gt : '', lt ? 'lt:' + lt : ''].filter(Boolean);
      if (states.length) return { parts: [{ element: 'orders', type: 'value', states, items: [] }] };
    }
    const st = /متاخر|late/.test(t) ? 'late' : /قابل/.test(t) ? 'risk' : '';
    const type = { orders: 'delay', subs: 'delay', makers: 'making' }[e] || '';
    const ok = st && type && AR() && AR().reportable(e, type, st);
    return { parts: [{ element: e, type: ok ? type : '', states: ok ? [st] : [], items: [] }] };
  }

  /** The sources an element's picked items keep — none picked = all of them. */
  function narrow(src, element, items) {
    const pick = arr(items).map(String); if (!pick.length || !LIST_OF[element]) return src;
    const has = new Set(pick); const s = Object.assign({}, src); const kind = LIST_OF[element];
    if (kind === 'makers') {
      s.makersPicked = has; // a sub-order line of another maker in the same order stays out
      s.orders = arr(src.orders).filter((o) => arr(o.vendors).some((v) => has.has(String(v))));
      s.lateVendors = arr(src.lateVendors).filter((v) => has.has(String(v.vendor)));
      s.returns = arr(src.returns).filter((r) => has.has(String(r.vendor)));
      s.withdrawals = arr(src.withdrawals).filter((x) => has.has(String((src.vendorName && src.vendorName(x.vendorId)) || '')));
      s.makers = arr(src.makers).filter((m) => has.has(String(m && m.name))); // 0178: «حالة المتابعة»
      // every data type (decision 4): the makers' moves, settlements, balances and stock lots of the picked makers only
      const vn = (id) => String((src.vendorName && src.vendorName(id)) || '');
      s.vendorMoves = arr(src.vendorMoves).filter((m) => has.has(String(m.vendor || vn(m.vendorId))));
      s.settlements = arr(src.settlements).filter((x) => has.has(vn(x.vendorId)));
      s.stock = arr(src.stock).filter((l) => has.has(String(l.vendor || '')));
    } else if (kind === 'members') {
      const nm = (code) => String((src.memberName && src.memberName(code)) || code || '');
      s.tickets = arr(src.tickets).filter((t) => has.has(String(t.assigneeMemberName || '')) || has.has(String((t.createdBy && t.createdBy.name) || '')));
      s.hrRequests = arr(src.hrRequests).filter((r) => has.has(nm(r.member)));
      s.overtime = arr(src.overtime).filter((o) => has.has(nm(o.member)));
      s.attendance = arr(src.attendance).filter((a) => has.has(nm(a.member))); // the team's states (Safwat 29 Nov)
      s.staff = arr(src.staff).filter((m) => has.has(String(m.name || '')));
    } else if (kind === 'cats') {
      s.products = arr(src.products).filter((p) => arr(p.cats).some((c) => pick.some((x) => c === x || c.indexOf(x + ' › ') === 0)));
    } else if (kind === 'kinds') {
      // the list names each kind as it shows (itemsOf — «المصاريف» for the kind «المصروفات», Safwat 2 Dec): a row matches by that name or its own
      const S = w.IBSettings; const shown = (k) => (S && S.statusLabel ? S.statusLabel('expense', k) || k : k);
      s.expenses = arr(src.expenses).filter((e) => has.has(String(e.category || '')) || has.has(String(shown(e.category || ''))));
    }
    return s;
  }

  // a customers' state says what was typed with it («أكبر من 1,000 ج.م», «خلال آخر 30 يومًا» — IBCustomerFilters.stateLabel)
  // …and a typed number of another element («القيم» of the main orders — IBAgentReady.numText): «أكبر من 2,000 ج.م»
  const numType = (p) => { const A0 = AR(); return p && A0 && A0.numType ? A0.numType(p.element, p.type) : null; };
  // …and «المنتجات › التفاصيل» (Safwat 5 Dec — 0221): a detail with the values picked under it («السعر من 1,000 لحد 3,000 ج.م»)
  const detType = (p) => { const A0 = AR(); return p && A0 && A0.detType ? A0.detType(p.element, p.type) : null; };
  const stateName = (p, st) => { const CF = w.IBCustomerFilters; if (p.element === 'customers' && CF && CF.stateLabel) return CF.stateLabel(p.type, st);
    const nt = numType(p); if (nt) return AR().numText(st, nt.unit); if (detType(p)) return AR().detText(st);
    const c = C(); const L = lists(); const x = c && c.stateOf ? c.stateOf(p.element, p.type, st, L) : null; return (x && x.label) || st; };
  const partLabel = (p) => { const c = C(); const e = c && c.el ? c.el(p.element) : null; const t = c && c.typeOf ? c.typeOf(p.element, p.type) : null;
    // the customers read as one part («كل العملاء» with the filters their parts make): «العملاء» alone when it is narrowed
    if (p.element === 'customers' && p.type === 'list') return ((e && e.label) || 'العملاء') + (p.filters && Object.keys(p.filters).length ? '' : ' › كل العملاء');
    // a typed number's part says its bounds together, with what is typed beside them in the form («أكبر من 1,000 ج.م وأصغر من 3,000 ج.م»)
    const nt = numType(p); const nj = nt ? AR().numJoin((p.vals ? numSpec(p) : p).states) : '';
    const dj = !nt && detType(p) ? AR().detJoin((p.vals ? detSpec(p) : p).states) : '';
    return [(e && e.label) || p.element, (t && t.label) || p.type, nj ? AR().numText(nj, nt.unit) : dj ? AR().detText(dj) : arr(p.states).map((x) => stateName(p, x)).join('، ')].join(' › '); };
  function lists() { const S = w.IBSettings; try { return S && S.notifLists ? S.notifLists() : {}; } catch (e) { return {}; } }
  // the report's period (Safwat 29 Nov — «ف بوب اب تفاصيل التقرير - يضيف الفترة - اللي هو الفلتر بتاع التاريخ»; decision 5): the system's
  // own presets (block 28 PRESETS) — a preset moves with the days (a kept smart action reads «هذا الشهر» as this month), a picked range stays
  const PER_NAME = { today: 'اليوم', yesterday: 'أمس', todayYesterday: 'اليوم وأمس', last7: 'آخر 7 أيام', last14: 'آخر 14 يومًا', last28: 'آخر 28 يومًا', last30: 'آخر 30 يومًا',
    thisWeek: 'هذا الأسبوع', lastWeek: 'الأسبوع الماضي', thisMonth: 'هذا الشهر', lastMonth: 'الشهر الماضي' };
  const cairoDay = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  /** { from, to } of a kept period — null = every day. */
  function periodRange(per, today) {
    if (!per || typeof per !== 'object' || per.preset === 'max') return null;
    if (per.preset && per.preset !== 'custom') { const D = w.IbtekrDomain; try { return D && D.presetRange ? Object.assign({ preset: per.preset }, D.presetRange(per.preset, today || cairoDay())) : null; } catch (e) { return null; } }
    return per.from && per.to ? { from: per.from, to: per.to, preset: 'custom' } : null;
  }
  const periodName = (per) => (!per || per.preset === 'max' ? 'كل الفترات' : PER_NAME[per.preset] || (per.from && per.to ? per.from + ' – ' + per.to : 'كل الفترات'));

  // a report kept on the first drawing's ids (a past chat's link — «البيانات جاهزة في اللينك ده»): the second drawing's (IBNotifCatalog.moved),
  // a state that moved to another type its own part
  function partsOf(spec) {
    const c = C(); const out = []; const CF = w.IBCustomerFilters; let cust = null;
    for (const p of arr(spec && spec.parts)) {
      // «العملاء» (Safwat 2 Dec — his drawing): each data type is its own part in the form, and the parts of one report narrow the same
      // customers together — they are read as one part, «كل العملاء» with the filters they make (IBCustomerFilters.fromParts)
      if (p && p.element === 'customers' && CF && CF.fromParts) { if (!cust) { cust = { element: 'customers', type: 'list', states: ['all'], items: [] }; out.push(cust); } continue; }
      for (const s0 of arr(p.states)) {
        const [e, t, s] = c && c.moved ? c.moved(p.element, p.type, s0) : [p.element, p.type, s0];
        const at = out.find((x) => x.element === e && x.type === t && x.items.join('|') === arr(p.items).join('|'));
        if (at) { if (!at.states.includes(s)) at.states.push(s); } else out.push({ element: e, type: t, states: [s], items: arr(p.items).slice() });
      }
    }
    if (cust) { const fl = CF.compact(CF.fromParts(arr(spec.parts))); if (Object.keys(fl).length) cust.filters = fl; }
    // a typed number's two bounds are read as one state: «أكبر من» and «أصغر من» of one part = between them (IBAgentReady.numJoin)
    out.forEach((p) => { if (numType(p)) { const j = AR().numJoin(p.states); if (j) p.states = [j]; } });
    // the details of one part are read together (AND): one state for all of them (IBAgentReady.detJoin)
    out.forEach((p) => { if (detType(p)) { const j = AR().detJoin(p.states); if (j) p.states = [j]; } });
    return out;
  }
  /** Each element's rows: its states' rows together (one row once), from the sources its items keep. */
  function rowsOf(spec, src) {
    const A = AR(); if (!A) return [];
    return partsOf(spec).map((p) => {
      let s2 = narrow(src || {}, p.element, p.items); let r = null; const seen = new Set(); const titles = [];
      if (p.filters) s2 = Object.assign({}, s2, { custFilters: p.filters }); // the customers' filters of this part (IBCustomerFilters)
      for (const st of arr(p.states)) {
        const x = A.rowsOfPart({ element: p.element, type: p.type, state: st }, s2); if (!x) continue;
        if (!r) r = { title: '', headers: x.headers, rows: [], dates: x.dates ? [] : null, sum: x.sum || null, tot: x.tot ? [] : null, ranged: !!x.ranged, unit: x.unit || '', main: x.main == null ? null : x.main };
        if (!titles.includes(x.title)) titles.push(x.title);
        x.rows.forEach((row, i) => { const k = JSON.stringify(row); if (seen.has(k)) return; seen.add(k); r.rows.push(row); if (r.dates) r.dates.push((x.dates && x.dates[i]) || ''); if (r.tot) r.tot.push(!x.tot || x.tot[i] !== false); });
      }
      if (r) { r.title = titles.join(' + '); if (!r.dates) delete r.dates; if (!r.sum) delete r.sum; if (!r.tot) delete r.tot; if (!r.ranged) delete r.ranged; if (!r.unit) delete r.unit; if (r.main == null) delete r.main; }
      const said = p.filters && w.IBCustomerFilters ? w.IBCustomerFilters.describe(p.filters) : [];
      return { label: partLabel(p), key: String(p.element || '') + '.' + String(p.type || ''), items: arr(p.items).concat(said), r };
    });
  }
  // ---- the report popup's filter (Safwat 28 Nov — «يبقا فيها فللتر يسهل استخدام المستخدم للتقرير و … اختيار الفترة»), pure
  const SKIP_COL = /تاريخ|يوم|اليوم|الرقم|رقم/;
  /** The columns worth a filter: text values that repeat (2 to 30 different ones) — not the numbers, the days or the ids. */
  function filterCols(r) {
    if (!r || !r.rows.length) return [];
    return r.headers.map((label, col) => ({ col, label })).filter(({ col, label }) => {
      if (SKIP_COL.test(label) || arr(r.sum).includes(col)) return false;
      const vals = r.rows.map((row) => row[col]); if (vals.every((v) => typeof v === 'number')) return false;
      const set = new Set(vals.map((v) => String(v)).filter((v) => v && v !== '—'));
      return set.size >= 2 && set.size <= 30 && set.size < vals.length; // a value that repeats (a name a row is not a filter)
    }).map(({ col, label }) => ({ col, label, options: [...new Set(r.rows.map((row) => String(row[col])).filter((v) => v && v !== '—'))].sort((x, y) => x.localeCompare(y, 'ar')) }));
  }
  /** The rows' indexes a period ({ from, to } on `dates`), a search (any cell) and the columns' picks keep. */
  function keep(r, f) {
    if (!r) return []; const o = f || {}; const q = norm(o.q || ''); const picks = o.picks || {}; const range = o.range && o.range.from && o.range.to ? o.range : null;
    const out = [];
    r.rows.forEach((row, i) => {
      if (range && r.dates) { const d = String(r.dates[i] || ''); if (!d || d < range.from || d > range.to) return; }
      if (q && !row.some((c) => norm(c).includes(q))) return;
      for (const col of Object.keys(picks)) { const vals = arr(picks[col]); if (vals.length && !vals.includes(String(row[col]))) return; }
      out.push(i);
    });
    return out;
  }
  /** The money columns' totals over the rows kept. */
  // a row marked out of the total (`tot` false — the sales' «دلوقتي» groups and «أوردرات الفترة») is beside it; rows that are all so are their own total
  const inTotal = (r, idx) => { const live = idx.filter((i) => !(r && r.tot && r.tot[i] === false)); return live.length ? live : idx; };
  const totals = (r, idx) => { const use = inTotal(r, idx); return arr(r && r.sum).map((col) => [col, Math.round(use.reduce((t, i) => t + (Number(r.rows[i][col]) || 0), 0) * 100) / 100]); };
  const saidOf = (p) => (p && p.element === 'customers' && p.type === 'list' && p.filters && w.IBCustomerFilters ? w.IBCustomerFilters.describe(p.filters) : []);
  const summary = (spec) => 'تقرير: ' + arr(spec && spec.parts).map((p) => partLabel(p) + (arr(p.items).concat(saidOf(p)).length ? ' — ' + arr(p.items).concat(saidOf(p)).join('، ') : '')).join(' + ')
    + (spec && spec.period ? ' · الفترة: ' + periodName(spec.period) : '');

  // ---- the browser
  const U = () => w.IBUI; const K = () => w.IBKit;
  const permOf = (k) => (!k ? 'F' : w.IBDirectory && w.IBDirectory.perm ? w.IBDirectory.perm(k) : 'F');
  function itemsOf(kind) {
    try {
      if (kind === 'makers') { const V = w.IBVendors; if (V && V.state && V.state() === 'idle' && V.load) V.load(); return V && V.store && V.store.all ? V.store.all().map((v) => v.name).filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar')) : []; }
      if (kind === 'cats') { const P = w.IBProducts; if (P && P.ensure && P.state && P.state() !== 'ready') P.ensure(); return P && P.categories ? P.categories().map((c) => c.path).filter(Boolean) : []; }
      if (kind === 'members') { const H = w.IBHR; return H && H.everyone ? H.everyone().map((m) => m.name).filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar')) : []; }
      if (kind === 'kinds') { const D = w.IbtekrDomain; const S = w.IBSettings; return (D && D.CATEGORIES ? D.CATEGORIES : []).map((k) => (S && S.statusLabel ? S.statusLabel('expense', k) || k : k)); }
    } catch (e) { /* the page's list is not there */ }
    return [];
  }
  // the popup's part — its own popup and the «إضافة طلب ذكي» popup draw it (2026-11-28-smart-actions.md)
  const blank = () => ({ element: '', type: '', states: [], items: [] });
  // ---- a typed number's part («القيم» — Safwat 2 Dec, 2026-12-02-orders-value.md): in the form its states are the ones picked («أكبر
  // من» / «أصغر من») and what was typed beside each is in `vals`; it is kept as 'gt:1000' / 'lt:5000'
  const NUM_IDS = ['gt', 'lt']; const numName = (op) => { const A0 = AR(); const x = arr(A0 && A0.NUM_OPS).find((o) => o[0] === op); return x ? x[1] : op; };
  function numOpen(p) {
    const pr = AR().numPair(arr(p.states)); const had = p.vals && typeof p.vals === 'object' ? p.vals : {}; const ops = []; const vals = {};
    arr(p.states).forEach((s0) => String(s0).split('&').forEach((x) => { const op = x.split(':')[0]; if (!NUM_IDS.includes(op) || ops.includes(op)) return; ops.push(op); vals[op] = pr[op] != null ? String(pr[op]) : had[op] == null ? '' : String(had[op]); }));
    return { element: p.element, type: p.type, states: ops, vals, items: arr(p.items).slice() };
  }
  function numSpec(p) {
    const A0 = AR(); const states = arr(p.states).filter((op) => NUM_IDS.includes(op)).map((op) => { const d = A0.numClean((p.vals || {})[op]); return d ? op + ':' + d : ''; }).filter(Boolean);
    return { element: p.element, type: p.type, states, items: arr(p.items).slice() };
  }
  function numError(p) {
    const nt = numType(p); if (!nt) return ''; const A0 = AR(); const got = {};
    for (const op of arr(p.states)) { const d = A0.numClean((p.vals || {})[op]);
      if (d === '') return '«' + nt.label + '»: اكتب الرقم بتاع «' + numName(op) + '»'; if (d === null) return '«' + nt.label + '»: اكتب المبلغ أرقام بس (زي 2500)'; got[op] = Number(d); }
    return got.gt != null && got.lt != null && got.gt >= got.lt ? '«' + nt.label + '»: «أكبر من» لازم يكون أقل من «أصغر من»' : '';
  }
  /** The inputs of a typed number's part, for the states picked in «الوضع». */
  function numFields(p, idp, onInput) {
    const u = U(); const nt = numType(p); const ops = arr(p.states).filter((op) => NUM_IDS.includes(op)); if (!u || !nt || !ops.length) return null; const h = u.h; p.vals = p.vals || {};
    return h('div', { class: 'cf-part row cols2', 'data-rq-num': p.element + '.' + p.type }, ops.map((op) => {
      const label = nt.label + ' — ' + numName(op);
      const el = h('input', { id: idp + '-' + op, class: 'input', type: 'text', inputmode: 'decimal', dir: 'ltr', autocomplete: 'off', placeholder: 'اكتب الرقم', 'aria-label': label, value: p.vals[op] == null ? '' : String(p.vals[op]) });
      el.addEventListener('input', () => { p.vals[op] = el.value.trim(); if (typeof onInput === 'function') onInput(); });
      return h('label', { class: 'field cf-num' }, h('span', { class: 'flabel' }, label), h('span', { class: 'cf-two' }, el, nt.unit ? h('span', { class: 't-small help', 'aria-hidden': 'true' }, nt.unit) : null));
    }));
  }
  // ---- «المنتجات › التفاصيل» (Safwat 5 Dec — «لو سعر يخلي المستخدم يحط حد ادني و حد اقصي و لو استيل يجبلو الاستيالت الموجودة»): in the
  // form its states are the details picked and what is picked under each is in `vals` — price / weight { from, to } (both bounds count),
  // the sizes / colours / materials / styles the site's products have (IBProducts.attrValues; none = all); kept as 'price:1000..3000' /
  // 'colors:Black|Beige' (IBAgentReady.detState)
  const DET_ALL = { size: 'كل المقاسات', colors: 'كل الألوان', material: 'كل الخامات', style: 'كل الستايلات' };
  function detOpen(p) {
    const A0 = AR(); const got = A0.detParse(arr(p.states)); const states = A0.DET_KEYS.filter((k) => got[k]); const vals = {};
    states.forEach((k) => { const v = got[k]; if (v === true) return; vals[k] = A0.DET_UNIT[k] ? { from: v.from == null ? '' : String(v.from), to: v.to == null ? '' : String(v.to) } : v.slice(); });
    return { element: p.element, type: p.type, states, vals, items: arr(p.items).slice() };
  }
  function detSpec(p) {
    const A0 = AR(); const V = p.vals || {};
    const states = A0.DET_KEYS.filter((k) => arr(p.states).includes(k)).map((k) => {
      if (A0.DET_UNIT[k]) { const x = V[k] || {}; const f0 = A0.numClean(x.from); const t0 = A0.numClean(x.to);
        return A0.detState(k, f0 || t0 ? { from: f0 ? Number(f0) : null, to: t0 ? Number(t0) : null } : true); }
      const L = [...new Set(arr(V[k]).map(A0.detVal).filter(Boolean))]; return A0.detState(k, L.length ? L : true); });
    return { element: p.element, type: p.type, states, items: arr(p.items).slice() };
  }
  function detError(p) {
    if (!detType(p)) return ''; const A0 = AR(); const V = p.vals || {};
    for (const k of arr(p.states)) {
      if (A0.DET_UNIT[k]) { const x = V[k] || {}; const f0 = A0.numClean(x.from); const t0 = A0.numClean(x.to);
        if (f0 === null || t0 === null) return '«' + A0.DET_NAME[k] + '»: اكتب أرقام بس (زي 2500)';
        if (f0 && t0 && Number(f0) > Number(t0)) return '«' + A0.DET_NAME[k] + '»: «من» لازم يكون أقل من «لحد» أو يساويه'; }
    }
    const sp = detSpec(p); const long = sp.states.find((x) => x.length > A0.DET_LEN);
    return long ? '«' + A0.DET_NAME[long.split(':')[0]] + '»: اخترت قيم كتير — قلّلها' : '';
  }
  /** The fields under a details part: «من / لحد» for the price and the weight, the site's values for the rest. */
  function detFields(p, idp, onInput, again) {
    const u = U(); const k0 = K(); const A0 = AR(); if (!u || !k0 || !detType(p)) return null; const h = u.h; p.vals = p.vals || {};
    const picked = A0.DET_KEYS.filter((k) => arr(p.states).includes(k)); if (!picked.length) return null;
    // the site's values come with the products: still loading → the fields are drawn again once they are in (the rest of the form stays)
    const P = w.IBProducts; if (P && P.ensure && P.state && P.state() !== 'ready') { P.ensure();
      if (typeof again === 'function' && w.document) { const on = () => { if (P.state() !== 'ready') return; w.document.removeEventListener('ib:products', on); again(); }; w.document.addEventListener('ib:products', on); } }
    const valuesOf = (k) => { try { return P && P.attrValues ? P.attrValues(k) : []; } catch (e) { return []; } };
    return h('div', { class: 'rq-det', 'data-rq-det': p.element + '.' + p.type }, picked.map((k) => {
      if (A0.DET_UNIT[k]) {
        const x = (p.vals[k] = p.vals[k] && typeof p.vals[k] === 'object' && !Array.isArray(p.vals[k]) ? p.vals[k] : { from: '', to: '' });
        const box = (side, word) => { const label = A0.DET_NAME[k] + ' — ' + word;
          const el = h('input', { id: idp + '-' + k + '-' + side, class: 'input', type: 'text', inputmode: 'decimal', dir: 'ltr', autocomplete: 'off', placeholder: word === 'من' ? 'أقل قيمة' : 'أعلى قيمة', 'aria-label': label, value: x[side] == null ? '' : String(x[side]) });
          el.addEventListener('input', () => { x[side] = el.value.trim(); if (typeof onInput === 'function') onInput(); });
          return h('label', { class: 'field cf-num' }, h('span', { class: 'flabel' }, label), h('span', { class: 'cf-two' }, el, h('span', { class: 't-small help', 'aria-hidden': 'true' }, A0.DET_UNIT[k]))); };
        return h('div', { class: 'rq-det-row row cols2', 'data-rq-det-k': k }, box('from', 'من'), box('to', 'لحد'));
      }
      const vals = valuesOf(k); p.vals[k] = arr(p.vals[k]);
      return h('div', { class: 'rq-det-row', 'data-rq-det-k': k }, k0.MultiPick({ id: idp + '-' + k, label: A0.DET_NAME[k], field: true, search: true,
        placeholder: DET_ALL[k] + (vals.length ? ' (' + vals.length + ')' : ''), options: vals.map((v) => [v, v]), value: p.vals[k],
        help: vals.length ? 'من غير اختيار = كلهم — دوس عشان تختار من الموجود على الموقع' : 'لسه مفيش قيم من الموقع — التقرير هيجيب كل المنتجات بعمودها',
        onChange: (v) => { p.vals[k] = arr(v); if (typeof onInput === 'function') onInput(); } }));
    }));
  }
  function formState(pre) {
    const c = C(); const A = AR(); const L = lists();
    const okEl = (e) => !!e && permOf(e.perm) !== 'N' && A && (c.reportTypes ? c.reportTypes(e.id) : e.types).some((t) => c.statesOf(e.id, t.id, L).some((s) => A.reportable(e.id, t.id, s.id)));
    const parts = arr(pre && pre.parts).filter((p) => p.element && c && okEl(c.el(p.element)));
    // «العملاء»: each filter its own part (العنصر › نوع البيانات › الوضع) — one kept with its filters together opens as their parts, a
    // typed one with what was typed beside its states (IBCustomerFilters.partOpen)
    const CF = w.IBCustomerFilters;
    const open = (p) => (p.element === 'customers' && CF && CF.partOpen ? (!p.type ? [{ element: 'customers', type: '', states: [], items: [] }] : (p.type === 'list' ? CF.toParts(CF.fromParts([p])) : [p]).map(CF.partOpen))
      : numType(p) ? [numOpen(p)] : detType(p) ? [detOpen(p)] : [{ element: p.element, type: p.type || '', states: arr(p.states).slice(), items: arr(p.items).slice() }]);
    return { parts: parts.length ? parts.flatMap(open).slice(0, 6) : [blank()],
      period: pre && pre.period && pre.period.preset !== 'max' ? Object.assign({}, pre.period) : null };
  }
  const check = (f) => { if (arr(f && f.parts).some((p) => !p.element || !p.type || !arr(p.states).length)) return 'اختار العنصر ونوع البيانات ووضع واحد على الأقل في كل صف';
    const CF = w.IBCustomerFilters; for (const p of arr(f && f.parts)) { const e = p.element === 'customers' && CF && CF.partError ? CF.partError(p) : numError(p) || detError(p); if (e) return e; } return ''; };
  // a customers' part is kept as it reads: its type and its states, a typed state with what was typed («gt:1000» — IBCustomerFilters.partSpec)
  const specOf = (f) => { const CF = w.IBCustomerFilters;
    return Object.assign({ parts: arr(f && f.parts).map((p) => (p.element === 'customers' && CF && CF.partSpec ? CF.partSpec(p) : numType(p) ? numSpec(p) : detType(p) ? detSpec(p) : { element: p.element, type: p.type, states: arr(p.states).slice(), items: arr(p.items).slice() })) },
      f && f.period ? { period: Object.assign({}, f.period) } : {}); };
  function fields(f, redraw, o) {
    const u = U(); const c = C(); const A = AR(); const k = K(); const { h, Button } = u; const L = lists(); const opt = o || {}; const CF = w.IBCustomerFilters;
    // the data types of a report: the catalogue's own list for reports (no assistant's type of the first division — Safwat 2 Dec), the
    // one a part is already on kept (`keep`)
    const typesOf = (eid, keep) => (c.reportTypes ? c.reportTypes(eid, keep) : (c.el(eid) || { types: [] }).types).filter((t) => c.statesOf(eid, t.id, L).some((s) => A.reportable(eid, t.id, s.id)));
    const okEl = (e) => permOf(e.perm) !== 'N' && typesOf(e.id).length > 0;
    const statesOf = (eid, tid) => (eid && tid ? c.statesOf(eid, tid, L).filter((s) => A.reportable(eid, tid, s.id)) : []);
    const sel = (id, label, options, value, on) => u.Select({ id, label, options, value: value || '', placeholder: 'اختار', onChange: on });
    // an element with one data type (and a type with one state) needs no pick: «العملاء › كل العملاء»
    const only = (p) => { if (p.element && !p.type) { const ts = typesOf(p.element); if (ts.length === 1) p.type = ts[0].id; } if (p.element && p.type && !arr(p.states).length) { const ss = statesOf(p.element, p.type); if (ss.length === 1) p.states = [ss[0].id]; } };
    const row = (p, i) => {
      const kind = LIST_OF[p.element]; const items = kind ? itemsOf(kind) : [];
      // «العملاء» (Safwat 2 Dec — his drawing): a typed state («أكبر من», «عدد الأيام قبل», «خلال مدة محددة») takes what is typed for it
      // right under the row, drawn in place as the states are ticked (the pick stays open)
      const typed = h('div', { class: 'rq-cust', 'data-rq-cust': String(i) });
      // …and a typed number of another element («القيم» of the main orders): the same inputs
      const drawTyped = () => { const x = p.element === 'customers' && CF && CF.partFields ? CF.partFields(p, drawTyped, 'rq-cf-' + i, opt.onPick) : numType(p) ? numFields(p, 'rq-nv-' + i, opt.onPick) : detType(p) ? detFields(p, 'rq-dt-' + i, opt.onPick, () => { if (typed.isConnected) drawTyped(); }) : null; typed.replaceChildren(...(x ? [x] : [])); typed.hidden = !x; };
      drawTyped();
      return h('div', { class: 'rq-part', 'data-rq-part': String(i) },
        h('div', { class: 'row cols3' },
          sel('rq-el-' + i, f.parts.length > 1 ? 'العنصر ' + (i + 1) : 'العنصر', c.ELEMENTS.filter(okEl).map((e) => ({ value: e.id, label: e.label })), p.element, (v) => { p.element = v; p.type = ''; p.states = []; p.items = []; delete p.filters; delete p.vals; only(p); redraw(); }),
          sel('rq-ty-' + i, 'نوع البيانات', typesOf(p.element, p.type).map((t) => ({ value: t.id, label: t.label })), p.type, (v) => { p.type = v; p.states = []; delete p.vals; only(p); redraw(); }),
          k.MultiPick({ id: 'rq-st-' + i, label: 'الوضع', field: true, placeholder: p.type ? 'اختار وضع أو أكتر' : 'اختار نوع البيانات الأول', options: statesOf(p.element, p.type).map((s) => [s.id, s.label]), value: p.states, onChange: (v) => { p.states = v; drawTyped(); if (typeof opt.onPick === 'function') opt.onPick(); } })),
        kind ? h('div', { class: 'rq-items' }, k.MultiPick({ id: 'rq-it-' + i, label: LIST_NAME[kind], field: true, search: true, placeholder: 'كل ' + LIST_NAME[kind] + (items.length ? ' (' + items.length + ')' : ''), options: items.map((x) => [x, x]), value: p.items,
          help: 'من غير اختيار = كلهم — دوس عشان تختار أسامي معيّنة', onChange: (v) => { p.items = v; } })) : null,
        typed,
        p.element === 'customers' && i === f.parts.findIndex((x) => x.element === 'customers') && f.parts.filter((x) => x.element === 'customers').length > 1
          ? h('p', { class: 't-small help rq-cust-note', 'data-rq-cust-note': '' }, 'عناصر «العملاء» في التقرير الواحد بتتطبق مع بعض على نفس العملاء (جدول واحد).') : null,
        f.parts.length > 1 ? h('button', { type: 'button', class: 'sc-edit rq-x', 'data-rq-x': String(i), 'aria-label': 'شيل العنصر ' + (i + 1), onClick: () => { f.parts.splice(i, 1); redraw(); } }, 'شيل العنصر ده') : null);
    };
    // «الفترة» (decision 5): the system's own date filter on its button — «كل الفترات» until one is picked; the result opens on it
    const B = w.IBReportBlocks;
    const perBtn = Button({ size: 'sm', icon: 'calendar', label: 'الفترة: ' + periodName(f.period), attrs: { 'data-rq-ask-period': f.period ? f.period.preset || 'custom' : 'max', title: 'اختار فترة التقرير' } });
    if (B && B.periodPicker) perBtn.addEventListener('click', () => {
      const r = periodRange(f.period); if (B.periodSet) B.periodSet(ASK_KEY, r || maxRange());
      B.periodPicker(ASK_KEY, perBtn, (nr) => { f.period = !nr || nr.preset === 'max' ? null : nr.preset && nr.preset !== 'custom' ? { preset: nr.preset } : { preset: 'custom', from: nr.from, to: nr.to }; redraw(); }).toggle();
    });
    // Safwat 30 Nov («الازرار لازقة ف بعضها … ظبط ال ui بشكل احترافي و منظم»): two numbered steps like «إضافة طلب ذكي» — the elements
    // with «+ عنصر تاني» under their cards, then the period on its own row with its note under it
    const step = (n, t) => h('p', { class: 'rqq-step' }, h('span', { class: 'rqq-n' }, String(n)), t);
    return h('div', { 'data-rq-form': '' }, ...[opt.intro === false ? null : h('p', { class: 't-small help rq-intro' }, 'اختار العنصر ونوع البيانات والوضع (ممكن أكتر من وضع)، وتحتهم اللي عايزه منهم — والمساعد هيجهّزلك التقرير.'),
      opt.period === false ? null : step(1, f.parts.length > 1 ? 'العناصر (' + f.parts.length + ')' : 'العنصر'),
      h('div', { class: 'rq-parts' }, f.parts.map(row)),
      f.parts.length < 6 ? h('div', { class: 'rq-more' }, Button({ size: 'sm', icon: 'plus', label: 'عنصر تاني', attrs: { 'data-rq-more': '' },
        // after a customers' part the next one is the customers' too (another data type of the same report) — the member may change it
        onClick: () => { const last = f.parts[f.parts.length - 1]; f.parts.push(last && last.element === 'customers' && last.type ? Object.assign(blank(), { element: 'customers' }) : blank()); redraw(); } })) : null,
      // a custom report has no period of its own — the page's filter is its period (Safwat 1 Dec [#16]): the step is left out (`period: false`)
      opt.period === false ? null : step(2, 'الفترة'),
      opt.period === false ? null : h('div', { class: 'rq-period', 'data-rq-period-row': '' }, perBtn,
        f.period ? Button({ size: 'sm', type: 'text', label: 'كل الفترات', attrs: { 'data-rq-period-all': '' }, onClick: () => { f.period = null; redraw(); } }) : null),
      opt.period === false ? null : h('p', { class: 't-small help rq-period-help' }, 'التقرير هيفتح على الفترة دي، وتقدر تغيّرها من جواه.')].filter(Boolean));
  }
  const ASK_KEY = 'ag-report-ask'; // the details popup's own key (the result has its own — PER_KEY)
  const maxRange = () => { const D0 = w.IbtekrDomain; try { return D0 && D0.presetRange ? Object.assign({ preset: 'max' }, D0.presetRange('max', cairoDay())) : null; } catch (e) { return null; } };
  const ready = () => { const u = U(); const k = K(); return !!(u && u.Modal && C() && AR() && k && k.MultiPick); };
  function open(o) {
    if (!ready()) return null; const u = U(); const { h, Button } = u; const opt = o || {};
    const f = formState(opt.pre); let err = ''; let m = null; const box = h('div', { 'data-rq-box': '' });
    const draw = () => { box.replaceChildren(fields(f, draw), ...(err ? [u.InlineNote({ kind: 'error', children: err })] : [])); };
    const send = () => {
      err = check(f); if (err) { draw(); return; }
      m.close(); if (typeof opt.onSend === 'function') opt.onSend(specOf(f));
    };
    draw();
    m = u.Modal({ title: 'تفاصيل التقرير', body: [box], footer: [Button({ type: 'primary', icon: 'send', label: 'ابعت', attrs: { 'data-rq-send': '' }, onClick: send }), Button({ label: 'إلغاء', onClick: () => m.close() })] });
    if (m && m.el) { m.el.classList.add('wide'); m.el.setAttribute('data-rq', ''); }
    return m;
  }
  const PER_KEY = 'ag-report'; // the system's own period picker (IBReportBlocks — «زي التقارير اللي جوه السيستم»), its own key
  const cairoToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  // «كل الفترات» = the picker's own «أقصى فترة» (so it shows ticked when the popup opens and after «مسح الفلاتر»)
  const allPeriod = (B) => { if (!B || !B.periodSet) return; const D0 = w.IbtekrDomain; const mx = D0 && D0.presetRange ? D0.presetRange('max', cairoToday()) : null; B.periodSet(PER_KEY, mx ? Object.assign({ preset: 'max' }, mx) : null); };
  function result(spec) {
    const u = U(); const D = w.IBAgentDetails; if (!u || !u.Modal) return null; const { h, Button, Icon } = u; const k = K(); const B = w.IBReportBlocks;
    // every data type (decision 4): a part whose rows are not on the pages reads them first (IBAgentDetails.gatherFor — under the
    // member's own rights); the popup shows «بنحمّل…» meanwhile
    let parts = rowsOf(spec, D && D.gather ? D.gather() : {}); const st = { at: 0, loading: false }; const box = h('div', { class: 'rq-res', 'data-rq-result': '' }); let m = null;
    const r0 = periodRange(spec && spec.period); // the period picked in «تفاصيل التقرير» (decision 5)
    const views = parts.map(() => ({ q: '', range: r0 ? { from: r0.from, to: r0.to, preset: r0.preset } : null, label: r0 ? periodName(spec.period) : 'كل الفترات', picks: {}, open: false }));
    const A0 = AR(); const P0 = partsOf(spec); const needs = A0 && A0.needsOf ? P0.some((p) => p.states.some((x) => A0.needsOf({ element: p.element, type: p.type, state: x }).length)) : false;
    // a part read for a period (the sales — IBAgentReady.rangedOf): its rows are read again when the popup's period changes
    const ranged = A0 && A0.rangedOf ? P0.some((p) => A0.rangedOf(p)) : false;
    const load = (range) => { if (!(D && D.gatherFor)) return; st.loading = true; const tk = (st.tk = (st.tk || 0) + 1);
      D.gatherFor(P0, range || null).then((src) => { if (tk === st.tk) parts = rowsOf(spec, src); }).catch(() => { /* the pages' rows stay */ }).then(() => { if (tk !== st.tk) return; st.loading = false; draw(); }); };
    if (needs) load(r0 ? { from: r0.from, to: r0.to } : null);
    const cur = () => parts[st.at] || null; const view = () => views[st.at];
    const cell = (c) => (typeof c === 'number' && k && k.n0 ? k.n0(c) : String(c));
    const kept = () => { const x = cur(); return x && x.r ? keep(x.r, view()) : []; };
    const picked = (v) => Object.keys(v.picks).filter((c) => arr(v.picks[c]).length);
    // Safwat 28 Nov («حط في البوباب بتاع التقرير التحكم في الاعمدة عشان المستخدم يقدر يرتب و يظهر و يخفي الاعمدة اللي تعجبوا»): the
    // system's own «أعمدة الجدول» (IBKit.customizeColumns — drag by the grip, a switch for each; the first column stays) per report kind
    // (element › type) in the member's user_prefs «table.cols»; the table draws with it, and «مشاركة / تحميل» takes the same columns
    const colKey = (x) => 'rq:' + (x.key || x.label.split(' › ').slice(0, 2).join(' › '));
    const colName = (x) => 'تقرير ' + x.label.split(' › ').slice(0, 2).join(' › ');
    const shownCols = (r) => { const t = box.querySelector('[data-rq-tbl]'); const ths = t ? [...t.querySelectorAll(':scope > thead > tr > th')] : [];
      const cols = ths.filter((th) => !th.hidden).map((th) => Number(th.getAttribute('data-col'))).filter((n) => Number.isInteger(n) && n >= 0 && n < r.headers.length);
      return cols.length ? cols : r.headers.map((c, i) => i); };
    // the period: the system's picker on its trigger; «أقصى فترة» = every day
    const periodBtn = (x) => {
      const v = view(); const dated = !!(x && x.r && (x.r.dates || x.r.ranged));
      const btn = Button({ size: 'sm', icon: 'calendar', label: dated ? 'الفترة: ' + v.label : 'الفترة: لحظة دلوقتي', disabled: !dated, attrs: { 'data-rq-period': '', title: dated ? 'اختار الفترة' : 'التقرير ده للوضع دلوقتي — من غير فترة' } });
      if (dated && B && B.periodPicker) btn.addEventListener('click', () => B.periodPicker(PER_KEY, btn, (nr) => {
        if (!nr || nr.preset === 'max') { v.range = null; v.label = 'كل الفترات'; } else { v.range = { from: nr.from, to: nr.to, preset: nr.preset }; v.label = (B.periodLabel && B.periodLabel(PER_KEY)) || (nr.from + ' – ' + nr.to); }
        if (x && x.r && x.r.ranged && ranged) load(v.range); else draw(); }).toggle());
      return btn;
    };
    const filterBox = (x) => {
      const v = view(); const cols = filterCols(x.r); if (!v.open || !cols.length || !k || !k.MultiPick) return null;
      return h('div', { class: 'rq-filters', 'data-rq-filters': '' }, cols.map((c) => k.MultiPick({ id: 'rq-f-' + st.at + '-' + c.col, label: c.label, field: true, search: c.options.length > 8,
        placeholder: 'الكل', options: c.options.map((o) => [o, o]), value: arr(v.picks[c.col]), onChange: (val) => { v.picks[c.col] = val; draw(); } })));
    };
    const draw = () => {
      const x = cur(); const r = x && x.r; const v = view(); const idx = kept(); const cols = r ? filterCols(r) : []; const n = picked(v).length;
      const tools = r && r.rows.length ? h('div', { class: 'rq-tools', 'data-rq-tools': '' },
        periodBtn(x),
        h('label', { class: 'rq-search' }, Icon('search', 'sm'), h('input', { class: 'input', type: 'search', placeholder: 'ابحث في التقرير', 'aria-label': 'ابحث في التقرير', 'data-rq-q': '', value: v.q,
          onInput: (e) => { v.q = e.target.value; const pos = e.target.selectionStart; draw(); const nx = box.querySelector('[data-rq-q]'); if (nx) { nx.focus(); try { nx.setSelectionRange(pos, pos); } catch (er) { /* search inputs */ } } } })),
        cols.length ? Button({ size: 'sm', icon: 'filter', type: v.open || n ? 'primary' : 'default', label: 'فلتر' + (n ? ' (' + n + ')' : ''), attrs: { 'data-rq-filter': '', 'aria-expanded': String(v.open) }, onClick: () => { v.open = !v.open; draw(); } }) : null,
        idx.length && r.headers.length > 1 && k && k.customizeColumns ? Button({ size: 'sm', icon: 'sliders', label: 'الأعمدة', attrs: { 'data-rq-cols': '', title: 'رتّب الأعمدة وأظهر أو اخفي اللي عايزه' },
          onClick: () => k.customizeColumns(colKey(x), colName(x), box.querySelector('[data-rq-tbl]'), () => draw()) }) : null,
        n || v.q || v.range ? Button({ size: 'sm', type: 'text', label: 'مسح الفلاتر', attrs: { 'data-rq-clear': '' }, onClick: () => { const had = v.range; v.q = ''; v.picks = {}; v.range = null; v.label = 'كل الفترات'; allPeriod(B); if (had && r.ranged && ranged) load(null); else draw(); } }) : null) : null;
      const sums = r ? totals(r, idx) : [];
      if (st.loading) { box.replaceChildren(u.InlineNote ? u.InlineNote({ kind: 'info', children: 'بنحمّل بيانات التقرير…' }) : h('p', { class: 't-small help' }, 'بنحمّل بيانات التقرير…')); if (m) m.setFooter(...foot()); return; }
      box.replaceChildren(...[
        parts.length > 1 ? h('div', { class: 'chips', role: 'group', 'aria-label': 'العنصر', style: 'margin:0 0 10px' }, parts.map((p, i) =>
          h('button', { type: 'button', class: 'chip' + (i === st.at ? ' on' : ''), 'aria-pressed': String(i === st.at), 'data-rq-tab': String(i), onClick: () => { st.at = i; const v2 = views[i]; if (v2.range && B && B.periodSet) B.periodSet(PER_KEY, v2.range); else allPeriod(B); draw(); } }, p.label + (p.r ? ' (' + p.r.rows.length + ')' : '')))) : null,
        h('p', { class: 't-small help rq-line', 'data-rq-line': '' }, x ? x.label + (x.items.length ? ' — ' + x.items.join('، ') : '') + (r ? ' · ' + idx.length + (idx.length === r.rows.length ? '' : ' من ' + r.rows.length) + (r.rows.length === 1 ? ' صف' : ' صفوف') : '') : ''),
        tools, r ? filterBox(x) : null,
        r && r.rows.length && idx.length ? h('div', { class: 'scroll-x rq-tbl-wrap' }, h('table', { class: 'tbl-v2 ag-det-tbl', 'data-rq-tbl': '' },
          h('thead', null, h('tr', null, r.headers.map((c, col) => h('th', { 'data-col': String(col) }, c)))),
          h('tbody', null, idx.map((i) => h('tr', null, r.rows[i].map((c) => h('td', null, cell(c)))))),
          sums.length ? h('tfoot', null, h('tr', { class: 'total', 'data-rq-total': '' }, r.headers.map((c, col) => { const t = sums.find((z) => z[0] === col); return h('td', null, t ? cell(t[1]) : col === 0 ? 'إجمالي النتايج' : ''); }))) : null))
          : r && r.rows.length ? h('p', { class: 't-small help', 'data-rq-empty': '' }, 'مفيش صفوف بالفلتر ده — غيّر الفترة أو الفلتر أو امسحهم.')
            // Safwat 15 Dec («فيه طلبات سحب و الرد الالي مش شايفها»): nothing in it now says so plainly — «— الآن» on the item's own name
            : h('p', { class: 't-small help', 'data-rq-empty': '' }, 'مفيش ' + (x ? '«' + x.label.split(' › ').pop() + '»' : 'حاجة') + ' دلوقتي' + (x && x.items.length ? ' لـ ' + x.items.join('، ') : '') + '. لو متوقع تلاقي حاجة هنا، ممكن تكون مش من صلاحياتك.')].filter(Boolean));
      const tbl = box.querySelector('[data-rq-tbl]'); if (tbl && x && k && k.applyColumnPrefs) k.applyColumnPrefs(colKey(x), tbl); // the member's columns
      if (m) m.setFooter(...foot());
    };
    // «مشاركة / تحميل»: the rows the period and the filter kept, and what they are
    const share = () => {
      const x = cur(); if (!x || !x.r || !w.IBShare) return; const v = view(); const idx = kept(); const sums = totals(x.r, idx); const cs = shownCols(x.r);
      const sub = [x.label, x.r.dates ? 'الفترة: ' + v.label : '', picked(v).length || v.q ? 'بفلتر' : ''].filter(Boolean).join(' · ');
      w.IBShare.open({ title: 'تقرير', sub, name: 'تقرير — ' + x.label.split(' › ')[0], headers: cs.map((c) => x.r.headers[c]), rows: idx.map((i) => cs.map((c) => x.r.rows[i][c])),
        total: sums.length ? cs.map((col) => { const t = sums.find((z) => z[0] === col); return t ? t[1] : col === 0 ? 'إجمالي النتايج' : ''; }) : undefined });
    };
    // «احفظ التقرير» (Safwat 1 Dec [#2, #15] — dec1-requests 4.1): the report he is looking at kept as a saved one — shown in its page,
    // sent at its time too if he says so — only after he fills its form and saves (nothing is kept before that)
    const keepBtn = () => (w.IBReports && w.IBReports.openForm && !(spec && spec.saved) ? [Button({ icon: 'plus', label: 'احفظ التقرير', attrs: { 'data-rq-keep': '' },
      onClick: () => w.IBReports.openForm({ pre: { parts: P0 }, period: spec && spec.period ? spec.period : null }) })] : []);
    const foot = () => { const x = cur(); return [Button({ label: 'اقفل', onClick: () => m.close() })].concat(keepBtn())
      .concat(x && x.r && kept().length && w.IBShare ? [Button({ type: 'primary', icon: 'share', label: 'مشاركة / تحميل', attrs: { 'data-rq-share': '' }, onClick: share })] : []); };
    if (r0 && B && B.periodSet) B.periodSet(PER_KEY, r0); else allPeriod(B);
    draw();
    m = u.Modal({ title: (spec && spec.title) || 'التقرير', body: [box], footer: foot() }); // a saved report opens under its name
    if (m && m.el) { m.el.classList.add('wide', 'rq-modal'); m.el.setAttribute('data-rq-report', ''); }
    return m;
  }
  return Object.freeze({ detect, preOf, summary, narrow, rowsOf, filterCols, keep, totals, inTotal, formState, check, specOf, fields, ready, open, result, periodRange, periodName, partsOf, partLabel, LIST_OF });
});
