// Read-only probe of the staging WooCommerce/Dokan data shape (phase 2 Task 1; PROBE=products: phase 5 Task 1): statuses, recent orders and Dokan
// sub-orders, stores, product count, webhooks. Prints one `SECTION {json}` line per section on stdout; every printed
// object goes through redact() first, and orders/stores/webhooks are cut down to an allow-list before that.
// A 2xx body is never echoed: junk around its JSON gives a WARN {section, issue, prefix_len, suffix_len}, an unparseable one an ERROR with
// its length and a scrubbed ≤80-char prefix. A non-2xx body is tag-stripped, scrubbed (scrubText) and cut to 200.
// GET only, Basic auth (ck:cs) over HTTPS. Env: WOO_URL, WOO_CK, WOO_CS (.github/workflows/staging-probe.yml maps them
// from the STAGING_WOO_* secrets). Exit 0 = all sections printed, 1 = at least one ERROR line, 2 = missing/bad env.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compare } from './storefront/dokan/staging.mjs';

export const SINCE = '2026-10-01T00:00:00';
const SAMPLE = 3, PAGE = 20, BODY_MAX = 200, PREFIX_MAX = 80, TIMEOUT_MS = 30000;
const REDACTED = '<redacted>';
const ORDER_KEYS = ['id', 'number', 'status', 'created_via', 'date_created', 'date_modified', 'parent_id', 'payment_method', 'payment_method_title', 'total', 'currency'];
const ORDER_FIELDS = [...ORDER_KEYS, 'line_items', 'meta_data', 'billing', 'shipping'].join(','); // `_fields`: what summarizeOrder reads, nothing more
// first_name|last_name|email|phone|address_1|address_2|company|customer_note|note — as a whole key or a suffix
// (billing_phone, customer_ip_address), with any address_* and a trailing qualifier (phone_number) too.
const PII_KEY = /(^|_)(first_name|last_name|email|phone|company|note|address)(_\w+)?$/i;
const SECRET_KEY = /(^|_)(secret|token|password|signature|key)$/i; // credentials by name (consumer_key, secret) in an error body
// String mode: auth headers, credentials in query-like text, WC keys, anything with an @ (emails), phone-like runs of
// 7+ digits (ASCII, Arabic-Indic and Persian). run() masks its own keys and host by exact value before this.
const DIGIT = '[\\d\\u0660-\\u0669\\u06F0-\\u06F9]';
const SCRUB = [
  [/\b(?:Basic|Bearer)\s+[A-Za-z0-9+/=._~-]{8,}/gi, REDACTED],
  [/((?:token|key|secret|sig|signature|auth|password|pass|pwd)=)[^&\s"'<>]*/gi, `$1${REDACTED}`],
  [/(consumer_[a-z]*)(["']?\s*[:=]\s*["']?)[^&\s"'<>,}]+/gi, `$1$2${REDACTED}`],
  [/\b(?:ck|cs)_[A-Za-z0-9]{6,}/g, REDACTED],
  [/[^\s<>"'(),;:]*@[^\s<>"'(),;]*/g, REDACTED],
  [new RegExp(`\\+?${DIGIT}(?:[ ().-]?${DIGIT}){6,}`, 'g'), REDACTED],
];

const has = (o, k) => o !== null && typeof o === 'object' && Object.hasOwn(o, k);
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, has(o, k) && o[k] !== undefined ? o[k] : null]));
const keysOf = (o) => (o !== null && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o) : []);
const typeOnly = (v) => (Array.isArray(v) ? '<array>' : v !== null && typeof v === 'object' ? '<object>' : v);
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
// Tags out, and <script>/<style> blocks with their contents (a WAF page's first 200 chars are not JS/CSS).
const stripTags = (s) => s.replace(/<(script|style)\b[^>]*>[\s\S]*?(<\/\1\s*>|$)/gi, ' ').replace(/<[^>]*(>|$)/g, ' ').replace(/\s+/g, ' ').trim();
// Cut to max and drop a word the cut split in two (half an email or a token never shows).
const cut = (s, max) => (s.length <= max ? s : s.slice(0, max).replace(/[^\s"',;:{}[\]<>&=]+$/, ''));

/** Deep copy with every personal-data or credential key's value replaced by "<redacted>" (input untouched). */
export function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = PII_KEY.test(k) || SECRET_KEY.test(k) ? REDACTED : redact(v);
    return out;
  }
  return value;
}

/** redact() for free text (error pages, fetch messages): see SCRUB. */
export function scrubText(text) {
  let s = String(text ?? '');
  for (const [re, to] of SCRUB) s = s.replace(re, to);
  return s;
}

/** An order cut to its shape: scalar fields, counts and key names only; sub-orders add their `_dokan*` meta values. */
export function summarizeOrder(order) {
  const meta = Array.isArray(order?.meta_data) ? order.meta_data.filter((m) => m !== null && typeof m === 'object') : [];
  const out = pick(order, ORDER_KEYS);
  out.line_items_count = Array.isArray(order?.line_items) ? order.line_items.length : 0;
  out.meta_keys = meta.map((m) => m.key ?? null);
  out.billing_keys = keysOf(order?.billing);
  out.shipping_keys = keysOf(order?.shipping);
  if (Number(order?.parent_id) > 0) {
    out.dokan_meta = Object.fromEntries(meta.filter((m) => typeof m.key === 'string' && m.key.startsWith('_dokan')).map((m) => [m.key, typeOnly(m.value)]));
  }
  return out;
}

export const summarizeStore = (store) => pick(store, ['id', 'store_name', 'enabled', 'registered']);

// Hostname down to its registrable part (last two labels, three after a short SLD such as com.eg): webhook services
// put endpoint ids in subdomains too (xyz.m.pipedream.net). IP literals stay.
function maskHost(host) {
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) return host;
  const labels = host.split('.');
  const keep = labels.length > 2 && labels[labels.length - 2].length <= 3 ? 3 : 2;
  return labels.length > keep ? REDACTED + '.' + labels.slice(-keep).join('.') : host;
}
/** Where a webhook points, never its secret: scheme + registrable host (+ port); a path becomes /<redacted>, and a
 *  query, fragment or user:pass@ adds ?<redacted>. */
