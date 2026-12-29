// tp-jumia: reading a Jumia Vendor Center shop (T2). The docs are Jumia's own GPM document (v1.3, read 29 Dec 2026): GET /shops, and
// GET /catalog/products paginated by «next token», with the seller SKU on the VARIATION. Every call is a GET — nothing here writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jumiaProducts, jumiaShops, rowsOfProduct, shopOf, retryAfterOf, JUMIA_SIZE } from '../../supabase/functions/_shared/tp-jumia.js';

const headers = (h = {}) => ({ get: (k) => h[String(k).toLowerCase()] ?? null });
/** a fetch that answers `answer(url)` and records every call */
function fakeFetch(answer) {
  const calls = [];
  const f = (url, opts) => {
    calls.push({ url: String(url), method: (opts && opts.method) || 'GET', headers: (opts && opts.headers) || {} });
    const a = answer(String(url), calls.length);
    return Promise.resolve({ status: a.status ?? 200, headers: headers(a.headers), json: () => Promise.resolve(a.body) });
  };
  f.calls = calls;
  return f;
}

const SHOPS = {
  shops: [
    { id: 'shop-ng', name: 'Ibtekr NG', email: 'ng@x', businessClients: [{ name: 'Jumia', code: 'jumia-ng', countryCode: 'NG', status: 'ACTIVE' }] },
    { id: 'shop-eg', name: 'Ibtekr EG', email: 'eg@x', businessClients: [
      { name: 'Jumia', code: 'jumia-ng', countryCode: 'NG', status: 'INACTIVE' },
      { name: 'Jumia', code: 'jumia-eg', countryCode: 'EG', status: 'ACTIVE', shortCode: 'EG100' }] },
  ],
};

test('a shop is read with the country it actually sells in — the active client, not the first', () => {
  const s = shopOf(SHOPS.shops[1]);
  assert.equal(s.id, 'shop-eg');
  assert.equal(s.name, 'Ibtekr EG');
  assert.equal(s.country, 'EG');
  assert.equal(s.code, 'jumia-eg');
  const ng = shopOf(SHOPS.shops[0]);
  assert.equal(ng.country, 'NG');
});

test('GET /shops: one shop is enough; an answer with none is an error, not an empty success', async () => {
  const f = fakeFetch(() => ({ body: SHOPS }));
  const r = await jumiaShops(f, 'tok');
  assert.equal(r.ok, true);
  assert.equal(r.shops.length, 2);
  assert.equal(f.calls[0].url, 'https://vendor-api.jumia.com/shops');
  assert.equal(f.calls[0].method, 'GET');
  assert.equal(f.calls[0].headers.Authorization, 'Bearer tok');
  const empty = await jumiaShops(fakeFetch(() => ({ body: { shops: [] } })), 'tok');
  assert.deepEqual([empty.ok, empty.error], [false, 'no_shop']);
});

test('GET /shops: a 401 is «unauthorized» and a 429 is «rate» with its Retry-After', async () => {
  const bad = await jumiaShops(fakeFetch(() => ({ status: 401, body: null })), 'tok');
  assert.deepEqual([bad.ok, bad.error], [false, 'unauthorized']);
  const slow = await jumiaShops(fakeFetch(() => ({ status: 429, body: null, headers: { 'retry-after': '30' } })), 'tok');
  assert.deepEqual([slow.ok, slow.error, slow.retry_after], [false, 'rate', 30]);
});

test('a product is one row per variation, on the variation’s own seller SKU — never the parent product', () => {
  const rows = rowsOfProduct({
    id: 'ps-1', name: 'كيس مكرمية', parentSku: 'IBT-100', shop: { id: 'shop-eg' },
    images: [{ url: 'https://img/2.jpg', primary: false }, { url: 'https://img/1.jpg', primary: true }],
    variations: [
      { id: 'v-1', sellerSku: 'IBT-100-BE', barcodeEan: '123', globalPrice: { value: 100, salePrice: { value: 90 } } },
      { id: 'v-2', sellerSku: 'IBT-100-WH', barcodeEan: null, globalPrice: { value: 120 } },
    ],
  });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.sku), ['IBT-100-BE', 'IBT-100-WH']);
  assert.deepEqual(rows.map((r) => r.ref), ['v-1', 'v-2']);
  assert.equal(rows[0].price, 90); // the sale price when there is one
  assert.equal(rows[1].price, 120);
  assert.equal(rows[0].image, 'https://img/1.jpg'); // the primary image, not the first
  assert.equal(rows[0].shop_id, 'shop-eg');
  assert.equal(rows[0].parent, 'IBT-100');
});

