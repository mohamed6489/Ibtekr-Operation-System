import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';

// the «التفاصيل» popup's search / filter / columns (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-details-tools.md): the pure rules
const T = loadUmd(new URL('../../app/js/pages/details-tools.js', import.meta.url));
const H = ['المبتكر', 'الفئة', 'النسبة', 'أوردرات مفتوحة', 'مستحقاته', 'آخر أوردر'];
const R = [['Art Craft', 'خشب', '40%', 13, '87,538.55', 'أمس'], ['Bian eg', 'نسيج', '35%', 12, '409,683.05', '30 نوفمبر 2026'], ['sala', 'خشب', '40%', 11, '153,023.35', '30 نوفمبر 2026'],
  ['Medo .crafts', '—', '35%', 10, '19,192.95', 'أمس']];

test('the filter: a column whose values repeat (not a name a row, not a number, not a date) — its values sorted', () => {
  const cols = T.filterCols(H, R);
  assert.deepEqual(cols.map((c) => c.label), ['الفئة', 'النسبة'], 'the maker is a name a row, the counts and amounts numbers, «آخر أوردر» a date');
  assert.deepEqual(cols[0].options, ['خشب', 'نسيج'], 'no «—»'); assert.deepEqual(cols[1].options, ['35%', '40%']);
  assert.deepEqual(T.filterCols(H, [R[0]]), [], 'one row: nothing to filter');
  assert.deepEqual(T.filterCols(['البند', 'المبلغ'], [['أ', '1,000'], ['ب', '٢٠٠ ج.م']]), []);
});

test('the search and the picks keep their rows (Arabic letters folded, a node\'s text read)', () => {
  assert.deepEqual(T.keep(R, { q: 'craft' }), [0, 3]);
  assert.deepEqual(T.keep(R, { q: 'نوفمير' }), []);
  assert.deepEqual(T.keep(R, { picks: { 1: ['خشب'] } }), [0, 2]);
  assert.deepEqual(T.keep(R, { picks: { 1: ['خشب'], 2: ['35%'] } }), []);
  assert.deepEqual(T.keep([['أحمد'], ['احمد'], ['محمود']], { q: 'إحمد' }), [0, 1], 'أ / إ / ا the same');
  assert.deepEqual(T.keep([[{ textContent: ' Glody  store ' }], ['x']], { q: 'glody store' }), [0]);
  assert.deepEqual(T.keep(R, {}), [0, 1, 2, 3]);
});

test('the total over the rows kept: the page\'s own for all of them; else the amounts added again, a percent or a text left empty', () => {
  const total = ['الإجمالي', '', '—', 46, '669,437.90', ''];
  assert.equal(T.totalOf(total, R, [0, 1, 2, 3]), total);
  assert.deepEqual(T.totalOf(total, R, [0, 2]), ['الإجمالي', '', '', '24', '240,561.90', '']);
  assert.deepEqual(T.totalOf(['الإجمالي', '38%'], [['a', '40%'], ['b', '35%']], [0]), ['الإجمالي', ''], 'a percent is not added');
  assert.equal(T.totalOf(null, R, [0]), null);
  assert.equal(T.numOf('٣٠٠ ج.م'), 300); assert.equal(T.numOf('-1,250.5'), -1250.5); assert.equal(T.numOf('40%'), null); assert.equal(T.numOf('أمس'), null);
});

test('the columns are kept per popup, its numbers out of the key', () => {
  assert.equal(T.keyOf('المبتكرين النشطين — 33'), 'dt:المبتكرين النشطين');
  assert.equal(T.keyOf('المبتكرين النشطين — 41'), T.keyOf('المبتكرين النشطين — 33'));
  assert.equal(T.keyOf('مبيعات 1,250 ج.م'), 'dt:مبيعات جم', 'the numbers and their dots out');
});

// Safwat 19 Dec («فلتر المبتكرين مش جايب غير النسبة»): a number / amount column gets a «من / لحد» filter
test('numCols: number columns (a «—» row left out) get a range; keep() filters them by from / to', () => {
  const H = ['المبتكر', 'النسبة', 'أوردرات مفتوحة', 'إجمالي الأوردرات'];
  const R = [['A', '30%', '3', '1,200.00'], ['B', '40%', '0', '—'], ['C', '30%', '7', '9,500.50']];
  const nc = T.numCols(H, R).map((c) => c.label);
  assert.deepEqual(nc, ['أوردرات مفتوحة', 'إجمالي الأوردرات']);
  const nums = new Set(['2', '3']);
  assert.deepEqual(T.keep(R, { picks: { 2: ['1', ''] }, nums }), [0, 2]);
  assert.deepEqual(T.keep(R, { picks: { 3: ['', '5000'] }, nums }), [0]);
  assert.deepEqual(T.keep(R, { picks: { 2: ['', ''] }, nums }), [0, 1, 2]);
});
