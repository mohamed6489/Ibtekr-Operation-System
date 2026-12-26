// IBTableAlign.kindOf — a column's alignment from its cells (Safwat 26 Dec — 2026-12-23-ui-rhythm.md decision 8)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
const window = {}; runInNewContext(readFileSync(new URL('../../app/js/pages/table-align.js', import.meta.url), 'utf8'), { window });
const { kindOf } = window.IBTableAlign;
const c = (text, o = {}) => ({ text, ...o });

test('amounts and counts sit at the end', () => {
  assert.equal(kindOf([c('1,250.00'), c('12,480.50 ج.م'), c('90')]), 'n');
  assert.equal(kindOf([c('3 ق'), c('12 قطعة'), c('—')]), 'n');
  assert.equal(kindOf([c('-450'), c('35%'), c('٢٠')]), 'n');
});
test('names and notes start at the start', () => {
  assert.equal(kindOf([c('Medo crafts'), c('Antikiano'), c('Zaan', { person: true })]), 't');
  assert.equal(kindOf([c('العميل مش بيرد على التليفون'), c('—')]), 't');
});
test('chips, short codes and dates stay centred', () => {
  assert.equal(kindOf([c('نشط', { chip: true }), c('متأخر', { chip: true })]), '');
  assert.equal(kindOf([c('26/12/2026'), c('01/11/2026')]), '');
  assert.equal(kindOf([c('IB-181668'), c('IB-1')]), '');
  assert.equal(kindOf([c('', { skip: true })]), '');
  assert.equal(kindOf([]), '');
});
test('a mostly-number column with one odd cell is still numbers', () => {
  assert.equal(kindOf([c('10'), c('20'), c('30'), c('40'), c('بالطلب')]), 'n');
  assert.equal(kindOf([c('1,200.00 ج.م'), c('— متوقف')]), 'n');
});
test('short distinct names start; a repeated category and a status head stay centred', () => {
  assert.equal(kindOf([c('Canva'), c('Notion')]), 't');
  assert.equal(kindOf([c('سنوي'), c('سنوي'), c('سنوي'), c('شهري')]), '');
  assert.equal(kindOf([c('باقي 20 يوم'), c('متوقف')], 'الحالة'), '');
});
