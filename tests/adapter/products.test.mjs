import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient, opsOf } from './stub-supabase.mjs';
// products.js (phase 5) against a stub IBSupabase: the mirror read by language (records = not Arabic, or Arabic without an English
// row; the Arabic name from the translation), the category paths and brands, the writes through woo-sync (bodies, reasons,
// skipped), the refresh of the written rows, the activity rows (ids and field names only), the permissions.
const src = readFileSync(new URL('../../app/js/adapter/products.js', import.meta.url), 'utf8');
const plain = (v) => JSON.parse(JSON.stringify(v));
const V1 = 'a0000000-0000-4000-8000-000000000001';
const ok = (data) => ({ data, error: null });
const EN = { id: 501, sku: 'IBTK-1', name: 'Lamp', image_url: 'https://x/a.jpg', vendor_id: V1, price: '1200', status: 'publish', permalink: 'https://x/p/501', lang: 'en', translation_ids: { ar: 601, en: 501 },
  type: 'simple', regular_price: '1500', sale_price: '1200', stock_quantity: 4, stock_status: 'instock', manage_stock: true, backorders: 'no', low_stock_amount: 2, total_sales: 9,
  category_ids: [16], brand_ids: [3], image_count: 5, weight: '1.2', featured: false, desc_filled: true, short_desc_filled: false, woo_modified_at: '2026-10-20T08:00:00Z', trashed_at: null };
const DRAFT = { ...EN, id: 502, name: 'Vase', status: 'draft', translation_ids: { en: 502 }, type: 'variable', manage_stock: false, stock_quantity: null, stock_status: 'onbackorder', sale_price: null, price: '300' };
const TRASHED = { ...EN, id: 503, name: 'Old', status: 'trash', translation_ids: null, trashed_at: '2026-10-21T09:00:00Z' };
const AR = [{ id: 601, name: 'لمبة', translation_ids: { ar: 601, en: 501 } }, { id: 700, name: 'منتج عربي بس', translation_ids: { ar: 700 } }];
const AR_ONLY = { ...EN, id: 700, name: 'منتج عربي بس', lang: 'ar', translation_ids: { ar: 700 }, category_ids: [], brand_ids: [] };
function load({ responses = {}, perms = { 'products.view': 'F', 'products.edit': 'F', 'products.trash': 'N' } } = {}) {
  const stub = stubClient({ responses: {
    products: (q) => (q.some((c) => c.op === 'or') ? ok([EN, DRAFT, TRASHED]) : q.some((c) => c.op === 'eq' && c.args[1] === 'ar') ? ok(AR) : q.some((c) => c.op === 'in') ? ok([EN, AR_ONLY].filter((r) => q.find((c) => c.op === 'in').args[1].includes(r.id))) : ok([])),
    woo_categories: ok([{ id: 15, name: 'ديكور', parent_id: null }, { id: 16, name: 'إضاءة', parent_id: 15 }]), woo_brands: ok([{ id: 3, name: 'Lusso', parent_id: null }]), ...responses } });
  const events = []; const logs = [];
  const window = { IBSupabase: { client: stub.client }, IBDirectory: { perm: (k) => perms[k] || 'N' },
    IBActivity: { dayBounds: (f, t) => ({ gte: /^\d{4}-\d{2}-\d{2}$/.test(f || '') ? 'G:' + f : null, lte: /^\d{4}-\d{2}-\d{2}$/.test(t || '') ? 'L:' + t : null }), log: (action, detail, meta) => { logs.push([action, detail, meta]); return Promise.resolve(); } },
    IBVendors: { store: { get: (id) => (id === V1 ? { id: V1, name: 'Art Craft', ratesVisible: true, rateHistory: [{ since: '2026-01-01', rate: 25 }] } : null) }, rateAt: (v, d) => v.rateHistory[0].rate, today: () => '2026-10-28' } };
  // the stock's own announcements (product-stock decision 20 — a read that failed is announced too) are told apart: «ib:products:stock»
  runInNewContext(src, { window, document: { dispatchEvent(e) { events.push(e.type + (e.detail && e.detail.stock ? ':stock' : '')); } }, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }, Promise, Date, Number, String, Array, Object, JSON, Map, Set, Error });
  return { P: window.IBProducts, stub, events, logs };
}

