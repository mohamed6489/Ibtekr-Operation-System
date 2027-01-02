const IBCART = 'sf:cart';
const IBCART_AT = 'sf:cart:at';
const IB_MOST_QTY = 50;

function ibCart() {
  try {
    const list = JSON.parse(localStorage.getItem(IBCART) || '[]');
    return Array.isArray(list) ? list.filter((one) => one && one.id != null) : [];
  } catch (error) {
    return [];
  }
}

function ibLine(id, qty, more) {
  return { id, variation: null, qty: Math.min(Math.max(1, Number(qty) || 1), IB_MOST_QTY), ...more };
}

const ibSame = (one, other) =>
  String(one.id) === String(other.id) &&
  JSON.stringify(one.options || null) === JSON.stringify(other.options || null) &&
  JSON.stringify(one.answers || []) === JSON.stringify(other.answers || []);

function ibKeep(list) {
  try {
    localStorage.setItem(IBCART, JSON.stringify(list));
    localStorage.setItem(IBCART_AT, String(Date.now()));
  } catch (error) { /* a browser that keeps nothing */ }
  window.dispatchEvent(new Event('sf:cart'));
}

function ibBusy(btn, on) {
  if (!btn || !btn.isConnected) return;
  btn.disabled = on;
  if (on) btn.dataset.sfBusy = '1';
  else delete btn.dataset.sfBusy;
}

buy = async (all, lookId, btn, quiet) => {
  const into = [];
  const failed = [];
  ibBusy(btn, true);
  try {
    let list = ibCart();

    const waiting = (all || []).filter((piece) => piece && piece.opts && !piece.variation);
    for (const piece of (all || []).filter((one) => one && !(one.opts && !one.variation))) {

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

shopCoupons = () => [];

openCart = () => {
  const link = document.querySelector('a[href$="/cart/"]');
  if (link) link.click();
};
