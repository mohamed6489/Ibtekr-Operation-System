// The one base every piece of writing stands on (Safwat 27 Dec): the keywords, the goals and the trends — one list, read the same
// way by the post, the article and the product's copy. Pure and deterministic: the same base gives the same block, which is what
// makes it one assistant's writing and not three prompts that happen to share a word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_MAX, KINDS, baseBlock, cleanKeyword, keywordAdd, offBase, pickKeywords, translationOf } from '../../supabase/functions/_shared/content-base.js';

const ROWS = [
  { keyword: 'مفرش كتان', kind: 'product', lang: 'ar', weight: 3, source: 'his' },
  { keyword: 'كتان مصري', kind: 'material', lang: 'ar', weight: 2, source: 'his' },
  { keyword: 'سجاد يدوي', kind: 'product', lang: 'ar', weight: 2, source: 'derived' },
  { keyword: 'handmade egypt', kind: 'market', lang: 'en', weight: 4, source: 'derived' },
  { keyword: 'هدايا هاند ميد', kind: 'audience', lang: 'ar', weight: 1, source: 'derived' },
  { keyword: 'مفرش كتان', kind: 'product', lang: 'ar', weight: 1, source: 'derived' }, // a duplicate of the first
  { keyword: 'x', kind: 'product', lang: 'ar', weight: 5 },                            // too short to be a keyword
  { keyword: 'مفارش سرير', kind: 'product', lang: 'ar', weight: 0, source: 'his', active: false },
];

test('a keyword row is cleaned, or it is not a keyword', () => {
  assert.deepEqual(cleanKeyword({ keyword: '  مفرش   كتان ', kind: 'nope', lang: 'fr', weight: 9, source: 'x' }),
    { keyword: 'مفرش كتان', kind: 'product', lang: 'ar', weight: 5, source: 'derived', active: true });
  assert.equal(cleanKeyword({ keyword: 'x' }), null);
  assert.equal(cleanKeyword(null), null);
  assert.deepEqual(KINDS, ['market', 'material', 'product', 'audience', 'handmade']);
  assert.deepEqual(keywordAdd({ keyword: 'كتان', kind: 'material' }), { keyword: 'كتان', kind: 'material', lang: 'ar', weight: 1, source: 'derived', active: true });
});

test('the piece\'s own words decide which keywords it gets — and the same base always gives the same list', () => {
  const a = pickKeywords(ROWS, { name: 'مفرش كتان مصري', category: 'مفارش' });
  const b = pickKeywords(ROWS, { name: 'مفرش كتان مصري', category: 'مفارش' });
  assert.deepEqual(a.map((k) => k.keyword), b.map((k) => k.keyword), 'deterministic');
  assert.equal(a[0].keyword, 'مفرش كتان', 'the product\'s own name outranks a heavier keyword from another market');
  assert.ok(a.some((k) => k.keyword === 'كتان مصري'), 'a material that shares a word with the piece');
  assert.ok(!a.some((k) => k.keyword === 'مفارش سرير'), 'an inactive keyword is never picked');
  assert.equal(new Set(a.map((k) => k.keyword + '|' + k.lang)).size, a.length, 'no duplicates');
});

test('his keywords outrank the derived ones, and the piece\'s language comes first', () => {
  const rows = [
    { keyword: 'سجاد يدوي', kind: 'product', lang: 'ar', weight: 2, source: 'derived' },
    { keyword: 'سجاد يدوي مصري', kind: 'product', lang: 'ar', weight: 2, source: 'his' },
    { keyword: 'handmade rug', kind: 'product', lang: 'en', weight: 2, source: 'his' },
  ];
  const ar = pickKeywords(rows, { name: 'سجادة', lang: 'ar' });
  assert.deepEqual(ar.map((k) => k.keyword), ['سجاد يدوي مصري', 'سجاد يدوي', 'handmade rug']);
  const en = pickKeywords(rows, { name: 'rug', lang: 'en' });
  assert.equal(en[0].keyword, 'handmade rug', 'the English piece reads the English keyword first');
});

test('the list is capped, and a piece with nothing to match still gets a base', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ keyword: 'كلمة رقم ' + i, kind: 'product', lang: 'ar', weight: i % 5 }));
  assert.equal(pickKeywords(many, { name: 'حاجة' }).length, BASE_MAX);
  assert.equal(pickKeywords([], { name: 'حاجة' }).length, 0);
  assert.equal(pickKeywords(ROWS, {}).length, 5, 'no piece: everything active, best first');
});

test('off base is a fact about the words, not an opinion', () => {
  const kws = [{ keyword: 'مفرش كتان' }, { keyword: 'كتان مصري' }];
  assert.equal(offBase('مفرش كتان مصري بخط اليد', kws), false);
  assert.equal(offBase('قطعة جميلة جدا', kws), true);
  assert.equal(offBase('', kws), true, 'nothing written = nothing to judge, and it is not on the base');
  assert.equal(offBase('أي كلام', []), false, 'no keywords yet: not off base, just unknown');
  assert.equal(offBase('Mafrash Ketan', kws), true, 'a transliteration is not the keyword');
});

test('the block a prompt carries: goals, the piece\'s keywords with their kind, the trends, and the one rule', () => {
  const block = baseBlock({ goals: ['الشتا: مفرش وسجاد', 'السوق: مصر والخليج'], rows: ROWS, piece: { name: 'مفرش كتان' }, trends: [{ title: 'كتان في الديكور' }, 'هدايا شخصية'] });
  assert.match(block, /^الأهداف: الشتاء|^الأهداف: /);
  assert.match(block, /كلمات القطعة دي: مفرش كتان \(product\)/);
  assert.match(block, /التريندات دلوقتي: كتان في الديكور · هدايا شخصية/);
  assert.match(block, /اكتب من الأساس ده بس/);
  assert.ok(block.length <= 1200, 'a prompt pays for every character');
  assert.equal(baseBlock({}), '');
  assert.match(baseBlock({ goals: ['هدف'] }, { en: true }), /^Goals: هدف/);
  assert.match(baseBlock({ goals: ['هدف'] }, { en: true }), /Write from this base only/);
});

test('a keyword from outside the base never sneaks in: it takes a row, and the row is cleaned like the rest', () => {
  assert.equal(keywordAdd({ keyword: '<script>' }), null);
  const row = keywordAdd({ keyword: ' نحاس مطروق ', kind: 'material', source: 'trend' });
  assert.deepEqual(row, { keyword: 'نحاس مطروق', kind: 'material', lang: 'ar', weight: 1, source: 'trend', active: true });
});

test('a missing English name is its own proposal, and a named product makes none', () => {
  const p = translationOf({ id: 'p12', name: 'كرسي خشب' });
  assert.equal(p.kind, 'translation');
  assert.equal(p.entity_type, 'product');
  assert.equal(p.entity_id, 'p12');
  assert.deepEqual(p.change, { name: 'كرسي خشب', name_en: '' });
  assert.equal(translationOf({ id: 'p12', name: 'كرسي خشب', name_en: 'Wooden chair' }), null);
  assert.equal(translationOf({ id: 'p12', name: '  ' }), null);
  assert.equal(translationOf(null), null);
});
