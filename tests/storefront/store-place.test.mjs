// SF-034 · the write of an order (store-place.js): the token, the phone's tag, the book, and the alert when the book
// cannot be written. The database's own half is in supabase/tests/shop_orders.sql.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bookOf, cairoDayOf, tagOf, tokenOf } from '../../supabase/functions/_shared/store-place.js';

const FACTS = {
  settings: { wait_days: 7, least: 0, due: ['completed'], cod_excluded: false, shipping_to: 'seller' },
  site: { percent: 10, fee: 0 },
  vendors: { v1: { rate: { type: 'fixed', rate: 40, flat: null }, category_rates: [] } },
  products: { 105: { category_ids: [7], chosen: [], commission: null } },
  categories: { parents: {}, names: { 7: 'Lamps' }, twin: {} },
};

const MADE = {
  order: 20000001,
  number: '20000001',
  subs: [],
  lines: [{ id: 11, product: 105, price: 2650, qty: 2, discount: 0, vendor: 'v1' }],
};

/** The deps of one book: every call written down, and an answer the test chooses. */
function depsOf({ facts = FACTS, answer = { written: 1, kept: 0 }, alerts = [] } = {}) {
  const calls = [];
  return {
    calls,
    now: 1798000000,
    db: {
      rpc: async (name, args) => {
        calls.push([name, args]);
        if (name === 'shop_book_facts') return facts;
        if (name === 'mk_order') return answer;
        if (name === 'shop_alert') {
          alerts.push(['shop_alert', args]);
          return 1;
        }
        return null;
      },
      from: (table) => ({
        insert: async (row) => {
          alerts.push([table, row]);
          return {};
        },
      }),
      alert: (row) => alerts.push(['shop_alert', row]),
    },
  };
}

test('34.11 · the token is the same for the same key, and it is not the key itself', async () => {
  const one = await tokenOf('thanks-secret', '11111111-2222-4333-8444-555555555555');
  const two = await tokenOf('thanks-secret', '11111111-2222-4333-8444-555555555555');
  const other = await tokenOf('thanks-secret', '99999999-8888-4777-8666-555555555555');
  assert.equal(one, two);
  assert.notEqual(one, other);
  assert.match(one, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(!one.includes('11111111'), 'the key is not in the token');
});

test('34.11 · the phone tag is an HMAC in hex, and the same phone gives the same tag', async () => {
  const one = await tagOf('phone-secret', '01012345678');
  assert.match(one, /^[0-9a-f]{64}$/);
  assert.equal(one, await tagOf('phone-secret', '01012345678'));
  assert.notEqual(one, await tagOf('another-secret', '01012345678'));
  assert.ok(!one.includes('01012345678'));
});

test('34.1 · the book is read and written once, with the day counted by Cairo', async () => {
  const deps = depsOf();
  const book = await bookOf(deps, MADE, { quote: { sums: { ship: 150 } } });
  assert.equal(book.written, 1);
  const names = deps.calls.map((one) => one[0]);
  assert.deepEqual(names, ['shop_book_facts', 'mk_order']);
  assert.deepEqual(deps.calls[0][1].p_vendors, ['v1']);
  assert.deepEqual(deps.calls[0][1].p_products, [105]);
  assert.equal(deps.calls[0][1].p_day, cairoDayOf(deps.now));
  const asked = deps.calls[1][1].p;
  assert.equal(asked.day, cairoDayOf(deps.now));
  assert.equal(asked.main, 20000001);
  assert.equal(asked.cash, true);
  assert.equal(asked.orders[0].vendor, 'v1');
  assert.deepEqual(asked.orders[0].parts.map((one) => one.part), ['11', 'shipping']);
  assert.equal(asked.orders[0].parts[0].maker, 3180, 'forty percent of 5,300 goes to the maker');
  assert.equal(asked.orders[0].parts[1].maker, 150, 'the shipping goes to the maker when the settings say so');
});

test('34.1 · a book that cannot be written leaves the order and writes an alert', async () => {
  const alerts = [];
  const deps = depsOf({ answer: { error: 'mk_book: settings' }, alerts });
  const book = await bookOf(deps, MADE, { quote: { sums: { ship: 0 } } });
  assert.equal(book.error, 'mk_book: settings');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0][0], 'shop_alert');
  assert.match(alerts[0][1].p_title, /IB-20000001/);
});
