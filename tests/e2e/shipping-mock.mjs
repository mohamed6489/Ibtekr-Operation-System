import { cairoDay } from './cairo.mjs';
// The e2e mock for the shipping companies (0237 — the shipping plan task 2): the table shipping_companies (read by members who see
// orders or accounts) and the admin's RPCs shipping_company_save / _delete / _order, with the same rules as the migration.
const ACCOUNTS = ['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن'];
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/; const URL_RE = /^https:\/\/[^\s<>"']+$/;
const BOSTA = { id: 'bosta', name: 'بوسطة', kind: 'api', logo: null, track_url: 'https://bosta.co/tracking-shipments?shipment-number={tracking}', account: 'حساب بوسطة', active: true, builtin: true, sort: 0 };

// 0286 (decision 40): what the pull reads from Bosta for each of its shipments — none until it is read
const INFO_NONE = { pkg_size: null, pkg_type: null, pkg_handling: null, pkg_weight: null, attempts: null, promise_at: null, promise_max_at: null, promise_late: null, carrier_cod: null,
  carrier_created_at: null, carrier_updated_at: null, area_city: null, area_zone: null, info_at: null };

export function shippingState(opts = {}) {
  const MAKER = { id: 'maker', name: 'مندوب المبتكر', kind: 'manual', logo: null, track_url: null, account: 'حساب البنك', active: true, builtin: true, sort: 9 };
  return { rows: (opts.shippingCompanies || (opts.trackMakers ? [BOSTA, MAKER] : [BOSTA])).map((r) => ({ ...r })), inUse: new Set(opts.shippingInUse || []), seq: 0,
    track: (opts.tracking || []).map((r) => ({ link: null, note: null, carrier_state: null, stage_at: null, started_at: null, finished_at: null, tracking: null, ...INFO_NONE, ...r })), // 0236's order_tracking (task 3)
    events: (opts.trackEvents || []).map((e) => ({ carrier_state: null, by_member: null, ...e })), // decision 20: 0236's order_tracking_events
    money: [], calls: [], collect: opts.trackCollect || {}, done: new Set(opts.trackDone || []), makers: opts.trackMakers || {}, makerMoney: [],
    cashWeek: opts.bostaWeek || null, cash: opts.bostaCash || [], bostaBalance: opts.bostaBalance || 0 }; // 0240 (task 6): the week's numbers and the recorded transfers // 0238 (task 4): the money rows, the RPC calls, an order's collection, the done orders
}

export function shippingRoute(c) {
  const { method, path, u, hasPerm, isAdmin, json, mock } = c; const S = mock.ship; if (!S) return null;
  // 0236 (task 3): order_tracking — read by whoever sees the orders (orders.view ≠ N); the server writes it
  if (path === '/rest/v1/order_tracking') {
    if (!u) return json(401, { code: '42501', message: 'permission denied' });
    if (method !== 'GET') return json(403, { code: '42501', message: 'permission denied' });
    return json(200, isAdmin(u) || hasPerm(u, 'orders.view') !== 'N' ? S.track.map((r) => ({ ...r })) : []);
  }
  // decision 20: order_tracking_events — the same readers as order_tracking; ?order_id=eq.N
  if (path === '/rest/v1/order_tracking_events') {
    if (!u) return json(401, { code: '42501', message: 'permission denied' });
    if (method !== 'GET') return json(403, { code: '42501', message: 'permission denied' });
    const id = Number(String(c.url.searchParams.get('order_id') || '').replace(/^eq\./, ''));
    const rows = isAdmin(u) || hasPerm(u, 'orders.view') !== 'N' ? S.events.filter((e) => Number(e.order_id) === id) : [];
    return json(200, rows.slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map(({ stage, carrier_state, source, by_member, at }) => ({ stage, carrier_state, source, by_member, at })));
  }
  // 0238 (task 4): the manual shipment — «شحن مع…», its stage, its money (the same rules as the migration)
  if (path === '/rest/v1/order_tracking_money') {
    if (!u) return json(401, { code: '42501', message: 'permission denied' });
    return json(200, isAdmin(u) || hasPerm(u, 'orders.view') !== 'N' || hasPerm(u, 'accounts.view') !== 'N' ? S.money.map((m) => ({ order_id: m.order_id, started_at: m.started_at })) : []);
  }
  // 0254 — «عربون عميل»: order_deposit_set (the order's deposit + its one live deposit in an account), the migration's rules
  if (path === '/rest/v1/rpc/order_deposit_set') {
    const no = (status, code, message) => json(status, { code, details: null, hint: null, message });
    if (!u) return no(401, '42501', 'permission denied');
    const b = c.body() || {}; (mock.depositCalls = mock.depositCalls || []).push(b);
    const has = (k, v) => isAdmin(u) || (v ? hasPerm(u, k) === v : hasPerm(u, k) !== 'N');
    if (!has('orders.view') || !has('orders.edit')) return no(403, '42501', 'not allowed');
    if (b.p_account && !has('accounts.add', 'F')) return no(403, '42501', 'not allowed: accounts');
    const o = mock.orders.find((x) => Number(x.id) === Number(b.p_order));
    if (!o || o.deleted_at) return no(404, 'P0002', 'missing');
    if (o.archived_at) return no(403, '42501', 'archived');
    const a = Math.round(Number(b.p_amount) * 100) / 100;
    if (!(a >= 0) || a > Number(o.total || 0)) return no(400, '22023', 'invalid: amount');
    if (b.p_account && !ACCOUNTS.includes(b.p_account)) return no(400, '22023', 'invalid: account');
    o.deposit = a;
    const moves = mock.acc ? mock.acc.acc_account_moves : [];
    let m = moves.find((x) => Number(x.order_id) === Number(o.id) && !x.voided_at);
    if (a === 0) { if (m) m.voided_at = new Date().toISOString(); m = null; }
    else if (b.p_account) {
      if (!m) { m = { id: 9000 + moves.length, account: b.p_account, on_date: b.p_date || cairoDay(), direction: 'deposit', amount: a, note: b.p_note || null, beneficiary_kind: 'customer', beneficiary: 'IB-' + o.id + (o.customer_name ? ' — ' + o.customer_name : ''), order_id: o.id, created_at: new Date().toISOString(), voided_at: null }; moves.push(m); }
      else Object.assign(m, { account: b.p_account, amount: a, on_date: b.p_date || m.on_date });
    } else if (m) m.amount = a;
    return json(200, { ok: true, deposit: a, move_id: m ? m.id : null });
  }
  const trk = /^\/rest\/v1\/rpc\/(tracking_manual_open|tracking_stage_set|tracking_money_info|tracking_money_set|tracking_maker_open)$/.exec(path);
  if (trk) {
    const no = (status, code, message) => json(status, { code, details: null, hint: null, message });
    if (!u) return no(401, '42501', 'permission denied');
    const b = c.body() || {}; S.calls.push({ fn: trk[1], args: b });
    const F = (k) => isAdmin(u) || hasPerm(u, k) === 'F';
    const STAGES = ['label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'damaged', 'cancelled'];
    const DONE = ['delivered', 'returned', 'lost', 'damaged', 'cancelled'];
    // 0268 (ب2): «مندوب المبتكر» — the order's makers come from opts.trackMakers { [order]: { makers: [vendor ids], left } }; a group
    // order's maker ships a part (vendor_id set); the money: instapay / wallet a deposit row, maker a «تحصيل المبتكر» row, paid nothing
    if (trk[1] === 'tracking_maker_open') {
      if (!F('orders.status')) return no(403, '42501', 'not allowed');
      const oid = Number(b.p_order); const info = (S.makers || {})[oid] || { makers: [], left: 0 };
      if (!['instapay', 'wallet', 'maker', 'paid'].includes(b.p_pay)) return no(400, '22023', 'invalid: pay');
      if (!info.makers.includes(String(b.p_vendor))) return no(400, '22023', 'invalid: vendor');
      const amt = b.p_pay === 'paid' ? 0 : Number(b.p_amount);
      if (b.p_pay !== 'paid' && !(amt > 0 && amt <= info.left)) return no(400, '22023', 'invalid: amount');
      const part = info.makers.length > 1 ? String(b.p_vendor) : null;
      if (S.track.some((x) => Number(x.order_id) === oid && !x.finished_at && (!x.vendor_id || !part || x.vendor_id === part))) return no(400, '22023', 'invalid: open');
      const at = new Date().toISOString();
      S.track.push({ order_id: oid, vendor_id: part, company: 'maker', tracking: null, link: null, stage: 'waiting', carrier_state: null, stage_at: at, note: b.p_note || null, started_at: at, finished_at: null, pay: b.p_pay, pay_amount: amt });
      S.events.push({ order_id: oid, vendor_id: part, stage: 'waiting', carrier_state: null, source: 'member', by_member: u.id, at });
      if (b.p_pay === 'instapay' || b.p_pay === 'wallet') S.makerMoney.push({ kind: 'deposit', order_id: oid, account: b.p_pay === 'instapay' ? 'حساب البنك' : 'محفظة إلكترونية', amount: amt });
      if (b.p_pay === 'maker') S.makerMoney.push({ kind: 'تحصيل المبتكر', order_id: oid, vendor_id: String(b.p_vendor), amount: amt });
      return json(200, { id: S.track.length, part: !!part, deposit: b.p_pay === 'instapay' || b.p_pay === 'wallet', move: b.p_pay === 'maker' ? 9500 + S.makerMoney.length : null });
    }
    if (trk[1] === 'tracking_manual_open') {
      if (!F('orders.status')) return no(403, '42501', 'not allowed');
      // 0253 (decision 22): «تطبيق آخر» — p_app: the manual company with that name (on) or a new manual one
      let co; let added = false; const app = String(b.p_app == null ? '' : b.p_app).trim().replace(/\s+/g, ' ');
      if (app) {
        if (app.length < 2 || app.length > 40 || /[<>]/.test(app)) return no(400, '22023', 'invalid: app');
        co = S.rows.find((r) => r.name.trim().toLowerCase() === app.toLowerCase());
        if (co && (co.kind !== 'manual' || !co.active)) return no(400, '22023', 'invalid: app');
        if (!co) { co = { id: 'c' + String(++S.seq).padStart(6, '0'), name: app, kind: 'manual', logo: null, track_url: null, account: 'حساب البنك', active: true, builtin: false, sort: S.rows.length }; S.rows.push(co); added = true; }
      } else { co = S.rows.find((r) => r.id === b.p_company); if (!co || co.kind !== 'manual' || !co.active) return no(400, '22023', 'invalid: company'); }
      const opened = []; const skipped = [];
      [...new Set((b.p_orders || []).map(Number))].forEach((id) => {
        if (S.done.has(id)) { skipped.push({ id, why: 'status' }); return; }
        const r = S.track.find((x) => Number(x.order_id) === id && !x.vendor_id);
        if ((r && !r.finished_at) || S.track.some((x) => Number(x.order_id) === id && x.vendor_id && !x.finished_at)) { skipped.push({ id, why: 'open' }); return; }
        const at = new Date().toISOString(); const row = { order_id: id, company: co.id, tracking: null, link: null, stage: 'waiting', carrier_state: null, stage_at: at, note: b.p_note || null, started_at: at, finished_at: null };
        if (r) Object.assign(r, row); else S.track.push(row);
        opened.push(id);
      });
      return json(200, { opened, skipped, company: co.id, added });
    }
    if (trk[1] === 'tracking_stage_set') {
      if (!F('orders.status')) return no(403, '42501', 'not allowed');
      if (!STAGES.includes(b.p_stage)) return no(400, '22023', 'invalid: stage');
      const r = S.track.find((x) => Number(x.order_id) === Number(b.p_order) && (x.vendor_id || null) === (b.p_vendor || null)); if (!r) return no(404, 'P0002', 'not found');
      const co = S.rows.find((x) => x.id === r.company); if (!co || co.kind !== 'manual') return no(400, '22023', 'invalid: carrier');
      const done = DONE.includes(b.p_stage); r.stage = b.p_stage; r.stage_at = new Date().toISOString(); S.events.push({ order_id: Number(b.p_order), vendor_id: r.vendor_id || null, stage: b.p_stage, carrier_state: null, source: 'member', by_member: u.id, at: r.stage_at }); r.finished_at = done ? r.finished_at || r.stage_at : null;
      return json(200, { stage: b.p_stage, done, money: b.p_stage === 'delivered' && r.company !== 'maker' && !r.vendor_id && !S.money.some((m) => m.order_id === Number(b.p_order) && m.started_at === r.started_at) });
    }
    if (!F('accounts.add')) return no(403, '42501', 'not allowed');
    const r = S.track.find((x) => Number(x.order_id) === Number(b.p_order)); if (!r) return no(404, 'P0002', 'not found');
    const co = S.rows.find((x) => x.id === r.company) || {}; const rec = S.money.find((m) => m.order_id === Number(b.p_order) && m.started_at === r.started_at);
    if (trk[1] === 'tracking_money_info') return json(200, { order: Number(b.p_order), company: co.id, company_name: co.name, manual: co.kind === 'manual', stage: r.stage, account: co.account, collected: S.collect[b.p_order] || 0, recorded: !!rec, done: null });
    if (co.kind !== 'manual') return no(400, '22023', 'invalid: carrier');
    if (r.stage !== 'delivered') return no(400, '22023', 'invalid: stage');
    if (rec) return no(409, '23505', 'invalid: recorded');
    if (b.p_bearer === 'ibtekr' && !(Number(b.p_cost) > 0)) return no(400, '22023', 'invalid: cost');
    const m = { order_id: Number(b.p_order), started_at: r.started_at, cost: Number(b.p_cost), bearer: b.p_bearer, account: b.p_account, collected: Number(b.p_collected) };
    S.money.push(m);
    return json(200, { id: S.money.length, move: m.collected > 0 ? 9000 + S.money.length : null, expense: m.bearer === 'ibtekr' ? 8000 + S.money.length : null });
  }
  // 0240 (task 6): Bosta's Wednesday transfer — the week's numbers (accounts.view) and «حولت» once (accounts.add = F)
  // 0267: the recorded transfers' count (the Bosta card asks whether the opening one is still to do) and the opening transfer
  if (path === '/rest/v1/bosta_cashouts') {
    if (!u) return json(401, { code: '42501', message: 'permission denied' });
    return c.route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-type': 'application/json', 'content-range': '0-' + Math.max(0, S.cash.length - 1) + '/' + S.cash.length }, body: method === 'HEAD' ? '' : JSON.stringify(S.cash.map((x) => ({ week: x.week }))) });
  }
  if (path === '/rest/v1/rpc/bosta_cashout_open') {
    const no = (status, code, message) => json(status, { code, details: null, hint: null, message });
    if (!u) return no(401, '42501', 'permission denied');
    if (!isAdmin(u)) return no(403, '42501', 'not allowed');
    const b = c.body() || {}; S.calls.push({ fn: 'bosta_cashout_open', args: b });
    if (S.cash.length) return no(409, '23505', 'invalid: recorded');
    const bal = S.bostaBalance || 0; if (!(bal > 0)) return no(400, '22023', 'invalid: balance');
    // 0274: the amount typed (≤ the balance) or the whole balance; what stays is left in «حساب بوسطة»
    const amount = b.p_amount == null ? bal : Number(b.p_amount); if (!(amount > 0) || amount > bal) return no(400, '22023', 'invalid: amount');
    const week = cairoDay();
    S.cash.push({ week, amount, expected: bal, account: b.p_account, at: new Date().toISOString(), opening: true });
    S.bostaBalance = Math.round((bal - amount) * 100) / 100;
    return json(200, { week, move: 7000 + S.cash.length, amount, balance: bal, left: S.bostaBalance });
  }
  if (path === '/rest/v1/rpc/bosta_balance') {
    if (!u) return json(401, { code: '42501', message: 'permission denied' });
    if (!(isAdmin(u) || hasPerm(u, 'accounts.view') !== 'N')) return json(403, { code: '42501', message: 'not allowed' });
    return json(200, S.bostaBalance || 0);
  }
  const cash = /^\/rest\/v1\/rpc\/(bosta_cashout_info|bosta_cashout_set)$/.exec(path);
  if (cash) {
    const no = (status, code, message) => json(status, { code, details: null, hint: null, message });
    if (!u) return no(401, '42501', 'permission denied');
    const b = c.body() || {}; S.calls.push({ fn: cash[1], args: b });
    const wk = S.cashWeek || {}; const rec = S.cash.find((x) => x.week === b.p_week);
    if (cash[1] === 'bosta_cashout_info') {
      if (!(isAdmin(u) || hasPerm(u, 'accounts.view') !== 'N')) return no(403, '42501', 'not allowed');
      return json(200, { week: b.p_week, from: wk.from === undefined ? null : wk.from, to: wk.to, amount: wk.amount || 0, net: wk.net === undefined ? (wk.amount || 0) : wk.net, carry: wk.carry || 0, shipments: wk.shipments || 0, recorded: rec ? { amount: rec.amount, account: rec.account, at: rec.at } : null });
    }
    if (!(isAdmin(u) || hasPerm(u, 'accounts.add') === 'F')) return no(403, '42501', 'not allowed');
    if (rec) return no(409, '23505', 'invalid: recorded');
    if (!(Number(b.p_amount) > 0)) return no(400, '22023', 'invalid: amount');
    if (!['حساب البنك', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن'].includes(b.p_account)) return no(400, '22023', 'invalid: account');
    S.cash.push({ week: b.p_week, amount: Number(b.p_amount), account: b.p_account, at: new Date().toISOString() });
    return json(200, { week: b.p_week, move: 7000 + S.cash.length });
  }
  const table = path === '/rest/v1/shipping_companies';
  const rpc = /^\/rest\/v1\/rpc\/(shipping_company_save|shipping_company_delete|shipping_company_order)$/.exec(path);
  if (!table && !rpc) return null;
  const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
  if (!u) return refuse(401, '42501', 'permission denied');
  const sorted = () => S.rows.slice().sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  if (table) {
    if (method !== 'GET') return refuse(403, '42501', 'permission denied');
    const sees = isAdmin(u) || hasPerm(u, 'orders.view') !== 'N' || hasPerm(u, 'accounts.view') !== 'N';
    return json(200, sees ? sorted() : []);
  }
  if (!isAdmin(u)) return refuse(403, '42501', 'not allowed');
  const b = c.body() || {};
  if (rpc[1] === 'shipping_company_save') {
    const p = b.p || {}; const id = p.id ? String(p.id) : null;
    const name = String(p.name || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 40 || /[<>]/.test(name)) return refuse(400, '22023', 'invalid: name');
    const url = p.track_url ? String(p.track_url).trim() : null; if (url && (url.length > 300 || !URL_RE.test(url))) return refuse(400, '22023', 'invalid: track_url');
    const acc = p.account || 'حساب البنك'; if (!ACCOUNTS.includes(acc)) return refuse(400, '22023', 'invalid: account');
    const logo = p.logo || null; if (logo && (logo.length > 40000 || !LOGO_RE.test(logo))) return refuse(400, '22023', 'invalid: logo');
    if (S.rows.some((r) => r.name.trim().toLowerCase() === name.toLowerCase() && r.id !== id)) return refuse(409, '23505', 'invalid: name taken');
    const on = p.active !== false;
    if (!id) {
      const nid = 'c' + String(++S.seq).padStart(6, '0');
      S.rows.push({ id: nid, name, kind: 'manual', logo, track_url: url, account: acc, active: on, builtin: false, sort: S.rows.reduce((m, r) => Math.max(m, r.sort + 1), 0) });
      return json(200, nid);
    }
    const r = S.rows.find((x) => x.id === id); if (!r) return refuse(404, 'P0002', 'not found');
    Object.assign(r, { name, logo, track_url: url, account: acc, active: on });
    return json(200, id);
  }
  if (rpc[1] === 'shipping_company_delete') {
    const id = String(b.p_id || ''); const r = S.rows.find((x) => x.id === id); if (!r) return refuse(404, 'P0002', 'not found');
    if (r.builtin) return refuse(400, '22023', 'invalid: builtin');
    if (S.inUse.has(id)) return refuse(409, '23503', 'in_use');
    S.rows = S.rows.filter((x) => x.id !== id); return json(204, null);
  }
  const ids = Array.isArray(b.p_ids) ? b.p_ids : []; if (!ids.length) return refuse(400, '22023', 'invalid: ids');
  ids.forEach((id, i) => { const r = S.rows.find((x) => x.id === id); if (r) r.sort = i; });
  return json(204, null);
}
