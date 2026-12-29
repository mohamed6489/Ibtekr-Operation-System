// The maker's ledger (storefront-1 / B1): the rule of tools/storefront/dokan/README.md, held against Dokan's own answer in all 83 golden
// cases — line by line, and the balance after every event. tests/tools/storefront-golden.test.mjs is a second, independent reading of the
// same words; this file is the one the system ships, so the two must not be allowed to agree with each other and disagree with Dokan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const G = {}; G.globalThis = G;
runInNewContext(readFileSync(new URL('../../supabase/functions/_shared/maker-ledger.js', import.meta.url), 'utf8'), G);
const L = G.IBMakerLedger;
// the file runs in its own context: its arrays and objects carry that context's prototypes, so a strict compare goes through JSON
const J = (v) => JSON.parse(JSON.stringify(v));
const FILE = JSON.parse(readFileSync(new URL('../fixtures/ledger/dokan.json', import.meta.url), 'utf8'));
const caseOf = (id) => FILE.cases.find((c) => c.id === id);

test('the fixture is whole: 83 cases, each with its answer', () => {
  assert.equal(FILE.count, 83);
  assert.equal(FILE.cases.length, 83);
  assert.ok(FILE.cases.every((c) => c.given && c.expect && c.expect.orders && c.expect.timeline));
});

test('every order, line by line: the same percent, fee, source, and the same two shares as Dokan', () => {
  let lines = 0, orders = 0;
  for (const c of FILE.cases) {
    const led = L.ledgerOf(c.given);
    const refunds = c.given.events.some((e) => e.do === 'refund');
    for (const [id, want] of Object.entries(c.expect.orders)) {
      const mine = led.orders[id] || [];
      assert.equal(mine.length, want.length, c.id + ': the orders of a maker');
      want.forEach((w, i) => {
        const m = mine[i];
        assert.equal(m.makerKey, w.maker_key, c.id + ': the maker');
        w.lines.forEach((wl, j) => {
          const ml = m.lines[j];
          assert.equal(ml.percent, Number(wl.percent || 0), c.id + ': percent');
          assert.equal(ml.fee, Number(wl.fee || 0), c.id + ': fee');
          assert.equal(ml.from, wl.from, c.id + ': which rate spoke');
          if (!refunds) { assert.equal(ml.ibtekr, wl.ibtekr, c.id + ': Ibtekr\'s share'); assert.equal(ml.maker, wl.maker, c.id + ': the maker\'s'); }
          lines++;
        });
        if (!refunds) {
          assert.equal(m.ibtekr, w.ibtekr, c.id + ': the order\'s Ibtekr share');
          assert.equal(m.maker, w.maker, c.id + ': the order\'s maker share');
          assert.equal(m.total, w.total, c.id + ': the order\'s total');
          assert.equal(m.maker, w.maker_due_written, c.id + ': what Dokan writes is what it counts');
          assert.equal(m.ibtekr + m.maker, m.total, c.id + ': the two shares are the whole order');
        }
        orders++;
      });
    }
  }
  assert.equal(lines, 93);
  assert.ok(orders >= 83);
});

test('every balance, after every event: 83 of 83 the same as Dokan', () => {
  let same = 0;
  for (const c of FILE.cases) {
    // six cases carry `ours`: the balance our own book must give, on purpose different from Dokan's (tools/storefront/dokan/README.md)
    const want = c.ours ?? c.expect.timeline.map((t) => t.balance);
    assert.deepEqual(J(L.ledgerOf(c.given).timeline), want, c.id);
    same++;
  }
  assert.equal(same, 83);
});

test('rule 1 — which rate: the product\'s own, else the maker\'s, else the site\'s, else nothing; zero written is a rate', () => {
  const given = { makers: { A: { percent: 0 } }, site: { percent: 30 } };
  assert.deepEqual(J(L.rateOf({ price: 100 }, given)), { percent: 0, fee: 0, from: 'vendor' }, 'a maker at 0% pays nothing — the site rate is not borrowed');
  assert.equal(L.rateOf({ price: 100, own: { percent: 12 } }, given).from, 'product');
  assert.equal(L.rateOf({ price: 100 }, { site: { percent: 30 } }).from, 'global');
  assert.deepEqual(J(L.rateOf({ price: 100 }, {})), { percent: 0, fee: 0, from: 'default' }, 'nothing written anywhere: no rate');
  assert.deepEqual(J(L.rateOf({ price: 100 }, { site: { fee: 7 } })), { percent: 0, fee: 7, from: 'global' }, 'a fee alone is a rate');
});

