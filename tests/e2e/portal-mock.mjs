// Phase 13 T4 (0065): the Edge Function `portal` emulated for supabase-mock.mjs (not a test file itself). portalRoute(c) answers
// POST /functions/v1/portal (or returns null) the way the real function does on the mock's own rows: the sign-in against
// mock.vendorLogins + mock.vault (5 wrong tries lock the login 15 minutes, a login without a secret → nopw, a disabled one →
// disabled), the first sign-in's forced password (a «first» token opens set_password only), the maker's own view filtered by his
// vendor id (orders / sub_orders / order_items of the orders seed, the Dokan balance and moves of mock.acc, his brands, his bank
// masked), the bank request as a ticket for «الحسابات» opened by «بوابة المبتكر» (one open at a time), the reset request and the
// reset by token. Tokens are plain «pt.<scope>.<vendor id>» strings the page keeps in sessionStorage — the real ones are signed JWTs.
// Every call lands in mock.portal.calls ({ action, user?, vendor?, result }); the mails Resend would send in mock.portal.mails
// (to + the link, never a password). mock.portal.resend says whether the server has a Resend key (default true).
// v2 (docs/superpowers/plans/2026-12-23-maker-portal-v2.md phase 2): products (mock.products of his, «سعر المبتكر» from mock.portal.mp),
// the requests (mock.portal.requests — the shared requestInput / requestNote decide), the ledger (mock.portal.statement as Dokan's rows +
// his moves; mock.portal.dokan = 'down' for a Dokan that does not answer) and the line status (decision 11) on mock.orderItems.
import { cairoAt } from './cairo.mjs';
import { isConfirmed } from '../../supabase/functions/_shared/delay.js';
import { DEPOSIT_CONFIRM, DESIGN_SEEN, DONE_STATUSES, canPrint, canUndo, ordersFrom, ledgerView, lineStatusOk, makerDesigns, makerLedger, makerLines, maskedBank, passwordIssues, productsView, requestInput, requestNote, requestView } from '../../supabase/functions/_shared/portal.js';

export function portalState() {
  return { calls: [], mails: [], resets: [], resend: true, nextTicket: 9000, requests: [], nextReq: 1, mp: {}, statement: [], dokan: 'ok' };
}

