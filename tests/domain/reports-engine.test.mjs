// One engine for the smart report and the custom one (app/js/pages/reports-engine.js — Safwat 1 Dec [#15, #16], dec1-requests 4.1 / 4.4):
// a saved report is computed by the pages' own readers (IBAgentReady.READERS over IBReportAsk.rowsOf) — its number, its chart and where
// it shows are pure functions of those rows and the page's period.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
globalThis.IBNotifCatalog = loadUmd(new URL('../../app/js/pages/notif-catalog.js', import.meta.url));
globalThis.IBAgentDetails = loadUmd(new URL('../../app/js/pages/agent-details.js', import.meta.url));
globalThis.IBAgentReady = loadUmd(new URL('../../app/js/pages/agent-ready.js', import.meta.url));
globalThis.IBReportAsk = loadUmd(new URL('../../app/js/pages/report-ask.js', import.meta.url));
const E = loadUmd(new URL('../../app/js/pages/reports-engine.js', import.meta.url));
const eq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);
const P = (label, r, more) => Object.assign({ label, r, key: 'orders.status.x', element: 'orders', type: 'status', states: ['x'] }, more || {});

// rows with a day each (an orders-like reader) and a money column
const ORD = { title: 'أوردرات معلّقة', headers: ['الأوردر', 'العميل', 'الحالة', 'القيمة'], sum: [3],
  rows: [['#1', 'أ', 'معلّق', 100], ['#2', 'ب', 'معلّق', 250], ['#3', 'ج', 'جاري التنفيذ', 400], ['#4', 'د', 'معلّق', 50]], dates: ['2026-11-28', '2026-11-30', '2026-12-01', '2026-12-01'] };
// a sales reader: a row per state, money columns, «دلوقتي» rows beside the total, its main column the sales' value
const SALES = { title: 'مبيعات', headers: ['الوضع', 'عدد الأوردرات', 'إجمالي قيمة المبيعات', 'حصة إبتكر', 'حصة المبتكرين'], sum: [1, 2, 3, 4], main: 2, ranged: true,
  rows: [['مكتمل', 4, 9000, 1800, 7200], ['مرتجع', 1, 500, 100, 400], ['تحت التنفيذ (دلوقتي)', 6, 12000, 2400, 9600]], tot: [true, true, false] };

test('where a report shows: its first element\'s tab of the reports page', () => {
  assert.equal(E.homeOf({ parts: [{ element: 'orders' }] }), 'reports:orders'); assert.equal(E.homeOf({ parts: [{ element: 'subs' }, { element: 'accounts' }] }), 'reports:orders');
  assert.equal(E.homeOf({ parts: [{ element: 'customers' }] }), 'reports:cs'); assert.equal(E.homeOf({ parts: [{ element: 'messages' }] }), 'reports:cs');
  assert.equal(E.homeOf({ parts: [{ element: 'accounts' }] }), 'reports:accounts'); assert.equal(E.homeOf({ parts: [{ element: 'makers' }] }), 'reports:vendors');
  assert.equal(E.homeOf({ parts: [{ element: 'team' }] }), 'reports:staff'); assert.equal(E.homeOf({ parts: [{ element: 'tickets' }] }), 'reports:tickets');
  assert.equal(E.homeOf({ parts: [{ element: 'inventory' }] }), 'reports:inventory'); assert.equal(E.homeOf({ parts: [{ element: 'products' }] }), 'reports:products');
  assert.equal(E.homeOf({ parts: [] }), 'reports:orders'); assert.equal(E.homeOf(null), 'reports:orders');
  assert.equal(E.tabOf('reports:cs'), 'cs'); assert.equal(E.tabOf('dashboard'), null);
  eq(E.SHAPES, [['number', 'رقم'], ['chart', 'رسم'], ['table', 'جدول']]);
});

test('the number [#16]: the rows in the page\'s period — or the reader\'s own figure (the sales\' value, the «دلوقتي» rows beside it)', () => {
  eq(E.figure(ORD, null), { value: 4, count: 4, unit: 'صف' });
  eq(E.figure(ORD, { from: '2026-12-01', to: '2026-12-01' }), { value: 2, count: 2, unit: 'صف' }, 'the page\'s period');
  eq(E.numberOf([P('الأوردرات الرئيسية › الحالة › معلّق', ORD)], { from: '2026-11-28', to: '2026-11-30' }), { value: 2, unit: 'أوردر', note: 'أوردرات معلّقة' });
  const s = E.numberOf([P('الحسابات › مبيعات › مكتمل', SALES, { key: 'accounts.sales.completed', element: 'accounts' })], null);
  eq([s.value, s.unit], [9500, 'ج.م'], 'completed + refunded — «تحت التنفيذ» is the state now, not the period\'s');
  assert.match(s.note, /^من 5 أوردر · مكتمل \+ مرتجع$/);
  // two parts: their rows together, each said in the note
  const two = E.numberOf([P('الأوردرات الرئيسية › الحالة › معلّق', ORD), P('الأوردرات الرئيسية › التأخير › متأخر', Object.assign({}, ORD, { rows: ORD.rows.slice(0, 1), dates: ORD.dates.slice(0, 1) }))], null);
  eq([two.value, two.unit, two.note], [5, 'أوردر', 'معلّق: 4 · متأخر: 1']);
  eq(E.numberOf([], null), { value: 0, unit: '', note: 'مفيش بيانات تقدر تشوفها هنا' });
});

