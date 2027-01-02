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

  const floor1 = (n) => Math.floor((num(n) + 1e-9) * 10) / 10;
  const list = (pieces) => (Array.isArray(pieces) ? pieces.filter((p) => p && typeof p === 'object') : []);
  const qtyOf = (p) => {
    const q = Math.floor(num(p && p.qty));
    return q > 0 ? q : 1;
  };

  const saleOf = (rec) => (rec ? num(rec.sale != null ? rec.sale : rec.price) : 0);

  const listPriceOf = (p) => {
    const sale = num(p && p.sale);
    const was = num(p && p.listPrice);
    return was > sale ? was : sale;
  };

  const storeOf = (v) => (v == null || v === '' ? null : num(v));

  const rateOf = (p) => {
    const r = p && p.rate;
    return r == null || r === '' || !Number.isFinite(Number(r)) ? null : Number(r);
  };

  const ownerKey = (p, store) => {
    const m = p && p.makerId;
    return m == null || m === '' ? store : num(m);
  };

  function ibtekrOf(piece) {
    const rate = rateOf(piece);
    return rate == null ? null : r2(num(piece && piece.sale) * rate / 100 + num(piece && piece.fee));
  }

  function makerPriceOf(piece) {
    const share = ibtekrOf(piece);
    return share == null ? null : r2(num(piece && piece.sale) - share);
  }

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

  function subCount(pieces, ownStore) {
    const store = storeOf(ownStore);
    return new Set(list(pieces).map((p) => ownerKey(p, store))).size;
  }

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