export function maskUrl(u) {
  if (u == null) return null;
  if (typeof u !== 'string') return REDACTED;
  if (u === '') return '';
  try {
    const x = new URL(u);
    return `${x.protocol}//${maskHost(x.hostname)}${x.port ? ':' + x.port : ''}`
      + (x.pathname && x.pathname !== '/' ? '/' + REDACTED : '')
      + (x.search || x.hash || x.username || x.password ? '?' + REDACTED : '');
  } catch { return REDACTED; }
}
export const summarizeWebhook = (hook) => ({ ...pick(hook, ['id', 'name', 'topic', 'status']), delivery_url: maskUrl(hook?.delivery_url) });

export const pickSample = (list, n) => (Array.isArray(list) ? list.slice(0, Math.max(0, n)) : []);

// body is always safe to print by the time it is stored here.
class ProbeError extends Error {
  constructor(status, body, extra = {}) { super(`HTTP ${status}`); this.status = status; this.body = body; this.extra = extra; }
}
// Free text below gets own() first (run()'s exact-value mask of its keys and host), then scrubText, then the cut.
// A non-2xx body: JSON is key-redacted, anything else tag-stripped; then scrubbed and cut.
function errorText(text, own) {
  let s;
  try { s = JSON.stringify(redact(JSON.parse(text))); } catch { s = stripTags(String(text ?? '')); }
  return cut(scrubText(own(s)), BODY_MAX);
}
const thrownText = (e, own) => cut(scrubText(own([e?.name, e?.message, e?.cause?.code].filter(Boolean).join(': '))), BODY_MAX);

/** A value cut to its shape (phase 5): objects → their keys with each value's shape (4 levels), arrays → their length and
 *  the first item's shape, strings → 'string:filled' / 'string:empty', anything else its type. No value is kept. */
export function shapeOf(v, depth = 0) {
  if (Array.isArray(v)) return { array: v.length, item: v.length && depth < 4 ? shapeOf(v[0], depth + 1) : undefined };
  if (v !== null && typeof v === 'object') return depth < 4 ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shapeOf(v[k], depth + 1)])) : 'object';
  if (typeof v === 'string') return v.trim() ? 'string:filled' : 'string:empty';
  return v === null ? 'null' : typeof v;
}
/** The meta_data key names of a product or variation, sorted, without their values. */
export const metaKeys = (v) => (v && Array.isArray(v.meta_data) ? [...new Set(v.meta_data.filter((m) => m && typeof m === 'object').map((m) => String(m.key)))].sort() : []);
/** An OPTIONS answer → { property: 'type[:readonly]' } for the route's schema (names and types only). */
export function schemaOf(data) {
  const props = data && data.schema && data.schema.properties && typeof data.schema.properties === 'object' ? data.schema.properties : {};
  return Object.fromEntries(Object.keys(props).sort().map((k) => [k, (Array.isArray(props[k]?.type) ? props[k].type.join('|') : props[k]?.type ?? '?') + (props[k]?.readonly ? ':readonly' : '')]));
}