test('series: a point a day up to 31 days, a week up to 26 weeks, then a month — every step of the period, the empty ones too', () => {
  const d = E.series(['2026-11-28', '2026-11-30', '2026-12-01', '2026-12-01'], { from: '2026-11-28', to: '2026-12-01' });
  eq(d, { step: 'day', points: [{ day: '2026-11-28', n: 1 }, { day: '2026-11-29', n: 0 }, { day: '2026-11-30', n: 1 }, { day: '2026-12-01', n: 2 }] });
  const w = E.series(['2026-10-01', '2026-10-09', '2026-11-30'], { from: '2026-10-01', to: '2026-11-30' });
  assert.equal(w.step, 'week'); eq(w.points.slice(0, 2), [{ day: '2026-10-01', n: 1 }, { day: '2026-10-08', n: 1 }]); assert.equal(w.points.reduce((t, p) => t + p.n, 0), 3); assert.equal(w.points.length, 9);
  const m = E.series(['2026-01-15', '2026-01-20', '2026-12-01'], { from: '2026-01-01', to: '2026-12-31' });
  assert.equal(m.step, 'month'); assert.equal(m.points.length, 12); eq([m.points[0], m.points[11]], [{ day: '2026-01-01', n: 2 }, { day: '2026-12-01', n: 1 }]);
  // no period: from the first row's day to the last
  eq(E.series(['2026-12-03', '2026-12-01'], null).points.map((p) => p.day), ['2026-12-01', '2026-12-02', '2026-12-03']);
  eq(E.series([], null), { step: 'day', points: [] }); eq(E.series(['2026-12-01'], { from: '2026-12-05', to: '2026-12-01' }), { step: 'day', points: [] });
  // a row outside the period is not counted
  eq(E.series(['2026-11-01', '2026-12-01'], { from: '2026-12-01', to: '2026-12-02' }).points, [{ day: '2026-12-01', n: 1 }, { day: '2026-12-02', n: 0 }]);
});

test('the chart [#16]: a line when it shows change over time (one dated state), bars otherwise — a bar per state, per money column, or by the most repeated column', () => {
  const line = E.chartOf([P('الأوردرات الرئيسية › الحالة › معلّق', ORD)], { from: '2026-11-30', to: '2026-12-01' });
  eq(line, { kind: 'line', step: 'day', points: [{ day: '2026-11-30', n: 1 }, { day: '2026-12-01', n: 2 }] });
  // several states: a bar each, by the state's own figure
  const perState = (p, st) => ({ label: 'الأوردرات الرئيسية › الحالة › ' + st, r: st === 'معلّق' ? Object.assign({}, ORD, { rows: ORD.rows.filter((r) => r[2] === 'معلّق'), dates: ['2026-11-28', '2026-11-30', '2026-12-01'] }) : Object.assign({}, ORD, { rows: [ORD.rows[2]], dates: ['2026-12-01'] }) });
  const bars = E.chartOf([P('x', ORD, { states: ['معلّق', 'جاري التنفيذ'] })], null, perState);
  eq(bars, { kind: 'bars', bars: [{ label: 'معلّق', value: 3, unit: 'صف' }, { label: 'جاري التنفيذ', value: 1, unit: 'صف' }] });
  // two elements: each bar says its element
  const mixed = E.chartOf([P('a', ORD, { states: ['معلّق'] }), P('b', ORD, { element: 'tickets', states: ['جاري التنفيذ'] })], null, perState);
  eq(mixed.bars.map((b) => b.label), ['الأوردرات الرئيسية — معلّق', 'الأوردرات الرئيسية — جاري التنفيذ']);
  // one row of money columns (one sales state): a bar per column
  const one = E.chartOf([P('الحسابات › مبيعات › مكتمل', Object.assign({}, SALES, { rows: [SALES.rows[0]], tot: [true] }))], null);
  eq(one, { kind: 'bars', bars: [{ label: 'عدد الأوردرات', value: 4 }, { label: 'إجمالي قيمة المبيعات', value: 9000 }, { label: 'حصة إبتكر', value: 1800 }, { label: 'حصة المبتكرين', value: 7200 }] });
  // undated rows: by the most repeated text column (up to 8 bars)
  const by = E.chartOf([P('x', { title: 'عملاء', headers: ['العميل', 'الحالة'], rows: [['أ', 'VIP'], ['ب', 'عميل'], ['ج', 'VIP'], ['د', 'عميل'], ['هـ', 'VIP']] })], null);
  eq(by, { kind: 'bars', by: 'الحالة', bars: [{ label: 'VIP', value: 3 }, { label: 'عميل', value: 2 }] });
  eq(E.chartOf([], null), { kind: 'bars', bars: [] });
});