test('load: the non-Arabic rows (named columns, no raw), the Arabic names, the Arabic-only products in full; records + trash in the page shape', async () => {
  const { P, stub, events } = load();
  await P.load();
  assert.equal(P.state(), 'ready');
  const sel = opsOf(stub.calls, 'products').filter((c) => c.op === 'select').map((c) => c.args[0]);
  assert.ok(sel.every((s) => !s.includes('raw') && s !== '*'));
  const list = plain(P.list());
  assert.deepEqual(list.map((r) => [r.id, r.nameEn, r.nameAr, r.status]), [[501, 'Lamp', 'لمبة', 'منشور'], [502, 'Vase', '', 'مسودة'], [700, '', 'منتج عربي بس', 'منشور']]);
  const lamp = list[0];
  assert.deepEqual([lamp.cats, lamp.brands, lamp.sale, lamp.regular, lamp.stock, lamp.onDemand, lamp.alert, lamp.sales, lamp.vendor, lamp.imageCount, lamp.type, lamp.arId],
    [['ديكور › إضاءة'], ['Lusso'], 1200, 1500, 4, false, 2, 9, 'Art Craft', 5, 'Simple', 601]);
  assert.deepEqual([list[1].stock, list[1].onDemand, list[1].sale, list[1].type], [null, true, 300, 'Variable']);
  assert.deepEqual(plain(P.trash()).map((r) => [r.id, r.status]), [[503, 'المهملات']]);
  assert.deepEqual(plain(P.categories()).map((c) => c.path), ['ديكور', 'ديكور › إضاءة']);
  assert.ok(events.includes('ib:products'));
});

// 2026-12-26-dashboard-roles-tiles.md decision 1 (Safwat — «must count both language copies»): each copy keeps its own status, so a
// product is on the site when either copy is published; liveIn says which copies are, twin that it has both
test('the site state: either copy published = on the site, which copies are live, and whether it has both copies', async () => {
  const EN2 = { ...EN, id: 510, status: 'draft', translation_ids: { ar: 610, en: 510 } }; // the English a draft, the Arabic published
  const EN3 = { ...EN, id: 511, status: 'draft', translation_ids: { ar: 611, en: 511 } }; // the English a draft, the Arabic pending
  const ARS = [{ id: 601, name: 'لمبة', status: 'publish', translation_ids: { ar: 601, en: 501 } }, { id: 610, name: 'ب', status: 'publish', translation_ids: { ar: 610, en: 510 } },
    { id: 611, name: 'ج', status: 'pending', translation_ids: { ar: 611, en: 511 } }, { id: 700, name: 'منتج عربي بس', status: 'publish', translation_ids: { ar: 700 } }];
  const { P, stub } = load({ responses: { products: (q) => (q.some((c) => c.op === 'or') ? ok([EN, DRAFT, EN2, EN3]) : q.some((c) => c.op === 'eq' && c.args[1] === 'ar') ? ok(ARS)
    : q.some((c) => c.op === 'in') ? ok([AR_ONLY].filter((r) => q.find((c) => c.op === 'in').args[1].includes(r.id))) : ok([])) } });
  await P.load();
  assert.ok(opsOf(stub.calls, 'products').filter((c) => c.op === 'select').some((c) => /status/.test(c.args[0]) && /translation_ids/.test(c.args[0]) && !/raw/.test(c.args[0])), 'the Arabic rows are read with their status');
  const by = new Map(plain(P.list()).map((r) => [r.id, r]));
  assert.deepEqual([501, 502, 510, 511, 700].map((id) => { const r = by.get(id); return [id, r.status, r.siteStatus, r.liveIn, r.twin]; }), [
    [501, 'منشور', 'publish', 'both', true], [502, 'مسودة', 'draft', '', false], [510, 'مسودة', 'publish', 'ar', true], [511, 'مسودة', 'pending', '', true], [700, 'منشور', 'publish', 'ar', false]]);
  assert.equal(by.get(510).wooStatus, 'draft'); // the English copy's own status stays for the writes
});

