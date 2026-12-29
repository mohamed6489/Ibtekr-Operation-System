// IBThirdParty against a stub client (0329): the reads under RLS, the writes through the RPCs only, the argument names the
// migration declares, and the refusals — a page that is never told «ok» when the server said no.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { stubClient, opsOf } from './stub-supabase.mjs';

const RULES = readFileSync(new URL('../../app/js/pages/thirdparty-rules.js', import.meta.url), 'utf8');
const SRC = readFileSync(new URL('../../app/js/adapter/thirdparty.js', import.meta.url), 'utf8');
const ok = (data) => ({ data, error: null });
const plain = (v) => JSON.parse(JSON.stringify(v));

const STORES = [
  { key: 'amazon', state: 'connected', paused: false, last_sync_at: '2026-12-28T10:00:00+00:00', last_error: null, products: 40, orders: 3 },
  { key: 'noon', state: 'needs_link', paused: false, last_sync_at: null, last_error: null, products: 0, orders: 0 },
];
const PERMS = { 'thirdparty.view': 'F', 'thirdparty.manage': 'F', 'sensitive.commission': 'F' };

function load({ responses = {}, perms = PERMS, client = true } = {}) {
  const stub = stubClient({ responses });
  // the two files run in one context where window is the context itself, so a file's own global lands where the other looks for it
  const ctx = { IBSupabase: { client: client ? stub.client : null }, IBDirectory: { perm: (k) => perms[k] || 'N' } };
  ctx.window = ctx;
  runInNewContext(RULES, ctx);
  runInNewContext(SRC, ctx);
  return { T: ctx.IBThirdParty, calls: stub.calls, responses: stub.responses };
}
const rpcs = (calls) => calls.filter((c) => c.op === 'rpc').map((c) => c.args);

test('can(): view · manage · commission come from the directory, and «مش متاح» is the default', () => {
  assert.deepEqual(plain(load().T.can()), { view: true, manage: true, commission: true });
  assert.deepEqual(plain(load({ perms: { 'thirdparty.view': 'R' } }).T.can()), { view: true, manage: false, commission: false });
  assert.deepEqual(plain(load({ perms: {} }).T.can()), { view: false, manage: false, commission: false });
});

test('state() is one RPC (tp_state) and hands back the shops, the KPIs and the stamp', async () => {
  const { T, calls } = load({ responses: { 'rpc:tp_state': ok({ stores: STORES, kpis: { products: 40, orders: 3 }, at: '2026-12-28T10:00:00+00:00' }) } });
  const r = await T.state();
  assert.equal(r.ok, true);
  assert.equal(r.stores.length, 2);
  assert.equal(r.kpis.products, 40);
  assert.deepEqual(rpcs(calls), [['tp_state', {}]]);
});

test('store(key) refuses a key that is not a shop before it calls anything, and names p_store when it does', async () => {
  const { T, calls } = load({ responses: { 'rpc:tp_store': ok({ key: 'amazon', state: 'connected' }) } });
  assert.equal((await T.store('woo')).reason, 'invalid');
  assert.deepEqual(rpcs(calls), []);
  const r = await T.store('amazon');
  assert.equal(r.ok, true);
  assert.equal(r.store.state, 'connected');
  assert.deepEqual(rpcs(calls), [['tp_store', { p_store: 'amazon' }]]);
});

test('products(): the three filters by their declared names, and a limit that never leaves 1…1000', async () => {
  const { T, calls } = load({ responses: { 'rpc:tp_products_list': ok({ rows: [{ channel_sku: 'A1', state: 'review' }] }) } });
  const r = await T.products('amazon', { state: 'review', q: 'كيس', limit: 5000 });
  assert.equal(r.ok, true);
  assert.equal(r.rows[0].state, 'review');
  assert.deepEqual(rpcs(calls), [['tp_products_list', { p_store: 'amazon', p_state: 'review', p_q: 'كيس', p_limit: 1000 }]]);
  await T.products('amazon', { limit: -5 });
  assert.equal(rpcs(calls)[1][1].p_limit, 1);
  await T.products('amazon', { limit: 0 });
  assert.equal(rpcs(calls)[2][1].p_limit, 200, 'no limit asked = the default page');
  await T.products('amazon');
  assert.deepEqual(rpcs(calls)[3][1], { p_store: 'amazon', p_state: null, p_q: null, p_limit: 200 });
});

