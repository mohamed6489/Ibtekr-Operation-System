// A withdraw request on Dokan for one maker, made by the system — shared by woo-sync `withdraw_create` (a member's «اعمل طلب سحب على
// Dokan») and the portal's withdrawal request (Safwat 29 Dec: «لما مبتكر يعمل طلب سحب من لوحة المبتكرين … يظهر طلب سحب في الحسابات
// عندي حسابات المبتكرين»). The request is made pending: the accounts page approves or rejects it as it does any request. The caller
// checks WOO_PUSH_ENABLED and who may ask; nothing of the bank account is read into a log or the mirror (only whether it has a number).
import { WooError } from './woo-api.js';
import { upsertRows } from './db.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const wooId = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
const numOrNull = (v) => { const t = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''; return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null; };
const strOrNull = (v, max = 40) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const localTs = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?/.test(v.trim()) ? v.trim().slice(0, 19).replace('T', ' ') : null);

/** A Dokan withdraw request → a dokan_withdrawals row (an allow-list: no details, no bank, no ip, no note), or null.
 * @param {any} w @param {(store: number) => string | null} vendorOf */
export function mapWithdrawal(w, vendorOf) {
  const id = wooId(w?.id);
  const store = wooId(isObj(w?.user) ? w.user.id : w?.user_id);
  if (id === null || store === null) return null;
  return { id, woo_vendor_id: store, vendor_id: vendorOf(store), amount: numOrNull(w.amount), charge: numOrNull(w.charge), receivable: numOrNull(w.receivable),
    status: strOrNull(w.status, 20) ?? 'unknown', method: strOrNull(w.method, 40), requested_at: localTs(w.created ?? w.date) };
}

/**
 * Makes the request: one pending at a time per store, never more than his Dokan balance read now, a bank account on the store, then
 * POST dokan/v1/withdraw (bank) and the row mirrored at once. `amount` null = the whole balance.
 * → { ok: true, row } | { ok: false, reason: 'pending_exists' | 'no_balance' | 'over_balance' | 'no_bank' | 'refused', … }
 * @param {any} args @returns {Promise<any>}
 */
export async function dokanWithdraw({ db, woo, vendorId, store, amount, note, now }) {
  const { data: open, error: openErr } = await db.from('dokan_withdrawals').select('id').eq('woo_vendor_id', store).eq('status', 'pending');
  if (openErr) throw new Error(`dokan_withdrawals: ${openErr.message}`);
  if ((open ?? []).length) return { ok: false, reason: 'pending_exists', id: Number(open[0].id) };
  const { data: stats } = await woo.get(`dokan/v1/stores/${store}/stats`);
  const balance = numOrNull(isObj(stats) && isObj(stats.others) ? stats.others.balance : null);
  if (balance === null || balance <= 0) return { ok: false, reason: 'no_balance', balance };
  // whole piasters, never above the balance — and 5155.40 × 100 is 515539.99999999994 in floats, so the floor takes a hair first
  // (Safwat 29 Dec: a request for his whole 5,155.40 was refused «over_balance» against 5,155.39)
  const top = Math.floor(balance * 100 + 1e-6) / 100;
  if (amount !== null && amount > top) return { ok: false, reason: 'over_balance', balance: top };
  // Dokan refuses a bank request for a store with no bank account in its payment settings (the owner 16 Nov)
  const { data: shop } = await woo.get(`dokan/v1/stores/${store}`);
  const bank = isObj(shop) && isObj(shop.payment) && isObj(shop.payment.bank) ? shop.payment.bank : null;
  const has = (k) => !!bank && String(bank[k] ?? '').trim() !== '';
  if (!has('ac_number') && !has('iban')) return { ok: false, reason: 'no_bank' };
  let created;
  try {
    created = (await woo.post('dokan/v1/withdraw', { user_id: store, amount: amount ?? top, method: 'bank', note })).data;
  } catch (e) {
    if (e instanceof WooError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 403) {
      // Dokan's own code from the answer's excerpt, and only the kind of refusal — never its text
      const code = (/"code"\s*:\s*"([a-z0-9_]{1,60})"/i.exec(String(e.message)) ?? [])[1] ?? String(e.status);
      const msg = String(e.message); const hint = /minimum|maximum|greater than|less than|at least|limit/i.test(msg) ? 'limit' : /method|payment/i.test(msg) ? 'method' : /balance|insufficient|enough/i.test(msg) ? 'balance' : null;
      return { ok: false, reason: 'refused', code, ...(hint ? { hint } : {}) };
    }
    throw e;
  }
  const row = isObj(created) ? mapWithdrawal(created, () => vendorId) : null;
  if (!row) throw new Error('withdraw: the answer carries no request');
  const { bad } = await upsertRows(db, 'dokan_withdrawals', [{ ...row, synced_at: now }], 'id');
  if (bad.length) throw new Error('dokan_withdrawals: the new request was not mirrored');
  return { ok: true, row };
}
