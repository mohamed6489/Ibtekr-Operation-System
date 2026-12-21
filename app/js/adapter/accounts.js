// Accounts (phase 4): the team's three ledgers (acc_expenses, acc_vendor_moves, acc_account_moves — 0019), the read-only Dokan
// mirrors (dokan_balances, dokan_withdrawals — written by woo-sync part `accounts`), the sales of our own orders (rpc
// accounts_sales) and the maker's Dokan statement on demand (woo-sync action `statement`, never stored).
// The ledgers are handed to block 28 in the prototype's shapes (toExpense / toVendorMove / toAccountMove, pure):
//   expenses     { id, date, direction, category, beneficiaryName, beneficiaryIsOther, amount, note, subName, subIsOther,
//                  subEnds, subAlerts, subNote, createdBy (a name), createdById }
//   vendorMoves  { id, date, direction, type, typeName, vendor (the maker's name), vendorId, amount, note, createdBy, createdById }
//   accountMoves { id, date, direction, account, amount, note, benKind, beneficiary, vendorId, memberId, expenseId, vendorMoveId, pairId, withdrawId, linked, createdBy, createdById }
// Voided rows are not handed out (the server keeps them). load() runs with the sign-in (IBDirectory.load) and after every
// write the server took; state() is 'idle' | 'loading' | 'ready' | 'error'; every change dispatches ib:accounts.
// Writes: add(kind, value) inserts (created_by is the server's: auth.uid()), update(kind, id, value) sends the changed columns,
// remove(kind, id) is the void of decision 2 (voided_at; the guard stamps it) — each returns a Promise of { ok, rec?, reason }
// and never throws; reason 'forbidden' (42501), 'invalid' (22xxx / 23xxx), 'network'. Every write the server took is logged
// through IBActivity.log as accounts.<kind>[.edit|.void] with the kind, the amount and the date only (no beneficiary, no note;
// no amount for «المرتبات» — activity_log is readable with settings.view, wider than the payroll's accounts.view = F).
// can(): { view, add, approve } from IBDirectory.perm; canEdit(rec) = own row with add F, or approve F.
// sales(from, to): the cached rows of accounts_sales for that range, or null while they load (one request per range; the answer
// dispatches ib:accounts) — 0193 (Safwat 1 Dec [#9, #10]): the groups completed · refunded · cancelled · failed (moved to that
// status inside the range), in_progress · on_hold (now, whatever the range) and placed (the orders placed in it).
// salesOrders(from, to, group): the orders of one of those groups for the table «أوردرات الفترة» (accounts_sales_orders), cached
// the same way; salesOrdersFailed(from, to, group). statement(vendorId, from, to): a Promise of { ok, rows, reason }.
// Phase 4.1 (0020): the expense carries details / staffKind / reason (and platform = the beneficiary of an ad, source = the
// beneficiary of a deposit, in the prototype's shape); lists(key) = the names added to the subscriptions ('subs') or ad
// platforms ('ads') list (acc_list_items) and addListItem(key, name) adds one (optimistic; a duplicate is fine);
// approveWithdraw(id) asks woo-sync (withdraw_approve) to approve a pending Dokan request → { ok, result, reason, status };
// rejectWithdraw(id, note) cancels one on Dokan (withdraw_reject, the owner 18 Nov) → { ok, result, reason, status }
// (result 'ok' | 'skipped' with reason push_disabled / stale / not_pending; ok:false with 'forbidden' | 'network'), logged as
// accounts.withdraw.approve (the request and its amount), then load() reads the mirrors again. refreshWithdrawals() (plan
// decision 12, «تحديث من Dokan») asks woo-sync (withdrawals) for the requests now → { ok, pending, reason } after load();
// refreshing() is true meanwhile (one request at a time).
// Phase 5.5 decision 13 («كشف بالفترة»): loadLedger(from, to, ids) asks woo-sync `statement` for each maker id (the page passes
// the makers with a store), LEDGER_PAR at a time; ledgerOf(from, to) = { from, to, by: Map id → { status 'pending' | 'ok' |
// 'error', rows, noStore, done }, total, settled, failed, running } or null — kept for this session per range (read-only on
// Dokan and never stored); a new loadLedger for the same range re-asks the ids it is given (a retry) and dropLedger forgets a
// range («تحديث من Dokan»). Every answer dispatches ib:accounts-ledger.
// 0078 (the owner, 11 Nov — the settlement): a maker move carries settledBy (the Dokan request that settled it) / settledAt, and
// a settled one is final (the server refuses its edit / void: 'forbidden'); settlements() = acc_vendor_settlements { id,
// withdrawId, vendorId, amount, movesNet, carryIn, consumed, carryOut, cash, moves, source, approvedBy, settledOn } (the
// server's, read with accounts.view); carryOf() = { vendorId: the latest settlement's carryOut }. approveWithdraw(id) also returns
// the settlement the server made ({ amount, consumed, cash, carry_out, moves } or null). createWithdraw(vendorId) asks woo-sync
// (withdraw_create) to file a request on Dokan for the maker's whole Dokan balance, pending until it is approved → { ok, result
// 'ok' | 'skipped' | 'refused', reason (pending_exists / push_disabled / no_balance / no_store / Dokan's code), id, amount },
// logged as accounts.withdraw.create (the request and its amount), then load().
(function () {
  'use strict';
  const KINDS = {
    expenses: { table: 'acc_expenses', cols: 'id, on_date, direction, category, beneficiary, beneficiary_other, amount, note, sub_name, sub_is_other, sub_ends, sub_alerts, sub_note, sub_usd, sub_plan, details, staff_kind, reason, account, created_by, created_at', log: 'accounts.expense' },
    vendorMoves: { table: 'acc_vendor_moves', cols: 'id, vendor_id, on_date, direction, kind, kind_name, amount, note, account, created_by, created_at, settled_by, settled_at', log: 'accounts.vendor_move' },
    accountMoves: { table: 'acc_account_moves', cols: 'id, account, on_date, direction, amount, note, beneficiary_kind, beneficiary, vendor_id, member_id, expense_id, vendor_move_id, pair_id, withdraw_id, created_by, created_at', log: 'accounts.account_move' },
  };
  const SUBS = 'الاشتراكات', ADS = 'الإعلانات', PAY = 'المرتبات';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? 0 : Number(v));
  const numOrNull = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const day = (v) => (typeof v === 'string' ? v.slice(0, 10) : '');

  let st = 'idle';
  const data = { expenses: [], recovered: [], vendorMoves: [], accountMoves: [], balances: [], withdrawals: [], lists: [], settlements: [], subs: [], collections: [] };
  const salesCache = new Map(); // 'from|to' → rows | 'loading' | 'error'
  const ordersCache = new Map(); // 'from|to|group' → the orders of that sales group | 'loading' | 'error' (0193)
  const emit = (detail) => quiet(() => document.dispatchEvent(new CustomEvent('ib:accounts', { detail: detail || {} })));

  // ---------- who: profile uuid → name, maker uuid ↔ name ----------
  function nameOf(uid) {
    const K = window.IBKit; const m = K && K.store && (K.store.members || []).find((x) => x.uid === uid);
    return m ? m.name : '—';
  }
  function vendorName(id) { const V = window.IBVendors; const v = V && V.store && V.store.get ? quiet(() => V.store.get(id)) : null; return v ? v.name : '—'; }
  function vendorIdOf(name) { const V = window.IBVendors; const v = V && V.store ? quiet(() => V.store.findByName(name)) : null; return v ? v.id : null; }

  // ---------- rows → the prototype's shapes (pure but for the two name lookups) ----------
  const toExpense = (r) => ({ id: r.id, date: day(r.on_date), direction: r.direction, category: r.category, beneficiaryName: r.beneficiary || '', beneficiaryIsOther: !!r.beneficiary_other,
    amount: num(r.amount), note: r.note || '', subName: r.sub_name || '', subIsOther: !!r.sub_is_other, subEnds: r.sub_ends ? day(r.sub_ends) : '', subAlerts: Array.isArray(r.sub_alerts) ? r.sub_alerts.slice() : [],
    subNote: r.sub_note || '', subUsd: r.sub_usd == null ? null : num(r.sub_usd), subPlan: r.sub_plan || '', details: r.details || '', staffKind: r.staff_kind || '', reason: r.reason || '', account: r.account || '',
    platform: r.category === ADS && r.direction !== 'deposit' ? r.beneficiary || '' : '', source: r.direction === 'deposit' ? r.beneficiary || '' : '',
    createdById: r.created_by || null, createdBy: nameOf(r.created_by), createdAt: r.created_at || '', recoveredAt: r.recovered_at || '' });
  const toVendorMove = (r) => ({ id: r.id, date: day(r.on_date), direction: r.direction, type: r.kind, typeName: r.kind === 'أخرى' ? (r.kind_name || '') : r.kind, vendorId: r.vendor_id, vendor: vendorName(r.vendor_id),
    amount: num(r.amount), note: r.note || '', account: r.account || '', createdById: r.created_by || null, createdBy: nameOf(r.created_by), createdAt: r.created_at || '',
    settledBy: r.settled_by == null ? null : Number(r.settled_by), settledAt: r.settled_at || '' });
  const toSettlement = (r) => ({ id: Number(r.id), withdrawId: Number(r.withdraw_id), vendorId: r.vendor_id, amount: num(r.amount), movesNet: num(r.moves_net), carryIn: num(r.carry_in),
    consumed: num(r.consumed), carryOut: num(r.carry_out), cash: num(r.cash), moves: Number(r.moves) || 0, source: r.source, approvedBy: r.approved_by || null, settledOn: day(r.settled_on), createdAt: r.created_at || '' });
  // 0143: the beneficiary (benKind vendor | member | account | other) and the link — expenseId / vendorMoveId (linked: edited and voided
  // from its source), pairId (a transfer's other side), withdrawId (an approved Dokan request's transfer)
  const toAccountMove = (r) => ({ id: r.id, date: day(r.on_date), direction: r.direction, account: r.account, amount: num(r.amount), note: r.note || '',
    benKind: r.beneficiary_kind || '', beneficiary: r.beneficiary || '', vendorId: r.vendor_id || null, memberId: r.member_id || null,
    expenseId: r.expense_id == null ? null : Number(r.expense_id), vendorMoveId: r.vendor_move_id == null ? null : Number(r.vendor_move_id),
    pairId: r.pair_id == null ? null : Number(r.pair_id), withdrawId: r.withdraw_id == null ? null : Number(r.withdraw_id),
    linked: r.expense_id != null || r.vendor_move_id != null,
    createdById: r.created_by || null, createdBy: nameOf(r.created_by), createdAt: r.created_at || '' });
  const TO = { expenses: toExpense, vendorMoves: toVendorMove, accountMoves: toAccountMove };
  // the meeting of 23 Nov [#29]: a platform's spend of a day → a «الإعلانات» expense the system shows by itself (id «ads:<platform>:<day>»,
  // auto = the platform): never edited, voided or exported back — update / remove refuse it
  const AD_NAMES = { meta: 'Meta Ads', tiktok: 'TikTok Ads', google: 'Google Ads' };
  const toAdSpend = (r) => { const d = day(r && r.day); const a = num(r && r.spend); const p = String((r && r.platform) || ''); if (!d || !(a > 0) || !AD_NAMES[p]) return null;
    return { id: 'ads:' + p + ':' + d, auto: p, date: d, direction: 'withdraw', category: ADS, beneficiaryName: AD_NAMES[p], beneficiaryIsOther: true, amount: a, note: '', subName: '', subIsOther: false, subEnds: '', subAlerts: [], subNote: '', subUsd: null, subPlan: '',
      details: 'صرف ' + AD_NAMES[p] + ' — تلقائي', staffKind: '', reason: '', account: '', platform: AD_NAMES[p], source: '', createdById: null, createdBy: 'تلقائي من ' + AD_NAMES[p], createdAt: d }; };
  const isAuto = (id) => typeof id === 'string' && id.indexOf('ads:') === 0;

  // the prototype's value (D.validate* .value) → the table's columns
  function toColumns(kind, v) {
    if (kind === 'expenses') {
      const dep = v.direction === 'deposit'; const sub = v.category === SUBS && !dep;
      return { on_date: v.date, direction: v.direction || 'withdraw', category: v.category, beneficiary: v.beneficiaryName || null, beneficiary_other: !!v.beneficiaryIsOther, amount: v.amount,
        note: v.note || null, sub_name: sub ? v.subName || null : null, sub_is_other: false, sub_ends: sub ? v.subEnds || null : null,
        sub_alerts: sub ? (v.subAlerts || []).slice() : [], sub_note: sub ? v.subNote || null : null,
        // 0209: the payment's own price in dollars and plan (what this renewal was — a later change never rewrites it)
        sub_usd: sub && v.subUsd != null && v.subUsd !== '' && Number.isFinite(Number(v.subUsd)) ? Number(v.subUsd) : null, sub_plan: sub ? v.subPlan || null : null,
        details: !dep && v.details ? v.details : null, staff_kind: !dep && v.category === PAY && v.beneficiaryIsOther && v.staffKind ? v.staffKind : null, reason: dep ? v.reason || null : null,
        account: v.account || null };
    }
    if (kind === 'vendorMoves') return { vendor_id: v.vendorId || vendorIdOf(v.vendor), on_date: v.date, direction: v.direction, kind: v.type, kind_name: v.type === 'أخرى' ? v.typeName || null : null, amount: v.amount, note: v.note || null, account: v.account || null };
    const row = { account: v.account, on_date: v.date, direction: v.direction, amount: v.amount, note: v.note || null };
    if (v.benKind) {
      row.beneficiary_kind = v.benKind; row.beneficiary = v.beneficiary || null;
      row.vendor_id = v.benKind === 'vendor' ? v.vendorId || vendorIdOf(v.beneficiary) : null;
      row.member_id = v.benKind === 'member' ? v.memberId || null : null;
    }
    return row;
  }

  // opts.quiet (IBLive — 0104): a live re-read of what is already shown — no «loading» state, a failed read keeps it, and the
  // periods' sales are read again behind what is shown instead of being dropped
  async function load(opts) {
    const cl = c(); if (!cl) return;
    if (perm('accounts.view') === 'N') { st = 'ready'; emit(); return; }
    const soft = !!(opts && opts.quiet) && st === 'ready';
    if (!soft) { st = 'loading'; emit(); }
    try {
      const reads = Object.entries(KINDS).map(([kind, k]) => { const q = (cols) => cl.from(k.table).select(cols).is('voided_at', null).order('on_date', { ascending: false }).range(0, 9999);
        // 0250 (Safwat 13 Dec): `recovered_at` — an expense that came back from a maker («مصاريف مستردة»); before the migration the
        // column is unknown (42703) and the read goes again without it
        return kind !== 'expenses' ? q(k.cols) : q(k.cols + ', recovered_at').then((r) => (r.error && (r.error.code === '42703' || /recovered_at/.test(String(r.error.message || ''))) ? q(k.cols) : r)); });
      reads.push(cl.from('dokan_balances').select('vendor_id, woo_vendor_id, balance, earning, sales, orders, synced_at'));
      // the meeting of 23 Nov [#19]: `internal` (0152) = a request the system itself made; before the migration the column is unknown (42703)
      // and the read goes again without it
      const wdCols = 'id, woo_vendor_id, vendor_id, amount, charge, receivable, status, method, requested_at, synced_at';
      reads.push(cl.from('dokan_withdrawals').select(wdCols + ', internal').order('id', { ascending: false }).range(0, 9999)
        .then((r) => (r.error && (r.error.code === '42703' || /internal/.test(String(r.error.message || ''))) ? cl.from('dokan_withdrawals').select(wdCols).order('id', { ascending: false }).range(0, 9999) : r)));
      reads.push(cl.from('acc_list_items').select('list, name').order('id').range(0, 999));
      reads.push(cl.from('acc_vendor_settlements').select('id, withdraw_id, vendor_id, amount, moves_net, carry_in, consumed, carry_out, cash, moves, source, approved_by, settled_on, created_at').order('id').range(0, 9999));
      // the meeting of 23 Nov [#29]: the ads' daily spend (0153 acc_ad_spend — the last 400 days); before the migration, or refused, none
      const adFrom = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10); const adTo = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
      let adRead = Promise.resolve([]); try { if (cl.rpc) adRead = Promise.resolve(cl.rpc('acc_ad_spend', { p_from: adFrom, p_to: adTo })).then((r) => (r && !r.error && Array.isArray(r.data) ? r.data : []), () => []); } catch (e) { adRead = Promise.resolve([]); }
      // 0203 (Safwat 2 Dec): each subscription's own state (stopped / held / deleted / cycle); before the migration none (all active)
      const subRead = Promise.resolve(cl.from('acc_subscriptions').select('name_key, status, hold_until, cycle, deleted_at, price_usd, plan, kind, name, ends, prior_usd, note').range(0, 999)).then((r) => (r && !r.error && Array.isArray(r.data) ? r.data : null), () => null);
      // 0278 (Safwat 21 Dec — «تحصيل خارجي»): each collection with the maker's earning and Ibtekr's share; before the migration none
      const colRead = Promise.resolve(cl.rpc ? cl.rpc('maker_collections') : null).then((r) => (r && !r.error && Array.isArray(r.data) ? r.data : null), () => null);
      const res = await Promise.all(reads); const ads = await adRead; const subRows = await subRead; const cols = await colRead;
      const bad = res.find((r) => r.error); if (bad) throw bad.error;
      Object.keys(KINDS).forEach((kind, i) => { data[kind] = (res[i].data || []).map(TO[kind]); });
      // 0250: a recovered expense leaves the expenses (every total) and shows in «مصاريف مستردة» as «مسترد»
      data.recovered = data.expenses.filter((e) => e.recoveredAt); data.expenses = data.expenses.filter((e) => !e.recoveredAt);
      data.expenses = data.expenses.concat(ads.map(toAdSpend).filter(Boolean));
      data.balances = (res[3].data || []).map((r) => ({ vendorId: r.vendor_id, store: r.woo_vendor_id, balance: numOrNull(r.balance), earning: numOrNull(r.earning), sales: numOrNull(r.sales), orders: r.orders, syncedAt: r.synced_at }));
      data.lists = (res[5].data || []).map((r) => ({ list: r.list, name: r.name }));
      data.withdrawals = (res[4].data || []).map((r) => ({ id: r.id, store: r.woo_vendor_id, vendorId: r.vendor_id, amount: num(r.amount), charge: num(r.charge), receivable: num(r.receivable), status: r.status, method: r.method || '', internal: r.internal === true, at: r.requested_at || '', syncedAt: r.synced_at }));
      data.settlements = (res[6].data || []).map(toSettlement);
      if (subRows) data.subs = subRows.map(toSub);
      data.collections = (cols || []).map((r) => ({ moveId: Number(r.move_id), vendorId: r.vendor_id, orderId: r.order_id == null ? null : Number(r.order_id), date: r.on_date || '', amount: num(r.amount),
        earning: numOrNull(r.earning), share: numOrNull(r.share), settled: r.settled === true, estimated: r.estimated !== false }));
      if (soft) refreshSales(); else { salesCache.clear(); ordersCache.clear(); }
      st = 'ready';
    } catch (e) { if (soft) return; st = 'error'; }
    emit();
  }

  const perm = (key) => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm(key) : 'N');
  const can = () => ({ view: perm('accounts.view'), add: perm('accounts.add') === 'F', approve: perm('accounts.approve') === 'F' });
  const myUid = () => { const s = window.IBAuth && window.IBAuth.session && window.IBAuth.session(); return (s && s.user && s.user.id) || null; };
  const canEdit = (rec) => !!rec && (can().approve || (can().add && rec.createdById && rec.createdById === myUid()));
  const reasonOf = (err) => { const code = String((err && err.code) || ''); return code === '42501' ? 'forbidden' : /^2[23]/.test(code) ? 'invalid' : 'network'; };
  function logged(kind, suffix, v) {
    const L = window.IBActivity; if (!L || !L.log) return;
    // «المرتبات» without its amount: activity_log is read with settings.view, wider than accounts.view = F (security review)
    const detail = [v.category || v.type || v.account || '', v.direction === 'deposit' ? 'إيداع' : 'سحب', v.category === 'المرتبات' ? null : v.amount, v.date].filter((x) => x !== '' && x != null).join(' · ');
    quiet(() => L.log(KINDS[kind].log + suffix, detail, { entity: KINDS[kind].table, entity_id: v.id }));
  }

  // 0105 (the owner 15 Nov: «انا عملت ايداع لفيندور و ف نفس الوقت عضو تاني عمل ايداع تاني … اتسجل للفيندور ده 20»): the server
  // refuses an entry the same as one recorded in the last 10 minutes (IBDUP) and says who recorded it and how long ago →
  // { ok: false, reason: 'duplicate', dup: { by, minutes } }; the page asks, and opts.dupOk sends it as «دي حركة تانية» (dup_ok).
  function dupOf(error) {
    let d = null; try { d = JSON.parse(String((error && error.details) || '')); } catch (e) { d = null; }
    const by = d && typeof d.by === 'string' ? d.by.replace(/[<>]/g, '').slice(0, 80) : ''; const m = d ? Number(d.minutes) : NaN;
    return { by, minutes: Number.isFinite(m) && m >= 0 ? Math.floor(m) : 0 };
  }
  // 0143: the server made / changed / voided a linked account move (an expense or a maker move with an account, a transfer's
  // other side) — the ledgers are read again behind what is shown
  function relinked(kind, value, was) {
    const v = value || {}; const w = was || {};
    if (kind === 'accountMoves' ? (v.benKind === 'account' || w.pairId || v.pairId) : (v.account || w.account)) load({ quiet: true });
  }
  async function add(kind, value, opts) {
    const cl = c(); if (!cl || !KINDS[kind]) return { ok: false, reason: 'network' };
    try {
      const row = toColumns(kind, value); if (opts && opts.dupOk) row.dup_ok = true;
      const { data: rows, error } = await cl.from(KINDS[kind].table).insert(row).select(KINDS[kind].cols);
      if (error && error.code === 'IBDUP') return { ok: false, reason: 'duplicate', dup: dupOf(error) };
      if (error) return { ok: false, reason: reasonOf(error) };
      const rec = TO[kind]((rows || [])[0] || {});
      data[kind] = [rec, ...data[kind]]; logged(kind, '', { ...value, id: rec.id }); emit({ kind, id: rec.id });
      relinked(kind, value);
      return { ok: true, rec };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function update(kind, id, value) {
    const cl = c(); if (!cl || !KINDS[kind]) return { ok: false, reason: 'network' };
    if (isAuto(id)) return { ok: false, reason: 'forbidden' }; // [#29]: the platforms' spend is read, not edited
    try {
      const { data: rows, error } = await cl.from(KINDS[kind].table).update(toColumns(kind, value)).eq('id', id).select(KINDS[kind].cols);
      if (error) return { ok: false, reason: reasonOf(error) };
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const rec = TO[kind](rows[0]);
      const was = data[kind].find((r) => r.id === id);
      data[kind] = data[kind].map((r) => (r.id === id ? rec : r)); logged(kind, '.edit', { ...value, id }); emit({ kind, id });
      relinked(kind, value, was);
      return { ok: true, rec };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function remove(kind, id) {
    const cl = c(); if (!cl || !KINDS[kind]) return { ok: false, reason: 'network' };
    if (isAuto(id)) return { ok: false, reason: 'forbidden' };
    const old = data[kind].find((r) => r.id === id);
    try {
      const { data: rows, error } = await cl.from(KINDS[kind].table).update({ voided_at: new Date().toISOString() }).eq('id', id).select('id');
      if (error) return { ok: false, reason: reasonOf(error) };
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      data[kind] = data[kind].filter((r) => r.id !== id); if (old) logged(kind, '.void', old); emit({ kind, id });
      relinked(kind, old || {});
      return { ok: true, rec: old };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  function sales(from, to) {
    const key = from + '|' + to; const hit = salesCache.get(key);
    if (Array.isArray(hit)) return hit;
    if (hit === 'loading' || hit === 'error') return null;
    const cl = c(); if (!cl || perm('accounts.view') === 'N') return null;
    salesCache.set(key, 'loading');
    Promise.resolve(cl.rpc('accounts_sales', { p_from: from, p_to: to })).then(({ data: rows, error }) => {
      salesCache.set(key, error ? 'error' : (rows || []).map((r) => ({ vendorId: r.vendor_id, group: r.grp, orders: Number(r.orders) || 0, sales: num(r.sales), share: num(r.share), isTotal: !!r.is_total })));
      emit({ sales: key });
    }, () => { salesCache.set(key, 'error'); emit({ sales: key }); });
    return null;
  }
  const salesFailed = (from, to) => salesCache.get(from + '|' + to) === 'error';
  // the orders of one sales group (0193 — accounts_sales_orders; Safwat 1 Dec [#11]): placed (default) | completed | refunded |
  // cancelled | failed | on_hold | in_progress, by the same definitions as accounts_sales. The cached rows for that range and
  // group, or null while they load (one request per range and group; ib:accounts when they land). No phone, no address; the
  // customer's name only when the member may see the orders.
  const SALES_ORDER_GROUPS = ['placed', 'completed', 'refunded', 'cancelled', 'failed', 'on_hold', 'in_progress'];
  const ordersKey = (from, to, group) => from + '|' + to + '|' + (SALES_ORDER_GROUPS.includes(group) ? group : 'placed');
  const toSalesOrder = (r) => ({ id: String(r.id), number: String(r.number || r.id), placed: r.placed || '', changed: r.changed || '', src: r.src || '', customer: r.customer || '', makers: Array.isArray(r.makers) ? r.makers.filter(Boolean).map(String) : [],
    status: r.status || '', custom: r.custom || '', back: !!r.back, deleted: !!r.deleted, payment: r.payment || '', total: num(r.total), shipping: num(r.shipping), discount: num(r.discount), coupons: Array.isArray(r.coupons) ? r.coupons.filter(Boolean).map(String) : [],
    sales: num(r.sales), share: num(r.share), makersShare: num(r.makers_share) });
  const readSalesOrders = (cl, key) => { const [from, to, group] = key.split('|'); return Promise.resolve(cl.rpc('accounts_sales_orders', { p_from: from, p_to: to, p_group: group })); };
  function salesOrders(from, to, group) {
    const key = ordersKey(from, to, group); const hit = ordersCache.get(key);
    if (Array.isArray(hit)) return hit;
    if (hit === 'loading' || hit === 'error') return null;
    const cl = c(); if (!cl || perm('accounts.view') === 'N') return null;
    ordersCache.set(key, 'loading');
    readSalesOrders(cl, key).then(({ data: rows, error }) => {
      ordersCache.set(key, error || !Array.isArray(rows) ? 'error' : rows.map(toSalesOrder));
      emit({ salesOrders: key });
    }, () => { ordersCache.set(key, 'error'); emit({ salesOrders: key }); });
    return null;
  }
  const salesOrdersFailed = (from, to, group) => ordersCache.get(ordersKey(from, to, group)) === 'error';
  // the periods already shown, read again behind the numbers on the screen (IBLive: an order changed) — the last three asked for;
  // the older ones are dropped and read when a screen asks again. A failed read keeps the numbers that are there.
  function refreshSales() {
    const cl = c(); if (!cl || perm('accounts.view') === 'N') return;
    const keys = Array.from(salesCache.keys()).filter((k) => Array.isArray(salesCache.get(k)));
    keys.slice(0, -3).forEach((k) => salesCache.delete(k));
    keys.slice(-3).forEach((key) => {
      const [from, to] = key.split('|');
      Promise.resolve(cl.rpc('accounts_sales', { p_from: from, p_to: to })).then(({ data: rows, error }) => {
        if (error || !Array.isArray(salesCache.get(key))) return;
        salesCache.set(key, (rows || []).map((r) => ({ vendorId: r.vendor_id, group: r.grp, orders: Number(r.orders) || 0, sales: num(r.sales), share: num(r.share), isTotal: !!r.is_total })));
        emit({ sales: key });
      }, () => {});
    });
    // the orders' lists shown follow the same way (the last three asked for)
    const lists = Array.from(ordersCache.keys()).filter((k) => Array.isArray(ordersCache.get(k)));
    lists.slice(0, -3).forEach((k) => ordersCache.delete(k));
    lists.slice(-3).forEach((key) => {
      readSalesOrders(cl, key).then(({ data: rows, error }) => {
        if (error || !Array.isArray(rows) || !Array.isArray(ordersCache.get(key))) return;
        ordersCache.set(key, rows.map(toSalesOrder)); emit({ salesOrders: key });
      }, () => {});
    });
  }

  async function statement(vendorId, from, to) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network', rows: [] };
    try {
      const { data: body, error } = await cl.functions.invoke('woo-sync', { body: { action: 'statement', vendor_id: vendorId, from, to } });
      if (error || !body) return { ok: false, reason: 'network', rows: [] };
      return { ok: true, rows: Array.isArray(body.rows) ? body.rows : [], noStore: body.result === 'no_store', done: body.done !== false };
    } catch (e) { return { ok: false, reason: 'network', rows: [] }; }
  }

  // ---------- phase 5.5 decision 13: the makers' Dokan statements for a period («كشف بالفترة») ----------
  const LEDGER_PAR = 4; const ledgers = new Map();
  function ledgerOf(from, to) {
    const L = ledgers.get(from + '|' + to); if (!L) return null;
    const all = [...L.by.values()]; const settled = all.filter((x) => x.status !== 'pending').length;
    return { from, to, by: L.by, total: all.length, settled, failed: all.filter((x) => x.status === 'error').length, running: settled < all.length };
  }
  function loadLedger(from, to, ids) {
    const key = from + '|' + to; let L = ledgers.get(key); if (!L) { L = { by: new Map() }; ledgers.set(key, L); }
    const queue = [...new Set((ids || []).filter((id) => typeof id === 'string' && id))];
    queue.forEach((id) => L.by.set(id, { status: 'pending' }));
    const emit = () => quiet(() => document.dispatchEvent(new CustomEvent('ib:accounts-ledger', { detail: { from, to } })));
    let active = 0;
    const next = () => {
      while (active < LEDGER_PAR && queue.length) {
        const id = queue.shift(); active += 1;
        statement(id, from, to).then((r) => {
          L.by.set(id, r.ok ? { status: 'ok', rows: r.rows, noStore: !!r.noStore, done: r.done !== false } : { status: 'error', reason: r.reason || 'network' });
        }).catch(() => { L.by.set(id, { status: 'error', reason: 'network' }); }).then(() => { active -= 1; emit(); next(); });
      }
    };
    next(); emit();
    return ledgerOf(from, to);
  }
  const dropLedger = (from, to) => { ledgers.delete(from + '|' + to); };

  // ---------- 0203 (Safwat 2 Dec): a subscription's own state — stop, hold until a day, delete, the renewal cycle ----------
  // the rows: { key (the name lower, trimmed), status: active | paused | hold, hold_until, cycle, deleted_at } — no row = active.
  // subsSet(names, patch) — patch { status?, hold_until?, cycle?, deleted?, price_usd?, plan?, kind?, prior_usd?, ends?, note? (0209) } on each name (accounts.add F — acc_subs_set); the page sees
  // it at once and a refusal puts it back. subsRename(from, to) moves a renamed subscription's row. → { ok, n } | { ok: false, reason }
  // 0209: and the terms of its next renewal — price_usd (dollars), plan, kind (null = not set: the page falls back on the latest payment)
  const toSub = (r) => ({ key: String(r.name_key || ''), status: r.status || 'active', hold_until: r.hold_until ? day(r.hold_until) : null, cycle: r.cycle || null, deleted_at: r.deleted_at || null,
    price_usd: r.price_usd == null ? null : num(r.price_usd), plan: r.plan || null, kind: r.kind || null,
    // and a subscription with no payment here: its shown name, its renewal day; the dollars paid before the system; the member's note
    name: r.name || null, ends: r.ends ? day(r.ends) : null, prior_usd: r.prior_usd == null ? null : num(r.prior_usd), note: r.note || null });
  const subKey = (n) => String(n == null ? '' : n).trim().toLowerCase();
  const subOf = (name) => data.subs.find((r) => r.key === subKey(name)) || null;
  async function subsSet(names, patch) {
    const cl = c(); const keys = [...new Set((Array.isArray(names) ? names : [names]).map(subKey).filter((k) => k && k.length <= 80))].slice(0, 200);
    if (!cl || !keys.length || !patch || typeof patch !== 'object') return { ok: false, reason: 'invalid' };
    if (!can().add) return { ok: false, reason: 'forbidden' };
    const was = data.subs.map((r) => ({ ...r }));
    const next = (r) => {
      const o = { ...r };
      if (patch.status) { o.status = patch.status; o.hold_until = patch.status === 'hold' ? patch.hold_until || null : null; }
      if ('cycle' in patch) o.cycle = patch.cycle || null;
      if ('deleted' in patch) o.deleted_at = patch.deleted ? o.deleted_at || new Date().toISOString() : null;
      if ('price_usd' in patch) o.price_usd = patch.price_usd == null ? null : Number(patch.price_usd);
      if ('plan' in patch) o.plan = patch.plan || null;
      if ('kind' in patch) o.kind = patch.kind || null;
      if ('prior_usd' in patch) o.prior_usd = patch.prior_usd == null ? null : Number(patch.prior_usd);
      if ('ends' in patch) o.ends = patch.ends || null;
      if ('note' in patch) o.note = patch.note || null;
      return o;
    };
    keys.forEach((k) => { const i = data.subs.findIndex((r) => r.key === k); if (i >= 0) data.subs[i] = next(data.subs[i]); else data.subs.push(next({ key: k, name: (Array.isArray(names) ? names : [names]).map((n) => String(n == null ? '' : n).replace(/\s+/g, ' ').trim()).find((n) => n.toLowerCase() === k) || null, status: 'active', hold_until: null, cycle: null, deleted_at: null, price_usd: null, plan: null, kind: null, ends: null, prior_usd: null, note: null })); });
    emit({ subs: keys });
    try {
      const { data: n, error } = await cl.rpc('acc_subs_set', { p_names: keys, p_patch: patch });
      if (error) { data.subs = was; emit({ subs: keys }); const code = String(error.code || ''); return { ok: false, reason: code === 'PGRST202' || code === '42883' ? 'not_ready' : reasonOf(error) }; }
      return { ok: true, n: Number(n) || keys.length };
    } catch (e) { data.subs = was; emit({ subs: keys }); return { ok: false, reason: 'network' }; }
  }
  async function subsRename(from, to) {
    const cl = c(); const f = subKey(from), t = subKey(to); if (!cl || !f || !t || f === t) return { ok: true };
    const r = subOf(f); if (!r) return { ok: true };
    if (!data.subs.some((x) => x.key === t)) { r.key = t; r.name = String(to).replace(/\s+/g, ' ').trim() || null; emit({ subs: [t] }); } else { data.subs = data.subs.filter((x) => x !== r); emit({ subs: [t] }); }
    try { const { error } = await cl.rpc('acc_subs_rename', { p_from: f, p_to: t }); return error ? { ok: false, reason: reasonOf(error) } : { ok: true }; } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // ---------- phase 4.1: the lists and the approval of a Dokan request ----------
  const lists = (key) => data.lists.filter((r) => r.list === key).map((r) => r.name);
  async function addListItem(key, name) {
    const cl = c(); const v = typeof name === 'string' ? name.trim().slice(0, 60) : '';
    if (!cl || !v || (key !== 'subs' && key !== 'ads')) return { ok: false, reason: 'invalid' };
    if (!data.lists.some((r) => r.list === key && r.name.toLowerCase() === v.toLowerCase())) { data.lists = [...data.lists, { list: key, name: v }]; emit({ list: key }); }
    try {
      const { error } = await cl.from('acc_list_items').insert({ list: key, name: v });
      if (error && String(error.code) !== '23505') return { ok: false, reason: reasonOf(error) }; // 23505: someone added it first
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // 0143 (the owner 19 Nov): account = the real account the transfer leaves — the server records it (the cash after the settlement)
  async function approveWithdraw(id, account) {
    const cl = c(); const wid = Number(id);
    if (!cl || !Number.isInteger(wid) || wid <= 0) return { ok: false, reason: 'invalid' };
    const old = data.withdrawals.find((w) => w.id === wid);
    try {
      const body0 = { action: 'withdraw_approve', id: wid }; if (typeof account === 'string' && account) body0.account = account;
      const { data: body, error } = await cl.functions.invoke('woo-sync', { body: body0 });
      if (error || !body) {
        const status = error && error.context && error.context.status;
        return { ok: false, reason: status === 401 ? 'forbidden' : 'network' };
      }
      if (body.result === 'ok') {
        const L = window.IBActivity;
        if (L && L.log) quiet(() => L.log('accounts.withdraw.approve', '#' + wid + (old ? ' · ' + old.amount : ''), { entity: 'dokan_withdrawals', entity_id: String(wid) }));
      }
      load();
      return { ok: true, result: body.result, reason: body.reason || null, status: body.status || null, settlement: body.settlement || null, transfer: body.transfer || null };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the owner 18 Nov: «رفض طلب السحب» — woo-sync withdraw_reject cancels the pending request on Dokan with the reason as its note
  // (the amount goes back to the maker's Dokan balance); the reason never goes to the activity log
  async function rejectWithdraw(id, note) {
    const cl = c(); const wid = Number(id); const why = typeof note === 'string' ? note.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    if (!cl || !Number.isInteger(wid) || wid <= 0 || why.length < 2) return { ok: false, reason: 'invalid' };
    const old = data.withdrawals.find((w) => w.id === wid);
    try {
      const { data: body, error } = await cl.functions.invoke('woo-sync', { body: { action: 'withdraw_reject', id: wid, note: why } });
      if (error || !body) {
        const status = error && error.context && error.context.status;
        return { ok: false, reason: status === 401 ? 'forbidden' : status === 400 ? 'invalid' : 'network' };
      }
      if (body.result === 'ok') {
        const L = window.IBActivity;
        if (L && L.log) quiet(() => L.log('accounts.withdraw.reject', '#' + wid + (old ? ' · ' + old.amount : ''), { entity: 'dokan_withdrawals', entity_id: String(wid) }));
      }
      load();
      return { ok: true, result: body.result, reason: body.reason || null, status: body.status || null };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // 0078: «اعمل طلب السحب على Dokan» — for the maker's whole Dokan balance (the server reads it live), pending until approved;
  // the owner 22 Nov: or the amount typed (up to that balance — over it comes back skipped/over_balance with the balance)
  async function createWithdraw(vendorId, amount) {
    const cl = c();
    if (!cl || typeof vendorId !== 'string' || !vendorId) return { ok: false, reason: 'invalid' };
    const amt = amount == null || amount === '' ? null : Math.round(Number(amount) * 100) / 100;
    if (amt !== null && !(Number.isFinite(amt) && amt > 0)) return { ok: false, reason: 'invalid' };
    try {
      const { data: body, error } = await cl.functions.invoke('woo-sync', { body: { action: 'withdraw_create', vendor_id: vendorId, ...(amt !== null ? { amount: amt } : {}) } });
      if (error || !body) {
        const status = error && error.context && error.context.status;
        let b = null; try { b = error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) { b = null; }
        if (status === 409 && b) return { ok: true, result: b.result || 'refused', reason: b.reason || b.error || 'refused', hint: typeof b.hint === 'string' ? b.hint : null }; // hint: the kind of Dokan's refusal (limit / method / balance)
        return { ok: false, reason: status === 401 ? 'forbidden' : status === 502 ? 'woo_down' : 'network' };
      }
      if (body.result === 'ok') {
        const L = window.IBActivity;
        if (L && L.log) quiet(() => L.log('accounts.withdraw.create', '#' + body.id + ' · ' + body.amount, { entity: 'dokan_withdrawals', entity_id: String(body.id) }));
      }
      load();
      return { ok: true, result: body.result, reason: body.reason || null, id: body.id == null ? null : Number(body.id), amount: body.amount == null ? null : Number(body.amount), balance: body.balance == null ? null : Number(body.balance) };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the carry the latest settlement of each maker left on him (0078)
  function carryOf() {
    const out = {};
    for (const s of data.settlements) { const prev = out[s.vendorId]; if (!prev || s.id > prev.id) out[s.vendorId] = s; }
    return Object.fromEntries(Object.entries(out).map(([k, s]) => [k, s.carryOut]));
  }

  let refreshingNow = false;
  async function refreshWithdrawals() {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (refreshingNow) return { ok: false, reason: 'busy' };
    refreshingNow = true; emit({ refreshing: true });
    try {
      const { data: body, error } = await cl.functions.invoke('woo-sync', { body: { action: 'withdrawals' } });
      if (error || !body || body.result !== 'ok') {
        const status = error && error.context && error.context.status;
        return { ok: false, reason: status === 401 ? 'forbidden' : status === 502 ? 'woo_down' : 'network' };
      }
      await load();
      const counts = body.counts || {}; // the owner 18 Nov: the balances come with the requests
      return { ok: true, pending: data.withdrawals.filter((w) => w.status === 'pending').length, balances: Number(counts.balances) || 0, failed: Number(counts.failed) || 0 };
    } catch (e) { return { ok: false, reason: 'network' }; } finally { refreshingNow = false; emit({ refreshing: false }); }
  }

  function clear() { st = 'idle'; Object.keys(data).forEach((k) => { data[k] = []; }); salesCache.clear(); ledgers.clear(); } // the sign-out wipe — the statements too

  window.IBAccounts = { load, clear, state: () => st, rows: (kind) => data[kind].slice(), balances: () => data.balances.slice(), withdrawals: () => data.withdrawals.slice(),
    settlements: () => data.settlements.slice(), carryOf, createWithdraw, collections: () => data.collections.map((r) => ({ ...r })),
    add, update, remove, sales, salesFailed, salesOrders, salesOrdersFailed, refreshSales, statement, ledgerOf, loadLedger, dropLedger, lists, addListItem, subs: () => data.subs.map((r) => ({ ...r })), subOf, subsSet, subsRename, approveWithdraw, rejectWithdraw, refreshWithdrawals, refreshing: () => refreshingNow, can, canEdit, toExpense, toVendorMove, toAccountMove, toSettlement, toColumns, KINDS };
})();
