// «التتبع» (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 3, decisions 1, 2, 7, 8): an order's shipment to its
// customer and the stage it is at (order_tracking — 0236; the server writes, orders.view reads). The tab shows every open shipment and
// the finished ones (delivered · returned · lost · cancelled) to the end of their week (decision 2 — the week of «الإعدادات › عام»), then
// they go. The maker's pickup to the warehouse is no shipment here (decision 7). The order's own name and status come from the orders
// page (OrdersApp.get / IBOrders.data); an order the page does not hold (an archived one) is read once from orders_v. Decision 40 (Safwat
// 22 Dec — the table like Bosta's): the order's phone too (orders_v's own — masked without sensitive.customer_phone, as the orders page
// shows it), its governorate and area, its payment and cash — never the address line. The «orders» live signal (0236's triggers, by
// order id) reads the rows again.
(function () {
  'use strict';
  // 0268 (ship-money-pickup ب1): a shipment is the whole order (vendor_id null — every shipment before, and Bosta's) or one maker's part of a
  // group order; `key` = the order, or «order~maker» for a part — the row's own id in the tab
  const COLS_0268 = 'order_id, vendor_id, company, tracking, link, stage, carrier_state, stage_at, note, started_at, finished_at, pay, pay_amount';
  // 0286 (decision 40): the carrier's own info — the package's words and weight, the attempts, the promised days, the cash, its times and
  // the drop-off's area
  const INFO_COLS = 'pkg_size, pkg_type, pkg_handling, pkg_weight, attempts, promise_at, promise_max_at, promise_late, carrier_cod, carrier_created_at, carrier_updated_at, area_city, area_zone, info_at';
  const COLS = COLS_0268 + ', ' + INFO_COLS;
  const COLS_OLD = 'order_id, company, tracking, link, stage, carrier_state, stage_at, note, started_at, finished_at';
  const DONE = ['delivered', 'returned', 'lost', 'damaged', 'cancelled'];
  const STUCK_DAYS = 3; // decision 15: a shipment standing more than 3 days in one stage
  const DAY = 86400000;
  // the cards (decision 8): every one a filter of the table; the member hides / orders them in «تخصيص التقارير»
  const CARDS = Object.freeze([
    // decision 27: «كل الشحنات» starts hidden — the short reports hold 8 number cards, and «تالفة» is the ninth; its count is on the tab
    // and over the table, and «تخصيص التقارير» shows it again
    { id: 'all', label: 'كل الشحنات', note: 'المفتوحة واللي خلصت الأسبوع ده', off: true },
    // decision 36 (Safwat 19 Dec — «مرحلتين»): a shipment on Bosta nobody asked a courier for yet, apart from «مستني المندوب»
    { id: 'nopickup', label: 'لسه مفيش بيك أب', note: 'اتسجّلت على بوسطة ومحدش طلب مندوب' },
    { id: 'waiting', label: 'مستني المندوب', note: 'طلبنا مندوب ولسه ماستلمش' },
    { id: 'road', label: 'في الطريق', note: 'اتستلمت منا وفي الطريق' },
    { id: 'out', label: 'خرجت للتوصيل', note: 'مع المندوب النهارده' },
    { id: 'problem', label: 'متأخر / مشكلة', note: 'محاولة فاشلة أو واقفة أكتر من ' + STUCK_DAYS + ' أيام' },
    { id: 'delivered', label: 'اتسلّمت الأسبوع ده', note: 'اتسلّمت للعميل' },
    { id: 'back', label: 'مرتجع', note: 'في الطريق لينا أو رجعت' },
    // decision 36: the order's status and its shipment say two different things — the row says why, the member fixes one of them
    { id: 'review', label: 'محتاج مراجعة', note: 'حالة الأوردر مش ماشية مع الشحنة' },
    // decision 36: the short reports hold 8 number cards — «ضاعت / اتلغت» and «تالفة» start hidden («تخصيص التقارير» shows them)
    { id: 'lost', label: 'ضاعت / اتلغت', note: 'الأسبوع ده', off: true },
    { id: 'damaged', label: 'تالفة', note: 'الأسبوع ده — ممكن ترجع للمبتكر', off: true }, // decision 27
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
    if (s === 'label') out.push('nopickup');
    else if (s === 'waiting') out.push('waiting');
    else if (s === 'picked' || s === 'transit') out.push('road');
    else if (s === 'out') out.push('out');
    else if (s === 'delivered') out.push('delivered');
    else if (s === 'returning' || s === 'returned') out.push('back');
    else if (s === 'lost' || s === 'cancelled') out.push('lost');
    else if (s === 'damaged') out.push('damaged');
    if (s === 'failed' || stuck(r, now)) out.push('problem');
    if (reviewOf(r)) out.push('review');
    return out;
  }
  // decision 18: the table's own order — what needs a hand first: a failed attempt or a shipment standing too long, then an unknown word
  // from the company, then with the courier today, waiting for the courier, on the road, coming back; the finished ones last. Inside a
  // rank, the longest at its stage first. (The kit's «ترتيب» still sorts by any column.)
  function rank(r, now) {
    const s = r.stage;
    if (s === 'failed' || stuck(r, now) || reviewOf(r)) return 0;
    if (!s) return 1;
    return { out: 2, label: 3, waiting: 3, picked: 4, transit: 4, returning: 5, delivered: 6, returned: 7, damaged: 7, lost: 8, cancelled: 8 }[s] ?? 5;
  }
  const sorted = (list, now) => list.slice().sort((a, b) => (rank(a, now) - rank(b, now)) || (daysIn(b, now) - daysIn(a, now)) || (Number(b.order_id) - Number(a.order_id)));
  // «في المرحلة دي» in Egyptian: النهارده · من يوم · من يومين · من 3 أيام … من 10 أيام · من 11 يوم
  const sinceText = (d) => (d <= 0 ? 'النهارده' : d === 1 ? 'من يوم' : d === 2 ? 'من يومين' : d <= 10 ? 'من ' + d + ' أيام' : 'من ' + d + ' يوم');
  // the days in a stage as people count them — Cairo's calendar days («النهارده» · «من امبارح» · «من يومين» …), the wording shown beside the
  // stage's date (a stage last night read «النهارده (22 ديسمبر)» after midnight); the logic — stuck, the order — keeps whole elapsed days
  // (daysIn: the server's own count, _shared/agent-facts.js)
  const sinceOf = (r, now) => { const d = cairoDay((r && (r.stage_at || r.started_at)) || ''); const t = cairoDay(now == null ? Date.now() : now);
    if (!d || !t) return sinceText(daysIn(r || {}, now)); const n = Math.max(0, Math.round((Date.parse(t) - Date.parse(d)) / DAY));
    return n === 1 ? 'من امبارح' : sinceText(n); };
  function counts(list, now) { const n = {}; CARDS.forEach((k) => { n[k.id] = 0; }); list.forEach((r) => cardsOf(r, now).forEach((k) => { n[k] += 1; })); return n; }

  // ---------- the rows ----------
  let rows = []; let st = 'idle'; let loading = null; const names = new Map(); // order id → { name, status } read from orders_v
  const weekStart = () => weekStartDay(Date.now(), quiet(() => window.IBSettings.weekStart()));
  const UUID = /^[0-9a-f-]{36}$/i;
  const keyOf = (orderId, vendorId) => String(orderId) + (vendorId ? '~' + vendorId : '');
  const shape = (r) => ({ order_id: String(r.order_id), vendor_id: UUID.test(String(r.vendor_id || '')) ? String(r.vendor_id) : null,
    key: keyOf(r.order_id, UUID.test(String(r.vendor_id || '')) ? String(r.vendor_id) : null), pay: r.pay || null, pay_amount: r.pay_amount == null ? null : Number(r.pay_amount),
    company: String(r.company || ''), tracking: r.tracking || '', link: typeof r.link === 'string' && /^https:\/\//.test(r.link) ? r.link : '',
    stage: r.stage || null, carrier_state: r.carrier_state || '', stage_at: r.stage_at || r.started_at || null, note: r.note || '', started_at: r.started_at || null, finished_at: r.finished_at || null,
    // decision 40 (0286): the carrier's own info — empty for a manual shipment and before the first read
    pkg_size: word(r.pkg_size, 40), pkg_type: word(r.pkg_type, 40), pkg_handling: word(r.pkg_handling, 40),
    pkg_weight: r.pkg_weight == null || !Number.isFinite(Number(r.pkg_weight)) ? null : Number(r.pkg_weight), attempts: intOr(r.attempts, 0),
    promise_at: isoOr(r.promise_at), promise_max_at: isoOr(r.promise_max_at), promise_late: typeof r.promise_late === 'boolean' ? r.promise_late : null,
    carrier_cod: r.carrier_cod == null || !Number.isFinite(Number(r.carrier_cod)) ? null : Number(r.carrier_cod),
    carrier_created_at: isoOr(r.carrier_created_at), carrier_updated_at: isoOr(r.carrier_updated_at), area_city: word(r.area_city, 60), area_zone: word(r.area_zone, 120), info_at: isoOr(r.info_at) });
  const word = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : '');
  const intOr = (v, lo) => { const n = Number(v); return v != null && Number.isInteger(n) && n >= lo && n <= 99 ? n : null; };
  const isoOr = (v) => (v && Number.isFinite(Date.parse(v)) ? String(v) : null);
  // decision 40: an order the orders page does not hold — its name, status, phone (orders_v's own, masked without the permission), the
  // governorate's code and the area, its payment and cash (orders_v — never the address line)
  const ORDER_COLS = 'id, customer_name, status, customer_phone, customer_state, customer_city, payment_method, total, deposit, bosta_cod';
  async function readNames(cl) {
    const want = rows.map((r) => r.order_id).filter((id) => !names.has(id) && !pageOrder(id)).slice(0, 200);
    if (!want.length) return;
    try {
      let { data, error } = await cl.from('orders_v').select(ORDER_COLS).in('id', want.map(Number));
      if (error) ({ data, error } = await cl.from('orders_v').select('id, customer_name, status').in('id', want.map(Number)));
      if (!error && Array.isArray(data)) data.forEach((o) => names.set(String(o.id), { name: String(o.customer_name || ''), status: String(o.status || ''), phone: String(o.customer_phone || ''),
        state: String(o.customer_state || ''), city: String(o.customer_city || ''), pay: String(o.payment_method || ''), tot: Number(o.total) || 0, dep: Number(o.deposit) || 0,
        bcod: o.bosta_cod == null || !Number.isFinite(Number(o.bosta_cod)) ? null : Number(o.bosta_cod) }));
    } catch (e) { /* the number shows alone */ }
  }
  // the orders page's own order (IBOrders — its data layer: the phone, governorate, area, payment and cash), or null
  function pageOrder(id) {
    const I = window.IBOrders; const d = I && I.data ? quiet(() => I.data()) : null; const list = d && Array.isArray(d.orders) ? d.orders : null;
    if (!list) { const O = window.OrdersApp; return O && O.get ? quiet(() => O.get(String(id))) || null : null; }
    return list.find((o) => o && o.id === String(id)) || null;
  }
  // task 4 (decision 11): a manual shipment whose money is recorded (0238 — order_tracking_money; before it, nothing is: the read fails quietly)
  async function readMoney(cl) {
    const ids = rows.filter((r) => r.stage === 'delivered' && !r.vendor_id).map((r) => Number(r.order_id)).slice(0, 500);
    rows.forEach((r) => { r.money = false; });
    if (!ids.length) return;
    try {
      const { data, error } = await cl.from('order_tracking_money').select('order_id, started_at').in('order_id', ids);
      if (error || !Array.isArray(data)) return;
      const done = new Set(data.map((m) => String(m.order_id) + '|' + Date.parse(m.started_at)));
      rows.forEach((r) => { r.money = !r.vendor_id && done.has(r.order_id + '|' + Date.parse(r.started_at || '')); });
    } catch (e) { /* no money marks */ }
  }
  function load() {
    const cl = c(); if (!cl) { st = 'ready'; return Promise.resolve(rows); }
    if (loading) return loading;
    if (st !== 'ready') st = 'loading';
    loading = (async () => {
      try {
        const from = addDays(weekStart(), -1); // a day before (Cairo is ahead of UTC); the exact day is checked here
        const q = (cols) => cl.from('order_tracking').select(cols).or('finished_at.is.null,finished_at.gte.' + from + 'T00:00:00Z').order('stage_at', { ascending: false }).limit(2000);
        let { data, error } = await q(COLS);
        if (error && /pkg_|attempts|promise_|carrier_|area_|info_at/.test(String(error.message || ''))) ({ data, error } = await q(COLS_0268)); // before 0286
        if (error && /vendor_id|pay/.test(String(error.message || ''))) ({ data, error } = await q(COLS_OLD)); // before 0268
        if (error) { if (st !== 'ready') st = 'error'; } else { const ws = weekStart(); rows = (data || []).map(shape).filter((r) => keep(r, ws)); st = 'ready'; await readNames(cl); await readMoney(cl); }
      } catch (e) { if (st !== 'ready') st = 'error'; }
      loading = null; emit(); return rows;
    })();
    return loading;
  }
  const ensure = () => (st === 'idle' || st === 'error' ? load() : Promise.resolve(rows));
  const nameOf = (id) => { const O = window.OrdersApp; const o = O && O.get ? quiet(() => O.get(String(id))) : null; if (o) return { name: o.name || '', status: o.stc || o.st || '', base: o.st || '' }; const n = names.get(String(id)); return n ? { name: n.name, status: n.status, base: n.status } : null; };
  // ---------- decision 40 (Safwat 22 Dec — the table like Bosta's): the cells' own values, pure (tests/adapter/tracking.test.mjs) ----------
  // the order's facts the table shows: { name, phone, state (the governorate's site code), city (the area), pay (payment method), tot, dep,
  // bcod (the cash sent to Bosta) } — the orders page's own order, else the one read from orders_v; null = not read yet
  function orderOf(id) {
    const a = pageOrder(id);
    if (a && a.payMethod !== undefined) return { name: a.name || '', phone: a.phone || '', state: a.state || '', city: a.city || '', pay: a.payMethod || '', tot: Number(a.tot) || 0, dep: Number(a.dep) || 0, bcod: a.bcod == null ? null : Number(a.bcod) };
    const n = names.get(String(id));
    if (n) return { name: n.name || '', phone: n.phone || '', state: n.state || '', city: n.city || '', pay: n.pay || '', tot: n.tot || 0, dep: n.dep || 0, bcod: n.bcod == null ? null : n.bcod };
    return a ? { name: a.name || '', phone: a.phone || '', state: '', city: a.city || '', pay: '', tot: Number(a.tot) || 0, dep: Number(a.dep) || 0, bcod: null } : null;
  }
  // the governorates by the site's codes (the Bosta plugin's list — woo_states holds their English names), in Arabic like Bosta's table
  const GOV_AR = Object.freeze({ 'EG-01': 'القاهرة', 'EG-02': 'الإسكندرية', 'EG-03': 'الساحل الشمالي', 'EG-04': 'البحيرة', 'EG-05': 'الدقهلية', 'EG-06': 'القليوبية', 'EG-07': 'الغربية',
    'EG-08': 'كفر الشيخ', 'EG-09': 'المنوفية', 'EG-10': 'الشرقية', 'EG-11': 'الإسماعيلية', 'EG-12': 'السويس', 'EG-13': 'بورسعيد', 'EG-14': 'دمياط', 'EG-15': 'الفيوم', 'EG-16': 'بني سويف',
    'EG-17': 'أسيوط', 'EG-18': 'سوهاج', 'EG-19': 'المنيا', 'EG-20': 'قنا', 'EG-21': 'أسوان', 'EG-22': 'الأقصر', 'EG-23': 'البحر الأحمر', 'EG-24': 'الوادي الجديد', 'EG-25': 'الجيزة',
    'EG-26': 'جنوب سيناء', 'EG-27': 'شمال سيناء', 'EG-28': 'مطروح' });
  const govName = (code) => GOV_AR[String(code || '').toUpperCase()] || String(code || '');
  // the area: Bosta's own names (its city · its zone - district) once read, else the order's governorate and area. Bosta spells a
  // governorate its own way («القاهره» · «الاسكندريه» · «البحر الاحمر» — read on live 22 Dec), so its city is shown by our name when it is
  // one of ours (one spelling in the cell and the filter — a manual shipment's governorate comes from the order); a zone stays Bosta's
  const fold = (w) => String(w || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, '');
  const GOV_FOLD = new Map(Object.values(GOV_AR).map((n) => [fold(n), n]));
  const govOf = (w) => GOV_FOLD.get(fold(w)) || String(w || '').trim();
  function areaOf(r) {
    const o = orderOf(r.order_id) || {};
    return { city: r.area_city ? govOf(r.area_city) : govName(o.state), zone: r.area_zone || o.city || '' };
  }
  // the cash the courier collects (the server's codOf — cash on delivery only, the total less the deposit); a maker's courier by how the
  // customer pays him (0268); Bosta's own amount once read (it may have changed there), else what was sent to Bosta
  const round2 = (n) => Math.round(n * 100) / 100;
  const codOf = (o) => (o && o.pay === 'cod' ? Math.max(0, round2((Number(o.tot) || 0) - (Number(o.dep) || 0))) : 0);
  function collectOf(r) {
    let v = null;
    if (r.pay) v = r.pay === 'maker' ? Math.max(0, Number(r.pay_amount) || 0) : 0;
    // Bosta's own amount once read — none there = nothing to collect (a return to origin: Bosta's table says «بدون تحصيل»)
    else if (r.company === 'bosta' && r.info_at) v = Math.max(0, Number(r.carrier_cod) || 0);
    else { const o = orderOf(r.order_id); if (o) v = r.company === 'bosta' && o.bcod != null ? Math.max(0, o.bcod) : codOf(o); }
    return v == null ? null : { amount: v, cod: v > 0 };
  }
  // the size Bosta's own table shows («حجم الشحنة» — Safwat's screenshot, 22 Dec): Bosta's delivery size — «Normal», «Light Bulky» or
  // «Heavy Bulky» (its API's own list of a delivery's sizes) — a bulky package by its package word, any other «شحنة خفيفة» (what Bosta's
  // table says for every delivery of ours: packageType «Small», which it writes «صغيرة» under the type). The handling option on a delivery
  // («OPEN» on every one — the customer may open it) is not a size. The cell's title: the package word in Arabic and the weight.
  const SIZE_AR = Object.freeze({ 'small': 'صغيرة', 'medium': 'متوسطة', 'large': 'كبيرة', 'x-large': 'كبيرة جدًا', 'light bulky': 'شحنة خفيفة كبيرة', 'heavy bulky': 'شحنة تقيلة كبيرة',
    'parcel': 'طرد', 'document': 'مستند', 'normal': 'شحنة خفيفة', 'light': 'شحنة خفيفة', 'heavy': 'شحنة تقيلة', 'fragile': 'قابلة للكسر' });
  const NORMAL_WORD = 'شحنة خفيفة';
  const sizeWord = (w) => { const k = String(w || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
    return SIZE_AR[k] || SIZE_AR[k.replace(/ /g, '-')] || (/\blight\b/.test(k) && !/bulky/.test(k) ? SIZE_AR.light : /\bheavy\b/.test(k) && !/bulky/.test(k) ? SIZE_AR.heavy : '') || String(w || ''); };
  function sizeOf(r) {
    const type = String(r.pkg_type || '').trim(); const bulky = /bulky/i.test(type);
    const key = bulky ? type : String(r.pkg_size || type).trim();
    if (!key) return null;
    const kg = Number(r.pkg_weight); const pkg = bulky ? '' : sizeWord(key);
    const note = [pkg && pkg !== NORMAL_WORD ? pkg : '', Number.isFinite(kg) && kg > 0 && r.pkg_weight != null ? String(kg).replace(/\.0+$/, '') + ' كجم' : ''].filter(Boolean).join(' · ');
    return { key, word: bulky ? sizeWord(type) : NORMAL_WORD, note, bulky };
  }
  // the delivery attempts: Bosta's count of 3 (its own table — numberOfAttempts on a delivery is the count again, not the most); the tone by the count
  const ATTEMPTS_DEFAULT = 3;
  function attemptsOf(r) {
    if (r.attempts == null) return null;
    const max = Math.max(ATTEMPTS_DEFAULT, r.attempts); const n = r.attempts; // Bosta's table: «2/3» — of 3 always (the business's own number)
    return { n, max, tone: n <= 0 ? 'none' : n === 1 ? 'ok' : n >= max ? 'bad' : 'warn' };
  }
  // a day the way Bosta's table says it, in Egyptian: «النهارده» · «بكرة» · «امبارح» · «الخميس، 24 ديسمبر» (Cairo); the time «8:59 م».
  // opts.short (the table's narrow cells): a day in the coming week by its name only («الخميس»), any other by its date («24 ديسمبر»);
  // the whole day stays in the cell's title (dayFull)
  const fmt = (t, o) => quiet(() => new Intl.DateTimeFormat('ar-EG-u-nu-latn', Object.assign({ timeZone: 'Africa/Cairo' }, o)).format(t));
  function dayWord(iso, now, opts = {}) {
    const d = iso ? cairoDay(iso) : ''; if (!d) return ''; const today = cairoDay(now == null ? Date.now() : now);
    if (d === today) return 'النهارده'; if (d === addDays(today, 1)) return 'بكرة'; if (d === addDays(today, -1)) return 'امبارح';
    const t = new Date(iso); const year = d.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {};
    if (opts.short) return (d > today && d <= addDays(today, 6) ? fmt(t, { weekday: 'long' }) : fmt(t, Object.assign({ day: 'numeric', month: 'long' }, year))) || d;
    return fmt(t, Object.assign({ weekday: 'long', day: 'numeric', month: 'long' }, year)) || d;
  }
  const timeText = (iso) => { const t = new Date(iso || ''); if (Number.isNaN(t.getTime())) return '';
    return fmt(t, { hour: 'numeric', minute: '2-digit', hour12: true }) || ''; };
  // the whole day and time for a cell's title: «الخميس، 24 ديسمبر 2026 · 8:59 م»
  const dayFull = (iso) => { const t = new Date(iso || ''); if (Number.isNaN(t.getTime())) return '';
    return (fmt(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) || '') + ' · ' + timeText(iso); };
  // the promised delivery: its day, its latest («بحد أقصى …» — when it is another day), and late / past the latest
  // decision 43 (Safwat 23 Dec — «أيوه خليه شرطة»): only while the shipment heads to the customer. Once it is done (delivered · back ·
  // lost · damaged · cancelled) or coming back to us (returning, or its order cancelled after it went out — waitsBack) Bosta's day is
  // no promise of ours: null — «—» in the table, no line in «سجل الشحنة», «من غير ميعاد» in the filter, last in the sort
  const toCustomer = (r) => !done(r) && r.stage !== 'returning' && !waitsBack(r);
  function promiseOf(r, now, opts = {}) {
    if (!r.promise_at || !toCustomer(r)) return null; const t = now == null ? Date.now() : now; const today = cairoDay(t); const day = cairoDay(r.promise_at);
    const maxDay = r.promise_max_at ? cairoDay(r.promise_max_at) : '';
    return { day: dayWord(r.promise_at, t, opts), max: maxDay && maxDay !== day ? dayWord(r.promise_max_at, t, opts) : '',
      late: r.promise_late === true || today > day, over: !!maxDay && today > maxDay };
  }
  // the shipment's own times: made (Bosta's own once read, else when it opened here) and its last change (Bosta's, else its stage's)
  const createdOf = (r) => r.carrier_created_at || r.started_at || r.stage_at || null;
  const updatedOf = (r) => { const a = Date.parse(r.carrier_updated_at || ''); const b = Date.parse(r.stage_at || r.started_at || ''); if (!Number.isFinite(a)) return r.stage_at || r.started_at || null; return Number.isFinite(b) && b > a ? r.stage_at : r.carrier_updated_at; };
  // decision 40: the table opens newest first (Bosta's own order — by the day it was made); the kit's «ترتيب» changes it
  const newest = (list) => list.slice().sort((a, b) => (Date.parse(createdOf(b) || '') || 0) - (Date.parse(createdOf(a) || '') || 0) || (Number(b.order_id) - Number(a.order_id)));

  // decision 24 (Safwat 14 Dec — «يتشال لما نسجل السبب … نفس نظام الاوردرات»): a shipment whose order reached a final status (its base
  // status: مكتمل · ملغي · استرجاع · فشل — a custom status counts as its base) leaves the tab at once. The order's status comes from the
  // orders page (OrdersApp.get), else orders_v — an order not read yet stays.
  const FINAL = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
  // decision 26 (Safwat 14 Dec — «خلي الملغي يفضل لحد ما المرتجع يوصل»): a cancelled order whose shipment is still open (coming back,
  // or not there yet) stays until the shipment ends; the other final statuses leave at once.
  // decision 36 (Safwat 19 Dec — «ملغي من غير ما يطلع تتشال علطول - لكن ملغي بس هترجع مرتجع تفضل و تتكتب مرتجع مش ملغي»): a cancelled
  // order whose shipment never left with the courier (no stage yet · «لسه مفيش بيك أب» · «مستني المندوب» · «اتلغت») leaves the tab at
  // once — the pull stops it on Bosta (decisions 29 / 35); one whose shipment went out with the courier is coming back — it stays, said
  // «مرتجع», until it arrives. A completed / refunded / failed order whose shipment is still open stays too, «محتاج مراجعة» (reviewOf).
  const WENT_OUT = ['picked', 'transit', 'out', 'failed', 'returning'];
  const waitsBack = (r) => { const o = nameOf(r.order_id); return !!(o && o.base === 'ملغي' && !done(r) && WENT_OUT.includes(r.stage)); };
  const closed = (id, r) => { const o = nameOf(id); if (!o || !FINAL.includes(o.base)) return false; const s = r || of(id);
    if (o.base === 'ملغي') return !(s && waitsBack(s));
    return !(s && !done(s)); };
  // decision 36: the order's status and its shipment disagree — { code, status } or null. The member fixes the order (⋮ «غيّر حالة
  // الأوردر») or closes the shipment (⋮ «الغي الشحنة على بوسطة» / «غيّر المرحلة»); nothing is fixed by itself.
  //   final_open  — مكتمل / استرجاع / فشل and the shipment still open
  //   ship_ended  — قيد الشحن and the shipment came back / lost / damaged / cancelled
  //   ship_early  — قيد الشحن and the courier has not taken the shipment yet
  //   held_open   — معلّق / قيد الانتظار and the shipment open
  function reviewOf(r) {
    const o = r && nameOf(r.order_id); if (!o) return null; const b = o.base;
    if (['مكتمل', 'استرجاع', 'فشل'].includes(b) && !done(r)) return { code: 'final_open', status: b };
    if (b === 'قيد الشحن' && ['returned', 'lost', 'damaged', 'cancelled'].includes(r.stage)) return { code: 'ship_ended', status: b };
    if (b === 'قيد الشحن' && ['label', 'waiting'].includes(r.stage)) return { code: 'ship_early', status: b };
    if ((b === 'معلّق' || b === 'قيد الانتظار') && !done(r)) return { code: 'held_open', status: b };
    return null;
  }
  const list = () => rows.filter((r) => !closed(r.order_id, r));
  // decision 24: the row's ⋮ «order status» item follows the shipment's stage — delivered: «حوّله لمكتمل» (the orders page's own «قيّم
  // العميل»); coming back / back: «ملغي» with its reason (the server counts it «مرتجع» — 0244's came_back from the stage); lost: «ملغي»
  // with its reason; the shipment cancelled: «ملغي». Any other stage: «حوّله لمكتمل» locked — the shipment is not delivered yet.
  function nextStatus(stage) {
    if (stage === 'delivered') return { to: 'مكتمل', label: 'حوّله لمكتمل' };
    if (stage === 'returning' || stage === 'returned') return { to: 'ملغي', label: 'حوّله لملغي (مرتجع)' };
    if (stage === 'lost') return { to: 'ملغي', label: 'حوّله لملغي (الشحنة ضاعت)' };
    if (stage === 'cancelled') return { to: 'ملغي', label: 'حوّله لملغي (الشحنة اتلغت)' };
    // decision 27 (Safwat 14 Dec — «هنعمل تعديل حالة الاوردر بشكل عام و اقدر اغيرها حسب اللي حصل»): damaged — the member picks any status
    if (stage === 'damaged') return { to: null, label: 'غيّر حالة الأوردر', general: true };
    return { to: 'مكتمل', label: 'حوّله لمكتمل', locked: true, hint: 'الشحنة لسه ماتسلّمتش للعميل' };
  }

  // ---------- the writes (task 4 — 0238): «شحن مع…», the stage of a manual shipment, its money ----------
  const reasonOf = (e) => { const code = String((e && e.code) || ''); const msg = String((e && e.message) || '');
    if (code === '42501') return { reason: msg === 'archived' ? 'archived' : 'forbidden' };
    if (code === '22023') return { reason: 'invalid', field: (/^invalid: (\w+)/.exec(msg) || [])[1] || '' };
    if (code === 'P0002') return { reason: 'missing' };
    if (code === '23505') return { reason: 'recorded' };
    if (code === '42883' || code === 'PGRST202' || code === '42P01') return { reason: 'not_ready' };
    return { reason: 'error' }; };
  async function call(fn, args) {
    const cl = c(); if (!cl) return { ok: false, reason: 'offline' };
    try { const { data, error } = await cl.rpc(fn, args); if (error) return Object.assign({ ok: false }, reasonOf(error)); return { ok: true, data }; } catch (e) { return { ok: false, reason: 'network' }; }
  }
  const NOTE_MAX = 300; const noteOk = (t) => !t || (String(t).length <= NOTE_MAX && !/[<>]/.test(String(t)));
  // decision 22 (0253): «تطبيق آخر» — `app` is the name the member typed: the server uses the manual company with that name or adds it
  const appName = (t) => String(t || '').trim().replace(/\s+/g, ' ');
  const appOk = (t) => { const v = appName(t); return v.length >= 2 && v.length <= 40 && !/[<>]/.test(v); };
  async function manualOpen(ids, company, note, app) {
    const list = [...new Set((ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    if (!list.length || list.length > 200) return { ok: false, reason: 'invalid', field: 'orders' };
    const typed = app != null && appName(app) !== '';
    if (typed && !appOk(app)) return { ok: false, reason: 'invalid', field: 'app' };
    if (!typed && !company) return { ok: false, reason: 'invalid', field: 'company' };
    if (!noteOk(note)) return { ok: false, reason: 'invalid', field: 'note' };
    const args = { p_orders: list, p_company: typed ? null : String(company), p_note: String(note || '').trim() || null };
    if (typed) args.p_app = appName(app);
    const r = await call('tracking_manual_open', args);
    if (r.ok) {
      load(); const d = r.data || {};
      if (d.added && window.IBShipping && window.IBShipping.load) { try { window.IBShipping.load(); } catch (e) { /* the live signal reads it */ } }
      return { ok: true, opened: d.opened || [], skipped: d.skipped || [], company: d.company || (typed ? '' : String(company)), added: !!d.added };
    }
    return r;
  }
  async function stageSet(orderId, stage, note, vendorId) {
    if (!STAGE_KEYS.includes(stage)) return { ok: false, reason: 'invalid', field: 'stage' };
    if (!noteOk(note)) return { ok: false, reason: 'invalid', field: 'note' };
    const args = { p_order: Number(orderId), p_stage: stage, p_note: String(note || '').trim() || null };
    if (vendorId && UUID.test(String(vendorId))) args.p_vendor = String(vendorId); // 0268: a maker's part
    const r = await call('tracking_stage_set', args);
    if (r.ok) { load(); return Object.assign({ ok: true }, r.data || {}); }
    return r;
  }
  // 0268 (ب2 — decisions 7–12): «شحن مع… › المبتكر» — the maker (one of the order's live lines; a group order ships his products only),
  // how the customer pays and the amount (the order's total − its deposit by default; «paid» = 0). The server writes the shipment and its
  // money in one go: instapay / wallet = a customer deposit in «حساب البنك» / «محفظة إلكترونية» · maker = «تحصيل المبتكر» on him.
  const PAYS = Object.freeze([
    { id: 'instapay', label: 'العميل دفع على حساب البنك', note: 'بيتسجّل عربون عميل في «حساب البنك»' },
    { id: 'wallet', label: 'العميل دفع محفظة', note: 'بيتسجّل عربون عميل في «المحفظة الإلكترونية»' },
    { id: 'maker', label: 'مندوب المبتكر يحصّل', note: 'بيتخصم من رصيد المبتكر («تحصيل المبتكر») لحد ما الأوردر يكمل' },
    { id: 'paid', label: 'مدفوع قبل كده', note: 'مفيش تحصيل' },
  ]);
  function makerCheck(f, left) {
    const e = {}; const a = num(f.amount);
    if (!f.vendor) e.vendor = 'اختار المبتكر';
    if (!PAYS.some((p) => p.id === f.pay)) e.pay = 'العميل هيدفع إزاي؟';
    else if (f.pay !== 'paid' && !(a > 0 && (left == null || a <= left))) e.amount = left != null ? 'المبلغ من 1 لـ ' + left.toLocaleString('en-US') : 'اكتب المبلغ';
    if (!noteOk(f.note)) e.note = 'الملاحظة 300 حرف بالكتير من غير < >';
    return e;
  }
  async function makerOpen(orderId, f, left) {
    const e = makerCheck(f, left); if (Object.keys(e).length) return { ok: false, reason: 'invalid', field: Object.keys(e)[0] };
    const r = await call('tracking_maker_open', { p_order: Number(orderId), p_vendor: String(f.vendor), p_pay: f.pay, p_amount: f.pay === 'paid' ? 0 : num(f.amount), p_note: String(f.note || '').trim() || null });
    if (r.ok) { load(); if (window.IBAccounts && window.IBAccounts.load && f.pay !== 'paid') { try { window.IBAccounts.load({ quiet: true }); } catch (x) { /* the live signal */ } } return Object.assign({ ok: true }, r.data || {}); }
    return r;
  }
  async function moneyInfo(orderId) { const r = await call('tracking_money_info', { p_order: Number(orderId) }); return r.ok ? Object.assign({ ok: true }, r.data || {}) : r; }
  const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/[,٬\s]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))); return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
  // the money form's rules (tests/adapter/tracking.test.mjs): the cost (ابتكر paid = more than 0), the collection (0 or more), the account
  function moneyCheck(f) {
    const e = {}; const cost = num(f.cost); const coll = num(f.collected);
    if (!['ibtekr', 'customer'].includes(f.bearer)) e.bearer = 'مين اتحمّل الشحن؟';
    if (f.bearer === 'ibtekr' && !(cost > 0)) e.cost = 'اكتب تكلفة الشحن';
    else if (String(f.cost || '').trim() && !(cost >= 0 && cost <= 1000000)) e.cost = 'اكتب رقم';
    if (!(coll >= 0 && coll <= 1000000000)) e.collected = 'اكتب المبلغ اللي اتحصّل (0 لو مفيش)';
    if (!f.account) e.account = 'اختار الحساب';
    return e;
  }
  async function moneySet(orderId, f) {
    const e = moneyCheck(f); if (Object.keys(e).length) return { ok: false, reason: 'invalid', field: Object.keys(e)[0] };
    const cost = num(f.cost); const r = await call('tracking_money_set', { p_order: Number(orderId), p_cost: Number.isFinite(cost) ? cost : 0, p_bearer: f.bearer, p_account: f.account, p_collected: num(f.collected) });
    if (r.ok) { load(); return Object.assign({ ok: true }, r.data || {}); }
    return r;
  }
  // task 6 (decision 13 — 0240): Bosta's Wednesday transfer — the week's numbers and «حولت» (one transfer from «حساب بوسطة», once a week)
  const CASH_ACCOUNTS = ['حساب البنك', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن'];
  // 0267 (Safwat 15 Dec — ship-money-pickup decisions 1–6): a transfer is for the day its reminder starts — any day (daily) or a Wednesday (weekly)
  const weekOk = (w) => /^\d{4}-\d{2}-\d{2}$/.test(String(w || '')) && !Number.isNaN(Date.parse(String(w) + 'T00:00:00Z'));
  async function cashoutInfo(week) { if (!weekOk(week)) return { ok: false, reason: 'invalid', field: 'week' }; const r = await call('bosta_cashout_info', { p_week: String(week) }); return r.ok ? Object.assign({ ok: true }, r.data || {}) : r; }
  function cashoutCheck(f) {
    const e = {}; const a = num(f.amount);
    if (!(a > 0 && a <= 1000000000)) e.amount = 'اكتب المبلغ اللي بوسطة حولته';
    if (!CASH_ACCOUNTS.includes(f.account)) e.account = 'اختار الحساب';
    return e;
  }
  async function cashoutSet(week, f) {
    if (!weekOk(week)) return { ok: false, reason: 'invalid', field: 'week' };
    const e = cashoutCheck(f); if (Object.keys(e).length) return { ok: false, reason: 'invalid', field: Object.keys(e)[0] };
    const r = await call('bosta_cashout_set', { p_week: String(week), p_amount: num(f.amount), p_account: f.account });
    return r.ok ? Object.assign({ ok: true }, r.data || {}) : r;
  }
  // the opening transfer (decision 5): the whole «حساب بوسطة» balance → the account, once, the admin; and whether any transfer is recorded
  // 0274 (Safwat 20 Dec): the amount typed — the whole balance (null) or part of it; what stays comes with the next transfer
  async function cashoutOpen(account, amount) {
    if (!CASH_ACCOUNTS.includes(account)) return { ok: false, reason: 'invalid', field: 'account' };
    const a = amount === null || amount === undefined || amount === '' ? null : num(amount);
    if (a !== null && !(a > 0 && a <= 1000000000)) return { ok: false, reason: 'invalid', field: 'amount' };
    const r = await call('bosta_cashout_open', a === null ? { p_account: account } : { p_account: account, p_amount: a });
    if (r.ok) { if (window.IBAccounts && window.IBAccounts.load) { try { window.IBAccounts.load({ quiet: true }); } catch (e) { /* the live signal */ } } return Object.assign({ ok: true }, r.data || {}); }
    return r;
  }
  // the «حساب بوسطة» balance now (0274 bosta_balance — accounts.view ≠ N); null = couldn't read it
  async function bostaBalance() { const r = await call('bosta_balance', {}); return r.ok && Number.isFinite(Number(r.data)) ? Number(r.data) : null; }
  async function cashoutCount() {
    const cl = c(); if (!cl) return null;
    try { const { count, error } = await cl.from('bosta_cashouts').select('week', { count: 'exact', head: true }); return error ? null : (count || 0); } catch (e) { return null; }
  }
  const STAGE_KEYS = ['label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'damaged', 'cancelled'];

  quiet(() => { if (window.IBLive && window.IBLive.on) window.IBLive.on('orders', () => (st === 'ready' ? load() : null)); });
  // the sign-out (IBOrders back to idle): nothing kept
  quiet(() => document.addEventListener('ib:orders', () => { const O = window.IBOrders; if (O && O.state && O.state() === 'idle' && st !== 'idle') { rows = []; names.clear(); st = 'idle'; loading = null; emit(); } }));

  // decision 20: «سجل الشحنة» — this shipment's stages (0236's order_tracking_events, orders.view ≠ N): each change with its time and
  // where it came from (the pull · Bosta's call · a member · the opening). Only the current shipment's (from its started_at); the same
  // stage and word twice in a row is one step. Never a phone or an address — the table has none.
  const SOURCES = { open: 'اتفتحت الشحنة', pull: 'من بوسطة', hook: 'بوسطة بلّغت', member: 'عضو من الفريق', order: 'من حالة الأوردر' };
  function steps(events, startedAt) {
    const from = Date.parse(startedAt || ''); const out = [];
    (events || []).slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).forEach((e) => {
      const t = Date.parse(e.at); if (!Number.isFinite(t) || (Number.isFinite(from) && t < from - 1000)) return;
      const step = { stage: e.stage || null, word: e.carrier_state || '', source: SOURCES[e.source] ? e.source : 'pull', by: e.by_member || null, at: e.at };
      const last = out[out.length - 1];
      if (last && last.stage === step.stage && last.word === step.word) return;
      out.push(step);
    });
    return out;
  }
  async function history(orderId, vendorId) {
    const cl = c(); if (!cl) return { ok: false, reason: 'offline' };
    const r = byKey(keyOf(orderId, vendorId)) || of(orderId);
    try {
      const { data, error } = await cl.from('order_tracking_events').select('*').eq('order_id', Number(orderId)).order('at', { ascending: true }).limit(300);
      if (error) return Object.assign({ ok: false }, reasonOf(error));
      const mine = (data || []).filter((e) => (e.vendor_id || null) === (r && r.vendor_id ? r.vendor_id : null)); // 0268: this shipment's own steps
      return { ok: true, steps: steps(mine, r && r.started_at) };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // decision 31 (Safwat 15 Dec — «عايز عدد الايام … بس عايز التاريخ يبقي هنا برضه»): the day the shipment reached its stage, Cairo — «8 ديسمبر»
  const stageDay = (r) => { const d = new Date((r && (r.stage_at || r.started_at)) || ''); if (Number.isNaN(d.getTime())) return '';
    return quiet(() => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long' }).format(d)) || cairoDay(d); };
  // decision 29: a Bosta shipment the courier has not taken yet (the waybill made · waiting for the courier) can be stopped on Bosta —
  // the server's own rule (_shared/bosta.js TERMINABLE); a cancelled order's is stopped by the pull after 15 minutes anyway
  const TERMINABLE = ['label', 'waiting'];
  const canTerminate = (r) => !!r && r.company === 'bosta' && !done(r) && TERMINABLE.includes(r.stage) && !!r.tracking;
  // decision 30 (33: from the pickup on — «مستني المندوب» is not enough): the shipment is with the courier and the order is still before «قيد الشحن» — the pull moves it
  // (_shared/bosta.js SHIP_ON / SHIP_FROM) except an order gathered in the warehouse (its pieces leave stock from the orders page): ⋮
  const SHIP_ON = ['picked', 'transit', 'out', 'failed']; const SHIP_FROM = ['جاري التنفيذ', 'جاهز للشحن'];
  const shipDue = (r) => { if (!r || done(r) || !SHIP_ON.includes(r.stage)) return false; const o = nameOf(r.order_id); return !!(o && SHIP_FROM.includes(o.base)); };
  // woo-sync bosta_terminate (the admin or orders.status = F): { ok, results: [{ id, result: stopped | refused | unreachable | picked | missing }] }
  async function terminate(ids) {
    const list = [...new Set((ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 50);
    if (!list.length) return { ok: false, reason: 'invalid' };
    const cl = c(); if (!cl) return { ok: false, reason: 'offline' };
    try {
      const r = await cl.functions.invoke('woo-sync', { body: { action: 'bosta_terminate', ids: list } });
      if (!r.error) { load(); const d = r.data || {}; return { ok: true, results: d.results || [], counts: d.counts || {} }; }
      let code = ''; try { const j = r.error.context && r.error.context.json ? await r.error.context.json() : null; code = (j && j.error) || ''; } catch (e) { code = ''; }
      const status = (r.error.context && r.error.context.status) || 500;
      return { ok: false, reason: code === 'bad_key' || code === 'no_key' ? code : status === 401 || status === 403 ? 'forbidden' : 'error' };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the order's own shipment (the orders page's card shows it — its company and stage), or null
  const of = (orderId) => rows.find((r) => r.order_id === String(orderId) && !r.vendor_id) || rows.find((r) => r.order_id === String(orderId)) || null;
  // 0268: every shipment of an order (the whole one first), and a row by its key
  const allOf = (orderId) => rows.filter((r) => r.order_id === String(orderId)).sort((a, b) => (a.vendor_id ? 1 : 0) - (b.vendor_id ? 1 : 0));
  const byKey = (key) => rows.find((r) => r.key === String(key)) || null;
  window.IBTracking = { CARDS, DONE, STUCK_DAYS, load, ensure, list, of, allOf, byKey, keyOf, PAYS, makerCheck, makerOpen, state: () => st, nameOf, weekStart, count: () => list().length, FINAL, closed, waitsBack, reviewOf, WENT_OUT, nextStatus,
    orderOf, GOV_AR, govName, govOf, areaOf, codOf, collectOf, SIZE_AR, sizeWord, sizeOf, ATTEMPTS_DEFAULT, attemptsOf, dayWord, timeText, dayFull, promiseOf, createdOf, updatedOf, newest, // decision 40
    cardsOf, counts, rank, sorted, sinceText, sinceOf, daysIn, stuck, keep, done, weekStartDay, cairoDay, manualOpen, appOk, stageSet, moneyInfo, moneySet, moneyCheck, STAGE_KEYS, NOTE_MAX,
    cashoutInfo, cashoutSet, cashoutCheck, cashoutOpen, cashoutCount, bostaBalance, CASH_ACCOUNTS, history, steps, SOURCES, stageDay, canTerminate, shipDue, terminate, TERMINABLE, SHIP_ON, SHIP_FROM };
})();
