/* «تخيّل مع ابتكر» — «كمّل الشراء» (part two — decision 17, phase 9). The prototype's checkout only said «في الموقع الحقيقي بيكمّل على
   صفحة الدفع بتاعة ووكومرس»; here it goes there: WooCommerce's own shareable checkout link (/checkout-link/?products=<id>:<qty>,…
   &coupon=<code> — tried on ibtekr.club 23 Dec: every piece in one cart, cash on delivery offered, a missing coupon only noted) — nothing on
   WordPress changed, nothing written from here. The coupon goes with the link only when the cart holds a whole look (the page's own rule
   for the discount — cartTotals) and the team set one (settings «sell».coupon). Runs after app.js on the customer's page (its globals). */
const SITE = (() => { try { return new URL(IBImagineBoot.SHOP).origin; } catch (e) { return 'https://ibtekr.club'; } })();
function checkoutLink() {
  const qty = new Map();
  for (const c of S.cart) { const p = P(c.id); if (!p || p.oos || !Number.isInteger(c.id) || c.id <= 0) continue; qty.set(c.id, Math.min(99, (qty.get(c.id) || 0) + Math.max(1, Math.round(c.qty) || 1))); }
  if (!qty.size) return null;
  const parts = [...qty].map(([id, n]) => id + ':' + n).join(',');
  const code = String((S.settings && S.settings.coupon) || '');
  const coupon = /^[A-Za-z0-9_-]{3,30}$/.test(code) && cartTotals().disc > 0 ? '&coupon=' + encodeURIComponent(code) : '';
  return SITE + '/checkout-link/?products=' + parts + coupon;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('#checkout'); if (!t) return;
  const url = checkoutLink(); if (!url) return;
  e.stopImmediatePropagation(); e.preventDefault();
  t.disabled = true; location.href = url;
}, true);
