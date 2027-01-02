/* Ibtekr — a bundle's money: who owns it, how many sub-orders it makes, its discount ceiling, its price and its stock
   (Safwat 27 Dec — docs/superpowers/plans/2026-12-27-bundles-third-party-brief.md, «المراحل اللي تبدأ دلوقتي» ١; the reasoning in
   2026-12-27-bundles-third-party-review.md). The same file, byte for byte, is supabase/functions/_shared/bundle-rules.js — the page and
   the server run one rule (tests/domain/bundle-rules.test.mjs compares them). Not a block; pure: no network, no database, no money of
   its own, and no store number of its own (the site's store comes from settings — a «store» row, key ownVendor).
     · decision 1: the maker's price never moves. The bundle's discount comes off Ibtekr's share only, so a maker is paid the same
       whether the customer buys the pieces alone or in the bundle.
     · decision 3: one maker owns the bundle — it is his; more than one — the site's own «Ibtekr» store on Dokan, its number passed in.
     · decision 4: the sub-orders = the different makers, not the pieces (Dokan splits the order by each line's owner).
     · decision 6: the ceiling = the pieces' Ibtekr rates averaged by their prices, and on a platform minus that platform's commission
       (Amazon 15% → 18.6% − 15% = 3.6%).
     · decision 7: the bundle's stock = the least (a piece's available ÷ how many of it the bundle holds).
   a piece = { productId, makerId, name, sale, listPrice, qty, rate, fee, stock }
     sale   «سعر العرض» — the piece's own selling price (the products page's sale, else its price)
     listPrice the piece's own price before its discount (the products page's regular price). Missing, or lower than the selling
            price, counts as the selling price — a piece is never shown as more expensive than it is
     rate   Ibtekr's share of it, in %, or null when it is not visible — from IBProducts.commissionParams(rec), never a number written
            here (pieceOf(rec, qty, IBProducts.commissionParams(rec)) reads it; a flat commission has no rate and the fee carries it)
     fee    the flat fee on it — the same commissionParams
     qty    how many of it the bundle holds (1 when not given)
     stock  what is available of it (unknown = null: it does not hold the bundle back)
   ownerOf(pieces, ownStore) · subCount(pieces, ownStore) · capOf(pieces, channelRate = 0) → { cap, unknown } ·
   priceOf(pieces, discountPct, channelRate = 0) → { total, makers, ibtekr, discount, price, ibtekrAfter, overCap, unknown } ·
   customerOf(pieces, discountPct) → { listTotal, price, customerSaving, customerPct, unknown } ·
   stockOf(pieces) · pieceOf(rec, qty, commissionParams) · makerPriceOf(piece) · ibtekrOf(piece)
   priceOf's numbers:
     total       the pieces at their offer prices
     makers      what the makers are paid — the total minus Ibtekr's share, and the discount never touches it
     ibtekr      Ibtekr's share before the discount
     discount    the bundle's discount in pounds, whole tens rounded DOWN — the same direction as the ceiling, so rounding can never
                 give away more than the ceiling allows (21,550 × 12% = 2,586 → 2,580)
     price       what the customer pays
     ibtekrAfter Ibtekr's share after the discount
     overCap     the discount is past the ceiling: its percentage above the ceiling's, or its pounds above what the ceiling allows
                 (or above Ibtekr's own share, so his share can never go negative)
     unknown     a piece's Ibtekr rate is not visible: every number above is null and nothing is guessed (a member without
                 sensitive.commission sees «مش ظاهر», never a made-up share)
   customerOf's numbers are the customer's, and only the customer's (the prototype's rule): the pieces' original prices struck through
   (listTotal), what he pays (price — priceOf's), what he saved (customerSaving) and its percentage (customerPct, floored to one
   decimal). The discount's pounds and percentage (2,580 and 12%) are the admin screen's, not the shop's.
   The prototype's own example (the brief's phase 1): 21,550 · 4,020 · 17,530 · 12% → 18,970 · 1,440 — the three pieces are its three
   (14,500 at 18% · 6,500 at 20% · 550 at 20%, three makers), and its original prices 32,547 → 18,970 → the customer saves 13,577 (41.7%). */
