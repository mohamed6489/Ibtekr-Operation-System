// «التقارير المختصرة» — the arrangement's rules (app/js/pages/short-reports.js — Safwat 2 Dec, docs/superpowers/plans/2026-12-02-short-reports.md):
// four in a row at most, a row over four hands the rest down, three rows arranged by hand, and what «تخصيص التقارير» saves is the zone's too.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const S = loadUmd(new URL('../../app/js/pages/short-reports.js', import.meta.url));
const eq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);
const ids = (n) => 'abcdefghijklmnop'.slice(0, n).split('');

test('four in a row at most, three rows by hand', () => {
  assert.equal(S.PER_ROW, 4); assert.equal(S.ROWS, 3); assert.equal(S.TITLE, 'التقارير المختصرة');
});

test('fit: the plain flow is four a row — one row up to four, the fifth starts the second («لو زادو عن اربعة في الصف ينزلو صف تاني»)', () => {
  eq(S.fit(0, []), []); eq(S.fit(1, []), [1]); eq(S.fit(4, []), [4]); eq(S.fit(5, []), [4, 1]); eq(S.fit(7, []), [4, 3]); eq(S.fit(8, []), [4, 4]); eq(S.fit(12, []), [4, 4, 4]);
  eq(S.fit(13, []), [4, 4, 4, 1], 'more than twelve flow on — nothing is dropped');
});

test('fit: the member\'s rows are kept as far as they go; what is left takes a row of its own', () => {
  eq(S.fit(7, [3]), [3, 4]); eq(S.fit(7, [2, 2]), [2, 2, 3]); eq(S.fit(5, [3, 2]), [3, 2]);
  eq(S.fit(4, [3, 2]), [3, 1], 'a report hidden: the last row gives it up');
  eq(S.fit(8, [3, 2]), [3, 2, 3], 'three more shown: they take the third row');
  eq(S.fit(5, [4, 4]), [4, 1]);
});

test('fit: a row over four hands the rest down; more than three rows fill the free places from the end back', () => {
  eq(S.fit(8, [5, 3]), [4, 4]); eq(S.fit(8, [3, 5]), [3, 4, 1]);
  eq(S.fit(7, [1, 1, 1]), [1, 2, 4], 'a fourth row is folded into the three');
  eq(S.fit(11, [2, 4, 5]), [3, 4, 4]);
  eq(S.fit(12, [4, 4, 4]), [4, 4, 4]);
});

test('fit: junk in the saved sizes is no size', () => {
  eq(S.fit(6, ['x', -2, null, 2]), [2, 4]); eq(S.fit(6, 'oops'), [4, 2]); eq(S.fit(-3, [2]), []);
});

test('sequence: the placed ones first as he placed them, the rest after as the page has them', () => {
  eq(S.sequence(['a', 'b', 'c', 'd'], ['c', 'a']), ['c', 'a', 'b', 'd']);
  eq(S.sequence(['a', 'b', 'c'], []), ['a', 'b', 'c']);
  eq(S.sequence(['a', 'b'], ['gone', 'b']), ['b', 'a'], 'an id the page no longer has is skipped');
});

test('rowsOf: the sequence cut by the rows\' sizes', () => {
  eq(S.rowsOf(ids(7), []), [['a', 'b', 'c', 'd'], ['e', 'f', 'g']]);
  eq(S.rowsOf(ids(7), [2, 2]), [['a', 'b'], ['c', 'd'], ['e', 'f', 'g']]);
  eq(S.rowsOf([], [3]), []);
});

test('arrange: with no rows of his own — his sequence, four a row', () => {
  eq(S.arrange(ids(7), { order: [], rows: [] }), [['a', 'b', 'c', 'd'], ['e', 'f', 'g']]);
  eq(S.arrange(ids(5), { order: ['e', 'a'], rows: [] }), [['e', 'a', 'b', 'c'], ['d']]);
  eq(S.arrange(ids(3)), [['a', 'b', 'c']]); eq(S.arrange([], { order: ['a'], rows: [['a']] }), []);
});

