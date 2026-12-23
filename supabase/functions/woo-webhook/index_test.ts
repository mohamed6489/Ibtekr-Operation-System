// deno-lint-ignore-file no-explicit-any
// woo-webhook handler tests: fake Woo fetch + in-memory Supabase client (../_test/fakes.ts); every case asserts the
// recorded writes / calls, not only the status code.
import { assert, assertEquals, assertFalse, assertStringIncludes } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import {
  ENV, NOW, PHONE, STATUS_MAP, WC_AUTH, fakeDb, fakeWoo, sign, vendorId, vendorRow, wooOrder, wooProduct, wooStore, wooSub, writtenText,
} from '../_test/fakes.ts';

type Opts = { seed?: Record<string, any[]>; routes?: Record<string, any>; env?: Record<string, string>; fail?: (c: any) => any };

function setup({ seed = {}, routes = {}, env = {}, fail }: Opts = {}) {
  const db = fakeDb({ status_map: STATUS_MAP, vendors: [vendorRow(44), vendorRow(2376)], ...seed }, { fail });
  const woo = fakeWoo(routes);
  return { db, woo, deps: { env: { ...ENV, ...env }, fetch: woo.fetch, db, now: () => NOW } };
}

type Delivery = { topic?: string | null; id?: string | null; signature?: string | null; secret?: string; contentType?: string };
async function deliver(deps: any, payload: unknown, o: Delivery = {}) {
  const body = (payload instanceof Uint8Array || typeof payload === 'string' ? payload : JSON.stringify(payload)) as string | Uint8Array<ArrayBuffer>;
  const headers: Record<string, string> = { 'content-type': o.contentType ?? 'application/json', 'x-wc-webhook-id': '901' };
  const topic = o.topic === undefined ? 'order.updated' : o.topic;
  if (topic) headers['x-wc-webhook-topic'] = topic;
  const id = o.id === undefined ? 'd-1' : o.id;
  if (id) headers['x-wc-webhook-delivery-id'] = id;
  const signature = o.signature === undefined ? await sign(body, o.secret ?? ENV.WOO_WEBHOOK_SECRET) : o.signature;
  if (signature) headers['x-wc-webhook-signature'] = signature;
  const res = await handler(new Request('https://fn.test/woo-webhook', { method: 'POST', headers, body }), deps);
  return { res, body: await res.json() };
}

// The woo_webhook_events.delivery_id a delivery is deduplicated on: `<delivery id>:<signature>`.
const keyOf = async (payload: unknown, id = 'd-1') => `${id}:${await sign(JSON.stringify(payload), ENV.WOO_WEBHOOK_SECRET)}`;
const subsRoute = (subs: any[]) => ({ 'GET wc/v3/orders': (c: any) => (c.query.parent ? { body: subs } : undefined) });
const ops = (db: any) => db.writes().filter((w: any) => !w.error).map((w: any) => `${w.op} ${w.table}`);

// ---------------------------------------------------------------- authentication

Deno.test('a bad signature → 401, one woo_sync_log error row, nothing else read from Woo or written', async () => {
  const { db, woo, deps } = setup();
  const { res, body } = await deliver(deps, wooOrder(), { signature: 'bm90LXRoZS1zaWduYXR1cmU=' });
  assertEquals(res.status, 401);
  assertEquals(body, { error: 'bad_signature' });
  assertEquals(ops(db), ['insert woo_sync_log']);
  const [log] = db.rows('woo_sync_log');
  assertEquals([log.kind, log.direction, log.result, log.detail], ['webhook', 'in', 'error', { error: 'bad_signature' }]);
  assertEquals(woo.calls.length, 0);
});

Deno.test('a missing signature or one made with another secret → 401', async () => {
  for (const o of [{ signature: null }, { secret: 'another-secret' }]) {
    const { db, deps } = setup();
    const { res } = await deliver(deps, wooOrder(), o);
    assertEquals(res.status, 401);
    assertEquals(db.rows('orders').length, 0);
    assertEquals(db.rows('woo_webhook_events').length, 0);
  }
});

Deno.test('WOO_WEBHOOK_SECRET not set → 500, nothing processed (never "allow"), even for a body "signed" with an empty secret', async () => {
  const { db, woo, deps } = setup({ env: { WOO_WEBHOOK_SECRET: '' } });
  const { res, body } = await deliver(deps, wooOrder(), { secret: 'x' });
  assertEquals(res.status, 500);
  assertEquals(body, { error: 'not_configured' });
  assertEquals(ops(db), ['insert woo_sync_log']);
  assertEquals(db.rows('woo_webhook_events').length + db.rows('orders').length, 0);
  assertEquals(woo.calls.length, 0);
});

Deno.test('a WooCommerce ping (no topic header, body webhook_id=N) → 200 ignored with no read or write', async () => {
  for (const payload of ['webhook_id=901', '{"webhook_id":901}']) {
    const { db, woo, deps } = setup();
    const { res, body } = await deliver(deps, payload, { topic: null, signature: null, id: null, contentType: 'application/x-www-form-urlencoded' });
    assertEquals(res.status, 200);
    assertEquals(body, { status: 'ignored' });
    assertEquals(db.calls.length, 0);
    assertEquals(woo.calls.length, 0);
  }
});

Deno.test('a ping-shaped body WITH a topic header still needs the signature (401 unsigned)', async () => {
  const { db, deps } = setup();
  const { res } = await deliver(deps, 'webhook_id=901', { topic: 'order.updated', signature: null });
  assertEquals(res.status, 401);
  assertEquals(ops(db), ['insert woo_sync_log']);
});

Deno.test('GET → 405', async () => {
  const { deps } = setup();
  const res = await handler(new Request('https://fn.test/woo-webhook'), deps as any);
  assertEquals(res.status, 405);
  await res.body?.cancel();
});

// ---------------------------------------------------------------- idempotency

Deno.test('a duplicate delivery (same delivery id, same signed body) → 200 duplicate and no further writes or Woo calls', async () => {
  const { db, woo, deps } = setup({ seed: { woo_webhook_events: [{ id: 1, delivery_id: await keyOf(wooOrder()), topic: 'order.updated', status: 'ok' }] } });
  const { res, body } = await deliver(deps, wooOrder());
  assertEquals(res.status, 200);
  assertEquals(body, { status: 'duplicate' });
  assertEquals(ops(db), []);
  assertEquals(db.writes().map((w: any) => [w.op, w.table, w.error?.code]), [['insert', 'woo_webhook_events', '23505']]);
  assertEquals(db.rows('orders').length, 0);
  assertEquals(db.row('woo_webhook_events', 1).status, 'ok');
  assertEquals(woo.calls.length, 0);
});

Deno.test('a redelivery of a delivery that failed is processed again on the same event row', async () => {
  const { db, deps } = setup({ seed: { woo_webhook_events: [{ id: 1, delivery_id: await keyOf(wooOrder()), topic: 'order.updated', status: 'error', error: 'boom' }] }, routes: subsRoute([]) });
  const { body } = await deliver(deps, wooOrder());
  assertEquals(body, { status: 'ok', id: 1001 });
  assertEquals(db.rows('woo_webhook_events').length, 1);
  assertEquals([db.row('woo_webhook_events', 1).status, db.row('woo_webhook_events', 1).error], ['ok', null]);
  assertEquals(db.rows('orders').length, 1);
});

