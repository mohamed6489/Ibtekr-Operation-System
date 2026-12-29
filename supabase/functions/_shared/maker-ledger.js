// The maker's ledger — what Ibtekr keeps and what the maker takes, and what is available to him (storefront-1 / B1 —
// docs/superpowers/plans/2026-12-28-storefront-0.md, output 6). The rule is Dokan's own: `tools/storefront/dokan/README.md` writes it in
// words, `tests/fixtures/ledger/dokan.json` is Dokan's answer in 83 cases, and `tests/tools/storefront-golden.test.mjs` is a second,
// independent reading of the same words. This file is the one the system uses: the same numbers, line by line and event by event.
//
// What it does NOT do: it inherits nothing. The category rates arrive flat (a parent category's number is never passed to its child —
// the shop writes the effective number on every category when it sends it to Dokan), and the shop's settings (waiting days, the least
// withdrawal, cash-on-delivery in or out, which statuses are due) are inputs. No number of them is written in this code.
(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const written = (v) => v != null && v !== '';
  // a value the book depends on: empty is empty, a number is a number, and anything written that is not a number is a mistake the caller
  // must hear about (a '40%' read as 0 pays the maker everything — review v2 · item 7)
  const strictNum = (v, what) => {
    if (!written(v)) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error('maker-ledger: ' + what + ' is not a number: ' + String(v));
    return n;
  };
  // a day: a whole number of days, or a YYYY-MM-DD date — both sides of a comparison must be the same kind (review v2 · item 1)
  const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const dayOf = (v, what) => {
    if (!written(v)) return null;
    if (isDate(v)) return v;
    const n = strictNum(v, what);
    if (n == null || !Number.isInteger(n)) throw new Error('maker-ledger: ' + what + ' is not a day: ' + String(v));
    return n;
  };
  // the same kind on both sides: two numbers compare, two dates compare, and a mix is a mistake
  const sameDayKind = (a, b, what) => {
    if (a == null || b == null) return true;
    if (isDate(a) !== isDate(b)) throw new Error('maker-ledger: ' + what + ' mixes a day number and a date');
    return true;
  };
  // whole pounds, half away from zero — PHP's round(), which is what Dokan runs
  const round = (v) => Math.sign(v) * Math.floor(Math.abs(v) + 0.5 + 1e-9);
  const ZERO = Object.freeze({ percent: 0, fee: 0, from: 'default' });

  /** A rate as stored: a percent or a fee written is a rate — zero written is a rate too (a maker at 0% pays nothing, he is not
   *  «no rate, so the site's»). Nothing written at all is not a rate. */
  function rateShape(r) {
    if (!isObj(r)) return null;
    const has = (k) => r[k] != null && r[k] !== '';
    if (!has('percent') && !has('fee')) return null;
    return { percent: strictNum(r.percent, 'a percent') ?? 0, fee: strictNum(r.fee, 'a fee') ?? 0 };
  }
  /** The category a line takes its rate from: the one it carries, else the deepest of its own categories under the first parent —
   *  and a rate by category is looked up by that number, falling back to the rate's own «all» when it has one. */
  function categoryOf(line, given) {
    const parents = isObj(given && given.categories) ? given.categories : {};
    const cats = Array.isArray(line && line.categories) ? line.categories.filter((c) => c != null) : [];
    if (isObj(line) && Array.isArray(line.chosen) && line.chosen[0] != null) return line.chosen[0];
    // the README's rule (item 2): the product's categories in name order — the first one that names a main category says which one, and
    // the category taken is the first under it with nothing beneath it. A number sorts by its name (`category_names`), never by its digits.
    const names = isObj(given && given.category_names) ? given.category_names : {};
    const nameOf = (c) => (names[c] != null ? String(names[c]) : String(c));
    const byName = [...cats].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'en'));
    if (!byName.length) return null;
    // the first of them by name says which main category the product is in: it is a main one itself, or its own ancestors lead up to one
    // a number and its text are the same category (the site sends both), and every ancestor counts, not the direct parent only
    const key = (x) => String(x);
    const parentOf = (c) => { const v = parents[c] ?? parents[key(c)]; return v == null || key(v) === key(c) ? null : v; };
    const topOf = (c) => { let x = c; for (let p = parentOf(x), guard = 0; p != null && guard++ < 64; p = parentOf(x)) { if (key(p) === key(x)) break; x = p; } return x; };
    const main = topOf(byName[0]);
    // under main: some ancestor of it is main, and it is not main itself
    const under = (c) => { if (key(c) === key(main)) return false; for (let x = parentOf(c), guard = 0; x != null && guard++ < 64; x = parentOf(x)) if (key(x) === key(main)) return true; return false; };
    const below = byName.filter(under);
    const deepest = below.filter((c) => !below.some((o) => key(o) !== key(c) && (() => { for (let x = parentOf(o), guard = 0; x != null && guard++ < 64; x = parentOf(x)) if (key(x) === key(c)) return true; return false; })()));
    return deepest.length ? deepest[0] : main;
  }
  /** Which rate a line takes: the product's own → the maker's → the site's → nothing (zero). With a rate by category, the number of
   *  the line's own category, else the rate's «all»; a parent's number is never passed down. */
  function rateOf(line, given) {
    const g = isObj(given) ? given : {};
    const cat = categoryOf(line, g);
    const pick = (r, from) => {
      if (!isObj(r)) return null;
      // a rate by category: the line's own number, else the rate's «all» — and never the parent's number
      const x = r.by_category && isObj(r.by_category) ? (cat != null && isObj(r.by_category[cat]) ? r.by_category[cat] : (isObj(r.by_category.all) ? r.by_category.all : r)) : r;
      const shape = rateShape(x);
      return shape ? { ...shape, from } : null;
    };
    const makers = isObj(g.makers) ? g.makers : { A: {} };
    const keys = Object.keys(makers);
    // which maker a line belongs to: its own, else the only one in the list — and with more than one, a silent line or a name that is
    // not in the list is a mistake, never «the first one» (review v2 · item 5)
    let key = line && line.maker != null ? String(line.maker) : null;
    if (key == null) { if (keys.length === 1) key = keys[0]; else throw new Error('maker-ledger: a line names no maker and the list holds ' + keys.length); }
    else if (!keys.includes(key)) throw new Error('maker-ledger: the line\'s maker is not in the list: ' + key);
    return pick(line && line.own, 'product') || pick(makers[key], 'vendor') || pick(g.site, 'global') || { ...ZERO };
  }
  /** The discount Ibtekr pays itself: a discount from Ibtekr is put back on the price before the rate and taken from its share; a
   *  coupon the maker carries is already off the price and is not put back. */
  function paidByIbtekr(line) {
    const from = line && line.discount_from;
    // a discount says who carries it: Ibtekr, the maker, or shared — anything else written is a mistake, and nothing written is nothing
    if (written(from) && !['ibtekr', 'maker', 'shared'].includes(from)) throw new Error('maker-ledger: a discount from nobody we know: ' + String(from));
    const off = strictNum(line && line.discount, 'a discount') ?? 0;
    if (!off) return 0;
    const shared = strictNum(line.shared, 'a shared discount') ?? 0;
    if (from === 'ibtekr') return off;
    if (from === 'shared') return line.shared_type === 'percentage' ? off * shared / 100 : Math.min(off, shared);
    return 0;
  }
  /** One line: Ibtekr's share is rounded (half up) and never more than the line; the maker takes the exact rest. A discount Ibtekr
   *  paid can push Ibtekr's share under zero — that is the maker's extra, not a mistake. */
  function lineShare(line, given) {
    const l = isObj(line) ? line : {};
    const rate = rateOf(l, given);
    const off = strictNum(l.discount, 'a discount') ?? 0, paid = paidByIbtekr(l);
    const price = strictNum(l.price, 'a line\'s price');
    if (price == null) throw new Error('maker-ledger: a line has no price');
    // a quantity written as zero is zero pieces, not one (review v2 · item 8); only a missing one is 1
    const q = strictNum(l.qty, 'a line\'s quantity');
    const qty = q == null ? 1 : q;
    const total = price * qty - off;
    const ibtekr = Math.min(round((total + paid) * rate.percent / 100 + rate.fee * qty - paid), total);
    return { total, ibtekr, maker: total - ibtekr, percent: rate.percent, fee: rate.fee, from: rate.from };
  }
  /** One order: a line each, and a share each — the order's own shares are the sum of its lines. Shipping rides with the order to the
   *  maker when it is one maker's and the shop does not take it. */
  function orderShares(order, given) {
    const o = isObj(order) ? order : {};
    const g = isObj(given) ? given : {};
    const makers = isObj(g.makers) ? g.makers : { A: {} };
    const first = Object.keys(makers)[0];
    const by = new Map();
    for (const l of Array.isArray(o.lines) ? o.lines : []) {
      const k = l && l.maker != null ? l.maker : first;
      by.set(k, (by.get(k) || []).concat([lineShare(l, g)]));
    }
    // the order's own money, on a one-maker order (the shop's own setting decides whose the shipping is; an extra fee on the order
    // is Ibtekr's): the maker carries the shipping when the shop does not, Ibtekr takes the fee
    const single = by.size === 1;
    const ship = strictNum(o.shipping, 'an order\'s shipping') ?? 0, fee = strictNum(o.fee, 'an order\'s fee') ?? 0;
    // shipping the shop did not say whose it is cannot be paid to the maker in silence (review v2 · item 6)
    if (ship && !written(g.shipping_to)) throw new Error('maker-ledger: an order carries shipping and no shipping_to');
    // the shop says whose the shipping is: admin or seller, and nothing else — any other word paid the maker in silence (review v3 · item 4)
    if (written(g.shipping_to) && !['admin', 'seller'].includes(g.shipping_to)) throw new Error('maker-ledger: shipping_to is not admin or seller: ' + String(g.shipping_to));
    const makerShip = single && g.shipping_to === 'seller' ? ship : 0;
    const ibtekrExtra = single ? (g.shipping_to === 'admin' ? ship : 0) + fee : 0;
    const out = [];
    for (const [makerKey, lines] of by) {
      const ibtekr = lines.reduce((s, x) => s + x.ibtekr, 0) + ibtekrExtra, total = lines.reduce((s, x) => s + x.total, 0) + makerShip + ibtekrExtra;
      const maker = lines.reduce((s, x) => s + x.maker, 0) + makerShip;
      out.push({ makerKey, total, lines, ibtekr, maker });
    }
    return out;
  }
  /** What is available to a maker: the rows that have arrived (their day is the order's day + the waiting days) and are in a due
   *  status, less the refunds and the approved withdrawals. A pending withdrawal lowers nothing; a balance may go under zero. */
  const LEFT = ['refunded', 'cancelled', 'failed']; // an order in one of these is out of the book — and its refunds with it
  const bare = (x) => String(x == null ? '' : x).replace(/^wc-/, '');
  function availableOf(movements, day, settings) {
    const s = isObj(settings) ? settings : {};
    const due = (Array.isArray(s.due) && s.due.length ? s.due : ['wc-completed']).map(bare); // the shop's statuses, as WooCommerce names them
    const codOut = s.cod_excluded === true; // cash on delivery is not money in the balance (the shop's own setting)
    const today = dayOf(day, 'the balance day');
    const rows = (Array.isArray(movements) ? movements : []).filter(isObj);
    // the orders in the book, by id — a refund asks its order whether it is still there
    const orderOf = new Map();
    for (const m of rows) if ((m.kind || 'order') === 'order' && m.orderId != null) orderOf.set(String(m.orderId), m);
    const orderOut = (m) => LEFT.includes(bare(m.status)) || (codOut && m.cash === true);
    return rows.filter((m) => {
      const at = dayOf(m.from, 'a movement day');
      if (at == null) throw new Error('maker-ledger: a movement has no day');
      if (today == null) throw new Error('maker-ledger: the balance has no day');
      sameDayKind(at, today, 'a movement against the balance day');
      if (at > today) return false;
      const kind = m.kind || 'order';
      if (!['order', 'refund', 'withdraw'].includes(kind)) throw new Error('maker-ledger: a movement of a kind nobody knows: ' + String(kind));
      if (kind === 'order' && !written(m.status)) throw new Error('maker-ledger: an order with no status');
      if (kind === 'withdraw') return true;
      if (kind === 'refund') {
        // a refund is taken on its own day, even before its order is due — unless its order has left the book (items 2 and 3)
        const o = m.orderId == null ? null : orderOf.get(String(m.orderId));
        return o ? !orderOut(o) : m.orderIn !== false;
      }
      if (!due.includes(bare(m.status))) return false;
      if (codOut && m.cash === true) return false;
      return true;
    }).reduce((sum, m) => { const amt = strictNum(m.amount, 'a movement amount'); if (amt == null) throw new Error('maker-ledger: a movement with no amount'); return sum + amt; }, 0);
  }
  /** The whole book of one `given` (a golden case, or a shop's day): every order's shares, and the balance after each event. */
  function ledgerOf(given) {
    const g = isObj(given) ? given : {};
    const makers = isObj(g.makers) ? g.makers : { A: {} };
    const keys = Object.keys(makers);
    const wait = num(g.wait_days);
    const due = Array.isArray(g.due_statuses) && g.due_statuses.length ? g.due_statuses : ['wc-completed'];
    const rows = []; const orders = {}; const asked = {};
    const timeline = [];
    for (const e of Array.isArray(g.events) ? g.events : []) {
      if (!isObj(e)) continue;
      if (e.do === 'order') {
        const shares = orderShares(e, g);
        orders[e.id] = shares;
        for (const s of shares) rows.push({ kind: 'order', maker: s.makerKey, orderId: e.id, order: e.id, lines: s.lines, status: 'pending',
          from: num(e.day) + wait, cash: (e.payment || 'cod') === 'cod', amount: s.maker });
      } else if (e.do === 'status') {
        for (const r of rows) if (r.order === e.id && !(g.cod_excluded && r.cash)) r.status = String(e.to || '').replace(/^wc-/, '');
      } else if (e.do === 'refund') {
        const o = rows.find((r) => r.order === e.id && r.lines && (e.maker == null || r.maker === e.maker));
        if (o) (Array.isArray(e.lines) ? e.lines : []).forEach((x, i) => {
          const l = o.lines[i]; if (!l) return;
          const back = num(x.amount);
          // each side returns by its own share of the line: Ibtekr's part is rounded, the maker gets the rest of the refund
          rows.push({ kind: 'refund', maker: o.maker, orderId: e.id, from: num(e.day), amount: -(back - round(l.ibtekr / (l.total || 1) * back)) });
        });
      } else if (e.do === 'withdraw') {
        const k = e.maker != null ? e.maker : keys[0];
        const at = availableOf(rows.filter((r) => r.maker === k), e.day, { due, cod_excluded: g.cod_excluded === true });
        if (num(e.amount) <= at && num(e.amount) >= num(g.least_withdraw)) asked[e.id] = { maker: k, amount: num(e.amount) };
      } else if (e.do === 'approve') {
        const a = asked[e.id];
        if (a) rows.push({ kind: 'withdraw', maker: a.maker, from: num(e.day), amount: -a.amount });
      }
      timeline.push(Object.fromEntries(keys.map((k) => [k, availableOf(rows.filter((r) => r.maker === k), e.day, { due, cod_excluded: g.cod_excluded === true })])));
    }
    return { orders, timeline, rows };
  }

  const api = { round, rateOf, categoryOf, lineShare, orderShares, availableOf, ledgerOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBMakerLedger = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
