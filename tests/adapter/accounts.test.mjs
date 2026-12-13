import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient, opsOf } from './stub-supabase.mjs';
// accounts.js (phase 4) against a stub IBSupabase: the three ledgers (voided rows never read), the Dokan mirrors, accounts_sales,
// the writes (insert / update / void with .select), the reasons, the activity rows (no beneficiary, no note), the permissions.
const src = readFileSync(new URL('../../app/js/adapter/accounts.js', import.meta.url), 'utf8');
const plain = (v) => JSON.parse(JSON.stringify(v));
const ME = 'u1'; const V1 = 'a0000000-0000-4000-8000-000000000001';
const ok = (data) => ({ data, error: null });
const EXP = { id: 7, on_date: '2026-10-20', direction: 'withdraw', category: 'الاشتراكات', beneficiary: 'Canva', beneficiary_other: true, amount: '450.00', note: null, sub_name: 'Canva', sub_is_other: false, sub_ends: '2026-11-20', sub_alerts: ['week'], sub_note: 'سنوي', created_by: ME, created_at: '2026-10-20T08:00:00Z' };
const MOVE = { id: 3, vendor_id: V1, on_date: '2026-10-21', direction: 'withdraw', kind: 'عربون', kind_name: null, amount: 700, note: null, created_by: 'u2', created_at: '2026-10-21T08:00:00Z', settled_by: null, settled_at: null };
const SET = { id: 1, withdraw_id: 400, vendor_id: V1, amount: '1000', moves_net: '300', carry_in: 0, consumed: '300', carry_out: '0', cash: '700', moves: 1, source: 'dokan', approved_by: null, settled_on: '2026-10-01', created_at: 'x' };
function load({ responses = {}, perms = { 'accounts.view': 'F', 'accounts.add': 'F', 'accounts.approve': 'N' } } = {}) {
  const stub = stubClient({ responses: { acc_expenses: ok([EXP]), acc_vendor_moves: ok([MOVE]), acc_account_moves: ok([]), dokan_balances: ok([{ vendor_id: V1, woo_vendor_id: 2376, balance: '2500.50', earning: 9000, sales: 11000, orders: 12, synced_at: 'x' }]),
    dokan_withdrawals: ok([{ id: 501, woo_vendor_id: 2376, vendor_id: V1, amount: '1200', charge: 0, receivable: 1200, status: 'pending', method: 'bank', requested_at: '2026-10-25 12:00:00', synced_at: 'x' }]),
    acc_list_items: ok([{ list: 'subs', name: 'Notion' }, { list: 'ads', name: 'سناب شات' }]), acc_vendor_settlements: ok([SET, { ...SET, id: 2, withdraw_id: 401, carry_out: '250', cash: '0' }]), ...responses } });
  const events = []; const logs = [];
  const window = { IBSupabase: { client: stub.client }, IBAuth: { session: () => ({ user: { id: ME } }) }, IBDirectory: { perm: (k) => perms[k] || 'N' },
    IBActivity: { log: (action, detail, meta) => { logs.push([action, detail, meta]); return Promise.resolve(); } },
    IBKit: { store: { members: [{ id: 'M01', uid: ME, name: 'صفوت كمال' }, { id: 'M04', uid: 'u2', name: 'منى حسن' }] } },
    IBVendors: { store: { get: (id) => (id === V1 ? { id: V1, name: 'Art Craft' } : null), findByName: (n) => (n === 'Art Craft' ? { id: V1, name: 'Art Craft' } : null) } } };
  runInNewContext(src, { window, document: { dispatchEvent(e) { events.push(e.type); } }, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }, Promise, Date, Number, String, Array, Object, JSON, Map });
  return { A: window.IBAccounts, stub, events, logs };
}