test('no products.view: nothing read (orders.view alone is the orders screen\'s)', async () => {
  const { P, stub } = load({ perms: { 'orders.view': 'F' } });
  await P.load();
  assert.equal(stub.calls.filter((c) => c.op === 'from').length, 0);
  assert.deepEqual(plain(P.list()), []);
});

test('save: the product_save body (fields, ar, variations), logged with field names only, the row and its translation read again', async () => {
  const { P, stub, logs } = load({ responses: { 'fn:woo-sync': (o) => ({ data: { action: o.body.action, result: 'ok', counts: { saved: 2 } }, error: null }) } });
  await P.load();
  const r = await P.save(501, { fields: { regular_price: '1600' }, ar: { name: 'لمبة 2' }, variations: [] });
  assert.deepEqual(plain(r), { ok: true, result: 'ok', reason: null, counts: { saved: 2 }, brandAttr: null, arFailed: false });
  const inv = stub.calls.filter((c) => c.op === 'invoke').at(-1).args;
  assert.deepEqual(inv, ['woo-sync', { body: { action: 'product_save', id: 501, fields: { regular_price: '1600' }, ar: { name: 'لمبة 2' } } }]);
  assert.deepEqual(logs.at(-1).slice(0, 2), ['product.save', '#501 · regular_price, ar.name']);
  assert.ok(!JSON.stringify(logs).includes('1600'));
  const last = opsOf(stub.calls, 'products').filter((c) => c.op === 'in').at(-1).args;
  assert.deepEqual(last, ['id', [501, 601]]);
});

test('the brand in both places (comments plan decision 81): a save and a batch pass on how the «Product Brand» attribute followed — the worst answer of a batch\'s parts stands', async () => {
  const one = load({ responses: { 'fn:woo-sync': (o) => ({ data: { action: o.body.action, result: 'ok', counts: { saved: 1 }, brand_attr: 'no_attribute' }, error: null }) } });
  await one.P.load();
  assert.equal((await one.P.save(501, { fields: { brands: [4] } })).brandAttr, 'no_attribute');
  let n = 0; const states = ['ok', 'failed', 'same', 'same', 'same', 'same'];
  const many = load({ responses: { 'fn:woo-sync': (o) => ({ data: { action: o.body.action, result: 'ok', counts: { updated: o.body.update.length }, failed_ids: [], brand_attr: states[n++] }, error: null }) } });
  await many.P.load();
  const r = await many.P.batch(Array.from({ length: 60 }, (_, i) => ({ id: 1000 + i, brands: [4] })));
  assert.deepEqual([r.ok, r.updated, r.brandAttr, n], [true, 60, 'failed', 6]);
  const plainBatch = load({ responses: { 'fn:woo-sync': (o) => ({ data: { action: o.body.action, result: 'ok', counts: { updated: 1 }, failed_ids: [] }, error: null }) } });
  await plainBatch.P.load();
  assert.equal((await plainBatch.P.batch([{ id: 501, status: 'draft' }])).brandAttr, null);
});

test('the reasons: 401 forbidden, 400 invalid with the field, 409 no_translation, 502 woo_down; skipped push_disabled is not logged', async () => {
  const err = (status, body) => ({ data: null, error: { context: { status, json: async () => body } } });
  for (const [status, body, reason] of [[401, null, 'forbidden'], [400, { error: 'bad_field', field: 'sale_price' }, 'invalid'], [409, { error: 'no_translation' }, 'no_translation'], [502, null, 'woo_down']]) {
    const { P } = load({ responses: { 'fn:woo-sync': err(status, body) } });
    const r = await P.save(501, { fields: { sale_price: '1' } });
    assert.equal(r.reason, reason); assert.equal(r.ok, false);
    if (status === 400) assert.equal(r.field, 'sale_price');
  }
  const { P, logs } = load({ responses: { 'fn:woo-sync': ok({ result: 'skipped', reason: 'push_disabled' }) } });
  const r = await P.batch([{ id: 501, status: 'draft' }]);
  assert.deepEqual([r.ok, r.result, r.reason], [true, 'skipped', 'push_disabled']);
  assert.equal(logs.length, 0);
});

