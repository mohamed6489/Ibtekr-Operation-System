// woo-core: the pure WooCommerce / Dokan sync core shared by the woo-webhook and woo-sync Edge Functions.
// Contract: plain ESM with no imports, loaded unchanged by Deno (the Edge Functions) and Node (node:test). Standard
// JS and Web APIs only (crypto.subtle, TextEncoder, btoa); no I/O, no clock (the caller passes `now`),
// deterministic, inputs never mutated and never aliased by the output. Rows use the column names of 0007_orders.sql
// (+ 0011_vendors: vendors.joined_at from the store's `registered`, order_items.commission_rate / commission_fee from
// the line's _dokan_commission_rate / _dokan_additional_fee — the site's own commission on that line; + 0330: order_items.design_id).
// `raw` is built from allow-lists, never by deleting known-bad keys, so nothing personal can reach it through a field
// nobody listed: the RAW_* fields below (scalars only), billing / shipping cut to city/state/postcode/country, order
// meta cut to META_KEEP, line_items as `{ id, _dokan_* meta }`, and fixed fields for shipping/coupon/fee/tax lines and
// refunds (no fee names, no refund reasons, no meta on those lines); order_items raw = RAW_ITEM + `_dokan_*` meta;
// vendors raw = RAW_STORE + rating. A kept meta value is stored as-is only when it is a scalar; an object / array
// value goes through redactPII first (a deep, redacted copy). redactPII is also exported for callers (logging).
// Phase 3.3 (store data two-way with Dokan): mapStore reads the whole dokan/v1/stores payload (decision 1), and the
// store-sync helpers below it — SYNC_FIELDS, storeSnapshot, diffStore (decision 3 / 4 a), commissionOf /
// toDokanCommission (decision 2), toDokanStore (the PUT body of push_vendor, decision 4 b) — are pure like the rest.
// Phase 3.5 (the bank two-way): mapStore reads payment.bank (BANK_KEYS) — never paypal or any other method — as `bank`,
// kept in memory only; the snapshot and the comparison see its SHA-256 digest (bankDigest), never a value.

export const START_DATE = '2026-08-14'; // the owner 19 Nov: «هات الاوردرات من 14 اغسطس» (was 2026-10-01)
export const OPEN_WOO = ['processing', 'pending', 'on-hold'];
// Woo slug → system status for a slug with no status_map row (none today: `failed` has its own row «فشل» since 0009).
// phase 9 (Safwat 24 Nov): «delivery-completed» — an old status no longer registered on the site (4 orders, Feb–Apr 2026) — is «مكتمل»
export const WOO_FALLBACK = { 'delivery-completed': 'مكتمل' };
// Order meta kept in raw (a trailing * is a prefix); every other key is removed, not redacted — staging carries
// phones (bosta_customer_phone), Facebook ids and user agents in meta.
export const META_KEEP = [
  '_dokan_*', 'bosta_delivery_id', 'bosta_tracking_number', 'bosta_status', 'bosta_sync_status', 'wpml_language',
  '_wc_order_attribution_source_type', '_wc_order_attribution_utm_source', '_wc_order_attribution_utm_medium',
  '_wc_order_attribution_utm_campaign',
];

const REDACTED = '<redacted>';
// Same key rule as tools/woo-probe.mjs (Task 1): a personal field as a whole key or a suffix, with any qualifier.
const PII_KEY = /(^|_)(first_name|last_name|email|phone|company|note|address)(_\w+)?$/i;
// raw allow-lists (orders and sub-orders; order_items; vendors).
const RAW_SCALARS = ['id', 'number', 'status', 'currency', 'total', 'subtotal', 'total_tax', 'shipping_total', 'discount_total',
  'payment_method', 'payment_method_title', 'created_via', 'date_created_gmt', 'date_modified_gmt', 'date_paid_gmt',
  'date_completed_gmt', 'parent_id', 'customer_id', 'cart_hash'];
const RAW_ADDRESS = ['city', 'state', 'postcode', 'country'];
const RAW_LISTS = {
  shipping_lines: ['id', 'method_id', 'method_title', 'total'], coupon_lines: ['id', 'code', 'discount'],
  fee_lines: ['id', 'total'], tax_lines: ['id', 'rate_code', 'tax_total'], refunds: ['id', 'total'],
};
const RAW_ITEM = ['id', 'product_id', 'variation_id', 'name', 'sku', 'quantity', 'price', 'subtotal', 'subtotal_tax', 'total',
  'total_tax', 'tax_class', 'parent_name'];
