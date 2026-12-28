// The designs an order carries (P7): the order's popup (block 29) reads them to say which designs the lines are waiting on.
//
// Read-only, and only the columns the team's grant gives: the designs table grants (id, no, design_product_id, variation_id, lang, status,
// order_id, order_item_id, copied_from, locked_at, created_at, updated_at) — status_at is not among them, so the wait is measured from
// updated_at here, and the row says so by falling back to it.
(function () {
  'use strict';
  const COLS = 'id, no, status, order_id, order_item_id, locked_at, updated_at';
  // P9: the review draws the design it approves — the drawing and its place (0918 grants these to the team), and nothing of the customer
  // but the notes he read and went past (0919 grants that column): §5 asks the reviewer to see what the customer saw.
  const REVIEW_COLS = COLS + ', doc, doc_version, area_id, design_product_id, lang, notes';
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
    // the maker of the line (§5's «المبتكر»): the line's own vendor, and the sub-order's when the line carries none — the same rule the
    // orders page uses for a line's maker. Read by the ids the rows name, so a big order's lines are never pulled for one design.
    const itemIds = [...new Set(rows.map((x) => String(x.order_item_id || '')).filter((x) => /^\d+$/.test(x)))];
    let items = {};
    if (itemIds.length) {
      const it = await cl.from('order_items').select('id, sub_order_id, vendor_id').in('id', itemIds);
      if (!it.error) items = Object.fromEntries((it.data || []).map((x) => [String(x.id), x]));
    }
    const subIds = [...new Set(Object.values(items).filter((x) => !x.vendor_id && x.sub_order_id).map((x) => String(x.sub_order_id)))];
    let subs = {};
    if (subIds.length) {
      const so = await cl.from('sub_orders').select('id, vendor_id').in('id', subIds);
      if (!so.error) subs = Object.fromEntries((so.data || []).map((x) => [String(x.id), x]));
    }
    const vendorIds = [...new Set(Object.values(items).map((x) => x.vendor_id || (subs[String(x.sub_order_id)] || {}).vendor_id).filter(Boolean).map(String))];
    let makers = {};
    if (vendorIds.length) {
      const v = await cl.from('vendors').select('id, name').in('id', vendorIds);
      if (!v.error) makers = Object.fromEntries((v.data || []).map((x) => [String(x.id), x.name || '']));
    }
    const makerOf = (x) => {
      const it = items[String(x.order_item_id || '')] || {};
      const vid = it.vendor_id || (subs[String(it.sub_order_id || '')] || {}).vendor_id;
      return vid ? makers[String(vid)] || '' : '';
    };
    return rows.map((x) => ({ ...x, order_no: x.order_id, customer: (orders[String(x.order_id)] || {}).customer_name || '', phone: (orders[String(x.order_id)] || {}).customer_phone || '', maker: makerOf(x) }));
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
