/* «افتح التفاصيل» under a number in an assistant's chat (Safwat 25 Nov — «في حالة طلب اي بيانات يقول بالرقم في الشات و يجيبلي لينك
   لبوب اب افتح فيه البيانات و اعملها مشاركة»; docs/superpowers/plans/2026-11-25-agent-chat-flows.md, phase 2). Not a block.
   The chat says the number the server counted (IBAgentBrain on ai_agent_facts); this file lists the rows behind it from what the
   member's own pages hold — read under his own rights, never a row more — in a popup with «مشاركة» (IBShare) and the page's link.
   No model behind it, and no number of its own.
     IBAgentDetails.has(key)            → a list exists for the metric (else the answer has the page's link only)
     IBAgentDetails.go(key)             → { hash, label } the page the metric lives on, or null
     IBAgentDetails.rowsOf(key, src)    → pure: { title, headers, rows } | null — src (all optional):
         { orders: [{ id, customer, status, confirm, ageDays, total, delivery }]  (OrdersApp.query rows)
           lateVendors: [{ vendor, count }], tickets: [{ id, title, priority, status, followUp, assigneeRole, assigneeMemberName }],
           returns: [{ name, vendor, sub, sku, at, status }], convs: [{ seg, status, handle, platform, waiting, assignee }],
           withdrawals: [{ id, vendorId, amount, status, at }], vendorName(id), expenses: [{ category, subName, subEnds, voided }],
           hrRequests: [{ member, type, from, to, status, ticket }], overtime: [{ member, kind, date, start, end, minutes, status, ticket }], memberName(code),
           priorityName(code), today (YYYY-MM-DD),
           — the team's states in a report (Safwat 29 Nov): attendance (IBHR.data.attendance), hrToday ({ code: today's state }), staff
             ([{ code, uid, name, role, admin }] — IBHR.team()), evals, leaveTypes, startOf(uid) / endOf(uid) (HH:MM), nowMin, nowMs,
             reqKind(ticket) (the catalog's reqKindOf on what is behind it), ticketEvents(ticket) }
     IBAgentDetails.open(key, label)    → the popup (browser only) */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBAgentDetails = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const CLOSED = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
  const TICKET_OPEN = ['open', 'in_progress', 'waiting', 'reopened'];
  const HR_WAITING = ['جديد', 'قيد المراجعة'];
  const n0 = (v) => Math.round(Number(v) || 0);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const confirmed = (cf) => /^مؤكد/.test(String(cf == null ? '' : cf)); // = _shared/delay.js isConfirmed (the server's count)
  const ORDER_HEAD = ['رقم الأوردر', 'العميل', 'الحالة', 'التأكيد', 'عمره (يوم)', 'الإجمالي'];
  const orderRows = (L) => L.slice().sort((a, b) => (Number(b.ageDays) || 0) - (Number(a.ageDays) || 0)).map((o) => ['#' + o.id, o.customer || '', o.status || '', o.confirm || '', n0(o.ageDays), n0(o.total)]);
  const openOrders = (s) => arr(s.orders).filter((o) => !CLOSED.includes(o.status));
  const openTickets = (s) => arr(s.tickets).filter((t) => TICKET_OPEN.includes(t.status));
  const TICKET_HEAD = ['الرقم', 'العنوان', 'الأولوية', 'المسؤول', 'المتابعة'];
  const ticketRows = (L, s) => L.map((t) => [String(t.id), t.title || '', s.priorityName ? s.priorityName(t.priority) : t.priority || '', t.assigneeMemberName || t.assigneeRole || '', t.followUp ? String(t.followUp).slice(0, 10) : '—']);
  const member = (s, code) => (s.memberName ? s.memberName(code) : '') || code || '';
  const D = 86400000;

  /** The rows behind a metric (agent-rules.js METRICS) — the same rule the server counts by, on the rows the member's pages hold. */
  const READ = {
    orders_unconfirmed: (s) => ({ title: 'أوردرات مفتوحة مستنية تأكيد', headers: ORDER_HEAD, rows: orderRows(openOrders(s).filter((o) => !confirmed(o.confirm))) }),
    orders_late: (s) => ({ title: 'الأوردرات المتأخرة', headers: ORDER_HEAD, rows: orderRows(openOrders(s).filter((o) => o.delivery === 'late')) }),
    orders_risk: (s) => ({ title: 'الأوردرات القابلة للتأخير', headers: ORDER_HEAD, rows: orderRows(openOrders(s).filter((o) => o.delivery === 'risk')) }),
    makers_late: (s) => ({ title: 'المبتكرين اللي عندهم منتجات متأخرة', headers: ['المبتكر', 'أوردرات فرعية متأخرة'], rows: arr(s.lateVendors).map((v) => [v.vendor, n0(v.count)]) }),
    tickets_urgent: (s) => ({ title: 'الطلبات العاجلة المفتوحة', headers: TICKET_HEAD, rows: ticketRows(openTickets(s).filter((t) => t.priority === 'urgent'), s) }),
    tickets_overdue: (s) => ({ title: 'طلبات عدّى ميعاد متابعتها', headers: TICKET_HEAD, rows: ticketRows(openTickets(s).filter((t) => t.followUp && String(t.followUp).slice(0, 10) < String(s.today || '')), s) }),
    returns_waiting: (s) => ({ title: 'مرتجعات مستنية الفحص', headers: ['المنتج', 'المبتكر', 'SKU', 'الأوردر الفرعي', 'رجع يوم'], rows: arr(s.returns).filter((r) => r.status === 'بانتظار الفحص').map((r) => [r.name || '', r.vendor || '', r.sku || '', r.sub || '', r.at || '']) }),
    cs_waiting: (s) => ({ title: 'محادثات مستنية ردنا', headers: ['العميل', 'القناة', 'مستنية من (دقيقة)', 'المسؤول'], rows: arr(s.convs).filter((c) => c.seg === 'customers' && c.status === 'مستنية ردنا').sort((a, b) => (Number(b.waiting) || 0) - (Number(a.waiting) || 0)).map((c) => [c.handle || '', c.platform || '', n0(c.waiting), c.assignee || '']) }),
    withdraw_pending: (s) => ({ title: 'طلبات سحب مستنية الموافقة', headers: ['الرقم', 'المبتكر', 'المبلغ', 'التاريخ'], rows: arr(s.withdrawals).filter((w) => w.status === 'pending').map((w) => ['#' + w.id, (s.vendorName && s.vendorName(w.vendorId)) || '', n0(w.amount), String(w.at || '').slice(0, 10)]) }),
    sub_days_left: (s) => { const t = String(s.today || ''); const t0 = Date.parse(t + 'T00:00:00Z');
      return { title: 'الاشتراكات اللي لسه شغّالة', headers: ['الاشتراك', 'بيخلص يوم', 'فاضل (يوم)'],
        rows: arr(s.expenses).filter((e) => !e.voided && e.subEnds && String(e.subEnds).slice(0, 10) >= t).sort((a, b) => (a.subEnds < b.subEnds ? -1 : 1))
          .map((e) => [e.subName || e.category || '', String(e.subEnds).slice(0, 10), Math.round((Date.parse(String(e.subEnds).slice(0, 10) + 'T00:00:00Z') - t0) / D)]) }; },
    hr_requests_pending: (s) => ({ title: 'طلبات موارد بشرية مستنية قرار', headers: ['الموظف', 'النوع', 'من', 'إلى', 'الحالة'], rows: arr(s.hrRequests).filter((r) => HR_WAITING.includes(r.status)).map((r) => [member(s, r.member), r.type || '', r.from || '', r.to || '', r.status]) }),
    overtime_pending: (s) => ({ title: 'وقت إضافي مستني موافقة', headers: ['الموظف', 'اليوم', 'المدة (دقيقة)'], rows: arr(s.overtime).filter((o) => o.status === 'مستني').map((o) => [member(s, o.member), o.date || '', n0(o.minutes)]) }),
  };
  // the shipments to the customers (task 8): the «التتبع» tab's own rows and rules (IBTracking) — the order, its customer's name, the
  // company, the stage by its name and the days in it; never a phone or an address
  const SHIP_HEAD = ['رقم الأوردر', 'العميل', 'شركة الشحن', 'المرحلة', 'في المرحلة (يوم)', 'رقم التتبع'];
  const shipOpen = (s) => arr(s.ships).filter((r) => !r.done);
  const shipRows = (L) => L.slice().sort((a, b) => (Number(b.days) || 0) - (Number(a.days) || 0)).map((r) => ['IB-' + r.order, r.customer || '', r.company || '', r.stageName || r.stage || '', n0(r.days), r.tracking || '—']);
  READ.ship_open = (s) => ({ title: 'شحنات مفتوحة للعملاء', headers: SHIP_HEAD, rows: shipRows(shipOpen(s)) });
  READ.ship_waiting = (s) => ({ title: 'شحنات مستنية المندوب', headers: SHIP_HEAD, rows: shipRows(shipOpen(s).filter((r) => r.stage === 'label' || r.stage === 'waiting')) });
  READ.ship_out = (s) => ({ title: 'شحنات خرجت للتوصيل', headers: SHIP_HEAD, rows: shipRows(shipOpen(s).filter((r) => r.stage === 'out')) });
  READ.ship_stuck = (s) => ({ title: 'شحنات واقفة أو فيها مشكلة', headers: SHIP_HEAD, rows: shipRows(shipOpen(s).filter((r) => r.stuck)) });
  READ.cs_waiting_minutes = READ.cs_waiting;
  /** The page each metric lives on (the hash the app routes) — «افتح الصفحة» in the popup, or the answer's only link. */
  const GO = {
    orders_unconfirmed: ['orders', 'الأوردرات'], orders_late: ['orders', 'الأوردرات'], orders_risk: ['orders', 'الأوردرات'], makers_late: ['makers', 'المبتكرين'],
    tickets_urgent: ['tickets', 'طلبات الفريق'], tickets_overdue: ['tickets', 'طلبات الفريق'], design_requests: ['tickets', 'طلبات الفريق'],
    returns_waiting: ['inventory-returns', 'المرتجعات'], cs_waiting: ['cs', 'خدمة العملاء'], cs_waiting_minutes: ['cs', 'خدمة العملاء'], cs_new_month: ['cs', 'خدمة العملاء'], cs_comments_waiting: ['cs', 'خدمة العملاء'],
    makers_no_bank: ['makers', 'المبتكرين'], withdraw_pending: ['makers', 'حسابات المبتكرين'], sub_days_left: ['accounts', 'الحسابات'], sub_month: ['accounts', 'الحسابات'],
    hr_requests_pending: ['hr', 'الموارد البشرية'], overtime_pending: ['hr', 'الموارد البشرية'],
    ads_suggestions: ['marketing', 'التسويق'], ads_spend_week: ['marketing', 'التسويق'], posts_failed: ['marketing', 'التسويق'],
    ship_open: ['orders', 'الأوردرات'], ship_waiting: ['orders', 'الأوردرات'], ship_out: ['orders', 'الأوردرات'], ship_stuck: ['orders', 'الأوردرات'],
    makers_active: ['makers', 'المبتكرين'], hr_active: ['hr', 'الموارد البشرية'], // 26 Dec: two counts whose list is the page itself
    // the merged content-and-SEO assistant (Safwat 27 Dec — 0324): its rows are the assistant's own page (seo_pages / seo_issues
    // behind it), not one of the member's loaded pages — so the number opens the assistant rather than a table it does not have
    content_no_copy: ['ai', 'الذكاء الاصطناعي'], content_off_base: ['ai', 'الذكاء الاصطناعي'], content_no_translation: ['ai', 'الذكاء الاصطناعي'],
    seo_broken: ['ai', 'الذكاء الاصطناعي'], seo_noindex_live: ['ai', 'الذكاء الاصطناعي'], seo_missing_meta: ['ai', 'الذكاء الاصطناعي'],
    seo_dupe_titles: ['ai', 'الذكاء الاصطناعي'], seo_rank_drop: ['ai', 'الذكاء الاصطناعي'], seo_clicks_drop: ['ai', 'الذكاء الاصطناعي'],
    seo_thin: ['ai', 'الذكاء الاصطناعي'], seo_orphans: ['ai', 'الذكاء الاصطناعي'],
  };
  const has = (key) => Object.prototype.hasOwnProperty.call(READ, key);
  const go = (key) => (GO[key] ? { hash: GO[key][0], label: GO[key][1] } : null);
  function rowsOf(key, src) { if (!has(key)) return null; const r = READ[key](src || {}); return r ? { title: r.title, headers: r.headers, rows: r.rows } : null; }
  /** The makers with late lines, biggest first — the orders page's own `alerts().lateVendors`, which the chat already holds (no read). */
  const lateVendorsOf = (src) => arr((src || {}).lateVendors).filter((v) => v && String(v.vendor || '').trim()).map((v) => ({ vendor: String(v.vendor).trim(), count: n0(v.count) })).sort((a, b) => b.count - a.count);
  /** One maker's late count by the name said in the question (the exact name first, then the name said whole inside it) — null when he has none. */
  function makerLate(name, src) {
    const q = String(name == null ? '' : name).trim().toLowerCase(); if (!q) return null;
    const all = lateVendorsOf(src); const norm = (x) => String(x).toLowerCase().replace(/\s+/g, ' ').trim();
    return all.find((v) => norm(v.vendor) === norm(q)) || all.find((v) => norm(v.vendor).includes(norm(q))) || null;
  }
  /** The maker with the most late lines, and how many — null when none has one. */
  const lateTop = (src) => lateVendorsOf(src)[0] || null;

  // ---- the browser: the member's own pages' rows (each adapter read under his rights — a page he cannot see holds nothing)
  function today() { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function gather() {
    const w = root || {}; const s = { today: today() };
    try { const O = w.OrdersApp; if (O) { s.orders = O.query({}, 100000).rows; s.lateVendors = O.alerts().lateVendors; } } catch (e) { /* the orders page is not loaded */ }
    // the report popup's columns (2026-11-28-smart-actions.md, report): an order's own fields by its number — the day, the confirmation day,
    // the governorate, the deposit and its product lines (the same lines, in the same order, as the query's `lines`)
    try { const OD = w.IBOrders && w.IBOrders.data ? w.IBOrders.data() : null; if (OD && Array.isArray(OD.orders)) { const by = new Map(OD.orders.map((o) => [String(o.id), o])); s.orderOf = (id) => by.get(String(id)) || null; } } catch (e) { /* not loaded */ }
    try { if (w.IBTickets && w.IBTickets.all) s.tickets = w.IBTickets.all(); } catch (e) { /* not loaded */ }
    const K = w.IBKit; s.returns = K && K.store && Array.isArray(K.store.returns) ? K.store.returns : [];
    s.convs = w.IBCS && w.IBCS.data && Array.isArray(w.IBCS.data.convs) ? w.IBCS.data.convs : [];
    const A = w.IBAccounts; if (A && A.withdrawals) { s.withdrawals = A.withdrawals();
      // every data type of «الحسابات» (Safwat 29 Nov — his drawing; docs/superpowers/plans/2026-11-29-alerts-reports.md decision 4): the
      // accounts page's own rows under the member's rights — never a note (a free text)
      s.expenses = A.rows ? A.rows('expenses').map((e) => ({ category: e.category, subName: e.subName, subEnds: e.subEnds, voided: !!e.voided, date: e.date, direction: e.direction, amount: e.amount,
        beneficiaryName: e.beneficiaryName, platform: e.platform, source: e.source, account: e.account, createdBy: e.createdBy })) : [];
      try { s.accountMoves = A.rows ? A.rows('accountMoves').map((m) => ({ date: m.date, direction: m.direction, account: m.account, amount: m.amount, beneficiary: m.beneficiary, createdBy: m.createdBy })) : []; } catch (e) { s.accountMoves = []; }
      try { s.vendorMoves = A.rows ? A.rows('vendorMoves').map((m) => ({ date: m.date, direction: m.direction, vendor: m.vendor, vendorId: m.vendorId, type: m.type, typeName: m.typeName, amount: m.amount, account: m.account, createdBy: m.createdBy })) : []; } catch (e) { s.vendorMoves = []; }
      try { s.settlements = A.settlements ? A.settlements() : []; s.balances = A.balances ? A.balances() : []; } catch (e) { s.settlements = []; s.balances = []; } }
    const V = w.IBVendors && w.IBVendors.store; s.vendorName = (id) => { const v = V && V.get ? V.get(id) : null; return v ? v.name : ''; };
    // 0178: the makers' follow-up labels now (IBVendors — what the member may see), for «المبتكرين › حالة المتابعة»; no note
    try { if (V && V.all) { s.makers = V.all().map((v) => ({ name: v.name, label: v.label || null, labelName: v.label && V.labelName ? V.labelName(v.label) || '' : '', at: v.labelAt || '' }));
      s.labelName = (k) => (V.labelName ? V.labelName(k) || '' : ''); } } catch (e) { /* the makers are not loaded */ }
    try { const P = w.IBProducts; if (P && P.list && (!P.state || P.state() === 'ready')) s.products = P.list().map((p) => ({ name: p.nameEn || p.nameAr || p.sku || '', sku: p.sku || '', cats: Array.isArray(p.cats) ? p.cats : [],
      stock: p.manageStock ? Number(p.stock) || 0 : null, out: p.stockStatus === 'outofstock' || (p.manageStock && (Number(p.stock) || 0) <= 0), vendorId: p.vendorId,
      // «التفاصيل» (Safwat 5 Dec — 0221): the price now (the sale price, a variable product's lowest), the weight and the site's attributes
      price: p.price != null ? p.price : p.sale != null ? p.sale : p.regular != null ? p.regular : null, weight: p.weight || '', attrs: p.attrs || {} })); } catch (e) { /* the products are not loaded */ }
    const H = w.IBHR; if (H && H.data) { s.hrRequests = H.data.requests || []; s.overtime = H.data.overtime || [];
      // the team's states (Safwat 29 Nov — his drawing of «أعضاء الفريق» / «طلبات الفريق»): the attendance days, today's state per member, the
      // staff, the evaluations and the leave types — the HR page's own rows under the member's rights
      s.attendance = H.data.attendance || []; s.hrToday = H.data.today || {}; s.evals = H.data.evals || {}; s.leaveTypes = (H.data.leaveTypes || []).map((x) => x.name);
      try { s.staff = (H.team ? H.team() : []).map((m) => ({ code: m.id, uid: m.uid, name: m.name, role: m.role || '', admin: m.roleId === 'admin' })); } catch (e) { s.staff = []; }
      s.startOf = (uid) => { try { return H.scheduleOf ? H.scheduleOf(uid).from : ''; } catch (e) { return ''; } };
      s.endOf = (uid) => { try { return H.scheduleOf ? H.scheduleOf(uid).to : ''; } catch (e) { return ''; } };
      try { if (H.nowMin) s.nowMin = H.nowMin(); } catch (e) { /* no clock */ } }
    s.nowMs = Date.now();
    s.memberName = (code) => { const m = H && H.everyone ? H.everyone().find((x) => x.id === code) : null; return m ? m.name : ''; };
    // the next pay day (the HR settings' payDay), the stock lots and the open consolidations, an actor's name, the assistants' notes and
    // names, and the alerts of a state — the rest of the catalog's data types (decision 4)
    try { if (H && H.payDayOf) { let d = H.payDayOf(s.today.slice(0, 7)); if (d < s.today) { const [y, mo] = s.today.split('-').map(Number); d = H.payDayOf(mo === 12 ? (y + 1) + '-01' : y + '-' + String(mo + 1).padStart(2, '0')); } s.payDay = d; } } catch (e) { /* no HR settings */ }
    s.stock = K && K.store && Array.isArray(K.store.stock) ? K.store.stock : []; s.consolidations = K && K.store && Array.isArray(K.store.consolidations) ? K.store.consolidations : [];
    try { const I = w.IBInventory; s.consDays = I && I.settings ? Number(I.settings().consolidationAlert) || 5 : 5; } catch (e) { s.consDays = 5; }
    s.actorName = (uid) => { const m = K && K.store && Array.isArray(K.store.members) ? K.store.members.find((x) => x.uid === uid) : null; return m ? m.name : ''; };
    try { s.notes = w.IBAlerts && w.IBAlerts.noteList ? w.IBAlerts.noteList() : []; } catch (e) { s.notes = []; }
    s.agentName = (id) => { const M = w.IBMarketing; const a = M && M.agentOf ? M.agentOf(id) : null; return (a && a.name) || ''; };
    s.alertsOf = (el, ty, st) => { try {
      const AL = w.IBAlerts; const L = AL && AL.list ? AL.list() : []; const T = w.IBSettings && w.IBSettings.notifTreeNow ? w.IBSettings.notifTreeNow() : null;
      const stateOf = new Map(); if (T) for (const m of T.mains) for (const x of m.subs) for (const r of x.rules) stateOf.set(r.id, r.state);
      // an alert written before a drawing moved its rule's ids reads as today's (the catalogue's moved — 0179 / 0197)
      const NC0 = w.IBNotifCatalog; const now = (a) => { const m = /^rule:([a-z_]+)\.([a-z_]+)$/.exec(String(a.kind || '')); if (!m) return ''; const x = NC0 && NC0.moved ? NC0.moved(m[1], m[2], stateOf.get(a.ruleId)) : [m[1], m[2]]; return x[0] + '.' + x[1]; };
      return L.filter((a) => now(a) === el + '.' + ty && (!stateOf.has(a.ruleId) || stateOf.get(a.ruleId) === st)).map((a) => ({ title: a.title, body: a.body, at: a.at }));
    } catch (e) { return []; } };
    // a team request's kind (the catalog's reqKindOf): the HR request or the overtime whose ticket it is, else its title
    const behind = new Map(); (s.hrRequests || []).forEach((r) => { if (r && r.ticket) behind.set(r.ticket, { type: r.type }); }); (s.overtime || []).forEach((o) => { if (o && o.ticket) behind.set(o.ticket, { ot: true }); });
    const NC = w.IBNotifCatalog; s.reqKind = (t) => (NC && NC.reqKindOf ? NC.reqKindOf(t.type, behind.get(t.id) || null, s.leaveTypes || [], t.title) : 'special');
    s.ticketEvents = (t) => { try { return w.IBTickets && w.IBTickets.events ? w.IBTickets.events(t.id) : []; } catch (e) { return []; } };
    s.priorityName = (k) => { const P = w.IbtekrTickets && w.IbtekrTickets.PRIORITIES; const p = P && P.find((x) => x[0] === k); return p ? p[1] : k || ''; };
    s.ships = shipsOf(w); // task 8: the «التتبع» tab's rows (IBTracking — loaded with the tab or by open() below)
    s.customers = customersOf(w); // «العملاء» (Safwat 1 Dec — dec1-requests 4.2): what the customer-service page holds, no phone and no address
    return s;
  }
  // a shipment as the details read it: the tab's own rules (done / stuck / days) and names — the order's customer name only
  function shipsOf(w) {
    const T = w.IBTracking; if (!T || !T.list) return []; const now = Date.now(); const S = w.IBShipping;
    return T.list().map((r) => { const o = T.nameOf ? T.nameOf(r.order_id) : null; const co = S && S.get ? S.get(r.company) : null;
      return { order: r.order_id, customer: (o && o.name) || '', company: (co && co.name) || r.company || '', stage: r.stage, stageName: r.stage && S && S.stageName ? S.stageName(r.stage) : r.carrier_state || '',
        days: T.daysIn ? T.daysIn(r, now) : 0, done: T.done ? T.done(r) : !!r.finished_at, stuck: r.stage === 'failed' || (T.stuck ? T.stuck(r, now) : false), tracking: r.tracking || '' }; });
  }
  // a customer as a report reads him: his name and his numbers — never the phone, the address or a note
  function customersOf(w) {
    const L = w.IBCS && w.IBCS.data && Array.isArray(w.IBCS.data.customers) ? w.IBCS.data.customers : [];
    return L.map((cu) => ({ name: cu.name, mood: cu.mood, orders: cu.orders, total: cu.total, channels: Array.isArray(cu.channels) ? cu.channels.slice() : [], createdFrom: cu.createdFrom,
      orderList: Array.isArray(cu.orderList) ? cu.orderList.map(() => 1) : [], manualRating: cu.manualRating, refused: cu.refused, returned: cu.returned, openComplaints: cu.openComplaints,
      lateOpen: cu.lateOpen, conversations: cu.conversations, province: cu.provinceName || cu.province, lastOrderDays: cu.lastOrderDays,
      // Safwat 2 Dec (his drawing of the customers' element): the days of his last order and activity, the team's rating, and what his
      // orders say of him (kinds only — how he paid, how they were confirmed, where they came from; unknown before 0199)
      lastOrderAt: cu.lastOrderAt || null, lastActive: cu.lastActive || '', ratingSat: cu.ratingSat, ratingManners: cu.ratingManners, ratingCount: cu.ratingCount,
      ...(Array.isArray(cu.payments) ? { payments: cu.payments.slice() } : {}), ...(Array.isArray(cu.confirms) ? { confirms: cu.confirms.slice() } : {}), ...(Array.isArray(cu.sources) ? { sources: cu.sources.slice() } : {}) }));
  }
  // the accounts page's own sales of a period (IBAccounts.sales — accounts_sales, cached per range): a Promise of its rows ([] when
  // the member may not see the accounts or the read failed)
  function salesOf(w, from, to) {
    const A = w.IBAccounts; if (!A || !A.sales) return Promise.resolve([]);
    const now = A.sales(from, to); if (Array.isArray(now)) return Promise.resolve(now);
    return new Promise((res) => {
      let done = false; const end = (v) => { if (done) return; done = true; try { w.document.removeEventListener('ib:accounts', on); } catch (e) { /* no document */ } clearTimeout(t); res(v); };
      const on = () => { const r = A.sales(from, to); if (Array.isArray(r)) end(r); else if (A.salesFailed && A.salesFailed(from, to)) end([]); };
      const t = setTimeout(() => end([]), 20000);
      try { w.document.addEventListener('ib:accounts', on); } catch (e) { end([]); return; }
      on(); // a member with no right to the accounts never loads: salesFailed stays false and sales() null — the timer ends it; a cached error ends now
      if (!done && A.can && A.can().view === 'N') end([]);
    });
  }
  // ---- the reads a report needs beyond the pages (IBAgentReady.needsOf — Safwat 29 Nov, decision 4), each under the member's own rights
  // (RLS): a read refused or failed leaves its rows empty
  const LIMIT = 2000;
  const FETCH = {
    orderEvents: async (cl, s) => { const r = await cl.from('order_events').select('id, at, order_id, item_id, actor, kind, old_value, new_value').eq('source', 'user').order('at', { ascending: false }).limit(LIMIT); if (!r.error) s.orderEvents = r.data || []; },
    deletedOrders: async (cl, s) => { const r = await cl.from('orders').select('id, number, customer_name, status, deleted_at, delete_reason').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }).limit(1000); if (!r.error) s.deletedOrders = r.data || []; },
    removedLines: async (cl, s) => { const r = await cl.from('order_items').select('id, order_id, vendor_id, name, sku, qty, updated_at').eq('removed', true).order('updated_at', { ascending: false }).limit(1000); if (!r.error) s.removedLines = r.data || []; },
    log: async (cl, s) => { const A = (root || {}).IBAgentReady; const acts = A && A.LOG_ACTS ? A.LOG_ACTS : []; if (!acts.length) return;
      const r = await cl.from('activity_log').select('id, at, actor, action, entity, entity_id, new_value').in('action', acts).order('at', { ascending: false }).limit(LIMIT); if (!r.error) s.log = r.data || []; },
    mkt: async (cl, s) => { const [sg, ps, tr, cp] = await Promise.all([cl.from('mkt_suggestions').select('id, platform, kind, campaign_name, title, status, created_at').order('created_at', { ascending: false }).limit(500),
      cl.from('mkt_posts').select('id, name, platform, kind, src, published_at, deleted_at, views, reach, likes, comments, shares, eng').not('published_at', 'is', null).order('published_at', { ascending: false }).limit(500),
      cl.from('mkt_trends').select('id, title, platform, found_at').order('found_at', { ascending: false }).limit(500),
      cl.from('mkt_campaigns').select('id, name, created_at, archived_at').order('created_at', { ascending: false }).limit(500)]);
      s.suggestions = sg.error ? [] : sg.data || []; s.posts = ps.error ? [] : ps.data || []; s.trends = tr.error ? [] : tr.data || []; s.campaigns = cp.error ? [] : cp.data || []; },
    // the maker portal's requests (0287 — under RLS: vendors.view, the bank kind behind vendor_bank; before 0287 nothing)
    portal: async (cl, s) => { const r = await cl.from('portal_requests').select('id, vendor_id, kind, summary, status, created_at').order('created_at', { ascending: false }).limit(1000); s.portalRequests = r.error ? [] : r.data || []; },
    // the competitors' ads the system stored (0191 — before it the table is not there: nothing) — names, titles and days only
    rival: async (cl, s) => { const r = await cl.from('mkt_rival_ads').select('id, page_name, title, started_on, found_at').order('found_at', { ascending: false }).limit(500); s.rivalAds = r.error ? [] : r.data || []; },
    // the admin's links (settings-admin status): a key whose last test failed — names and the error's code only
    links: async (cl, s) => { const S = (root || {}).IBSettings; if (!S || !S.links) return; const r = await S.links(); if (!r || !r.ok) return;
      s.links = Object.entries(r.links || {}).map(([k, v]) => ({ name: LINK_NAME[k] || k, down: !!(v && v.test && v.test.ok === false), why: v && v.test && v.test.error ? String(v.test.error).slice(0, 40) : '', at: v && v.test ? v.test.at || '' : '' })); },
    // the faults (the engine's faultsSince on the member's rows): the screen's crashes (activity_log app.crash — never its text) and the
    // site's sync errors (woo_sync_log)
    faults: async (cl, s) => { const [a, l] = await Promise.all([cl.from('activity_log').select('id, at, new_value').eq('action', 'app.crash').order('at', { ascending: false }).limit(500),
      cl.from('woo_sync_log').select('id, at, kind, direction, entity, action').eq('result', 'error').order('at', { ascending: false }).limit(500)]);
      s.faults = (a.error ? [] : (a.data || []).map((x) => ({ source: 'أخطاء الشاشة', what: x.new_value && x.new_value.kind ? String(x.new_value.kind).slice(0, 30) : 'خطأ', at: x.at })))
        .concat(l.error ? [] : (l.data || []).map((x) => ({ source: 'مزامنة الموقع', what: [x.kind, x.direction, x.entity, x.action].filter(Boolean).join(' · '), at: x.at }))); },
  };
  // «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): the shipments under the member's own rights (order_tracking — orders.view),
  // the open ones and the ones whose stage started inside the report's period (30 days when none) — the «التتبع» tab's own rules and names
  FETCH.ships = async (cl, s, range) => { const w = root || {}; const S = w.IBShipping; const T = w.IBTracking;
    const today = String(s.today || '').slice(0, 10) || new Date().toISOString().slice(0, 10); const to = range && range.to ? range.to : today;
    const from = range && range.from ? range.from : new Date(Date.parse(to + 'T00:00:00Z') - 30 * 86400000).toISOString().slice(0, 10);
    const cols = 'order_id, company, tracking, stage, carrier_state, stage_at, started_at, finished_at';
    const [a, b] = await Promise.all([cl.from('order_tracking').select(cols).is('finished_at', null).limit(LIMIT),
      cl.from('order_tracking').select(cols).not('finished_at', 'is', null).gte('stage_at', from + 'T00:00:00Z').lte('stage_at', to + 'T23:59:59Z').limit(LIMIT)]);
    const seenO = new Set(); const L = (a.error ? [] : a.data || []).concat(b.error ? [] : b.data || []).filter((r) => { const k = String(r.order_id); if (seenO.has(k)) return false; seenO.add(k); return true; }); const now = Date.now(); const D = 86400000;
    const daysIn = (r) => { const t = Date.parse(r.stage_at || r.started_at || ''); return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / D)) : 0; };
    const stuckDays = T && T.STUCK_DAYS ? T.STUCK_DAYS : 3; const DONE = T && T.DONE ? T.DONE : ['delivered', 'returned', 'lost', 'damaged', 'cancelled'];
    const O = new Map(arr(s.orders).map((o) => [String(o.id), o]));
    s.shipRows = L.map((r) => { const o = O.get(String(r.order_id)); const nm = T && T.nameOf ? T.nameOf(r.order_id) : null; const co = S && S.get ? S.get(r.company) : null; const done = !!r.finished_at || DONE.includes(r.stage);
      return { order: r.order_id, customer: (o && o.customer) || (nm && nm.name) || '', company: (co && co.name) || r.company || '', stage: r.stage || '', stageName: r.stage && S && S.stageName ? S.stageName(r.stage) : r.carrier_state || '',
        carrier: r.carrier_state || '', tracking: r.tracking || '', at: r.stage_at || r.started_at || '', days: daysIn(r), done, stuck: !done && (r.stage === 'failed' || daysIn(r) > stuckDays), makers: o ? arr(o.vendors) : [] }; });
    s.shipRange = { from, to }; };
  // Safwat 1 Dec [#2, #3] (dec1-requests 4.2 / 4.3): the customers (the customer-service adapter, loaded when it is not yet) and the sales
  // of the report's period by the accounts page's own function — `range` { from, to } is the period asked (none = every day)
  // a first read already on its way (the customer-service adapter loading — 1,835 customers on the live site take seconds): its
  // answer is waited for, up to 15 s — a saved card drawn meanwhile read no customer at all and kept that 0 for its minute (Instinct's
  // review, 26 Dec — 2026-12-26-dashboard-roles-tiles.md PR2). A reload of a list already held (the light one) is not waited for
  const settled = (A, ms) => new Promise((res) => { const t0 = Date.now(); const tick = () => (A.state() !== 'loading' || Date.now() - t0 >= ms ? res() : setTimeout(tick, 150)); tick(); });
  FETCH.customers = async (cl, s) => { const w = root || {}; const A = w.IBCS; if (!A) return;
    if (A.state && A.state() === 'idle' && A.load) { try { await A.load(); } catch (e) { /* its rows stay empty */ } }
    else if (A.state && A.state() === 'loading' && !(A.data && Array.isArray(A.data.customers) && A.data.customers.length)) await settled(A, 15000);
    s.customers = customersOf(w); };
  FETCH.sales = async (cl, s, range) => { const w = root || {}; const D = w.IbtekrDomain; if (!D || !D.liveSeed) return;
    let r = range && range.from && range.to ? range : null; if (!r && D.presetRange) { try { r = D.presetRange('max', s.today); } catch (e) { r = null; } } if (!r) return;
    const rows = await salesOf(w, r.from, r.to); s.salesSeed = D.liveSeed({ sales: rows }); s.salesRange = { from: r.from, to: r.to }; };
  // «الرد الآلي» (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-autoreply-alerts.md): the page's own data under the member's rights
  // (IBAutoReply — the approvals he may see, what was learned, the engine's log of the report's period, 30 days when none — 90 at most);
  // kept without a customer's words or a reply's text: a title, who asked, the channel, the kind and the code
  FETCH.autoreply = async (cl, s, range) => { const w = root || {}; const A = w.IBAutoReply; if (!A || !A.load) return;
    if (A.state && A.state() !== 'ready') { try { await A.load(); } catch (e) { /* its rows stay empty */ } }
    const today = String(s.today || '').slice(0, 10); const to = range && range.to ? range.to : today;
    const from = range && range.from ? range.from : new Date(Date.parse(to + 'T00:00:00Z') - 30 * 86400000).toISOString().slice(0, 10);
    if (A.ensureRuns && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)) { try { await A.ensureRuns(from, to); } catch (e) { /* the window read so far */ } }
    s.arApprovals = (A.approvals ? A.approvals() : []).map((a) => ({ title: a.title, party: a.party, aud: a.aud, status: a.status, timeout: a.timeout_at, at: a.created_at, decidedBy: a.decided_by }));
    s.arLearned = (A.learned ? A.learned() : []).map((x) => ({ aud: x.aud, how: x.how, status: x.status, at: x.created_at }));
    s.arRuns = (A.runs ? A.runs() : []).map((x) => ({ at: x.at, aud: x.aud, channel: x.channel, conv: x.conversation_id, item: x.item_id, what: x.what, result: x.result, code: x.code }));
    const ch = w.IBCS && w.IBCS.data && w.IBCS.data.channels ? w.IBCS.data.channels : {};
    s.arChannel = (id) => { const c = ch && ch[id]; return (c && c.name) || id || '—'; }; // its name — never its number
  };
  const LINK_NAME = { woo: 'الموقع (WooCommerce)', anthropic: 'Claude', openai: 'OpenAI', gemini: 'Gemini', elevenlabs: 'ElevenLabs', higgsfield: 'Higgsfield', magnific_api: 'Magnific', resend: 'الإيميل (Resend)', bosta: 'بوسطة' };
  /** gather() and the server reads the report's parts need — a Promise of the sources. */
  async function gatherFor(parts, range) {
    const w = root || {}; const s = gather(); const A = w.IBAgentReady; const cl = w.IBSupabase && w.IBSupabase.client; if (!A || !A.needsOf || !cl) return s;
    const need = new Set(); for (const p of Array.isArray(parts) ? parts : []) for (const st of Array.isArray(p.states) ? p.states : [p.state]) for (const k of A.needsOf({ element: p.element, type: p.type, state: st })) need.add(k);
    await Promise.all([...need].map((k) => (FETCH[k] ? FETCH[k](cl, s, range || null).catch(() => { /* its rows stay empty */ }) : null)));
    return s;
  }
  function open(key, label) {
    const w = root || {}; const U = w.IBUI; const K = w.IBKit; if (!U || !U.Modal) return false;
    // the shipments' rows load with the «التتبع» tab: not opened yet = they load first (under the member's rights), then the popup
    const T = w.IBTracking; const SC = w.IBShipping;
    if (/^ship_/.test(key) && has(key) && !open.waited) { const waits = [];
      if (T && T.ensure && T.state && T.state() !== 'ready') waits.push(T.ensure()); if (SC && SC.load && SC.ready && !SC.ready()) waits.push(SC.load()); // the companies' names
      if (waits.length) { const again = () => { open.waited = true; try { open(key, label); } finally { open.waited = false; } }; Promise.all(waits).then(again, again); return true; } }
    const r = rowsOf(key, gather()); const g = go(key); if (!r) return false;
    const { h, Button } = U; const title = r.title || label || 'التفاصيل';
    const sub = r.rows.length ? r.rows.length + (r.rows.length === 1 ? ' صف' : ' صفوف') : '';
    const table = r.rows.length ? h('div', { class: 'scroll-x' }, h('table', { class: 'tbl-v2 ag-det-tbl', 'data-ag-det-tbl': '' },
      h('thead', null, h('tr', null, r.headers.map((x) => h('th', null, x)))),
      h('tbody', null, r.rows.map((row) => h('tr', null, row.map((c) => h('td', null, typeof c === 'number' && K && K.n0 ? K.n0(c) : String(c))))))))
      : h('p', { class: 't-small help', 'data-ag-det-empty': '' }, 'مفيش صفوف تقدر تشوفها هنا دلوقتي — الرقم اتعدّ على السيرفر، وممكن الصفحة لسه بتتحمّل أو مش من صلاحياتك.');
    const share = () => { if (!w.IBShare) return; w.IBShare.open({ title, sub: sub, name: title, headers: r.headers, rows: r.rows }); };
    let m = null;
    const foot = [Button({ label: 'اقفل', onClick: () => m.close() })]
      .concat(g ? [Button({ label: 'افتح ' + g.label, attrs: { 'data-ag-det-go': g.hash }, onClick: () => { m.close(); w.location.hash = g.hash; } })] : [])
      .concat(r.rows.length && w.IBShare ? [Button({ type: 'primary', icon: 'share', label: 'مشاركة', attrs: { 'data-ag-det-share': '' }, onClick: share })] : []);
    m = U.Modal({ title, body: [sub ? h('p', { class: 't-small help', style: 'margin:0 0 8px' }, sub) : null, table].filter(Boolean), footer: foot });
    if (m && m.el) { m.el.classList.add('wide'); m.el.setAttribute('data-ag-det', key); }
    return true;
  }
  /** One order by its number, from the rows the chat already holds (the live test 26 Dec, المدير 5 — «أوردر 184458 حالته إيه؟»): the
   *  orders page's own row, never a read and never the model. */
  function orderOf(s, id) {
    const k = String(id == null ? '' : id).trim(); if (!k) return null;
    return arr(s && s.orders).find((o) => String(o.id) === k) || null;
  }
  /** One order's shipment, from the «التتبع» rows the chat holds (التشغيل 5 — «أوردر 184458 اتشحن ولا لأ؟»); null = no shipment row. */
  function shipOf(s, id) {
    const k = String(id == null ? '' : id).trim(); if (!k) return null;
    const L = arr(s && s.ships).filter((r) => String(r.order) === k);
    if (!L.length) return null;
    return L.find((r) => !r.done) || L[0]; // the open one first, else the last that ended
  }
  return Object.freeze({ has, go, rowsOf, open, gather, gatherFor, lateVendorsOf, makerLate, lateTop, orderOf, shipOf, _test: { READ, GO, FETCH } });
});
