// The makers' execution limits on the screens (Safwat 13 Dec — docs/superpowers/plans/2026-12-13-maker-exec.md; 0246). The rules from
// settings «makers».exec (the admin's own row, else settings_public's slice — the same defaults as the server's
// _shared/maker-exec.js EXEC_DEF; a test compares them); each maker's own limits (vendors.exec_orders_max / exec_pieces_max), his work in
// hand now (RPC maker_exec_counts) and his pause (maker_exec). The writes: his limits by RPC vendor_exec_limits_set (the admin or
// vendors.edit = F) and «رجّع المنتجات» by woo-sync exec_resume (the admin, vendors.edit = F or products.edit = F). Before 0246 every read
// answers nothing and the screens stay as they were.
(function () {
  'use strict';
  const EXEC_DEF = Object.freeze({ on: false, orders: 8, pieces: 8, warn: 2, back: 2 });
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const perm = (k) => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm(k) : 'N');
  const admin = () => !!(window.IBDirectory && window.IBDirectory.isAdmin && window.IBDirectory.isAdmin());
  const canEdit = () => admin() || perm('vendors.edit') === 'F';
  const canResume = () => admin() || perm('vendors.edit') === 'F' || perm('products.edit') === 'F';
  const num = (v, lo, hi, d) => { const x = Number(v); return Number.isInteger(x) && x >= lo && x <= hi ? x : d; };
  function rules() {
    const S = window.IBSettings; const own = S && S.section ? S.section('makers') : null; const pub = S && S.public ? S.public() : null;
    const r = (own && own.exec) || (pub && pub.makers && pub.makers.exec) || {};
    return { on: r.on === true, orders: num(r.orders, 1, 999, EXEC_DEF.orders), pieces: num(r.pieces, 1, 999, EXEC_DEF.pieces), warn: num(r.warn, 0, 50, EXEC_DEF.warn), back: num(r.back, 1, 50, EXEC_DEF.back) };
  }
  const state = { ready: false, limits: new Map(), counts: new Map(), rows: new Map() };
  const emit = () => { try { document.dispatchEvent(new CustomEvent('ib:maker-exec')); } catch (e) { /* no DOM */ } };
  let loading = null;
  function load() {
    const cl = c(); if (!cl) return Promise.resolve(false);
    if (loading) return loading;
    loading = (async () => {
      try {
        const [L, C, X] = await Promise.all([
          cl.from('vendors').select('id, exec_orders_max, exec_pieces_max').limit(5000),
          // the RPC refuses a member without vendors.view (42501 — a red line in the logs each load); he sees no maker anyway
          admin() || perm('vendors.view') !== 'N' ? cl.rpc('maker_exec_counts', { p_vendor: null }) : Promise.resolve({ data: [], error: null }),
          cl.from('maker_exec').select('vendor_id, paused_at, product_ids, back_at, near_at, armed').limit(5000)]);
        if (L.error) return false; // before 0246
        state.limits = new Map((L.data || []).map((v) => [String(v.id), { o: v.exec_orders_max == null ? null : Number(v.exec_orders_max), p: v.exec_pieces_max == null ? null : Number(v.exec_pieces_max) }]));
        state.counts = new Map((C.error ? [] : C.data || []).map((x) => [String(x.vendor_id), { orders: Number(x.orders) || 0, pieces: Number(x.pieces) || 0 }]));
        state.rows = new Map((X.error ? [] : X.data || []).map((x) => [String(x.vendor_id), x]));
        state.ready = true; emit(); return true;
      } catch (e) { return false; } finally { loading = null; }
    })();
    return loading;
  }
  /** One maker: his own limits (null = the default), the limits in force, his work in hand, his pause. */
  function of(vid) {
    const R = rules(); const own = state.limits.get(String(vid)) || { o: null, p: null }; const cnt = state.counts.get(String(vid)) || { orders: 0, pieces: 0 };
    const row = state.rows.get(String(vid)) || null;
    return { ready: state.ready, own, o: own.o || R.orders, p: own.p || R.pieces, orders: cnt.orders, pieces: cnt.pieces,
      paused: !!(row && row.paused_at), pausedAt: row && row.paused_at, products: row && Array.isArray(row.product_ids) ? row.product_ids.length : 0, back: !!(row && row.back_at) };
  }
  const no = (reason, message) => ({ ok: false, reason, message });
  async function setLimits(vid, o, p) {
    const cl = c(); if (!cl) return no('network', 'مافيش اتصال'); if (!canEdit()) return no('forbidden', 'محتاج صلاحية تعديل المبتكرين');
    const v = (x) => (x == null || String(x).trim() === '' ? null : Number(String(x).trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))));
    const O = v(o); const P = v(p);
    if ((O != null && !(Number.isInteger(O) && O >= 1 && O <= 999)) || (P != null && !(Number.isInteger(P) && P >= 1 && P <= 999))) return no('invalid', 'الحد رقم من 1 لـ 999 (أو فاضي = الافتراضي)');
    try {
      const { error } = await cl.rpc('vendor_exec_limits_set', { p_vendor: String(vid), p_orders: O, p_pieces: P });
      if (error) return error.code === '42501' ? no('forbidden', /archived/.test(String(error.message)) ? 'المبتكر ده متأرشف' : 'محتاج صلاحية تعديل المبتكرين') : no('invalid', 'الحد رقم من 1 لـ 999');
      state.limits.set(String(vid), { o: O, p: P }); emit(); return { ok: true };
    } catch (e) { return no('network', 'مقدرناش نحفظ — جرّب تاني'); }
  }
  async function resume(vid) {
    const cl = c(); if (!cl) return no('network', 'مافيش اتصال'); if (!canResume()) return no('forbidden', 'محتاج صلاحية تعديل المبتكرين أو المنتجات');
    try {
      if (window.IBSettings && window.IBSettings.ensure) { try { await window.IBSettings.ensure(); } catch (e) { /* the read failed: the default stands */ } }
      const fn = window.IBSettings && window.IBSettings.store().platform === 'system' ? 'store-catalog' : 'woo-sync';
      const { data: body, error } = await cl.functions.invoke(fn, { body: { action: 'exec_resume', vendor_id: String(vid) } });
      if (error || !body) {
        const st = error && error.context && error.context.status;
        return no(st === 409 ? 'not_paused' : st === 401 ? 'forbidden' : 'network', st === 409 ? 'منتجاته مش مقفولة' : st === 401 ? 'محتاج صلاحية تعديل المبتكرين أو المنتجات' : 'ماقدرتش أرجّع المنتجات — جرّب تاني');
      }
      if (body.result === 'skipped') return no('push_disabled', 'الكتابة على الموقع مقفولة دلوقتي');
      load(); return { ok: true, published: Number(body.published) || 0, still: body.still === true };
    } catch (e) { return no('network', 'ماقدرتش أرجّع المنتجات — جرّب تاني'); }
  }
  let lastAt = 0; // the orders' live signal comes often: the counts at most every 30 s
  // the orders' list changed state: read again only once it is «ready» — the sign-out's «idle» (IBOrders.clear) drops what was read
  // here and asks nothing (it used to read the makers' limits after the sign-out whenever the orders were ready before this was)
  document.addEventListener('ib:orders', () => {
    const O = window.IBOrders; const st = O && O.state ? O.state() : null;
    if (st === 'idle') { state.ready = false; state.limits = new Map(); state.counts = new Map(); state.rows = new Map(); lastAt = 0; return; }
    if (st === 'ready' && state.ready && Date.now() - lastAt > 30000) { lastAt = Date.now(); load(); }
  });
  document.addEventListener('ib:vendors', () => { const V = window.IBVendors; if (!state.ready && V && V.state && V.state() === 'ready') load(); }); // the first read once the makers are there — not the sign-out's «idle»
  window.IBMakerExec = { EXEC_DEF, rules, load, of, setLimits, resume, canEdit, canResume, ready: () => state.ready };
})();
