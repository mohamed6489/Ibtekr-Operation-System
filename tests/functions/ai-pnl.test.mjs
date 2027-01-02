import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pnlData, orderPnlData, reviewData, DATA_KINDS } from '../../supabase/functions/_shared/ai-assistant.js';
import { SEES, BASES, seesOf } from '../../supabase/functions/_shared/ai-agents.js';
// AM-004 (0436 / 0437): the accountant's statement, one order's own money and the review — the shapes the model reads, and the rules
// that keep a figure it does not have out of its answer («مش مسجل», never a guessed number; a maker's goods are not our cost).

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

const PNL = {
  period: { from: '2026-12-01', to: '2026-12-30' },
  basis: { group: 'completed', day: 'changed_on', note: 'الإيراد من الأوردرات اللي اتحوّلت لمكتمل جوه الفترة' },
  revenue: { orders: 120, sales: 60000, commission: 8400, fees: 300, ibtekrShare: 8700, shippingCollected: 4200, discounts: 900, takePct: 14.5 },
  costs: { shippingBorne: 5100, returnsShipping: 700, pickup: 280, badDebts: 150, ads: 3000, subscriptions: 600, salaries: null, other: 1100, total: 10930 },
  contribution: 8700 + 4200 - 900 - 5100,
  net: 8700 + 4200 - 900 - 5100 - 700 - 280 - 150 - 3000 - 600 - 1100,
  marginPct: -1.2,
  returns: { orders: 9, shipping: 700 },
  byMaker: [
    { vendor: 'أركان', orders: 30, sales: 20000, share: 3000, shipping: 1200, contribution: 1800 },
    { vendor: 'خزف', orders: 20, sales: 12000, share: 900, shipping: 1500, contribution: -600 },
    { vendor: 'نحاس', orders: 10, sales: 6000, share: 400, shipping: 900, contribution: -500 },
  ],
  byProduct: [
    { product: 11, name: 'سجادة', qty: 4, sales: 2400, share: 120, shipping: 400, contribution: -280 },
    { product: 12, name: 'لمبة', qty: 9, sales: 3600, share: 900, shipping: 300, contribution: 600 },
    { product: null, name: 'سطر بدون منتج', qty: 1, sales: 300, share: 20, shipping: 90, contribution: -70 },
  ],
  byCampaign: [
    { campaign: '120210', name: 'حملة الشتاء', spend: 1500, orders: 40, sales: 9000, share: 1200, roas: 0.8, cpa: 37.5 },
  ],
  missing: [
    { key: 'payment_fees', count: 12, text: 'مصاريف بوابات الدفع مش مسجلة في أي جدول' },
    { key: 'shipping_cost', count: 3, text: 'أوردر مكتمل من غير تكلفة شحن مسجلة' },
  ],
  checks: { noCommissionLines: 2, shippingInExpenses: 900, shippingWithExpense: 900, adsDaily: 2900, salariesHidden: true },
};

test('the accountant reads the statement and the review; the kinds are the header assistant\'s too', () => {
  assert.ok(SEES.includes('pnl') && SEES.includes('review'), 'the registry allows the two kinds');
  assert.deepEqual(seesOf({ sees: ['expenses', 'sales', 'pnl', 'review', 'nope'] }), ['expenses', 'sales', 'pnl', 'review']);
  assert.ok(DATA_KINDS.includes('pnl') && DATA_KINDS.includes('order_pnl') && DATA_KINDS.includes('review'));
});

test('pnlData: what came in and what went out, the contribution and the net, the makers and products that lose, and what is not recorded', () => {
  const d = pnlData(PNL);
  assert.deepEqual(d.revenue, { orders: 120, sales: 60000, commission: 8400, fees: 300, ibtekrShare: 8700, shippingCollected: 4200, discounts: 900, takePct: 14.5 });
  assert.equal(d.costs.salaries, null, 'a member who may not see the salaries gets null, never a zero that reads as «لا يوجد»');
  assert.equal(d.costs.total, 10930);
  assert.equal(d.contribution, 6900); assert.equal(d.net, 1070); assert.equal(d.marginPct, -1.2);
  assert.deepEqual(d.losingMakers.map((m) => m.maker), ['خزف', 'نحاس'], 'the worst contribution first');
  assert.deepEqual(d.losingProducts.map((p) => p.name), ['سجادة', 'سطر بدون منتج'], 'the product list is already worst-first, and a line with no product stays named');
  assert.equal(d.topProducts[0].name, 'لمبة');
  assert.deepEqual(d.campaigns[0], { campaign: 'حملة الشتاء', spend: 1500, orders: 40, sales: 9000, share: 1200, roas: 0.8, cpa: 37.5 });
  assert.deepEqual(d.missing, ['مصاريف بوابات الدفع مش مسجلة في أي جدول', 'أوردر مكتمل من غير تكلفة شحن مسجلة']);
  assert.equal(d.returns.orders, 9);
  assert.match(d.note, /مش مسجل/);
});

