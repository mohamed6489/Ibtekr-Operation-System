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
    // the price is computed from the commission: 0329's tp_price_set asks for both (review H1-5), and so does this gate
    if (!can().commission || !can().manage) return no('forbidden', 'تعديل سعر المنصة مش من صلاحياتك.');
    const x = p || {};
    if (!(Number(x.price) > 0)) return no('invalid', 'السعر لازم يكون أكبر من صفر.');
    return rpc('tp_price_set', { p_store: key, p_product: Number(productId), p_price: Number(x.price),
      p_commission: x.commission == null ? null : Number(x.commission), p_margin: x.margin == null ? null : Number(x.margin),
      p_maker: x.maker == null ? null : Number(x.maker) });
  }
  /** «اسحب منتجات جوميا»: the server reads the shop's catalogue and writes the matching into tp_products (the function `thirdparty`,
   *  action products_pull — T2). The keys stay on the server and nothing is written to the shop; the answer's numbers are the rows it
   *  wrote, and «كمّل من مكانه» is its own bookmark (tp_pull_state), so a run that stopped goes on from its page. */
  async function pullProducts(key) {
    if (!can().manage) return no('forbidden', 'سحب منتجات المتجر مش من صلاحياتك.');
    const c0 = cl(); if (!c0) return no('network', 'مش متصل.');
    const label = window.IBThirdPartyRules.soldOnLabel(key);
    let body = null;
    try {
      const res = await c0.functions.invoke('thirdparty', { body: { action: 'products_pull', store: key } });
      body = res.data;
      if (res.error) {
        // a refusal answers with its own word (400 · 403 · 429 · 502): supabase-js hands it back as the error's response
        try { body = await res.error.context.json(); } catch (e) { body = null; }
      }
    } catch (e) { return no('network', 'مش متصل.'); }
    if (!body) return no('network', 'السحب مامشيش — جرّب تاني.');
    if (body.error === 'needs_link') return no('needs_link', 'اربط ' + label + ' من «الإعدادات › الربط بالمنصات» الأول.');
    if (body.error === 'not_supported') return no('not_supported', 'السحب لسه بيتفعّل مع حزمة ' + label + '.');
    if (body.error === 'rate') return no('rate', label + ' طلب نستنى شوية — جرّب تاني بعد دقيقة.', { retry_after: body.retry_after == null ? null : Number(body.retry_after) });
    if (body.error === 'forbidden') return no('forbidden', 'السحب مش من صلاحياتك.');
    if (body.error) return no(body.error, 'السحب وقف — ' + (body.step || body.error), { body });
    return { ok: true, read: Number(body.read) || 0, matched: Number(body.matched) || 0, review: Number(body.review) || 0,
      unmatched: Number(body.unmatched) || 0, pages: Number(body.pages) || 0, stopped: body.stopped || '', shop: body.shop || null };
  }
  /** «غيّر الحالة على المنصة»: the request is queued for the server (tp_status_push) — the shop answers, and until it does the order
   *  stays open here. Nothing is written to a shop from this browser. */
  async function pushStatus(key, orderId, status) {
    if (!can().manage) return no('forbidden', 'تغيير حالة أوردر على المنصة مش من صلاحياتك.');
    const word = window.IBThirdPartyRules.toPlatformStatus(key, status);
    if (!word) return no('invalid', 'المنصة مالهاش كلمة للحالة دي — الترتيب في إعدادات المتجر.');
    return rpc('tp_status_push', { p_store: key, p_order: Number(orderId), p_status: word });
  }
  /** «أكّد المطابقة»: a row the rules put in «محتاجة مراجعة» (a name that agrees) becomes the link the admin decided — by its own ref
   *  (tp_product_confirm, 0353). The pull writes the row, the admin says what it is. */
  async function confirm(key, ref) {
    if (!can().manage) return no('forbidden', 'تأكيد المطابقة مش من صلاحياتك.');
    if (!ref) return no('invalid', 'الصف مالوش مرجع من المتجر.');
    return rpc('tp_product_confirm', { p_store: key, p_ref: String(ref) });
  }
  /** «اربط بمنتج»: a row the rules found nothing for joins a product of ours (and its variation, when it is one) — by its ref
   *  (tp_product_link_ref). */
  async function linkRef(key, ref, productId, variation) {
    if (!can().manage) return no('forbidden', 'ربط المنتجات مش من صلاحياتك.');
    if (!ref) return no('invalid', 'الصف مالوش مرجع من المتجر.');
    if (!(Number(productId) > 0)) return no('invalid', 'اختار منتج.');
    return rpc('tp_product_link_ref', { p_store: key, p_ref: String(ref), p_product: Number(productId), p_variation: variation == null || variation === '' ? null : String(variation) });
  }
  /** «فك» a row the pull wrote: the link comes off, the row stays, and the pull never links it again until someone does it by hand
   *  (tp_product_unlink_ref). 0329's tp_product_unlink deletes every row of the product, and the next pull brings them back linked. */
  async function unlinkRef(key, ref) {
    if (!can().manage) return no('forbidden', 'فك الربط مش من صلاحياتك.');
    if (!ref) return no('invalid', 'الصف مالوش مرجع من المتجر.');
    return rpc('tp_product_unlink_ref', { p_store: key, p_ref: String(ref) });
  }
  /** The variations of one of our products, for «اربط بمنتج» (tp_product_variations): a shop row that is a variation is its own row,
   *  and the page never reads `raw` itself. The product's own, not trashed, never the Arabic copy. */
  async function variations(productId) {
    if (!can().manage) return no('forbidden', 'الربط مش من صلاحياتك.');
    if (!productId) return no('invalid', 'اختار منتج الأول.');
    // the page reads `rows` (rpc answers { ok, data }): the variations as a list, never undefined
    const r = await rpc('tp_product_variations', { p_product: Number(productId) });
    return r.ok ? { ok: true, rows: list(r.data) } : r;
  }
  /** One order's own page on its shop (tp_orders.url) — «افتح على المنصة». One row by our order id, read when the order's ⋮ opens: never the
   *  whole table (a read stops at 1000 rows, and an order past them would have no link). An address does not move, so a link is kept; an
   *  order that has none yet is asked again. */
  const urls = new Map();
  async function orderRef(orderId) {
    const id = String(orderId == null ? '' : orderId); if (!(Number(id) > 0)) return no('invalid', 'رقم الأوردر مش صحيح.');
    if (urls.has(id)) return { ok: true, url: urls.get(id) };
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    const { data, error } = await c.from('tp_orders').select('order_id, url').eq('order_id', Number(id)).not('url', 'is', null).order('at', { ascending: false }).limit(1);
    if (error) return refusal(error);
    const url = String((list(data)[0] || {}).url || ''); if (url) urls.set(id, url);
    return { ok: true, url };
  }
  const urlOf = (orderId) => urls.get(String(orderId)) || '';

  window.IBThirdParty = { can, state, store, products, rates, rateSet, link, unlink, linkRef, unlinkRef, confirm, variations, priceSet, pushStatus, pullProducts, orderRef, urlOf };
  // the line (0104 «sync», topic 'thirdparty' from 0329's triggers): a change by anyone redraws the page — IBLive drops a topic nobody
  // registered, so the page's own event is raised here (this file loads before live.js: the hook waits for the page to be parsed)
  let hooked = false;
  const hook = () => { if (hooked || !window.IBLive || typeof window.IBLive.on !== 'function') return; hooked = true;
    window.IBLive.on('thirdparty', () => { if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent('ib:thirdparty')); }); };
  try { hook(); if (!hooked && typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', hook, { once: true }); } catch (e) { /* the next load brings it */ }
})();