const RAW_STORE = ['id', 'store_name', 'shop_url', 'enabled', 'registered', 'featured', 'trusted'];
// The store fields synced in both directions (decision 1 of phase 3.3; the commission of decision 2 as `rate` =
// { rate, flat } and `category_rates` = [{ woo_category_id, rate, flat }]). Also the names push_vendor accepts in
// `fields` and the keys of vendors.woo_snapshot / push_pending.
export const SYNC_FIELDS = ['name', 'phone', 'email', 'contact_name', 'address_parts', 'social', 'status', 'rate', 'category_rates', 'bank'];
export const ADDRESS_KEYS = ['street_1', 'street_2', 'city', 'state', 'zip', 'country'];
export const SOCIAL_KEYS = ['fb', 'instagram', 'twitter', 'youtube', 'linkedin', 'pinterest', 'threads', 'flickr'];
// Dokan's payment.bank keys (phase 3.5, decision 1), in this order for the digest.
export const BANK_KEYS = ['ac_name', 'ac_number', 'ac_type', 'bank_name', 'bank_addr', 'routing_number', 'iban', 'swift'];
// On the first run (no snapshot yet, or a snapshot from before the field existed) these fields take the site's value even
// when ours is filled: decision 4 a fixes the statuses stored as «نشط» while the store is disabled on the site; the bank
// (phase 3.5, decision 3): the right account is the one on the site — unless the site has none (then ours stays).
const FIRST_RUN_SITE_WINS = ['status', 'bank'];
const DRAFT = ['checkout-draft', 'trash'];
const COMMISSION = { rate: '_dokan_commission_rate', type: '_dokan_commission_type', admin_fee: '_dokan_admin_fee', additional_fee: '_dokan_additional_fee' };
const DEFAULT_STATUS = 'قيد الانتظار'; // only when the map is empty; otherwise its first row
const START_MS = Date.parse(`${START_DATE}T00:00:00Z`);
const CURSOR_OVERLAP_MS = 60 * 1000;
const enc = new TextEncoder();

// ---------------------------------------------------------------- small helpers

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const objs = (v) => (Array.isArray(v) ? v.filter(isObj) : []);
const str = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
export const orNull = (v) => str(v) || null;
const num = (v) => (str(v) === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const wooId = (v) => { const n = num(v); return Number.isInteger(n) && n > 0 ? n : null; };
// Woo's *_gmt dates carry no zone: they are UTC.
const gmtIso = (v) => { const s = str(v); return !s ? null : /(Z|[+-]\d{2}:?\d{2})$/i.test(s) ? s : `${s}Z`; };
const gmtMs = (v) => { const s = gmtIso(v); const ms = s ? Date.parse(s) : NaN; return Number.isFinite(ms) ? ms : null; };
const isoSeconds = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const toIso = (now) => (now instanceof Date ? now.toISOString() : typeof now === 'number' ? new Date(now).toISOString() : orNull(now));
// 'YYYY-MM-DD …' (Dokan's `registered`: a local 'YYYY-MM-DD HH:MM:SS') → its date part when it is a real calendar date,
// else null (no zone shift: the day the store registered is the day the site shows).
const dateOnly = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[ T])/.exec(str(v));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

const metaValue = (meta, key) => objs(meta).find((e) => e.key === key)?.value;
// «اعمل تصميمك» (0330): the design the customer made for this line — the site's own code writes it on the line after asking our server;
// anything that is not a uuid is no design (the line is written all the same)
export const DESIGN_META = '_ibtekr_design_id';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const designOf = (meta) => { const v = str(metaValue(meta, DESIGN_META)).toLowerCase(); return UUID.test(v) ? v : null; };
const hasMeta = (meta, key) => objs(meta).some((e) => e.key === key);
const keeper = (list) => (key) => typeof key === 'string' && list.some((k) => (k.endsWith('*') ? key.startsWith(k.slice(0, -1)) : key === k));
const keepOrderMeta = keeper(META_KEEP);
const keepDokanMeta = keeper(['_dokan_*']);
// A kept meta entry: { id, key, value } with an object / array value redacted (redactPII returns a deep copy).
const cutMeta = (meta, keep) => objs(meta).filter((e) => keep(e.key)).map((e) => ({ id: e.id ?? null, key: e.key, value: isScalar(e.value ?? null) ? e.value ?? null : redactPII(e.value) }));
// Copies only the listed keys whose value is a scalar (an unexpected object under a listed key is not copied).
const isScalar = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => isObj(o) && isScalar(o[k])).map((k) => [k, o[k]]));
const isOn = (v) => v === true || v === 1 || v === '1' || v === 'yes' || v === 'true';

const personName = (p) => `${str(p.first_name)} ${str(p.last_name)}`.trim();
const addressOf = (p) => orNull(`${str(p.address_1)} ${str(p.address_2)}`);

// vendorsByWooId: { [wooVendorId]: uuid } or a Map keyed by number or string.
function vendorUuid(vendorsByWooId, id) {
  if (id === null || !vendorsByWooId || typeof vendorsByWooId !== 'object') return null;
  if (vendorsByWooId instanceof Map) return vendorsByWooId.get(id) ?? vendorsByWooId.get(String(id)) ?? null;
  return Object.hasOwn(vendorsByWooId, id) ? vendorsByWooId[id] ?? null : null;
}

// status_map rows in map order (the sort column when present, else as given).
const rowsOf = (statusMap) => objs(statusMap).sort((a, b) => (num(a.sort) ?? 0) - (num(b.sort) ?? 0));
const dirOf = (row) => row.direction || 'both';

// ---------------------------------------------------------------- privacy

/** Deep copy with every personal-data key's value replaced by "<redacted>" (input untouched). */
export function redactPII(value) {
  if (Array.isArray(value)) return value.map(redactPII);
  if (isObj(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, PII_KEY.test(k) ? REDACTED : redactPII(v)]));
  return value;
}