Deno.test('two deliveries sharing a delivery id (one webhook, same second) with different bodies → both processed; the same body again → duplicate', async () => {
  const { db, deps } = setup({ routes: subsRoute([]) });
  const later = wooOrder({ status: 'completed', date_modified_gmt: '2026-10-20T11:00:01' });
  assertEquals((await deliver(deps, wooOrder())).body, { status: 'ok', id: 1001 });
  assertEquals((await deliver(deps, later)).body, { status: 'ok', id: 1001 });
  assertEquals(db.row('orders', 1001).status, 'مكتمل');
  assertEquals((await deliver(deps, later)).body, { status: 'duplicate' });
  assertEquals(db.rows('woo_webhook_events').map((e: any) => [e.delivery_id, e.status]), [[await keyOf(wooOrder()), 'ok'], [await keyOf(later), 'ok']]);
});

Deno.test('after a duplicate key, an earlier event row that cannot be read back (read error, or no row) → 500 and an error row, not "duplicate"', async () => {
  const readFails = (c: any) => (c.table === 'woo_webhook_events' && c.op === 'select' ? { code: 'XX000', message: 'read failed' } : null);
  const insertCollides = (c: any) => (c.table === 'woo_webhook_events' && c.op === 'insert' ? { code: '23505', message: 'duplicate key value' } : null);
  const seeded = { woo_webhook_events: [{ id: 1, delivery_id: await keyOf(wooOrder()), topic: 'order.updated', status: 'ok' }] };
  for (const [seed, fail] of [[seeded, readFails], [{}, insertCollides]] as const) {
    const { db, woo, deps } = setup({ seed, fail });
    const { res, body } = await deliver(deps, wooOrder());
    assertEquals([res.status, body], [500, { error: 'processing_failed' }]);
    assertEquals(db.rows('woo_sync_log').map((r: any) => [r.kind, r.result]), [['webhook', 'error']]);
    assertEquals(db.rows('orders').length + woo.calls.length, 0);
  }
});

Deno.test('the signature covers the raw body bytes (a body that is not valid UTF-8 still verifies)', async () => {
  const enc = new TextEncoder();
  const bytes = new Uint8Array([...enc.encode('{"id":501,"name":"منتج","status":"publish","description":"'), 0xff, ...enc.encode('"}')]);
  const { db, deps } = setup();
  const { res, body } = await deliver(deps, bytes, { topic: 'product.updated' });
  assertEquals([res.status, body], [200, { status: 'ok', id: 501 }]);
  assertEquals(db.row('products', 501).name, 'منتج');
});

Deno.test('a delivery without a delivery id is processed and stored with delivery_id null', async () => {
  const { db, deps } = setup({ routes: subsRoute([]) });
  const { body } = await deliver(deps, wooOrder(), { id: null });
  assertEquals(body.status, 'ok');
  assertEquals(db.rows('woo_webhook_events')[0].delivery_id, null);
});

// ---------------------------------------------------------------- orders

Deno.test('a parent order → orders + lines upserted, ?parent= fetched, sub_orders upserted and lines linked by maker', async () => {
  const { db, woo, deps } = setup({ routes: subsRoute([wooSub(2001, 1001, 44), wooSub(2002, 1001, 2376)]) });
  const { res, body } = await deliver(deps, wooOrder());
  assertEquals(res.status, 200);
  assertEquals(body, { status: 'ok', id: 1001 });

  const o = db.row('orders', 1001);
  assertEquals([o.number, o.customer_name, o.customer_phone, o.status, o.woo_status, o.total, o.placed_at, o.woo_updated_at, o.synced_at],
    ['1001', 'سلوى زيتوني', PHONE, 'جاري التنفيذ', 'processing', 450, '2026-10-20T10:00:00Z', '2026-10-20T11:00:00Z', NOW]);
  assertFalse(JSON.stringify(o.raw).includes(PHONE), 'raw carries no phone');

  const subs = db.rows('sub_orders');
  assertEquals(subs.map((s: any) => [s.woo_order_id, s.order_id, s.vendor_id, s.woo_status]), [[2001, 1001, vendorId(44), 'processing'], [2002, 1001, vendorId(2376), 'processing']]);
  const items = db.rows('order_items');
  assertEquals(items.map((i: any) => [i.id, i.order_id, i.vendor_id, i.removed, i.status]), [[1, 1001, vendorId(44), false, ''], [2, 1001, vendorId(2376), false, '']]);
  assertEquals(items.map((i: any) => i.sub_order_id), subs.map((s: any) => s.id), 'each line points at its maker’s sub-order');

  assertEquals(woo.calls.map((c) => [c.method, c.path, c.query]), [['GET', 'wc/v3/orders', { parent: '1001', per_page: '100' }]]);
  assertEquals(woo.calls[0].headers.authorization, WC_AUTH);
  assert(woo.calls[0].timed, 'Woo requests carry a timeout signal');
  assertEquals(woo.calls[0].redirect, 'error', 'the Basic header never follows a redirect');

  const ev = db.rows('woo_webhook_events')[0];
  assertEquals([ev.delivery_id, ev.webhook_id, ev.topic, ev.resource_id, ev.status, ev.error], [await keyOf(wooOrder()), '901', 'order.updated', 1001, 'ok', null]);
  assertEquals(Object.keys(ev.payload).sort(), ['date_modified_gmt', 'id', 'number', 'parent_id', 'status', 'topic']);
  assertFalse(writtenText(db).includes(PHONE));
});

Deno.test('the sync writes only its own columns: an existing order and its lines keep the team’s values', async () => {
  const seed = {
    orders: [{ id: 1001, number: '1001', customer_name: 'old', status: 'جاهز للشحن', woo_status: 'ready-shipping', placed_at: '2026-10-20T10:00:00Z',
      woo_updated_at: '2026-10-20T10:30:00Z', confirm: 'مؤكد بعربون', confirm_at: '2026-10-21', confirm_note: 'كلمتها', deposit: 50, note: 'اتصل بعد 5', cancel: null, ret: null }],
    order_items: [{ id: 1, order_id: 1001, name: 'old', status: 'مؤكد', expected_at: '2026-10-28', comment: 'تمام', ready_at: '2026-10-22T09:00:00Z',
      waybill: { no: 'W1' }, pulled: true, ret: null, store: { at: 'x' }, sub_order_id: null }],
  };
  const { db, deps } = setup({ seed, routes: subsRoute([]) });
  await deliver(deps, wooOrder({ status: 'ready-shipping' }));
  const o = db.row('orders', 1001);
  assertEquals([o.confirm, o.confirm_at, o.confirm_note, o.deposit, o.note, o.status, o.customer_name], ['مؤكد بعربون', '2026-10-21', 'كلمتها', 50, 'اتصل بعد 5', 'جاهز للشحن', 'سلوى زيتوني']);
  const i = db.row('order_items', 1);
  assertEquals([i.status, i.expected_at, i.comment, i.ready_at, i.waybill, i.pulled, i.store, i.name], ['مؤكد', '2026-10-28', 'تمام', '2026-10-22T09:00:00Z', { no: 'W1' }, true, { at: 'x' }, 'كوباية']);

  const cols = (t: string) => Object.keys(db.writes(t).find((w: any) => w.op === 'upsert').rows[0]).sort();
  assertEquals(cols('orders'), ['currency', 'customer_name', 'customer_note', 'customer_phone', 'id', 'number',
    'payment_method', 'payment_title', 'placed_at', 'raw', 'status', 'status_custom', 'synced_at', 'total', 'woo_status', 'woo_updated_at'], 'an existing order: no city / address / state / note (0095: status_custom with the status)');
  assertEquals(cols('order_items'), ['commission_fee', 'commission_rate', 'id', 'name', 'order_id', 'product_id', 'qty', 'raw', 'removed', 'sku', 'total', 'vendor_id']);
});

