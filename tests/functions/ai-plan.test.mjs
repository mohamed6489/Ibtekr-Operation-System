import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planData, DATA_KINDS } from '../../supabase/functions/_shared/ai-assistant.js';
import { SEES, BASES } from '../../supabase/functions/_shared/ai-agents.js';
import { ON_DEMAND } from '../../supabase/functions/_shared/ai-assistant.js';

// AM-004 v2 (0438): «خطة الصرف» — what the model reads, and the rule that keeps a recommendation from being read as a recorded
// figure (and a missing figure from being read as a zero).

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

const PLAN = {
  today: '2027-01-01',
  period: { from: '2026-12-01', to: '2026-12-31', days: 31 },
  horizon: { from: '2027-01-02', to: '2027-01-31', days: 30 },
  actual: {
    now: { from: '2026-12-01', to: '2026-12-31', orders: 120, sales: 60000, inflow: 12000, outflow: 9500, contribution: 6900, net: 2500, marginPct: 4.17 },
    months: [
      { month: '2026-09', inflow: 9000, outflow: 8000, net: 1000, orders: 80 },
      { month: '2026-10', inflow: 11000, outflow: 8600, net: 2400, orders: 100 },
      { month: '2026-11', inflow: 10000, outflow: 12000, net: -2000, orders: 95 },
    ],
    range: { months: 3, outflowMin: 8000, outflowAvg: 9533.33, outflowMax: 12000, inflowMin: 9000, inflowAvg: 10000, inflowMax: 11000 },
    lines: [
      { key: 'الإعلانات', name: 'الإعلانات', kind: 'variable', months: [3000, 3200, 4000], monthCount: 3, avg: 3400 },
      { key: 'shippingBorne', name: 'الشحن اللي علينا', kind: 'variable', months: [2000, 2100, 2600], monthCount: 3, avg: 2233.33 },
      { key: 'salaries', name: 'المرتبات', kind: 'fixed', months: [null, null, null], monthCount: 3, avg: null },
    ],
  },
  plan: {
    kind: 'recommendation',
    lines: [
      { key: 'الإعلانات', name: 'الإعلانات', kind: 'variable', amount: 3400, rule: 'avg_months', basis: 3400, deferrable: true, deferAmount: 600 },
      { key: 'subscriptions', name: 'الاشتراكات', kind: 'fixed', amount: 900, rule: 'committed', basis: 900, deferrable: false, deferAmount: 0 },
      { key: 'salaries', name: 'المرتبات', kind: 'fixed', amount: null, rule: 'last_month', basis: null, deferrable: false, deferAmount: 0 },
    ],
    totals: { inflowBasis: 10000, inflowBasisMonths: '2026-09 – 2026-11', plannedOutflow: 4300, headroom: 5700, covers: true, cutNeeded: 0, deferrableTotal: 600, afterDefer: 6300 },
    cutFirst: [{ key: 'الإعلانات', name: 'الإعلانات', amount: 600 }],
  },
  break_even: { // v3 #5: the reviewer's own example — 10 orders, 2,000 contribution, 300 returned and lost, 3,400 fixed → 20 orders
    basis: 'avg_months', from: '2026-10', to: '2026-12', months: 3,
    coverTotal: 3400, coverLines: [{ name: 'المرتبات', amount: 2400, kind: 'fixed' }, { name: 'الاشتراكات', amount: 1000, kind: 'fixed' }],
    perOrderCosts: 300,
    margin: { contributionPct: 0.17, perOrder: 170, avgOrder: 500, orders: 10, sales: 10000, contribution: 1700 },
    sales: 20000, orders: 20, above: -10000, profit: -1700, partial: false,
    note: 'التعادل = اللي لازم يتغطى (الثابت) ÷ مساهمة الأوردر بعد تكاليف الأوردر',
  },
  upcoming: [{ name: 'Canva', amount: 900, day: '2027-01-10', days: 9 }],
  missing: ['مصاريف بوابات الدفع مش مسجلة في أي جدول', 'مفيش اشتراك بيتجدد في مدة الخطة — بند الاشتراكات اتبنى على آخر شهر'],
  rules: ['fixed_committed: الاشتراكات = اللي بيتجدد فعلًا في مدة الخطة', 'avg_months: البند المتغير = متوسط الشهور اللي فيها صرف، مقرّب لأقرب ١٠'],
};