// An order / sub-order payload as stored in raw (see the header).
function cleanRaw(o) {
  const raw = pick(o, RAW_SCALARS);
  for (const k of ['billing', 'shipping']) if (isObj(o[k])) raw[k] = pick(o[k], RAW_ADDRESS);
  if (Array.isArray(o.meta_data)) raw.meta_data = cutMeta(o.meta_data, keepOrderMeta);
  if (Array.isArray(o.line_items)) raw.line_items = objs(o.line_items).map((li) => ({ id: li.id ?? null, meta_data: cutMeta(li.meta_data, keepDokanMeta) }));
  for (const [k, keys] of Object.entries(RAW_LISTS)) if (Array.isArray(o[k])) raw[k] = objs(o[k]).map((e) => pick(e, keys));
  return raw;
}

const itemRaw = (line) => ({ ...pick(line, RAW_ITEM), meta_data: cutMeta(line.meta_data, keepDokanMeta) });

/**
 * Digits only (Arabic-Indic and Persian digits too). An explicit Egyptian prefix (+20, 0020, 00 20) is replaced by a
 * leading 0 whatever follows (mobiles and landlines); a bare 20 only on a 12-digit number (20 + a 10-digit mobile).
 */
export function normalizePhone(s) {
  const text = str(s)
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0));
  const prefixed = /^\(?\s*(?:\+|00)\s*20(.*)$/s.exec(text);
  if (prefixed) {
    const rest = prefixed[1].replace(/\D/g, '');
    return !rest ? null : rest.startsWith('0') ? rest : `0${rest}`;
  }
  const digits = text.replace(/\D/g, '');
  if (!digits) return null;
  return /^20\d{10}$/.test(digits) ? `0${digits.slice(2)}` : digits;
}

// ---------------------------------------------------------------- webhook signature

const base64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };

// Constant time for equal lengths (the length of a Base64 SHA-256 MAC is public).
function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** X-WC-Webhook-Signature: Base64(HMAC-SHA256(raw body, secret)). false for any empty input; never throws. */
export async function verifySignature(rawBody, signatureHeader, secret) {
  try {
    const body = typeof rawBody === 'string' ? enc.encode(rawBody) : rawBody instanceof Uint8Array ? rawBody : null;
    if (!body?.length || typeof signatureHeader !== 'string' || typeof secret !== 'string' || !secret) return false;
    const given = enc.encode(signatureHeader.trim());
    if (!given.length) return false;
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, body));
    return sameBytes(enc.encode(base64(mac)), given);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- status rules

/**
 * Woo status → system status. A current status whose row is from_system (set by the team; no such row today) is never
 * overwritten: 'unchanged'. Nor is a current status when Woo's slug is the one already stored (currentWooStatus, the
 * order's woo_status in the DB): Woo did not change its status, so a delivery about anything else (a note, an
 * address) keeps the team's status: 'unchanged'. Else the both / from_woo row of that slug (the current status if it
 * is one of them): 'ok'; a slug with only from_system rows: 'unchanged'; WOO_FALLBACK: 'ok'; unknown: the current
 * status (or the map's first) as 'conflict'.
 */
export function incomingStatus(wooStatus, currentSystemStatus, statusMap, currentWooStatus = null) {
  const rows = rowsOf(statusMap);
  const current = orNull(currentSystemStatus);
  const keep = current ?? rows[0]?.system_status ?? DEFAULT_STATUS;
  const currentRow = current && rows.find((r) => r.system_status === current);
  if (currentRow && dirOf(currentRow) === 'from_system') return { status: current, result: 'unchanged' };
  const slug = str(wooStatus);
  const storedSlug = str(currentWooStatus);
  if (current && storedSlug && slug === storedSlug) return { status: current, result: 'unchanged' };
  const matches = slug ? rows.filter((r) => r.woo_status === slug) : [];
  const usable = matches.filter((r) => ['both', 'from_woo'].includes(dirOf(r)));
  // 0095: an added status (row.base) shares a slug with its base — the base wins unless the order is in the added one already
  if (usable.length) return { status: (usable.find((r) => r.system_status === current) ?? usable.find((r) => !r.base) ?? usable[0]).system_status, result: 'ok' };
  if (matches.length) return { status: keep, result: 'unchanged' };
  if (Object.hasOwn(WOO_FALLBACK, slug)) return { status: WOO_FALLBACK[slug], result: 'ok' };
  return { status: keep, result: 'conflict' };
}

/** System status → the Woo slug to push, or null (= not pushed): a both / from_system row with a slug. */
export function outgoingWooStatus(systemStatus, statusMap) {
  const rows = rowsOf(statusMap);
  const row = rows.find((r) => r.system_status === systemStatus);
  if (row && !row.woo_status && row.base) return outgoingWooStatus(row.base, statusMap); // 0095: an added status with no slug of its own → its base's
  return row && row.woo_status && ['both', 'from_system'].includes(dirOf(row)) ? row.woo_status : null;
}

/** 0095: a system status → { status, status_custom }: an added status (its status_map row has a base) is stored as its base plus
 * itself in status_custom; any other status is itself with no status_custom. */
export function splitStatus(systemStatus, statusMap) {
  const row = rowsOf(statusMap).find((r) => r.system_status === systemStatus);
  return row && row.base ? { status: row.base, status_custom: row.system_status } : { status: systemStatus, status_custom: null };
}

// ---------------------------------------------------------------- mapping

export const isSubOrder = (wooOrder) => (num(wooOrder?.parent_id) ?? 0) > 0;