test('pnlData: an empty or refused answer is not a zero statement', () => {
  const d = pnlData({});
  assert.equal(d.revenue.orders, 0); assert.equal(d.contribution, null); assert.deepEqual(d.losingMakers, []); assert.deepEqual(d.missing, []);
  assert.equal(pnlData(null).net, null, 'nothing read is null, not a zero that reads as «كسبنا صفر»');
});

test('orderPnlData: one order — its cut, the shipping both ways, and the tags that say what ate the margin', () => {
  const d = orderPnlData({
    order: { id: 4321, number: 'IB-4321', status: 'مكتمل', group: 'completed', placed: '2026-12-04', payment: 'الدفع عند الاستلام', city: 'الجيزة', utm: '120210' },
    revenue: { sales: 900, ibtekrShare: 126, shippingCollected: 60, discount: 0 },
    costs: { shippingBorne: 95, shippingRecorded: true, collectedByCarrier: 960 },
    contribution: 91,
    lines: [{ name: 'سجادة', qty: 1, value: 900, rate: 14, share: 126 }],
    returns: { count: 0, kind: null, reason: null },
    why: [{ tag: 'shipping_over', amount: 35, text: 'الشحن اللي ابتكر دفعته أكتر من اللي العميل دفعها' }],
  });
  assert.deepEqual(d.order, { id: 4321, number: 'IB-4321', status: 'مكتمل', group: 'completed', placed: '2026-12-04', payment: 'الدفع عند الاستلام', city: 'الجيزة', campaign: '120210' });
  assert.equal(d.revenue.ibtekrShare, 126); assert.equal(d.costs.shippingBorne, 95); assert.equal(d.contribution, 91);
  assert.deepEqual(d.why.map((w) => w.tag), ['shipping_over']);
  const none = orderPnlData({ order: { id: 7 }, costs: { shippingBorne: 0, shippingRecorded: false } });
  assert.equal(none.costs.shippingRecorded, false, 'a missing shipping cost says so — it is not a zero that flatters the order');
});

test('reviewData: only the checks that found something are «open», and a clean period says it is clean', () => {
  const d = reviewData({ checks: [
    { key: 'no_shipping_cost', title: 'أوردر مكتمل من غير تكلفة شحن', count: 3, amount: null, rows: [{ order: 11 }, { order: 12 }] },
    { key: 'ads_gap', title: 'مصروف الإعلانات مقابل صرف ميتا', count: 0, amount: -100, rows: [] },
  ], note: 'أرقام فترة مش قيود محاسبية' }, { from: '2026-12-01', to: '2026-12-30' });
  assert.equal(d.open.length, 1); assert.equal(d.open[0].key, 'no_shipping_cost'); assert.equal(d.clean, false); assert.equal(d.all, 2);
  assert.deepEqual(d.period, { from: '2026-12-01', to: '2026-12-30' });
  assert.equal(reviewData({ checks: [{ key: 'x', title: 'x', count: 0 }] }, { from: 'a', to: 'b' }).clean, true);
});

test('the accountant\'s own prompt: reads by itself, answers as an adviser, and says «مش مسجل» instead of guessing', () => {
  const p = BASES.accountant;
  assert.match(p, /Read your numbers by yourself/);
  assert.match(p, /expert adviser/);
  assert.match(p, /مش مسجل/);
  assert.match(p, /never count a maker's own money as a cost of ours/);
  assert.match(p, /never record, move or pay money/);
});

test('the migration: the three reads exist, are accounts.view-guarded, and no API role runs them without a grant', () => {
  const sql = read('supabase/migrations/0436_acc_pnl.sql');
  for (const f of ['accounts_pnl', 'accounts_order_pnl', 'accounts_review']) {
    assert.match(sql, new RegExp('create or replace function public\\.' + f));
    assert.match(sql, new RegExp('revoke execute on function public\\.' + f + '[^\\n]*from public, anon'));
    assert.match(sql, new RegExp('grant execute on function public\\.' + f + '[^\\n]*to authenticated, service_role'));
  }
  assert.match(sql, /accounts\.view is needed/, 'the same guard as every accounts read');
  assert.match(sql, /category = 'شحن'/, 'the «شحن» expense rows are named, so the shipping is never counted twice');
  assert.equal((sql.match(/insert into|update public\.|delete from|alter table/g) || []).length, 0, 'a read only: no write, no table, no column');
  const m = read('supabase/migrations/0437_ai_sees_pnl.sql');
  assert.match(m, /'pnl', 'review'/);
  assert.match(m, /where id = 'accountant' and builtin/);
});
