import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { loadUmd } from '../helpers/load-umd.mjs';

// The system's own reading of a period's sales in the assistants (app/js/pages/system-read.js) — Safwat 1 Dec [#9, #10]
// (docs/superpowers/plans/2026-12-01-dec1-requests.md 2.1 / 2.2): «مرتجع» · «ملغي» · «فشل» each on its own, and «تحت التنفيذ» /
// «معلق» said as the state now — never as the period's numbers.
const D = loadUmd(new URL('../../app/js/blocks/02-accounts-domain.js', import.meta.url));
function load() {
  const window = {}; runInNewContext(readFileSync(new URL('../../app/js/pages/system-read.js', import.meta.url), 'utf8'), { window, Promise, Number, Math, String, Object, Array, JSON, isFinite });
  return window.IBSystemRead;
}
const plain = (v) => JSON.parse(JSON.stringify(v)); // the page's arrays come from another realm
const T = (group, orders, sales, share) => ({ vendorId: null, group, orders, sales, share, isTotal: true });
const SALES = [T('completed', 4, 4000, 800), T('refunded', 1, 700, 70), T('cancelled', 2, 300, 30), T('failed', 1, 250, 25), T('in_progress', 5, 9000, 1800), T('on_hold', 2, 600, 60), T('placed', 9, 7000, 1400)];
const d = (over = {}) => ({ barred: () => false, single: () => false, accReady: async () => true, range: () => ({ from: '2026-11-01', to: '2026-11-30' }), dateLong: (x) => x, wait: async (fn) => fn(),
  salesOf: () => ({ loading: false, sv: D.liveSeed({ sales: SALES }) }), expenses: () => [], ordersReport: () => ({ count: 0, total: 0, completed: 0, cancelled: 0, needAction: 0, rows: [] }), ...over });

test('the sales of a period, said by the system: completed, refunded, cancelled and failed each on its own; in progress and on hold «دلوقتي»', async () => {
  const R = load(); const r = plain(await R.run({ type: 'readPeriod', what: 'sales', preset: 'month' }, d()));
  assert.match(r.text, /المبيعات المكتملة 4,000 ج\.م من 4 أوردر، ومرتجع 700 ج\.م \(1\)، وملغي 300 ج\.م \(2\)، وفشل 250 ج\.م \(1\)؛ وتحت التنفيذ دلوقتي 9,000 ج\.م \(5\)، ومعلق دلوقتي 600 ج\.م \(2\)/);
  assert.ok(!/مرتجع وملغي/.test(r.text), 'the old joined group is gone');
  assert.deepEqual(r.part.chips.map((c) => c[0]), ['مبيعات مكتملة', 'مرتجع', 'ملغي', 'فشل', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'حصة المنصة من المكتمل']);
  assert.deepEqual(r.part.chips.map((c) => c[1]), ['4,000 ج.م', '700 ج.م', '300 ج.م', '250 ج.م', '9,000 ج.م', '600 ج.م', '800 ج.م']);
  // the table behind «تفاصيل»: the six groups under the names the page shows
  assert.deepEqual(r.part.tables[0].rows.map((x) => x[0]), ['مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي', 'فشل']);
  assert.deepEqual(r.part.tables[0].rows.find((x) => x[0] === 'فشل'), ['فشل', 1, 250, 25]);
});

test('a store that sells on its own: no platform share in the reading; no accounts permission: said, nothing read', async () => {
  const R = load();
  const one = plain(await R.run({ type: 'readPeriod', what: 'sales', preset: 'month' }, d({ single: () => true })));
  assert.deepEqual(one.part.chips.map((c) => c[0]), ['مبيعات مكتملة', 'مرتجع', 'ملغي', 'فشل', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)']);
  assert.deepEqual(one.part.tables[0].headers, ['الحالة', 'عدد الأوردرات', 'المبيعات']);
  let asked = 0; const no = await R.run({ type: 'readPeriod', what: 'sales', preset: 'month' }, d({ accReady: async () => false, salesOf: () => { asked++; return { loading: true }; } }));
  assert.equal(no.text, 'الحسابات مش من صلاحياتك.'); assert.equal(asked, 0);
});