test('batch (10 a request — 27 Dec) / trash / restore: one after the other with progress, failed ids collected, one activity row with the ids', async () => {
  const { P, stub, logs } = load({ responses: { 'fn:woo-sync': (o) => ({ data: { result: 'ok', counts: { updated: o.body.update ? o.body.update.length - 1 : 0, done: o.body.ids ? o.body.ids.length : 0 }, failed_ids: o.body.update ? [o.body.update[0].id] : [] }, error: null }) } });
  const updates = Array.from({ length: 150 }, (_, i) => ({ id: i + 1, status: 'publish' }));
  const progress = [];
  const r = await P.batch(updates, (done, total) => progress.push(done + '/' + total));
  assert.deepEqual(plain([r.updated, r.failedIds]), [135, Array.from({ length: 15 }, (_, i) => i * 10 + 1)]);
  assert.deepEqual(plain(r.failedUpdates.slice(0, 2)), [{ id: 1, status: 'publish' }, { id: 11, status: 'publish' }], 'what is left, with the same values');
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').map((c) => c.args[1].body.update.length), Array(15).fill(10));
  assert.deepEqual(progress, Array.from({ length: 15 }, (_, i) => (i + 1) * 10 + '/150'));
  assert.equal(logs.at(-1)[0], 'product.bulk');
  const t = await P.trashIds([501, 502]);
  assert.deepEqual([t.ok, t.done], [true, 2]);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'products_trash', ids: [501, 502] });
  await P.restore([503]);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'products_restore', ids: [503] });
  assert.deepEqual(logs.slice(-2).map((l) => [l[0], l[1]]), [['product.trash', '#501 #502'], ['product.restore', '#503']]);
});

test('can + rateOf: products.edit / bulk / trash = F only; the maker rate when the rates are visible', async () => {
  const { P } = load({ perms: { 'products.view': 'P', 'products.edit': 'P', 'products.bulk': 'F', 'products.trash': 'F', 'sensitive.commission': 'F' } });
  assert.deepEqual(plain(P.can()), { view: true, edit: false, bulk: true, trash: true, add: false, commission: true }); // add: phase 12 T2
  assert.equal(P.rateOf(V1), 25);
  assert.equal(P.rateOf('other'), null);
});

test('commission (the owner\'s «Commission» column): the product\'s own Dokan commission, else the store\'s rate; vendor price = sale − commission; nothing without sensitive.commission', async () => {
  const perms = { 'products.view': 'F', 'sensitive.commission': 'F' };
  const { P, stub } = load({ perms, responses: { product_commissions: { data: [{ product_id: 502, rate: 20, type: 'percentage', fee: 10 }], error: null } } });
  await P.load();
  assert.deepEqual(opsOf(stub.calls, 'product_commissions')[0], { op: 'select', args: ['product_id, rate, type, fee', { count: 'exact' }] });
  const lamp = P.get(501); // store rate 25% (rateAt in the stub), no own commission
  assert.deepEqual(plain(P.commissionOf(lamp)), { amount: 300, rate: 25, fee: 0, source: 'store' });
  assert.equal(P.vendorPriceOf(lamp), 900);
  const vase = P.get(502); // its own 20% + 10 on 300
  assert.deepEqual(plain(P.commissionOf(vase)), { amount: 70, rate: 20, fee: 10, source: 'product' });
  assert.equal(P.vendorPriceOf(vase), 230);
  // decision 16: the figures without a price (the prices are computed from the maker's price)
  assert.deepEqual(plain(P.commissionParams(lamp)), { rate: 25, fee: 0, source: 'store' });
  assert.deepEqual(plain(P.commissionParams(vase)), { rate: 20, fee: 10, source: 'product' });
  assert.deepEqual(plain(P.commissionParams(Object.assign({}, lamp, { sale: null, price: null }))), { rate: 25, fee: 0, source: 'store' });
  const { P: P2, stub: s2 } = load({ perms: { 'products.view': 'F' } });
  await P2.load();
  assert.equal(s2.calls.filter((c) => c.table === 'product_commissions').length, 0);
  assert.equal(P2.commissionOf(P2.get(501)), null);
  assert.equal(P2.commissionParams(P2.get(501)), null);
});

