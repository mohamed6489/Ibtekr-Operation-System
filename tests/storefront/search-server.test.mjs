// SF-012 · the search on the server: the word cut down, the fragment under the field, and a 503 when the data is gone
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepOf, questionOf, suggestPage, wordOf } from '../../storefront/server/search.js';
import { forget } from '../../storefront/server/find.js';

test('a word is cut to eight words and eighty characters before any work is done with it', () => {
  assert.equal(wordOf('  macrame   lamp  '), 'macrame lamp');
  assert.equal(wordOf('a b c d e f g h i j'), 'a b c d e f g h');
  assert.equal(wordOf('x'.repeat(500)).length, 80);
  assert.equal(wordOf(null), '');
  assert.equal(wordOf('مراية'), 'مراية');
});

test('the word is kept in every link of the screen, and the question carries the ids and the page', () => {
  assert.equal(keepOf('mirror'), 's=mirror&post_type=product');
  assert.equal(keepOf('مراية'), `s=${encodeURIComponent('مراية')}&post_type=product`);
  assert.deepEqual(questionOf({ lang: 'en', ids: [4, 2], page: 3 }), {
    kind: 'search',
    lang: 'en',
    ids: [4, 2],
    page: 3,
  });
  assert.deepEqual(questionOf({ lang: 'en', ids: [4], asked: { ask: { sort: 'cheap', filters: { min: '50' } } } }), {
    kind: 'search',
    lang: 'en',
    ids: [4],
    page: 1,
    sort: 'cheap',
    filters: { min: '50' },
  });
});

const LINKS = { rows: [{ kind: 'category', id: 9, lang: 'en', path: '/product-category/mirrors/', name: 'Mirrors' }] };
const SITE = { synonyms: [], ld: [], icon: null, list: null };
const WORDS = [{ id: 7, name: 'Macrame mirror', sku: 'MIR-1', tags: [], cats: ['Mirrors'], short: '' }];

/** A read that answers like the catalogue: the words, the site, the links, one list, and nothing else. */
function reader({ words = WORDS, list = { items: [], total: 0, page: 1, pages: 1 } } = {}) {
  return async (name) => {
    if (name === 'sf_words') return words;
    if (name === 'sf_site') return SITE;
    if (name === 'sf_links') return LINKS;
    if (name === 'sf_list') return list;
    return null;
  };
}

const ask = async (search, options) => {
  forget();
  const env = { SITE: 'https://shop.example', read: reader(options) };
  const url = new URL(`https://shop.example/${search}`);
  return suggestPage({ env, url, found: { kind: 'search', lang: 'en', page: 1 }, links: LINKS, lang: 'en' });
};

test('the fragment answers with the panel, never kept, and Google kept out of it', async () => {
  const list = { items: [{ id: 7, name: 'Macrame mirror', path: '/product/macrame-mirror/', price: 1350 }], total: 1 };
  const res = await ask('/?s=mirror&part=suggest', { list });
  const body = await res.text();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-robots-tag'), 'noindex');
  assert.match(body, /data-sf-suggest/);
  assert.match(body, /<mark>mirror<\/mark>/i);
  assert.match(body, /1,350 EGP/);
  assert.match(body, /role="listbox"/);
});

test('under two characters the panel says nothing at all', async () => {
  const res = await ask('/?s=m&part=suggest');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal((await res.text()).includes('<li'), false);
});

test('a word the shop cannot read is a 503 with a retry, never an empty answer', async () => {
  forget();
  const env = { SITE: 'https://shop.example', read: async (name) => (name === 'sf_site' ? SITE : null) };
  const url = new URL('https://shop.example/?s=mirror&part=suggest');
  const res = await suggestPage({ env, url, found: { kind: 'search', lang: 'en' }, links: LINKS, lang: 'en' });
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('retry-after'), '60');
});

test('nothing found: the word, and the near words as their own searches', async () => {
  const res = await ask('/?s=mirorr&part=suggest', { list: { items: [], total: 0, page: 1, pages: 1 } });
  const body = await res.text();
  assert.match(body, /No products for “mirorr”/);
  assert.match(body, /data-sf-suggest/);
});
