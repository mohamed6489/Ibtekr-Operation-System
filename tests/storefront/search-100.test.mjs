// SF-012 · 12.4: the hundred words of tests/fixtures/search-2026-12.json — twenty groups of the shop's own spellings —
// each finding every Arabic product whose name carries a word of its group, and a first page with nothing outside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arabicNames, namedWith } from '../../tools/storefront/search.mjs';
import { forget, indexesOf, searchOf } from '../../storefront/server/find.js';

const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const FILE = JSON.parse(read('tests/fixtures/search-2026-12.json'));
const GROUPS = FILE.groups.map((group) => Object.keys(group.words));
const NAMES = arabicNames(read('tests/fixtures/urls-2026-12.txt'));
/** The shop's products as `sf_words` gives them: the Arabic names, and an id each. */
const SHOP = NAMES.map((name, id) => ({ id, name, sku: '', tags: [], cats: [], short: '' }));
const read2 = async (name) => (name === 'sf_words' ? SHOP : null);
/** The ids of every product with one name: the shop repeats a name over many products. */
const idsOf = new Map();
NAMES.forEach((name, id) => idsOf.set(name, [...(idsOf.get(name) || []), id]));

/** What a group should find: every product whose name holds one of its words (the tool SF-004 is held to). */
const expected = (words) => new Set(namedWith(NAMES, words).flatMap((name) => idsOf.get(name)));

test('every word of the hundred finds every product its group names (12.4)', async () => {
  forget();
  const found = await indexesOf(read2, 'ar', { synonyms: GROUPS.map((words) => ({ words })) });
  /** The products a word does not bring that its group names. */
  const missedOf = (word, want) => {
    const ids = new Set(searchOf(found, word).products.map((one) => one.id));
    return [...want].filter((id) => !ids.has(id)).map((id) => `${word} → ${id}`);
  };
  const missed = GROUPS.flatMap((words) => {
    const want = expected(words);
    return words.flatMap((word) => missedOf(word, want));
  });
  assert.deepEqual(missed.slice(0, 10), [], `${missed.length} products a word of its group should have found`);
});

test('the first page of every word of the hundred holds nothing outside its group (12.4)', async () => {
  forget();
  const found = await indexesOf(read2, 'ar', { synonyms: GROUPS.map((words) => ({ words })) });
  const outside = [];
  /** The products a word brings on its first page that its group does not name. */
  const outsideOf = (word, want) =>
    searchOf(found, word).products.slice(0, 24)
      .filter((product) => !want.has(product.id))
      .map((product) => `${word} → ${product.id} (${product.name})`);
  for (const words of GROUPS) {
    const want = expected(words);
    for (const word of words) outside.push(...outsideOf(word, want));
  }
  assert.deepEqual(outside.slice(0, 10), [], `${outside.length} products outside the group on page 1`);
  assert.equal(GROUPS.flat().length, 100, 'the fixture holds a hundred words');
});