/** A 2xx body: JSON, or JSON with junk around it (PHP notices, BOM) → {data, junk}, or {fail} describing it without its content. */
function parseBody(text, own) {
  try { return { data: JSON.parse(text) }; } catch { /* look for the JSON inside */ }
  const start = text.search(/[[{]/);
  const end = start < 0 ? -1 : text.lastIndexOf(text[start] === '[' ? ']' : '}');
  if (end > start) {
    try { return { data: JSON.parse(text.slice(start, end + 1)), junk: { prefix_len: start, suffix_len: text.length - end - 1 } }; } catch { /* not JSON either */ }
  }
  const head = own(start < 0 ? text : text.slice(0, start)); // before the cut, so a key split by it is still caught
  return { fail: { length: text.length, prefix: scrubText(stripTags(cut(head, PREFIX_MAX))), suffix_len: end > start ? text.length - end - 1 : 0 } };
}

/** The probe. Injectable fetch/out/err for tests; returns the exit code. */
export async function run({ env = process.env, fetch = globalThis.fetch, out = console.log, err = console.error } = {}) {
  const [url, ck, cs] = ['WOO_URL', 'WOO_CK', 'WOO_CS'].map((k) => String(env[k] ?? '').trim());
  const missing = ['WOO_URL', 'WOO_CK', 'WOO_CS'].filter((k, i) => ![url, ck, cs][i]);
  if (missing.length) { err(`woo-probe: missing env ${missing.join(', ')} (the staging-probe workflow maps them from the STAGING_WOO_* secrets)`); return 2; }
  let parsed;
  try { parsed = new URL(url); } catch { err('woo-probe: WOO_URL is not a valid URL'); return 2; }
  if (parsed.protocol !== 'https:') { err('woo-probe: WOO_URL must be https:// (the keys travel in the Authorization header)'); return 2; }
  if (parsed.username || parsed.password) { err('woo-probe: WOO_URL must not contain user:pass@ (the keys go in WOO_CK/WOO_CS)'); return 2; }
  const base = parsed.origin + parsed.pathname.replace(/\/+$/, '') + '/wp-json/';
  const basic = Buffer.from(`${ck}:${cs}`).toString('base64');
  const headers = { Authorization: 'Basic ' + basic, Accept: 'application/json' };
  // Exact values, longest first, split/join (no regex): an error page that echoes our header, keys or host prints none of them.
  const mine = [basic, ck, cs, parsed.hostname].filter((v) => v.length >= 4).sort((a, b) => b.length - a.length);
  const own = (s) => mine.reduce((t, v) => t.split(v).join(REDACTED), String(s ?? ''));
  let warnings = [];

  async function get(path, method = 'GET', anonymous = false) {
    let res, text;
    try {
      // dokan/ paths go without the WC header (Dokan answers 401 invalid_username to it), like _shared/woo-api.js; so do the
      // WordPress paths of PROBE=studio (`anonymous`: WordPress takes a Basic header for a login)
      res = await fetch(base + path, { method, headers: anonymous || path.startsWith('dokan/') ? { Accept: 'application/json' } : headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
      text = await res.text();
    } catch (e) {
      throw new ProbeError(res?.status ?? 0, thrownText(e, own));
    }
    if (!res.ok) throw new ProbeError(res.status, errorText(text, own));
    const body = parseBody(text, own);
    if (body.fail) throw new ProbeError(res.status, 'not JSON', body.fail);
    if (body.junk) warnings.push({ issue: 'junk around JSON', ...body.junk }); // not "note": that key is redacted
    return { data: body.data, total: num(res.headers.get('x-wp-total')), pages: num(res.headers.get('x-wp-totalpages')), status: res.status };
  }
  async function getList(path) {
    const r = await get(path);
    if (!Array.isArray(r.data)) throw new ProbeError(r.status, 'expected a JSON array, got ' + (r.data === null ? 'null' : typeof r.data));
    return r;
  }
  const totalOf = (r) => { if (r.total == null) throw new ProbeError(r.status, 'missing X-WP-Total header'); return r.total; };

  const steps = [
    [['statuses'], async () => {
      const { data } = await getList('wc/v3/reports/orders/totals');
      return [{ count: data.length, items: data.map((s) => pick(s, ['slug', 'name', 'total'])) }];
    }],
    [['orders_since'], async () => [{ after: SINCE, total: totalOf(await getList(`wc/v3/orders?after=${SINCE}&per_page=1&_fields=id`)) }]],
    // WC has no "parents only" filter: read the newest orders and split them by parent_id ourselves.
    [['parents_sample', 'subs_sample'], async () => {
      const q = `wc/v3/orders?after=${SINCE}&per_page=${PAGE}&_fields=${ORDER_FIELDS}`;
      const first = await getList(q);
      let orders = first.data;
      const isSub = (o) => Number(o?.parent_id) > 0;
      const more = first.pages != null ? first.pages > 1 : orders.length === PAGE;
      if (orders.filter(isSub).length < SAMPLE && more) orders = orders.concat((await getList(q + '&page=2')).data);
      const parents = orders.filter((o) => o?.parent_id != null && Number(o.parent_id) === 0), subs = orders.filter(isSub);
      const sample = (list) => ({ scanned: orders.length, found: list.length, items: pickSample(list, SAMPLE).map(summarizeOrder) });
      return [sample(parents), sample(subs)];
    }],
    [['stores'], async () => {
      const r = await getList('dokan/v1/stores?per_page=100&_fields=id,store_name,enabled,registered');
      return [{ total: r.total, count: r.data.length, items: r.data.map(summarizeStore) }];
    }],
    [['products_total'], async () => [{ total: totalOf(await getList('wc/v3/products?per_page=1&_fields=id')) }]],
    [['webhooks'], async () => {
      const r = await getList('wc/v3/webhooks?per_page=50&_fields=id,name,topic,status,delivery_url');
      return [{ total: r.total, count: r.data.length, items: r.data.map(summarizeWebhook) }];
    }],
  ];

  // PROBE=products (phase 5 Task 1): the product sections instead — shapes, meta key names, schema names, totals.
  const productSteps = [
    [['product_shape'], async () => {
      const { data } = await getList('wc/v3/products?per_page=1');
      return [{ shape: shapeOf(data[0]), meta_keys: metaKeys(data[0]) }];
    }],
    [['variation_shape'], async () => {
      const { data } = await getList('wc/v3/products?type=variable&per_page=1&_fields=id');
      if (!data.length) return [{ none: true }];
      const r = await getList(`wc/v3/products/${Number(data[0].id)}/variations?per_page=1`);
      return [{ total: r.total, shape: shapeOf(r.data[0]), meta_keys: metaKeys(r.data[0]) }];
    }],
    [['schema_wc'], async () => [schemaOf((await get('wc/v3/products', 'OPTIONS')).data)]],
    [['schema_dokan'], async () => [schemaOf((await get('dokan/v1/products', 'OPTIONS')).data)]],
    [['totals'], async () => {
      const t = {};
      for (const q of ['status=any', 'status=publish', 'status=draft', 'status=pending', 'status=private', 'status=trash', 'type=simple', 'type=variable', 'lang=ar', 'lang=en', 'lang=all']) {
        try { t[q] = totalOf(await getList(`wc/v3/products?${q}&per_page=1&_fields=id`)); } catch (e) { t[q] = e instanceof ProbeError ? 'HTTP ' + e.status : 'error'; }
      }
      return [t];
    }],
    [['taxonomies'], async () => {
      const out = {};
      try { const r = await getList('wc/v3/products/brands?per_page=1'); out.brands = { total: r.total, shape: shapeOf(r.data[0]) }; } catch (e) { out.brands = e instanceof ProbeError ? 'HTTP ' + e.status : 'error'; }
      try { const r = await getList('wc/v3/products/tags?per_page=1'); out.tags_total = r.total; } catch (e) { out.tags_total = e instanceof ProbeError ? 'HTTP ' + e.status : 'error'; }
      const a = await getList('wc/v3/products/attributes');
      out.attributes = a.data.map((x) => String(x?.slug ?? '') + ':' + String(x?.name ?? ''));
      return [out];
    }],
  ];
  // PROBE=commission (phase 5, the owner's «Commission» column): where a product's admin commission comes from — the
  // commission meta of one product (PROBE_ID, else the newest) and its variations (key + scalar value, commission keys only),
  // its store's Dokan commission fields, and how many of the newest 100 products carry a product-level commission.
  const isComm = (k) => /commission/i.test(String(k));
  const commMeta = (p) => Object.fromEntries((Array.isArray(p?.meta_data) ? p.meta_data : []).filter((m) => m && isComm(m.key) && (m.value === null || ['string', 'number', 'boolean'].includes(typeof m.value))).map((m) => [m.key, m.value]));
  const pid = /^\d{1,10}$/.test(String(env.PROBE_ID ?? '').trim()) ? String(env.PROBE_ID).trim() : '';
  const commissionSteps = [
    [['product_commission'], async () => {
      const p = pid ? (await get('wc/v3/products/' + pid)).data : (await getList('wc/v3/products?per_page=1')).data[0];
      const out = { id: p?.id, type: p?.type, price: p?.price, regular_price: p?.regular_price, sale_price: p?.sale_price, store: p?.store?.id ?? null, meta: commMeta(p) };
      if (p?.type === 'variable') { const v = await getList('wc/v3/products/' + Number(p.id) + '/variations?per_page=20'); out.variations = v.data.map((x) => ({ id: x.id, price: x.price, meta: commMeta(x) })); }
      if (out.store) { try { const st = (await get('dokan/v1/stores/' + Number(out.store))).data; out.store_commission = { type: st?.admin_commission_type ?? null, rate: st?.admin_commission ?? null, fee: st?.admin_additional_fee ?? null }; } catch (e) { out.store_commission = e instanceof ProbeError ? 'HTTP ' + e.status : 'error'; } }
      return [out];
    }],
    [['commission_spread'], async () => {
      const { data } = await getList('wc/v3/products?per_page=100');
      const withMeta = data.filter((p) => Object.keys(commMeta(p)).length);
      const keys = {}; withMeta.forEach((p) => Object.keys(commMeta(p)).forEach((k) => { keys[k] = (keys[k] || 0) + 1; }));
      return [{ scanned: data.length, with_commission_meta: withMeta.length, keys }];
    }],
  ];
  // PROBE=earning (phase 5, the owner: "the site has a fixed place that gives my commission and the maker's"): does Dokan
  // answer a product's commission itself? Route names with commission / earning in dokan/v1..v3, then dokan/v1/commission
  // for one product (PROBE_ID, else the newest) at its price, context seller (the maker's earning) and admin (ours) —
  // numbers and shapes only — beside the product's commission meta and its store's rate (to compare with our formula).
  const numOrShape = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) ? Number(v) : shapeOf(v));
  const failOf = (e) => (e instanceof ProbeError ? { status: e.status, body: e.body } : 'error');
  const earningSteps = [
    [['earning_routes'], async () => {
      const out = {};
      for (const ns of ['dokan/v1', 'dokan/v2', 'dokan/v3']) {
        try { const { data } = await get(ns); out[ns] = Object.keys(data?.routes ?? {}).filter((r) => /commission|earning/i.test(r)).sort(); } catch (e) { out[ns] = failOf(e); }
      }
      return [out];
    }],
    [['earning_product'], async () => {
      const p = pid ? (await get('wc/v3/products/' + pid)).data : (await getList('wc/v3/products?per_page=1')).data[0];
      const id = Number(p?.id);
      const out = { id, type: p?.type, price: num(p?.price), store: p?.store?.id ?? null, meta: commMeta(p) };
      if (out.store) { try { const st = (await get('dokan/v1/stores/' + Number(out.store))).data; out.store_commission = { type: st?.admin_commission_type ?? null, rate: st?.admin_commission ?? null, fee: st?.admin_additional_fee ?? null }; } catch (e) { out.store_commission = failOf(e); } }
      let target = { id, price: out.price };
      if (p?.type === 'variable') { const v = (await getList('wc/v3/products/' + id + '/variations?per_page=1')).data[0]; target = { id: Number(v?.id), price: num(v?.price) }; out.variation = target; }
      for (const context of ['seller', 'admin']) {
        try { out[context] = numOrShape((await get(`dokan/v1/commission?product_id=${target.id}&amount=${target.price ?? 0}&context=${context}`)).data); } catch (e) { out[context] = failOf(e); }
      }
      return [out];
    }],
  ];
  // PROBE=studio (phase 5.1, the owner: the maker of a new product = the vendor's account on the site): can a product's
  // author (the Dokan store) be set through WordPress' own REST (wp/v2: the product post type in REST, its `author` field),
  // is the media library there (image upload), and which Rank Math keys a product carries (SEO tab) — route and field
  // names, `filled` / `empty` only, never a value. wp/ paths go without the WC header (WordPress reads it as a login).
  const wpGet = (path) => get(path, 'GET', true);
  const studioSteps = [
    [['wp_routes'], async () => {
      const { data } = await wpGet('');
      const routes = Object.keys(data?.routes ?? {});
      return [{ namespaces: Array.isArray(data?.namespaces) ? data.namespaces.filter((n) => typeof n === 'string').sort() : [],
        product: routes.filter((r) => /^\/wp\/v2\/product/.test(r)).sort(), media: routes.filter((r) => /^\/wp\/v2\/media/.test(r)).sort(),
        rankmath: routes.filter((r) => /rankmath/i.test(r)).slice(0, 30).sort() }];
    }],
    [['wp_product_type'], async () => {
      try {
        const { data } = await wpGet('wp/v2/types/product');
        return [{ rest_base: data?.rest_base ?? null, rest_namespace: data?.rest_namespace ?? null, supports_keys: keysOf(data?.supports) }];
      } catch (e) { return [failOf(e)]; }
    }],
    [['wp_product_schema'], async () => {
      try { return [schemaOf((await get('wp/v2/product', 'OPTIONS', true)).data)]; } catch (e) { return [failOf(e)]; }
    }],
    [['seo_meta'], async () => {
      const p = pid ? (await get('wc/v3/products/' + pid)).data : (await getList('wc/v3/products?per_page=1')).data[0];
      const seo = (Array.isArray(p?.meta_data) ? p.meta_data : []).filter((m) => m && /rank_math/i.test(String(m.key)));
      return [{ id: p?.id ?? null, keys: Object.fromEntries(seo.map((m) => [m.key, typeof m.value === 'string' ? (m.value.trim() ? 'filled' : 'empty') : typeOnly(m.value)])) }];
    }],
  ];
  // PROBE=studio2 (phase 5.2, the product studio): what creating a product needs — the global attributes and their terms
  // (catalog names), the POST arguments of products / categories / variations (WPML lang / translation_of?), a variable
  // product's attributes and variation SKUs, and the media route's methods. GET / OPTIONS only.
  const argsOf = (data) => (Array.isArray(data?.endpoints) ? data.endpoints.map((e) => ({ methods: Array.isArray(e?.methods) ? e.methods : [], args: keysOf(e?.args).sort() })) : []);
  const studio2Steps = [
    [['attributes'], async () => {
      const { data } = await getList('wc/v3/products/attributes');
      const out = [];
      for (const a of data.slice(0, 12)) {
        let terms = null;
        try { const t = (await getList('wc/v3/products/attributes/' + Number(a?.id) + '/terms?per_page=100&_fields=id,name,slug')); terms = { total: t.total ?? t.data.length, names: t.data.slice(0, 60).map((x) => String(x?.name ?? '')) }; } catch (e) { terms = failOf(e); }
        out.push({ ...pick(a, ['id', 'name', 'slug', 'type']), terms });
      }
      return [{ count: data.length, items: out }];
    }],
    [['product_post_args'], async () => { try { return [argsOf((await get('wc/v3/products', 'OPTIONS')).data)]; } catch (e) { return [failOf(e)]; } }],
    [['category_post_args'], async () => { try { return [argsOf((await get('wc/v3/products/categories', 'OPTIONS')).data)]; } catch (e) { return [failOf(e)]; } }],
    [['variable_sample'], async () => {
      const { data } = await getList('wc/v3/products?type=variable&per_page=2&_fields=id,sku,lang,attributes,translations');
      const out = [];
      for (const p of data) {
        let vars = [];
        try { vars = (await getList('wc/v3/products/' + Number(p?.id) + '/variations?per_page=4&_fields=id,sku,attributes')).data.map((v) => ({ sku: v?.sku ?? null, attributes: (v?.attributes ?? []).map((x) => pick(x, ['id', 'name', 'option'])) })); } catch (e) { vars = failOf(e); }
        out.push({ id: p?.id ?? null, sku: p?.sku ?? null, lang: p?.lang ?? null, translations: keysOf(p?.translations), attributes: (p?.attributes ?? []).map((x) => ({ ...pick(x, ['id', 'name', 'variation', 'visible']), options: Array.isArray(x?.options) ? x.options.length : null })), variations: vars });
      }
      return [{ items: out }];
    }],
    [['variation_post_args'], async () => {
      const { data } = await getList('wc/v3/products?type=variable&per_page=1&_fields=id');
      if (!data[0]) return [{ none: true }];
      try { return [argsOf((await get('wc/v3/products/' + Number(data[0].id) + '/variations', 'OPTIONS')).data)]; } catch (e) { return [failOf(e)]; }
    }],
    [['media_route'], async () => { try { return [argsOf((await get('wp/v2/media', 'OPTIONS', true)).data)]; } catch (e) { return [failOf(e)]; } }],
  ];
  // PROBE=cart (phase 6.5, the auto-reply page's «سلة متروكة» event): where the site could give abandoned carts — the REST
  // namespaces and the routes whose path says cart / abandon / recover, and the active plugins' names + versions (plugin names
  // only: no settings, no cart rows, no customer). GET only.
  const CARTISH = /cart|abandon|recover|wcar|cartflows|klaviyo|retainful|checkout/i;
  const cartSteps = [
    [['namespaces', 'cart_routes'], async () => {
      const { data } = await wpGet('');
      const ns = Array.isArray(data?.namespaces) ? data.namespaces.map(String).sort() : [];
      const routes = keysOf(data?.routes);
      return [{ count: ns.length, items: ns.slice(0, 80) }, { scanned: routes.length, items: routes.filter((r) => CARTISH.test(r)).slice(0, 60).sort() }];
    }],
    // phase 12 T7 (the owner, 9 Nov: WoodMart's own «Abandoned cart», no snippet): every route of the theme's namespaces (woodmart / xts / wd)
    // and the REST-exposed post types — does the theme hand the abandoned carts out on REST at all? Route names only.
    [['theme_routes', 'post_types'], async () => {
      const { data } = await wpGet('');
      const routes = keysOf(data?.routes);
      const theme = routes.filter((r) => /^\/(woodmart|xts|wd)[\/-]/i.test(r)).slice(0, 80).sort();
      const { data: types } = await wpGet('wp/v2/types');
      const names = types && typeof types === 'object' ? Object.keys(types).sort() : [];
      return [{ count: theme.length, items: theme }, { count: names.length, items: names.slice(0, 80), cart_like: names.filter((n) => CARTISH.test(n)) }];
    }],
    [['active_plugins'], async () => {
      const { data } = await get('wc/v3/system_status?_fields=active_plugins,environment.version,environment.wp_version');
      const plugins = Array.isArray(data?.active_plugins) ? data.active_plugins : [];
      const name = (p) => String(p?.name ?? p?.plugin ?? '').replace(/<[^>]*>/g, '').trim().slice(0, 60);
      return [{ count: plugins.length, wp: data?.environment?.wp_version ?? null, wc: data?.environment?.version ?? null,
        cart_like: plugins.filter((p) => CARTISH.test(name(p) + ' ' + String(p?.plugin ?? ''))).map((p) => ({ name: name(p), version: String(p?.version ?? '').slice(0, 20) })),
        names: plugins.map(name).filter(Boolean).slice(0, 80).sort() }];
    }],
  ];
  // PROBE=swatch (the owner 17 Nov — «صورة البراند متتحطش في ال image swatch في ال attribute brand … هتعرف ترفع الصورة عادي»): where
  // the brand attribute term keeps WoodMart's «Image swatch» / «Term image» and which REST route can write it — route names, the
  // taxonomies WordPress shows on REST and their rest_base, the term routes' arguments and the meta KEYS of one term (types only,
  // never a value). GET / OPTIONS only.
  const SWATCHY = /pa_|brand|swatch|woodmart|xts|term/i;
  const swatchSteps = [
    [['swatch_routes'], async () => {
      const { data } = await wpGet('');
      const routes = keysOf(data?.routes);
      return [{ namespaces: Array.isArray(data?.namespaces) ? data.namespaces.filter((n) => typeof n === 'string').sort() : [], scanned: routes.length, items: routes.filter((r) => SWATCHY.test(r)).slice(0, 80).sort() }];
    }],
    [['rest_taxonomies'], async () => {
      try {
        const { data } = await wpGet('wp/v2/taxonomies?per_page=100');
        const list = data && typeof data === 'object' ? Object.entries(data) : [];
        return [{ count: list.length, items: list.map(([k, t]) => ({ slug: k, rest_base: t?.rest_base ?? null, rest_namespace: t?.rest_namespace ?? null, types: Array.isArray(t?.types) ? t.types : [] })) }];
      } catch (e) { return [failOf(e)]; }
    }],
    [['brand_term_rest'], async () => {
      const out = {};
      for (const base of ['pa_brand', 'product_brand']) {
        try { const o = (await get('wp/v2/' + base, 'OPTIONS', true)).data; out[base] = { args: argsOf(o), meta: keysOf(o?.schema?.properties?.meta?.properties) }; }
        catch (e) { out[base] = failOf(e); }
        try { const t = (await wpGet('wp/v2/' + base + '?per_page=1')).data; const one = Array.isArray(t) ? t[0] : null; out[base + '_item'] = { keys: keysOf(one).sort(), meta: Object.fromEntries(Object.entries(one?.meta ?? {}).map(([k, v]) => [k, v === null ? 'null' : Array.isArray(v) ? '<array>' : typeof v])) }; }
        catch (e) { out[base + '_item'] = failOf(e); }
      }
      return [out];
    }],
    [['wc_brand_attribute'], async () => {
      const { data } = await getList('wc/v3/products/attributes');
      const a = data.find((x) => /^pa_brand$/i.test(String(x?.slug ?? ''))) || data.find((x) => /brand/i.test(String(x?.slug ?? '') + String(x?.name ?? '')));
      if (!a) return [{ none: true, slugs: data.map((x) => String(x?.slug ?? '')).slice(0, 30) }];
      const id = Number(a.id); const out = { attribute: pick(a, ['id', 'slug', 'type']) };
      try { out.term_args = argsOf((await get('wc/v3/products/attributes/' + id + '/terms', 'OPTIONS')).data); } catch (e) { out.term_args = failOf(e); }
      try { const t = (await getList('wc/v3/products/attributes/' + id + '/terms?per_page=1')).data[0]; out.term_keys = keysOf(t).sort(); out.term_meta = Array.isArray(t?.meta_data) ? t.meta_data.map((m) => String(m?.key ?? '')) : null; } catch (e) { out.term_keys = failOf(e); }
      return [out];
    }],
  ];
  // PROBE=bosta (the owner 19 Nov — «في woocommerce عندي زرار send to bosta عايزك تضيفه … في ال bulk edit» and «في plugin علي الويب سايت
  // بتبعت لبوسطة»): can the system ask the site's Bosta plugin to send an order — its REST routes (names, methods, argument names), the
  // plugin's name + version, and the bosta_* meta KEYS on orders with the plugin's own status words (never a tracking number, an id,
  // an address or a customer). GET / OPTIONS only.
  const BOSTA = /bosta/i;
  const bostaSteps = [
    [['bosta_routes'], async () => {
      const { data } = await wpGet('');
      const routes = data?.routes && typeof data.routes === 'object' ? data.routes : {};
      const hits = Object.keys(routes).filter((r) => BOSTA.test(r)).slice(0, 40).sort();
      return [{ namespaces: Array.isArray(data?.namespaces) ? data.namespaces.filter((n) => typeof n === 'string' && BOSTA.test(n)) : [],
        items: hits.map((r) => ({ route: r, endpoints: (Array.isArray(routes[r]?.endpoints) ? routes[r].endpoints : []).map((e) => ({ methods: e?.methods ?? null, args: keysOf(e?.args) })) })) }];
    }],
    [['bosta_plugin'], async () => {
      const { data } = await get('wc/v3/system_status?_fields=active_plugins,inactive_plugins');
      const all = [...(Array.isArray(data?.active_plugins) ? data.active_plugins : []).map((p) => ({ ...p, on: true })), ...(Array.isArray(data?.inactive_plugins) ? data.inactive_plugins : []).map((p) => ({ ...p, on: false }))];
      const name = (p) => String(p?.name ?? '').replace(/<[^>]*>/g, '').trim().slice(0, 60);
      return [{ items: all.filter((p) => BOSTA.test(name(p) + ' ' + String(p?.plugin ?? ''))).map((p) => ({ name: name(p), plugin: String(p?.plugin ?? '').slice(0, 80), version: String(p?.version ?? '').slice(0, 20), author: String(p?.author_name ?? '').slice(0, 40), active: p.on })) }];
    }],
    [['bosta_meta'], async () => {
      const { data } = await getList('wc/v3/orders?per_page=50&_fields=id,status,meta_data');
      const keys = {}; const words = {};
      for (const o of data) for (const m of (Array.isArray(o?.meta_data) ? o.meta_data : [])) {
        const k = String(m?.key ?? ''); if (!BOSTA.test(k)) continue;
        keys[k] = (keys[k] ?? 0) + 1;
        if (/status|state|type/i.test(k) && typeof m?.value === 'string' && m.value.length <= 40) { const w = k + ' = ' + m.value; words[w] = (words[w] ?? 0) + 1; }
      }
      const statuses = {}; for (const o of data) if ((o?.meta_data ?? []).some((m) => BOSTA.test(String(m?.key ?? '')))) statuses[o.status] = (statuses[o.status] ?? 0) + 1;
      return [{ orders: data.length, keys, words, wc_status_of_sent: statuses }];
    }],
  ];
  // PROBE=golden (package storefront-0, output 6 — docs/superpowers/plans/2026-12-28-storefront-0.md): does Dokan pay on staging what
  // the ledger's rule says? Every order with the rate written on its lines (wc/v3/orders) against the shares Dokan reports for it
  // (wc-analytics/reports/orders). Counts by kind of case only (storefront/dokan/staging.mjs): no amount, number, maker or customer.
  const eachPage = async (path) => {
    const first = await getList(path + '&page=1'), pages = first.pages ?? 1, out = [...first.data], next = Array.from({ length: Math.max(0, pages - 1) }, (_, i) => i + 2);
    await Promise.all([0, 1].map(async () => { for (let n = next.shift(); n; n = next.shift()) out.push(...(await getList(path + '&page=' + n)).data); }));
    return out;
  };
  let goldenOrders = [];
  const goldenSteps = [
    [['golden_orders'], async () => {
      goldenOrders = await eachPage('wc/v3/orders?per_page=100&orderby=id&order=desc&_fields=id,parent_id,status,date_created_gmt,shipping_total,line_items,refunds,meta_data');
      return [{ read: goldenOrders.length }];
    }],
    [['golden_compared', 'golden_same', 'golden_different'], async () => {
      const statuses = [...new Set(goldenOrders.map((o) => String(o.status)))].map((x) => '&status_is[]=' + encodeURIComponent(x)).join('');
      const results = await eachPage(`wc-analytics/reports/orders?per_page=100&orderby=date&order=desc&after=2020-01-01T00:00:00&before=2027-01-01T00:00:00${statuses}&_fields=order_id,vendor_earning,admin_commission`);
      const { classes, different, ...head } = compare(goldenOrders, results);
      return [{ ...head, results: results.length, with_maker_share: results.filter((r) => r?.vendor_earning != null).length }, classes, different];
    }],
  ];
  // PROBE=statement (Safwat 13 Dec — «لما بغير التاريخ بتجيب ارقام غلط»: every maker showed the same «رصيد Dokan» for a past
  // period): does Dokan's dokan/v1/vendor/reports/statement answer per vendor_id — for three stores, the row count, the
  // type counts, the opening row's balance, the last balance and the sums for one past day and a month, next to the store's
  // balance now (stores/{id}/stats). Numbers and key names only. GET only.
  const DAY = String(env.PROBE_ID || '2026-10-30').match(/^\d{4}-\d{2}-\d{2}$/) ? String(env.PROBE_ID || '2026-10-30') : '2026-10-30';
  const statementSteps = [
    [['statement_per_vendor'], async () => {
      const { data } = await getList('dokan/v1/stores?per_page=8&_fields=id');
      const ids = data.map((x) => Number(x?.id)).filter((n) => n > 0).slice(0, 4);
      const shape = (rows) => { const list = Array.isArray(rows) ? rows : []; const types = {}; let dr = 0, cr = 0;
        for (const r of list) { const t = String(r?.trn_type ?? '?'); types[t] = (types[t] ?? 0) + 1; dr += num(r?.debit) ?? 0; cr += num(r?.credit) ?? 0; }
        const open = list.find((r) => r?.trn_type === 'opening_balance');
        return { rows: list.length, types, keys: keysOf(list[0]).sort(), opening: open ? num(open.balance) : null, last: list.length ? num(list[list.length - 1]?.balance) : null, debit: Math.round(dr * 100) / 100, credit: Math.round(cr * 100) / 100 }; };
      const out = [];
      for (const id of ids) {
        const one = { store: id };
        try { one.day = shape((await getList('dokan/v1/vendor/reports/statement?vendor_id=' + id + '&start_date=' + DAY + '&end_date=' + DAY)).data); } catch (e) { one.day = failOf(e); }
        try { one.month = shape((await getList('dokan/v1/vendor/reports/statement?vendor_id=' + id + '&start_date=' + DAY.slice(0, 8) + '01&end_date=' + DAY)).data); } catch (e) { one.month = failOf(e); }
        try { const st = (await get('dokan/v1/stores/' + id + '/stats')).data; one.balance_now = num(st?.others?.balance); } catch (e) { one.balance_now = failOf(e); }
        out.push(one);
      }
      return [{ day: DAY, items: out }];
    }],
  ];
  const mode = String(env.PROBE ?? '').trim();
  const chosen = mode === 'products' ? productSteps : mode === 'commission' ? commissionSteps : mode === 'earning' ? earningSteps : mode === 'studio' ? studioSteps : mode === 'studio2' ? studio2Steps : mode === 'cart' ? cartSteps : mode === 'swatch' ? swatchSteps : mode === 'bosta' ? bostaSteps : mode === 'statement' ? statementSteps : mode === 'golden' ? goldenSteps : steps;

  const print = (section, obj) => out(section + ' ' + JSON.stringify(redact(obj)));
  let failed = false;
  for (const [sections, step] of chosen) {
    warnings = [];
    let lines;
    try {
      const payloads = await step();
      lines = sections.map((s, i) => [s, payloads[i]]);
    } catch (e) {
      failed = true;
      const error = e instanceof ProbeError ? { status: e.status, body: e.body, ...e.extra } : { status: 0, body: thrownText(e, own) };
      lines = sections.map((section) => ['ERROR', { section, ...error }]);
    }
    sections.forEach((section, i) => {
      for (const w of warnings) print('WARN', { section, ...w });
      print(...lines[i]);
    });
  }
  return failed ? 1 : 0;
}

// CLI only when run directly (realpath on both sides, so a symlinked path still counts); importing makes no request.
function isMain() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}
if (isMain()) process.exitCode = await run();
