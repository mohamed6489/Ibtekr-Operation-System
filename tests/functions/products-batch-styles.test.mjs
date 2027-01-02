import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productsBatchAct } from '../../supabase/functions/store-catalog/acts/products_batch.js';
// SF-031 §3 — `products_batch` بياخد ستايلات: الأسماء بتتحوّل لأرقام كلمات على السيرفر، والاسم اللي الموقع مش
// عارفه بيفشل السطر (مش بيتخترع)، والرجوع بياخد القيم من صف التشغيلة مش من الصفحة.
// الحارس ده بيفشل لو السطر عدّى من غير تحويل، أو لو الاسم الغلط اتكتب، أو لو الرجوع قرا من الطلب.

/** A fake member database: `rpc` answers by name and writes down what it was asked. */
function fakeDb(
  {
    terms = { terms: [9101, 9102], unknown: [], over: false },
    run = null,
    write = { ok: true, wrote: true },
    back = { rows: 1, twin: 'none' },
  } = {},
) {
  const calls = [];
  return {
    calls,
    async rpc(name, args) {
      calls.push({ name, args });
      if (name === 'shop_style_terms') return { data: terms, error: null };
      if (name === 'shop_style_run_of') return { data: run, error: null };
      if (name === 'shop_product_write') return { data: write, error: null };
      if (name === 'shop_style_write') return { data: back, error: null };
      return { data: null, error: { message: 'unknown rpc ' + name } };
    },
  };
}

const run = async (db, update) => productsBatchAct({ body: { action: 'products_batch', update } }, { db });
const written = (db) => db.calls.filter((one) => one.name === 'shop_product_write').map((one) => one.args.p);

test('31.3أ · سطر فيه styles: الأسماء بتتحوّل لأرقام كلمات، والستايل بيتكتب خصيصة pa_style', async () => {
  const db = fakeDb();
  const answer = await run(db, [{ id: 501, fields: { sku: 'SKU-501', name: 'Lamp' }, styles: 'Rustic, Modern' }]);
  assert.deepEqual(answer.body.counts, { saved: 1, failed: 0 });
  assert.deepEqual(db.calls.find((one) => one.name === 'shop_style_terms').args, {
    p_names: ['Rustic', 'Modern'],
    p_lang: 'en',
  });
  const [doc] = written(db);
  assert.deepEqual(doc.fields.attributes, [{ key: 'pa_style', terms: [9101, 9102], variation: false }]);
});

test('31.3ب · اسم الموقع مش عارفه: السطر بيفشل ومابيتكتبش، ومفيش تخمين', async () => {
  const db = fakeDb({ terms: { terms: [9101], unknown: ['Nope'], over: false } });
  const answer = await run(db, [{ id: 502, fields: { sku: 'SKU-502' }, styles: 'Rustic, Nope' }]);
  assert.deepEqual(answer.body.counts, { saved: 0, failed: 1 });
  assert.deepEqual(answer.body.failed_ids, [502]);
  assert.equal(written(db).length, 0);
});

test('31.3ج · أكتر من تلاتة: السطر بيفشل', async () => {
  const db = fakeDb({ terms: { terms: [1, 2, 3, 4], unknown: [], over: true } });
  const answer = await run(db, [{ id: 503, fields: { sku: 'SKU-503' }, styles: ['a', 'b', 'c', 'd'] }]);
  assert.deepEqual(answer.body.counts, { saved: 0, failed: 1 });
});

test('31.3د · الرجوع بياخد before من صف التشغيلة على السيرفر، مش من الطلب', async () => {
  const db = fakeDb({
    run: { id: 7, rows: [{ sku: 'SKU-504', before: { en: 'Rustic' }, after: { en: 'Modern, Simple' } }] },
  });
  const answer = await run(db, [{ id: 504, fields: { sku: 'SKU-504' }, styles_back: 7 }]);
  assert.deepEqual(answer.body.counts, { saved: 1, failed: 0 });
  // الرجوع بيكتب الأسماء زي ما كانت (مش أرقام كلمات) عشان الكلمة القديمة ترجع بحرفها
  const back = db.calls.find((one) => one.name === 'shop_style_write');
  // المنتج وتوأمه في نداء واحد: القيمتين من الصف، كل واحدة بلغتها
  assert.deepEqual(back.args, { p_sku: 'SKU-504', p_names: ['Rustic'], p_names_ar: [] });
  assert.equal(db.calls.some((one) => one.name === 'shop_style_terms'), false);
});

test('31.3هـ · الرجوع لمنتج ماكانش له ستايل بيرجّعه من غير ستايل', async () => {
  const db = fakeDb({ run: { id: 8, rows: [{ sku: 'SKU-505', before: { en: '' }, after: { en: 'Modern' } }] } });
  const answer = await run(db, [{ id: 505, fields: { sku: 'SKU-505' }, styles_back: 8 }]);
  assert.deepEqual(answer.body.counts, { saved: 1, failed: 0 });
  const back = db.calls.find((one) => one.name === 'shop_style_write');
  assert.deepEqual(back.args, { p_sku: 'SKU-505', p_names: [], p_names_ar: [] });
});

test('31.3و · سطر مش في التشغيلة: بيفشل ومابيتكتبش', async () => {
  const db = fakeDb({ run: { id: 9, rows: [{ sku: 'OTHER', before: { en: 'Rustic' }, after: { en: 'Modern' } }] } });
  const answer = await run(db, [{ id: 506, fields: { sku: 'SKU-506' }, styles_back: 9 }]);
  assert.deepEqual(answer.body.counts, { saved: 0, failed: 1 });
  assert.equal(written(db).length, 0);
});

test('31.3ز · عشرين دفعة وشيت قديم بستايل واحد: نفس النتيجة بالحرف', async () => {
  const db = fakeDb({ terms: { terms: [9101], unknown: [], over: false } });
  const lines = Array.from(
    { length: 20 },
    (_, i) => ({ id: 600 + i, fields: { sku: 'SKU-' + (600 + i) }, styles: 'Rustic' }),
  );
  const answer = await run(db, lines);
  assert.deepEqual(answer.body.counts, { saved: 20, failed: 0 });
  for (const doc of written(db)) {
    assert.deepEqual(doc.fields.attributes, [{ key: 'pa_style', terms: [9101], variation: false }]);
  }
});

test('31.3ح · التوأم اتشال بعد التشغيلة: السطر بيفشل — مفيش «رجوع نصّ نصّ» بيتحسب نجاح', async () => {
  const db = fakeDb({
    back: { rows: 1, twin: 'missing' },
    run: {
      id: 11,
      rows: [{ sku: 'SKU-507', before: { en: 'Rustic', ar: 'روستيك' }, after: { en: 'Modern', ar: 'عصري' } }],
    },
  });
  const answer = await run(db, [{ id: 507, fields: { sku: 'SKU-507' }, styles_back: 11 }]);
  assert.deepEqual(answer.body.counts, { saved: 0, failed: 1 });
  assert.deepEqual(answer.body.failed_ids, [507]);
});
