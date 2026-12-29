// The customer's words (storefront-4 / S3): the rules of the shop's own review in words, one test each — the reading,
// the prefixes, the two-letter words, the groups as data, the word nobody uses, the one-letter slip, and the index
// built once. The 100 words against the shop's 3,000 names are tests/storefront/search-names.test.mjs (the acceptance
// test); this file holds the rules themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const G = {};
G.globalThis = G;
runInNewContext(readFileSync(new URL('../../storefront/lib/search-words.js', import.meta.url), 'utf8'), G);
const S = G.IBSearchWords;
const J = (v) => JSON.parse(JSON.stringify(v));
const FILE = JSON.parse(readFileSync(new URL('../fixtures/search-2026-12.json', import.meta.url), 'utf8'));
const GROUPS = FILE.groups.map((g) => ({ words: Object.keys(g.words) }));
const shop = (names, groups = GROUPS) => {
  const ix = S.indexOf(names.map((name, id) => ({ id, name })), groups);
  return (q) => J(Array.from(S.find(ix, q), (p) => p.id)).sort((a, b) => a - b);
};

test('the page and the server search with the same file, byte for byte', () => {
  const a = readFileSync(new URL('../../storefront/lib/search-words.js', import.meta.url), 'utf8');
  const b = readFileSync(new URL('../../supabase/functions/_shared/search-words.js', import.meta.url), 'utf8');
  assert.equal(a, b);
});

test('the words fold to one shape: hamza, ta marbuta, alef maqsura, the marks, the tatweel — and the Latin accents', () => {
  assert.equal(S.norm('أبَاجُورَة'), S.norm('اباجوره'));
  assert.equal(S.norm('مكرميّة'), S.norm('مكرميه'));
  assert.equal(S.norm('MACRAME'), 'macrame');
  assert.equal(S.norm('Macramé'), 'macrame');
  assert.equal(S.norm('مكرامى'), S.norm('مكرامي'));
  assert.equal(S.norm('طقم ٣كوب'), 'طقم 3كوب'); // an Arabic-Indic digit is a digit
});

test("a whole word only: «كوب» never finds «كوبون», and the shop's prefixes are the same word", () => {
  const f = shop(['كوب زجاج', 'كوبون خصم', 'الكوب الكبير', 'بالكوب', 'للبيت']);
  assert.deepEqual(f('كوب'), [0, 2, 3]);
  assert.deepEqual(f('كوبون'), [1]);
  assert.deepEqual(f('الكوب'), [0, 2, 3], "the customer's own word may carry «ال» too");
  assert.deepEqual(f('للبيت'), [4]);
});

test('two letters is a word: «رف» and «مج» work — and stay whole', () => {
  const f = shop(['رف خشب', 'طرف سرير', 'مج قهوة', 'برمج']);
  assert.deepEqual(f('رف'), [0]);
  assert.deepEqual(f('مج'), [2]);
});

test('the synonym groups are data: any word of a group finds the whole group', () => {
  const groups = [{ words: ['مكرمية', 'مكرامي', 'macrame'] }];
  const f = shop(['مكرمية حائط', 'macrame wall', 'كرسي'], groups);
  assert.deepEqual(f('مكرمية'), [0, 1]);
  assert.deepEqual(f('مكرامي'), [0, 1]);
  assert.deepEqual(f('macrame'), [0, 1]);
  const none = shop(['مكرمية حائط'], []);
  assert.deepEqual(none('مكرمية'), [0], 'no groups: the word alone');
});

test('a word nobody uses finds nothing — never a look-alike', () => {
  const f = shop(['وسادة قطن', 'سجادة صوف', 'أباجورة خشب']);
  assert.deepEqual(f('فاظة'), [], 'the old site answered a cushion and a mirror for this');
  assert.deepEqual(f('سادة'), [], '«سادة» is one letter from «وسادة» and from «سجادة»: it is neither');
  assert.deepEqual(f(''), []);
  assert.deepEqual(f('   '), []);
  assert.deepEqual(f(null), []);
});

test('one letter of typo is forgiven, and only after the plain match found nothing', () => {
  const f = shop(['أباجورة خشب', 'سجادة صوف', 'مكرمية حائط', 'كرسي هزاز']);
  assert.deepEqual(f('ابجورة'), [0]); // a letter added
  assert.deepEqual(f('سجاذة'), [1]); // a letter changed
  assert.deepEqual(f('مكرمبة'), [2]); // a letter changed
  assert.deepEqual(f('كرسسي هزاز'), [3], 'a word of the query put right');
});

test('the fixture: 20 groups and 100 words, each a word the file can look up', () => {
  const words = FILE.groups.flatMap((g) => Object.keys(g.words));
  assert.equal(FILE.groups.length, 20);
  assert.equal(words.length, 100);
  for (const g of FILE.groups) {
    assert.ok(g.words && Object.keys(g.words).length > 0, 'no empty group');
    for (const w of Object.keys(g.words)) assert.ok(S.wordsOf(w).length > 0, w);
  }
});

test("the names are read once: the index holds every product's words, and a search reads no name", () => {
  const names = ['مكرمية/كروشيه - بيج (قطعتين)،كبير', 'Macramé Wall Décor', '2مكرمية معلقة', 'وسادة سـادة', 'طقم ٣كوب'];
  const ix = S.indexOf(names.map((name, id) => ({ id, name })), GROUPS);
  const f = (q) => J(Array.from(S.find(ix, q), (p) => p.id)).sort((a, b) => a - b);
  assert.deepEqual(['كروشيه', 'بيج', 'قطعتين', 'كبير', 'مكرمية', 'decor', 'سادة', 'مج', '3'].map(f), [
    [0],
    [0],
    [0],
    [0],
    [0, 1, 2],
    [1],
    [3],
    [4],
    [4],
  ]);
  assert.equal(ix.tokens.length, names.length);
  assert.equal(
    typeof ix.byWord.get,
    'function',
    "a word → its products, built once (the vm's own Map: check the method, not the realm)",
  );
});
