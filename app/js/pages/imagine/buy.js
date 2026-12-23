/* «تخيّل مع ابتكر» — «كمّل الشراء» (part two — decision 17, phase 9). The prototype's checkout only said «في الموقع الحقيقي بيكمّل على
   صفحة الدفع بتاعة ووكومرس»; here it goes there: WooCommerce's own shareable checkout link (/checkout-link/?products=<id>:<qty>,…
   &coupon=<code> — tried on ibtekr.club 23 Dec: every piece in one cart, cash on delivery offered, a missing coupon only noted) — nothing on
   WordPress changed, nothing written from here. The discount's coupon goes with the link only when the
   cart reaches one of the team's fixed values and the coupons are on the site (settings «sell».coupon = their prefix — decision 16). Runs after app.js on the customer's page (its globals). */
const SITE = (() => { try { return new URL(IBImagineBoot.SHOP).origin; } catch (e) { return 'https://ibtekr.club'; } })();
// the cart's one coupon (cartDiscount in app.js — the same rule the cart shows): the highest fixed value its total reaches = the site's
// coupon <prefix>-<min> (made by the team's save — woo-sync imagine_coupons; settings sell.coupon = the prefix once they are on the site)
async function cartCoupon() {
  const d = cartDiscount(); if (!d) return null;
  const pre = String((S.settings && S.settings.coupon) || '');
  if (!/^[a-z0-9_]{3,20}$/.test(pre)) return null;
  return pre + '-' + Math.round(Number(d.tier.min));
}
async function checkoutLink() {
  const qty = new Map();
  for (const c of S.cart) { const p = P(c.id); if (!p || p.oos || !Number.isInteger(c.id) || c.id <= 0) continue; qty.set(c.id, Math.min(99, (qty.get(c.id) || 0) + Math.max(1, Math.round(c.qty) || 1))); }
  if (!qty.size) return null;
  const parts = [...qty].map(([id, n]) => id + ':' + n).join(',');
  const code = await cartCoupon();
  const coupon = code ? '&coupon=' + encodeURIComponent(code) : '';
  return SITE + '/checkout-link/?products=' + parts + coupon;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('#checkout'); if (!t) return;
  if (!S.cart.some((c) => P(c.id) && !P(c.id).oos)) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (t.disabled) return; t.disabled = true;
  checkoutLink().then((url) => { if (url) location.href = url; else t.disabled = false; }, () => { t.disabled = false; });
}, true);