test('load: the three ledgers without the voided rows (named columns), the Dokan mirrors → the prototype shapes; ib:accounts', async () => {
  const { A, stub, events } = load();
  await A.load();
  assert.equal(A.state(), 'ready');
  assert.deepEqual(opsOf(stub.calls, 'acc_expenses').slice(0, 2), [{ op: 'select', args: ['id, on_date, direction, category, beneficiary, beneficiary_other, amount, note, sub_name, sub_is_other, sub_ends, sub_alerts, sub_note, sub_usd, sub_plan, details, staff_kind, reason, account, created_by, created_at, recovered_at'] }, { op: 'is', args: ['voided_at', null] }]);
  assert.deepEqual(plain(A.rows('expenses')), [{ id: 7, date: '2026-10-20', direction: 'withdraw', category: 'الاشتراكات', beneficiaryName: 'Canva', beneficiaryIsOther: true, amount: 450, note: '', subName: 'Canva', subIsOther: false, subEnds: '2026-11-20', subAlerts: ['week'], subNote: 'سنوي', subUsd: null, subPlan: '', details: '', staffKind: '', reason: '', account: '', platform: '', source: '', createdById: ME, createdBy: 'صفوت كمال', createdAt: '2026-10-20T08:00:00Z', recoveredAt: '' }]);
  assert.deepEqual(plain(A.rows('vendorMoves'))[0], { id: 3, date: '2026-10-21', direction: 'withdraw', type: 'عربون', typeName: 'عربون', vendorId: V1, vendor: 'Art Craft', amount: 700, note: '', account: '', createdById: 'u2', createdBy: 'منى حسن', createdAt: '2026-10-21T08:00:00Z', settledBy: null, settledAt: '' });
  // 0078: the settlements (the server's) and the carry of each maker's latest one
  assert.deepEqual(opsOf(stub.calls, 'acc_vendor_settlements')[0], { op: 'select', args: ['id, withdraw_id, vendor_id, amount, moves_net, carry_in, consumed, carry_out, cash, moves, source, approved_by, settled_on, created_at'] });
  assert.deepEqual(plain(A.settlements()[0]), { id: 1, withdrawId: 400, vendorId: V1, amount: 1000, movesNet: 300, carryIn: 0, consumed: 300, carryOut: 0, cash: 700, moves: 1, source: 'dokan', approvedBy: null, settledOn: '2026-10-01', createdAt: 'x' });
  assert.deepEqual(plain(A.carryOf()), { [V1]: 250 });
  assert.deepEqual(plain(A.toVendorMove({ ...MOVE, settled_by: '900', settled_at: '2026-11-10T10:00:00Z' })).settledBy, 900);
  assert.equal(A.balances()[0].balance, 2500.5);
  assert.deepEqual(plain(A.withdrawals()[0]), { id: 501, store: 2376, vendorId: V1, amount: 1200, charge: 0, receivable: 1200, status: 'pending', method: 'bank', internal: false, at: '2026-10-25 12:00:00', syncedAt: 'x' });
  assert.ok(events.includes('ib:accounts'));
});

test('0250: a recovered expense leaves the expenses for «مصاريف مستردة»; before the migration the read goes again without the column', async () => {
  const REC = { ...EXP, id: 9, category: 'المصروفات', details: 'عربون — Art Craft', recovered_at: '2026-12-13T10:00:00Z' };
  const { A } = load({ responses: { acc_expenses: ok([EXP, REC]) } });
  await A.load();
  assert.deepEqual(A.rows('expenses').map((e) => e.id), [7]);
  assert.deepEqual(A.rows('recovered').map((e) => [e.id, e.recoveredAt]), [[9, '2026-12-13T10:00:00Z']]);
  let n = 0;
  const old = load({ responses: { acc_expenses: () => (++n === 1 ? { data: null, error: { code: '42703', message: 'column acc_expenses.recovered_at does not exist' } } : ok([EXP])) } });
  await old.A.load();
  assert.equal(old.A.state(), 'ready'); assert.deepEqual(old.A.rows('expenses').map((e) => e.id), [7]);
  const sel = old.stub.calls.filter((c) => c.table === 'acc_expenses' && c.op === 'select').map((c) => c.args[0]);
  assert.ok(sel[0].endsWith(', recovered_at') && !sel[1].includes('recovered_at'));
});

test('accounts.view = N reads nothing', async () => {
  const { A, stub } = load({ perms: {} });
  await A.load();
  assert.equal(stub.calls.filter((c) => c.op === 'from').length, 0);
  assert.deepEqual(plain(A.rows('expenses')), []);
});

test('add: the value → the table columns with .select; a subscription keeps its fields, another category drops them; logged without the beneficiary', async () => {
  const { A, stub, logs } = load({ responses: { acc_expenses: (q) => (q.some((c) => c.op === 'insert') ? ok([{ ...EXP, id: 8 }]) : ok([EXP])) } });
  await A.load();
  const r = await A.add('expenses', { date: '2026-10-22', direction: 'withdraw', category: 'المصروفات', beneficiaryName: 'مطبعة', beneficiaryIsOther: true, amount: 100, subName: 'x', subEnds: '2026-12-01', subAlerts: ['day'] });
  assert.equal(r.ok, true);
  const ins = opsOf(stub.calls, 'acc_expenses').find((c) => c.op === 'insert').args[0];
  assert.deepEqual(ins, { on_date: '2026-10-22', direction: 'withdraw', category: 'المصروفات', beneficiary: 'مطبعة', beneficiary_other: true, amount: 100, note: null, sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null, sub_usd: null, sub_plan: null, details: null, staff_kind: null, reason: null, account: null });
  assert.deepEqual(logs.at(-1).slice(0, 2), ['accounts.expense', 'المصروفات · سحب · 100 · 2026-10-22']);
  assert.ok(!JSON.stringify(logs).includes('مطبعة'));
  await A.add('expenses', { date: '2026-10-23', direction: 'withdraw', category: 'المرتبات', beneficiaryName: 'x', amount: 9000 });
  assert.equal(logs.at(-1)[1], 'المرتبات · سحب · 2026-10-23'); // no amount for the payroll (the log is wider than accounts.view F)
  // a maker move by name → vendor_id
  assert.deepEqual(plain(A.toColumns('vendorMoves', { vendor: 'Art Craft', date: '2026-10-22', direction: 'withdraw', type: 'أخرى', typeName: 'شحن', amount: 50 })), { vendor_id: V1, on_date: '2026-10-22', direction: 'withdraw', kind: 'أخرى', kind_name: 'شحن', amount: 50, note: null, account: null });
});