(function (root, factory) {
  const api = factory();
  root.IBBundleRules = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const TEN = 10; // the discount is whole tens of pounds, rounded down (2,586 → 2,580)
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const r2 = (n) => Math.round(num(n) * 100) / 100;
  // a percentage shown to one decimal, rounded DOWN: the ceiling never allows a discount above the real average (18.65% → 18.6%)
  const floor1 = (n) => Math.floor((num(n) + 1e-9) * 10) / 10;
  const list = (pieces) => (Array.isArray(pieces) ? pieces.filter((p) => p && typeof p === 'object') : []);
  const qtyOf = (p) => {
    const q = Math.floor(num(p && p.qty));
    return q > 0 ? q : 1;
  };
  // a product record's own selling price (the products page's «سعر العرض»: its sale, else its price)
  const saleOf = (rec) => (rec ? num(rec.sale != null ? rec.sale : rec.price) : 0);
  // a piece's price before its own discount: its listPrice, and the selling price when that is missing or lower
  const listPriceOf = (p) => {
    const sale = num(p && p.sale);
    const was = num(p && p.listPrice);
    return was > sale ? was : sale;
  };
  // the site's own store (settings «store» › ownVendor) — never a number written in this file; null when it was not passed
  const storeOf = (v) => (v == null || v === '' ? null : num(v));
  // a piece's Ibtekr rate, or null when it is not visible (the commission itself is not known)
  const rateOf = (p) => {
    const r = p && p.rate;
    return r == null || r === '' || !Number.isFinite(Number(r)) ? null : Number(r);
  };
  // a piece's owner: its maker, else the site's own store
  const ownerKey = (p, store) => {
    const m = p && p.makerId;
    return m == null || m === '' ? store : num(m);
  };

  // Ibtekr's share of one piece, per unit: its rate of the piece's price + the flat fee (IBProducts.commissionOf's reading).
  // null when the rate is not visible — no share is guessed.
  function ibtekrOf(piece) {
    const rate = rateOf(piece);
    return rate == null ? null : r2(num(piece && piece.sale) * rate / 100 + num(piece && piece.fee));
  }
  // the maker's price of one piece, per unit — what he is paid, and it never moves (decision 1); null when the share is unknown
  function makerPriceOf(piece) {
    const share = ibtekrOf(piece);
    return share == null ? null : r2(num(piece && piece.sale) - share);
  }

  // a piece from a product record and the commission IBProducts.commissionParams(rec) returned — { rate, fee }, or null when the
  // commission is not visible. The maker's price is read from it here, so no rate is ever written in this file.
  // A commission the adapter did know but without a percentage (a flat one: { rate: null, fee }) is a 0% piece — the fee carries its
  // share; a commission that is not visible at all (null) leaves the rate null, and the bundle's numbers are then unknown.
  function pieceOf(rec, qty, commissionParams) {
    if (!rec || typeof rec !== 'object') return null;
    const c = commissionParams && typeof commissionParams === 'object' ? commissionParams : null;
    return {
      productId: rec.id == null ? null : num(rec.id),
      makerId: rec.vendorId == null ? null : num(rec.vendorId),
      name: rec.name == null ? '' : String(rec.name),
      sale: saleOf(rec),
      listPrice: rec.regular == null || rec.regular === '' ? null : num(rec.regular),
      qty: qtyOf({ qty }),
      rate: !c ? null : (c.rate == null ? 0 : num(c.rate)),
      fee: num(c && c.fee),
      stock: rec.stock == null || rec.stock === '' ? null : num(rec.stock),
    };
  }

  // the bundle's owner: its one maker, else the site's own store (decision 3); null when there are no pieces, or when there are
  // several makers and the store's number was not passed — the owner is then not something to guess
  function ownerOf(pieces, ownStore) {
    const store = storeOf(ownStore);
    const keys = new Set(list(pieces).map((p) => ownerKey(p, store)));
    if (!keys.size) return null;
    if (keys.size === 1) {
      const one = [...keys][0];
      return one == null ? null : num(one);
    }
    return store;
  }

  // the sub-orders the bundle makes: the different owners, not the pieces (decision 4) — one maker = one order, no split
  function subCount(pieces, ownStore) {
    const store = storeOf(ownStore);
    return new Set(list(pieces).map((p) => ownerKey(p, store))).size;
  }

  // the discount ceiling in % (decision 6): the pieces' Ibtekr rates averaged by their prices, minus the platform's commission.
  // A platform that takes more than the average leaves no ceiling at all (0), never a negative one. A rate that is not visible makes
  // the ceiling unknown rather than 0 — never discount what Ibtekr does not earn, and never claim it earns nothing.
  function capOf(pieces, channelRate) {
    const rows = list(pieces);
    if (rows.some((p) => rateOf(p) == null)) return { cap: null, unknown: true };
    let weight = 0;
    let share = 0;
    for (const p of rows) {
      const sale = num(p.sale) * qtyOf(p);
      if (!(sale > 0)) continue;
      weight += sale;
      share += sale * rateOf(p) / 100;
    }
    if (!(weight > 0)) return { cap: 0, unknown: false };
    return { cap: Math.max(0, floor1(floor1(share / weight * 100) - num(channelRate))), unknown: false };
  }

  // the bundle's price (decisions 1 and 6): the pieces at their offer prices, Ibtekr's share, the discount off Ibtekr's share only,
  // and what the customer pays. The platform's commission narrows the ceiling (channelRate), never the price.
  function priceOf(pieces, discountPct, channelRate) {
    const rows = list(pieces);
    const ceiling = capOf(rows, channelRate);
    if (ceiling.unknown) {
      return {
        total: null,
        makers: null,
        ibtekr: null,
        discount: null,
        price: null,
        ibtekrAfter: null,
        overCap: null,
        unknown: true,
      };
    }
    let total = 0;
    let ibtekr = 0;
    for (const p of rows) {
      const q = qtyOf(p);
      const sale = num(p.sale) * q;
      total += sale;
      ibtekr += sale * rateOf(p) / 100 + num(p.fee) * q;
    }
    total = r2(total);
    ibtekr = r2(ibtekr);
    const pct = Math.max(0, num(discountPct));
    const discount = r2(Math.floor(total * pct / 100 / TEN) * TEN);
    const allowed = r2(Math.min(ceiling.cap / 100 * total, ibtekr)); // what the ceiling allows, and never past Ibtekr's own share
    return {
      total,
      makers: r2(total - ibtekr),
      ibtekr,
      discount,
      price: r2(total - discount),
      ibtekrAfter: r2(ibtekr - discount),
      overCap: pct > ceiling.cap || discount > allowed,
      unknown: false,
    };
  }

  // the customer's side of the same bundle (the prototype's rule): the pieces' original prices struck through, what he pays, what he
  // saved and its percentage. The discount's pounds and percentage belong to the admin screen — the shop never shows them. Unknown
  // when priceOf is unknown: nothing about the customer is guessed either.
  function customerOf(pieces, discountPct) {
    const rows = list(pieces);
    const priced = priceOf(rows, discountPct);
    if (priced.unknown) return { listTotal: null, price: null, customerSaving: null, customerPct: null, unknown: true };
    let listTotal = 0;
    for (const p of rows) listTotal += listPriceOf(p) * qtyOf(p);
    listTotal = r2(listTotal);
    const customerSaving = r2(listTotal - priced.price);
    return {
      listTotal,
      price: priced.price,
      customerSaving,
      customerPct: listTotal > 0 ? floor1(customerSaving / listTotal * 100) : 0,
      unknown: false,
    };
  }

  // the bundle's stock (decision 7): the least (a piece's available ÷ how many of it the bundle holds); null when no piece's stock
  // is known. Running out never hides anything by itself — the admin or products.edit = F decides (decision 7).
  function stockOf(pieces) {
    let out = null;
    for (const p of list(pieces)) {
      if (p.stock == null || p.stock === '') continue;
      const n = Math.floor(num(p.stock) / qtyOf(p));
      if (n <= 0) return 0;
      out = out == null ? n : Math.min(out, n);
    }
    return out;
  }

  // B5 (29 Dec — brief-B5-v2 §2): what a bundle still misses before it is ready, as keys only — the Arabic words live in the page
  // (products-flow.js MISSING_WORDS, and the bundles page reads them from there). `pieces` is the bundle's pieces read from the
  // products' records now, so a product taken off the site counts as gone and the bundle says it is short of pieces.
  function missingOf(bundle, pieces) {
    const b = bundle && typeof bundle === 'object' ? bundle : {};
    const rows = list(pieces);
    return [
      !String(b.nameAr == null ? '' : b.nameAr).trim() && 'nameAr',
      !String(b.nameEn == null ? '' : b.nameEn).trim() && 'nameEn',
      rows.length < 2 && 'pieces',
      !b.categoryId && 'category',
      !(num(b.discountPct) > 0) && 'discount',
    ].filter(Boolean);
  }

  return Object.freeze({
    ownerOf,
    subCount,
    capOf,
    priceOf,
    customerOf,
    stockOf,
    pieceOf,
    makerPriceOf,
    ibtekrOf,
    saleOf,
    missingOf,
  });
});
