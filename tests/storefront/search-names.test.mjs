// SF-004 · test v3 · on b16bfc7f · 2026-12-29 · its place in the repository: tests/storefront/search-names.test.mjs
// storefront-4, the acceptance test: the search held to the shop's own product names. The groups are
// tests/fixtures/search-2026-12.json, the names are the Arabic products of the links file, and what a word should
// find is tools/storefront/search.mjs (`namedWith`) — so a word or a product added to them is tested without a change
// here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { arabicNames, namedWith, plain } from '../../tools/storefront/search.mjs';

const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const G = {};
G.globalThis = G;
runInNewContext(read('storefront/lib/search-words.js'), G);
const S = G.IBSearchWords;
const names = arabicNames(read('tests/fixtures/urls-2026-12.txt')), products = names.map((name, id) => ({ id, name }));
const GROUPS = JSON.parse(read('tests/fixtures/search-2026-12.json')).groups.map((g) => Object.keys(g.words)),
  groups = GROUPS.map((words) => ({ words }));
const ix = S.indexOf(products, groups); // built once: a search never reads the names again
const found = (q, of = ix) => Array.from(S.find(of, q), (p) => p.id).sort((a, b) => a - b);
const ids = new Map();
names.forEach((n, i) => ids.set(n, [...(ids.get(n) || []), i]));
const memo = new Map(),
  named = (words) => {
    const k = words.join('|');
    if (!memo.has(k)) memo.set(k, namedWith([...ids.keys()], words).flatMap((n) => ids.get(n)).sort((a, b) => a - b));
    return memo.get(k);
  };
const groupOf = (w) => GROUPS.find((words) => words.some((x) => plain(x) === plain(w))) || [w];
/** What is missing and what does not belong, named with how many they are. */
function same(q, want, got = found(q)) {
  const g = new Set(got),
    w = new Set(want),
    miss = want.filter((i) => !g.has(i)),
    more = got.filter((i) => !w.has(i)),
    some = (l) => [...new Set(l.map((i) => names[i]))].slice(0, 3).join(' ¦ ');
  return miss.length || more.length
    ? `«${q}»: ${miss.length} of ${want.length} are missing (${some(miss)}), ${more.length} do not belong (${
      some(more)
    })`
    : '';
}
const none = (list) => {
  const bad = list.filter(Boolean);
  assert.equal(bad.length, 0, `${bad.length} of ${list.length}:\n${bad.slice(0, 4).join('\n')}`);
  assert.ok(list.length > 0);
};

test('any word of a group finds every product named with a word of the group, and no other', () => {
  const all = GROUPS.flatMap((words) => words.map((w) => same(w, named(words))));
  assert.ok(all.length >= 100 && names.length > 3000);
  none(all);
});

test('the word with what Arabic glues before it is the word: «الكوب» · «بالكوب» · «والكوب» = «كوب»', () => {
  none(
    GROUPS.flatMap((words) =>
      words.filter((w) => /^[\u0621-\u064a]+$/.test(w)).flatMap((w) =>
        ['ال', 'بال', 'وال'].map((p) => same(p + w, named(words)))
      )
    ),
  );
});

test('«ال» before a word that is in no group is still that word, alone and beside another: «الستارة البيج» = «ستارة بيج»', () => {
  const count = new Map();
  for (const n of ids.keys()) {
    for (
      const w of new Set(plain(n).split(/[^\p{L}\p{N}]+/u))
    ) {
      if (/^[\u0621-\u064a]{3,}$/.test(w) && !/^(ال|لل|بال|وال|كال|فال)/.test(w)) {
        count.set(
          w,
          (count.get(w) || 0) + 1,
        );
      }
    }
  }
  const known = new Set(GROUPS.flat().map(plain)),
    words = [...count].filter(([w, n]) => n > 4 && !known.has(w)).map(([w]) => w);
  assert.ok(words.length > 40, `${words.length} words to test with`);
  none(words.flatMap((w) => ['ال', 'بال', 'وال'].map((p) => same(p + w, found(w)))));
  const beside = new Map();
  for (const n of ids.keys()) {
    const t = [...new Set(plain(n).split(/[^\p{L}\p{N}]+/u))];
    for (const a of t.filter((w) => known.has(w))) {
      for (const b of t.filter((w) => words.includes(w))) beside.set(`${a} ${b}`, (beside.get(`${a} ${b}`) || 0) + 1);
    }
  }
  const pairs = [...beside].filter(([, n]) => n > 2).map(([k]) => k.split(' '));
  assert.ok(pairs.length > 20, `${pairs.length} pairs to test with`);
  none(pairs.flatMap(([a, b]) => {
    const want = found(`${a} ${b}`);
    return [
      want.length ? '' : `«${a} ${b}» finds nothing`,
      same(`ال${a} ال${b}`, want),
      same(`ال${b} ال${a}`, want),
      same(`${a} ال${b}`, want),
    ];
  }));
});