Deno.test('«اعمل تصميمك» (0294): a line with a design id is written with it, its neighbour without naming the column; a later delivery without the meta writes no design at all', async () => {
  const D = '5f0c2b1e-7a44-4c1d-9b32-0a1b2c3d4e5f';
  const line = (id: number, design?: string) => ({ id, product_id: 501, name: 'المج السحري', quantity: 1, total: '250',
    meta_data: [{ key: '_dokan_vendor_id', value: '44' }, ...(design ? [{ key: '_ibtekr_design_id', value: design }] : [])] });
  const { db, deps } = setup({ routes: subsRoute([]) });
  await deliver(deps, wooOrder({ line_items: [line(1, D), line(2), line(3, 'not-a-design')] }), { id: 'd-1' });
  assertEquals([1, 2, 3].map((i) => db.row('order_items', i).design_id ?? null), [D, null, null]);
  const writes = () => db.writes('order_items').filter((w: any) => w.op === 'upsert').map((w: any) => [w.rows.map((r: any) => r.id), 'design_id' in w.rows[0]]);
  assertEquals(writes(), [[[2, 3], false], [[1], true]]);
  await deliver(deps, wooOrder({ date_modified_gmt: '2026-10-20T12:00:00', line_items: [line(1), line(2)] }), { id: 'd-2' });
  assertEquals(writes().slice(2), [[[1, 2], false]], 'the column is not named, so nothing can wipe the number');
  assertEquals(db.row('order_items', 1).design_id, D);
});

Deno.test('a line’s commission_rate / commission_fee come from its _dokan_* meta and are rewritten on every delivery (sync-owned, 0011)', async () => {
  const line = (rate: unknown, fee: unknown) => ({ id: 1, product_id: 501, name: 'كوباية', quantity: 1, total: '100',
    meta_data: [{ key: '_dokan_vendor_id', value: '44' }, { key: '_dokan_commission_rate', value: rate }, { key: '_dokan_additional_fee', value: fee }] });
  const { db, deps } = setup({ routes: subsRoute([]) });
  await deliver(deps, wooOrder({ line_items: [line('35', '')] }), { id: 'd-1' });
  assertEquals([db.row('order_items', 1).commission_rate, db.row('order_items', 1).commission_fee], [35, null]);
  await deliver(deps, wooOrder({ date_modified_gmt: '2026-10-20T12:00:00', line_items: [line('40', '10')] }), { id: 'd-2' });
  assertEquals([db.row('order_items', 1).commission_rate, db.row('order_items', 1).commission_fee], [40, 10]);
});

Deno.test('customer_city / customer_address / customer_state: written when the order is new, never on an existing order (the team edits city and address; the state code stays with them)', async () => {
  const fresh = setup({ routes: subsRoute([]) });
  const order = wooOrder();
  await deliver(fresh.deps, { ...order, billing: { ...order.billing, state: 'EG-02' }, shipping: { ...order.shipping, state: 'EG-01' } });
  const o = fresh.db.row('orders', 1001);
  assertEquals([o.customer_city, o.customer_address, o.customer_state], ['القاهرة', 'شارع 9', 'EG-01'], 'the shipping state first');
  assertEquals(fresh.db.writes('orders').map((w: any) => ['customer_city', 'customer_address', 'customer_state'].every((c) => c in w.rows[0])), [true]);
  const billingOnly = setup({ routes: subsRoute([]) });
  await deliver(billingOnly.deps, { ...order, billing: { ...order.billing, state: ' EG-02 ' } });
  assertEquals(billingOnly.db.row('orders', 1001).customer_state, 'EG-02', 'no shipping state → the billing one, trimmed');
  const none = setup({ routes: subsRoute([]) });
  await deliver(none.deps, order);
  assertEquals(none.db.row('orders', 1001).customer_state, null);

  const seed = { orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاري التنفيذ', woo_status: 'processing', placed_at: '2026-10-20T10:00:00Z',
    woo_updated_at: '2026-10-20T10:30:00Z', customer_city: 'الجيزة', customer_address: 'عنوان صحّحه الفريق', customer_state: 'EG-01' }] };
  const { db, deps } = setup({ seed, routes: subsRoute([]) });
  await deliver(deps, wooOrder({ shipping: { first_name: 'سلوى', last_name: 'زيتوني', city: 'طنطا', state: 'EG-07', address_1: 'عنوان جديد في Woo' } }));
  const kept = db.row('orders', 1001);
  assertEquals([kept.customer_city, kept.customer_address, kept.customer_state, kept.customer_name], ['الجيزة', 'عنوان صحّحه الفريق', 'EG-01', 'سلوى زيتوني']);
  assertFalse(db.writes('orders').some((w: any) => w.rows.some((r: any) => 'customer_city' in r || 'customer_address' in r || 'customer_state' in r)));
});

Deno.test('note (the team’s comment) = the website note on a new order only; an existing order keeps its comment while customer_note follows Woo', async () => {
  const fresh = setup({ routes: subsRoute([]) });
  await deliver(fresh.deps, wooOrder({ customer_note: '  رن قبل ما تيجي ' }));
  const o = fresh.db.row('orders', 1001);
  assertEquals([o.note, o.customer_note], ['رن قبل ما تيجي', 'رن قبل ما تيجي']);
  const none = setup({ routes: subsRoute([]) });
  await deliver(none.deps, wooOrder());
  assertEquals([none.db.row('orders', 1001).note, none.db.row('orders', 1001).customer_note], [null, null], 'no website note → no comment');

  const seed = { orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاري التنفيذ', woo_status: 'processing', placed_at: '2026-10-20T10:00:00Z',
    woo_updated_at: '2026-10-20T10:30:00Z', note: 'تعليق خدمة العملاء', customer_note: 'رن قبل ما تيجي' }] };
  const { db, deps } = setup({ seed, routes: subsRoute([]) });
  await deliver(deps, wooOrder({ customer_note: 'ملاحظة اتعدّلت على الموقع' }));
  const kept = db.row('orders', 1001);
  assertEquals([kept.note, kept.customer_note], ['تعليق خدمة العملاء', 'ملاحظة اتعدّلت على الموقع']);
  assertFalse(db.writes('orders').some((w: any) => w.rows.some((r: any) => 'note' in r)));
});

Deno.test('a failed Woo order arrives as «فشل» (its status_map row since 0009), not «ملغي»', async () => {
  const { db, deps } = setup({ routes: subsRoute([]) });
  const { body } = await deliver(deps, wooOrder({ status: 'failed' }));
  assertEquals(body.status, 'ok');
  assertEquals([db.row('orders', 1001).status, db.row('orders', 1001).woo_status], ['فشل', 'failed']);
  assertEquals(db.rows('woo_sync_log').length, 0, 'no conflict row');
});

