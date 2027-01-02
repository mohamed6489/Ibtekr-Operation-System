// Money rules — what a cart costs: the price of a line with its choices, the coupons, the cart's gift, the shipping
// and the total (SF-015; rules C1-C3, contract §4). Every number the site shows and the server charges comes from here:
// the screen and the SQL take this file's answer, they do not do the sum again. It is also
// supabase/functions/_shared/money-rules.js, the same bytes, so it carries no import and no export.
(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const int = (v) => (Number.isSafeInteger(v) ? v : null);
  const list = (v) => (Array.isArray(v) ? v : []);
  /** A percentage of a sum, in whole pounds, rounded down: the shop's own way of taking a share of a line. */
  const shareOf = (sum, amount) => Math.floor((sum * amount) / 100);
  /** The whole of a percentage, to the nearest pound with the half going down (rule 5). */
  const wholeOf = (sum, amount) => Math.ceil(((sum * amount) / 100) - 0.5);
  /** A line of the cart as the sum it carries: the price of one piece times how many. */
  const sumOf = (line) => (int(line.sum) != null ? line.sum : (int(line.unit) || 0) * (int(line.qty) || 0));
  /** Whether a line is one the coupon was written for: its products or its groups, and not the ones it leaves out. */
  const lineFits = (line, coupon) => {
    const products = list(coupon.products);
    const groups = list(coupon.groups);
    const notGroups = list(coupon.not_groups);
    if (products.length && !products.includes(line.id)) return false;
    if (groups.length && !list(line.groups).some((one) => groups.includes(one))) return false;
    if (notGroups.length && list(line.groups).some((one) => notGroups.includes(one))) return false;
    if (coupon.no_sale && int(line.was) != null) return false;
    return true;
  };
  /** Why a coupon is not taken, or null: the first reason that holds wins, in the shop's own order. */
  function whyNot(coupon, facts) {
    if (!isObj(coupon)) return 'unknown';
    if (coupon.is_on === false) return 'unknown';
    if (coupon.soon) return coupon.is_public ? 'soon' : 'unknown';
    if (coupon.old) return 'old';
    if (int(coupon.uses) != null && (int(coupon.used) || 0) >= coupon.uses) return 'used';
    if (facts.usedBy !== null && facts.usedBy !== undefined) {
      const perPhone = int(coupon.uses_each);
      if (perPhone != null && Number(facts.usedBy[String(coupon.code)] || 0) >= perPhone) return 'used';
      if (coupon.first_only && Number(facts.usedBy.orders || 0) > 0) return 'used';
    }
    const goods = facts.lines.reduce((all, line) => all + sumOf(line), 0);
    if (int(coupon.least) != null && goods < coupon.least) return 'least';
    if (int(coupon.most) != null && goods > coupon.most) return 'most';
    return null;
  }
  /** The cart against a coupon tied to what is in it: a fixed amount is refused whole, a share is not. */
  const cartFits = (coupon, facts) => {
    if (coupon.kind !== 'cart') return true;
    const notGroups = list(coupon.not_groups);
    if (list(coupon.products).length || list(coupon.groups).length) {
      return facts.lines.some((line) => lineFits(line, coupon));
    }
    const anySale = coupon.no_sale && facts.lines.some((line) => int(line.was) != null);
    const anyOut = notGroups.length &&
      facts.lines.some((line) => list(line.groups).some((one) => notGroups.includes(one)));
    return !anySale && !anyOut;
  };
  /** The lines a coupon is written for, in the cart's own order. */
  const linesFor = (coupon, facts) => facts.lines.filter((line) => lineFits(line, coupon));
  /** The codes that count, read in order: an alone code drops the ones before it, and the ones after it are beside. */
  function codesThatCount(codes, coupons) {
    const kept = [];
    let beside = false;
    for (const raw of codes) {
      const code = String(raw || '').trim().toUpperCase();
      const coupon = coupons[code];
      if (beside) {
        kept.push({ code, coupon, say: 'beside' });
        continue;
      }
      if (isObj(coupon) && coupon.alone) {
        kept.length = 0;
        beside = true;
      }
      kept.push({ code, coupon });
    }
    return kept;
  }
  /** A fixed coupon over the pieces: an equal part each, and what a piece cannot take goes round again to the rest. */
  function spread(amount, pieces, roomOf) {
    const out = pieces.map(() => 0);
    const room = roomOf.map((value) => value);
    let left = amount;
    while (left > 0) {
      const open = pieces.map((_, at) => at).filter((at) => room[at] > 0);
      if (!open.length) break;
      const each = Math.floor(left / open.length);
      if (each === 0) {
        for (const at of open) {
          if (left <= 0) break;
          out[at] += 1;
          room[at] -= 1;
          left -= 1;
        }
        continue;
      }
      for (const at of open) {
        const take = Math.min(each, room[at]);
        out[at] += take;
        room[at] -= take;
        left -= take;
      }
    }
    return out;
  }
  /** Every piece of the cart in the order a discount walks it: dearest first, the cart's order within a price. */
  const piecesByPrice = (lines, only) => {
    const order = lines.map((line, at) => ({ line, at })).filter((one) => !only || only.includes(one.line))
      .sort((a, b) => (b.line.unit - a.line.unit) || (a.at - b.at));
    const out = [];
    for (const one of order) for (let n = 0; n < (int(one.line.qty) || 0); n += 1) out.push(one.line);
    return out;
  };
  /** What one coupon takes off, line by line: a share is taken from each line, a fixed amount from the cart. */
  function offOf(entry, facts, taken) {
    const coupon = entry.coupon;
    const lines = coupon.kind === 'cart' ? facts.lines : linesFor(coupon, facts);
    const left = (line) => sumOf(line) - (taken.get(line) || 0);
    const add = (line, value) => taken.set(line, (taken.get(line) || 0) + value);
    if (coupon.kind === 'cart') {
      const pieces = piecesByPrice(facts.lines);
      const rest = new Map();
      const roomOf = pieces.map((line) => {
        const room = rest.has(line) ? rest.get(line) : left(line);
        const take = Math.min(int(line.unit) || 0, Math.max(0, room));
        rest.set(line, room - take);
        return take;
      });
      const parts = spread(int(coupon.amount) || 0, pieces, roomOf);
      pieces.forEach((line, at) => add(line, parts[at]));
      return;
    }
    const total = lines.reduce((all, line) => all + sumOf(line), 0);
    const parts = lines.map((line) => shareOf(sumOf(line), coupon.amount));
    let want = wholeOf(total, coupon.amount);
    const given = parts.reduce((all, one) => all + one, 0);
    const order = piecesByPrice(lines);
    for (let at = 0; at < order.length && given < want; at += 1) {
      const line = order[at];
      const at2 = lines.indexOf(line);
      parts[at2] += 1;
      want -= 1;
    }
    lines.forEach((line, at) => add(line, Math.min(parts[at], left(line))));
  }
  /** The coupons of a cart, in the order the shop takes them: the shares smallest first, then the fixed amounts. */
  function takeCoupons(ask) {
    const facts = { lines: list(ask && ask.lines), usedBy: ask && ask.usedBy };
    const coupons = isObj(ask && ask.coupons) ? ask.coupons : {};
    const entries = codesThatCount(list(ask && ask.codes), coupons);
    const off = {};
    const say = {};
    const taken = new Map();
    const live = [];
    for (const entry of entries) {
      if (entry.say) {
        say[entry.code] = entry.say;
        continue;
      }
      const why = whyNot(entry.coupon, facts) || (cartFits(entry.coupon, facts) ? null : 'not_these');
      const none = why ? null : linesFor(entry.coupon, facts);
      if (why) {
        say[entry.code] = why;
        continue;
      }
      if (entry.coupon.kind !== 'cart' && none.length === 0) {
        say[entry.code] = 'not_these';
        continue;
      }
      live.push(entry);
    }
    const order = live.slice().sort((one, other) => {
      const share = (item) => (item.coupon.kind === 'cart' ? 1 : 0);
      if (share(one) !== share(other)) return share(one) - share(other);
      return (Number(one.coupon.amount) || 0) - (Number(other.coupon.amount) || 0);
    });
    for (const entry of order) {
      const before = new Map(taken);
      offOf(entry, facts, taken);
      let given = 0;
      taken.forEach((value, line) => {
        given += value - (before.get(line) || 0);
      });
      off[entry.code] = given;
    }
    return { lines: facts.lines.map((line) => ({ line, off: taken.get(line) || 0 })), off, say };
  }
  /** One piece's price: the price, the measured size (metre price over the area, half up), the choices that add. */
  function unitOf(ask) {
    const price = int(ask && ask.price);
    const was = int(ask && ask.was);
    if (price === null || price <= 0) return { unit: null, was: null, parts: [], say: 'gone' };
    const check = typeof ask.check === 'function' ? ask.check : () => null;
    const answers = list(ask && ask.answers);
    const parts = [];
    let unit = price;
    let measured = false;
    for (const field of list(ask && ask.fields)) {
      const answer = answers.find((one) => one && one.field === field.id);
      const value = answer ? answer.value : null;
      const wrong = check(field, value);
      if (wrong) return { unit: null, was: null, parts: [], say: wrong };
      const how = (field.price && field.price.kind) || 'none';
      if (how === 'area') {
        const size = isObj(value) ? value : {};
        if (int(size.length) == null || int(size.width) == null) continue;
        const meter = int(field.price.meter) || 0;
        const area = Math.floor(((size.length * size.width * meter) + 5000) / 10000);
        if (area <= 0) return { unit: null, was: null, parts: [], say: 'answer' };
        parts.push({ label: field.label, value: `${size.length}×${size.width}`, add: area - price });
        unit = area;
        measured = true;
      } else if (how === 'add') {
        const amount = int(field.price.amount) || 0;
        parts.push({ label: field.label, value, add: amount });
        unit += amount;
      }
    }
    return { unit, was: measured ? null : was, parts, say: null };
  }
  /** The cart's gift: the tier reached, what it takes off, how far the next one is. A working coupon stops it. */
  function giftOf(ask) {
    const goods = int(ask && ask.goods) || 0;
    const tiers = list(ask && ask.tiers).filter((one) => int(one && one.min) != null).sort((a, b) => a.min - b.min);
    if (!tiers.length) return null;
    const reached = tiers.filter((one) => goods >= one.min).pop() || null;
    const next = tiers.filter((one) => goods < one.min)[0] || null;
    if (!reached) return { min: tiers[0].min, percent: tiers[0].pct, off: 0, next: tiers[0].min - goods };
    if (ask && ask.hasCoupon) {
      return { min: reached.min, percent: reached.pct, off: 0, next: next ? next.min - goods : 0 };
    }
    const off = wholeOf(goods, reached.pct);
    return { min: reached.min, percent: reached.pct, off, next: next ? next.min - goods : 0 };
  }
  /** The pieces a line still has room for, when the same maker's stock is shared by more than one line. */
  function stockOf(lines) {
    const left = new Map();
    for (const line of lines) {
      if (!line.owner || int(line.left) == null) continue;
      if (!left.has(line.owner)) left.set(line.owner, line.left);
    }
    return left;
  }
  /** One line of the answer: its price, its choices, its stock and what the shop says about it. */
  function lineAnswer(fact, ask, stock, check) {
    const base = {
      at: 0,
      id: ask.id,
      variation: ask.variation == null ? null : ask.variation,
      qty: ask.qty,
      name: fact.name,
      path: fact.path,
      pic: fact.pic,
      picked: list(fact.picked),
      answers: [],
      unit: null,
      was: null,
      class: fact.class || 'plain',
      sum: 0,
      store: fact.store,
      days: fact.days,
      eta: null,
      left: null,
      say: null,
    };
    if (!fact.found) return { ...base, say: 'gone' };
    if (fact.varies && ask.variation == null) return { ...base, say: 'choose' };
    // SF-037 §3: a kit is priced and counted at the call from its pieces' own rows (bundle-rules.js), never from a stored number.
    // Its stock is the least of its pieces', and a piece that is out makes the kit «مش متاح مؤقتًا» without hiding it.
    if (fact.bundle && Array.isArray(fact.bundle.pieces) && fact.bundle.pieces.length) {
      const rules = root.IBBundleRules;
      if (!rules || typeof rules.priceOf !== 'function') return { ...base, say: 'gone' };
      const pieces = fact.bundle.pieces.map((one) => ({
        productId: one.product,
        makerId: one.vendor,
        sale: one.price,
        listPrice: one.was,
        qty: one.qty,
        rate: one.rate,
        fee: one.fee,
        stock: one.out ? 0 : one.stock,
      }));
      const pricedKit = rules.priceOf(pieces, fact.bundle.discount);
      // a piece whose rate the shop does not know leaves the kit unpriced rather than guessed
      if (pricedKit.unknown || pricedKit.price == null) return { ...base, say: 'gone' };
      const qty = int(ask.qty);
      if (qty === null || qty < 1 || qty > 50) return { ...base, say: 'answer' };
      if (pieces.some((one) => one.stock === 0)) return { ...base, say: 'out' };
      const room = rules.stockOf(pieces);
      let take = qty;
      let kitSay = null;
      if (room != null && take > room) {
        if (room <= 0) return { ...base, say: 'out' };
        take = room;
        kitSay = 'less';
      }
      return {
        ...base,
        qty: take,
        unit: pricedKit.price,
        was: null,
        sum: pricedKit.price * take,
        left: room == null ? null : room - take,
        say: kitSay,
        answers: [],
      };
    }
    const priced = unitOf({ price: fact.price, was: fact.was, fields: fact.fields, answers: ask.answers, check });
    if (priced.say) return { ...base, say: priced.say };
    // SF-037 §2: a design line is worth the design's own number when that is higher than the product's — a cheap design never rides a
    // dear product — and a design the shop will not price says its own word: `choose` (open it and confirm it) or `gone`. The numbers
    // are the design function's `prices` answer, one call per cart; nothing here trusts a price the page sent.
    const design = typeof ask.design === 'string' && ask.design.includes('.')
      ? ask.design.slice(0, ask.design.indexOf('.'))
      : '';
    const designSay = design ? String((ask.designSay || {})[design] || '') : '';
    if (designSay === 'choose' || designSay === 'gone') return { ...base, say: designSay };
    const designOwn = design ? int((ask.designs || {})[design]) : null;
    const unit = designOwn !== null && designOwn > priced.unit ? designOwn : priced.unit;
    const qty = int(ask.qty);
    if (qty === null || qty < 1 || qty > 50) return { ...base, say: 'answer' };
    if (fact.stock === 'out') return { ...base, say: 'out' };
    let take = qty;
    let say = null;
    let left = null;
    if (fact.owner && int(fact.left) != null) {
      const room = Math.max(0, stock.get(fact.owner) || 0);
      if (room <= 0) return { ...base, say: 'out' };
      if (take > room) {
        take = room;
        say = 'less';
      }
      stock.set(fact.owner, room - take);
      left = room - take;
    }
    return {
      ...base,
      qty: take,
      unit,
      was: priced.was,
      sum: unit * take,
      left,
      say,
      answers: list(ask.answers).map((one) => ({ field: one.field, value: one.value })),
    };
  }
  const codesInOrder = (ask, coupons) =>
    [
      ...new Set([...list(ask && ask.codes), ...Object.keys(coupons.off), ...Object.keys(coupons.say)].map((one) =>
        String(one).trim().toUpperCase()
      )),
    ]
      .filter((one) =>
        one && (one in coupons.off || one in coupons.say)
      );
  /** The whole sum of a cart (contract §4). Everything it needs is in `facts`; `ask` gives lines and codes. */
  function quoteOf(facts, ask) {
    const wanted = list(ask && ask.lines);
    const stock = stockOf(list(facts && facts.lines));
    const lines = wanted.map((one, at) => {
      const fact = list(facts.lines)[at] || { found: false };
      // the design numbers belong to the cart, not to the line: they are handed to each line here (SF-037 §2)
      const answer = lineAnswer(
        fact,
        { ...one, designs: ask && ask.designs, designSay: ask && ask.designSay },
        stock,
        facts.check,
      );
      return { ...answer, at };
    });
    const good = lines.filter((one) => one.unit != null);
    const coupons = takeCoupons({
      lines: good.map((one) => ({ id: one.id, unit: one.unit, qty: one.qty, groups: [], was: one.was })),
      coupons: facts.coupons,
      codes: ask && ask.codes,
      usedBy: facts.usedBy,
    });
    const off = new Map();
    coupons.lines.forEach(({ line, off: taken }) => off.set(line, taken));
    good.forEach((one, at) => {
      one.off = off.get(coupons.lines[at].line) || 0;
    });
    const goods = good.reduce((all, one) => all + one.sum, 0);
    const taken = good.reduce((all, one) => all + (one.off || 0), 0);
    const worked = Object.keys(coupons.off).filter((code) => !coupons.say[code]);
    const gift = giftOf({ goods, tiers: facts.tiers, hasCoupon: worked.length > 0 });
    const giftOff = gift ? gift.off : 0;
    const kinds = {};
    for (const one of good) kinds[one.class || 'plain'] = (kinds[one.class || 'plain'] || 0) + one.qty;
    const state = (ask && ask.state) || null;
    const shipped = state && typeof facts.ship === 'function' ? facts.ship(state, kinds) : null;
    const shipSay = !state ? 'state' : (shipped && shipped.reason === 'ok' ? null : 'none');
    const free = !shipSay && facts.free && facts.free.open &&
      goods - (facts.free.before_discount ? 0 : taken) >= facts.free.from;
    const shipPrice = shipSay ? null : (free ? 0 : shipped.price);
    const total = Math.max(0, goods - taken - giftOff + (int(shipPrice) || 0));
    const ready = good.length > 0 && lines.every((one) => one.say === null || one.say === 'less') && shipSay !== 'none';
    return {
      ready,
      lines,
      sums: { goods, off: taken + giftOff, ship: int(shipPrice), total },
      coupons: codesInOrder(ask, coupons).map((code) => ({
        code,
        off: coupons.off[code] || 0,
        say: coupons.say[code] || null,
        least: null,
        most: null,
      })),
      gift,
      ship: { state, price: int(shipPrice), say: free ? 'free' : shipSay },
      eta: null,
      deposit: (facts.deposit &&
        (good.some((one) => list(one.answers).length) ? facts.deposit.custom : facts.deposit.usual)) || null,
    };
  }
  const IBMoney = { unitOf, takeCoupons, giftOf, quoteOf, sumOf, shareOf, wholeOf };
  root.IBMoney = IBMoney;
  if (typeof module !== 'undefined' && module.exports) module.exports = IBMoney;
})(typeof globalThis !== 'undefined' ? globalThis : this);