test('a product with no variations is one row on its parent SKU; one with neither is not a row at all', () => {
  const one = rowsOfProduct({ id: 'ps-2', name: 'وسادة', parentSku: 'IBT-200', images: [], variations: [] });
  assert.deepEqual(one.map((r) => [r.ref, r.sku, r.variation]), [['ps-2', 'IBT-200', null]]);
  assert.deepEqual(rowsOfProduct({ id: 'ps-3', name: 'بلا SKU', variations: [] }), []);
});

test('GET /catalog/products asks for a full page with the shop and the token, and answers the next one', async () => {
  const f = fakeFetch((url) => (url.includes('token=p2')
    ? { body: { products: [{ id: 'ps-9', name: 'ب', parentSku: 'S9', variations: [{ id: 'v9', sellerSku: 'S9' }] }] } }
    : { body: { products: [{ id: 'ps-1', name: 'أ', variations: [{ id: 'v1', sellerSku: 'S1' }] }], nextToken: 'p2' } }));
  const p1 = await jumiaProducts(f, 'tok', { shopId: 'shop-eg', size: 500 });
  assert.equal(p1.ok, true);
  assert.equal(p1.rows.length, 1);
  assert.equal(p1.next, 'p2');
  const url = new URL(f.calls[0].url);
  assert.equal(url.pathname, '/catalog/products');
  assert.equal(url.searchParams.get('shopId'), 'shop-eg');
  assert.equal(url.searchParams.get('size'), String(JUMIA_SIZE)); // 500 is not Jumia's: the maximum is asked for
  assert.equal(url.searchParams.get('token'), null); // the first page has no token
  const p2 = await jumiaProducts(f, 'tok', { shopId: 'shop-eg', cursor: p1.next });
  assert.equal(p2.next, null); // the last page says so
  assert.equal(new URL(f.calls[1].url).searchParams.get('token'), 'p2');
  assert.equal(f.calls.every((c) => c.method === 'GET'), true);
});

test('a 429 keeps the page for the next run: it is an answer with a wait, not a thrown error', async () => {
  const r = await jumiaProducts(fakeFetch(() => ({ status: 429, headers: { 'retry-after': 'Tue, 29 Dec 2026 00:00:00 GMT' } })), 'tok', {});
  assert.deepEqual([r.ok, r.error], [false, 'rate']);
  assert.equal(typeof r.retry_after, 'number');
  assert.equal(r.retry_after >= 0, true);
});

test('Retry-After is read both ways Jumia could send it, and a missing one is null', () => {
  assert.equal(retryAfterOf(headers({ 'retry-after': '12' })), 12);
  assert.equal(retryAfterOf(headers({ 'retry-after': new Date(Date.now() + 60_000).toUTCString() })) >= 55, true);
  assert.equal(retryAfterOf(headers({})), null);
  assert.equal(retryAfterOf(null), null);
});

test('no token, no call: the reader refuses before it asks', async () => {
  const f = fakeFetch(() => ({ body: SHOPS }));
  assert.equal((await jumiaShops(f, '')).ok, false);
  assert.equal((await jumiaProducts(f, '', {})).ok, false);
  assert.equal(f.calls.length, 0);
});

test('a variation Jumia answers with no id of its own is kept by its seller SKU — never a row with no ref (review T2-v1)', () => {
  const rows = rowsOfProduct({ id: 'p-1', name: 'x', parentSku: 'P', shop: { id: 's' }, variations: [{ sellerSku: 'IBT-9' }, { id: 'v-2', sellerSku: 'IBT-8' }] });
  assert.deepEqual(rows.map((r) => r.ref), ['sku:IBT-9', 'v-2']);
});