Deno.test('Woo’s status unchanged (incoming slug = stored woo_status) → the team’s status stays; a real Woo change still applies', async () => {
  const seed = { orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاهز للشحن', woo_status: 'processing', placed_at: '2026-10-20T10:00:00Z',
    woo_updated_at: '2026-10-20T10:30:00Z' }] };
  const { db, deps } = setup({ seed, routes: subsRoute([]) });
  const first = await deliver(deps, wooOrder({ status: 'processing', customer_note: 'ملاحظة جديدة' }), { id: 'd-1' });
  assertEquals(first.body.status, 'ok');
  assertEquals([db.row('orders', 1001).status, db.row('orders', 1001).woo_status], ['جاهز للشحن', 'processing']);
  assertEquals(db.rows('woo_sync_log').length, 0, 'unchanged is not a conflict');

  await deliver(deps, wooOrder({ status: 'completed', date_modified_gmt: '2026-10-21T08:00:00' }), { id: 'd-2' });
  assertEquals([db.row('orders', 1001).status, db.row('orders', 1001).woo_status], ['مكتمل', 'completed']);
});

Deno.test('a line that disappeared from WooCommerce is flagged removed (never deleted); a line that came back is unflagged', async () => {
  const seed = {
    orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاري التنفيذ', placed_at: '2026-10-20T10:00:00Z' }],
    order_items: [{ id: 9, order_id: 1001, name: 'gone', status: 'مؤكد' }, { id: 2, order_id: 1001, name: 'back', removed: true }],
  };
  const { db, deps } = setup({ seed, routes: subsRoute([]) });
  await deliver(deps, wooOrder());
  assertEquals(db.rows('order_items').map((i: any) => [i.id, i.removed, i.status]).sort(), [[1, false, ''], [2, false, ''], [9, true, 'مؤكد']]);
  assertFalse(db.calls.some((c: any) => c.op === 'delete'));
});

Deno.test('an unknown maker → dokan/v1/stores/{id} fetched WITHOUT an Authorization header and upserted before the lines', async () => {
  const order = wooOrder({ line_items: [{ id: 1, product_id: 501, name: 'كوباية', quantity: 1, total: '100', meta_data: [{ key: '_dokan_vendor_id', value: '777' }] }] });
  const { db, woo, deps } = setup({ routes: { 'GET dokan/v1/stores/777': { body: wooStore(777) }, ...subsRoute([]) } });
  const { body } = await deliver(deps, order);
  assertEquals(body.status, 'ok');

  const dokan = woo.calls.find((c) => c.path === 'dokan/v1/stores/777')!;
  assertEquals(dokan.method, 'GET');
  assertFalse('authorization' in dokan.headers, 'dokan/ requests carry no WC key header');
  assertEquals(woo.calls.find((c) => c.path === 'wc/v3/orders')!.headers.authorization, WC_AUTH);

  const v = db.row('vendors', 777, 'woo_vendor_id');
  assertEquals([v.name, v.status, v.email, v.aliases, v.joined_at], ['Store 777', 'active', 'store@example.test', [], '2025-01-02'], 'a new store: whole row, joined_at from registered');
  assertEquals(db.row('order_items', 1).vendor_id, v.id);
  const order_ = ops(db);
  assert(order_.indexOf('upsert vendors') < order_.indexOf('upsert order_items'), order_.join(' → '));
  const vendorCols = Object.keys(db.writes('vendors')[0].rows[0]).sort();
  assertEquals(vendorCols, ['address', 'address_parts', 'banner_url', 'contact_name', 'email', 'joined_at', 'logo_url', 'name', 'phone', 'raw', 'social', 'status', 'woo_payment_methods', 'woo_snapshot', 'woo_vendor_id', 'woo_synced_at'].sort());
  assertFalse(vendorCols.includes('aliases') || vendorCols.includes('commission_pct') || vendorCols.includes('push_pending'), vendorCols.join(','));
  assertEquals(v.woo_snapshot.name, 'Store 777', 'the first snapshot is the site as fetched');
  assertEquals(db.rows('vendor_rates'), [], 'a public-shape store carries no commission: no rate row');
});

Deno.test('a maker already in the table is neither fetched from Dokan nor rewritten: the team’s name / status / phone stay (decision 2 of phase 3)', async () => {
  const seed = { vendors: [vendorRow(44, { name: 'اسم الفريق', status: 'inactive', phone: '01000000044' }), vendorRow(2376)] };
  const { db, woo, deps } = setup({ seed, routes: { 'GET dokan/v1/stores/44': { body: wooStore(44) }, ...subsRoute([]) } });
  const { body } = await deliver(deps, wooOrder());
  assertEquals(body.status, 'ok');
  assertFalse(woo.calls.some((c) => c.path.startsWith('dokan/')), 'no store fetch for a known maker');
  assertEquals(db.writes('vendors'), [], 'no vendors write (the webhook never runs the store sync)');
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.name, v.status, v.phone], ['اسم الفريق', 'inactive', '01000000044']);
  assertEquals(db.row('order_items', 1).vendor_id, v.id);
});

Deno.test('a store Dokan does not know (404) → a skipped log row and the line keeps vendor_id null', async () => {
  const order = wooOrder({ line_items: [{ id: 1, product_id: 501, name: 'كوباية', quantity: 1, total: '100', meta_data: [{ key: '_dokan_vendor_id', value: '777' }] }] });
  const { db, deps } = setup({ routes: { 'GET dokan/v1/stores/777': { status: 404, body: { code: 'no_store_found' } }, ...subsRoute([]) } });
  const { body } = await deliver(deps, order);
  assertEquals(body.status, 'ok');
  assertEquals(db.row('order_items', 1).vendor_id, null);
  const log = db.rows('woo_sync_log').find((r: any) => r.entity === 'vendor')!;
  assertEquals([log.kind, log.entity_id, log.result], ['webhook', '777', 'skipped']);
  assertEquals(db.rows('vendors').length, 2);
});

Deno.test('a Dokan store error other than 404 (500) → order, line and sub-order written with vendor_id null, the store asked once, one error row, 200', async () => {
  const order = wooOrder({ line_items: [{ id: 1, product_id: 501, name: 'كوباية', quantity: 1, total: '100', meta_data: [{ key: '_dokan_vendor_id', value: '777' }] }] });
  const { db, woo, deps } = setup({ routes: { 'GET dokan/v1/stores/777': { status: 500, text: `<b>fatal</b> for ${PHONE}` }, ...subsRoute([wooSub(2001, 1001, 777)]) } });
  const { res, body } = await deliver(deps, order);
  assertEquals([res.status, body], [200, { status: 'ok', id: 1001 }]);
  assertEquals(woo.calls.filter((c) => c.path === 'dokan/v1/stores/777').length, 1, 'lines and sub-order share one attempt per delivery');
  assertEquals(db.rows('orders').length, 1);
  assertEquals(db.row('order_items', 1).vendor_id, null);
  assertEquals(db.row('sub_orders', 2001, 'woo_order_id').vendor_id, null);
  const rows = db.rows('woo_sync_log').filter((r: any) => r.entity === 'vendor');
  assertEquals(rows.map((r: any) => [r.kind, r.entity_id, r.action, r.result]), [['webhook', '777', 'fetch', 'error']]);
  assertStringIncludes(rows[0].detail.error, 'HTTP 500');
  assertFalse(writtenText(db).includes(PHONE));
  assertEquals(db.rows('woo_webhook_events')[0].status, 'ok');
});

