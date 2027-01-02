// SF-040 · صفوف شاشة الكلمات: «مالهاش عربي» و«شبه بعض» وعدّاد الشاشة — منطق نقي، من غير متصفح.
import test from 'node:test';
import assert from 'node:assert/strict';
import { countsOf, rowsOf } from '../../app/js/pages/product-terms-rows.js';

const LIST = [
  { id: 3, taxonomy: 'pa_color', name_en: 'Brown', name_ar: 'بني', color: '#8b5a2b', uses: 12 },
  { id: 1, taxonomy: 'pa_color', name_en: 'Camel', name_ar: 'Camel', color: null, uses: 0 },
  { id: 2, taxonomy: 'pa_color', name_en: 'Camel', name_ar: '', color: null, uses: 4, similar_key: 1 },
  { id: 9, taxonomy: 'pa_size', name_en: 'Large', name_ar: 'كبير', color: null, uses: 7 },
];

test('40.2 a term whose Arabic is empty or the same as its English is «مالهاش عربي»', () => {
  const rows = rowsOf(LIST);
  assert.equal(rows.find((r) => r.id === 1).no_ar, true);
  assert.equal(rows.find((r) => r.id === 2).no_ar, true);
  assert.equal(rows.find((r) => r.id === 3).no_ar, false);
  assert.equal(rows.find((r) => r.id === 9).no_ar, false);
});

test('40.2 «شبه بعض» comes from the number the check itself would compare, not from the screen', () => {
  const rows = rowsOf(LIST);
  assert.equal(rows.find((r) => r.id === 2).similar, true);
  assert.equal(rows.find((r) => r.id === 2).similar_key, 1);
  assert.equal(rows.find((r) => r.id === 1).similar, false, 'the key itself is not flagged');
});

test('40.2 the filter and the counts read the rows the screen shows', () => {
  const colors = rowsOf(LIST, { taxonomy: 'pa_color' });
  assert.deepEqual(colors.map((r) => r.id), [1, 2, 3]);
  assert.deepEqual(rowsOf(LIST, { q: 'brown' }).map((r) => r.id), [3]);
  assert.deepEqual(rowsOf(LIST, { q: 'كبير' }).map((r) => r.id), [9]);
  assert.deepEqual(countsOf(rowsOf(LIST)), { terms: 4, no_ar: 2, similar: 1, used: 3 });
});
