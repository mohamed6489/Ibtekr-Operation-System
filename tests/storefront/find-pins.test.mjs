// 30.6 — البحث: النتيجة المثبّتة الأول، والمخفي أو الممسوح بيتساب، والكلمة الجديدة بتلاقي بعد النشر.
import test from 'node:test';
import assert from 'node:assert/strict';
import { forget, indexesOf, searchOf } from '../../storefront/server/find.js';

const words = [
  { id: 101, name: 'كنبة قماش', tags: ['أثاث'], cats: ['كنب'] },
  { id: 102, name: 'كنبة جلد', tags: ['أثاث'], cats: ['كنب'] },
  { id: 205, name: 'لمبة ليد', tags: ['إضاءة'], cats: ['لمبات'] },
];
const read = async () => words;
const site = {
  synonyms: [{ words: ['كنبة', 'sofa', 'ديوان'] }],
  pins: { ar: [{ words: 'كنبة', ids: '102,999' }], en: [] },
};

test('30.6 · المثبّتة الأول، واللي مش في المنشور بيتساب', async () => {
  forget();
  const idx = await indexesOf(read, 'ar', site);
  const out = searchOf(idx, 'كنبة');
  assert.equal(out.how, 'pinned'); // ok — the pinned word wins
  assert.deepEqual(out.products.map((p) => p.id), [102]); // ok — 999 is not published, so it is left out
});

test('30.6ب · كلمة من المرادف بتلاقي بعد النشر', async () => {
  forget();
  const idx = await indexesOf(read, 'ar', site);
  const bySynonym = searchOf(idx, 'ديوان');
  assert.ok(bySynonym.products.length >= 2, 'the synonym found nothing: ' + JSON.stringify(bySynonym)); // ok — the group's words reach the products
  const none = searchOf(idx, 'تلاجة');
  assert.equal(none.products.length, 0); // ok — a word nobody filed finds nothing
});

test('30.6ج · المنشور بيتقرا تاني بعد النشر (المخفي بيختفي)', async () => {
  forget();
  let live = words;
  const reader = async () => live;
  const first = await indexesOf(reader, 'ar', site);
  assert.equal(searchOf(first, 'لمبة').products.length, 1);
  live = words.filter((w) => w.id !== 205); // المنتج اتخفي/اتمسح من المنشور
  forget();
  const second = await indexesOf(reader, 'ar', site);
  assert.equal(searchOf(second, 'لمبة').products.length, 0); // ok — the hidden product is gone from the results
  assert.deepEqual(searchOf(second, 'كنبة').products.map((p) => p.id), [102]); // ok — the pinned one is still first
});
