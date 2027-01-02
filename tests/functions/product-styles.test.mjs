// ST33 v4 (Claude's answer of 2 Jan 2027 — «node: قارئ الشيت (|، BOM، عمود ناقص، رقم متكرر)»): the styles sheet's reader, the page's own
// pure `parseSheet`, run here with the kit stubbed (the file draws nothing until open()). It is the reader the screen uses: `ID`, `SKU`
// and `attribute:pa_style` (or «الستايل»), the styles of one cell split by «|», and every row it cannot trust said by its sheet line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const src = readFileSync(new URL('../../app/js/pages/product-styles.js', import.meta.url), 'utf8');
const window = { IBUI: { h: () => ({}), Icon: () => ({}), Button: () => ({}) }, IBKit: {} };
runInNewContext(src, { window, document: { createElement: () => ({}), head: { append() {} } }, Promise, Number, String, Array, Object, JSON, Map, Set, Math, Intl, Error });
const parse = window.IBProductStyles.parseSheet;
const plain = (v) => JSON.parse(JSON.stringify(v));

test('the sheet: «ID» و«SKU» و«attribute:pa_style» — الستايلات في الخانة بينهم «|»، ورقم السطر مع كل صف', () => {
  const r = parse([['ID', 'SKU', 'attribute:pa_style'], ['501', 'SKU-501', 'Rustic'], ['502', 'SKU-502', 'Bohemian | Modern'], ['503', 'SKU-503', ' Bohemian|Bohemian ']]);
  assert.deepEqual(plain(r.rows), [
    { line: 2, id: 501, sku: 'SKU-501', styles: ['Rustic'] },
    { line: 3, id: 502, sku: 'SKU-502', styles: ['Bohemian', 'Modern'] },
    { line: 4, id: 503, sku: 'SKU-503', styles: ['Bohemian'] }, // the same style twice is once
  ]);
  assert.deepEqual(plain(r.bad), []);
  assert.equal(r.total, 3);
});

test('BOM في أول خانة، وراس أعمدة عربي («الستايل»)، وأرقام عربية', () => {
  const r = parse([['\ufeffID', 'sku', 'الستايل'], ['٧٠١', 'SKU-701', 'ريفى'], ['702', 'SKU-702', 'حديث | ريفى']]);
  assert.deepEqual(plain(r.rows), [{ line: 2, id: 701, sku: 'SKU-701', styles: ['ريفى'] }, { line: 3, id: 702, sku: 'SKU-702', styles: ['حديث', 'ريفى'] }]);
});

test('الصف الناقص أو رقمه متكرر بيتقال برقم السطر ومايتحسبش', () => {
  const r = parse([['ID', 'SKU', 'attribute:pa_style'], ['501', 'SKU-501', 'Rustic'], ['501', 'SKU-501', 'Modern'], ['x', 'SKU-9', 'Rustic'], ['503', '', 'Rustic'], ['504', 'SKU-504', '']]);
  assert.deepEqual(plain(r.rows), [{ line: 2, id: 501, sku: 'SKU-501', styles: ['Rustic'] }]);
  assert.deepEqual(plain(r.bad), [{ line: 3, why: 'dup', id: 501 }, { line: 4, why: 'id' }, { line: 5, why: 'sku', id: 503 }, { line: 6, why: 'styles', id: 504 }]);
  assert.equal(r.total, 5);
});

test('عمود ناقص أو شيت فاضي = رسالة، مش صفوف', () => {
  assert.equal(parse([['Name', 'Code'], ['a', 'b']]).error, 'columns');
  assert.equal(parse([['ID', 'SKU']]).error, 'columns'); // مفيش عمود الستايل
  assert.equal(parse([]).error, 'empty');
  assert.equal(parse([['ID', 'SKU', 'attribute:pa_style']]).total, 0, 'الراس لوحده: مفيش صفوف ومفيش مشاكل');
});

test('اسم ستايل فيه رموز أو أطول من ٤٠ حرف بيتشال من الصف، ولو مفيش غيره الصف بيبقى مشكلة', () => {
  const r = parse([['ID', 'SKU', 'attribute:pa_style'], ['501', 'SKU-501', 'Rustic | <b>'], ['502', 'SKU-502', 'x'.repeat(41)], ['503', 'SKU-503', 'Rustic | ' + 'y'.repeat(41)]]);
  assert.deepEqual(plain(r.rows), [{ line: 2, id: 501, sku: 'SKU-501', styles: ['Rustic'] }, { line: 4, id: 503, sku: 'SKU-503', styles: ['Rustic'] }]);
  assert.deepEqual(plain(r.bad), [{ line: 3, why: 'styles', id: 502 }]);
});
