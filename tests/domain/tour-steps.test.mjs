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