Deno.test('a non-integer _dokan_vendor_id ("../../x") → no Woo fetch for it, the line keeps vendor_id null', async () => {
  const order = wooOrder({ line_items: [{ id: 1, product_id: 501, name: 'كوباية', quantity: 1, total: '100', meta_data: [{ key: '_dokan_vendor_id', value: '../../x' }] }] });
  const { db, woo, deps } = setup({ routes: subsRoute([]) });
  assertEquals((await deliver(deps, order)).body.status, 'ok');
  assertEquals(woo.calls.map((c) => c.path), ['wc/v3/orders']);
  assertEquals(db.row('order_items', 1).vendor_id, null);
});

Deno.test('a sub-order whose parent is unknown to WooCommerce (404) → a skipped row, nothing written', async () => {
  const { db, deps } = setup({ routes: { 'GET wc/v3/orders/1001': { status: 404, body: { code: 'woocommerce_rest_shop_order_invalid_id' } } } });
  const { body } = await deliver(deps, wooSub(2001, 1001, 44));
  assertEquals(body, { status: 'ignored', id: 2001 });
  assertEquals(db.rows('sub_orders').length + db.rows('orders').length, 0);
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.entity, log.entity_id, log.result, log.detail], ['sub_order', '2001', 'skipped', { reason: 'parent_missing', parent_id: 1001 }]);
});

Deno.test('with WOO_WP_USER + WOO_WP_APP_PASSWORD, dokan/ calls carry their Basic header (never the WC keys)', async () => {
  const order = wooOrder({ line_items: [{ id: 1, name: 'x', quantity: 1, total: '1', meta_data: [{ key: '_dokan_vendor_id', value: '777' }] }] });
  const { woo, deps } = setup({ env: { WOO_WP_USER: 'wp-admin', WOO_WP_APP_PASSWORD: 'app pass test' }, routes: { 'GET dokan/v1/stores/777': { body: wooStore(777) }, ...subsRoute([]) } });
  await deliver(deps, order);
  assertEquals(woo.calls.find((c) => c.path.startsWith('dokan/'))!.headers.authorization, 'Basic ' + btoa('wp-admin:app pass test'));
  assertEquals(woo.calls.find((c) => c.path.startsWith('wc/'))!.headers.authorization, WC_AUTH);
});

Deno.test('a sub-order delivery → sub_orders only (event ignored): no orders / order_items upsert; a completed one reads its maker\'s Dokan balance (the owner 18 Nov), nothing else', async () => {
  const seed = {
    orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاري التنفيذ', placed_at: '2026-10-20T10:00:00Z' }],
    order_items: [{ id: 1, order_id: 1001, name: 'a', vendor_id: vendorId(44), status: 'مؤكد' }, { id: 2, order_id: 1001, name: 'b', vendor_id: vendorId(2376) }],
  };
  const { db, woo, deps } = setup({ seed });
  const { body } = await deliver(deps, wooSub(2001, 1001, 44, { status: 'completed' }));
  assertEquals(body, { status: 'ignored', id: 2001 });
  assertEquals(ops(db).filter((o: string) => !o.endsWith('woo_webhook_events')), ['upsert sub_orders', 'update order_items', 'update order_items'], 'by product, then by maker');
  const sub = db.row('sub_orders', 2001, 'woo_order_id');
  assertEquals([sub.order_id, sub.vendor_id, sub.woo_status], [1001, vendorId(44), 'completed']);
  assertEquals(db.rows('order_items').map((i: any) => [i.id, i.sub_order_id, i.status]), [[1, sub.id, 'مؤكد'], [2, null, '']]);
  assertEquals(db.row('orders', 1001).status, 'جاري التنفيذ');
  assertEquals(woo.calls.map((c: any) => [c.method, c.path]), [['GET', 'dokan/v1/stores/44/stats']], 'the maker\'s balance only');
  assertEquals(db.rows('woo_webhook_events')[0].status, 'ignored');
});

Deno.test('the owner 18 Nov: a maker\'s order that closed reads his Dokan balance now (not at the hourly run); an open one does not; a Dokan failure never fails the delivery', async () => {
  const seed = { orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاري التنفيذ', placed_at: '2026-10-20T10:00:00Z' }],
    order_items: [{ id: 1, order_id: 1001, name: 'a', vendor_id: vendorId(44), status: 'مؤكد' }] };
  const stats = { 'GET dokan/v1/stores/44/stats': { body: { others: { balance: 7010.46 }, revenue: { earning: 139203.9, sales: 270000, orders: 140 } } } };
  const done = setup({ seed, routes: stats });
  await deliver(done.deps, wooSub(2001, 1001, 44, { status: 'completed' }));
  assertEquals(done.db.row('dokan_balances', vendorId(44), 'vendor_id').balance, 7010.46);
  const open = setup({ seed, routes: stats });
  await deliver(open.deps, wooSub(2001, 1001, 44, { status: 'processing' }));
  assertEquals(open.woo.calls.length, 0, 'an open sub-order moves nothing on Dokan');
  const down = setup({ seed, routes: { 'GET dokan/v1/stores/44/stats': { status: 500, body: { code: 'x' } } } });
  const r = await deliver(down.deps, wooSub(2001, 1001, 44, { status: 'refunded' }));
  assertEquals(r.body, { status: 'ignored', id: 2001 });
  assertEquals(down.db.rows('woo_webhook_events')[0].status, 'ignored');
  assertEquals(down.db.rows('dokan_balances').length, 0);
});

Deno.test('a multi-vendor parent whose lines carry no _dokan_vendor_id → every line gets its sub-order and maker from the sub-orders’ product ids', async () => {
  const parent = wooOrder({ meta_data: [], line_items: [
    { id: 1, product_id: 501, name: 'كوباية', quantity: 2, total: '200.00', meta_data: [] },
    { id: 2, product_id: 502, name: 'شنطة', quantity: 1, total: '250.00', meta_data: [] },
    { id: 3, product_id: 503, variation_id: 7003, name: 'شمعة', quantity: 1, total: '80.00', meta_data: [] },
  ] });
  const subs = [
    wooSub(2001, 1001, 44, { line_items: [{ id: 20010, product_id: 501, quantity: 2, meta_data: [] }] }),
    wooSub(2002, 1001, 2376, { line_items: [{ id: 20020, product_id: 502, quantity: 1, meta_data: [] }, { id: 20021, product_id: 503, variation_id: 7003, quantity: 1, meta_data: [] }] }),
  ];
  let lists = 0; // the ?parent= list answers the first delivery only, so the second one cannot relink anything
  const routes = { 'GET wc/v3/orders': (c: any) => (c.query.parent ? (lists++ === 0 ? { body: subs } : { status: 500, text: 'down' }) : undefined) };
  const { db, deps } = setup({ routes });
  assertEquals((await deliver(deps, parent)).body.status, 'ok');
  const sub = (id: number) => db.row('sub_orders', id, 'woo_order_id').id;
  const lines = () => db.rows('order_items').map((i: any) => [i.id, i.vendor_id, i.sub_order_id]);
  const linked = [[1, vendorId(44), sub(2001)], [2, vendorId(2376), sub(2002)], [3, vendorId(2376), sub(2002)]];
  assertEquals(lines(), linked);
  assertEquals(db.rows('sub_orders').map((s: any) => s.vendor_id), [vendorId(44), vendorId(2376)]);

  // The parent delivered again (still no line meta, e.g. a status change): the lines keep the makers their sub-orders gave them.
  assertEquals((await deliver(deps, wooOrder({ ...parent, status: 'on-hold', date_modified_gmt: '2026-10-21T08:00:00' }), { id: 'd-2' })).body.status, 'ok');
  assertEquals(lists, 2);
  assertEquals(lines(), linked);
  assertFalse(db.writes('order_items').some((w: any) => w.op === 'upsert' && w.rows.some((r: any) => 'vendor_id' in r)), 'an unknown maker is never written as null');
});

