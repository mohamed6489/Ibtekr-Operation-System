// SF-041 · 41.1 — التركيبات: التوليد من الخصايص، التعديل الجماعي، واللي بيتبعت لـ`product_save`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBulk, buildVariations, changesOf, rowState } from '../../app/js/pages/product-choices-model.js';

const ATTRS = [
  { key: 'pa_color', values: ['Brown', 'Camel', 'Olive'] },
  { key: 'pa_size', values: ['S', 'M'] },
];

test('41.1 three colours by two sizes is six rows, each one value of each attribute', () => {
  const rows = buildVariations(ATTRS);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[0].options, { pa_color: 'Brown', pa_size: 'S' });
  assert.deepEqual(rows.at(-1).options, { pa_color: 'Olive', pa_size: 'M' });
  // المُطفر (اتشوف بيحمر): `rows = next` بقت `rows = [...rows, ...next]` → العدد بيطلع 9 مش 6
  // والمُطفر التاني: `if (rows.length > 100) return []` اتشالت → خاصية بـ11 قيمة ×11 بتعدّي 100
  assert.deepEqual(
    buildVariations([{ key: 'pa_color', values: ['a', 'b'] }, { key: 'pa_color', values: ['c'] }]),
    [],
    'the same attribute twice made duplicates',
  );
  assert.equal(
    buildVariations([{ key: 'pa_color', values: Array.from({ length: 11 }, (_, i) => 'v' + i) }, {
      key: 'pa_size',
      values: Array.from({ length: 11 }, (_, i) => 's' + i),
    }]).length,
    0,
    'over the 100 cap',
  );
});

test('41.1 a bulk edit hits the picked rows only, and an unknown column is not a column', () => {
  const rows = buildVariations(ATTRS);
  const one = applyBulk(rows, 'regular_price', '100', [1, 2]);
  assert.deepEqual(one.map((r) => r.regular_price), ['', '100', '100', '', '', '']);
  assert.equal(applyBulk(rows, 'options', 'x', [0])[0].options.pa_color, 'Brown', 'an unknown column changed a row');
  // المُطفر (اتشوف بيحمر): `on && !on.has(i)` بقت `false` → كل الصفوف بتتغيّر
});

test('41.1 what is sent: new rows added, removed ids, changed rows kept', () => {
  const before = [{
    id: 1,
    options: { pa_color: 'Brown', pa_size: 'S' },
    regular_price: '100',
    sale_price: '',
    sku: 'A',
    picture: '',
    is_on: true,
  }, {
    id: 2,
    options: { pa_color: 'Brown', pa_size: 'M' },
    regular_price: '100',
    sale_price: '',
    sku: 'B',
    picture: '',
    is_on: true,
  }];
  const after = [before[0], { ...before[1], regular_price: '120' }, {
    options: { pa_color: 'Camel', pa_size: 'S' },
    regular_price: '90',
    sale_price: '',
    sku: '',
    picture: '',
    is_on: true,
  }];
  const c = changesOf(before, after);
  assert.equal(c.variations_add.length, 1);
  assert.deepEqual(c.variations_remove, []);
  assert.equal(c.variations_edit.length, 1);
  assert.equal(c.variations_edit[0].id, 2);
  // والمتمسوح بيتشال بالرقم
  assert.deepEqual(changesOf(before, [before[0]]).variations_remove, [2]);
  // المُطفر (اتشوف بيحمر): `same()` بترجّع true دايمًا → `variations_edit` بيبقى فاضي
});

test('41.1 a row on an order is locked, not deleted', () => {
  assert.deepEqual(rowState({ regular_price: '100' }, true), { deletable: false, why: 'ordered' });
  assert.deepEqual(rowState({ regular_price: '' }, false), { deletable: true, why: 'no_price' });
  assert.deepEqual(rowState({ regular_price: '100' }, false), { deletable: true, why: null });
});

// 41.1 (شاشة): التركيبة الجديدة بتبدأ **مش شغّالة** — صف من غير سعر ولا SKU مايتنشرش لوحده.
test('a freshly built variation starts switched off', () => {
  const rows = buildVariations([{ key: 'pa_color', values: ['Brown', 'Camel'] }, { key: 'pa_size', values: ['S'] }]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.is_on), [false, false]);
});
