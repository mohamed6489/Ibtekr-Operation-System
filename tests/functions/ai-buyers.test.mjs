import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buyersData, buyersModel, dataQuery, shareKinds, DATA_KINDS, BUYER_CONFIRM, BUYER_CUSTOMER, buyersAsk, reportOf, SERVER_TOOL } from '../../supabase/functions/_shared/ai-assistant.js';
import { SEES, BASES, seesOf } from '../../supabase/functions/_shared/ai-agents.js';
// AM-012 (0441): the buyers' sheet — one row per order with the customer, what he paid and when, whether he bought before; the
// filters the model may set; and the rule that a customer's contact never goes to an outside model (buyersModel).

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

const SHEET = {
  period: { from: '2000-01-01', to: '2027-01-01' },
  filters: { confirm: 'all', customer: 'all', q: null },
  summary: { orders: 3, buyers: 2, total: 2200, withDeposit: 1, withDepositTotal: 1000, withoutDeposit: 1, withoutDepositTotal: 500,
    unconfirmed: 1, firstBuyers: 1, repeatBuyers: 1, firstDay: '2026-12-02', lastDay: '2026-12-04' },
  shown: 3, limit: 500, more: false, phoneShown: 'masked',
  rows: [
    { id: 3, name: 'منى', phone: '010••••0001', order: 'IB-1003', total: 700, deposit: 0, date: '2026-12-04', confirm: 'غير مؤكد', paid: 'unconfirmed', status: 'قيد الانتظار', firstOrder: '2025-06-01', ordersAll: 3, totalAll: 2100, buyer: 'repeat' },
    { id: 2, name: 'أحمد', phone: '010••••0002', order: 'IB-1002', total: 500, deposit: 0, date: '2026-12-03', confirm: 'مؤكد بدون عربون', paid: 'nodeposit', status: 'قيد الشحن', firstOrder: '2026-12-03', ordersAll: 1, totalAll: 500, buyer: 'first' },
    { id: 1, name: 'منى', phone: '010••••0001', order: 'IB-1001', total: 1000, deposit: 200, date: '2026-12-02', confirm: 'مؤكد بعربون', paid: 'deposit', status: 'مكتمل', firstOrder: '2025-06-01', ordersAll: 3, totalAll: 2100, buyer: 'repeat' },
  ],
  basis: 'الشراء = أوردر مش ملغي ومش فاشل.',
};

test('the kind exists for the customer-service assistant, and its two filters are a closed list', () => {
  assert.ok(SEES.includes('buyers'), 'the registry allows the kind');
  assert.ok(DATA_KINDS.includes('buyers'));
  assert.deepEqual(seesOf({ sees: ['customers', 'orders', 'buyers', 'nope'] }), ['customers', 'orders', 'buyers']);
  assert.deepEqual(BUYER_CONFIRM, ['all', 'deposit', 'nodeposit']);
  assert.deepEqual(BUYER_CUSTOMER, ['all', 'first', 'repeat']);
});

