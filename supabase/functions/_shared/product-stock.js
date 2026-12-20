// Product stock on the site (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-product-stock.md, stage 2). woo-sync stock_push takes the
// rows of product_stock_due() (0273 — the figure the site should show is decided there, in SQL, once) and writes each on its site entity
// (the product, or the variation of a Variable product). This is the pure part: what the site has, and whether to write now.

export const STOCK_KEYS = ['manage_stock', 'stock_quantity', 'stock_status', 'backorders'];
export const STOCK_WAIT_MS = 30 * 60 * 1000; // a sale the site counted that the system has not read yet: wait this long at most
export const STOCK_PUSH_MAX = 30; // SKUs per run

/** The stock fields of a site product / variation → { manage_stock, stock_quantity, stock_status, backorders } (what the switch puts back). */
export function siteStockOf(site) {
  const s = site && typeof site === 'object' ? site : {};
  const out = { manage_stock: s.manage_stock === true };
  const q = Number(s.stock_quantity);
  if (out.manage_stock && Number.isFinite(q)) out.stock_quantity = Math.trunc(q);
  if (typeof s.stock_status === 'string' && /^[a-z_]{1,20}$/.test(s.stock_status)) out.stock_status = s.stock_status;
  if (typeof s.backorders === 'string' && ['no', 'notify', 'yes'].includes(s.backorders)) out.backorders = s.backorders;
  return out;
}

/** The fields a write sends — the known keys only, from a desired / put-back object. */
export function stockPayload(want) {
  const w = want && typeof want === 'object' ? want : {};
  const out = {};
  for (const k of STOCK_KEYS) if (w[k] !== undefined && w[k] !== null) out[k] = w[k];
  if (out.manage_stock !== true) delete out.stock_quantity;
  return out;
}

/**
 * One due row (product_stock_due()) and its site entity as read now → { wait, before, payload }.
 *   wait: the site sold more since our last write than the system took (an order not read yet) — written by us less than
 *     STOCK_WAIT_MS ago: leave it for a later run, so a figure without that sale never goes back up on the site.
 *   before: the first write of a SKU saves what the site had (put back when the switch goes off).
 *   payload: the fields to PUT.
 */
export function stockPushPlan(row, site, nowMs) {
  const r = row || {};
  const pushed = r.pushed && typeof r.pushed === 'object' ? r.pushed : null;
  const now = siteStockOf(site);
  let wait = false;
  if (r.site_sync && pushed && pushed.manage_stock === true && now.manage_stock && Number.isFinite(now.stock_quantity)) {
    const at = Date.parse(String(r.pushed_at ?? ''));
    const sold = Number(pushed.stock_quantity) - now.stock_quantity;
    if (sold > (Number(r.recent) || 0) && Number.isFinite(at) && nowMs - at < STOCK_WAIT_MS) wait = true;
  }
  const before = r.site_sync && !pushed && !r.site_before ? now : null;
  return { wait, before, payload: stockPayload(r.desired) };
}
