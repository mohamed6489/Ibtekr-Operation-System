// «تخيّل» on the new site: the pieces go into the shop's own cart — `sf:cart`, the list the header counts and the
// checkout reads (SF-016) — and nothing of WooCommerce is touched. It replaces `site-cart.js` in the store's build only
// (tools/imagine/embed.mjs), and keeps the two names the page calls: `buy` and `shopCoupons`.
// The cart's gift is the server's (SF-015): there are no `imagine-…` coupons here, so `shopCoupons` writes nothing.
const IBCART = 'sf:cart';
const IBCART_AT = 'sf:cart:at';
const IB_MOST_QTY = 50;

/** The cart as the device keeps it: a list of lines, and nothing else. */
function ibCart() {
  try {
    const list = JSON.parse(localStorage.getItem(IBCART) || '[]');
    return Array.isArray(list) ? list.filter((one) => one && one.id != null) : [];
  } catch (error) {
    return [];
  }
}

/** One line in the contract's shape: six keys, and a number of pieces the shop takes. */
function ibLine(id, qty, more) {
  return { id, variation: null, qty: Math.min(Math.max(1, Number(qty) || 1), IB_MOST_QTY), ...more };
}

/** The same choice written twice is one line: the id and the options decide, the pieces add up. */
const ibSame = (one, other) =>
  String(one.id) === String(other.id) &&
  JSON.stringify(one.options || null) === JSON.stringify(other.options || null) &&
  JSON.stringify(one.answers || []) === JSON.stringify(other.answers || []);

/** The cart, written back the way the shop keeps it, and the header told to count again. */
function ibKeep(list) {
  try {
    localStorage.setItem(IBCART, JSON.stringify(list));
    localStorage.setItem(IBCART_AT, String(Date.now()));
  } catch (error) { /* a browser that keeps nothing */ }
  window.dispatchEvent(new Event('sf:cart'));
}

/** The button while the pieces go in: disabled, and marked so the page's own styles show its spinner. */
function ibBusy(btn, on) {
  if (!btn || !btn.isConnected) return;
  btn.disabled = on;
  if (on) btn.dataset.sfBusy = '1';
  else delete btn.dataset.sfBusy;
}

// `buy` is the page's own: the file replaces the old one's, so it is assigned, never declared
buy = async (all, lookId, btn, quiet) => {
  const into = [];
  const failed = [];
  ibBusy(btn, true);
  try {
    let list = ibCart();
    // a piece sold in choices is never written with no choice: the line waits for the sheet (SF-021, 21.2)
    const waiting = (all || []).filter((piece) => piece && piece.opts && !piece.variation);
    for (const piece of (all || []).filter((one) => one && !(one.opts && !one.variation))) {
      // the choice the customer made, when the piece has one: the line carries it or it is not written
      const line = ibLine(piece.id, piece.qty, piece.variation ? { variation: piece.variation } : undefined);
      const at = list.findIndex((one) => ibSame(one, line));
      if (at < 0) list = [...list, line];
      else {list = list.map((
          one,
          index,
        ) => (index === at ? { ...one, qty: Math.min(one.qty + line.qty, IB_MOST_QTY) } : one)
        );}
      into.push(piece);
    }
    ibKeep(list);
    return {
      n: into.reduce((sum, one) => sum + (Number(one.qty) || 1), 0),
      ids: into.map((one) => one.id),
      sum: into.reduce((sum, one) => sum + (Number(one.price) || 0) * (Number(one.qty) || 1), 0),
      failed,
      waiting: waiting.map((one) => one.id),
    };
  } finally {
    ibBusy(btn, false);
  }
};

/** Nothing to add to the cart's price: the gift is the server's, and a coupon of the shopper's stays alone. */
shopCoupons = () => [];

/** The way to the cart the shop already has: the header's own link is followed, so no address is invented here. */
openCart = () => {
  const link = document.querySelector('a[href$="/cart/"]');
  if (link) link.click();
};
