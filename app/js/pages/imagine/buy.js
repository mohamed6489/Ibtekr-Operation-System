/* «تخيّل مع ابتكر» — «كمّل الشراء» (part two — decision 17, phase 9). The prototype's checkout only said «في الموقع الحقيقي بيكمّل على
   صفحة الدفع بتاعة ووكومرس»; here it goes there: WooCommerce's own shareable checkout link (/checkout-link/?products=<id>:<qty>,…
   &coupon=<code> — tried on ibtekr.club 23 Dec: every piece in one cart, cash on delivery offered, a missing coupon only noted) — nothing on
   WordPress changed, nothing written from here. The look's coupon (one a look — decision 16) goes with the link only when the cart holds that
   whole look and the coupons are on the site (settings «sell».coupon = their prefix); a single piece and «صمّم أوضتك»'s room too (decision 16). Runs after app.js on the customer's page (its globals). */
const SITE = (() => { try { return new URL(IBImagineBoot.SHOP).origin; } catch (e) { return 'https://ibtekr.club'; } })();
// the cart's one coupon (cartDiscount in app.js — the same rule the cart shows): a whole look = its code <prefix>-<the look id's last 8>,
// a single piece = <prefix>-1 (both made by the team's save — woo-sync imagine_coupons, settings sell.coupon = the prefix once they are on
// the site), «صمّم أوضتك»'s room = a one-use code the server makes now (imagine room_coupon); none of them = the link without a coupon
async function cartCoupon() {
  const d = cartDiscount(); if (!d) return null;
  if (d.kind === 'room') { const r = await IBImagineAPI.roomCoupon(d.area, d.items); return r.ok && typeof r.coupon === 'string' && /^tkroom-[a-z0-9]{4,12}$/.test(r.coupon) ? r.coupon : null; }
  const pre = String((S.settings && S.settings.coupon) || '');
  if (!/^[a-z0-9_]{3,20}$/.test(pre)) return null;
  if (d.kind === 'single') return pre + '-1';
  return /^[0-9a-f-]{36}$/.test(String(d.look.id)) ? pre + '-' + String(d.look.id).replace(/-/g, '').slice(-8) : null;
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
