import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aboutCounts, countsData, ordersData } from '../../supabase/functions/_shared/ai-assistant.js';
import { BASES } from '../../supabase/functions/_shared/ai-agents.js';
// AM-010 v4 (0439): «كام أوردر قيد الشحن؟» · «إيه حالة الأوردرات؟» · «كام أوردر مع بوستا؟» — the live counts ride with the orders
// read, all the orders rather than a period's rows, and the sales' «مرتجع» stays apart from «ملغي».

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

const LIVE = {
  at: '2027-01-01 16:40',
  total: 1250, open: 320, closed: 930, returned: 24,
  byStatus: { 'قيد الانتظار': 120, 'جاري التنفيذ': 90, 'جاهز للشحن': 40, 'قيد الشحن': 55, 'معلّق': 15, 'مكتمل': 880, 'ملغي': 40, 'استرجاع': 8, 'فشل': 2 },
  byCustom: { 'مستني رد العميل': 6 },
  carriers: [
    { company: 'bosta', name: 'بوسطة', orders: 60, stages: { transit: 40, out: 12, waiting: 8 } },
    { company: 'own_courier', name: 'مندوب ابتكر', orders: 9, stages: { picked: 9 } },
  ],
  withCarrier: 69, inTransitWithoutCarrier: 4,
  note: 'الأعداد لحظية على كل الأوردرات مش على فترة.',
};

const DQ = { kind: 'orders', q: '', status: '', delivery: '', from: '2027-01-01', to: '2027-01-31', limit: 20 };
const ROWS = [
  { id: 1, number: 'IB-1', customer_name: 'أ', customer_city: 'الجيزة', status: 'قيد الشحن', confirm: 'مؤكد بدون عربون', deposit: 0, total: 500, placed_at: '2027-01-03' },
  { id: 2, number: 'IB-2', customer_name: 'ب', customer_city: 'القاهرة', status: 'مكتمل', confirm: 'مؤكد بعربون', deposit: 100, total: 300, placed_at: '2027-01-04' },
];

test('the counts: every status, the open and the closed, and the sales\' «مرتجع» apart from «ملغي»', () => {
  const d = countsData(LIVE);
  assert.equal(d.at, '2027-01-01 16:40');
  assert.equal(d.total, 1250); assert.equal(d.open, 320); assert.equal(d.closed, 930);
  assert.equal(d.byStatus['قيد الشحن'], 55);
  assert.equal(d.returned, 24, 'a cancelled order whose shipment came back is its own number, not a second «ملغي»');
  assert.deepEqual(d.byCustom, { 'مستني رد العميل': 6 });
});

test('the carriers: open shipments by company with their stages, and the one in transit with no carrier named', () => {
  const d = countsData(LIVE);
  assert.deepEqual(d.carriers.map((c) => [c.company, c.orders]), [['bosta', 60], ['own_courier', 9]]);
  assert.equal(d.carriers[0].name, 'بوسطة');
  assert.deepEqual(d.carriers[0].stages, { transit: 40, out: 12, waiting: 8 });
  assert.equal(d.withCarrier, 69);
  assert.equal(d.inTransitWithoutCarrier, 4, 'an order on «قيد الشحن» with no tracking row is counted, not hidden');
  assert.match(d.note, /لحظية/);
});

test('the counts ride with the orders read, and nothing read is null — not a zero that reads as «مفيش ولا واحد»', () => {
  const d = ordersData(ROWS, DQ, '2027-01-05', null, LIVE);
  assert.equal(d.live.total, 1250); assert.equal(d.live.byStatus['قيد الانتظار'], 120);
  assert.equal(d.total, 2, 'the period\'s rows stay the period\'s rows');
  assert.equal(ordersData(ROWS, DQ, '2027-01-05', null).live, undefined, 'no live read, no block — an assistant that reads no orders gets no counts');
  assert.equal(countsData(null).byStatus, null);
  assert.equal(countsData({}).total, 0);
  assert.deepEqual(countsData({}).carriers, []);
});

test('the operations assistant\'s prompt: counts from the live numbers, not from a period and not estimated', () => {
  const p = BASES.stock;
  assert.match(p, /how many orders sit in a status/);
  assert.match(p, /never from a period's rows and never an estimate/);
});

test('the migration: the count is one read, orders.view-guarded, and it counts the live orders and the open shipments', () => {
  const sql = read('supabase/migrations/0439_returns_reasons.sql');
  assert.match(sql, /create or replace function public\.orders_counts\(\)/);
  assert.match(sql, /revoke execute on function public\.orders_counts\(\) from public, anon/);
  assert.match(sql, /grant execute on function public\.orders_counts\(\) to authenticated, service_role/);
  assert.match(sql, /finished_at is null/, 'an open shipment is a tracking row with no finish');
  assert.match(sql, /shipping_companies/, 'the company\'s own name comes from the shipping companies');
  assert.match(sql, /came_back/, 'the sales\' «مرتجع» is named');
  assert.match(sql, /'stock\.counts'/, 'the rule the assistant counts by is seeded');
  assert.match(sql, /0439_returns_reasons/, 'the number is 0439 — after AM-004 v1 (0437)');
  assert.equal(/insert into public\.returns|update public\.returns|delete from public\.returns/.test(sql), false, 'the ledger is written by its triggers only');
});

test('every report is a sheet: the answer stays short, «تفاصيل» carries the tables, and Excel + share sit on top of them', () => {
  const page = read('app/js/blocks/28-app.js');
  assert.match(page, /returns: 'أسباب المرتجعات والإلغاءات'/, 'the reasons part is titled in Arabic, not by its key');
  assert.match(page, /byReason: 'حسب السبب'/);
  assert.match(page, /carriers: 'شركات الشحن'/);
  assert.match(page, /label: 'تنزيل Excel'/, 'the report downloads as a sheet');
  assert.match(page, /U\.ShareButton/, 'and it can be shared from the same popup');
  const sql = read('supabase/migrations/0439_returns_reasons.sql');
  assert.match(sql, /'team\.sheet'/, 'the rule is a team-wide item, so every assistant follows it');
  assert.match(sql, /«تنزيل Excel»/);
  assert.match(sql, /ماتعرضش جدول فاضي/, 'a refused read is said in a line, not shown as a zero table');
});

test('v4 #5: the counts are asked for — a count or a state of the orders, and never a warehouse question', () => {
  for (const q of ['كام أوردر قيد الشحن؟', 'إيه حالة الأوردرات؟', 'كام أوردر مع بوستا؟', 'عدد الطلبات المعلقة', 'كام مع شركة شحن؟'])
    assert.equal(aboutCounts(q), true, q);
  for (const q of ['إيه اللي في المخزن؟', 'كام قطعة عندنا في المخزن؟', 'مين المتأخر من المبتكرين؟', 'إجمالي مبيعات الشهر'])
    assert.equal(aboutCounts(q), false, q);
  assert.equal(aboutCounts(''), false);
});