test('rates(): the shop\'s history newest first, flattened to { store, category_id, pct, since }', async () => {
  const { T, calls } = load({ responses: { tp_rates: ok([{ category_id: null, pct: 15, since: '2026-06-01', tp_stores: { key: 'amazon' } }]) } });
  const r = await T.rates('amazon');
  assert.deepEqual(plain(r.rows), [{ store: 'amazon', category_id: null, pct: 15, since: '2026-06-01' }]);
  assert.ok(opsOf(calls, 'tp_rates').some((c) => c.op === 'eq' && c.args[0] === 'tp_stores.key' && c.args[1] === 'amazon'));
  assert.ok(opsOf(calls, 'tp_rates').some((c) => c.op === 'order' && c.args[0] === 'since' && c.args[1].ascending === false));
});

test('rateSet(): a percentage outside 0…100 is refused here, never sent', async () => {
  const { T, calls } = load({ responses: { 'rpc:tp_rate_set': ok({ ok: true }) } });
  assert.equal((await T.rateSet('amazon', null, 100, '2026-12-01')).reason, 'invalid');
  assert.equal((await T.rateSet('amazon', null, -1, '2026-12-01')).reason, 'invalid');
  assert.equal((await T.rateSet('amazon', null, 'abc', '2026-12-01')).reason, 'invalid');
  assert.deepEqual(rpcs(calls), []);
  assert.equal((await T.rateSet('amazon', null, 15, '2026-12-01')).ok, true);
  assert.deepEqual(rpcs(calls), [['tp_rate_set', { p_store: 'amazon', p_category: null, p_pct: 15, p_since: '2026-12-01' }]]);
});

test('rateSet(): with neither the commission nor the manage right, the button does nothing', async () => {
  const { T, calls } = load({ perms: { 'thirdparty.view': 'F' }, responses: { 'rpc:tp_rate_set': ok({}) } });
  assert.equal((await T.rateSet('amazon', null, 15, null)).reason, 'forbidden');
  assert.deepEqual(rpcs(calls), []);
});

test('link() and unlink(): manage only, and every field by the name the function declares', async () => {
  const { T, calls } = load({ responses: { 'rpc:tp_product_link': ok({ linked: true }), 'rpc:tp_product_unlink': ok({ unlinked: true }) } });
  await T.link('amazon', '9001', { sku: 'IBT1', asin: 'B0X', method: 'manual', name: 'كيس' });
  assert.deepEqual(rpcs(calls)[0], ['tp_product_link', { p_store: 'amazon', p_product: 9001, p_sku: 'IBT1', p_asin: 'B0X', p_barcode: null, p_method: 'manual', p_name: 'كيس' }]);
  await T.unlink('amazon', 9001);
  assert.deepEqual(rpcs(calls)[1], ['tp_product_unlink', { p_store: 'amazon', p_product: 9001 }]);
  const off = load({ perms: { 'thirdparty.view': 'F' }, responses: { 'rpc:tp_product_link': ok({}) } });
  assert.equal((await off.T.link('amazon', 9001, {})).reason, 'forbidden');
  assert.equal((await off.T.unlink('amazon', 9001)).reason, 'forbidden');
  assert.deepEqual(rpcs(off.calls), []);
});