// ---------------------------------------------------------------- phase 12 T2: «تكرار كمنتج جديد»

test('duplicate: woo-sync product_duplicate, the new rows read again, logged with the two ids and the SKU only; skipped / refused / forbidden answered; can().add = products.add', async () => {
  const { P, stub, logs } = load({ perms: { 'products.view': 'F', 'products.add': 'F' }, responses: { 'fn:woo-sync': { data: { action: 'product_duplicate', result: 'ok', id: 900, sku: 'IBTAR1234', variations: { done: 2, failed: 0 }, ar: 901, ar_code: null, author: 'ok' }, error: null } } });
  await P.load();
  assert.equal(P.can().add, true);
  const r = await P.duplicate(501);
  assert.deepEqual(plain(r), { ok: true, result: 'ok', id: 900, sku: 'IBTAR1234', ar: 901, arCode: null, variations: { done: 2, failed: 0 }, author: 'ok' });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args, ['woo-sync', { body: { action: 'product_duplicate', id: 501 } }]);
  assert.deepEqual(logs.at(-1).slice(0, 2), ['product.duplicate', '#501 #900 · IBTAR1234']);
  assert.deepEqual(opsOf(stub.calls, 'products').filter((c) => c.op === 'in').at(-1).args, ['id', [900, 901]], 'the copy and its translation read into the mirror');
  const sk = load({ responses: { 'fn:woo-sync': { data: { action: 'product_duplicate', result: 'skipped', reason: 'push_disabled' }, error: null } } });
  assert.deepEqual(plain(await sk.P.duplicate(501)), { ok: true, result: 'skipped', reason: 'push_disabled' });
  const fail = (status, body) => ({ data: null, error: { context: { status, json: async () => body } } });
  assert.equal((await load({ responses: { 'fn:woo-sync': fail(502, { error: 'product_invalid_sku' }) } }).P.duplicate(501)).reason, 'refused');
  assert.equal((await load({ responses: { 'fn:woo-sync': fail(502, { error: 'woo_error' }) } }).P.duplicate(501)).reason, 'woo_down');
  assert.equal((await load({ responses: { 'fn:woo-sync': fail(401, {}) } }).P.duplicate(501)).reason, 'forbidden');
  assert.equal(load().P.can().add, false);
});

test('load({ quiet }) (IBLive — 0104): a live re-read stays «ready» (the page never shows «بنحمّل المنتجات…»); a failed one keeps the records', async () => {
  const { P, stub, events } = load();
  await P.load(); assert.equal(P.state(), 'ready'); const n = P.list().length; assert.ok(n > 0);
  events.length = 0;
  const p = P.load({ quiet: true });
  assert.equal(P.state(), 'ready'); assert.equal(events.length, 0, 'no «loading» announcement'); await p;
  assert.deepEqual(events.filter((e) => e === 'ib:products'), ['ib:products'], 'one announcement with the fresh records');
  stub.responses.woo_brands = { data: null, error: { code: '500' } }; events.length = 0;
  await P.load({ quiet: true });
  assert.equal(P.state(), 'ready'); assert.equal(P.list().length, n); assert.deepEqual(events.filter((e) => e === 'ib:products'), []);
});

// product-stock decision 20: the product page waits on the figures — a read that failed says so (stockFailed) and is announced once,
// not on every retry; a read that works clears it
test('loadStock: a failed read → stockFailed and one announcement; failing again stays quiet; a good read clears it', async () => {
  const { P, stub, events } = load({ responses: { 'rpc:product_stock_list': { data: null, error: { code: '500' } } } });
  await P.loadStock();
  assert.equal(P.stockReady(), false); assert.equal(P.stockFailed(), true);
  assert.deepEqual(events.filter((e) => e === 'ib:products:stock'), ['ib:products:stock']);
  events.length = 0; await P.loadStock();
  assert.equal(P.stockFailed(), true); assert.deepEqual(events, [], 'the second failure is not announced again');
  stub.responses['rpc:product_stock_list'] = ok([{ sku: 'IBTK-1', hub_mine: 2, hub_trust: 1, hub_held: 0, maker_ready: 3 }]);
  await P.loadStock();
  assert.equal(P.stockReady(), true); assert.equal(P.stockFailed(), false); assert.deepEqual(events, ['ib:products:stock']);
  assert.deepEqual([P.stockOf('IBTK-1').hub, P.stockOf('IBTK-1').total], [3, 6]);
});

