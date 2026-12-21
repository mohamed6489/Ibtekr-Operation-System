// Shipping plan decision 36 (Safwat 19 Dec — «مرحلتين»): a Bosta shipment reads «Pickup requested» the moment it is created, before
// anybody asked a courier to come; «ابعت لبوسطة» never asks one. So the 30-minute pull tells the two apart by Bosta's own open pickup
// requests (GET pickups/search — docs.bosta.co/api/api.yaml), read only:
//   · stage «label» («اتسجّلت — لسه مفيش بيك أب»): Bosta's word is still the first one and no open pickup covers the shipment;
//   · stage «waiting» («مستني المندوب»): an open pickup covers it — one at our own location (any pickup not at a maker's location: our
//     «بيك أب» rows say which locations are makers' — bosta_pickups.location_id) for «ابعت لبوسطة» and the site's plugin, or the pickup our
//     own «بيك أب» made for it (bosta_pickups.deliveries / pickup_id).
// A pickup covers a shipment when it is still open and its day is on or after the shipment's first day (Cairo). Nothing is read or written
// about a customer: ids, states and days only. Pure — supabase/functions/_shared/bosta-pickup.ts runs it.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const ID = /^[A-Za-z0-9_-]{1,40}$/;
// Bosta's own pickup states that still mean «a courier is coming» (the documented ones: Requested · Route Assigned · Picking up; the
// rest — Picked up, Canceled, Exception … — do not); lower case, spaces folded
export const PICKUP_OPEN = Object.freeze(['requested', 'route assigned', 'picking up', 'pending', 'scheduled', 'rescheduled', 'in progress']);
// Bosta's delivery words that say nothing about a courier yet (STAGE_OF: label / waiting) — only these rows are decided here
export const FIRST_WORDS = Object.freeze(['created', 'pending', 'new', 'pickup requested']);
const fold = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
export const pickupOpen = (state) => PICKUP_OPEN.includes(fold(state));
const pad = (n) => String(n).padStart(2, '0');
const cairoDay = (t) => { const d = new Date(t); if (Number.isNaN(d.getTime())) return ''; try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch { return d.toISOString().slice(0, 10); } };
// «6/5/2021, 00:00:00» (Bosta's example: month / day / year) or an ISO time → YYYY-MM-DD; anything else → ''
export function pickupDay(v) {
  if (typeof v !== 'string' || !v.trim()) return '';
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v.trim());
  if (m) { const mo = Number(m[1]); const d = Number(m[2]); return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? m[3] + '-' + pad(mo) + '-' + pad(d) : ''; }
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return /T/.test(v) ? cairoDay(v) : v.slice(0, 10);
  return '';
}
// GET pickups/search → [{ id, puid, location, state, day, open }]
export function pickupsOf(body) {
  const d = isObj(body) ? body.data : null;
  const list = isObj(d) && Array.isArray(d.list) ? d.list : Array.isArray(d) ? d : [];
  return list.filter((p) => isObj(p) && typeof p._id === 'string' && ID.test(p._id)).map((p) => ({
    id: p._id, puid: typeof p.puid === 'string' && ID.test(p.puid) ? p.puid : '',
    location: typeof p.businessLocationId === 'string' && ID.test(p.businessLocationId) ? p.businessLocationId : '',
    state: fold(p.state).slice(0, 40), day: pickupDay(p.scheduledDate), open: pickupOpen(p.state),
  }));
}
// GET pickups/search → how many pickups Bosta has in all (data.total), or null when it does not say
export function pickupTotal(body) {
  const d = isObj(body) ? body.data : null;
  const t = isObj(d) ? Number(d.total) : NaN;
  return Number.isFinite(t) && t >= 0 ? Math.floor(t) : null;
}
// the makers' locations: every location our own «بيك أب» rows went from (bosta_pickups.location_id)
export const makerLocsOf = (rows) => new Set((Array.isArray(rows) ? rows : []).filter((r) => isObj(r) && typeof r.location_id === 'string' && ID.test(r.location_id)).map((r) => r.location_id));
// our own «بيك أب» rows → { [delivery id]: pickup id } (only the ones Bosta took — pickup_id set)
export function oursOf(rows) {
  const out = {};
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!isObj(r) || typeof r.pickup_id !== 'string' || !ID.test(r.pickup_id)) continue;
    const ds = Array.isArray(r.deliveries) ? r.deliveries : [];
    for (const d of ds) if (isObj(d) && typeof d.delivery === 'string' && ID.test(d.delivery)) out[d.delivery] = r.pickup_id;
    if (typeof r.delivery_id === 'string' && ID.test(r.delivery_id)) out[r.delivery_id] = r.pickup_id;
  }
  return out;
}
// is this shipment covered by an open pickup? row: { delivery_id, started_at }
export function covered(row, pickups, makerLocs, ours) {
  const from = cairoDay(row && row.started_at);
  const fits = (p) => p.open && (!p.day || !from || p.day >= from);
  const mine = ours && row && ours[row.delivery_id];
  if (mine && pickups.some((p) => fits(p) && (p.id === mine || p.puid === mine))) return true;
  const makers = makerLocs instanceof Set ? makerLocs : new Set();
  return !mine && pickups.some((p) => fits(p) && !!p.location && !makers.has(p.location));
}
// the rows (open Bosta shipments whose word is still a first word, at «label» / «waiting») → the stage each should be at, the changed ones
export function pickupPlan(rows, pickups, makerLocs, ours) {
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!isObj(r) || r.finished_at || !['label', 'waiting'].includes(r.stage) || !FIRST_WORDS.includes(fold(r.carrier_state))) continue;
    const want = covered(r, pickups, makerLocs, ours) ? 'waiting' : 'label';
    if (want !== r.stage) out.push({ order_id: r.order_id, stage: want });
  }
  return out;
}

