// The golden cases of the maker ledger (package storefront-0, output 6): the file is whole, its count is pinned, and
// the rule as the plan writes it in words gives Dokan's own answer in every case — or, in the six that carry `ours`,
// the answer our ledger gives on purpose instead. The rule here is the test's own reading, kept small — the ledger
// itself (package B1) is held against the same file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASES } from '../../tools/storefront/dokan/cases.mjs';
import { fixtureOf, textOf } from '../../tools/storefront/dokan/build.mjs';

const text = readFileSync(new URL('../fixtures/ledger/dokan.json', import.meta.url), 'utf8');
const FILE = JSON.parse(text);

// whole pounds, half away from zero (PHP's round)
const round = (v) => Math.sign(v) * Math.floor(Math.abs(v) + 0.5 + 1e-9);

/** The category a line is counted by: the one written on the product, else of its categories by name — the first says which top
 *  category, and under it the first that has none of the product's own categories below it. */
function categoryOf(line, parents) {
  const up = (c) => (parents[c] == null ? [] : [parents[c], ...up(parents[c])]),
    top = (c) => up(c).at(-1) ?? c,
    cats = [...(line.categories ?? [])].sort();
  return line.chosen?.[0] ?? cats.find((c) => top(c) === top(cats[0]) && !cats.some((x) => up(x).includes(c)));
}

/** Which rate a line takes: the product's own, else the maker's, else the site's; with rates by category, the number of the
 *  line's own category or «all» — a parent's number is not passed down. A rate counts when it has a percent or a fee, zero included. */
function rateOf(line, given) {
  const chosen = categoryOf(line, given.categories ?? {});
  const from = (r) => {
    if (!r) return null;
    const x = r.by_category ? r.by_category[chosen] ?? r : r;
    return x.percent == null && x.fee == null ? null : { percent: x.percent ?? 0, fee: x.fee ?? 0 };
  };
  const maker = (given.makers ?? { A: {} })[line.maker ?? Object.keys(given.makers ?? { A: {} })[0]];
  return from(line.own) ?? from(maker) ?? from(given.site) ?? { percent: 0, fee: 0 };
}

/** One line: Ibtekr's share is rounded and never more than the line, the maker takes the exact rest. A discount Ibtekr pays
 *  is put back on the price before the rate and then taken from Ibtekr's share. */
function shareOf(line, given) {
  const off = line.discount ?? 0, total = line.price * line.qty - off, { percent, fee } = rateOf(line, given);
  const paid = line.discount_from === 'ibtekr'
    ? off
    : line.discount_from === 'shared'
    ? (line.shared_type === 'percentage' ? off * line.shared / 100 : Math.min(off, line.shared))
    : 0;
  const ibtekr = Math.min(round((total + paid) * percent / 100 + fee * line.qty - paid), total);
  return { total, ibtekr, maker: total - ibtekr };
}

/** The balance after each event: completed orders whose waiting days (counted from the order's day) are over, less refunds and approved
 * withdrawals. An order that came back or was cancelled gives nothing and takes nothing: its share and its refunds go
 * out together, and so
 *  do those of a cash order when the setting leaves cash out. */
function balancesOf(given) {
  const makers = Object.keys(given.makers ?? { A: {} }),
    rows = [],
    asked = {},
    days = given.wait_days ?? 0,
    due = given.due_statuses ?? ['wc-completed'];
  const out = (r) => (given.cod_excluded && r.cash) || ['refunded', 'cancelled', 'failed'].includes(r.status);
  const at = (k, day) =>
    rows.filter((r) => r.maker === k && r.from <= day && !out(r) && (!r.lines || due.includes('wc-' + r.status)))
      .reduce((s, r) => s + r.amount, 0);
  return given.events.map((e) => {
    if (e.do === 'order') {
      const of = new Map();
      for (const l of e.lines) {
        const k = l.maker ?? makers[0];
        of.set(k, [...(of.get(k) ?? []), { ...shareOf(l, given), left: shareOf(l, given).total }]);
      }
      for (const [k, lines] of of) {
        rows.push({
          maker: k,
          order: e.id,
          lines,
          status: 'pending',
          from: e.day + days,
          cash: (e.payment ?? 'cod') === 'cod',
          amount: lines.reduce((s, l) => s + l.maker, 0) +
            (of.size === 1 && given.shipping_to !== 'admin' ? e.shipping ?? 0 : 0),
        });
      }
    }
    if (e.do === 'status') { for (const r of rows) if (r.order === e.id) r.status = e.to; }
    if (e.do === 'refund') {
      const o = rows.find((r) => r.order === e.id && r.lines && (!e.maker || r.maker === e.maker));
      e.lines.forEach((x, i) => {
        const l = o.lines[i];
        rows.push({
          maker: o.maker,
          order: o.order,
          status: o.status,
          cash: o.cash,
          from: e.day,
          amount: -(x.amount - round(l.ibtekr / l.total * x.amount)),
        });
      });
    }
    if (e.do === 'withdraw') {
      const k = e.maker ?? makers[0];
      if (e.amount <= at(k, e.day) && e.amount >= (given.least_withdraw ?? 0)) {
        asked[e.id] = { maker: k, amount: e.amount };
      }
    }
    if (e.do === 'approve') rows.push({ maker: asked[e.id].maker, from: e.day, amount: -asked[e.id].amount });
    return Object.fromEntries(makers.map((k) => [k, at(k, e.day)]));
  });
}