test('rule 2 — by category: the line\'s own number, else «all»; a parent\'s number is never passed down', () => {
  const given = { categories: { 20: null, 10: 20 }, site: { by_category: { 20: { percent: 40 }, all: { percent: 35 } } } };
  assert.equal(L.rateOf({ price: 100, categories: [20] }, given).percent, 40);
  assert.equal(L.rateOf({ price: 100, categories: [10] }, given).percent, 35, 'a child takes «all», not its parent\'s 40');
  assert.equal(L.rateOf({ price: 100 }, given).percent, 35, 'no category at all = «all»');
  assert.equal(caseOf('category-parent-number-only').expect.orders.O1[0].lines[0].percent, '35');
});

test('rule 3 — Ibtekr\'s share is rounded half up and never above the line; the maker takes the exact rest', () => {
  const g = { site: { percent: 50 } };
  const half = L.lineShare({ price: 719, qty: 1 }, g);
  assert.deepEqual([half.ibtekr, half.maker], [360, 359]);
  assert.equal(L.lineShare({ price: 1, qty: 1 }, g).ibtekr, 1, 'a half pound goes up');
  const over = L.lineShare({ price: 100, qty: 1, own: { percent: 150 } }, {});
  assert.equal(over.ibtekr, 100, 'never more than the line');
  assert.equal(over.maker, 0);
  // a discount Ibtekr paid is put back before the rate and taken from its share — its share can go under zero
  const paid = L.lineShare({ price: 100, qty: 1, own: { percent: 10 }, discount: 50, discount_from: 'ibtekr' }, {});
  assert.deepEqual([paid.total, paid.ibtekr, paid.maker], [50, -40, 90]);
});

test('rule 4 — every line is rounded on its own, and the order is the sum of its lines', () => {
  const g = { site: { percent: 33 } };
  const one = L.lineShare({ price: 10, qty: 3 }, g), two = L.lineShare({ price: 10, qty: 3 }, g);
  const order = L.orderShares({ id: 'O1', lines: [{ price: 10, qty: 3 }, { price: 10, qty: 3 }] }, g)[0];
  assert.equal(order.ibtekr, one.ibtekr + two.ibtekr, 'rounded twice, not once on the total');
  assert.equal(order.maker, one.maker + two.maker);
});

test('rule 5 — available: due orders by the order\'s own day, less refunds and approved withdrawals; pending lowers nothing', () => {
  const g = { makers: { A: { percent: 40 } }, wait_days: 7, least_withdraw: 0,
    events: [{ day: 0, do: 'order', id: 'O1', lines: [{ price: 1000, qty: 1 }] }, { day: 1, do: 'status', id: 'O1', to: 'completed' },
      { day: 7, do: 'withdraw', id: 'W1', amount: 600 }, { day: 8, do: 'approve', id: 'W1' }] };
  const led = L.ledgerOf(g);
  assert.deepEqual(J(led.timeline.map((t) => t.A)), [0, 0, 600, 0], 'the waiting days run from the order, and only the approval takes');
  assert.deepEqual(caseOf('due-waiting-days-from-order').expect.timeline.map((t) => [t.day, t.balance.A]), [[0, 0], [3, 0], [6, 0], [7, 600]]);
});

test('rule 6 — a refund: each side returns by its share, and a refund after a withdrawal can leave the balance under zero', () => {
  assert.equal(caseOf('refund-after-withdraw').expect.timeline.at(-1).balance.A, -600);
  const g = { makers: { A: { percent: 40 } }, events: [{ day: 0, do: 'order', id: 'O1', lines: [{ price: 1000, qty: 1 }] },
    { day: 1, do: 'status', id: 'O1', to: 'completed' }, { day: 2, do: 'refund', id: 'O1', lines: [{ amount: 500 }] }] };
  assert.equal(L.ledgerOf(g).timeline.at(-1).A, 300, 'the maker returns his own share of what came back');
});

test('the API the system calls: a line, and what is available to a maker on a day', () => {
  const movements = [{ from: 0, amount: 500, status: 'completed' }, { from: 5, amount: 200, status: 'pending' }, { kind: 'withdraw', from: 3, amount: -100 }];
  assert.equal(L.availableOf(movements, 4, { due: ['wc-completed'] }), 400);
  assert.equal(L.availableOf(movements, 9, { due: ['wc-completed'] }), 400, 'a pending row is not money yet');
  assert.equal(L.availableOf(movements, 9, { due: ['wc-completed', 'wc-pending'] }), 600);
  assert.equal(L.round(2.5), 3); assert.equal(L.round(-2.5), -3);
});
