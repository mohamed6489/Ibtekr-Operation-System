// The designs an order carries (P7): the order's popup (block 29) reads them to say which designs the lines are waiting on.
//
// Read-only, and only the columns the team's grant gives: the designs table grants (id, no, design_product_id, variation_id, lang, status,
// order_id, order_item_id, copied_from, locked_at, created_at, updated_at) — status_at is not among them, so the wait is measured from
// updated_at here, and the row says so by falling back to it.
(function () {
  'use strict';
  const COLS = 'id, no, status, order_id, order_item_id, locked_at, updated_at';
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

  window.IBDesigns = { forOrder, forOrders };
})();