/**
 * A Woo parent order → { order (orders row), items (order_items rows), unknownVendorIds, statusResult }, or
 * { skipped: 'invalid' | 'before_start' | 'after_start' (legacy) | 'draft', order: null, items: [] } (invalid = not an object, no numeric id or
 * no date_created_gmt). ctx (null = {}): statusMap, vendorsByWooId, now, currentStatus / currentWooStatus (the
 * order's status / woo_status in the DB). A line's vendor comes from its own _dokan_vendor_id, else the parent's (a
 * single-vendor parent carries it itself); a multi-vendor parent's line without one gets its maker from the sub-order
 * (woo-write links it by product id).
 */
export function mapOrder(wooOrder, ctx) {
  const { statusMap = [], vendorsByWooId = null, now = null, currentStatus = null, currentWooStatus = null, legacy = false } = ctx ?? {};
  const o = isObj(wooOrder) ? wooOrder : {};
  const created = gmtMs(o.date_created_gmt);
  // legacy (phase 9 — woo-sync legacy_import): the old orders only, the other side of START_DATE — the import never touches an order the
  // sync owns (and so nothing the team entered on it)
  const skipped = wooId(o.id) === null || created === null ? 'invalid'
    : legacy ? (created >= START_MS ? 'after_start' : DRAFT.includes(o.status) ? 'draft' : null)
    : created < START_MS ? 'before_start' : DRAFT.includes(o.status) ? 'draft' : null;
  if (skipped) return { skipped, order: null, items: [], unknownVendorIds: [], statusResult: null };

  const unknown = new Set();
  const vendorOf = (id) => {
    const uuid = vendorUuid(vendorsByWooId, id);
    if (id !== null && uuid === null) unknown.add(id);
    return uuid;
  };
  const parentVendor = wooId(metaValue(o.meta_data, '_dokan_vendor_id'));
  vendorOf(parentVendor);
  const items = objs(o.line_items).map((li) => ({
    id: num(li.id), order_id: num(o.id), product_id: num(li.product_id) || null, sku: orNull(li.sku), name: str(li.name),
    qty: num(li.quantity) ?? 1, total: num(li.total) ?? 0,
    vendor_id: vendorOf(wooId(metaValue(li.meta_data, '_dokan_vendor_id')) ?? parentVendor),
    // the site's commission on this line when the order was placed (decision 4 of phase 3); '' / absent → null
    commission_rate: num(metaValue(li.meta_data, COMMISSION.rate)),
    commission_fee: num(metaValue(li.meta_data, COMMISSION.additional_fee)),
    design_id: designOf(li.meta_data),
    raw: itemRaw(li),
  }));

  const b = isObj(o.billing) ? o.billing : {};
  const s = isObj(o.shipping) ? o.shipping : {};
  const status = incomingStatus(o.status, currentStatus, statusMap, currentWooStatus);
  // phase 9: an old order whose status has no counterpart is left out (never shown as the map's first status), counted 'unmapped'
  if (legacy && status.result === 'conflict') return { skipped: 'unmapped', order: null, items: [], unknownVendorIds: [], statusResult: null };
  const split = splitStatus(status.status, statusMap);
  const order = {
    id: num(o.id), number: str(o.number ?? o.id),
    customer_name: personName(b) || personName(s),
    customer_phone: normalizePhone(b.phone) ?? normalizePhone(s.phone),
    customer_city: orNull(s.city) ?? orNull(b.city),
    customer_address: addressOf(s) ?? addressOf(b),
    customer_state: orNull(s.state) ?? orNull(b.state), // the site's governorate code (EG-01 …); names in woo_states
    payment_method: orNull(o.payment_method), payment_title: orNull(o.payment_method_title),
    status: split.status, status_custom: split.status_custom, woo_status: orNull(o.status),
    total: num(o.total) ?? 0, currency: orNull(o.currency) ?? 'EGP', customer_note: orNull(o.customer_note),
    note: orNull(o.customer_note), // the team's comment starts as the website note (woo-write writes it on insert only)
    placed_at: gmtIso(o.date_created_gmt), woo_updated_at: gmtIso(o.date_modified_gmt), synced_at: toIso(now),
    raw: cleanRaw(o),
  };
  return { order, items, unknownVendorIds: [...unknown], statusResult: status.result };
}

/**
 * A Dokan sub-order (a WC order with parent_id) → { sub (sub_orders row), unknownVendorIds }, or
 * { skipped: 'invalid', sub: null, unknownVendorIds: [] } without a numeric id / parent_id. ctx null = {}.
 */
export function mapSubOrder(wooSubOrder, ctx) {
  const { vendorsByWooId = null } = ctx ?? {};
  const o = isObj(wooSubOrder) ? wooSubOrder : {};
  if (wooId(o.id) === null || wooId(o.parent_id) === null) return { skipped: 'invalid', sub: null, unknownVendorIds: [] };
  const vendor = wooId(metaValue(o.meta_data, '_dokan_vendor_id'));
  const uuid = vendorUuid(vendorsByWooId, vendor);
  const meta = (key) => metaValue(o.meta_data, key);
  const hasCommission = Object.values(COMMISSION).some((key) => hasMeta(o.meta_data, key));
  const sub = {
    order_id: num(o.parent_id), vendor_id: uuid, woo_order_id: num(o.id), woo_status: orNull(o.status), total: num(o.total),
    dokan_earning: num(meta('_dokan_vendor_earning')) ?? num(o.earning),
    commission: hasCommission
      ? { rate: num(meta(COMMISSION.rate)), type: orNull(meta(COMMISSION.type)), admin_fee: num(meta(COMMISSION.admin_fee)), additional_fee: num(meta(COMMISSION.additional_fee)) }
      : null,
    raw: cleanRaw(o),
  };
  return { sub, unknownVendorIds: vendor !== null && uuid === null ? [vendor] : [] };
}

