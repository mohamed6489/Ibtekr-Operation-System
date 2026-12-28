// IBThirdParty — «الطرف التالت»: the four shops beside the site (Safwat 27–28 Dec — brief-bundles-thirdparty-seller-28-dec.md §2.2; 0329).
// Read under its RLS (thirdparty.view for the work, sensitive.commission for the rates); written through the RPCs only
// (tp_rate_set · tp_product_link · tp_product_unlink · tp_price_set · tp_status_push — thirdparty.manage).
// The rules themselves live in IBThirdPartyRules (app/js/pages/thirdparty-rules.js = supabase/functions/_shared/thirdparty-rules.js):
// this file only moves rows. No shop is called from the browser: the keys stay in the Vault (saved from «الإعدادات › الربط بالمنصات»),
// and the pull / push are the server's.
(function () {
  'use strict';
  const cl = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const no = (reason, message, extra) => Object.assign({ ok: false, reason, message }, extra || {});
  const missing = (e) => !!e && (['42P01', 'PGRST205', '42883', 'PGRST202'].includes(String(e.code || '')));
  function refusal(e) {
    if (!e) return no('error', 'الإجراء ماتمش — جرّب تاني.');
    if (e.code === '42501') return no('forbidden', 'الإجراء ده مش من صلاحياتك.');
    if (e.code === '22023') return no('invalid', 'البيانات مش مقبولة.');
    if (missing(e)) return no('not_ready', 'قسم الطرف التالت لسه مااتفعّلش على السيرفر (0329).');
    return no('error', 'حصل خطأ — جرّب تاني.');
  }
  const perm = (k) => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm(k) : 'N');
  const can = () => ({ view: perm('thirdparty.view') !== 'N', manage: perm('thirdparty.manage') === 'F', commission: perm('sensitive.commission') === 'F' });
  const rpc = async (fn, args) => {
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    try { const { data, error } = await c.rpc(fn, args || {}); return error ? refusal(error) : { ok: true, data }; } catch (e) { return no('network', 'مش متصل.'); }
  };
  const list = (d) => (Array.isArray(d) ? d : d && Array.isArray(d.rows) ? d.rows : []);

  /** The page's whole head: the shops with their counts, the KPIs and the period's numbers — one RPC (tp_state). */
  async function state() {
    const r = await rpc('tp_state');
    if (!r.ok) return r;
    const d = r.data || {};
    return { ok: true, stores: list(d.stores), kpis: d.kpis || {}, at: d.at || null };
  }
  /** One shop: its state, its last sync and error, its rates and its counts (tp_store). */
  async function store(key) {
    if (!window.IBThirdPartyRules.isPlatform(key)) return no('invalid', 'متجر مش معروف.');
    const r = await rpc('tp_store', { p_store: key });
    return r.ok ? { ok: true, store: r.data || {} } : r;
  }
  /** The shop's products and our matching with them: rows [{ channel_sku, asin, barcode, channel_name, state, method, product_id,
   *  product_sku, product_name, product_image, price, margin_pct, at }] — the review queue is state = 'review' / 'unmatched'. */
  async function products(key, opts) {
    const o = opts || {};
    const r = await rpc('tp_products_list', { p_store: key, p_state: o.state || null, p_q: o.q || null, p_limit: Math.min(Math.max(Number(o.limit) || 200, 1), 1000) });
    return r.ok ? { ok: true, rows: list(r.data) } : r;
  }
  /** The rates: [{ store, category_id, pct, since }] — the category's own rate beats the shop's default (rules.rateOf picks). */
  async function rates(key) {
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    const { data, error } = await c.from('tp_rates').select('store_id, category_id, pct, since, tp_stores!inner(key)')
      .eq('tp_stores.key', key).order('since', { ascending: false }).limit(500);
    if (error) return refusal(error);
    return { ok: true, rows: (data || []).map((r) => ({ store: key, category_id: r.category_id, pct: r.pct, since: r.since })) };
  }
  /** A rate written (the admin): category null = the whole shop. The history is kept by its `since`. */
  async function rateSet(key, categoryId, pct, since) {
    if (!can().commission || !can().manage) return no('forbidden', 'تعديل نسب العمولة مش من صلاحياتك.');
    const n = Number(pct); if (!Number.isFinite(n) || n < 0 || n >= 100) return no('invalid', 'النسبة لازم تكون بين 0 و100.');
    return rpc('tp_rate_set', { p_store: key, p_category: categoryId == null ? null : Number(categoryId), p_pct: n, p_since: since || null });
  }
  /** One of our products linked to the shop: its own SKU there, its ASIN, its barcode, and how it was matched. */
  async function link(key, productId, f) {
    if (!can().manage) return no('forbidden', 'ربط المنتجات مش من صلاحياتك.');
    const x = f || {};
    return rpc('tp_product_link', { p_store: key, p_product: Number(productId), p_sku: x.sku || null, p_asin: x.asin || null,
      p_barcode: x.barcode || null, p_method: x.method || 'manual', p_name: x.name || null });
  }
  /** The link off (a confirmation asks first in the page — a name match is never removed silently). */
  async function unlink(key, productId) {
    if (!can().manage) return no('forbidden', 'فك الربط مش من صلاحياتك.');
    return rpc('tp_product_unlink', { p_store: key, p_product: Number(productId) });
  }
  /** The product's price on the shop, with the numbers it was computed from — kept in tp_prices (the product's record). */
  async function priceSet(key, productId, p) {
    if (!can().manage) return no('forbidden', 'تعديل سعر المنصة مش من صلاحياتك.');
    const x = p || {};
    if (!(Number(x.price) > 0)) return no('invalid', 'السعر لازم يكون أكبر من صفر.');
    return rpc('tp_price_set', { p_store: key, p_product: Number(productId), p_price: Number(x.price),
      p_commission: x.commission == null ? null : Number(x.commission), p_margin: x.margin == null ? null : Number(x.margin),
      p_maker: x.maker == null ? null : Number(x.maker) });
  }
  /** The prices of the shop's linked products, by product id — what the export and the product's record show. */
  async function prices(key) {
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    const { data, error } = await c.from('tp_products')
      .select('product_id, price, margin_pct, commission_pct, price_at, state, method, channel_sku, asin, barcode, tp_stores!inner(key)')
      .eq('tp_stores.key', key).limit(1000);
    if (error) return refusal(error);
    const out = new Map(); (data || []).forEach((r) => out.set(String(r.product_id), r));
    return { ok: true, rows: out };
  }
  /** «غيّر الحالة على المنصة»: the request is queued for the server (tp_status_push) — the shop answers, and until it does the order
   *  stays open here. Nothing is written to a shop from this browser. */
  async function pushStatus(key, orderId, status) {
    if (!can().manage) return no('forbidden', 'تغيير حالة أوردر على المنصة مش من صلاحياتك.');
    const word = window.IBThirdPartyRules.toPlatformStatus(key, status);
    if (!word) return no('invalid', 'المنصة مالهاش كلمة للحالة دي — الترتيب في إعدادات المتجر.');
    return rpc('tp_status_push', { p_store: key, p_order: Number(orderId), p_status: word });
  }
  /** The shop's own address for each order (tp_orders): the «افتح على المنصة» link, by our order id. Read once, cached. */
  let urls = null; let loading = null;
  async function orderRefs(fresh) {
    if (!fresh && urls) return { ok: true, rows: urls };
    if (loading) return loading;
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    loading = (async () => {
      const { data, error } = await c.from('tp_orders').select('order_id, external_id, url, status_platform, store_id, tp_stores!inner(key)')
        .not('order_id', 'is', null).limit(5000);
      loading = null;
      if (error) return refusal(error);
      urls = new Map(); (data || []).forEach((r) => urls.set(String(r.order_id), { ...r, store: r.tp_stores && r.tp_stores.key }));
      return { ok: true, rows: urls };
    })();
    return loading;
  }
  const urlOf = (orderId) => (urls && urls.get(String(orderId)) ? urls.get(String(orderId)).url || '' : '');

  window.IBThirdParty = { can, state, store, products, rates, rateSet, link, unlink, priceSet, prices, pushStatus, orderRefs, urlOf };
  // the line (0104 «sync», topic 'thirdparty' from 0329's triggers): a change by anyone redraws the page — IBLive drops a topic nobody
  // registered, so the page's own event is raised here (this file loads before live.js: the hook waits for the page to be parsed)
  let hooked = false;
  const hook = () => { if (hooked || !window.IBLive || typeof window.IBLive.on !== 'function') return; hooked = true;
    window.IBLive.on('thirdparty', () => { if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent('ib:thirdparty')); }); };
  try { hook(); if (!hooked && typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', hook, { once: true }); } catch (e) { /* the next load brings it */ }
})();