test('planData: the figures the system recorded and the plan it recommends stay in two groups', () => {
  const d = planData(PLAN);
  assert.deepEqual(d.period, { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(d.horizon, { from: '2027-01-02', to: '2027-01-31', days: 30 });
  assert.equal(d.actual.inflow, 12000); assert.equal(d.actual.outflow, 9500); assert.equal(d.actual.net, 2500);
  assert.equal(d.actual.marginPct, 4.17); assert.equal(d.actual.orders, 120);
  assert.deepEqual(d.actual.months.map((m) => m.month), ['2026-09', '2026-10', '2026-11']);
  assert.equal(d.actual.months[2].net, -2000, 'a losing month keeps its minus');
  assert.equal(d.actual.range.outflowMax, 12000, 'the range is read off the three months, not stored anywhere');
  assert.equal(d.actual.range.months, 3);
  assert.deepEqual(d.actual.lines[0], { line: 'الإعلانات', kind: 'variable', months: [3000, 3200, 4000], avg: 3400 });
  assert.equal(d.recommended.plannedOutflow, 4300); assert.equal(d.recommended.headroom, 5700); assert.equal(d.recommended.covers, true);
  assert.equal(d.recommended.inflowBasisMonths, '2026-09 – 2026-11', 'the plan is compared against the three complete months');
  assert.equal(d.recommended.cutNeeded, 0); assert.equal(d.recommended.afterDefer, 6300);
  assert.deepEqual(d.recommended.cutFirst, [{ line: 'الإعلانات', amount: 600 }]);
  assert.equal(d.recommended.lines[0].rule, 'avg_months', 'a recommended line carries the rule that made it');
  assert.equal(d.recommended.lines[0].from, 3400, 'and the figure it was built from — so «توصيتي» can cite it');
  assert.equal(d.recommended.lines[0].deferrable, true); assert.equal(d.recommended.lines[0].deferAmount, 600);
  assert.deepEqual(d.upcoming, [{ name: 'Canva', amount: 900, day: '2027-01-10', days: 9 }]);
  assert.equal(d.missing.length, 2); assert.equal(d.rules.length, 2);
  assert.match(d.note, /actual/); assert.match(d.note, /recommended/);
});

test('planData: a salary it may not see is null, never a zero that reads as «مفيش مرتبات»', () => {
  const d = planData(PLAN);
  const sal = d.actual.lines.find((l) => l.line === 'المرتبات');
  assert.deepEqual(sal.months, [null, null, null]); assert.equal(sal.avg, null);
  assert.equal(d.recommended.lines.find((l) => l.line === 'المرتبات').amount, null);
});

test('planData: nothing read is null everywhere — not a plan of zeros that looks like a clean month', () => {
  const d = planData({});
  assert.equal(d.actual.inflow, null); assert.equal(d.actual.net, null); assert.equal(d.actual.marginPct, null);
  assert.equal(d.recommended.plannedOutflow, null); assert.equal(d.recommended.headroom, null); assert.equal(d.recommended.covers, null);
  assert.deepEqual(d.recommended.lines, []); assert.deepEqual(d.actual.months, []); assert.deepEqual(d.upcoming, []);
  const n = planData(null);
  assert.equal(n.actual.outflow, null); assert.equal(n.period, null);
});

test('planData: a plan that does not cover says how much has to be cut, and the order to cut it in', () => {
  const d = planData({ ...PLAN, plan: { ...PLAN.plan, totals: { inflowBasis: 4000, inflowBasisMonths: '2026-09 – 2026-11', plannedOutflow: 4300, headroom: -300, covers: false, cutNeeded: 300, deferrableTotal: 600, afterDefer: 300 } } });
  assert.equal(d.recommended.covers, false); assert.equal(d.recommended.cutNeeded, 300); assert.equal(d.recommended.afterDefer, 300);
});

test('the plan is read on request, not on every message', () => {
  assert.ok(DATA_KINDS.includes('plan'), 'the assistant may ask for it with get_data');
  assert.ok(ON_DEMAND.includes('plan'), 'but it is not read with every message — it is four statements');
});

test('the accountant\'s prompt: two groups, «توصيتي» with its rule, and «بنكسب ولا لأ» from the statement in the same message', () => {
  const p = BASES.accountant;
  assert.match(p, /kind plan/);
  assert.match(p, /a figure under actual is the system's own/);
  assert.match(p, /a figure under recommended is your recommendation/);
  assert.match(p, /توصيتي/);
  assert.match(p, /بنكسب ولا لأ/);
  assert.match(p, /never from memory or an earlier answer/);
  assert.match(p, /محتاجين نبيع بكام/);
  assert.match(p, /break_even/);
  assert.match(p, /when it says partial the salaries are out of the cover/);
  assert.match(p, /Never work out a percentage or a figure of your own/);
});

test('break-even: the fixed cover ÷ one order\'s share after the returned and lost money (v3 #5)', () => {
  const d = planData(PLAN).breakEven;
  assert.deepEqual([d.from, d.to, d.months], ['2026-10', '2026-12', 3], 'v3 #6: the three months it was built on, so the answer can name them');
  assert.equal(d.coverTotal, 3400, 'the cover is the fixed lines only');
  assert.deepEqual(d.coverLines[0], { line: 'المرتبات', amount: 2400 });
  assert.equal(d.perOrderCosts, 300, 'a returned shipment, the pickup and a loss are per-order costs, not cover');
  assert.equal(d.margin.perOrder, 170, '(2,000 − 300) ÷ 10 — the example in the review');
  assert.equal(d.margin.contributionPct, 0.17);
  assert.equal(d.orders, 20, '3,400 ÷ 170 — the same example');
  assert.equal(d.sales, 20000);
  assert.equal(d.above, -10000); assert.equal(d.profit, -1700);
  assert.equal(d.partial, false);
  const hidden = planData({ ...PLAN, break_even: { ...PLAN.break_even, partial: true } }).breakEven;
  assert.equal(hidden.partial, true, 'salaries out of the cover means the real break-even is higher, and it says so');
});

test('break-even: a month that does not earn a contribution has no break-even — null, never a target', () => {
  const d = planData({ ...PLAN, break_even: { month: '2026-11', coverTotal: 14600, coverLines: [], margin: { contributionPct: -0.02, perOrder: -4, avgOrder: 200, orders: 95, sales: 19000 }, sales: null, orders: null, above: null, profit: -15000, partial: false } });
  assert.equal(d.breakEven.sales, null); assert.equal(d.breakEven.orders, null); assert.equal(d.breakEven.above, null);
  assert.equal(planData({}).breakEven, null, 'nothing read is no break-even at all');
});

test('the report comes out a sheet: Arabic columns and the Excel/share exit — one filter bar, not two (v3 #1)', () => {
  const src = read('app/js/blocks/28-app.js');
  assert.match(src, /plan: 'خطة الصرف'/, 'the plan\'s sheet has its own name, not the raw kind');
  for (const k of ['pnl: \'أرباح وخسارة\'', 'order_pnl: \'حساب أوردر\'', 'review: \'مراجعة الحسابات\'']) assert.ok(src.includes(k), 'the money reports are named too');
  for (const col of ['plannedOutflow', 'headroom', 'contributionPct', 'coverTotal', 'deferAmount', 'inflowBasis', 'perOrderCosts']) {
    assert.match(src, new RegExp(col + ": '"), 'the column ' + col + ' has an Arabic header, or the sheet shows an English key');
  }
  assert.ok(!src.includes('aiSheet'), 'v3 #1: no second filter bar — the customers sheet popup has the one');
  assert.match(src, /body: \[body\], share: false/, 'the report modal is as it was');
  assert.match(src, /'تنزيل Excel'/, 'the file still exits the chat');
});

test('the migration: one read, guarded, the statement as its only source, and «شحن» / «المرتبات» never a line of their own', () => {
  const sql = read('supabase/migrations/0438_acc_spend_plan.sql');
  assert.match(sql, /create or replace function public\.accounts_spend_plan\(p_from date, p_to date, p_days integer default 30, p_salaries boolean default true\)/);
  assert.match(sql, /revoke execute on function public\.accounts_spend_plan\(date, date, integer, boolean\) from public, anon/);
  assert.match(sql, /grant execute on function public\.accounts_spend_plan\(date, date, integer, boolean\) to authenticated, service_role/);
  assert.match(sql, /accounts\.view is needed/, 'the same guard as every accounts read');
  assert.equal((sql.match(/public\.accounts_pnl\(/g) || []).length, 4, 'the period and the three complete months, nothing read twice by hand');
  assert.match(sql, /e\.category not in \('شحن', 'المرتبات', 'الاشتراكات'\)/, '«شحن» is the shipping the statement already counts, and the two fixed lines come from the statement so a hidden salary stays null');
  assert.match(sql, /public\.tracking_cairo_today\(\)/);
  assert.match(sql, /'kind', 'recommendation'/, 'the plan says what it is');
  assert.match(sql, /'break_even'/, 'the break-even is part of the same read');
  assert.match(sql, /ceil\(be\.cover \/ be\.per_order\)/, 'the cover in orders, not only in pounds');
  assert.match(sql, /case when be\.pct > 0 then/, 'no break-even off a month whose contribution is not positive');
  for (const r of ['fixed_committed', 'fixed_last', 'avg_months', 'defer_above_avg', 'inflow_basis']) assert.match(sql, new RegExp(r));
  assert.equal((sql.match(/insert into|delete from|alter table|drop (table|function|column)/g) || []).length, 0, 'a read only: no table, no column, nothing dropped');
  assert.equal((sql.match(/update public\./g) || []).length, 1, 'the one write is the accountant row\'s own label');
  assert.match(sql, /where id = 'accountant' and builtin/);
});
