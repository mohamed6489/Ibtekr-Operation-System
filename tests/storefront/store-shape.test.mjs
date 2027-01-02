// SF-017 · what a request body may be (contract §3.2 check 4 and §4): sixty lines, one to fifty pieces, five codes, and
// an unknown key dropped without a word. A key that is there but wrong is refused with its own name.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  codesOf,
  lineOf,
  linesOf,
  MOST_LINES,
  MOST_QTY,
  quoteAskOf,
  stateOf,
} from '../../supabase/functions/_shared/store-shape.js';

const line = (extra = {}) => ({ id: 105, qty: 1, ...extra });
const many = (n) => Array.from({ length: n }, (_, at) => ({ id: 1000 + at, qty: 1 }));

test("17.2 · a line keeps the contract's keys and drops a price or a name without a word", () => {
  assert.deepEqual(lineOf(line({ price: 1, name: 'x', total: 9 })).line, {
    id: 105,
    variation: null,
    qty: 1,
    options: null,
  });
  assert.equal(lineOf({ qty: 1 }).field, 'id', 'no id is the id that was wrong');
  assert.equal(lineOf({ id: 105, qty: 0 }).field, 'qty');
  assert.equal(lineOf({ id: 105, qty: 51 }).field, 'qty');
  assert.equal(lineOf({ id: 105, qty: 1.5 }).field, 'qty');
  assert.equal(lineOf('not a line').field, 'lines');
  assert.equal(lineOf(line({ qty: MOST_QTY })).line.qty, 50, 'fifty is the most');
  assert.equal(lineOf(line({ variation: 1051, options: { pa_color: 'beige' }, design: 'u.t' })).line.variation, 1051);
});

test('17.2 · sixty lines are taken and sixty-one are not', () => {
  assert.equal(linesOf(many(MOST_LINES)).lines.length, MOST_LINES);
  assert.equal(linesOf(many(MOST_LINES + 1)).field, 'lines');
  assert.equal(linesOf('not a list').field, 'lines');
  assert.equal(linesOf([line(), { id: 105, qty: 99 }]).field, 'qty', 'one bad line refuses the whole ask');
});

test("17.2 · the codes are five at most, upper case, and the state is one of the shop's", () => {
  assert.deepEqual(codesOf(['ten', ' Ten ', 7, '', 'x'.repeat(31), 'a', 'b', 'c', 'd']), ['TEN', 'A', 'B', 'C', 'D']);
  assert.deepEqual(codesOf('not a list'), []);
  assert.equal(stateOf('EG-01'), 'EG-01');
  assert.equal(stateOf('eg-01'), null, "a state is written the shop's way or not at all");
  assert.equal(stateOf('EG-1'), null);
  assert.equal(stateOf(undefined), null);
});

test('17.2 · the whole ask of a quote carries only what the action takes', () => {
  const read = quoteAskOf({ lang: 'ar', lines: [line({ qty: 2 })], coupons: ['ten'], state: 'EG-01', extra: true });
  assert.equal(read.ok, true);
  assert.deepEqual(Object.keys(read.ask).sort(), ['codes', 'lang', 'lines', 'state']);
  assert.deepEqual(read.ask.codes, ['TEN']);
  assert.equal(read.ask.lang, 'ar');
  const other = quoteAskOf({ lang: 'fr', lines: [line()] });
  assert.equal(other.ask.lang, 'en', 'a language the shop does not have is English');
  assert.equal(quoteAskOf({ lines: many(61) }).field, 'lines');
  assert.equal(quoteAskOf(null).ok, false, 'a body that is not there is refused');
});