// A six-key / eight-key object of trimmed strings from the site's `address` / `social` (absent → '').
const keyed = (o, keys) => Object.fromEntries(keys.map((k) => [k, isObj(o) ? str(o[k]) : '']));
// An https:// URL (parsed), else null: logo / banner / every social link — a javascript: or http:// value never
// reaches a row, a snapshot or a PUT body.
const httpsUrl = (v) => { const u = str(v); try { return u && new URL(u).protocol === 'https:' ? u : null; } catch { return null; } };
// The eight social links, https:// or '' (the same rule wherever a social object is read: the site's, ours, the body).
const socialOf = (o) => Object.fromEntries(SOCIAL_KEYS.map((k) => [k, isObj(o) ? httpsUrl(o[k]) ?? '' : '']));
// active_payment_methods: an object keyed by method (the usual shape) or a list of names; anything else → [].
const paymentMethods = (v) => (isObj(v) ? Object.keys(v) : Array.isArray(v) ? v.filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim()) : []);

/**
 * A dokan/v1/stores item → vendors row (raw keeps the public store fields only) + `commission` (commissionOf, not a
 * column: woo-write reads it for vendor_rates / vendor_category_rates and the snapshot). status: 'inactive' only when
 * Dokan says so (`enabled` off); the public REST omits `enabled` (seen live, 2026-10-26), so an absent / null flag reads
 * 'active'. joined_at: the date part of `registered`. Phase 3.3 (decision 1): contact_name = first + last name
 * trimmed; address_parts = the six address keys as trimmed strings (absent → ''); social = the eight keys the same
 * way (every social value https:// or ''); logo_url = `gravatar`, banner_url = `banner` — https:// only, else null; woo_payment_methods = the keys of
 * active_payment_methods; address = the address text of decision 1 (addressText). `payment` (bank / PayPal),
 * `location`, `store_toc` and `_links` are never read. The whole row is written for a new store; an existing one gets
 * the snapshot comparison (woo-write saveVendors, decision 4 a).
 */
export function mapStore(dokanStore) {
  const s = isObj(dokanStore) ? dokanStore : {};
  const id = wooId(s.id);
  const address_parts = keyed(s.address, ADDRESS_KEYS);
  return {
    woo_vendor_id: id,
    name: str(s.store_name) || `#${id ?? ''}`,
    phone: orNull(s.phone),
    email: orNull(s.email), // phase 3.5 (decision 9): the maker's WordPress e-mail whatever show_email says (the request is authenticated)
    status: s.enabled == null || isOn(s.enabled) ? 'active' : 'inactive',
    joined_at: dateOnly(s.registered),
    contact_name: personName(s) || null,
    address_parts,
    address: addressText(address_parts),
    social: socialOf(s.social),
    logo_url: httpsUrl(s.gravatar),
    banner_url: httpsUrl(s.banner),
    woo_payment_methods: paymentMethods(s.active_payment_methods),
    raw: { ...pick(s, RAW_STORE), ...(isObj(s.rating) ? { rating: pick(s.rating, ['rating', 'count']) } : {}) },
    commission: commissionOf(s),
    bank: keyed(isObj(s.payment) ? s.payment.bank : null, BANK_KEYS), // phase 3.5: in memory only (not a column, not raw)
  };
}

/**
 * The bank's fingerprint for the snapshot and the comparison (phase 3.5, decision 2): '' when every BANK_KEYS value is
 * empty, else the SHA-256 hex of the trimmed values in BANK_KEYS order. The snapshot never holds a bank value.
 */
export async function bankDigest(bank) {
  const values = BANK_KEYS.map((k) => (isObj(bank) ? str(bank[k]) : ''));
  if (!values.some(Boolean)) return '';
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify(values))));
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- store sync (phase 3.3)

/** vendors.address from the parts: the filled ones of street 1, street 2, city, state joined by «، »; null when none. */
export function addressText(parts) {
  const p = isObj(parts) ? parts : {};
  return orNull(['street_1', 'street_2', 'city', 'state'].map((k) => str(p[k])).filter(Boolean).join('، '));
}

const flatOf = (v) => num(v) ?? 0; // an absent / '' flat fee is no fee
// A category item { woo_category_id, rate, flat } with a positive integer id; a non-number rate → null.
const categoryItem = (id, rate, flat) => ({ woo_category_id: wooId(id), rate: num(rate), flat: num(flat) });
// The effective category rates as a sorted list without the removed ones (rate null), ids as integers.
const categoryList = (list) => objs(list).map((c) => categoryItem(c.woo_category_id, c.rate, c.flat))
  .filter((c) => c.woo_category_id !== null && c.rate !== null).sort((a, b) => a.woo_category_id - b.woo_category_id);