test('arrange: a row he made keeps its own reports — a hidden one leaves its place, a new one joins the last row', () => {
  const mine = { order: ['b', 'c', 'd', 'e', 'f', 'g', 'a'], rows: [['b', 'c', 'd'], ['e', 'f', 'g'], ['a']] };
  eq(S.arrange(ids(7), mine), [['b', 'c', 'd'], ['e', 'f', 'g'], ['a']]);
  eq(S.arrange(['a', 'c', 'd', 'e', 'f', 'g'], mine), [['c', 'd'], ['e', 'f', 'g'], ['a']], '«b» hidden: the others stay in their rows');
  eq(S.arrange(['b', 'c', 'd', 'e', 'f', 'g'], mine), [['b', 'c', 'd'], ['e', 'f', 'g']], 'the one alone on the third row hidden: two rows');
  eq(S.arrange(ids(8), mine), [['b', 'c', 'd'], ['e', 'f', 'g'], ['a', 'h']], 'a report shown for the first time joins the last row');
  eq(S.arrange(ids(9), { rows: [['a', 'b', 'c', 'd'], ['e', 'f', 'g', 'h']] }), [['a', 'b', 'c', 'd'], ['e', 'f', 'g', 'h'], ['i']], '…a row of its own when the last one is full');
  eq(S.arrange(ids(6), { rows: [['a', 'b', 'c', 'd', 'e', 'f']] }), [['a', 'b', 'c', 'd'], ['e', 'f']], 'a kept row over four (one of its hidden ones came back) hands the rest down');
  eq(S.arrange(ids(3), { rows: 'junk' }), [['a', 'b', 'c']]); eq(S.arrange(ids(3), { rows: [3, 2] }), [['a', 'b', 'c']], 'sizes are no rows');
});

test('kept: the plain flow keeps the sequence alone; rows of his own are kept as they are, a hidden report in the row it was in', () => {
  eq(S.kept([['a', 'b', 'c', 'd'], ['e', 'f', 'g']]), { order: ids(7), rows: [] });
  eq(S.kept([['b', 'c', 'd'], ['e', 'f', 'g'], ['a']]), { order: ['b', 'c', 'd', 'e', 'f', 'g', 'a'], rows: [['b', 'c', 'd'], ['e', 'f', 'g'], ['a']] });
  const was = { rows: [['b', 'c', 'd'], ['e', 'f', 'g'], ['a']] };
  eq(S.kept([['d', 'c'], ['e', 'f', 'g'], ['a']], was), { order: ['d', 'c', 'b', 'e', 'f', 'g', 'a'], rows: [['d', 'c', 'b'], ['e', 'f', 'g'], ['a']] }, '«b» is hidden now: it stays in the first row');
  eq(S.arrange(ids(7), S.kept([['d', 'c'], ['e', 'f', 'g'], ['a']], was)), [['d', 'c', 'b'], ['e', 'f', 'g'], ['a']], '…and comes back to it');
  eq(S.kept([]), { order: [], rows: [] });
});

test('moveTo: dropped beside another report', () => {
  const rows = S.arrange(ids(7)); // [a b c d] [e f g]
  eq(S.moveTo(rows, 'g', { id: 'a', side: 'before' }), [['g', 'a', 'b', 'c'], ['d', 'e', 'f']], 'the full first row hands its last one down');
  eq(S.moveTo(rows, 'e', { id: 'a', side: 'after' }), [['a', 'e', 'b', 'c'], ['d', 'f', 'g']]);
  eq(S.moveTo(rows, 'a', { id: 'g', side: 'after' }), [['b', 'c', 'd'], ['e', 'f', 'g', 'a']], 'the row it left stays three');
  eq(S.moveTo(rows, 'a', { id: 'a', side: 'before' }), rows, 'on itself: nothing moves');
  eq(S.moveTo(rows, 'a', { id: 'nope', side: 'before' }), rows); eq(S.moveTo(rows, 'nope', { id: 'a', side: 'before' }), rows); eq(S.moveTo(rows, 'a', null), rows);
  eq(S.kept(S.moveTo(rows, 'g', { id: 'a', side: 'before' })), { order: ['g', 'a', 'b', 'c', 'd', 'e', 'f'], rows: [] }, 'still the plain flow: the sequence alone is kept');
});

test('moveTo: a row of its own — a third row at most by hand', () => {
  const rows = S.arrange(ids(7));
  eq(S.moveTo(rows, 'a', { newRow: true }), [['b', 'c', 'd'], ['e', 'f', 'g'], ['a']]);
  const three = [['a', 'b', 'c'], ['d', 'e', 'f'], ['g']];
  eq(S.moveTo(three, 'g', { newRow: true }), three, 'alone on the last row already');
  eq(S.moveTo(three, 'a', { newRow: true }), [['b', 'c'], ['d', 'e', 'f'], ['g', 'a']], 'a fourth row is folded back: it joins the last one');
});