test('the golden file: count pinned, every case asked and answered, written by the tool', () => {
  assert.equal(FILE.count, 83);
  assert.equal(FILE.cases.length, FILE.count);
  assert.equal(new Set(FILE.cases.map((c) => c.id)).size, FILE.count);
  assert.deepEqual(
    FILE.cases.map(({ expect, ...c }) => c),
    JSON.parse(JSON.stringify(CASES)),
    'cases.mjs changed: run tools/storefront/dokan again',
  );
  assert.deepEqual(FILE.engine, { wordpress: '7.1.5', woocommerce: '11.3.2', dokan_lite: '5.3.4', decimals: 0 });
  assert.equal(textOf(FILE), text);
  const n = {};
  for (const c of FILE.cases) n[c.group] = (n[c.group] ?? 0) + 1;
  // the six the package asks for, and the two the site also has: coupons and orders of several makers
  assert.deepEqual(n, { general: 14, category: 18, fee: 6, discount: 6, split: 5, due: 9, withdraw: 8, refund: 17 });
});

test('build.mjs refuses a case without an answer and an answer without a case', () => {
  const c = [{ id: 'a', group: 'general' }], r = { engine: {}, results: [{ id: 'a', orders: {}, timeline: [] }] };
  assert.equal(fixtureOf(c, r).count, 1);
  assert.throws(() => fixtureOf([...c, { id: 'b' }], r), /no answer: b/);
  assert.throws(() => fixtureOf([], r), /no case: a/);
});

test('every share: Dokan and the rule in words agree, line by line', () => {
  let lines = 0;
  for (const c of FILE.cases) {
    const refunds = c.given.events.some((e) => e.do === 'refund');
    for (const e of c.given.events.filter((x) => x.do === 'order')) {
      const makers = [...new Set(e.lines.map((l) => l.maker ?? Object.keys(c.given.makers ?? { A: {} })[0]))];
      c.expect.orders[e.id].forEach((got, i) => {
        const mine = e.lines.filter((l) => (l.maker ?? makers[0]) === makers[i]);
        mine.forEach((l, j) => {
          const want = shareOf(l, c.given), rate = rateOf(l, c.given), g = got.lines[j];
          assert.equal(Number(g.percent || 0), rate.percent, `${c.id}: percent`);
          assert.equal(Number(g.fee || 0), rate.fee, `${c.id}: fee`);
          if (!refunds) {
            assert.deepEqual([g.ibtekr, g.maker], [want.ibtekr, want.maker], c.id);
            assert.equal(got.maker, got.maker_due_written, `${c.id}: what Dokan counts and what it writes`);
          }
          lines++;
        });
        if (!refunds) assert.equal(got.ibtekr + got.maker, got.total, `${c.id}: the two shares are the whole order`);
      });
    }
  }
  assert.equal(lines, 93);
});

test('every balance after each event: 77 the same as Dokan, and six ours on purpose', () => {
  let same = 0;
  const ours = [];
  for (const c of FILE.cases) {
    const dokan = c.expect.timeline.map((t) => t.balance);
    assert.deepEqual(balancesOf(c.given), c.ours ?? dokan, c.id);
    if (!c.ours) {
      same++;
      continue;
    }
    // only these may differ: an order that came back or was cancelled, and Dokan leaves the maker something of it — or
    // a debt for it
    ours.push(c.id);
    assert.notDeepEqual(c.ours, dokan, `${c.id}: the same as Dokan, so not a difference`);
    assert.ok(['refunded', 'cancelled'].includes(c.given.events.filter((e) => e.do === 'status').at(-1).to), c.id);
  }
  assert.equal(same, 77);
  assert.deepEqual(ours, [
    'refund-by-status',
    'refund-by-status-not-completed',
    'refund-by-status-after-withdraw',
    'refund-by-status-two-makers',
    'refund-part-then-status',
    'refund-part-then-cancelled',
  ]);
});

test('what a wrong ledger would get wrong is in the file', () => {
  const by = (id) => FILE.cases.find((c) => c.id === id).expect;
  // a parent category's number is not used for its children: 35 («all»), not 40
  assert.equal(by('category-parent-number-only').orders.O1[0].lines[0].percent, '35');
  assert.equal(by('category-spread-to-children').orders.O1[0].lines[0].percent, '40');
  // a pending withdrawal does not lower the balance; the approval does
  assert.deepEqual(by('withdraw-all').timeline.map((t) => t.balance.A), [0, 600, 600, 0]);
  // the waiting days run from the order, not from its completion
  assert.deepEqual(by('due-waiting-days-from-order').timeline.map((t) => [t.day, t.balance.A]), [
    [0, 0],
    [3, 0],
    [6, 0],
    [7, 600],
  ]);
  assert.equal(by('refund-after-withdraw').timeline.at(-1).balance.A, -600);
  assert.equal(by('discount-from-ibtekr-over-rate').orders.O1[0].ibtekr, -200);
  assert.equal(by('withdraw-too-much').timeline.at(-1).answer, 'dokan_withdraw_not_enough_balance');
  // the first category by name wins over a deeper one beside it; a refund already taken is not taken again by the
  // status after it
  assert.equal(by('category-three').orders.O1[0].lines[0].percent, '25');
  assert.deepEqual(by('refund-whole-then-status').timeline.map((t) => t.balance.A), [0, 431, 0, 0, 0]);
  // and what Dokan does with an order put in «refunded» by its status: the maker keeps all of it
  assert.deepEqual(by('refund-by-status').timeline.map((t) => t.balance.A), [0, 600, 600, 600]);
});
