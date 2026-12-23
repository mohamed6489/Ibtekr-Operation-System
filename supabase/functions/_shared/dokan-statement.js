// The maker's Dokan statement, read from Dokan per maker and never stored — shared by woo-sync `statement` (the accounts page) and the
// portal's `ledger` (the maker portal v2, decision 8): the same rows on both sides. The caller passes the database and a woo client
// (`wooApi`); only reads go to Dokan. Moved here from woo-sync unchanged (23 Dec).
import { WooError } from './woo-api.js';
import { wooId } from './woo-write.js';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const numOrNull = (v) => { const t = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''; return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null; };
const localTs = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?/.test(v.trim()) ? v.trim().slice(0, 19).replace('T', ' ') : null);
export const STATEMENT_MAX_PAGES = 10;

// Safwat 20 Dec (the live test of IB-184405): dokan/v1/vendor/reports/statement takes no vendor — it always answers the
// statement of the store whose keys we hold, so every maker showed the same rows. The maker's own statement is rebuilt from what
// Dokan answers per maker (read-only, not stored): his orders from the admin log (admin/report-logs?vendor_id — what Dokan
// credited him, `vendor_earning`, on a completed order; the day it was completed from our order log, else the log's own day) and
// his approved withdraw requests (reports/withdraws?user_id). The admin log does not reach a maker's old orders (the live check:
// a maker's withdrawals outran the earnings it lists), so the balance is read back from his balance on Dokan now: a row's balance
// = now − what the rows after it moved; the opening row = now − every row from `from` on (balanceAtEnd's own rule).
const DONE_STATUS = /(^|-)completed$/;
const WD_APPROVED = (s) => s === 1 || s === '1' || s === 'approved';
const STATEMENT_LOG_PAGES = 30;
const STATEMENT_LEAD_DAYS = 120; // an order placed this long before `from` can still be completed in the range
export function statementRows({ logs = [], withdraws = [], doneOn = new Map(), store, from, to, now }) {
  const all = [];
  const seen = new Set();
  for (const r of logs) {
    if (!isObj(r) || wooId(r.vendor_id) !== store || !DONE_STATUS.test(String(r.order_status ?? '').trim())) continue;
    const ref = wooId(r.order_id);
    if (ref !== null) { if (seen.has(ref)) continue; seen.add(ref); }
    const debit = Math.round((numOrNull(r.vendor_earning) ?? 0) * 100) / 100;
    all.push({ date: (ref !== null && doneOn.get(ref)) || localTs(r.date), type: 'dokan_orders', title: ref !== null ? `Order #${ref}` : 'Order', debit, credit: 0, ref });
  }
  for (const w of withdraws) {
    if (!isObj(w) || wooId(w.user_id) !== store || !WD_APPROVED(w.status)) continue;
    const id = wooId(w.id);
    all.push({ date: localTs(w.date), type: 'dokan_withdraw', title: id !== null ? `Withdraw #${id}` : 'Withdraw', debit: 0, credit: Math.round((numOrNull(w.amount) ?? 0) * 100) / 100, ref: id });
  }
  const day = (r) => (typeof r.date === 'string' ? r.date.slice(0, 10) : '');
  const since = all.filter((r) => day(r) >= from).sort((a, b) => (String(a.date) < String(b.date) ? -1 : String(a.date) > String(b.date) ? 1 : 0));
  const moved = since.reduce((t, r) => t + r.debit - r.credit, 0);
  const r2 = (n) => Math.round(n * 100) / 100;
  let bal = now === null ? null : r2(now - moved);
  const rows = [{ date: from, type: 'opening_balance', title: 'Opening Balance', debit: 0, credit: 0, balance: bal, ref: null }];
  for (const r of since) {
    if (bal !== null) bal = r2(bal + r.debit - r.credit);
    if (day(r) <= to) rows.push({ ...r, balance: bal });
  }
  return { rows };
}
// a Dokan order id (the maker's sub-order, or the order itself) → the Cairo day + time it became «مكتمل» in our order log
export async function completedOn(db, refs) {
  const out = new Map();
  const cairo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const local = (iso) => { const p = Object.fromEntries(cairo.formatToParts(new Date(iso)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`; };
  for (let i = 0; i < refs.length; i += 200) {
    const part = refs.slice(i, i + 200);
    const { data: subs, error: e1 } = await db.from('sub_orders').select('woo_order_id, order_id').in('woo_order_id', part);
    if (e1) throw new Error(`sub_orders: ${e1.message}`);
    const parent = new Map((subs ?? []).map((x) => [Number(x.woo_order_id), Number(x.order_id)]));
    const ids = [...new Set(part.map((r) => parent.get(r) ?? r))];
    const { data: ev, error: e2 } = await db.from('order_events').select('order_id, at').in('order_id', ids).eq('kind', 'status').is('item_id', null).eq('new_value', 'مكتمل').order('at', { ascending: true });
    if (e2) throw new Error(`order_events: ${e2.message}`);
    const last = new Map();
    for (const x of ev ?? []) last.set(Number(x.order_id), String(x.at));
    for (const r of part) { const at = last.get(parent.get(r) ?? r); if (at) out.set(r, local(at)); }
  }
  return out;
}

/** { store, rows, done } for the maker (store = his Dokan store id), or null when he has no store. */
export async function readStatement({ db, woo, store, vendorId, from, to }) {
  if (store === null || store === undefined) return null;
  const logs = [], withdraws = [];
  const lead = new Date(Date.parse(`${from}T00:00:00Z`) - STATEMENT_LEAD_DAYS * 86400000).toISOString().slice(0, 10);
  const a = await woo.eachPage('dokan/v1/admin/report-logs', { vendor_id: store, start_date: lead }, (page) => { logs.push(...page.filter(isObj)); }, { maxPages: STATEMENT_LOG_PAGES });
  const b = await woo.eachPage('dokan/v1/reports/withdraws', { user_id: store }, (page) => { withdraws.push(...page.filter(isObj)); }, { maxPages: STATEMENT_MAX_PAGES });
  const refs = [...new Set(logs.filter((r) => wooId(r.vendor_id) === store).map((r) => wooId(r.order_id)).filter((n) => n !== null))];
  const doneOn = await completedOn(db, refs);
  // his balance on Dokan now, read live (the mirror is an hour old at most — the fallback)
  let now = null;
  try { const { data } = await woo.get(`dokan/v1/stores/${store}/stats`); now = isObj(data) && isObj(data.others) ? numOrNull(data.others.balance) : null; } catch (e) { if (!(e instanceof WooError)) throw e; }
  if (now === null) { const { data: bal } = await db.from('dokan_balances').select('balance').eq('vendor_id', vendorId).maybeSingle(); now = bal ? numOrNull(bal.balance) : null; }
  const { rows } = statementRows({ logs, withdraws, doneOn, store, from, to, now });
  return { store, rows, done: a.done && b.done };
}