test('step: along the sequence — inside a row a trade, at its end into the next one (a full row trades a place)', () => {
  const rows = S.arrange(ids(7)); // [a b c d] [e f g]
  eq(S.step(rows, 'b', 'prev')[0], ['b', 'a', 'c', 'd']); eq(S.step(rows, 'b', 'next')[0], ['a', 'c', 'b', 'd']);
  eq(S.step(rows, 'a', 'prev'), rows, 'the first one stays'); eq(S.step(rows, 'g', 'next'), rows, 'the last one stays');
  eq(S.step(rows, 'd', 'next'), [['a', 'b', 'c'], ['d', 'e', 'f', 'g']], 'the end of a row: it starts the next one');
  eq(S.step(rows, 'e', 'prev'), [['a', 'b', 'c', 'e'], ['d', 'f', 'g']], 'the row above is full: a trade with its last');
  eq(S.step([['a', 'b'], ['c', 'd', 'e']], 'c', 'prev'), [['a', 'b', 'c'], ['d', 'e']], 'room above: it ends the row above');
  eq(S.step(rows, 'nope', 'next'), rows); eq(S.step(rows, 'a', 'sideways'), rows);
});

test('step: a row up or down — the same place in it, a row of its own under the last, never a fourth', () => {
  const rows = S.arrange(ids(7)); // [a b c d] [e f g]
  eq(S.step(rows, 'a', 'down'), [['b', 'c', 'd'], ['a', 'e', 'f', 'g']]);
  eq(S.step(rows, 'f', 'up'), [['a', 'f', 'c', 'd'], ['e', 'b', 'g']], 'the row above is full: a trade with the one over it');
  eq(S.step(rows, 'g', 'down'), [['a', 'b', 'c', 'd'], ['e', 'f'], ['g']], 'under the last row: a row of its own');
  eq(S.step(rows, 'a', 'up'), rows);
  const three = [['a', 'b', 'c', 'd'], ['e', 'f'], ['g']];
  eq(S.step(three, 'g', 'down'), three, 'three rows already'); eq(S.step([['a']], 'a', 'down'), [['a']], 'alone: no second row');
  eq(S.step(three, 'g', 'up'), [['a', 'b', 'c', 'd'], ['g', 'e', 'f']], 'its row is left empty: two rows');
});

test('merged: what «تخصيص التقارير» saved — the reports it lists take its sequence among themselves, in the places they hold', () => {
  eq(S.merged(['a', 'x', 'b', 'c'], ['c', 'b', 'a', 'z']), ['c', 'x', 'b', 'a'], 'x is not listed: it keeps its place');
  eq(S.merged(['a', 'b', 'c'], ['b', 'a']), ['b', 'a', 'c']);
  eq(S.merged(['a', 'b'], ['z']), ['a', 'b']); eq(S.merged([], ['a']), []);
});

test('synced: …and the kept arrangement after it — the same places and the same rows', () => {
  eq(S.synced({ order: ['b', 'c', 'd', 'e', 'f', 'g', 'a'], rows: [['b', 'c', 'd'], ['e', 'f', 'g'], ['a']] }, ['a', 'b', 'c']), { order: ['a', 'b', 'd', 'e', 'f', 'g', 'c'], rows: [['a', 'b', 'd'], ['e', 'f', 'g'], ['c']] });
  eq(S.synced({ order: ['a', 'b'], rows: [] }, ['b', 'a']), { order: ['b', 'a'], rows: [] });
  eq(S.synced({ order: ['a', 'b'], rows: [] }, ['x']), { order: ['a', 'b'], rows: [] });
});

test('isShort: a card of a cards row, and a saved report put there as a chart — never a table, a section or the page\'s own chart', () => {
  const el = (cls, attrs) => ({ classList: { contains: (c) => cls.split(' ').includes(c) }, hasAttribute: (a) => !!(attrs || {})[a] });
  const cards = el('cards'); const charts = el('charts'); const tile = el('card kpi');
  assert.equal(S.isShort({ id: 'مكتملة', kind: 'رقم', el: tile, blk: cards }), true);
  assert.equal(S.isShort({ id: 'المرتبات', kind: 'كارت', el: el('card cat-card'), blk: cards }), true);
  const chart = el('card chart-card', { 'data-rep': true });
  assert.equal(S.isShort({ id: 'rep:1', kind: 'رسم', el: chart, blk: charts }), true, 'a saved report as a chart');
  assert.equal(S.isShort({ id: 'الأوردرات أسبوعيًا', kind: 'رسم', el: el('card chart-card'), blk: charts }), false, 'the page\'s own chart stays in the page');
  assert.equal(S.isShort({ id: 'tab:orders:حالة التأكيد', kind: 'رسم', el: chart, blk: charts }), false, 'a tab\'s chart put here stays a chart of the page');
  const table = el('card table-card', { 'data-rep': true });
  assert.equal(S.isShort({ id: 'rep:2', kind: 'جدول', el: table, blk: table }), false);
  assert.equal(S.isShort(null), false);
});