export function portalRoute(c) {
  const { method, path, hd, json, mock } = c; const P = mock.portal; if (!P) return null;
  if (!(method === 'POST' && path === '/functions/v1/portal')) return null;
  const b = c.body() || {}; const action = String(b.action || ''); const now = new Date().toISOString();
  const rec = { action, result: 'ok' }; P.calls.push(rec);
  const fail = (status, error, extra) => { rec.result = error; return json(status, Object.assign({ error }, extra || {})); };
  const findLogin = (user) => { const u = String(user || '').trim().toLowerCase(); return u ? mock.vendorLogins.find((l) => l.username.toLowerCase() === u || String(l.email || '').toLowerCase() === u) || null : null; };
  const vendorOf = (id) => mock.vendors.find((v) => v.id === id) || null;
  const tokenOf = (scope, vendor) => 'pt.' + scope + '.' + vendor;
  const who = () => { const m = /^pt\.(first|full)\.([0-9a-f-]{36})$/.exec(String(hd['x-portal-token'] || '')); const v = m && vendorOf(m[2]); const l = m && mock.vendorLogins.find((x) => x.vendor_id === m[2]); return v && l && v.status !== 'inactive' && l.status !== 'disabled' ? { scope: m[1], vendor: m[2] } : null; };
  const check = (login, password) => {
    if (!login) return { ok: false, reason: 'wrong' };
    const v = vendorOf(login.vendor_id);
    if (login.status === 'disabled' || (v && v.status === 'inactive')) return { ok: false, reason: 'disabled' };
    if (login.locked_until && login.locked_until > now) return { ok: false, reason: 'locked', until: login.locked_until };
    if (!login.secret_id) return { ok: false, reason: 'nopw' };
    if (mock.vault.get(login.secret_id) !== password) {
      login.fails = (login.fails || 0) + 1;
      if (login.fails >= 5) { login.fails = 0; login.locked_until = new Date(Date.now() + 15 * 60000).toISOString(); return { ok: false, reason: 'locked', until: login.locked_until }; }
      return { ok: false, reason: 'wrong', left: 5 - login.fails };
    }
    login.fails = 0; login.locked_until = null; login.last_login_at = now;
    return { ok: true };
  };
  const setOwn = (login, password) => { if (!login.secret_id) { login.secret_id = 'c0000000-0000-4000-8000-00000000p' + String(mock.vault.size + 1).padStart(3, '0'); } mock.vault.set(login.secret_id, password); Object.assign(login, { password_set_at: now, must_change: false, own_password: true, status: 'active', fails: 0, locked_until: null, updated_at: now }); };

  if (action === 'login') {
    const user = String(b.user || '').trim().toLowerCase(); rec.user = user;
    if (!user || typeof b.password !== 'string' || !b.password) return fail(400, 'bad_request');
    const login = findLogin(user); const r = check(login, b.password);
    if (!r.ok) return fail(401, r.reason === 'locked' ? 'locked' : 'wrong', r.reason === 'locked' ? { until: r.until } : {}); // like the server: unknown / disabled / no-password all read «wrong»; the lock is named
    rec.vendor = login.vendor_id; const v = vendorOf(login.vendor_id);
    return json(200, { ok: true, token: tokenOf(login.must_change ? 'first' : 'full', login.vendor_id), must_change: !!login.must_change, name: v ? v.name : '' });
  }
  if (action === 'reset_request') {
    const user = String(b.user || '').trim().toLowerCase(); rec.user = user; if (!user) return fail(400, 'bad_request');
    const login = findLogin(user); const mode = P.resend ? 'email' : 'team';
    if (login && login.status !== 'disabled') {
      const token = (P.resets.length + 1).toString(16).padStart(64, 'a'); P.resets.forEach((r) => { if (r.vendor === login.vendor_id) r.used = true; }); P.resets.push({ vendor: login.vendor_id, token, used: false, at: now });
      if (mode === 'email') P.mails.push({ to: login.email, link: 'http://localhost:4173/portal/#portal-reset/' + token });
    }
    return json(200, { ok: true, mode });
  }
  if (action === 'reset') {
    if (!/^[0-9a-f]{64}$/.test(String(b.token || ''))) return fail(404, 'reset_invalid');
    const iss = passwordIssues(b.password); if (iss.length) return fail(400, 'weak_password', { issues: iss });
    const r = P.resets.find((x) => x.token === b.token && !x.used); if (!r) return fail(404, 'reset_invalid');
    r.used = true; const login = mock.vendorLogins.find((l) => l.vendor_id === r.vendor); setOwn(login, b.password); rec.vendor = r.vendor;
    const v = vendorOf(r.vendor); return json(200, { ok: true, token: tokenOf('full', r.vendor), name: v ? v.name : '' });
  }
  const me = who(); if (!me) return fail(401, 'unauthorized');
  rec.vendor = me.vendor; const login = mock.vendorLogins.find((l) => l.vendor_id === me.vendor); const v = vendorOf(me.vendor);
  if (action === 'set_password') {
    if (me.scope !== 'first') return fail(401, 'use_change_password');
    const iss = passwordIssues(b.password); if (iss.length) return fail(400, 'weak_password', { issues: iss });
    if (!login) return fail(404, 'not_found'); setOwn(login, b.password);
    return json(200, { ok: true, token: tokenOf('full', me.vendor) });
  }
  if (me.scope !== 'full') return fail(401, 'must_change');
  if (action === 'change_password') {
    const r = check(login, String(b.current || '')); if (!r.ok) return fail(401, r.reason);
    const iss = passwordIssues(b.password); if (iss.length) return fail(400, 'weak_password', { issues: iss });
    setOwn(login, b.password); return json(200, { ok: true, token: tokenOf('full', me.vendor) });
  }
  if (action === 'me') {
    const bank = (mock.vendorBank || []).find((x) => x.vendor_id === me.vendor) || null;
    const owned = new Set((mock.brandOwners || []).filter((o) => o.vendor_id === me.vendor).map((o) => o.brand_id));
    const brands = (mock.brands || []).filter((x) => x.store_vendor_id === me.vendor || owned.has(x.id)).map((x) => ({ name: x.name }));
    return json(200, { result: 'ok', v: { id: v.id, name: v.name, phone: v.phone || null, email: (login && login.email) || v.email || null, status: v.status, lead: v.lead_days ?? null, cap: v.exec_pieces_max ?? null, joined: v.joined_at ?? null }, login: login ? { username: login.username, ownPassword: !!login.own_password, mustChange: !!login.must_change, lastLoginAt: login.last_login_at || null } : null, brands, bank: maskedBank(bank) });
  }
  if (action === 'orders') {
    const subs = mock.subOrders.filter((s) => s.vendor_id === me.vendor); const items = mock.orderItems.filter((i) => i.vendor_id === me.vendor);
    const from = ordersFrom(now); const since = new Date(cairoAt(from, '00:00')).toISOString();
    const ids = new Set([...subs, ...items].map((r) => r.order_id)); const orders = mock.orders.filter((o) => ids.has(o.id) && !o.deleted_at && o.placed_at >= since);
    const lead = (mock.productLeads || []).reduce((m, x) => m.set(String(x.product_id), Number(x.days)), new Map()); // decision 52
    // 0245: the pictures signed like the function's signFiles — links only, never a path
    const SIGN = 'https://fsynculhaupcktzkfkdd.supabase.co/storage/v1/object/sign/order-files/';
    const rows = makerLines({ items, orders, subs, now, leads: lead, makerLead: v.lead_days }).map((r) => { const o = { ...r, specialPics: (r.specialFiles || []).map((p) => SIGN + p + '?token=pt'), notePics: (r.noteFiles || []).map((p) => SIGN + p + '?token=pt') }; delete o.specialFiles; delete o.noteFiles; return o; });
    return json(200, { result: 'ok', rows, since: from });
  }
  if (action === 'account') {
    const bal = (mock.acc.dokan_balances || []).find((x) => x.vendor_id === me.vendor) || null; const moves = (mock.acc.acc_vendor_moves || []).filter((m) => m.vendor_id === me.vendor && !m.voided_at);
    const wds = (mock.acc.dokan_withdrawals || []).filter((w) => w.vendor_id === me.vendor).sort((a, z) => (a.requested_at < z.requested_at ? 1 : -1)).slice(0, 3);
    // 0078: the latest settlement's carry; an approved request shows what it transferred (cash)
    const sets = (mock.acc.acc_vendor_settlements || []).filter((x) => x.vendor_id === me.vendor).sort((a, z) => z.id - a.id); const cashOf = new Map(sets.map((x) => [Number(x.withdraw_id), Number(x.cash)]));
    return json(200, { result: 'ok', ledger: makerLedger({ balance: bal ? bal.balance : null, moves, carry: sets.length ? sets[0].carry_out : 0 }), synced_at: bal ? bal.synced_at : null, dokan: !!bal,
      withdrawals: wds.map((w) => ({ id: w.id, amount: Number(w.amount) || 0, status: w.status, method: w.method || null, at: w.requested_at || null, cash: cashOf.has(Number(w.id)) ? cashOf.get(Number(w.id)) : null })) });
  }
  if (action === 'bank_request') {
    const live = mock.tickets.find((t) => t.vendor_id === me.vendor && t.created_by_role === 'بوابة المبتكر' && ['open', 'in_progress', 'waiting'].includes(t.status));
    if (live) return json(200, { ok: true, id: live.id, existing: true });
    const id = Math.max(P.nextTicket, mock.tickets.reduce((m, t) => Math.max(m, t.id), 0) + 1); P.nextTicket = id + 1;
    const description = 'المبتكر «' + v.name + '» طلب من بوابة المبتكر تعديل / تسجيل حسابه البنكي. الحسابات تتواصل معاه وتتأكد من البيانات قبل أي تغيير.';
    mock.tickets.push({ id, type: 'vendor', title: 'طلب تعديل الحساب البنكي — ' + v.name, description, priority: 'normal', assignee_role: 'الحسابات', order_number: null, order_id: null, customer: null, cs_customer_id: null, cs_conversation_id: null, vendor_id: me.vendor, vendor: v.name, reason: null, follow_up: null, attachments: [], status: 'open',
      created_by: null, created_by_name: 'بوابة المبتكر', created_by_role: 'بوابة المبتكر', created_at: now, last_update: now, reopen_count: 0, resolution_outcome: null, resolution_note: null, resolved_by: null, resolved_by_name: null, resolved_at: null, closed_by: null, closed_by_name: null, closed_at: null });
    mock.ticketEvents.push({ id: mock.ticketEvents.reduce((m, e) => Math.max(m, e.id), 0) + 1, ticket_id: id, kind: 'event', at: now, actor: null, actor_name: 'بوابة المبتكر', actor_role: 'بوابة المبتكر', text: 'بوابة المبتكر فتحت الطلب وعيّنته لدور «الحسابات»', old_value: null, new_value: null, attachments: [] });
    mock.activityRows.push({ id: mock.activityRows.length + 1, at: now, actor: null, action: 'portal.bank_request', entity: 'vendor', entity_id: me.vendor, new_value: String(id) });
    return json(200, { ok: true, id });
  }
  if (action === 'products') {
    const rows = (mock.products || []).filter((p) => p.vendor_id === me.vendor);
    const cats = new Map((mock.wooCategories || []).map((c) => [Number(c.id), { name: c.name, parent: c.parent_id ? Number(c.parent_id) : null }]));
    return json(200, { result: 'ok', products: productsView(rows, null, cats).map((p) => ({ ...p, mp: P.mp[p.id] ?? null })) });
  }
  if (action === 'requests') return json(200, { result: 'ok', requests: P.requests.filter((r) => r.vendor_id === me.vendor).slice().reverse().map(requestView) });
  if (action === 'request_create') {
    const kind = String(b.kind || ''); const pics = Array.isArray(b.pics) ? b.pics : [];
    if (pics.some((x) => !/^data:image\/(jpeg|png|webp);base64,/.test(String(x)))) return fail(400, 'bad_request', { field: 'pics' });
    const own = productsView((mock.products || []).filter((p) => p.vendor_id === me.vendor), null);
    const bal = (mock.acc.dokan_balances || []).find((x) => x.vendor_id === me.vendor) || null; const moves = (mock.acc.acc_vendor_moves || []).filter((m) => m.vendor_id === me.vendor && !m.voided_at);
    const ctx = { pics: pics.length, products: new Map(own.map((r) => [r.id, { name: r.name, price: kind === 'price' ? P.mp[r.id] ?? null : r.price, stock: null }])), lead: v.lead_days ?? null, cap: v.exec_pieces_max ?? null,
      available: makerLedger({ balance: bal ? bal.balance : null, moves, carry: 0 }).net, pendingWithdraw: P.requests.some((r) => r.vendor_id === me.vendor && r.kind === 'withdraw' && r.status === 'pending') };
    const input = requestInput(kind, b.input || {}, ctx); if (input.error) return fail(400, input.error, { field: input.field });
    const nt = kind === 'bank' || kind === 'other' ? { note: null } : requestNote((b.input || {}).note); if (nt.error) return fail(400, nt.error, { field: nt.field });
    const row = { id: P.nextReq++, vendor_id: me.vendor, kind, details: { ...input.details, ...(nt.note ? { note: nt.note } : {}), ...(pics.length ? { pics: pics.map((x, i) => me.vendor + '/' + i + '.jpg') } : {}) }, summary: input.summary, status: 'pending', reply: null, created_at: now, decided_at: null };
    P.requests.push(row); return json(200, { ok: true, request: requestView(row) });
  }
  if (action === 'request_cancel') {
    const r = P.requests.find((x) => x.id === Number(b.id) && x.vendor_id === me.vendor && x.status === 'pending'); if (!r) return fail(409, 'not_pending');
    r.status = 'cancelled'; return json(200, { ok: true });
  }
  if (action === 'ledger') {
    const moves = (mock.acc.acc_vendor_moves || []).filter((m) => m.vendor_id === me.vendor && !m.voided_at && String(m.on_date || '') <= b.to);
    if (P.dokan === 'down') { const view = ledgerView({ statement: [], moves, cashOf: new Map(), orderOf: new Map(), from: b.from, to: b.to }); return json(200, { result: 'ok', from: b.from, to: b.to, dokan: 'down', complete: true, opening: view.opening, rows: view.rows }); }
    const orderOf = new Map(P.statement.filter((r) => r.ref != null).map((r) => [Number(r.ref), String(r.order || r.ref)]));
    const view = ledgerView({ statement: P.statement, moves, cashOf: new Map(), orderOf, from: b.from, to: b.to });
    return json(200, { result: 'ok', from: b.from, to: b.to, dokan: 'ok', complete: true, opening: view.opening, rows: view.rows });
  }
  // P8: the maker's designs — his own lines', approved and the deposit in (makerDesigns holds the rule); the print file signed, link only
  if (action === 'designs') {
    const items = mock.orderItems.filter((i) => i.vendor_id === me.vendor && !i.removed && !i.dropped_at);
    const ids = new Set(items.map((i) => i.id));
    const rows = (mock.designs || []).filter((d) => ids.has(d.order_item_id));
    const out = makerDesigns({ designs: rows, items, orders: mock.orders });
    const SIGN = 'https://fsynculhaupcktzkfkdd.supabase.co/storage/v1/object/sign/design-print/';
    return json(200, { result: 'ok', rows: out.map((r) => { const o = { ...r, url: r.print ? SIGN + r.print + '?token=pt' : null }; delete o.print; return o; }) });
  }
  if (action === 'design_printed') {
    const d = (mock.designs || []).find((x) => String(x.id) === String(b.id)); if (!d) return fail(404, 'not_found');
    const it = mock.orderItems.find((i) => i.id === d.order_item_id && i.vendor_id === me.vendor && !i.removed); if (!it) return fail(404, 'not_found');
    const ord = mock.orders.find((o) => o.id === it.order_id);
    if (!ord || ord.deleted_at || ord.archived_at || DONE_STATUSES.includes(String(ord.status || ''))) return fail(409, 'closed');
    const undo = b.undo === true;
    if (undo ? !canUndo(d, ord) : !canPrint(d, ord)) return fail(409, 'not_ready', { reason: !DESIGN_SEEN.includes(String(d.status || '')) ? 'design' : String(ord.confirm || '') !== DEPOSIT_CONFIRM ? 'deposit' : 'file' });
    d.status = undo ? 'approved' : 'printed'; return json(200, { ok: true, id: d.id, status: d.status });
  }
  if (action === 'line_status') {
    const it = mock.orderItems.find((i) => i.id === Number(b.id) && i.vendor_id === me.vendor && !i.removed); if (!it) return fail(404, 'not_found');
    const ord = mock.orders.find((o) => o.id === it.order_id); // a line nobody set yet starts on a confirmed order only (the real function too)
    if (!lineStatusOk(it.status, String(b.status || ''), isConfirmed(ord && ord.confirm))) return fail(409, 'not_allowed', { status: it.status || null });
    it.status = String(b.status); return json(200, { ok: true, status: it.status });
  }
  return fail(400, 'unknown_action');
}
