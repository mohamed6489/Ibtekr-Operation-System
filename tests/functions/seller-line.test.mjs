// «البائع الذكي» — the seller's line about a product (docs/superpowers/plans/2026-12-26-smart-seller.md task 1): one file in two places.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../supabase/functions/_shared/seller-line.js';
const S = globalThis.IBSellerLine;
const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('the page and the server read the same file', () => {
  assert.equal(read('app/js/pages/seller-line.js'), read('supabase/functions/_shared/seller-line.js'));
});

const SOFA = { name: 'Rattan Sofa', attrs: { size: ['200*90*80 cm'], colors: ['Beige'], material: ['Rattan'] }, brand: ['Sugar Crafts'] };

test('the fingerprint follows the facts, not their order, case or the name', () => {
  const f = S.factsOf(SOFA);
  assert.match(S.basisOf(f), /^[0-9a-f]{16}$/);
  assert.equal(S.basisOf(f), S.basisOf({ ...f, name: 'Rattan sofa (fixed)', colors: ['beige'] }));
  assert.notEqual(S.basisOf(f), S.basisOf({ ...f, size: ['180*90*80 cm'] }));
  assert.notEqual(S.basisOf(f), S.basisOf({ ...f, best: true }), 'a line that says «من الأكثر مبيعًا» goes stale when the tag goes');
});

test('the line from the data: Arabic digits in Arabic, nothing the data does not say', () => {
  const ar = S.autoLine(S.factsOf(SOFA), 'ar');
  assert.equal(ar, 'القطعة دي مقاسها ٢٠٠ في ٩٠ في ٨٠ سم، خامتها Rattan، ولونها Beige، من Sugar Crafts. وتقدر تعاينها قبل ما تستلمها.');
  assert.doesNotMatch(ar, /[0-9]/);
  assert.equal(S.autoLine(S.factsOf(SOFA), 'en'), 'Rattan Sofa is 200 by 90 by 80 cm, made of Rattan, in Beige, by Sugar Crafts. You can check it before you accept delivery.');
  assert.equal(S.autoLine(S.factsOf({ name: 'Abaya' }), 'ar'), 'وتقدر تعاينها قبل ما تستلمها.', 'no data, no invented words');
  assert.equal(S.autoLine(S.factsOf({ name: 'Abaya' }), 'en'), 'Abaya. You can check it before you accept delivery.');
});

test('a kept line is said while its data still matches; changed data = the line from the data, marked stale', () => {
  const f = S.factsOf(SOFA); const row = { ar: 'كنبة رتان', en: 'A rattan sofa', basis: S.basisOf(f) };
  assert.deepEqual(S.pick(row, f, 'ar'), { text: 'كنبة رتان', from: 'kept', stale: false });
  const moved = S.pick(row, { ...f, size: ['180*90*80 cm'] }, 'ar');
  assert.equal(moved.from, 'auto'); assert.equal(moved.stale, true);
  assert.equal(S.pick({ ar: 'يدوي' }, f, 'ar').text, 'يدوي', 'a line with no fingerprint (written by hand) is always said');
  assert.equal(S.pick({ ar: 'عربي بس' }, f, 'en').from, 'auto', 'no English line = the English one from the data');
});

test('seller-line: a shop name that comes with an entity is decoded — the brand too, not only the name (S0 review, 28 Dec)', () => {
  const f = S.factsOf({ name: 'كيس WOOD &amp; ROPE', attrs: { material: ['&#8217;cotton&amp;'], colors: ['أبيض &amp; أسود'] }, brand: ['WOOD &amp; ROPE'] });
  assert.equal(f.name, 'كيس WOOD & ROPE');
  assert.deepEqual(f.brand, ['WOOD & ROPE']);
  assert.deepEqual(f.material, ['’cotton&']);
  assert.deepEqual(f.colors, ['أبيض & أسود']);
  assert.ok(!JSON.stringify(f).includes('&amp;'));
});
