/* «تخيّل مع ابتكر» — «كمّل الشراء» (part two — decision 17, phase 9). The prototype's checkout only said «في الموقع الحقيقي بيكمّل على
   صفحة الدفع بتاعة ووكومرس»; here it goes there: WooCommerce's own shareable checkout link (/checkout-link/?products=<id>:<qty>,…
   &coupon=<code> — tried on ibtekr.club 23 Dec: every piece in one cart, cash on delivery offered, a missing coupon only noted) — nothing on
   WordPress changed, nothing written from here. The look's coupon (one a look — decision 16) goes with the link only when the cart holds that
   whole look and the coupons are on the site (settings «sell».coupon = their prefix). Runs after app.js on the customer's page (its globals). */
const SITE = (() => { try { return new URL(IBImagineBoot.SHOP).origin; } catch (e) { return 'https://ibtekr.club'; } })();
// the coupon of the first look the cart holds whole (the page's own rule — cartTotals), once the team's save put the coupons on the site
// (settings sell.coupon = the prefix — woo-sync imagine_coupons; one code a look: <prefix>-<the look id's last 8>)
function lookCoupon() {
  const pre = String((S.settings && S.settings.coupon) || '');
  if (!/^[a-z0-9_]{3,20}$/.test(pre)) return null;
  const by = {}; S.cart.forEach((c) => { if (c.look && P(c.id)) (by[c.look] = by[c.look] || []).push(c.id); });
  for (const [lid, have] of Object.entries(by)) {
    const L = lookById(lid); if (!L || !/^[0-9a-f-]{36}$/.test(String(L.id))) continue;
    const need = lookItems(L).filter((it) => !isOOS(L, it.id)).map((it) => it.id);
    if (need.length >= 2 && lookPctOf(L) > 0 && need.every((id) => have.includes(id))) return pre + '-' + String(L.id).replace(/-/g, '').slice(-8);
  }
  return null;
}
function checkoutLink() {
  const qty = new Map();
  for (const c of S.cart) { const p = P(c.id); if (!p || p.oos || !Number.isInteger(c.id) || c.id <= 0) continue; qty.set(c.id, Math.min(99, (qty.get(c.id) || 0) + Math.max(1, Math.round(c.qty) || 1))); }
  if (!qty.size) return null;
  const parts = [...qty].map(([id, n]) => id + ':' + n).join(',');
  const code = lookCoupon();
  const coupon = code ? '&coupon=' + encodeURIComponent(code) : '';
  return SITE + '/checkout-link/?products=' + parts + coupon;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('#checkout'); if (!t) return;
  const url = checkoutLink(); if (!url) return;
  e.stopImmediatePropagation(); e.preventDefault();
  t.disabled = true; location.href = url;
}, true);
