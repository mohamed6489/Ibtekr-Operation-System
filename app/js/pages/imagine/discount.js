/* «تخيّل مع ابتكر» — the discount = fixed values on the cart (decision 16 — صفوت «رقم ٣»): each tier { min: the cart's value from (ج.م),
   pct } is one site coupon `takhayal-<min>`; the customer sees the tiers on entry and the checkout link takes the highest one the cart
   reaches. Letter for letter the rules of supabase/functions/_shared/imagine.js (TIERS0 · tiersOf · cartTier —
   tests/functions/imagine-discount.test.mjs compares them). Loaded before app.js on both pages. */
(function () {
  'use strict';
  const TIERS0 = [{ min: 10000, pct: 5 }, { min: 20000, pct: 8 }, { min: 40000, pct: 12 }];
  function tiersOf(tiers) {
    if (!Array.isArray(tiers) || tiers.length < 1 || tiers.length > 5) return null;
    const out = []; let pm = 0, pp = 0;
    for (const t of tiers) {
      const min = Number(t && t.min), pct = Number(t && t.pct);
      if (!Number.isInteger(min) || min < 100 || min > 10000000 || min <= pm || !(pct > 0 && pct <= 50) || pct <= pp) return null;
      out.push({ min, pct }); pm = min; pp = pct;
    }
    return out;
  }
  function cartTier(total, tiers) {
    const T = tiersOf(tiers); const v = Number(total); if (!T || !(v > 0)) return -1;
    let at = -1; T.forEach((t, i) => { if (v >= t.min) at = i; }); return at;
  }
  const api = { TIERS0, tiersOf, cartTier };
  if (typeof window !== 'undefined') window.IBImagineDiscount = api;
})();
