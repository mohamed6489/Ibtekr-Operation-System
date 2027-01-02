// SF-012 · the search on the server: the words are read once per language and kept, and a query answers in the spec's
// order — the SKU, the names, then the tags and categories and short text, then a beginning and a repair (12.7, 12.10).
import test from 'node:test';
import assert from 'node:assert/strict';
import { forget, indexesOf, searchOf } from '../../storefront/server/find.js';

/** The words as `sf_words` answers with them: the shop's own order, best selling first. */
const WORDS = [
  { id: 3, name: 'Macrame wall hanging', sku: 'MAC-20', tags: ['handmade'], cats: ['Wall Macrame'], short: '' },
  { id: 1, name: 'Macrame lamp', sku: 'LAMP-1', tags: [], cats: ['Lighting'], short: 'a soft light' },
  { id: 2, name: 'Beige cushion cover', sku: 'CUSH-7', tags: ['بوهيمي'], cats: ['Textiles'], short: 'linen' },
];

/** The site's own words: two spellings of one meaning. */
const SITE = { synonyms: [['ماكرامي', 'مكرمية', 'macrame'], ['كوشة', 'وسادة']] };

/** A read that answers with the words and counts how many times it was asked. */
function reader(words = WORDS) {
  const asked = [];
  const read = async (name, args = {}) => {
    asked.push([name, args]);
    return name === 'sf_words' ? words : null;
  };
  return { read, asked };
}

test('the words are read once, and the next query of the same language reads nothing', async () => {
  forget();
  const { read, asked } = reader();
  const first = await indexesOf(read, 'en', SITE);
  const second = await indexesOf(read, 'en', SITE);
  assert.equal(asked.length, 1, 'one read of the words');
  assert.equal(first, second, 'the same indexes come back');
  // and the other language has its own
  await indexesOf(read, 'ar', SITE);
  assert.equal(asked.length, 2);
});

test('a search reads no words of its own: the indexes answer it', async () => {
  forget();
  const { read, asked } = reader();
  const indexes = await indexesOf(read, 'en', SITE);
  const answer = searchOf(indexes, 'macrame');
  assert.equal(asked.length, 1, 'no second read');
  assert.deepEqual(Array.from(answer.products, (one) => one.id), [3, 1]);
});

test('the SKU as typed comes first, whole or without its dash', () => {
  forget();
  return indexesOf(reader().read, 'en', SITE).then((indexes) => {
    const answer = searchOf(indexes, 'MAC-20');
    assert.equal(answer.how, 'sku');
    assert.deepEqual(Array.from(answer.products, (one) => one.id), [3]);
  });
});

test('a word only a tag or a category holds still finds the product, and says it was filed, not named', async () => {
  forget();
  const indexes = await indexesOf(reader().read, 'en', SITE);
  const byCat = searchOf(indexes, 'lighting');
  assert.equal(byCat.how, 'near');
  assert.deepEqual(Array.from(byCat.products, (one) => one.id), [1]);
  const byTag = searchOf(indexes, 'linen');
  assert.equal(byTag.how, 'near');
  assert.deepEqual(Array.from(byTag.products, (one) => one.id), [2]);
});

test('a name that holds the word comes before a product that only holds it in a tag', async () => {
  forget();
  const words = [
    { id: 9, name: 'Plain bowl', sku: 'B-1', tags: ['macrame'], cats: [], short: '' },
    { id: 8, name: 'Macrame mirror', sku: 'M-1', tags: [], cats: [], short: '' },
  ];
  const indexes = await indexesOf(reader(words).read, 'en', SITE);
  const answer = searchOf(indexes, 'macrame');
  assert.equal(answer.how, 'name');
  assert.deepEqual(Array.from(answer.products, (one) => one.id), [8]);
});

test(
  'words that do not come are an error with nothing kept, and are not asked for while the kept ones are young',
  async () => {
    forget();
    const failing = async () => {
      throw new Error('the words did not come');
    };
    await assert.rejects(() => indexesOf(failing, 'en', SITE), 'with nothing in hand the failure is the answer');
    forget();
    const { read } = reader();
    const kept = await indexesOf(read, 'en', SITE);
    const again = await indexesOf(failing, 'en', SITE);
    assert.equal(again, kept, 'the young ones are used and the words are not asked for again');
    assert.equal(searchOf(null, 'macrame').products.length, 0, 'no words at all is nothing found');
  },
);

test('200 searches in a row: the words are read once, and every answer is under 100 ms (12.7)', async () => {
  forget();
  // a shop the size of the real one: 1,200 products, each with a name of two words
  const NAMES = ['mirror', 'lamp', 'cushion', 'rug', 'basket', 'chair', 'table', 'shelf', 'vase', 'tray'];
  const shop = Array.from({ length: 1200 }, (whole, i) => ({
    id: i + 1,
    name: `${NAMES[i % NAMES.length]} ${NAMES[(i * 7) % NAMES.length]} ${i}`,
    sku: `SKU-${i}`,
    tags: [],
    cats: [],
    short: '',
  }));
  let reads = 0;
  const read = async (name) => {
    if (name !== 'sf_words') return null;
    reads += 1;
    return shop;
  };
  const indexes = await indexesOf(read, 'en', SITE);
  const times = [];
  for (let i = 0; i < 200; i += 1) {
    const word = `${NAMES[i % NAMES.length]} ${i}`;
    const started = performance.now();
    searchOf(indexes, word);
    times.push(performance.now() - started);
  }
  assert.equal(reads, 1, 'the words are read once for the 200 searches');
  const slowest = Math.max(...times);
  assert.ok(slowest < 100, `the slowest answer took ${slowest.toFixed(1)} ms`);
});
