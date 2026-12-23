/* «تخيّل مع ابتكر» — the whole-look discount in four tiers by the room's area and its number of pieces (decision 16 — صفوت).
   Letter for letter the rules of supabase/functions/_shared/imagine.js (TIERS0 · tiersOf · piecesOf · tierOf · lookPct · areaTier · roomPct —
   tests/functions/imagine-discount.test.mjs compares them): a look takes the tier of its pieces (quantities counted), fewer than the
   first tier's pieces = no discount, and a single piece is always the site's price. Loaded before app.js on both pages. */
(function () {
  'use strict';
  const TIERS0 = [{ to: 12, pieces: 2, pct: 5 }, { to: 20, pieces: 6, pct: 7 }, { to: 30, pieces: 9, pct: 10 }, { to: null, pieces: 12, pct: 12 }];
  function tiersOf(tiers) {
    if (!Array.isArray(tiers) || tiers.length !== 4) return null;
    const out = []; let prevTo = 0, prevN = 1;
    for (let i = 0; i < 4; i++) {
      const t = tiers[i] || {}, pct = Number(t.pct), n = Number(t.pieces), to = t.to === null || t.to === undefined ? null : Number(t.to);
      if (!(pct >= 0 && pct <= 50) || !Number.isInteger(n) || n < 2 || n > 40 || n <= prevN) return null;
      if (i < 3 ? !(to > prevTo && to <= 500) : to !== null) return null;
      out.push({ to, pieces: n, pct }); prevN = n; if (to !== null) prevTo = to;
    }
    return out;
  }
  const piecesOf = (look) => (Array.isArray(look && look.items) ? look.items : []).reduce((s, it) => s + Math.min(9, Math.max(1, Number(it && it.qty) || 1)), 0);
  function tierOf(look, tiers) {
    const T = tiersOf(tiers); if (!T) return -1;
    const n = piecesOf(look); let at = -1;
    T.forEach((t, i) => { if (n >= t.pieces) at = i; });
    return at;
  }
  function lookPct(look, discount, tiers) {
    const T = tiersOf(tiers);
    if (!T) { const d = Number(discount); return piecesOf(look) >= 2 && d >= 0 && d <= 50 ? d : 0; }
    const i = tierOf(look, T); return i < 0 ? 0 : T[i].pct;
  }
  function areaTier(area, tiers) {
    const T = tiersOf(tiers); const a = Number(area); if (!T || !(a > 0)) return -1;
    for (let i = 0; i < 4; i++) if (T[i].to === null || a <= T[i].to) return i;
    return 3;
  }
  function roomPct(area, look, discount, tiers) {
    const T = tiersOf(tiers);
    if (!T) return lookPct(look, discount, tiers);
    const one = { items: (Array.isArray(look && look.items) ? look.items : []).map((it) => ({ id: it && it.id, qty: 1 })) }; // distinct pieces: cheap copies never raise the tier
    const i = Math.min(areaTier(area, T), tierOf(one, T)); return i < 0 ? 0 : T[i].pct;
  }
  const api = { TIERS0, tiersOf, piecesOf, tierOf, lookPct, areaTier, roomPct };
  if (typeof window !== 'undefined') window.IBImagineDiscount = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
