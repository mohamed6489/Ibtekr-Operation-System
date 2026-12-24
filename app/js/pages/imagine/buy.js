/* «تخيّل مع ابتكر» — «كمّل الشراء» on the page of our own (part two — decision 17, phase 9): the page's cart goes to the store by
   WooCommerce's own shareable checkout link (/checkout-link/?products=<id>:<qty>,…&coupon=<code> — tried on ibtekr.club 23 Dec: every piece
   in one cart, cash on delivery offered, a missing coupon only noted) — nothing on WordPress changed, nothing written from here. The
   discount's coupon goes with the link only when the cart reaches one of the team's fixed values and the coupons are on the site (settings
   «sell».coupon = their prefix — decision 16). Inside a page of the store its own cart is there: site-cart.js takes this file's place
   (decision 25). Runs after app.js on the customer's page (its globals). */
// the cart's one coupon (cartDiscount in app.js — the same rule the cart shows): the highest fixed value its total reaches = the site's
// coupon <prefix>-<min> (made by the team's save — woo-sync imagine_coupons; settings sell.coupon = the prefix once they are on the site)
function cartCoupon() {
  const d = cartDiscount(); if (!d) return null;
  const pre = String((S.settings && S.settings.coupon) || '');
  if (!/^[a-z0-9_]{3,20}$/.test(pre)) return null;
  return pre + '-' + Math.round(Number(d.tier.min));
}
function checkoutLink() {
  const qty = new Map();
  for (const c of S.cart) { const p = P(c.id); if (!p || p.oos || p.opts || !Number.isInteger(c.id) || c.id <= 0) continue; qty.set(c.id, Math.min(99, (qty.get(c.id) || 0) + Math.max(1, Math.round(c.qty) || 1))); }
  if (!qty.size) return null;
  const code = cartCoupon();
  return STORE + '/checkout-link/?products=' + [...qty].map(([id, n]) => id + ':' + n).join(',') + (code ? '&coupon=' + encodeURIComponent(code) : '');
}
F.on('click', (e) => {
  const t = e.target.closest && e.target.closest('#checkout'); if (!t || t.disabled) return;
  const url = checkoutLink(); if (!url) return; e.preventDefault(); t.disabled = true; location.href = url;
}, true);
