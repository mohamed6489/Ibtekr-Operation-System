// SF-001 · test v2 · on b16bfc7f · 2026-12-29 · its place in the repository: tests/functions/maker-ledger-edges.test.mjs
// The maker's ledger where the 83 golden cases do not reach: what is written and is not a number, a movement that does not say what it is,
// an order that left the book, and a product with no chosen category. A mistake in the input is told, never paid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const G = {}; G.globalThis = G; runInNewContext(readFileSync(new URL('../../supabase/functions/_shared/maker-ledger.js', import.meta.url), 'utf8'), G);
const L = G.IBMakerLedger, A = { makers: { A: { percent: 40 } } };
const share = (line, given = A) => { const s = L.lineShare({ price: 1000, qty: 1, ...line }, given); return [s.ibtekr, s.maker]; };
const order = (x = {}) => ({ kind: 'order', orderId: 'O', from: 0, amount: 600, status: 'completed', ...x }), refund = (x = {}) => ({ kind: 'refund', orderId: 'O', from: 1, amount: -60, ...x });
const told = (f, say) => assert.throws(f, /maker-ledger/, say);

test('a rate, a fee, a price, a discount or an amount that is written and is not a number is told, wherever it is written', () => {
  for (const [say, line, given] of [['the maker', {}, { makers: { A: { percent: '40%' } } }], ['the product', { own: { percent: '40%' } }], ['the site, in Arabic digits', {}, { site: { percent: '٤٠' } }], ['a category', { categories: [5] }, { site: { by_category: { 5: { percent: '35%' }, all: { percent: 30 } } } }],
    ['a fee', { own: { percent: 10, fee: '10 EGP' } }], ['a price', { price: '1,000' }], ['no price', { price: null }], ['a quantity', { qty: 'two' }], ['a discount', { discount: '10%' }], ['a shared discount', { discount: 100, discount_from: 'shared', shared: '50%' }]]) told(() => share(line, given), say);
  told(() => L.orderShares({ id: 'O', shipping: '395 EGP', lines: [{ price: 100, qty: 1 }] }, { ...A, shipping_to: 'admin' }), 'the shipping');
  for (const amount of ['600 EGP', undefined, null, '']) told(() => L.availableOf([order({ amount })], 9, {}), `an amount: ${amount}`);
  assert.deepEqual([share({ own: { percent: '12.5' } }), share({ own: { percent: 0 } }), share({ own: { percent: '' } }), share({ discount: '' })], [[125, 875], [0, 1000], [400, 600], [400, 600]], 'a number as text is a number, zero is a rate, and nothing written is nothing');
});

test('a quantity of zero is nothing; one that is not written is one', () => {
  assert.deepEqual([share({ qty: 0 }), share({ qty: '0' }), share({ qty: undefined }), share({ qty: null })], [[0, 0], [0, 0], [400, 600], [400, 600]]);
});

test('a line, a discount and the shipping each say whose they are', () => {
  const two = { makers: { A: { percent: 10 }, B: { percent: 20 } } };
  told(() => share({}, two), 'a silent line and two makers'); told(() => share({ maker: 'Z' }, two), 'a maker who is not in the list'); assert.deepEqual(share({ maker: 'B' }, two), [200, 800]);
  told(() => share({ discount: 50, discount_from: 'Ibtekr' }), 'a discount from nobody we know');
  const ship = (to) => L.orderShares({ id: 'O', shipping: 395, lines: [{ price: 100, qty: 1 }] }, { ...A, ...(to === undefined ? {} : { shipping_to: to }) }).map((o) => [o.ibtekr, o.maker])[0];
  for (const to of [undefined, '', 'Admin', 'maker']) told(() => ship(to), `shipping_to ${to}`); assert.deepEqual([ship('admin'), ship('seller')], [[435, 60], [40, 455]]);
});

test('the day: a number or a date, the same on both sides, and never missing', () => {
  const on = (day, from) => L.availableOf([order({ from })], day, {});
  assert.deepEqual([on('2026-12-28', '2027-01-04'), on('2027-01-04', '2027-01-04'), on(6, 7), on(7, 7)], [0, 600, 0, 600]);
  for (const [day, from] of [[5, '2027-01-04'], ['2027-01-04', 5], ['2027-01-04', '2027-01-04T10:00:00Z'], [undefined, 5], [5, null]]) told(() => on(day, from), `${day} · ${from}`);
});

test('a movement says what it is: an order has a status, and a kind nobody knows is told', () => {
  for (const x of [{ status: undefined }, { status: null }, { status: '' }]) told(() => L.availableOf([order(x)], 9, {}), 'an order with no status is not paid');
  for (const kind of ['Refund', 'fee', 'cod']) told(() => L.availableOf([{ kind, from: 0, amount: 50 }], 9, {}), kind);
  assert.equal(L.availableOf([order({ status: 'processing' }), refund()], 9, {}), -60, 'a refund is taken on its day, even before its order is due');
});

test('an order that left the book takes its refunds with it, and so does a cash order when cash is out', () => {
  for (const status of ['refunded', 'cancelled', 'failed', 'wc-refunded', 'wc-cancelled']) assert.equal(L.availableOf([order({ status }), refund()], 9, {}), 0, status);
  assert.equal(L.availableOf([order({ cash: true }), refund()], 9, { cod_excluded: true }), 0); assert.equal(L.availableOf([order({ cash: true }), refund()], 9, {}), 540);
  assert.equal(L.availableOf([order({ orderId: 7, status: 'refunded' }), refund({ orderId: '7' })], 9, {}), 0, 'the same order, as a number and as text');
});

test('a product with no chosen category: by the names, the first with nothing of the product\'s under it, however far down', () => {
  const of = (categories, parents, names) => L.categoryOf({ categories }, { categories: parents, ...(names ? { category_names: names } : {}) });
  const tree = { lamps: 'decor', shade: 'lamps', wall: 'decor', cups: 'kitchen' };
  assert.deepEqual([of(['decor', 'shade'], tree), of(['decor', 'lamps', 'shade'], tree), of(['decor', 'wall', 'shade'], tree), of(['decor'], tree), of(['cups', 'decor'], tree)], ['shade', 'shade', 'shade', 'decor', 'cups'], 'a grandchild counts even when the one between is not on the product');
  const names = { 11: 'Lamps', 12: 'Shades', 5: 'Decor' }, ids = { 11: 5, 12: 11 };
  assert.deepEqual([of([5, 12], ids, names), String(of(['5', '12'], ids, names))], [12, '12'], 'a number and its text are the same category');
  assert.equal(of([10], { 10: 10 }), 10, 'its own parent'); assert.ok([1, 2].includes(of([1, 2], { 1: 2, 2: 1 })), 'a circle ends'); assert.equal(L.categoryOf({ chosen: [9, 3], categories: [1] }, {}), 9);
  const given = { categories: { 20: null, 10: 20 }, site: { by_category: { 20: { percent: 40 }, all: { percent: 35 } } } };
  assert.equal(L.rateOf({ price: 100, categories: [10] }, given).percent, 35, 'a child takes «all», not its parent\'s 40');
});
