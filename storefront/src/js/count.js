// The counts of the cart and the wishlist: what the page is told (sf:count), drawn — and nothing at zero.
const counts = { cart: 0, wishlist: 0 };

function paint() {
  const all = document.querySelectorAll('[data-sf-count]');
  for (const one of all) {
    const kind = one.getAttribute('data-sf-count'), value = Number(counts[kind] || 0);
    one.textContent = String(value);
    one.hidden = !(value > 0);
  }
}

document.addEventListener('sf:count', (event) => {
  const detail = (event && event.detail) || {};
  if ('cart' in detail) counts.cart = Number(detail.cart) || 0;
  if ('wishlist' in detail) counts.wishlist = Number(detail.wishlist) || 0;
  paint();
});

paint();