test('the query: the sheet\'s two values are read from the body, anything else falls back to all', () => {
  const a = dataQuery({ kind: 'buyers', confirm: 'deposit', customer: 'repeat' }, { today: '2027-01-01' });
  assert.equal(a.confirm, 'deposit'); assert.equal(a.customer, 'repeat');
  const b = dataQuery({ kind: 'buyers', confirm: 'maybe', customer: 'sometimes' }, { today: '2027-01-01' });
  assert.equal(b.confirm, 'all'); assert.equal(b.customer, 'all');
  const props = SERVER_TOOL.input_schema.properties;
  assert.deepEqual(props.confirm.enum, BUYER_CONFIRM, 'the model sees the same two lists');
  assert.deepEqual(props.customer.enum, BUYER_CUSTOMER);
  assert.match(SERVER_TOOL.description, /buyers \(شيت المشترين/, 'the tool says what the sheet is');
});

test('the sheet: the rows keep their own fields, and the model is told how many it sees of how many', () => {
  const d = buyersData(SHEET, { from: '2000-01-01', to: '2027-01-01', limit: 20 });
  assert.deepEqual(d.period, { from: '2000-01-01', to: '2027-01-01' });
  assert.deepEqual(d.summary, { orders: 3, buyers: 2, totalEgp: 2200, withDeposit: 1, withDepositTotal: 1000, withoutDeposit: 1, withoutDepositTotal: 500, unconfirmed: 1, firstBuyers: 1, repeatBuyers: 1, firstDay: '2026-12-02', lastDay: '2026-12-04' });
  assert.equal(d.rows.length, 3);
  assert.deepEqual(d.rows[1], { name: 'أحمد', phone: '010••••0002', order: 'IB-1002', total: 500, deposit: 0, date: '2026-12-03', confirm: 'مؤكد بدون عربون', paid: 'nodeposit', status: 'قيد الشحن', firstOrder: '2026-12-03', ordersAll: 1, totalAll: 500, buyer: 'first' });
  assert.equal(d.more, false);
  const cut = buyersData({ ...SHEET, summary: { ...SHEET.summary, orders: 9 } }, { limit: 2 });
  assert.equal(cut.rows.length, 3, 'the page gets every row the read gave'); assert.equal(buyersModel(cut, 2).rows.length, 2); assert.equal(cut.more, true, 'a cut sheet says so instead of reading as the whole');
  assert.match(d.basis, /الشراء = أوردر مش ملغي/);
});

test('the three payment states never mix: with a deposit, without, and the unconfirmed counted on its own', () => {
  const d = buyersData(SHEET, { limit: 20 });
  const paid = d.rows.map((r) => r.paid);
  assert.deepEqual(paid, ['unconfirmed', 'nodeposit', 'deposit']);
  assert.equal(d.summary.withDeposit + d.summary.withoutDeposit + d.summary.unconfirmed, d.summary.orders, 'every order is one of the three');
  const dep = buyersData({ ...SHEET, rows: [SHEET.rows[2]], summary: { ...SHEET.summary, orders: 1, unconfirmed: 0, withoutDeposit: 0 } }, { limit: 20 });
  assert.equal(dep.rows[0].paid, 'deposit'); assert.equal(dep.summary.unconfirmed, 0, 'a deposit filter leaves no unconfirmed row');
});

test('a customer\'s contact never reaches an outside model — the sheet the model sees has no phone at all', () => {
  const d = buyersData(SHEET, { limit: 20 });
  const m = buyersModel(d);
  assert.equal(m.rows.every((r) => !('phone' in r)), true, 'no row carries a phone');
  assert.equal(m.rows[0].name, 'منى', 'the rest of the row is kept');
  assert.equal(m.phoneShown, undefined);
  assert.equal(d.rows[0].phone, '010••••0001', 'the member\'s own sheet keeps it');
  assert.deepEqual(shareKinds(['buyers', 'customers', 'ads'], ['ads']), ['buyers', 'customers', 'ads'], 'asked about like the customers, and read only after «وافق»');
  assert.equal(buyersModel(null), null);
});

test('the customer-service assistant\'s prompt: hands the sheet, names the period and the filter, says «مفيش رقم مسجّل»', () => {
  const p = BASES.cs;
  assert.match(p, /buyers kind/);
  assert.match(p, /with a deposit or without/);
  assert.match(p, /whether he bought before/);
  assert.match(p, /«مفيش رقم مسجّل»/);
  assert.match(p, /instead of guessing one/);
});

test('the member\'s file is the whole read: hundreds of rows reach the page, whatever else the answer read', () => {
  const many = { ...SHEET, summary: { ...SHEET.summary, orders: 500 }, rows: Array.from({ length: 500 }, (_, i) => ({ ...SHEET.rows[0], id: i, order: 'IB-' + i })) };
  const d = buyersData(many, { limit: 20 }); const r = reportOf([{ kind: 'orders', data: { rows: Array.from({ length: 80 }, () => ({ a: 'x' })) } }, { kind: 'buyers', data: d }]);
  assert.equal(r.find((x) => x.kind === 'buyers').data.rows.length, 500); assert.equal(r.find((x) => x.kind === 'orders').data.rows.length, 50);
  const m = buyersModel(d); assert.equal(m.rows.length, 20); assert.equal(m.rowsInSheet, 500);
});

test('the filters come from the member\'s words', () => {
  const of = (t) => Object.values(buyersAsk(t)).join(' ');
  assert.equal(of('شيت بالعملاء اللي دفعوا بعربون'), 'deposit all'); assert.equal(of('اللي اشتروا بدون عربون'), 'nodeposit all'); assert.equal(of('من غير عربون'), 'nodeposit all');
  assert.equal(of('اللي دفعوا بعربون واللي بدون عربون'), 'all all'); assert.equal(of('العملاء اللي اشتروا مني قبل كده'), 'all repeat'); assert.equal(of('اشتروا أول مرة'), 'all first'); assert.equal(of('شيت العملاء'), 'all all');
});

test('every word of the sheet has its Arabic label on the page', () => {
  const src = read('app/js/blocks/28-app.js'); const d = buyersData(SHEET, {});
  const keys = [...Object.keys(d), ...Object.keys(d.summary), ...Object.keys(d.filters), ...Object.keys(d.rows[0]).slice(0, 10)].filter((k) => k !== 'period');
  const list = src.slice(src.indexOf('const AIR_KEY = {'), src.indexOf('const AIR_RAW'));
  for (const k of new Set(keys)) assert.ok(new RegExp('\\b' + k + ': ').test(list), k);
});

test('the migration: one read behind the customers\' two permissions, the phone by its own permission, and no write', () => {
  const sql = read('supabase/migrations/0441_buyers_sheet.sql');
  assert.match(sql, /create or replace function public\.customers_buyers\(/);
  assert.match(sql, /cs\.view is needed/);
  assert.match(sql, /orders\.view is needed/);
  assert.match(sql, /sensitive\.customer_phone/, 'the full phone is the member\'s own permission');
  assert.match(sql, /public\.mask_phone\(s\.phone\)/, 'everyone else reads it masked');
  assert.match(sql, /revoke execute on function public\.customers_buyers\(date, date, text, text, text, int\) from public, anon/);
  assert.match(sql, /grant execute on function public\.customers_buyers\(date, date, text, text, text, int\) to authenticated, service_role/);
  assert.equal(/insert into public\.orders|update public\.orders|delete from public\.orders/.test(sql), false, 'nothing writes an order');
  for (const k of ['مؤكد بعربون', 'مؤكد بدون عربون']) assert.match(sql, new RegExp(k), k + ' is the state a deposit is read from');
  assert.match(sql, /'buyers'/, 'the kind is in the allowed list');
  assert.match(sql, /where id = 'cs' and builtin/);
  assert.match(sql, /'cs\.buyers'/);
  assert.match(sql, /'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'/, 'the phone is normalized the same way norm_phone (0034) does');
});
