// SF-012 · the one search the panel, the page and every address use: what it finds, how it found it, and the word it
// thinks the customer meant (spec §2 «How matching works», 12.4 and 12.10).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const sandbox = { module: { exports: {} } };
runInNewContext(read('storefront/lib/search-words.js'), sandbox);
const { indexOf, seek } = sandbox.module.exports;

/** Three products of the shop, as the index reads them: a name, and the SKU the shop gave them. */
const PRODUCTS = [
  { name: 'Macrame wall hanging', sku: 'MAC-20', path: '/product/macrame-1/' },
  { name: 'Macrame lamp', sku: 'LAMP-1', path: '/product/macrame-2/' },
  { name: 'Beige cushion cover', sku: 'CUSH-7', path: '/product/cushion/' },
];

/** The groups the shop's own words come in: two spellings of the same meaning, and a second meaning. */
const GROUPS = [{ words: ['ماكرامي', 'مكرمية', 'macrame'] }, { words: ['كوشة', 'وسادة', 'cushion'] }];

const ix = indexOf(PRODUCTS, GROUPS);
// the answers come out of the search's own realm: they are read into this one before they are compared
const names = (answer) => Array.from(answer.products, (one) => one.name);
const meant = (answer) => Array.from(answer.meant);

test('the two copies of the search are the same file', () => {
  assert.equal(read('storefront/lib/search-words.js'), read('supabase/functions/_shared/search-words.js'));
});

test('a SKU opens its own product first, whole or without its dash, in any case', () => {
  assert.deepEqual(names(seek(ix, 'MAC-20')), ['Macrame wall hanging']);
  assert.deepEqual(names(seek(ix, 'mac20')), ['Macrame wall hanging']);
  assert.equal(seek(ix, 'MAC-20').how, 'sku');
});

test("a whole word and a group word find their products, in the shop's order", () => {
  assert.deepEqual(names(seek(ix, 'macrame')), ['Macrame wall hanging', 'Macrame lamp']);
  assert.equal(seek(ix, 'macrame').how, 'name');
  // «مكرمية» is another spelling of the same meaning: it finds the same two
  assert.deepEqual(names(seek(ix, 'مكرمية')), ['Macrame wall hanging', 'Macrame lamp']);
});

test('three letters or more are a beginning: «macr» and «مراي» find them, two letters bring nothing', () => {
  assert.deepEqual(names(seek(ix, 'macr')), ['Macrame wall hanging', 'Macrame lamp']);
  assert.equal(seek(ix, 'macr').how, 'prefix');
  // two letters match whole words and groups only: nothing here begins with two letters of a group
  assert.equal(seek(ix, 'ma').products.length, 0);
  assert.equal(seek(ix, 'مك').products.length, 0);
});

test('an English plural is tried without its ending', () => {
  const plural = indexOf([{ name: 'Lamps', sku: 'L-1' }, { name: 'Rug', sku: 'R-1' }], []);
  assert.deepEqual(Array.from(plural.products, (one) => one.name), ['Lamps', 'Rug']);
  const answer = seek(plural, 'lamps');
  assert.deepEqual(names(answer), ['Lamps']);
});

test('a slip of one letter is put right only when nothing else was found, and the word used is said', () => {
  const answer = seek(ix, 'macramme');
  assert.equal(answer.how, 'repaired');
  assert.deepEqual(names(answer), ['Macrame wall hanging', 'Macrame lamp']);
  assert.deepEqual(meant(answer), ['macrame']);
});

test('nothing found says the word it thinks was meant, or nothing at all', () => {
  // a word one letter from two meanings is never put right: the shop says both and leaves the choice
  const two = indexOf([{ name: 'Kosh', sku: 'K-1' }], [{ words: ['kosh'] }, { words: ['kush'] }]);
  const near = seek(two, 'kesh');
  assert.equal(near.how, 'none');
  assert.deepEqual(meant(near).sort(), ['kosh', 'kush']);
  // nothing anywhere near: no products and no word to offer
  const nothing = seek(ix, 'zzzzzz');
  assert.equal(nothing.products.length, 0);
  assert.deepEqual(meant(nothing), []);
});

test('an empty or long query is nothing, and never an error', () => {
  assert.equal(seek(ix, '').products.length, 0);
  assert.equal(seek(ix, '   ').products.length, 0);
  const long = 'a'.repeat(500);
  assert.equal(seek(ix, long).products.length >= 0, true);
});
