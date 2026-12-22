// bosta-rate: the customer's delivery success rate on Bosta — «نسبة نجاح استلام العميل» (Safwat 22 Dec;
// docs/superpowers/plans/2026-12-22-bosta-rate.md). The request is the one the site's Bosta plugin sends at checkout (bosta-woocommerce
// 4.5.7 — includes/class-bosta-consignee-ranking.php, since 4.2.0 «customer ranking system to display customer acceptance rates»):
//   POST {BOSTA_API}/consignee/ranking  { phoneNumbers: ['+201xxxxxxxxx', …] }  with the business key in `authorization`
//   → { success: true, data: { consigneesRanking: [{ consigneePhone: '+201xxxxxxxxx', deliverySuccessRate: 85 }] } }
// A phone Bosta does not list has no history on Bosta (the plugin's «New customer» — «جديد على بوسطة» here). The route is not in
// Bosta's public reference (docs.bosta.co/api/api.yaml): the plugin is the source, so an answer of another shape is «failed», never
// guessed.
// Safwat's rules (decisions 1–4): an order takes the rate when it comes and keeps it («كل أوردر بنسبته»); the customer holds the latest,
// and a new order of the same phone that moves it up or down carries the arrow (trend) — on the new order and on the customer; a
// customer with no rate is asked once when the screens open him. Pure — woo-sync reads, calls and writes (bosta_rates_put, 0284).
import { phoneOf } from './bosta.js';

export const RATE_PATH = '/consignee/ranking';
export const RATE_BATCH = 20; // phones in one call (the plugin sends one; the body is a list)
export const RATE_RUN = 100; // orders one run reads (oldest first)
export const RATE_TRIES = 6; // calls an order's phone gets before it is «failed» (the poke, then the 30-minute pulls)
export const RATE_STATES = ['rated', 'new', 'none', 'failed'];
// Bosta's «too many» (429) on this route (22 Dec, the first live run: five calls of 20 phones answered, the sixth a minute later got 429 —
// Bosta publishes no limit): the mark in sync_state, and no call on the route for RATE_PAUSE_MS after it — a run stops at the 429 and
// counts no try for the phones it did not ask (decision 8 in the plan)
export const RATE_BUSY = 'bosta_rate_busy';
export const RATE_PAUSE_MS = 90 * 1000;

/** Bosta said «too many» on the route less than RATE_PAUSE_MS ago: the mark ({ at } — sync_state RATE_BUSY) and the time now (ms). */
export function rateBusy(mark, nowMs) {
  const at = isObj(mark) ? Date.parse(String(mark.at ?? '')) : NaN;
  return Number.isFinite(at) && Number.isFinite(nowMs) && nowMs - at < RATE_PAUSE_MS;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** An Egyptian mobile the way the plugin sends it ('+201xxxxxxxxx' — clean_phone_number with the country code 20), else null. */
export function ratePhone(raw) {
  const p = phoneOf(raw);
  return p ? '+2' + p : null;
}

/** The phone's key on our side (cs_customers.phone — norm_phone): '01xxxxxxxxx', else null. */
export const phoneKey = (raw) => phoneOf(raw);

/** The body of one call: the phones once each, at most RATE_BATCH. */
export function rateBody(phones) {
  return { phoneNumbers: [...new Set((Array.isArray(phones) ? phones : []).filter((p) => typeof p === 'string' && p))].slice(0, RATE_BATCH) };
}

/** The phones in calls of RATE_BATCH. */
export function rateBatches(phones) {
  const all = [...new Set((Array.isArray(phones) ? phones : []).filter((p) => typeof p === 'string' && p))];
  const out = [];
  for (let i = 0; i < all.length; i += RATE_BATCH) out.push(all.slice(i, i + RATE_BATCH));
  return out;
}

// a rate Bosta gives: a number 0–100 (two decimals) or null (listed without one)
const rateNum = (v) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : null;
};

/**
 * Every rate Bosta lists for each phone, in its order (a phone listed twice keeps both) → Map ratePhone → [rate | null]; null when the
 * answer is not the known shape (success true and data.consigneesRanking a list). The probe shows it (decision 9).
 */
export function rateEntries(body) {
  if (!isObj(body) || body.success !== true || !isObj(body.data) || !Array.isArray(body.data.consigneesRanking)) return null;
  const m = new Map();
  for (const r of body.data.consigneesRanking) {
    if (!isObj(r)) continue;
    const p = ratePhone(r.consigneePhone);
    if (!p) continue;
    if (!m.has(p)) m.set(p, []);
    m.get(p).push(rateNum(r.deliverySuccessRate));
  }
  return m;
}