test('the reasons: 42501 forbidden, 23514 invalid, a thrown request network; an update that touches no row (RLS) is forbidden; the void is an update of voided_at', async () => {
  const deny = { data: null, error: { code: '42501', message: 'rls' } };
  let { A } = load({ responses: { acc_account_moves: (q) => (q.some((c) => c.op === 'insert') ? deny : ok([])) } });
  await A.load();
  assert.deepEqual(plain(await A.add('accountMoves', { account: 'حساب البنك', date: '2026-10-22', direction: 'deposit', amount: 5 })), { ok: false, reason: 'forbidden' });
  ({ A } = load({ responses: { acc_account_moves: (q) => (q.some((c) => c.op === 'insert') ? { data: null, error: { code: '23514' } } : ok([])) } }));
  await A.load();
  assert.equal((await A.add('accountMoves', { account: 'حساب البنك', date: '2026-10-22', direction: 'deposit', amount: 5 })).reason, 'invalid');
  const loaded = load({ responses: { acc_vendor_moves: (q) => (q.some((c) => c.op === 'update') ? ok([]) : ok([MOVE])) } });
  await loaded.A.load();
  assert.deepEqual(plain(await loaded.A.update('vendorMoves', 3, { vendor: 'Art Craft', date: '2026-10-21', direction: 'withdraw', type: 'عربون', amount: 800 })), { ok: false, reason: 'forbidden' });
  const v = load({ responses: { acc_vendor_moves: (q) => (q.some((c) => c.op === 'update') ? ok([{ id: 3 }]) : ok([MOVE])) } });
  await v.A.load();
  assert.equal((await v.A.remove('vendorMoves', 3)).ok, true);
  const upd = opsOf(v.stub.calls, 'acc_vendor_moves').find((c) => c.op === 'update').args[0];
  assert.deepEqual(Object.keys(upd), ['voided_at']);
  assert.deepEqual(plain(v.A.rows('vendorMoves')), []);
  assert.equal(v.logs.at(-1)[0], 'accounts.vendor_move.void');
});

test('canEdit: one\'s own row with add F, any row with approve F; sales: one rpc per range, the rows with isTotal', async () => {
  const { A, stub } = load();
  await A.load();
  assert.equal(A.canEdit(A.rows('expenses')[0]), true); // created by u1 (me)
  assert.equal(A.canEdit(A.rows('vendorMoves')[0]), false); // u2's
  const s = load({ perms: { 'accounts.view': 'F', 'accounts.add': 'F', 'accounts.approve': 'F' }, responses: { 'rpc:accounts_sales': ok([{ vendor_id: V1, grp: 'completed', orders: 2, sales: '1000', share: '260', is_total: false }, { vendor_id: null, grp: 'completed', orders: 2, sales: 1000, share: 260, is_total: true }]) } });
  await s.A.load();
  assert.equal(s.A.canEdit(s.A.rows('vendorMoves')[0]), true);
  assert.equal(s.A.sales('2026-10-01', '2026-10-31'), null); // loading
  assert.equal(s.A.sales('2026-10-01', '2026-10-31'), null); // still one request
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(plain(s.A.sales('2026-10-01', '2026-10-31')), [{ vendorId: V1, group: 'completed', orders: 2, sales: 1000, share: 260, isTotal: false }, { vendorId: null, group: 'completed', orders: 2, sales: 1000, share: 260, isTotal: true }]);
  const sales = s.stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'accounts_sales');
  assert.equal(sales.length, 1);
  assert.deepEqual(sales[0].args, ['accounts_sales', { p_from: '2026-10-01', p_to: '2026-10-31' }]);
  void stub;
});