/**
 * The store's commission as Dokan reports it (decision 2): `fixed` → admin_commission / admin_additional_fee;
 * `category_based` → admin_category_commission.all (percentage / flat) and its items (one per WooCommerce category
 * id, `[]` or absent → none); the legacy `percentage` / `combine` read like fixed, the legacy `flat` has no
 * percentage. Strings → numbers ('' → null). → { type, rate, flat, categories: [{ woo_category_id, rate, flat }] }.
 */
export function commissionOf(store) {
  const s = isObj(store) ? store : {};
  const type = orNull(s.admin_commission_type);
  const out = { type, rate: null, flat: null, categories: [] };
  if (type === 'category_based') {
    const c = isObj(s.admin_category_commission) ? s.admin_category_commission : {};
    const all = isObj(c.all) ? c.all : {};
    out.rate = num(all.percentage);
    out.flat = num(all.flat);
    out.categories = Object.entries(isObj(c.items) ? c.items : {})
      .map(([id, v]) => categoryItem(id, isObj(v) ? v.percentage : null, isObj(v) ? v.flat : null))
      .filter((item) => item.woo_category_id !== null)
      .sort((a, b) => a.woo_category_id - b.woo_category_id);
  } else if (type === 'flat') {
    out.flat = num(s.admin_commission);
  } else if (type !== null) {
    out.rate = num(s.admin_commission);
    out.flat = num(s.admin_additional_fee);
  }
  return out;
}

const money = (n) => (n === null || n === undefined ? '' : String(n));
/** Dokan's commission type as ours (phase 3.4): 'category_based' stays, anything else (fixed, the legacy percentage / combine / flat, none) is 'fixed'. */
export const commissionType = (t) => (str(t) === 'category_based' ? 'category_based' : 'fixed');
const sameFig = (a, b) => num(a?.rate) === num(b?.rate) && flatOf(a?.flat) === flatOf(b?.flat);

/**
 * The site's category tree as a Map id → parent id (null for a top-level one) from woo_categories rows / site
 * categories ({ id, parent_id } or { id, parent }). Ids that are not positive integers are skipped.
 */
export function categoryTree(rows) {
  const m = new Map();
  for (const r of objs(rows)) { const id = wooId(r.id); if (id !== null) m.set(id, wooId(r.parent_id ?? r.parent)); }
  return m;
}

// The figure of every category of the tree (plan 3.4, decision 1): the nearest hand-set figure on it or its ancestors
// (`explicit`: Map id → { rate, flat }, rate not null), else the default. → Map id → { rate, flat }. A cycle stops.
function treeFigures(explicit, def, tree) {
  const out = new Map();
  const figure = (id) => {
    const seen = new Set();
    for (let c = id; c !== null && c !== undefined && !seen.has(c); c = tree.get(c) ?? null) {
      seen.add(c);
      if (explicit.has(c)) return explicit.get(c);
    }
    return def;
  };
  for (const id of tree.keys()) out.set(id, figure(id));
  for (const [id, v] of explicit) if (!out.has(id)) out.set(id, v);
  return out;
}
const explicitMap = (list) => new Map(categoryList(list).map((c) => [c.woo_category_id, { rate: c.rate, flat: c.flat }]));
const asTree = (tree) => (tree instanceof Map ? tree : categoryTree(tree));

/**
 * The meaning of a maker's category commission, for comparing two sides (plan 3.4, decision 4): with type
 * 'category_based', the categories whose figure (hand-set or inherited along `tree`) differs from the default
 * (`rateObj` = { type, rate, flat }), sorted, as [{ woo_category_id, rate, flat }]; with 'fixed', []. Without a tree
 * the hand-set list alone (minus the ones equal to the default).
 */
export function canonicalCategories(rateObj, list, tree) {
  const r = isObj(rateObj) ? rateObj : {};
  if (commissionType(r.type) !== 'category_based') return [];
  const def = { rate: num(r.rate), flat: num(r.flat) };
  const figures = treeFigures(explicitMap(list), def, asTree(tree));
  return [...figures].filter(([, v]) => v.rate !== null && !sameFig(v, def)).sort((a, b) => a[0] - b[0])
    .map(([id, v]) => ({ woo_category_id: id, rate: num(v.rate), flat: num(v.flat) }));
}

/**
 * The site's category items read back as figures set by hand (plan 3.4, decision 4): an item whose figure equals the
 * figure its parent has (the parent's item, else the nearest ancestor's, else the default) is inherited, the rest are
 * hand-set. Without a tree every item is hand-set. → [{ woo_category_id, rate, flat }] sorted.
 */
export function explicitCategories(rateObj, list, tree) {
  const r = isObj(rateObj) ? rateObj : {};
  const def = { rate: num(r.rate), flat: num(r.flat) };
  const items = explicitMap(list);
  const t = asTree(tree);
  if (!t.size) return categoryList(list);
  const parentFigure = (id) => {
    const seen = new Set([id]);
    for (let c = t.get(id) ?? null; c !== null && !seen.has(c); c = t.get(c) ?? null) { seen.add(c); if (items.has(c)) return items.get(c); }
    return def;
  };
  return [...items].filter(([id, v]) => !sameFig(v, parentFigure(id))).sort((a, b) => a[0] - b[0])
    .map(([id, v]) => ({ woo_category_id: id, rate: num(v.rate), flat: num(v.flat) }));
}

