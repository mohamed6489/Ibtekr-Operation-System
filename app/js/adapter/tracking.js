// «التتبع» (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 3, decisions 1, 2, 7, 8): an order's shipment to its
// customer and the stage it is at (order_tracking — 0236; the server writes, orders.view reads). The tab shows every open shipment and
// the finished ones (delivered · returned · lost · cancelled) to the end of their week (decision 2 — the week of «الإعدادات › عام»), then
// they go. The maker's pickup to the warehouse is no shipment here (decision 7). The order's own name and status come from the orders
// page (OrdersApp.get); an order the page does not hold (an archived one) is read once from orders_v — name and status only, never a
// phone or an address. The «orders» live signal (0236's triggers, by order id) reads the rows again.
(function () {
  'use strict';
  const COLS = 'order_id, company, tracking, link, stage, carrier_state, stage_at, note, started_at, finished_at';
  const DONE = ['delivered', 'returned', 'lost', 'cancelled'];
  const STUCK_DAYS = 3; // decision 15: a shipment standing more than 3 days in one stage
  const DAY = 86400000;
  // the cards (decision 8): every one a filter of the table; the member hides / orders them in «تخصيص التقارير»
  const CARDS = Object.freeze([
    { id: 'all', label: 'كل الشحنات', note: 'المفتوحة واللي خلصت الأسبوع ده' },
    { id: 'waiting', label: 'مستني المندوب', note: 'اتعملت البوليصة ولسه ماتستلمتش' },
    { id: 'road', label: 'في الطريق', note: 'اتستلمت منا وفي الطريق' },
    { id: 'out', label: 'خرجت للتوصيل', note: 'مع المندوب النهارده' },
    { id: 'problem', label: 'متأخر / مشكلة', note: 'محاولة فاشلة أو واقفة أكتر من ' + STUCK_DAYS + ' أيام' },
    { id: 'delivered', label: 'اتسلّمت الأسبوع ده', note: 'اتسلّمت للعميل' },
    { id: 'back', label: 'مرتجع', note: 'في الطريق لينا أو رجعت' },
    { id: 'lost', label: 'ضاعت / اتلغت', note: 'الأسبوع ده' },
  ]);
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const emit = () => quiet(() => document.dispatchEvent(new CustomEvent('ib:tracking')));

  // ---------- the pure rules (tests/adapter/tracking.test.mjs) ----------
  const cairoDay = (t) => { const d = new Date(t); if (Number.isNaN(d.getTime())) return ''; return quiet(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)) || d.toISOString().slice(0, 10); };
  const addDays = (ymd, n) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // the first day of the week «now» is in (Cairo), the week starting on `startDay` (JS getDay: 6 = Saturday — the default)
  function weekStartDay(now, startDay) {
    const today = cairoDay(now); const dow = new Date(today + 'T12:00:00Z').getUTCDay(); const s = Number.isInteger(startDay) ? startDay : 6;
    return addDays(today, -((dow - s + 7) % 7));
  }
  const done = (r) => !!r.finished_at || DONE.includes(r.stage);
  // decision 2: open, or finished inside this week
  const keep = (r, weekStart) => !r.finished_at || cairoDay(r.finished_at) >= weekStart;
  const daysIn = (r, now) => { const t = Date.parse(r.stage_at || r.started_at || ''); return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / DAY)) : 0; };
  const stuck = (r, now) => !done(r) && daysIn(r, now) > STUCK_DAYS;
  // the cards a shipment counts in (besides «all»)
  function cardsOf(r, now) {
    const out = ['all']; const s = r.stage;
    if (s === 'label' || s === 'waiting') out.push('waiting');
    else if (s === 'picked' || s === 'transit') out.push('road');
    else if (s === 'out') out.push('out');
    else if (s === 'delivered') out.push('delivered');
    else if (s === 'returning' || s === 'returned') out.push('back');
    else if (s === 'lost' || s === 'cancelled') out.push('lost');
    if (s === 'failed' || stuck(r, now)) out.push('problem');
    return out;
  }
  function counts(list, now) { const n = {}; CARDS.forEach((k) => { n[k.id] = 0; }); list.forEach((r) => cardsOf(r, now).forEach((k) => { n[k] += 1; })); return n; }

  // ---------- the rows ----------
  let rows = []; let st = 'idle'; let loading = null; const names = new Map(); // order id → { name, status } read from orders_v
  const weekStart = () => weekStartDay(Date.now(), quiet(() => window.IBSettings.weekStart()));
  const shape = (r) => ({ order_id: String(r.order_id), company: String(r.company || ''), tracking: r.tracking || '', link: typeof r.link === 'string' && /^https:\/\//.test(r.link) ? r.link : '',
    stage: r.stage || null, carrier_state: r.carrier_state || '', stage_at: r.stage_at || r.started_at || null, note: r.note || '', started_at: r.started_at || null, finished_at: r.finished_at || null });
  async function readNames(cl) {
    const O = window.OrdersApp; const want = rows.map((r) => r.order_id).filter((id) => !names.has(id) && !(O && O.get && quiet(() => O.get(id)))).slice(0, 200);
    if (!want.length) return;
    try {
      const { data, error } = await cl.from('orders_v').select('id, customer_name, status').in('id', want.map(Number));
      if (!error && Array.isArray(data)) data.forEach((o) => names.set(String(o.id), { name: String(o.customer_name || ''), status: String(o.status || '') }));
    } catch (e) { /* the number shows alone */ }
  }
  function load() {
    const cl = c(); if (!cl) { st = 'ready'; return Promise.resolve(rows); }
    if (loading) return loading;
    if (st !== 'ready') st = 'loading';
    loading = (async () => {
      try {
        const from = addDays(weekStart(), -1); // a day before (Cairo is ahead of UTC); the exact day is checked here
        const { data, error } = await cl.from('order_tracking').select(COLS).or('finished_at.is.null,finished_at.gte.' + from + 'T00:00:00Z').order('stage_at', { ascending: false }).limit(2000);
        if (error) { if (st !== 'ready') st = 'error'; } else { const ws = weekStart(); rows = (data || []).map(shape).filter((r) => keep(r, ws)); st = 'ready'; await readNames(cl); }
      } catch (e) { if (st !== 'ready') st = 'error'; }
      loading = null; emit(); return rows;
    })();
    return loading;
  }
  const ensure = () => (st === 'idle' || st === 'error' ? load() : Promise.resolve(rows));
  const list = () => rows.slice();
  const nameOf = (id) => { const O = window.OrdersApp; const o = O && O.get ? quiet(() => O.get(String(id))) : null; if (o) return { name: o.name || '', status: o.stc || o.st || '' }; return names.get(String(id)) || null; };

  quiet(() => { if (window.IBLive && window.IBLive.on) window.IBLive.on('orders', () => (st === 'ready' ? load() : null)); });
  // the sign-out (IBOrders back to idle): nothing kept
  quiet(() => document.addEventListener('ib:orders', () => { const O = window.IBOrders; if (O && O.state && O.state() === 'idle' && st !== 'idle') { rows = []; names.clear(); st = 'idle'; loading = null; emit(); } }));

  window.IBTracking = { CARDS, DONE, STUCK_DAYS, load, ensure, list, state: () => st, nameOf, weekStart, count: () => rows.length,
    cardsOf, counts, daysIn, stuck, keep, done, weekStartDay, cairoDay };
})();
