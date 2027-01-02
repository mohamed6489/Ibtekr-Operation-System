// SF-012 · the search screen's words: the band, the head's title, and the count over the cards (words/search.js)
// — the rules of the engine itself are tests/storefront/search-words.test.mjs, SF-004's own file, and stay there
import test from 'node:test';
import assert from 'node:assert/strict';
import { countLine, docTitleOf, h1Of, searchWords } from '../../storefront/words/search.js';

test('the band and the head say the word, and the page when there is one', () => {
  const en = searchWords('en');
  assert.equal(h1Of(en, { word: 'mirror' }), 'Search results: “mirror”');
  assert.equal(h1Of(en, { word: 'mirror', page: 2 }), 'Search results: “mirror” – Page 2');
  assert.equal(h1Of(en, { word: '' }), 'Search');
  assert.equal(docTitleOf(en, { word: 'mirror' }), 'mirror - Ibtekr club');
  assert.equal(docTitleOf(en, { word: 'mirror', page: 3, pages: 7 }), 'mirror - Page 3 of 7 - Ibtekr club');
  assert.equal(docTitleOf(en, { word: '' }), 'Search - Ibtekr club');
});

test('Arabic says the same in its own words, and the club has an Arabic name', () => {
  const ar = searchWords('ar');
  assert.equal(h1Of(ar, { word: 'مراية', page: 2 }), 'نتائج البحث: “مراية” – صفحة 2');
  assert.equal(h1Of(ar, { word: '' }), 'البحث');
  assert.equal(docTitleOf(ar, { word: 'مراية', page: 2, pages: 4 }), 'مراية - الصفحة 2 من 4 - ابتكر كلوب');
  assert.equal(searchWords('fr').start, 'Search');
});

test('the count line: one, every, or the stretch this page shows', () => {
  const en = searchWords('en');
  assert.equal(countLine(en, { total: 1 }), 'Showing the single result');
  assert.equal(countLine(en, { total: 12 }), 'Showing all 12 results');
  assert.equal(countLine(en, { total: 100, page: 1 }), 'Showing 1–24 of 100 results');
  assert.equal(countLine(en, { total: 100, page: 5 }), 'Showing 97–100 of 100 results');
  assert.equal(countLine(searchWords('ar'), { total: 100, page: 2 }), 'عرض 25–48 من 100 نتيجة');
});