Deno.test('a line of another maker is never re-linked by product id (only lines with no maker yet are)', async () => {
  const parent = wooOrder({ line_items: [{ id: 1, product_id: 501, name: 'كوباية', quantity: 1, total: '100', meta_data: [{ key: '_dokan_vendor_id', value: '2376' }] }] });
  const { db, deps } = setup({ routes: subsRoute([wooSub(2001, 1001, 44, { line_items: [{ id: 20010, product_id: 501, quantity: 1, meta_data: [] }] })]) });
  await deliver(deps, parent);
  assertEquals([db.row('order_items', 1).vendor_id, db.row('order_items', 1).sub_order_id], [vendorId(2376), null]);
});

Deno.test('a sub-order whose parent is not stored yet → the parent is fetched and written first', async () => {
  const { db, woo, deps } = setup({ routes: { 'GET wc/v3/orders/1001': { body: wooOrder() } } });
  const { body } = await deliver(deps, wooSub(2001, 1001, 44));
  assertEquals(body, { status: 'ignored', id: 2001 });
  assertEquals(woo.calls.map((c) => c.path), ['wc/v3/orders/1001']);
  assertEquals(db.rows('orders').length, 1);
  assertEquals(db.row('sub_orders', 2001, 'woo_order_id').order_id, 1001);
  assertEquals(db.row('order_items', 1).sub_order_id, db.row('sub_orders', 2001, 'woo_order_id').id);
});

Deno.test('an order before 2026-08-14, a checkout draft or an order.deleted body → ignored, nothing written', async () => {
  for (const [payload, topic] of [[wooOrder({ date_created_gmt: '2026-08-13T23:59:59' }), 'order.created'], [wooOrder({ status: 'checkout-draft' }), 'order.updated'], [{ id: 1001 }, 'order.deleted']] as const) {
    const { db, woo, deps } = setup();
    const { body } = await deliver(deps, payload, { topic });
    assertEquals(body, { status: 'ignored', id: 1001 });
    assertEquals(ops(db).filter((o: string) => !o.endsWith('woo_webhook_events')), []);
    assertEquals(db.rows('woo_webhook_events')[0].status, 'ignored');
    assertEquals(woo.calls.length, 0);
  }
});