// 0193 (Safwat 1 Dec [#11] — dec1-requests 2.3): the orders of one sales group, for the table «أوردرات الفترة»
test('salesOrders: accounts_sales_orders once per range and group (placed by default), the rows in the page\'s shape; a failed read says so; a live re-read brings the new list behind the one shown', async () => {
  const ROW = { id: 177701, number: '177701', placed: '2026-10-05', changed: '2026-10-20', src: 'site_completed', customer: 'منى', makers: ['Art Craft', null], status: 'مكتمل', custom: null, deleted: false, payment: 'الدفع عند الاستلام',
    total: '1050.00', shipping: '50', discount: 20, coupons: ['WELCOME', ''], sales: 1000, share: '260', makers_share: 740, customer_phone: '01000000000' };
  const { A, stub, events } = load({ perms: { 'accounts.view': 'F' }, responses: { 'rpc:accounts_sales_orders': ok([ROW]) } });
  await A.load(); events.length = 0;
  assert.equal(A.salesOrders('2026-10-01', '2026-10-31', 'completed'), null); assert.equal(A.salesOrders('2026-10-01', '2026-10-31', 'completed'), null); // loading, one request
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(plain(A.salesOrders('2026-10-01', '2026-10-31', 'completed')), [{ id: '177701', number: '177701', placed: '2026-10-05', changed: '2026-10-20', src: 'site_completed', customer: 'منى', makers: ['Art Craft'], status: 'مكتمل', custom: '', back: false, deleted: false,
    payment: 'الدفع عند الاستلام', total: 1050, shipping: 50, discount: 20, coupons: ['WELCOME'], sales: 1000, share: 260, makersShare: 740 }]); // no phone kept
  assert.deepEqual(events, ['ib:accounts'], 'the page hears when the list lands');
  A.salesOrders('2026-10-01', '2026-10-31'); A.salesOrders('2026-10-01', '2026-10-31', 'nope'); await new Promise((r) => setTimeout(r, 0)); // no group / an unknown one = «placed», once
  const asked = () => stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'accounts_sales_orders').map((c) => c.args[1]);
  assert.deepEqual(plain(asked()), [{ p_from: '2026-10-01', p_to: '2026-10-31', p_group: 'completed' }, { p_from: '2026-10-01', p_to: '2026-10-31', p_group: 'placed' }]);
  assert.equal(A.salesOrdersFailed('2026-10-01', '2026-10-31', 'completed'), false);
  // a live re-read (an order changed): the lists shown are read again, the old rows stay until the new ones land
  stub.responses['rpc:accounts_sales_orders'] = ok([ROW, { ...ROW, id: 177702, number: '177702' }]);
  A.refreshSales(); assert.equal(A.salesOrders('2026-10-01', '2026-10-31', 'completed').length, 1);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(A.salesOrders('2026-10-01', '2026-10-31', 'completed').length, 2);
  // a refused read: null and «failed», not an empty list
  stub.responses['rpc:accounts_sales_orders'] = { data: null, error: { code: '42501' } };
  assert.equal(A.salesOrders('2026-11-01', '2026-11-30', 'failed'), null); await new Promise((r) => setTimeout(r, 0));
  assert.equal(A.salesOrders('2026-11-01', '2026-11-30', 'failed'), null); assert.equal(A.salesOrdersFailed('2026-11-01', '2026-11-30', 'failed'), true);
  // no accounts.view: never asked
  const n = load({ perms: { 'accounts.view': 'N' } }); await n.A.load();
  assert.equal(n.A.salesOrders('2026-10-01', '2026-10-31', 'placed'), null);
  assert.equal(n.stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'accounts_sales_orders').length, 0);
});

test('statement: woo-sync action statement with the member\'s session; rows back, nothing kept', async () => {
  const { A, stub } = load({ responses: { 'fn:woo-sync': ok({ action: 'statement', result: 'ok', rows: [{ date: '2026-10-01', type: 'opening_balance', debit: 0, credit: 0, balance: 300 }], done: true }) } });
  const r = await A.statement(V1, '2026-10-01', '2026-10-27');
  assert.equal(r.ok, true); assert.equal(r.rows.length, 1);
  assert.deepEqual(stub.calls.find((c) => c.op === 'invoke').args, ['woo-sync', { body: { action: 'statement', vendor_id: V1, from: '2026-10-01', to: '2026-10-27' } }]);
});

