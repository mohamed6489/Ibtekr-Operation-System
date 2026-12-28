// The designs an order carries (P7): the order's popup (block 29) reads them to say which designs the lines are waiting on.
//
// Read-only, and only the columns the team's grant gives: the designs table grants (id, no, design_product_id, variation_id, lang, status,
// order_id, order_item_id, copied_from, locked_at, created_at, updated_at) — status_at is not among them, so the wait is measured from
// updated_at here, and the row says so by falling back to it.
(function () {
  'use strict';
  const COLS = 'id, no, status, order_id, order_item_id, locked_at, updated_at';
  // P9: the review draws the design it approves — the drawing and its place (0918 grants these to the team), and nothing of the customer
  const REVIEW_COLS = COLS + ', doc, doc_version, area_id, design_product_id, lang';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const ok = (r) => !r.error;

  /** The designs of one order, newest number first; an empty list when the order has none or the read is not allowed. */
  async function forOrder(orderId) {
    const cl = c();
    const id = String(orderId || '');
    if (!cl || !/^\d+$/.test(id)) return [];
    const r = await cl.from('designs').select(COLS).eq('order_id', id).order('no', { ascending: false }).limit(50);
    return ok(r) ? (r.data || []) : [];
  }

  /** The designs of several orders at once, for a list that draws many rows. */
  async function forOrders(orderIds) {
    const cl = c();
    const ids = (Array.isArray(orderIds) ? orderIds : []).map(String).filter((x) => /^\d+$/.test(x));
    if (!cl || !ids.length) return [];
    const r = await cl.from('designs').select(COLS).in('order_id', ids).order('no', { ascending: false }).limit(500);
    return ok(r) ? (r.data || []) : [];
  }

  /**
   * The review's own read: every design that is in one of the four lists, with the order's number and the customer's name, so a list row
   * can say whose design it is without a second round trip per row.
   */
  async function forReview() {
    const cl = c();
    if (!cl) return [];
    const r = await cl.from('designs').select(REVIEW_COLS).in('status', ['pending_review', 'needs_changes', 'approved', 'printed']).order('updated_at', { ascending: true }).limit(300);
    if (r.error) return [];
    const rows = r.data || [];
    const ids = [...new Set(rows.map((x) => String(x.order_id || '')).filter((x) => /^\d+$/.test(x)))];
    let orders = {};
    if (ids.length) {
      // the customer's name is on the orders view: `orders` itself grants the team nothing but status_custom (0095)
      const o = await cl.from('orders_v').select('id, customer_name, customer_phone').in('id', ids);
      if (!o.error) orders = Object.fromEntries((o.data || []).map((x) => [String(x.id), x]));
    }
    return rows.map((x) => ({ ...x, order_no: x.order_id, customer: (orders[String(x.order_id)] || {}).customer_name || '', phone: (orders[String(x.order_id)] || {}).customer_phone || '' }));
  }

  /** The places the designs print in, by product — what the popup draws the design inside (its own millimetres and shape). */
  async function areasFor(productIds) {
    const cl = c();
    const ids = [...new Set((Array.isArray(productIds) ? productIds : []).map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)))];
    if (!cl || !ids.length) return [];
    const r = await cl.from('design_areas').select('id, design_product_id, side, name_ar, name_en, w_mm, h_mm, clip, position').in('design_product_id', ids);
    return ok(r) ? (r.data || []) : [];
  }

  /** The fonts a drawing may name: the family and the weight, never the file. */
  async function fonts() {
    const cl = c();
    if (!cl) return [];
    const r = await cl.from('design_fonts').select('id, family, weight').limit(100);
    return ok(r) ? (r.data || []) : [];
  }

  window.IBDesigns = { forOrder, forOrders, forReview, areasFor, fonts };
})();