// ship-money-pickup ج4 (Safwat 15 / 19 Dec — decision 22, 0269): when Bosta's courier picked up a maker's pickup, the products it carries
// (bosta_pickups.item_ids — the maker's own lines) move once: a one-maker order's to «تم الشحن للعميل» (the waybill goes to the customer),
// a group order's to «تم الشحن للمخزن» (it comes to the warehouse first). Only a line still before shipping moves — a cancelled one, one
// shipped or in the warehouse already, or a team-added status stays as it is.
export const LINE_MOVABLE = Object.freeze(['', 'غير مؤكد', 'مؤكد', 'قيد التنفيذ', 'جاهز للشحن من المبتكر للعميل', 'جاهز للشحن من المبتكر للمخزن']);
export const pickedUp = (state) => fold(state) === 'picked up';
// our rows whose pickup Bosta says is picked up, lines not moved yet → [{ id, item_ids }]
export function linesDue(rows, pickups) {
  const got = (Array.isArray(pickups) ? pickups : []).filter((p) => isObj(p) && pickedUp(p.state));
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!isObj(r) || r.lines_done_at || r.source === 'warehouse' || typeof r.pickup_id !== 'string' || !ID.test(r.pickup_id)) continue;
    const ids = (Array.isArray(r.item_ids) ? r.item_ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length || !got.some((p) => p.id === r.pickup_id || p.puid === r.pickup_id)) continue;
    out.push({ id: r.id, item_ids: ids });
  }
  return out;
}
// the pickup's lines + every live line of their orders → [{ id, status }] to write
export function linePlan(ids, lines) {
  const all = (Array.isArray(lines) ? lines : []).filter((l) => isObj(l) && !l.removed && !l.dropped_at);
  const makers = new Map();
  for (const l of all) {
    if (l.status === 'ملغي' || !l.vendor_id) continue;
    const s = makers.get(l.order_id) ?? new Set(); s.add(l.vendor_id); makers.set(l.order_id, s);
  }
  const want = new Set((Array.isArray(ids) ? ids : []).map(Number));
  const out = [];
  for (const l of all) {
    if (!want.has(Number(l.id)) || !LINE_MOVABLE.includes(l.status ?? '')) continue;
    out.push({ id: Number(l.id), status: (makers.get(l.order_id)?.size ?? 1) > 1 ? 'تم الشحن للمخزن' : 'تم الشحن للعميل' });
  }
  return out;
}
// د2 (decision 27): our warehouse pickups Bosta says are picked up, not handled yet → [row ids] (bosta_warehouse_shipped does the rest)
export function warehouseDue(rows, pickups) {
  const got = (Array.isArray(pickups) ? pickups : []).filter((p) => isObj(p) && pickedUp(p.state));
  return (Array.isArray(rows) ? rows : []).filter((r) => isObj(r) && r.source === 'warehouse' && !r.lines_done_at && typeof r.pickup_id === 'string' && ID.test(r.pickup_id)
    && got.some((p) => p.id === r.pickup_id || p.puid === r.pickup_id)).map((r) => r.id);
}

// 0279 (decision 13 — Safwat 21 Dec): every pickup Bosta's courier picked up on the account (ours or one made on Bosta itself) costs
// the pickup fee in «حساب بوسطة» — once a pickup, from FEES_FROM (Cairo; before it was set right by hand from Bosta's statement).
// → [{ id, day }] not recorded yet (recorded = the bosta_pickup_fees ids already there)
export const FEES_FROM = '2026-12-22';
export function feesDue(pickups, recorded) {
  const have = new Set((Array.isArray(recorded) ? recorded : []).map(String));
  const out = [];
  for (const p of Array.isArray(pickups) ? pickups : []) {
    if (!isObj(p) || !pickedUp(p.state) || typeof p.id !== 'string' || !ID.test(p.id) || have.has(p.id)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.day || '') || p.day < FEES_FROM) continue;
    have.add(p.id); out.push({ id: p.id, day: p.day });
  }
  return out;
}