test('phase 4.1: the fields per type → columns (deposit: reason, no sub fields; payroll outside the team: staff_kind); lists; addListItem', async () => {
  const { A, stub } = load({ responses: { acc_list_items: (q) => (q.some((c) => c.op === 'insert') ? { data: null, error: { code: '23505' } } : ok([{ list: 'subs', name: 'Notion' }, { list: 'ads', name: 'سناب شات' }])) } });
  await A.load();
  assert.deepEqual(plain(A.toColumns('expenses', { date: '2026-10-22', direction: 'deposit', category: 'الاشتراكات', beneficiaryName: 'Canva', beneficiaryIsOther: true, amount: 120, reason: 'إلغاء اشتراك', subName: 'Canva', subEnds: '2026-12-01', subAlerts: ['day'] })),
    { on_date: '2026-10-22', direction: 'deposit', category: 'الاشتراكات', beneficiary: 'Canva', beneficiary_other: true, amount: 120, note: null, sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null, sub_usd: null, sub_plan: null, details: null, staff_kind: null, reason: 'إلغاء اشتراك', account: null });
  assert.equal(A.toColumns('expenses', { date: '2026-10-22', direction: 'withdraw', category: 'المرتبات', beneficiaryName: 'سامح', beneficiaryIsOther: true, staffKind: 'freelance', amount: 9 }).staff_kind, 'freelance');
  assert.equal(A.toColumns('expenses', { date: '2026-10-22', direction: 'withdraw', category: 'المرتبات', beneficiaryName: 'منى', beneficiaryIsOther: false, staffKind: 'staff', amount: 9 }).staff_kind, null, 'a team member: no staff_kind');
  assert.equal(A.toColumns('expenses', { date: '2026-10-22', direction: 'withdraw', category: 'الإعلانات', beneficiaryName: 'تيك توك', details: 'حملة', amount: 9 }).details, 'حملة');
  const ad = A.toExpense({ id: 9, on_date: '2026-10-22', direction: 'withdraw', category: 'الإعلانات', beneficiary: 'تيك توك', amount: 9, details: 'حملة' });
  assert.deepEqual([ad.platform, ad.details, ad.source], ['تيك توك', 'حملة', '']);
  assert.deepEqual([...A.lists('subs')], ['Notion']);
  assert.deepEqual(plain(await A.addListItem('ads', ' جوجل ')), { ok: true }, 'a duplicate (23505) is fine');
  assert.deepEqual(opsOf(stub.calls, 'acc_list_items').find((c) => c.op === 'insert').args[0], { list: 'ads', name: 'جوجل' });
  assert.deepEqual([...A.lists('ads')], ['سناب شات', 'جوجل']);
  assert.equal((await A.addListItem('vendors', 'x')).ok, false);
});

test('phase 4.1: approveWithdraw → woo-sync withdraw_approve { id }; logged on ok only; 401 forbidden', async () => {
  const { A, stub, logs } = load();
  await A.load();
  const calls = []; let answer = { data: { action: 'withdraw_approve', result: 'ok', status: 'approved' }, error: null };
  stub.client.functions = { invoke: async (name, opts) => { calls.push([name, opts.body]); return answer; } };
  assert.deepEqual(plain(await A.approveWithdraw(501)), { ok: true, result: 'ok', reason: null, status: 'approved', settlement: null, transfer: null });
  assert.deepEqual(plain(calls[0]), ['woo-sync', { action: 'withdraw_approve', id: 501 }]);
  assert.deepEqual(plain(logs.at(-1).slice(0, 2)), ['accounts.withdraw.approve', '#501 · 1200']);
  answer = { data: { action: 'withdraw_approve', result: 'skipped', reason: 'push_disabled', status: 'pending' }, error: null };
  const n = logs.length;
  assert.deepEqual(plain(await A.approveWithdraw(501)), { ok: true, result: 'skipped', reason: 'push_disabled', status: 'pending', settlement: null, transfer: null });
  assert.equal(logs.length, n, 'a skip is not logged as an approval');
  answer = { data: null, error: { context: { status: 401 } } };
  assert.deepEqual(plain(await A.approveWithdraw(501)), { ok: false, reason: 'forbidden' });
  assert.equal((await A.approveWithdraw('x')).reason, 'invalid');
  // 0078: the settlement the server made comes back
  answer = { data: { action: 'withdraw_approve', result: 'ok', status: 'approved', settlement: { amount: 1200, consumed: 700, cash: 500, carry_out: 0, moves: 1 } }, error: null };
  assert.deepEqual(plain((await A.approveWithdraw(501)).settlement), { amount: 1200, consumed: 700, cash: 500, carry_out: 0, moves: 1 });
});

