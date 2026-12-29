// tp-jumia — reading a Jumia Vendor Center shop's catalogue (T2, 28 Dec: brief-bundles-thirdparty-seller-28-dec.md §2.6, and the plan reply
// plan-reply-T2-جوميا.md §2 «القراية من جوميا في ملف لوحده»). Pure except for the fetch it is given: every function answers
// { ok, … } and never throws. Nothing here writes to Jumia — the only call that is not a GET is the token, and that is tp-auth's.
// The docs read on 29 Dec 2026 (Jumia's own GPM API document, vendorcenter.jumia.com/api-docs — the file «GPM - Documentation», v1.3):
//   GET /shops            — every shop under the login, with its business clients (jumia-eg · jumia-ng …) and their status. Not paginated.
//   GET /catalog/products — paginated by «next token»: the page's answer carries `nextToken`, and the next call sends it as `token`.
//                           `size` is 1..100 (the docs' default is 10 — too small for a catalogue, so it is always asked for).
//                           Every product carries `variations[]`, and the SELLER SKU lives on the variation, not on the product: a
//                           variation's SKU is that variation, never the parent product (CLAUDE.md's rule, and §2.6's own).
// The 429 is not in Jumia's document; the pull still reads `Retry-After` when a 429 comes, and stops the run instead of waiting inside it.
const BASE = 'https://vendor-api.jumia.com';
const TIMEOUT_MS = 15_000;
export const JUMIA_SIZE = 100; // the docs' own maximum for /catalog/products

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (v == null ? null : String(v));

async function call(fetch, url, token) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'GET', headers: { Authorization: 'Bearer ' + String(token || ''), Accept: 'application/json' }, signal: ctl.signal });
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    return { status: res.status, body, headers: res.headers };
  } catch (e) {
    return { status: 0, body: null, headers: null, error: (e && e.name === 'AbortError') ? 'timeout' : 'network' };
  } finally { clearTimeout(t); }
}

/** How long Jumia asked us to wait, in seconds — `Retry-After` as seconds or as a date; null when it said nothing usable. */
export function retryAfterOf(headers) {
  const raw = headers && typeof headers.get === 'function' ? headers.get('retry-after') : null;
  if (!raw) return null;
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0) return Math.round(n);
  const at = Date.parse(String(raw));
  if (!Number.isFinite(at)) return null;
  return Math.max(0, Math.round((at - Date.now()) / 1000));
}

/** One shop of the answer, read as the page needs it: its id, its name, and the country it sells in (jumia-eg for Egypt). */
export function shopOf(row) {
  const s = obj(row);
  const clients = arr(s.businessClients).map((b) => {
    const c = obj(b);
    return { name: str(c.name), code: str(c.code), country: str(c.countryCode), status: str(c.status), short: str(c.shortCode) };
  });
  return { id: str(s.id), name: str(s.name), email: str(s.email), clients,
    country: (clients.find((c) => c.status === 'ACTIVE') || clients[0] || {}).country || null,
    code: (clients.find((c) => c.status === 'ACTIVE') || clients[0] || {}).code || null };
}

/** The shops of GET /shops, each read by shopOf — an answer with no shop is an error, not an empty success. */
export async function jumiaShops(fetch, token) {
  if (!token) return { ok: false, error: 'unauthorized', step: 'shops' };
  const r = await call(fetch, BASE + '/shops', token);
  if (r.error) return { ok: false, error: r.error, step: 'shops' };
  if (r.status === 401 || r.status === 403) return { ok: false, error: 'unauthorized', step: 'shops' };
  if (r.status === 429) return { ok: false, error: 'rate', step: 'shops', retry_after: retryAfterOf(r.headers) };
  if (r.status < 200 || r.status >= 300) return { ok: false, error: 'refused', step: 'shops', status: r.status };
  const shops = arr(obj(r.body).shops).map(shopOf).filter((s) => s.id);
  return shops.length ? { ok: true, shops } : { ok: false, error: 'no_shop', step: 'shops' };
}

/** The image of a product as the compare popup shows it: the one Jumia marks primary, else the first. */
export function imageOf(product) {
  const imgs = arr(obj(product).images).map(obj);
  const pick = imgs.find((i) => i.primary === true) || imgs[0];
  return pick ? str(pick.url || pick.originalUrl) : null;
}

/**
 * One page of GET /catalog/products, read as the matching wants it: ONE ROW PER VARIATION — because a variation's seller SKU is that
 * variation and never the parent product. A product with no variations is one row on its own seller SKU (a simple product in Jumia's
 * model still answers with one variation; the fallback is there so a shop that answers none is not lost).
 *   row = { ref, sku, barcode, name, image, price, shop_id, variation, parent }
 * `ref` is what the row is kept by: the variation's own id, so a second pull writes the same row instead of a second one.
 */
export function rowsOfProduct(product) {
  const p = obj(product);
  const name = str(p.name);
  const image = imageOf(p);
  const shopId = str(obj(p.shop).id);
  const vars = arr(p.variations).map(obj).filter((v) => str(v.sellerSku) || str(v.id));
  if (!vars.length) {
    if (!p.parentSku) return [];
    return [{ ref: str(p.id), sku: str(p.parentSku), barcode: null, name, image, price: null, shop_id: shopId, variation: null, parent: str(p.parentSku) }];
  }
  return vars.map((v) => {
    const bc = obj(v.businessClients);
    const price = obj(obj(v.globalPrice).salePrice).value ?? obj(v.globalPrice).value ?? obj(obj(bc.price).salePrice).value ?? obj(bc.price).value ?? null;
    const n = Number(price);
    const sku = str(v.sellerSku) || str(bc.sku);
    // the row is kept by the variation's id; one Jumia answers without an id is kept by its seller SKU — a row with no ref at all would
    // be a new row on every pull (review T2-v1)
    return { ref: str(v.id) || (sku ? 'sku:' + sku : null), sku, barcode: str(v.barcodeEan) || null, name,
      image, price: Number.isFinite(n) && n > 0 ? n : null, shop_id: shopId, variation: str(v.id), parent: str(p.parentSku) };
  });
}

/**
 * One page of the catalogue: { ok, rows, next, size } — `next` is the token the next page is asked with, null when the list ended.
 * The filters are Jumia's own (`shopId`, `size`), and `cursor` is the previous page's `nextToken`.
 */
export async function jumiaProducts(fetch, token, opts) {
  const o = obj(opts);
  if (!token) return { ok: false, error: 'unauthorized', step: 'products' };
  const q = new URLSearchParams();
  if (o.shopId) q.set('shopId', String(o.shopId));
  q.set('size', String(Math.min(Math.max(Number(o.size) || JUMIA_SIZE, 1), JUMIA_SIZE)));
  if (o.cursor) q.set('token', String(o.cursor));
  const r = await call(fetch, BASE + '/catalog/products?' + q.toString(), token);
  if (r.error) return { ok: false, error: r.error, step: 'products' };
  if (r.status === 401 || r.status === 403) return { ok: false, error: 'unauthorized', step: 'products' };
  if (r.status === 429) return { ok: false, error: 'rate', step: 'products', retry_after: retryAfterOf(r.headers) };
  if (r.status < 200 || r.status >= 300) return { ok: false, error: 'refused', step: 'products', status: r.status };
  const body = obj(r.body);
  const products = arr(body.products);
  const rows = [];
  for (const p of products) for (const row of rowsOfProduct(p)) rows.push(row);
  const next = str(body.nextToken);
  return { ok: true, rows, next: next || null, products: products.length, size: Number(q.get('size')) };
}