test('priceSet(): a price of zero is refused; otherwise the five numbers go by their names', async () => {
  const { T, calls } = load({ responses: { 'rpc:tp_price_set': ok({ price: 1539 }) } });
  assert.equal((await T.priceSet('amazon', 9001, { price: 0 })).reason, 'invalid');
  assert.deepEqual(rpcs(calls), []);
  const r = await T.priceSet('amazon', 9001, { price: 1539, commission: 15, margin: 20.02, maker: 1000 });
  assert.equal(r.ok, true);
  assert.deepEqual(rpcs(calls), [['tp_price_set', { p_store: 'amazon', p_product: 9001, p_price: 1539, p_commission: 15, p_margin: 20.02, p_maker: 1000 }]]);
  // the manage right without the commission: the price is computed from the commission, so the server refuses it — and so does this gate
  const half = load({ perms: { 'thirdparty.view': 'F', 'thirdparty.manage': 'F' }, responses: { 'rpc:tp_price_set': ok({}) } });
  assert.equal((await half.T.priceSet('amazon', 9001, { price: 1539 })).reason, 'forbidden');
  assert.deepEqual(rpcs(half.calls), []);
});

test('pushStatus(): the shop\'s own word goes to the server, and a status with no word is refused here', async () => {
  const { T, calls } = load({ responses: { 'rpc:tp_status_push': ok({ queued: true }) } });
  assert.equal((await T.pushStatus('noon', 12, 'جاري التنفيذ')).reason, 'invalid', 'noon has no map yet — nothing is guessed');
  assert.deepEqual(rpcs(calls), []);
  await T.pushStatus('amazon', 12, 'جاري التنفيذ');
  assert.deepEqual(rpcs(calls), [['tp_status_push', { p_store: 'amazon', p_order: 12, p_status: 'Unshipped' }]]);
});

test('orderRef(id): one order\'s own row, its address kept — an order with none yet is asked again, and a refusal is never «no link»', async () => {
  const { T, calls, responses } = load({ responses: { tp_orders: ok([{ order_id: 181668, url: 'https://sellercentral.amazon.eg/orders/171-1' }]) } });
  const reads = () => opsOf(calls, 'tp_orders').filter((c) => c.op === 'select').length;
  assert.equal(T.urlOf(181668), '', 'nothing is known before the read');
  assert.deepEqual(plain(await T.orderRef(181668)), { ok: true, url: 'https://sellercentral.amazon.eg/orders/171-1' });
  assert.equal(T.urlOf('181668'), 'https://sellercentral.amazon.eg/orders/171-1');
  assert.ok(opsOf(calls, 'tp_orders').some((c) => c.op === 'eq' && c.args[0] === 'order_id' && c.args[1] === 181668), 'its row, not the table');
  assert.ok(opsOf(calls, 'tp_orders').some((c) => c.op === 'limit' && c.args[0] === 1));
  await T.orderRef('181668'); assert.equal(reads(), 1, 'an address does not move: the second call is served here');
  responses.tp_orders = ok([]);
  assert.deepEqual(plain(await T.orderRef(5)), { ok: true, url: '' }); await T.orderRef(5);
  assert.equal(reads(), 3, 'no address yet = asked again the next time');
  responses.tp_orders = { data: null, error: { code: '42501', message: 'permission denied' } };
  assert.equal((await T.orderRef(6)).ok, false);
  assert.equal((await T.orderRef('')).reason, 'invalid'); assert.equal(reads(), 4, 'an empty id asks nobody');
});

test('a server that has not had 0329 yet says «لسه مااتفعّلش», and a missing client says «مش متصل» — never ok', async () => {
  const { T } = load({ responses: { 'rpc:tp_state': { data: null, error: { code: 'PGRST202', message: 'not found' } } } });
  assert.equal((await T.state()).reason, 'not_ready');
  assert.equal((await T.state()).ok, false);
  const off = load({ client: false });
  assert.equal((await off.T.state()).reason, 'network');
  assert.equal((await off.T.rates('amazon')).reason, 'network');
  const denied = load({ responses: { 'rpc:tp_state': { data: null, error: { code: '42501' } } } });
  assert.equal((await denied.T.state()).reason, 'forbidden');
});