test('the owner 18 Nov: rejectWithdraw → woo-sync withdraw_reject { id, note } (the note cleaned, required); logged on ok without the note; 401 forbidden', async () => {
  const { A, stub, logs } = load();
  await A.load();
  const calls = []; let answer = { data: { action: 'withdraw_reject', result: 'ok', status: 'cancelled' }, error: null };
  stub.client.functions = { invoke: async (name, opts) => { calls.push([name, opts.body]); return answer; } };
  assert.deepEqual(plain(await A.rejectWithdraw(501, ' ')), { ok: false, reason: 'invalid' });
  assert.equal(calls.length, 0, 'no reason = no call');
  assert.deepEqual(plain(await A.rejectWithdraw(501, '  الحساب <غلط>  ')), { ok: true, result: 'ok', reason: null, status: 'cancelled' });
  assert.deepEqual(plain(calls[0]), ['woo-sync', { action: 'withdraw_reject', id: 501, note: 'الحساب غلط' }]);
  assert.deepEqual(plain(logs.at(-1).slice(0, 2)), ['accounts.withdraw.reject', '#501 · 1200']);
  assert.ok(!JSON.stringify(logs).includes('الحساب'), 'the reason never reaches the log');
  answer = { data: null, error: { context: { status: 401 } } };
  assert.deepEqual(plain(await A.rejectWithdraw(501, 'سبب')), { ok: false, reason: 'forbidden' });
});

test('0078: createWithdraw → woo-sync withdraw_create { vendor_id }; logged on ok only (the request and its amount); 409 refused / no_store; 401 forbidden', async () => {
  const { A, stub, logs } = load();
  await A.load();
  const calls = []; let answer = { data: { action: 'withdraw_create', result: 'ok', id: 701, amount: 25000, status: 'pending' }, error: null };
  stub.client.functions = { invoke: async (name, opts) => { calls.push([name, opts.body]); return answer; } };
  assert.deepEqual(plain(await A.createWithdraw(V1)), { ok: true, result: 'ok', reason: null, id: 701, amount: 25000, balance: null });
  assert.deepEqual(plain(calls[0]), ['woo-sync', { action: 'withdraw_create', vendor_id: V1 }]);
  assert.deepEqual(plain(logs.at(-1).slice(0, 2)), ['accounts.withdraw.create', '#701 · 25000']);
  const n = logs.length;
  answer = { data: { action: 'withdraw_create', result: 'skipped', reason: 'pending_exists', id: 501 }, error: null };
  assert.deepEqual(plain(await A.createWithdraw(V1)), { ok: true, result: 'skipped', reason: 'pending_exists', id: 501, amount: null, balance: null });
  assert.equal(logs.length, n, 'a skip is not logged');
  // the owner 22 Nov: the amount typed goes with the request (two decimals); over the Dokan balance comes back with the balance
  answer = { data: { action: 'withdraw_create', result: 'skipped', reason: 'over_balance', balance: 31998.2 }, error: null };
  assert.deepEqual(plain(await A.createWithdraw(V1, '32000')), { ok: true, result: 'skipped', reason: 'over_balance', id: null, amount: null, balance: 31998.2 });
  assert.deepEqual(plain(calls.at(-1)), ['woo-sync', { action: 'withdraw_create', vendor_id: V1, amount: 32000 }]);
  assert.equal((await A.createWithdraw(V1, '0')).reason, 'invalid');
  assert.equal((await A.createWithdraw(V1, 'abc')).reason, 'invalid');
  answer = { data: null, error: { context: { status: 409, json: async () => ({ action: 'withdraw_create', result: 'refused', reason: 'dokan_rest_withdraw_error', hint: 'limit' }) } } };
  assert.deepEqual(plain(await A.createWithdraw(V1)), { ok: true, result: 'refused', reason: 'dokan_rest_withdraw_error', hint: 'limit' }); // the kind of Dokan's refusal (the owner 16 Nov)
  answer = { data: null, error: { context: { status: 409, json: async () => ({ error: 'no_store' }) } } };
  assert.deepEqual(plain(await A.createWithdraw(V1)), { ok: true, result: 'refused', reason: 'no_store', hint: null });
  answer = { data: null, error: { context: { status: 401 } } };
  assert.deepEqual(plain(await A.createWithdraw(V1)), { ok: false, reason: 'forbidden' });
  assert.equal((await A.createWithdraw('')).reason, 'invalid');
});

test('plan 4.1 decision 12: refreshWithdrawals → woo-sync withdrawals, then load(); one at a time; 502 woo_down', async () => {
  const { A, stub } = load();
  await A.load();
  const calls = []; let answer = { data: { action: 'withdrawals', result: 'ok', counts: {} }, error: null };
  stub.client.functions = { invoke: async (name, opts) => { calls.push([name, opts.body]); return answer; } };
  const first = A.refreshWithdrawals();
  assert.equal(A.refreshing(), true);
  assert.equal((await A.refreshWithdrawals()).reason, 'busy');
  assert.deepEqual(plain(await first), { ok: true, pending: 1, balances: 0, failed: 0 });
  assert.equal(A.refreshing(), false);
  assert.deepEqual(plain(calls), [['woo-sync', { action: 'withdrawals' }]]);
  answer = { data: null, error: { context: { status: 502 } } };
  assert.deepEqual(plain(await A.refreshWithdrawals()), { ok: false, reason: 'woo_down' });
});