Deno.test('an older payload than the stored one (out-of-order or replayed delivery) → ignored, the order is not reverted', async () => {
  const seed = { orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'مكتمل', woo_status: 'completed', placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-22T08:00:00Z' }] };
  const { db, deps } = setup({ seed });
  const { body } = await deliver(deps, wooOrder({ status: 'processing', date_modified_gmt: '2026-10-21T08:00:00' }));
  assertEquals(body.status, 'ignored');
  assertEquals([db.row('orders', 1001).status, db.row('orders', 1001).woo_status], ['مكتمل', 'completed']);
  assertEquals(db.writes('orders').length, 0);
});

Deno.test('a Woo status missing from the map → stored with the raw woo_status, the default status and a conflict row', async () => {
  const { db, deps } = setup({ routes: subsRoute([]) });
  await deliver(deps, wooOrder({ status: 'custom-x' }));
  const o = db.row('orders', 1001);
  assertEquals([o.woo_status, o.status], ['custom-x', 'قيد الانتظار']);
  const log = db.rows('woo_sync_log').find((r: any) => r.result === 'conflict')!;
  assertEquals([log.kind, log.direction, log.entity, log.entity_id], ['webhook', 'in', 'order', '1001']);
});

Deno.test('a product body sent with an order topic (headers are not signed) → ignored', async () => {
  const { db, deps } = setup();
  const { body } = await deliver(deps, wooProduct(501, 44), { topic: 'order.updated' });
  assertEquals(body.status, 'ignored');
  assertEquals(db.rows('orders').length, 0);
});

// ---------------------------------------------------------------- products / other topics

Deno.test('product.updated → products upserted with image_url = images[0].src and the maker linked', async () => {
  const { db, woo, deps } = setup();
  const { body } = await deliver(deps, wooProduct(501, 44), { topic: 'product.updated' });
  assertEquals(body, { status: 'ok', id: 501 });
  const p = db.row('products', 501);
  assertEquals([p.name, p.sku, p.image_url, p.vendor_id, p.price, p.status], ['منتج 501', 'SKU-501', 'https://woo.test/img/501-a.jpg', vendorId(44), 120, 'publish']);
  assertEquals(p.permalink, 'https://woo.test/p/501');
  assertFalse(JSON.stringify(p.raw).includes('Owner Name'), 'raw keeps the shop name only');
  assertEquals(woo.calls.length, 0);
});

Deno.test('an unknown topic → ignored with the event recorded', async () => {
  const { db, deps } = setup();
  const { body } = await deliver(deps, { id: 5, foo: 1 }, { topic: 'coupon.updated' });
  assertEquals(body, { status: 'ignored', id: 5 });
  assertEquals(ops(db), ['insert woo_webhook_events', 'update woo_webhook_events']);
});

// ---------------------------------------------------------------- failures

Deno.test('the ?parent= sub-order list failing (500) → 200 ok, parent + lines written, one error row with neither the secret, the keys nor a phone', async () => {
  const page = `<html><b>Fatal</b> for ${PHONE} / ٠١٠١٢٣٤٥٦٧٨ secret=test-secret key ck_test_0001 cs_test_0002 ${WC_AUTH} test-secret</html>`;
  const { db, deps } = setup({ routes: { 'GET wc/v3/orders': { status: 500, text: page } } });
  const { res, body } = await deliver(deps, wooOrder());
  assertEquals([res.status, body], [200, { status: 'ok', id: 1001 }]);
  assertEquals([db.rows('orders').length, db.rows('order_items').length, db.rows('sub_orders').length], [1, 2, 0]);
  assertEquals(db.rows('woo_webhook_events')[0].status, 'ok');
  const rows = db.rows('woo_sync_log');
  assertEquals(rows.map((r: any) => [r.kind, r.entity, r.entity_id, r.action, r.result]), [['webhook', 'sub_order', '1001', 'parent_list', 'error']]);
  assertStringIncludes(rows[0].detail.error, 'HTTP 500');
  const text = writtenText(db);
  for (const s of [PHONE, '٠١٠١٢٣٤٥٦٧٨', ENV.WOO_WEBHOOK_SECRET, ENV.WOO_CK, ENV.WOO_CS, WC_AUTH.slice(6)]) assertFalse(text.includes(s), `leaked ${s}`);
});

Deno.test('a sub-order or product delivery whose own row is refused (23505 / 22001) → event error, one row-level error row', async () => {
  const seed = { orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاري التنفيذ', placed_at: '2026-10-20T10:00:00Z' }] };
  const dup = (c: any) => (c.table === 'sub_orders' && c.op === 'upsert' ? { code: '23505', message: 'duplicate key value violates unique constraint "sub_orders_order_id_vendor_id_key"' } : null);
  const sub = setup({ seed, fail: dup });
  assertEquals((await deliver(sub.deps, wooSub(2001, 1001, 44))).res.status, 500);
  assertEquals(sub.db.rows('woo_webhook_events')[0].status, 'error');
  assertEquals(sub.db.rows('woo_sync_log').map((r: any) => [r.entity, r.entity_id, r.action, r.result]), [['sub_orders', '2001', 'upsert', 'error'], ['order', '2001', 'order.updated', 'error']]);
  assertFalse(sub.db.writes('order_items').length > 0, 'no line linked to a sub-order that was not written');

  const long = (c: any) => (c.table === 'products' && c.op === 'upsert' ? { code: '22001', message: 'value too long for type character varying(64)' } : null);
  const prod = setup({ fail: long });
  assertEquals((await deliver(prod.deps, wooProduct(501, 44), { topic: 'product.updated' })).res.status, 500);
  assertEquals(prod.db.rows('woo_sync_log')[0].entity, 'products');
  assertStringIncludes(prod.db.rows('woo_sync_log')[0].detail.error, 'value too long');
});

Deno.test('a database error never puts PostgREST details (the failing row, a phone) into the logs', async () => {
  // A data error (23514): the order row is refused (one row-level error row) and the delivery is an error.
  const check = (c: any) => (c.table === 'orders' && c.op === 'upsert' ? { code: '23514', message: 'new row for relation "orders" violates check constraint', details: `Failing row contains (1001, ${PHONE})` } : null);
  const refused = setup({ fail: check });
  assertEquals((await deliver(refused.deps, wooOrder())).res.status, 500);
  assertEquals(refused.db.rows('woo_webhook_events')[0].status, 'error');
  assertStringIncludes(refused.db.rows('woo_webhook_events')[0].error, 'refused');
  const rows = refused.db.rows('woo_sync_log');
  assertEquals(rows.map((r: any) => [r.kind, r.entity, r.entity_id, r.action, r.result]), [['webhook', 'orders', '1001', 'upsert', 'error'], ['webhook', 'order', '1001', 'order.updated', 'error']]);
  assertStringIncludes(rows[0].detail.error, 'violates check constraint');
  assertEquals(refused.db.writes('order_items').length, 0);
  assertFalse(writtenText(refused.db).includes(PHONE));

  // Any other error (a timeout) is thrown as before.
  const timeout = (c: any) => (c.table === 'orders' && c.op === 'upsert' ? { code: '57014', message: 'canceling statement due to statement timeout', details: `Failing row contains (1001, ${PHONE})` } : null);
  const { db, deps } = setup({ fail: timeout });
  assertEquals((await deliver(deps, wooOrder())).res.status, 500);
  assertStringIncludes(db.rows('woo_webhook_events')[0].error, 'statement timeout');
  assertEquals(db.rows('woo_sync_log').map((r: any) => [r.kind, r.entity, r.entity_id, r.action, r.result]), [['webhook', 'order', '1001', 'order.updated', 'error']]);
  assertFalse(writtenText(db).includes(PHONE));
});

// ---------------------------------------------------------------- the automatic pull (phase 13 T2, decision 5)
Deno.test('a new order whose line SKU sits «متاح للبيع» in the hub is reserved on arrival when the admin turned «المخزن الأول» on: a reserve move without a member, the line pulled, the lot «محجوز لأوردر» once empty, a bell row for ops; off (the default) → nothing; an existing order → nothing', async () => {
  const LOT = { id: '00000000-0000-4000-8000-00000000a0c1', reason: 'متاح للبيع', status: 'متاح', sku: 'IBT-SH-0999', name: 'شمعة', mode: 'ملك ابتكر', closed_at: null };
  const order = (id: number, status = 'processing') => wooOrder({ id, number: String(id), status, date_modified_gmt: status === 'processing' ? '2026-10-20T11:00:00' : '2026-10-20T12:00:00', line_items: [{ id: id * 10, product_id: 9, sku: 'IBT-SH-0999', name: 'شمعة', quantity: 1, total: '120', meta_data: [] }, { id: id * 10 + 1, product_id: 10, sku: 'IBT-XX-1000', name: 'تانية', quantity: 1, total: '80', meta_data: [] }] });
  const on = setup({ seed: { settings: [{ section: 'inventory', data: { firstWarehouse: true, pullAlert: true } }], inv_lots: [LOT], inv_moves: [{ id: 1, lot_id: LOT.id, type: 'in', qty: 1 }] }, routes: subsRoute([]) });
  const { res } = await deliver(on.deps, order(3001));
  assertEquals(res.status, 200);
  const moves = on.db.rows('inv_moves').filter((m: any) => m.type === 'reserve');
  assertEquals(moves.map((m: any) => [m.lot_id, m.qty, m.label, m.ref, m.by ?? null]), [[LOT.id, 1, 'حجز لأوردر', 'IB-3001', null]]);
  assertEquals(on.db.rows('order_items').map((i: any) => [i.id, i.pulled]), [[30010, true], [30011, false]]);
  assertEquals(on.db.row('inv_lots', LOT.id).status, 'محجوز لأوردر', 'the only piece is booked');
  const bell = on.db.rows('alerts');
  assertEquals([bell.length, bell[0].kind, bell[0].role_id, bell[0].entity_id], [1, 'inventory', 'ops', 'lot:' + LOT.id]);
  assertStringIncludes(bell[0].title, 'IB-3001');
  assertEquals(on.db.rows('woo_sync_log').filter((l: any) => l.action === 'autopull').map((l: any) => [l.result, l.detail.lines]), [['ok', 1]]);
  // the same order again (an update): no second reserve
  await deliver(on.deps, order(3001), { id: 'd-2' });
  assertEquals(on.db.rows('inv_moves').filter((m: any) => m.type === 'reserve').length, 1);
  // the order cancelled later (security review): the automatic reservation is given back, the line un-pulled, the lot «متاح» again
  await deliver(on.deps, order(3001, 'cancelled'), { id: 'd-3' });
  assertEquals(on.db.rows('inv_moves').filter((m: any) => m.type === 'release').map((m: any) => [m.lot_id, m.qty, m.ref]), [[LOT.id, 1, 'IB-3001']]);
  assertEquals([on.db.row('order_items', 30010).pulled, on.db.row('inv_lots', LOT.id).status], [false, 'متاح']);
  // an unpaid order (pending) never locks a piece (security review)
  const pending = setup({ seed: { settings: [{ section: 'inventory', data: { firstWarehouse: true } }], inv_lots: [LOT], inv_moves: [{ id: 1, lot_id: LOT.id, type: 'in', qty: 1 }] }, routes: subsRoute([]) });
  await deliver(pending.deps, order(3003, 'pending'));
  assertEquals([pending.db.rows('inv_moves').length, pending.db.row('order_items', 30030).pulled], [1, false]);
  // the setting off: nothing moves
  const off = setup({ seed: { inv_lots: [LOT], inv_moves: [{ id: 1, lot_id: LOT.id, type: 'in', qty: 1 }] }, routes: subsRoute([]) });
  await deliver(off.deps, order(3002));
  assertEquals([off.db.rows('inv_moves').length, off.db.rows('alerts').length, off.db.row('order_items', 30020).pulled], [1, 0, false]);
});

// ---------------------------------------------------------------- 0127: the store is not WooCommerce any more

Deno.test('a signed delivery while the store is another platform → 200 ignored store_off, nothing written', async () => {
  const { db, woo, deps } = setup({ seed: { settings: [{ section: 'store', data: { platform: 'easyorders' } }] } });
  const { res, body } = await deliver(deps, wooOrder());
  assertEquals(res.status, 200);
  assertEquals(body, { status: 'ignored', reason: 'store_off' });
  assertEquals(ops(db), []);
  assertEquals(woo.calls.length, 0);
});

Deno.test('data-real decision 8 (0139): the site paused or unlinked (no WOO_URL after the Vault overlay) — a signed delivery is ignored, nothing written', async () => {
  const { db, deps } = setup({ env: { WOO_URL: '' } });
  const raw = JSON.stringify(wooOrder({ id: 5001 }));
  const res = await handler(new Request('http://x/woo-webhook', { method: 'POST', headers: { 'x-wc-webhook-topic': 'order.updated', 'x-wc-webhook-signature': await sign(raw, ENV.WOO_WEBHOOK_SECRET) }, body: raw }), deps as any);
  assertEquals(await res.json(), { status: 'ignored', reason: 'not_linked' });
  assertEquals(db.rows('orders').length, 0);
});

Deno.test('data-real decision 10: a delivery from another site (the staging\'s webhooks with the same secret) is ignored; the linked site (www. or not) and no source header pass', async () => {
  const { db, deps } = setup();
  const send = async (source: string | null, id: number) => {
    const raw = JSON.stringify(wooOrder({ id }));
    const headers: Record<string, string> = { 'x-wc-webhook-topic': 'order.updated', 'x-wc-webhook-signature': await sign(raw, ENV.WOO_WEBHOOK_SECRET) };
    if (source) headers['x-wc-webhook-source'] = source;
    return (await handler(new Request('http://x/woo-webhook', { method: 'POST', headers, body: raw }), deps as any)).json();
  };
  assertEquals(await send('https://stage.example.test/', 5101), { status: 'ignored', reason: 'other_site' });
  assertEquals(db.rows('orders').length, 0);
  const site = new URL(ENV.WOO_URL);
  assertEquals((await send(site.protocol + '//www.' + site.host.replace(/^www\./, '') + '/', 5102)).status, 'ok');
  assertEquals((await send(null, 5103)).status, 'ok');
});

// ---------------------------------------------------------------- an order deleted on the site (20 Nov)

Deno.test('order.deleted: the parent order is hidden here like «مسح» (deleted_at + the site reason), an open one turns «ملغي»; a completed one keeps its status; a sub-order id or an unknown id changes nothing; order.restored brings it back', async () => {
  const seed = { orders: [
    { id: 9001, number: '9001', customer_name: 'أ', status: 'جاري التنفيذ', confirm: 'مؤكد', deposit: 0, total: 100, placed_at: '2026-11-18T10:00:00Z', deleted_at: null },
    { id: 9002, number: '9002', customer_name: 'ب', status: 'مكتمل', confirm: 'مؤكد', deposit: 0, total: 100, placed_at: '2026-11-18T10:00:00Z', deleted_at: null },
  ], sub_orders: [{ id: 5, order_id: 9001, woo_order_id: 9101 }] };
  const routes = { ...subsRoute([]), 'GET wc/v3/orders/9001': { status: 200, body: { id: 9001, status: 'trash' } }, 'GET wc/v3/orders/9002': { status: 404, body: { code: 'woocommerce_rest_shop_order_invalid_id' } } };
  const { db, woo, deps } = setup({ seed, routes });
  const del = (id: number, d: string) => deliver(deps, { id }, { topic: 'order.deleted', id: d });
  assertEquals((await del(9001, 'x-1')).body, { status: 'ok', id: 9001 });
  const a = db.row('orders', 9001);
  assertEquals([a.status, a.delete_reason, a.deleted_by, !!a.deleted_at], ['ملغي', 'اتمسح من الموقع', null, true]);
  assertEquals((await del(9002, 'x-2')).body.status, 'ok');
  assertEquals([db.row('orders', 9002).status, !!db.row('orders', 9002).deleted_at], ['مكتمل', true], 'a completed order keeps its status (its money stays counted)');
  assertEquals((await del(9101, 'x-3')).body.status, 'ignored', 'Dokan deletes and remakes sub-orders — never an order here');
  assertEquals((await del(4242, 'x-4')).body.status, 'ignored');
  assertEquals((await del(9001, 'x-5')).body.status, 'ignored', 'already hidden');
  assertEquals(woo.calls.map((c: any) => `${c.method} ${c.path}`), ['GET wc/v3/orders/9001', 'GET wc/v3/orders/9002'], 'the site is asked first; never written');
  // out of the site's trash: back, with the site's own order
  const back = wooOrder({ id: 9001, status: 'processing' });
  const r = await deliver(deps, back, { topic: 'order.restored', id: 'x-6' });
  assertEquals(r.res.status, 200);
  assertEquals([db.row('orders', 9001).deleted_at, db.row('orders', 9001).delete_reason], [null, null]);
});

Deno.test('order.restored never brings back an order the team deleted with «مسح» (its own reason)', async () => {
  const seed = { orders: [{ id: 9003, number: '9003', customer_name: 'ج', status: 'ملغي', confirm: 'مؤكد', deposit: 0, total: 100, placed_at: '2026-11-18T10:00:00Z', deleted_at: '2026-11-19T10:00:00Z', delete_reason: 'مكرر' }] };
  const { db, deps } = setup({ seed, routes: subsRoute([]) });
  await deliver(deps, wooOrder({ id: 9003, status: 'cancelled' }), { topic: 'order.restored', id: 'y-1' });
  assertEquals(db.row('orders', 9003).delete_reason, 'مكرر');
  assert(db.row('orders', 9003).deleted_at);
});

Deno.test('order.deleted is checked on the site first (the topic header is not signed): an order still there is not hidden', async () => {
  const seed = { orders: [{ id: 9004, number: '9004', customer_name: 'د', status: 'جاري التنفيذ', confirm: 'مؤكد', deposit: 0, total: 100, placed_at: '2026-11-18T10:00:00Z', deleted_at: null }] };
  const { db, deps } = setup({ seed, routes: { 'GET wc/v3/orders/9004': { status: 200, body: { id: 9004, status: 'processing' } } } });
  assertEquals((await deliver(deps, { id: 9004 }, { topic: 'order.deleted', id: 'z-1' })).body.status, 'ignored');
  assertEquals([db.row('orders', 9004).status, db.row('orders', 9004).deleted_at], ['جاري التنفيذ', null]);
  const down = setup({ seed, routes: { 'GET wc/v3/orders/9004': { status: 500, body: {} } } });
  assertEquals((await deliver(down.deps, { id: 9004 }, { topic: 'order.deleted', id: 'z-2' })).res.status, 500, 'the site did not answer: nothing hidden');
  assertEquals(down.db.row('orders', 9004).deleted_at, null);
});