test('more than one word: every one of them, each with its group — a word that is in no group too', () => {
  none(
    [
      ['كوشن', 'صوف'],
      ['مخدة', 'غطاء'],
      ['كراسى', 'هزاز'],
      ['شنط', 'ماكرامي'],
      ['سجاد', 'صوف'],
      ['ثريا', 'بامبو'],
      ['رف', 'مكرميه'],
      ['طرابيزة', 'كنب'],
      ['مصباح حائط', 'بامبو'],
      ['أبليك', 'بامبو'],
    ].flatMap(([a, b]) => {
      const B = new Set(named(groupOf(b))), want = named(groupOf(a)).filter((i) => B.has(i));
      return [
        want.length ? '' : `«${a} ${b}»: no product to test with`,
        same(`${a} ${b}`, want),
        same(`${b} ${a}`, want),
      ];
    }),
  );
});

test('a slip of one letter is put right — only when nothing is found as it is typed, and only when it can be one thing', () => {
  none(
    [['مكرمبة', 'مكرمية'], ['سجاذة', 'سجادة'], ['ابجورة', 'أباجورة'], ['وساادة', 'وسادة'], ['ترابيظة', 'ترابيزة'], [
      'macrme',
      'macrame',
    ]].map(([q, w]) => same(q, named(groupOf(w)))),
  );
  none([same('كرسسي هزاز', found('كرسي هزاز'))]);
  assert.ok(found('كرسي هزاز').length > 0);
  none(
    [['المكرمية طرابيززة', 'مكرمية ترابيزة'], ['الستارة مكرمبة', 'ستارة مكرمية'], ['مكرمبة والشنطة', 'مكرمية شنطة'], [
      'دريم كاتشير',
      'دريم كاتشر',
    ]].flatMap(([q, w]) => {
      const want = found(w);
      return [want.length ? '' : `«${w}»: no product to test with`, same(q, want)];
    }),
  ); // the slip beside a word with «ال», and in a meaning of two words
  // a word the shop has is taken as it is, however near another is: the star is not the chandelier, the jacket not the
  // curtain, the door not the pouf
  none(
    ['نجمة', 'سترة', 'باب', 'ساعة', 'وجه', 'مشاية'].map((
      w,
    ) => (named([w]).length ? same(w, named([w])) : `«${w}»: no product to test with`)),
  );
  assert.deepEqual(found('سادة'), [], '«سادة» (plain) is one letter from «سجادة» and from «وسادة»: it is neither');
});

test('the names are read once, and quickly — a phone waits for it; and a search does not read them again', () => {
  const read = [1, 2, 3].map(() => {
      const t = performance.now();
      S.indexOf(products, groups);
      return performance.now() - t;
    }),
    once = Math.min(...read);
  // about 12 ms when a group's products are asked of the index itself
  assert.ok(once < 100, `reading the ${products.length} names took ${Math.round(once)} ms`);
  const words = GROUPS.flat();
  for (const w of words) S.find(ix, w);
  const t = performance.now();
  for (const w of words) S.find(ix, w);
  const ms = performance.now() - t;
  // about 2 ms when each meaning is gathered once, in indexOf
  assert.ok(ms < 300, `${words.length} searches took ${Math.round(ms)} ms`);
});

test('a word nobody uses finds nothing, and no question is an error', () => {
  for (const q of ['تلاجة', 'غسالة', 'سامسونج', 'xyzxyz', 'كرسي سامسونج', '', '   ', '؟', '-', null, undefined]) {
    assert.deepEqual(found(q), [], JSON.stringify(q));
  }
});

test('a name is read whatever is between its words, and whatever is stuck to them', () => {
  const t = S.indexOf(
    ['مكرمية/كروشيه - بيج (قطعتين)،كبير', 'Macramé Wall Décor', '2مكرمية معلقة', 'وسادة سـادة', 'طقم ٣كوب'].map((
      name,
      id,
    ) => ({ id, name })),
    groups,
  );
  assert.deepEqual(['كروشيه', 'بيج', 'قطعتين', 'كبير', 'مكرمية', 'decor', 'سادة', 'مج', '3'].map((q) => found(q, t)), [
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
});

test('the groups are data: another list, another answer — and none at all is the word alone', () => {
  const list = [{ id: 0, name: 'مفرش سرير' }, { id: 1, name: 'غطاء سرير' }];
  assert.deepEqual(
    [S.indexOf(list, []), S.indexOf(list, [{ words: ['مفرش', 'غطاء'] }]), S.indexOf(list)].map((t) => found('مفرش', t)),
    [[0], [0, 1], [0]],
  );
});

test('the page and the server search with the same file, byte for byte', () =>
  assert.equal(read('storefront/lib/search-words.js'), read('supabase/functions/_shared/search-words.js')));