test('phase 5.5 decision 13: loadLedger asks woo-sync statement per maker (4 at a time), keeps the answers per range; a retry re-asks; ib:accounts-ledger', async () => {
  const ids = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6'].map((x, i) => 'a0000000-0000-4000-8000-00000000000' + (i + 1));
  let inFlight = 0, most = 0; const fail = new Set([ids[4]]);
  const fn = (opts) => { inFlight += 1; most = Math.max(most, inFlight);
    return new Promise((res) => setTimeout(() => { inFlight -= 1; const id = opts.body.vendor_id;
      res(fail.has(id) ? { data: null, error: { message: 'boom' } } : ok({ action: 'statement', result: id === ids[5] ? 'no_store' : 'ok', rows: [{ type: 'opening_balance', balance: 100, debit: 0, credit: 0 }], done: true })); }, 5)); };
  const { A, stub, events } = load({ responses: { 'fn:woo-sync': fn } });
  const first = A.loadLedger('2026-10-01', '2026-10-31', ids.concat(ids[0], '', null));
  assert.equal(first.total, 6, 'one call per maker, the duplicates and blanks dropped'); assert.equal(first.running, true);
  await new Promise((r) => setTimeout(r, 60));
  assert.ok(most <= 4, 'at most four at a time — ' + most);
  const L = A.ledgerOf('2026-10-01', '2026-10-31');
  assert.deepEqual([L.total, L.settled, L.failed, L.running], [6, 6, 1, false]);
  assert.equal(L.by.get(ids[0]).status, 'ok'); assert.equal(L.by.get(ids[0]).rows[0].balance, 100);
  assert.equal(L.by.get(ids[4]).status, 'error'); assert.equal(L.by.get(ids[5]).noStore, true);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').map((c) => c.args[1].body.action), Array(6).fill('statement'));
  assert.ok(events.filter((e) => e === 'ib:accounts-ledger').length >= 6);
  assert.equal(A.ledgerOf('2026-11-01', '2026-11-30'), null, 'another range is not loaded');
  // the retry asks the failed maker only
  fail.clear(); A.loadLedger('2026-10-01', '2026-10-31', [ids[4]]); await new Promise((r) => setTimeout(r, 30));
  assert.equal(stub.calls.filter((c) => c.op === 'invoke').length, 7); assert.equal(A.ledgerOf('2026-10-01', '2026-10-31').failed, 0);
  A.loadLedger('2026-09-01', '2026-09-30', [ids[0]]); A.clear(); assert.equal(A.ledgerOf('2026-09-01', '2026-09-30'), null, 'the sign-out wipe forgets the statements');
  A.dropLedger('2026-10-01', '2026-10-31'); assert.equal(A.ledgerOf('2026-10-01', '2026-10-31'), null);
});

test('load({ quiet }) (IBLive — 0104): a live re-read stays «ready», brings the new rows, reads the shown period\'s sales again behind the numbers, and a failed read keeps what is shown', async () => {
  const total = (sales) => ok([{ vendor_id: null, grp: 'done', orders: 2, sales, share: 20, is_total: true }]);
  const { A, stub, events } = load({ responses: { 'rpc:accounts_sales': total(100) } });
  await A.load(); A.sales('2026-10-01', '2026-10-31'); await new Promise((r) => setTimeout(r, 0));
  assert.equal(A.sales('2026-10-01', '2026-10-31')[0].sales, 100);
  stub.responses.acc_expenses = ok([EXP, { ...EXP, id: 8 }]); stub.responses['rpc:accounts_sales'] = total(150);
  events.length = 0;
  const p = A.load({ quiet: true });
  assert.equal(A.state(), 'ready', 'no «loading» state on a live re-read'); assert.equal(events.length, 0);
  await p;
  assert.equal(A.state(), 'ready'); assert.equal(A.rows('expenses').length, 2, 'the teammate\'s entry is here');
  assert.equal(A.sales('2026-10-01', '2026-10-31')[0].sales, 100, 'the numbers shown stay until the new ones arrive — never «loading»');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(A.sales('2026-10-01', '2026-10-31')[0].sales, 150);
  stub.responses.acc_expenses = { data: null, error: { code: '500' } };
  await A.load({ quiet: true });
  assert.equal(A.state(), 'ready'); assert.equal(A.rows('expenses').length, 2, 'a failed live read keeps what is shown');
  await A.load(); assert.equal(A.state(), 'error', 'a plain load still says it failed');
});