// comments decision 80 (the owner 15 Nov): the products' log has the period filter
test('loadLog with a period: the rows of those Cairo days from the server (up to 1000); without one the newest 200', async () => {
  const { P, stub } = load({ responses: { activity_log: { data: [{ id: 5, at: '2026-11-05T10:00:00Z', action: 'product.save', new_value: '#12 · name', entity_id: '12', actor: { name: 'سارة' } }], error: null } } });
  const ops = () => stub.calls.filter((c) => c.table === 'activity_log' && ['gte', 'lte', 'limit'].includes(c.op)).map((c) => [c.op].concat(c.args));
  const a = await P.loadLog();
  assert.deepEqual(JSON.parse(JSON.stringify(a.map((x) => [x.id, x.action, x.actor, x.productId]))), [[5, 'product.save', 'سارة', 12]]);
  assert.deepEqual(ops(), [['limit', 200]]);
  await P.loadLog({ from: '2026-11-01', to: '2026-11-10' });
  assert.deepEqual(ops().slice(1), [['gte', 'at', 'G:2026-11-01'], ['lte', 'at', 'L:2026-11-10'], ['limit', 1000]]);
});


// 2026-12-26-instinct-items.md item 1: the first page brings the count, the pages left go out together — the same number of
// requests as one by one (no empty page asked for), and a count missing = one by one as before
test('load: 2,500 rows = 3 requests, the first one with count=exact, the other two together; no count = one by one', async () => {
  const rows = Array.from({ length: 2500 }, (_, i) => ({ ...EN, id: 10000 + i, translation_ids: { en: 10000 + i } }));
  const page = (q, withCount) => { const r = q.find((c) => c.op === 'range'); const [a, b] = r ? r.args : [0, 999]; const out = { data: rows.slice(a, b + 1), error: null }; if (withCount) out.count = rows.length; return out; };
  const run = async (withCount) => {
    const { P, stub } = load({ responses: { products: (q) => (q.some((c) => c.op === 'or') ? page(q, withCount && q.some((c) => c.op === 'select' && c.args[1] && c.args[1].count === 'exact')) : ok([])) } });
    await P.load();
    const reads = opsOf(stub.calls, 'products').filter((c) => c.op === 'range').map((c) => c.args);
    return { P, reads, firstCount: opsOf(stub.calls, 'products').filter((c) => c.op === 'select').some((c) => c.args[1] && c.args[1].count === 'exact') };
  };
  const a = await run(true);
  assert.equal(a.P.list().length, 2500);
  assert.ok(a.firstCount);
  assert.deepEqual(a.reads.filter((r) => r[0] >= 0 && r[1] - r[0] === 999).map((r) => r[0]).filter((v, i, l) => l.indexOf(v) === i).sort((x, y) => x - y).slice(0, 3), [0, 1000, 2000]);
  const b = await run(false);
  assert.equal(b.P.list().length, 2500);
});

test('batch (27 Dec): the Arabic copy that did not follow is left too (arFailedIds), and a request that never came back leaves its products with the same values', async () => {
  let n = 0;
  const { P } = load({ responses: { 'fn:woo-sync': (o) => (++n === 2 ? { data: null, error: { context: { status: 502, json: async () => ({ error: 'woo_error' }) } } } : { data: { result: 'ok', counts: { updated: o.body.update.length }, failed_ids: [], ar_failed_ids: [o.body.update[1].id] }, error: null }) } });
  const r = await P.batch(Array.from({ length: 12 }, (_, i) => ({ id: i + 1, status: 'draft' })));
  assert.deepEqual(plain([r.ok, r.updated, r.failedIds, r.arFailedIds]), [true, 10, [11, 12], [2]]);
  assert.deepEqual(plain(r.failedUpdates), [{ id: 2, status: 'draft' }, { id: 11, status: 'draft' }, { id: 12, status: 'draft' }]);
});