/**
 * The commission fields of a dokan/v1/stores PUT. Phase 3.4 (decision 3): `type` 'fixed' → admin_commission_type fixed +
 * admin_commission (+ admin_additional_fee when a flat fee is known); 'category_based' → all = { percentage: rate, flat }
 * and items = every category of `tree` with its figure (hand-set or inherited, the default when neither) — the site then
 * matches the screen whether Dokan merges or replaces the items; without a tree the hand-set figures alone. With no
 * `type` (an older caller) the type follows the list (category rates → category_based). Numbers are sent as the numeric
 * strings Dokan itself returns. null when there is no rate to send.
 */
export function toDokanCommission({ type = null, rate, flat = null, categoryRates = [], tree = null } = {}) {
  const pct = num(rate);
  const listed = categoryList(categoryRates);
  const kind = type === null || type === undefined ? (listed.length ? 'category_based' : 'fixed') : commissionType(type);
  if (pct === null) return null;
  if (kind === 'category_based') {
    const t = asTree(tree ?? []);
    const def = { rate: pct, flat: num(flat) };
    const figures = t.size ? treeFigures(explicitMap(listed), def, t) : explicitMap(listed);
    const items = [...figures].filter(([, v]) => num(v.rate) !== null).sort((a, b) => a[0] - b[0]);
    return {
      admin_commission_type: 'category_based',
      admin_category_commission: {
        all: { percentage: money(pct), flat: money(num(flat)) },
        items: Object.fromEntries(items.map(([id, v]) => [String(id), { percentage: money(num(v.rate)), flat: money(num(v.flat)) }])),
      },
    };
  }
  return { admin_commission_type: 'fixed', admin_commission: money(pct), ...(num(flat) === null ? {} : { admin_additional_fee: money(num(flat)) }) };
}

// The comparable form of a synced field (what "equal" means in diffStore): trimmed strings with '' = null; the six /
// eight keys of address_parts / social; status with «في إجازة» (leave) counted as active (the site has no such state);
// rate as "pct|flat" with no flat = 0; category_rates as the effective list.
function normField(field, value) {
  if (field === 'address_parts') return JSON.stringify(keyed(value, ADDRESS_KEYS));
  if (field === 'social') return JSON.stringify(socialOf(value));
  if (field === 'status') return str(value) === 'inactive' ? 'inactive' : 'active';
  if (field === 'rate') { const r = isObj(value) ? value : {}; return `${commissionType(r.type)}|${num(r.rate) ?? ''}|${flatOf(r.flat)}`; }
  if (field === 'category_rates') return JSON.stringify(categoryList(value).map((c) => [c.woo_category_id, c.rate, flatOf(c.flat)]));
  return str(value); // name, phone, email, contact_name — and bank, a digest string ('' = none)
}

const emptyField = (field, value) => {
  if (field === 'address_parts') return !Object.values(keyed(value, ADDRESS_KEYS)).some(Boolean);
  if (field === 'social') return !Object.values(socialOf(value)).some(Boolean);
  if (field === 'status') return false;
  if (field === 'rate') return num(isObj(value) ? value.rate : null) === null;
  if (field === 'category_rates') return categoryList(value).length === 0;
  return str(value) === '';
};

/** Two values of a synced field are the same for the sync (see normField). */
export const sameField = (field, a, b) => normField(field, a) === normField(field, b);

/**
 * The synced fields of a mapped store (mapStore) as the site has them — what vendors.woo_snapshot stores after a run
 * or a push: rate = { rate, flat }, category_rates = the site's category items. A deep copy; nothing else.
 */
export function storeSnapshot(mapped) {
  const m = isObj(mapped) ? mapped : {};
  const c = isObj(m.commission) ? m.commission : {};
  return {
    name: orNull(m.name), phone: orNull(m.phone), email: orNull(m.email), contact_name: orNull(m.contact_name),
    address_parts: keyed(m.address_parts, ADDRESS_KEYS), social: socialOf(m.social),
    status: normField('status', m.status), rate: { type: commissionType(c.type), rate: num(c.rate), flat: num(c.flat) },
    category_rates: objs(c.categories).map((x) => categoryItem(x.woo_category_id, x.rate, x.flat)).filter((x) => x.woo_category_id !== null),
    bank: str(m.bank_digest), // phase 3.5: the caller sets bank_digest = await bankDigest(bank); '' = none
  };
}

/**
 * Field by field, who changed since the snapshot (decision 3): 'site' (the site only — written here), 'system' (ours
 * only — pushed when it is pending), 'both' (both differ from the snapshot and from each other — the site wins, a
 * conflict is logged) or 'same' (equal now, whoever moved). With no snapshot yet (the first run after the deploy,
 * decision 4 a): 'keep' when equal, 'fill' when ours is empty (or the field is one the site decides: status),
 * 'conflict' when ours is filled and different (ours stays, logged; nothing is pushed on a first run).
 * → { [field]: verdict } for every SYNC_FIELDS entry.
 */
export function diffStore(snapshot, site, system) {
  const snap = isObj(snapshot) ? snapshot : null;
  const a = isObj(site) ? site : {}, b = isObj(system) ? system : {};
  return Object.fromEntries(SYNC_FIELDS.map((f) => {
    const equalNow = sameField(f, a[f], b[f]);
    // the first run of the field: no snapshot, or one from before the field existed (phase 3.5: `bank`)
    if (snap === null || !Object.hasOwn(snap, f)) {
      if (equalNow) return [f, 'keep'];
      if (FIRST_RUN_SITE_WINS.includes(f)) return [f, emptyField(f, a[f]) ? 'keep' : 'fill'];
      return [f, emptyField(f, b[f]) ? 'fill' : 'conflict'];
    }
    if (equalNow) return [f, 'same'];
    const siteMoved = !sameField(f, a[f], snap[f]);
    const systemMoved = !sameField(f, b[f], snap[f]);
    return [f, siteMoved && systemMoved ? 'both' : siteMoved ? 'site' : systemMoved ? 'system' : 'same'];
  }));
}