test('add: the server says the same entry was recorded a moment ago (IBDUP — 0105) → «duplicate» with who and how long ago; nothing kept, nothing logged; dupOk sends it as «دي حركة تانية»', async () => {
  const { A, stub, logs, events } = load();
  await A.load(); logs.length = 0; events.length = 0; stub.calls.length = 0;
  const move = { vendorId: V1, date: '2026-10-22', direction: 'deposit', type: 'أخرى', typeName: 'تصحيح رصيد', amount: 10 };
  stub.responses.acc_vendor_moves = { data: null, error: { code: 'IBDUP', message: 'duplicate: the same entry was recorded a moment ago', details: '{"by": "منى <b>حسن</b>", "minutes": 3}' } };
  assert.deepEqual(plain(await A.add('vendorMoves', move)), { ok: false, reason: 'duplicate', dup: { by: 'منى bحسن/b', minutes: 3 } }, 'the name is text, never markup');
  assert.equal(A.rows('vendorMoves').length, 1, 'the ledger is as it was'); assert.deepEqual(logs, []); assert.deepEqual(events, []);
  assert.equal(stub.calls.find((c) => c.op === 'insert').args[0].dup_ok, undefined, 'a first save never claims it is a second entry');
  // details that are not what the server sends: still «duplicate», with nothing to show
  stub.responses.acc_vendor_moves = { data: null, error: { code: 'IBDUP', message: 'x', details: 'not json' } };
  assert.deepEqual(plain(await A.add('vendorMoves', move)), { ok: false, reason: 'duplicate', dup: { by: '', minutes: 0 } });
  // «سجّلها برضه»
  stub.calls.length = 0; stub.responses.acc_vendor_moves = ok([{ ...MOVE, id: 99, direction: 'deposit', kind: 'أخرى', kind_name: 'تصحيح رصيد', amount: 10 }]);
  const r = await A.add('vendorMoves', move, { dupOk: true });
  assert.equal(r.ok, true); assert.equal(stub.calls.find((c) => c.op === 'insert').args[0].dup_ok, true);
  assert.equal(A.rows('vendorMoves').length, 2);
});

test('0143: the account of an expense / a maker move and the account move\'s beneficiary → columns; the link comes back read-only', () => {
  const { A } = load();
  assert.equal(A.toColumns('expenses', { category: 'المصروفات', date: '2026-11-19', direction: 'withdraw', amount: 10, account: 'أوبريشن' }).account, 'أوبريشن');
  assert.deepEqual(plain(A.toColumns('accountMoves', { account: 'حساب البنك', date: '2026-11-19', direction: 'withdraw', amount: 5, benKind: 'account', beneficiary: 'أوبريشن' })),
    { account: 'حساب البنك', on_date: '2026-11-19', direction: 'withdraw', amount: 5, note: null, beneficiary_kind: 'account', beneficiary: 'أوبريشن', vendor_id: null, member_id: null });
  const m = A.toAccountMove({ id: 4, account: 'حساب البنك', on_date: '2026-11-19', direction: 'withdraw', amount: '300', beneficiary_kind: 'other', beneficiary: 'مكتبة', expense_id: 9 });
  assert.deepEqual([m.benKind, m.beneficiary, m.expenseId, m.vendorMoveId, m.linked], ['other', 'مكتبة', 9, null, true]);
  assert.equal(A.toAccountMove({ id: 5, account: 'حساب البنك', on_date: '2026-11-19', direction: 'withdraw', amount: 1, withdraw_id: 77 }).linked, false, 'a request\'s transfer is not a linked child');
});

test('the meeting of 23 Nov [#29]: the platforms\' daily spend (acc_ad_spend) joins the expenses as «الإعلانات» rows the system shows by itself — never edited or voided; none when refused', async () => {
  const { A } = load({ responses: { 'rpc:acc_ad_spend': ok([{ day: '2026-11-01', platform: 'meta', spend: '1250.5' }, { day: '2026-11-02', platform: 'nope', spend: 9 }, { day: '2026-11-03', platform: 'meta', spend: 0 }]) } });
  await A.load();
  const ads = A.rows('expenses').filter((e) => e.auto);
  assert.deepEqual(plain(ads.map((e) => [e.id, e.date, e.category, e.amount, e.direction, e.beneficiaryName])), [['ads:meta:2026-11-01', '2026-11-01', 'الإعلانات', 1250.5, 'withdraw', 'Meta Ads']]);
  assert.deepEqual(plain(await A.update('expenses', 'ads:meta:2026-11-01', { date: '2026-11-01', category: 'الإعلانات', amount: 1 })), { ok: false, reason: 'forbidden' });
  assert.deepEqual(plain(await A.remove('expenses', 'ads:meta:2026-11-01')), { ok: false, reason: 'forbidden' });
  const refused = load({ responses: { 'rpc:acc_ad_spend': { data: null, error: { code: '42501', message: 'forbidden' } } } });
  await refused.A.load();
  assert.equal(refused.A.rows('expenses').filter((e) => e.auto).length, 0);
  assert.equal(refused.A.state(), 'ready');
});