/**
 * Bosta's answer → Map ratePhone → rate (a number, or null when listed without one); null when the answer is not the known shape — the
 * caller counts it as a failed call, never as «new». A phone listed more than once takes its FIRST entry, the way the plugin reads it
 * (its loop returns at the first consigneePhone that matches — decision 9).
 */
export function ratesOf(body) {
  const all = rateEntries(body);
  if (!all) return null;
  const m = new Map();
  for (const [p, list] of all) m.set(p, list[0]);
  return m;
}

/** One asked phone in a good answer: { state: 'rated', rate } — or 'new' when Bosta does not list it (or lists it with no number). */
export function rateOf(map, phone) {
  const r = map instanceof Map && map.has(phone) ? map.get(phone) : null;
  return typeof r === 'number' ? { state: 'rated', rate: r } : { state: 'new', rate: null };
}

/** The arrow: 'up' / 'down' when both are numbers that differ at one decimal; null for the first rate, the same, a new customer. */
export function trendOf(prev, next) {
  if (typeof prev !== 'number' || typeof next !== 'number') return null;
  const a = Math.round(prev * 10); const b = Math.round(next * 10);
  return b > a ? 'up' : b < a ? 'down' : null;
}

/**
 * The writes of one run (bosta_rates_put).
 * orders   — the orders waiting, oldest first: [{ id, phone (raw), tries }]
 * known    — Map phoneKey → the customer's rate now (a number or null) — the arrow's start
 * answers  — Map ratePhone → { state, rate } for every phone a good call answered; a phone missing here was not answered (its call
 *            failed) — its order counts a try and waits, or is «failed» at the last try
 * at       — the run's time (ISO)
 * opt      — { unasked: Set of ratePhone } the phones the run never asked (Bosta was busy — a 429 stopped it): their orders are left as
 *            they are, no try counted (counts.later)
 * → { orders: [{ id, rate, state, trend, at, tries }], customers: [{ phone, rate, state, trend, at, order_id }], counts }
 * Each order's arrow is against the customer's rate before it (the run goes oldest first, so a customer's two new orders compare in
 * turn); the customer takes the last of its orders — the order id says which (the RPC writes the customer only when it wrote that order).
 */
export function ratePlan(orders, known, answers, at, opt) {
  const now = (known instanceof Map ? known : new Map());
  const got = answers instanceof Map ? answers : new Map();
  const unasked = isObj(opt) && opt.unasked instanceof Set ? opt.unasked : null;
  const latest = new Map(now); // phoneKey → rate, moving as the run goes
  const out = []; const cust = new Map(); const counts = { rated: 0, new: 0, none: 0, waiting: 0, failed: 0, later: 0 };
  for (const o of Array.isArray(orders) ? orders : []) {
    if (!isObj(o) || o.id == null) continue;
    const tries = Math.max(0, Math.trunc(Number(o.tries) || 0)) + 1;
    const rp = ratePhone(o.phone); const key = phoneKey(o.phone);
    if (!rp || !key) { out.push({ id: o.id, rate: null, state: 'none', trend: null, at, tries }); counts.none++; continue; }
    if (unasked && unasked.has(rp) && !got.has(rp)) { counts.later++; continue; }
    const a = got.get(rp);
    if (!a) {
      if (tries >= RATE_TRIES) { out.push({ id: o.id, rate: null, state: 'failed', trend: null, at, tries }); counts.failed++; }
      else { out.push({ id: o.id, rate: null, state: null, trend: null, at: null, tries }); counts.waiting++; }
      continue;
    }
    const prev = latest.has(key) ? latest.get(key) : null;
    const trend = a.state === 'rated' ? trendOf(prev, a.rate) : null;
    out.push({ id: o.id, rate: a.state === 'rated' ? a.rate : null, state: a.state, trend, at, tries });
    counts[a.state === 'rated' ? 'rated' : 'new']++;
    if (a.state === 'rated') latest.set(key, a.rate);
    // a «new» answer after a rated one keeps the customer's number (Bosta does not forget a history)
    if (a.state === 'rated' || !(typeof prev === 'number')) cust.set(key, { phone: key, rate: a.state === 'rated' ? a.rate : null, state: a.state, trend, at, order_id: o.id });
  }
  return { orders: out, customers: [...cust.values()], counts };
}

/**
 * The one ask of a customer with no rate (no order — the RPC writes it only while the customer has none): the row by the customer's id
 * from the answer; no answer = the customer has no Egyptian mobile («none» — never asked again).
 */
export function askRow(id, answer, at) {
  if (typeof id !== 'string' || !id) return null;
  if (!isObj(answer)) return { id, phone: null, rate: null, state: 'none', trend: null, at, order_id: null };
  return { id, phone: null, rate: answer.state === 'rated' ? answer.rate : null, state: answer.state === 'rated' ? 'rated' : 'new', trend: null, at, order_id: null };
}