/**
 * The body of PUT dokan/v1/stores/{id} for the given fields of a vendors row (decision 4 b): name → store_name (a
 * `#…` placeholder is never sent), phone, email (an empty one is dropped: it is the maker's WordPress login e-mail), contact_name → first_name / last_name (split on the first space),
 * address_parts → address, social → social, status → enabled (inactive → false, active / leave → true), rate /
 * category_rates → toDokanCommission(rates = { rate, flat, categoryRates }), bank → payment.bank (the `bank` argument, Dokan's
 * keys; an empty one is dropped). Fields outside SYNC_FIELDS are ignored.
 * → { body, sent: [the fields the body carries], dropped: [the fields left out] }; body null when nothing is sent.
 */
export function toDokanStore(row, fields, rates = null, bank = null) {
  const r = isObj(row) ? row : {};
  const body = {}, sent = [], dropped = [];
  const want = (Array.isArray(fields) ? fields : []).filter((f) => SYNC_FIELDS.includes(f));
  const add = (f, ok, patch) => { if (ok) { Object.assign(body, patch); sent.push(f); } else dropped.push(f); };
  for (const f of [...new Set(want)]) {
    if (f === 'name') add(f, str(r.name) !== '' && !str(r.name).startsWith('#'), { store_name: str(r.name) });
    else if (f === 'phone') add(f, true, { phone: str(r.phone) });
    else if (f === 'email') add(f, str(r.email) !== '', { email: str(r.email) }); // an empty e-mail is never sent: Dokan writes it on the WordPress user (the maker's login)
    else if (f === 'contact_name') { const [first, ...rest] = str(r.contact_name).split(/\s+/); add(f, true, { first_name: first ?? '', last_name: rest.join(' ') }); }
    else if (f === 'address_parts') add(f, true, { address: keyed(r.address_parts, ADDRESS_KEYS) });
    else if (f === 'social') add(f, true, { social: socialOf(r.social) });
    else if (f === 'status') add(f, true, { enabled: str(r.status) !== 'inactive' });
    // phase 3.5 (decision 4): payment.bank alone (paypal never sent); an empty bank of ours is never sent (it would wipe the site's)
    else if (f === 'bank') { const b = keyed(bank, BANK_KEYS); add(f, Object.values(b).some(Boolean), { payment: { bank: b } }); }
  }
  // the commission travels as one block whichever of the two names asked for it
  const rateFields = want.filter((f) => f === 'rate' || f === 'category_rates');
  if (rateFields.length) {
    const c = toDokanCommission(isObj(rates) ? rates : {});
    for (const f of new Set(rateFields)) add(f, c !== null, c ?? {});
  }
  return { body: sent.length ? body : null, sent, dropped };
}

// ---------------------------------------------------------------- cursor

/**
 * A moment as the site's `modified_after` must be told it (with dates_are_gmt): UTC with NO zone on it — '2026-11-03T15:32:41', never «…Z».
 * WordPress turns a date that names its zone into the site's own time, and WooCommerce before 11.4 then compares that with the GMT column:
 * «15:32:41Z» meant 17:32:41 (18:32:41 in summer), so every run that started from a saved cursor jumped over the two or three hours after
 * it — 396 English and 563 Arabic products never came in (24 Dec 2026, docs/superpowers/plans/2026-12-24-products-sync.md). A date with no
 * zone is taken as it is by the old versions and the new ones. null when there is no usable date.
 */
export function siteGmt(iso) { const t = gmtMs(iso); return t === null ? null : isoSeconds(t).slice(0, 19); }

/** The later of `iso` and the newest date_modified_gmt of these items: `YYYY-MM-DDTHH:MM:SSZ`, or null when neither gives a date. */
export function newestChange(iso, items) {
  const t = objs(items).reduce((max, o) => Math.max(max, gmtMs(o.date_modified_gmt) ?? -Infinity), gmtMs(iso) ?? -Infinity);
  return Number.isFinite(t) ? isoSeconds(t) : null;
}

/**
 * The backup sync's cursor once a whole window of changes was read: the newest change it held, but a minute before the window began at the
 * latest — what was saved while it was being read, or in the minute before, comes again in the next one — and never before the previous
 * cursor. `modified_after` leaves out the moment itself, so a cursor at rest on the newest change brings nothing back: a quiet run reads and
 * writes nothing. Always `YYYY-MM-DDTHH:MM:SSZ` (the previous one is normalised too); null when nothing gives a usable date.
 */
export function nextCursor(previousIso, newestIso, startedIso) {
  const newest = gmtMs(newestIso), prev = gmtMs(previousIso), started = gmtMs(startedIso);
  if (newest === null) return prev === null ? null : isoSeconds(prev);
  return isoSeconds(Math.max(Math.min(newest, (started ?? Infinity) - CURSOR_OVERLAP_MS), prev ?? -Infinity));
}
