import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';

// «المعلم الذكي» (docs/superpowers/plans/2026-11-28-teacher.md): «إزاي» / «how» is the key; every «إزاي…» guide has its live tour, and the
// teacher adds three (a withdrawal request's approval and refusal, a report).
const HT = loadUmd(new URL('../../app/js/pages/how-to.js', import.meta.url));
globalThis.IBHowTo = HT;
const TS = loadUmd(new URL('../../app/js/pages/tour-steps.js', import.meta.url));

test('every «إزاي…» guide has a live tour, and the three of the teacher', () => {
  const ids = TS.ids();
  for (const id of Object.keys(HT.GUIDES)) assert.ok(ids.includes(id), 'a tour for ' + id);
  for (const id of ['approve.withdraw', 'reject.withdraw', 'report']) assert.ok(ids.includes(id), id);
  for (const id of ids) { assert.ok(TS.titleOf(id).startsWith('إزاي'), id + ' has a title'); assert.ok(TS.textsOf(id).length >= 2, id + ' has steps'); }
});

test('«إزاي» or «how» starts it; كيف / علمني alone do not; what the tours don\'t know = the list', () => {
  assert.equal(TS.detect('إزاي أضيف مبتكر'), 'add.maker');
  assert.equal(TS.detect('ازاى امسح منتج'), 'delete.product');
  assert.equal(TS.detect('how do I add a product'), 'add.product');
  assert.equal(TS.detect('إزاي أوافق على طلب سحب'), 'approve.withdraw');
  assert.equal(TS.detect('ازاي ارفض طلب السحب'), 'reject.withdraw');
  assert.equal(TS.detect('إزاي أطلع تقرير'), 'report');
  assert.equal(TS.detect('إزاي أحاسب مبتكر'), 'settle.maker');
  assert.equal(TS.detect('إزاي الجو النهارده'), 'menu');
  assert.equal(TS.detect('كيف أضيف مبتكر'), '');
  assert.equal(TS.detect('علمني أضيف منتج'), '');
  assert.equal(TS.detect('ضيف مبتكر'), '');
});

test('each tour ends on a screen the member fills (no tour presses or saves for him)', () => {
  // the steps' words only here (finding things needs a page): the last one says the member finishes it
  for (const id of TS.ids()) { const t = TS.textsOf(id); assert.ok(t[t.length - 1].length > 10, id); }
});

// to the very end (Safwat 29 Nov — «تكمل معايا في التوتريال للاخر خالص … ف تعديل المنتج محتاج زود خطوة ابحث عن المنتج المطلوب بال sku و
// نفس الكلام ف حساب المبتكرين ازود خطوة اختر المبتكر … تعديل مجموعة منتجات او حذف مجموعة منتجات او نقل مجموعة منتجات للمسودة»;
// docs/superpowers/plans/2026-11-30-teacher-to-the-end.md)
const kinds = (id) => TS.get(id).steps.map((s) => (s.form ? 'form' : s.type ? 'type' : s.pick ? 'pick' : s.end ? 'end' : 'press'));
test('to the very end: a popup is walked to its button (a form step), not left at «كمّل من هنا» — only two screens with nothing to walk stay so', () => {
  assert.deepEqual(TS.ids().filter((id) => kinds(id).includes('end')).sort(), ['edit.ai', 'report']);
  for (const id of ['add.product', 'add.maker', 'add.money', 'add.member', 'delete.product', 'add.category', 'add.hr']) assert.ok(kinds(id).includes('form'), id + ' walks its popup');
  // the products: the studio to «ارفع على الموقع» (the photos, then the sheet — drafts on the site)
  const up = TS.textsOf('add.product').join(' | ');
  for (const w of ['ارفع الشيت', 'ارفع صور المنتجات', 'التالي: المبتكر', 'التالي: الأسعار', 'ولّد صور المنتجات', '«رفع مباشر» في كارت «الصور»', '«رفع مباشر» في كارت «الشيت»']) assert.ok(up.includes(w), w);
  // the campaign through its four steps to «تأكيد النشر»
  const cp = TS.textsOf('add.design').join(' | ');
  for (const w of ['هدف الكامبين', 'الفكرة العامة', 'متابعة للبناء', 'متابعة للمراجعة', 'متابعة للنشر', 'تأكيد النشر']) assert.ok(cp.includes(w), w);
});

test('«ابحث عن المنتج بالـ SKU» before the product\'s ⋮, «اختار المبتكر» before the maker\'s — and the same before every row the member picks', () => {
  const searchFirst = (id, word) => { const t = TS.get(id).steps; const k = t.findIndex((s) => s.type); assert.ok(k > 0, id + ' has a search step'); assert.match(t[k].text, word, id); };
  for (const id of ['edit.product', 'delete.product']) searchFirst(id, /SKU/);
  for (const id of ['settle.maker', 'approve.withdraw', 'reject.withdraw', 'edit.maker', 'delete.maker', 'add.brand', 'edit.brand', 'delete.brand']) searchFirst(id, /اختار المبتكر/);
  for (const id of ['edit.member', 'delete.member']) searchFirst(id, /اختار الموظف/);
  for (const id of ['edit.customer', 'delete.customer']) searchFirst(id, /اختار العميل/);
  searchFirst('edit.lot', /اختار القطعة/);
  for (const id of ['edit.order', 'delete.order', 'add.sub', 'edit.sub', 'delete.sub']) searchFirst(id, /الأوردر/);
  for (const id of ['edit.category', 'delete.category']) searchFirst(id, /القسم/);
});

test('the bulk bar\'s tours: rows ticked (or the filtered list), the bar\'s action, its popup to its button — and «إزاي…» about several products finds them', () => {
  const B = ['bulk.edit', 'bulk.price', 'bulk.stock', 'bulk.brand', 'bulk.maker', 'bulk.category', 'bulk.draft', 'bulk.pending', 'bulk.publish', 'bulk.delete'];
  for (const id of B) { assert.ok(TS.ids().includes(id), id); assert.ok(TS.titleOf(id).startsWith('إزاي'), id); const k = kinds(id); assert.ok(k.includes('pick') && k[k.length - 1] === 'form', id + ': ' + k.join(',')); }
  assert.match(TS.textsOf('bulk.draft').join(' | '), /«تحويل لمسودة» في الشريط/);
  assert.match(TS.textsOf('bulk.delete').join(' | '), /«مسح» في الشريط/);
  assert.equal(TS.detect('إزاي أمسح مجموعة منتجات'), 'bulk.delete');
  assert.equal(TS.detect('ازاي احذف كذا منتج مرة واحدة'), 'bulk.delete');
  assert.equal(TS.detect('إزاي أنقل مجموعة منتجات للمسودة'), 'bulk.draft');
  assert.equal(TS.detect('ازاي اعدل سعر كذا منتج'), 'bulk.price');
  assert.equal(TS.detect('إزاي أعدّل مخزون مجموعة منتجات'), 'bulk.stock');
  assert.equal(TS.detect('ازاي انقل منتجات كتير لمبتكر تاني'), 'bulk.maker');
  assert.equal(TS.detect('إزاي أغيّر قسم مجموعة منتجات'), 'bulk.category');
  assert.equal(TS.detect('ازاي انشر مجموعة منتجات'), 'bulk.publish');
  assert.equal(TS.detect('إزاي أعدّل مجموعة منتجات مرة واحدة'), 'bulk.edit');
  assert.equal(TS.detect('ازاى امسح منتج'), 'delete.product'); // one product stays the one-product tour
});
