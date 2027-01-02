// deno-lint-ignore-file no-explicit-any
// woo-sync handler tests: fake Woo fetch + in-memory Supabase clients (service and per-member) from ../_test/fakes.ts.
import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { collectEarning, handler, internalRequest, movesBalance } from './index.ts';
import { cairoDate } from '../_shared/woo-write.js';
import { bankDigest } from '../_shared/woo-core.js';
import { ConfigError, wooApi } from '../_shared/woo-api.js';
import { buildStudio } from '../_shared/woo-studio.js';
import { ENV, NOW, PHONE, STATUS_MAP, WC_AUTH, fakeDb, fakeWoo, vendorId, vendorRow, wooOrder, wooProduct, wooStore, wooStoreFull, wooSub, writtenText } from '../_test/fakes.ts';

const SYNC_SECRET = 'sync-test-secret';
const OURS = `${ENV.SUPABASE_URL}/functions/v1/woo-webhook`;
// Member tokens → what has_perm('orders.status') / is_admin() answer for them, plus (phase 3.3) has_perm('vendors.edit') /
// has_perm('sensitive.commission') for push_vendor: ops = vendors.edit P, vf = vendors follow-up (vendors.edit F, commission N),
// acct = accounts (nothing). (the last three answer "truthy" values that are not the exact true / 'F' the function requires).
const MEMBERS: Record<string, { perm: unknown; admin: unknown; view?: unknown; edit?: unknown; commission?: unknown; bank?: unknown; accounts?: unknown; approve?: unknown; pview?: unknown; pedit?: unknown; pbulk?: unknown; ptrash?: unknown; padd?: unknown; iedit?: unknown; mkt?: unknown; oedit?: unknown; cs?: unknown }> = {
  'jwt-admin': { perm: 'F', admin: true }, 'jwt-ops': { perm: 'F', admin: false, edit: 'P' }, 'jwt-acct': { perm: 'P', admin: false, edit: 'N', accounts: 'P' },
  'jwt-vf': { perm: 'N', admin: false, edit: 'F', commission: 'N' },
  'jwt-bank': { perm: 'N', admin: false, edit: 'N', bank: 'F' }, // phase 3.5: accounts — sensitive.vendor_bank = F, vendors.edit = N
  'jwt-approver': { perm: 'N', admin: false, accounts: 'F', approve: 'F' }, // phase 4.1: accounts.approve = F
  // phase 5: products.view P (reads a product live), products.edit F, products.trash F
  'jwt-pview': { perm: 'N', admin: false, pview: 'P' }, 'jwt-pedit': { perm: 'N', admin: false, pview: 'F', pedit: 'F', pbulk: 'F' }, 'jwt-pone': { perm: 'N', admin: false, pview: 'F', pedit: 'F' },
  'jwt-ptrash': { perm: 'N', admin: false, pview: 'F', ptrash: 'F' },
  'jwt-padd': { perm: 'N', admin: false, pview: 'F', padd: 'F' }, // phase 5.2: products.add = F (the studio)
  'jwt-inv': { perm: 'N', admin: false, iedit: 'F', pedit: 'F' }, // phase 7: ops — inventory.edit = F and products.edit = F
  'jwt-invonly': { perm: 'N', admin: false, iedit: 'F' }, // inventory.edit = F without products.edit: never pushes
  'jwt-admin-text': { perm: 'f', admin: 'true' }, 'jwt-admin-one': { perm: 'F ', admin: 1 },
  'jwt-noview': { perm: 'F', admin: false, view: 'N' }, // phase 5.5 decision 10: orders.status F without orders.view — never deletes
  'jwt-mkt': { perm: 'N', admin: false, mkt: 'F' }, // comments decision 71: marketing.create = F (the developer's site check)
  'jwt-cs': { perm: 'N', admin: false, cs: 'P' }, 'jwt-csf': { perm: 'N', admin: false, cs: 'F' }, // 0284: cs.view (the customer-service panel's one ask)
};

type Opts = { seed?: Record<string, any[]>; routes?: Record<string, any>; env?: Record<string, string>; secretAnswer?: (ok: boolean) => unknown; fail?: (c: any) => any; storage?: Record<string, Uint8Array>; rpc?: Record<string, (args: any) => unknown> };
function setup({ seed = {}, routes = {}, env = {}, secretAnswer = (ok) => ok, fail, storage, rpc = {} }: Opts = {}) {
  // 0275: maker_collect_claim plays the database's atomic lease on sync_state «maker_collect» (3 minutes)
  // deno-lint-ignore no-explicit-any
  let dbRef: any = null; let clock = NOW;
  const claim = async () => {
    const { data } = await dbRef.from('sync_state').select('value').eq('key', 'maker_collect').maybeSingle();
    const value = data?.value ?? {}; const at = Date.parse(String(value.running_at ?? ''));
    if (Number.isFinite(at) && Date.parse(clock) - at < 180_000) return null;
    const next = { ...value, running_at: clock }; await dbRef.from('sync_state').upsert({ key: 'maker_collect', value: next }, { onConflict: 'key' }); return next;
  };
  const db = fakeDb({ status_map: STATUS_MAP, vendors: [vendorRow(44), vendorRow(2376)], ...seed }, {
    rpc: { sync_secret_matches: ({ candidate }: any) => secretAnswer(candidate === SYNC_SECRET), maker_collect_claim: claim, ...rpc }, fail, storage,
  });
  dbRef = db;
  const woo = fakeWoo(routes);
  const members: any[] = [];
  const userDb = (jwt: string) => {
    const m = MEMBERS[jwt];
    const client = fakeDb({}, { rpc: m ? { sku_serial_take: () => 1234, has_perm: ({ key }: any) => (key === 'orders.status' ? m.perm : key === 'orders.view' ? m.view ?? (m.perm === 'F' || m.perm === 'P' ? 'F' : 'N') : key === 'vendors.edit' ? m.edit ?? 'N' : key === 'sensitive.commission' ? m.commission ?? 'N' : key === 'sensitive.vendor_bank' ? m.bank ?? 'N' : key === 'accounts.view' ? m.accounts ?? 'N' : key === 'accounts.approve' ? m.approve ?? 'N' : key === 'products.view' ? m.pview ?? 'N' : key === 'products.edit' ? m.pedit ?? 'N' : key === 'products.bulk' ? m.pbulk ?? 'N' : key === 'products.trash' ? m.ptrash ?? 'N' : key === 'products.add' ? m.padd ?? 'N' : key === 'inventory.edit' ? m.iedit ?? 'N' : key === 'marketing.create' ? m.mkt ?? 'N' : key === 'cs.view' ? m.cs ?? 'N' : key === 'orders.edit' ? m.oedit ?? (m.perm === 'F' ? 'F' : 'N') : 'N'), is_admin: () => m.admin } : {} });
    members.push({ jwt, client });
    return client;
  };
  return { db, woo, members, setClock: (iso: string) => { clock = iso; }, deps: { env: { ...ENV, ...env }, fetch: woo.fetch, db, now: () => NOW, userDb, userId: async (jwt: string) => (MEMBERS[jwt] ? 'uid-' + jwt : null) } };
}

async function call(deps: any, body: unknown, auth: { secret?: string; jwt?: string } = { secret: SYNC_SECRET }) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (auth.secret) headers['x-sync-secret'] = auth.secret;
  if (auth.jwt) headers.authorization = `Bearer ${auth.jwt}`;
  const res = await handler(new Request('https://fn.test/woo-sync', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}

const PUSH_ON = { WOO_PUSH_ENABLED: '1' };
const pushSeed = { orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاهز للشحن', woo_status: 'processing', placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' }] };
const page = (items: any[], totalPages = 1) => ({ body: items, headers: { 'X-WP-Total': String(items.length), 'X-WP-TotalPages': String(totalPages) } });
// wc/v3/data/countries/EG as WooCommerce answers it (the site's own codes; names made up for the tests).
const STATES = 'GET wc/v3/data/countries/EG';
const CATS = 'GET wc/v3/products/categories';
// products: the default language, then lang=ar, then the trash (phase 5)
const ALL_PATHS = ['wc/v3/data/countries/EG', 'wc/v3/products/categories', 'wc/v3/products/brands', 'dokan/v1/stores', 'wc/v3/orders', 'wc/v3/products', 'wc/v3/products', 'wc/v3/products'];
const country = (states: unknown) => ({ body: { code: 'EG', name: 'Egypt', states, _links: { self: [{ href: 'https://woo.test/wp-json/wc/v3/data/countries/eg' }] } } });
const single = (id: number, vendor: number, modified: string) =>
  wooOrder({ id, number: String(id), date_modified_gmt: modified, meta_data: [{ key: '_dokan_vendor_id', value: String(vendor) }],
    line_items: [{ id: id * 10, product_id: 9, name: 'x', quantity: 1, total: '10', meta_data: [] }] });

// ---------------------------------------------------------------- auth

Deno.test('no credentials → 401 and nothing read or written', async () => {
  const { db, woo, deps } = setup();
  const { res, body } = await call(deps, { action: 'orders' }, {});
  assertEquals(res.status, 401);
  assertEquals(body, { error: 'unauthorized' });
  assertEquals(db.calls.length + woo.calls.length, 0);
});

Deno.test('a wrong X-Sync-Secret → 401 (checked with rpc sync_secret_matches({ candidate }))', async () => {
  const { db, woo, deps } = setup();
  const { res } = await call(deps, { action: 'orders' }, { secret: 'nope' });
  assertEquals(res.status, 401);
  assertEquals(db.calls.map((c: any) => [c.op, c.name, c.args]), [['rpc', 'sync_secret_matches', { candidate: 'nope' }]]);
  assertEquals(woo.calls.length, 0);
});

Deno.test('a sync action by a member who is not admin → 401; push_status by a member with orders.status = P → 401, nothing pushed', async () => {
  const { db, woo, members, deps } = setup({ seed: { orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'جاري التنفيذ', placed_at: '2026-10-20T10:00:00Z' }] } });
  assertEquals((await call(deps, { action: 'all' }, { jwt: 'jwt-ops' })).res.status, 401);
  assertEquals(members[0].client.calls.map((c: any) => c.name), ['is_admin']);
  const { res } = await call(deps, { action: 'push_status', order_id: 1001, status: 'جاهز للشحن' }, { jwt: 'jwt-acct' });
  assertEquals(res.status, 401);
  assertEquals(members[1].client.calls.map((c: any) => [c.name, c.args]), [['has_perm', { key: 'orders.status' }]]);
  assertEquals(woo.calls.length, 0);
  assertEquals(db.writes().length, 0);
});

Deno.test('only an exact true / \'F\' authorizes: sync_secret_matches or is_admin answering "true" or 1, has_perm \'f\' or \'F \' → 401', async () => {
  for (const answer of ['true', 1]) {
    const { woo, deps } = setup({ secretAnswer: (ok) => (ok ? answer : false) });
    assertEquals((await call(deps, { action: 'orders' })).res.status, 401);
    assertEquals(woo.calls.length, 0);
  }
  const { woo, deps } = setup({ seed: pushSeed });
  for (const jwt of ['jwt-admin-text', 'jwt-admin-one']) {
    assertEquals((await call(deps, { action: 'orders' }, { jwt })).res.status, 401);
    assertEquals((await call(deps, { action: 'push_status', order_id: 1001, status: 'جاهز للشحن' }, { jwt })).res.status, 401);
  }
  assertEquals(woo.calls.length, 0);
});

Deno.test('an unknown token → 401; an unknown action by an admin → 400; a body that is not JSON → 400', async () => {
  const { deps } = setup();
  assertEquals((await call(deps, { action: 'orders' }, { jwt: 'jwt-unknown' })).res.status, 401);
  const { res, body } = await call(deps, { action: 'drop_everything' }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body], [400, { error: 'unknown_action' }]);
  assertEquals((await call(deps, 'not json', { jwt: 'jwt-admin' })).res.status, 400);
});

Deno.test('OPTIONS → CORS preflight for the browser (functions.invoke), no database call', async () => {
  const { db, deps } = setup();
  const res = await handler(new Request('https://fn.test/woo-sync', { method: 'OPTIONS' }), deps as any);
  assert(res.ok);
  assertEquals(res.headers.get('access-control-allow-origin'), '*');
  assert(/authorization/.test(res.headers.get('access-control-allow-headers') ?? ''));
  await res.body?.cancel();
  assertEquals(db.calls.length, 0);
});

// ---------------------------------------------------------------- orders

Deno.test('the right X-Sync-Secret → system mode: orders pulled with the exact params, parents + sub-orders written, cursor saved', async () => {
  const items = [wooOrder(), wooSub(2001, 1001, 44), wooSub(2002, 1001, 2376), wooOrder({ id: 1003, status: 'checkout-draft' }), single(1002, 44, '2026-10-21T09:30:00')];
  const { db, woo, deps } = setup({ routes: { 'GET wc/v3/orders': page(items) } });
  const { res, body } = await call(deps, { action: 'orders' });
  assertEquals(res.status, 200);
  assertEquals([body.action, body.result], ['orders', 'ok']);
  assertEquals(body.counts.orders, { orders: 2, sub_orders: 2, skipped: 1, conflicts: 0, failed: 0, pages: 1, done: true, healed: 0, repushed: 0 });

  assertEquals(woo.calls.length, 1);
  assertEquals(woo.calls[0].query, { after: '2026-08-14T00:00:00', dates_are_gmt: 'true', orderby: 'id', order: 'asc', status: 'any', per_page: '100', page: '1' });
  assertEquals(woo.calls[0].headers.authorization, WC_AUTH);
  assertEquals(db.rows('orders').map((o: any) => o.id), [1001, 1002]);
  assertEquals(db.rows('sub_orders').map((s: any) => s.woo_order_id), [2001, 2002]);
  assertEquals(db.row('order_items', 1).sub_order_id, db.row('sub_orders', 2001, 'woo_order_id').id);
  assertEquals(db.row('sync_state', 'orders', 'key').value, { cursor: '2026-10-21T09:30:00Z', last_run: NOW, count: 5, pages: 1, done: true });
  const log = db.rows('woo_sync_log').find((r: any) => r.entity === 'orders')!;
  assertEquals([log.kind, log.direction, log.action, log.result], ['cron', 'in', 'sync', 'ok']);
  assertFalse(writtenText(db).includes(PHONE));
});

Deno.test('Safwat 14 Dec (IB-184273): a delivery left «in progress» and a recent order with no line are read again (GET include, then its sub-orders) and written; the event closes; nothing is written on the site', async () => {
  const order = single(1005, 44, '2026-10-25T10:00:00');
  const { db, woo, deps } = setup({
    seed: {
      orders: [{ id: 1005, status: 'جاري التنفيذ', placed_at: '2026-10-25T10:00:00Z', deleted_at: null }],
      woo_webhook_events: [{ id: 9, delivery_id: 'd1', topic: 'order.created', resource_id: 1005, status: 'error', error: 'in progress', received_at: '2026-10-25T10:01:00Z' }],
    },
    routes: { 'GET wc/v3/orders': (c: any) => (c.query.include === '1005' ? page([order]) : c.query.parent ? page([]) : page([])) },
  });
  const { res, body } = await call(deps, { action: 'orders' });
  assertEquals(res.status, 200);
  assertEquals(body.counts.orders.healed, 1);
  assertEquals(woo.calls.filter((c: any) => c.method !== 'GET').length, 0);
  assert(woo.calls.some((c: any) => c.query.include === '1005'));
  assert(db.rows('order_items').some((i: any) => i.order_id === 1005));
  assertEquals([db.row('woo_webhook_events', 9).status, db.row('woo_webhook_events', 9).error], ['ok', 'healed by the orders pull']);
});

// Safwat 15 Dec («بعت حالة السيستم للموقع»): a member's status change whose push never went through is sent again by the orders pull.
const REPUSH_AT = '2026-10-25T11:30:00.000Z'; // 30 minutes before NOW
const repushOrder = (id: number, extra: any = {}) => ({ id, number: String(id), customer_name: 'x', status: 'قيد الشحن', woo_status: 'processing', placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z', deleted_at: null, archived_at: null, ...extra });
const statusEvent = (order_id: number, extra: any = {}) => ({ order_id, kind: 'status', source: 'user', at: REPUSH_AT, old_value: 'جاري التنفيذ', new_value: 'قيد الشحن', ...extra });
const pushLog = (id: number, at: string, result: string, action = 'status') => ({ kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action, result, at, detail: {} });
const orderRoutes = (...ids: number[]) => Object.fromEntries([['GET wc/v3/orders', page([])], ...ids.flatMap((id) => [
  [`GET wc/v3/orders/${id}`, { body: { id, status: 'processing', date_modified_gmt: '2026-10-20T11:00:00' } }],
  [`PUT wc/v3/orders/${id}`, (c: any) => ({ body: { id, status: c.body.status, date_modified_gmt: '2026-10-25T12:00:01' } })],
])]);

Deno.test('Safwat 15 Dec: a member\'s status change whose push never went through is pushed by the orders pull — the stored status\'s slug, logged once as repush', async () => {
  const { db, woo, deps } = setup({ seed: { orders: [repushOrder(1001)], order_events: [statusEvent(1001)] }, routes: orderRoutes(1001), env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'orders' });
  assertEquals(res.status, 200);
  assertEquals(body.counts.orders.repushed, 1);
  const put = woo.calls.find((c: any) => c.method === 'PUT')!;
  assertEquals([put.path, put.body], ['wc/v3/orders/1001', { status: 'in-shipping' }]);
  assertEquals(db.row('orders', 1001).woo_status, 'in-shipping');
  const push = db.rows('woo_sync_log').find((r: any) => r.kind === 'push')!;
  assertEquals([push.entity_id, push.action, push.result], ['1001', 'status', 'ok']);
  const sum = db.rows('woo_sync_log').find((r: any) => r.action === 'repush')!;
  assertEquals([sum.kind, sum.direction, sum.entity, sum.result, sum.detail], ['cron', 'out', 'orders', 'ok', { asked: [1001], pushed: 1 }]);
  // the next pull: the push went through → nothing more
  const again = await call(deps, { action: 'orders' });
  assertEquals(again.body.counts.orders.repushed, 0);
  assertEquals(woo.calls.filter((c: any) => c.method === 'PUT').length, 1);
});

Deno.test('the repush leaves alone: a change that went through, the sync\'s / Airtable\'s change, a change under 10 minutes, archived / deleted / old orders, the site having it, «فشل», a member\'s newer change by the site', async () => {
  const seed = {
    orders: [
      repushOrder(1001), // pushed ok after the change
      repushOrder(1002), // the sync wrote it (the Airtable pull / the site)
      repushOrder(1003), // 5 minutes old
      repushOrder(1004, { archived_at: '2026-10-24T10:00:00Z' }),
      repushOrder(1005, { deleted_at: '2026-10-24T10:00:00Z' }),
      repushOrder(1006, { placed_at: '2026-08-01T10:00:00Z' }), // before LIVE_FROM
      repushOrder(1007, { woo_status: 'in-shipping' }), // the site has it already
      repushOrder(1008, { status: 'فشل', woo_status: 'processing' }), // from_woo: never pushed
      repushOrder(1009), // the member's change, then the site's (newest) — the site spoke last
    ],
    order_events: [
      statusEvent(1001), statusEvent(1002, { source: 'woo' }), statusEvent(1003, { at: '2026-10-25T11:55:00.000Z' }), statusEvent(1004), statusEvent(1005),
      statusEvent(1006), statusEvent(1007), statusEvent(1008, { new_value: 'فشل' }), statusEvent(1009), statusEvent(1009, { source: 'woo', at: '2026-10-25T11:40:00.000Z' }),
    ],
    woo_sync_log: [pushLog(1001, '2026-10-25T11:30:02.000Z', 'ok')],
  };
  const { db, woo, deps } = setup({ seed, routes: orderRoutes(1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009), env: PUSH_ON });
  const { body } = await call(deps, { action: 'orders' });
  assertEquals(body.counts.orders.repushed, 0);
  assertEquals(woo.calls.filter((c: any) => c.method !== 'GET' || c.path !== 'wc/v3/orders').length, 0, 'no GET or PUT of any single order');
  assertFalse(db.rows('woo_sync_log').some((r: any) => r.action === 'repush'), 'nothing to say, no row');
  // and with WOO_PUSH_ENABLED off nothing is even read for it
  const off = setup({ seed: { orders: [repushOrder(1001)], order_events: [statusEvent(1001)] }, routes: orderRoutes(1001) });
  const r = await call(off.deps, { action: 'orders' });
  assertEquals(r.body.counts.orders.repushed, 0);
  assertFalse(off.db.calls.some((c: any) => c.table === 'order_events'));
});

Deno.test('the repush on an order of several makers goes to each current sub-order through push_status (never the parent)', async () => {
  const base = multiSeed();
  const seed = { ...base, orders: base.orders.map((o: any) => (o.id === 3001 ? { ...o, placed_at: '2026-10-20T10:00:00Z', deleted_at: null, archived_at: null } : o)), order_events: [statusEvent(3001, { new_value: 'جاهز للشحن' })] };
  const answer = (id: number) => (c: any) => ({ body: { id, status: c.body.status } });
  const { db, woo, deps } = setup({ seed, routes: { 'GET wc/v3/orders': page([]), 'PUT wc/v3/orders/3002': answer(3002), 'PUT wc/v3/orders/3003': answer(3003) }, env: PUSH_ON });
  const { body } = await call(deps, { action: 'orders' });
  assertEquals(body.counts.orders.repushed, 1);
  assertEquals(woo.calls.filter((c: any) => c.method === 'PUT').map((c: any) => [c.path, c.body]), [['wc/v3/orders/3002', { status: 'ready-shipping' }], ['wc/v3/orders/3003', { status: 'ready-shipping' }]]);
  assertEquals(db.row('orders', 3001).woo_status, 'processing', 'the parent is never written');
});

Deno.test('the repush: a site that refuses is logged as one more try and asked again only after an hour, 6 tries at most', async () => {
  const routes = { 'GET wc/v3/orders': page([]), 'GET wc/v3/orders/1001': { status: 522, body: { code: 'timeout' } } };
  const { db, woo, deps } = setup({ seed: { orders: [repushOrder(1001)], order_events: [statusEvent(1001)] }, routes, env: PUSH_ON });
  const first = await call(deps, { action: 'orders' });
  assertEquals(first.res.status, 200, 'the pull itself is fine');
  assertEquals(first.body.counts.orders.repushed, 0);
  const tryRow = db.rows('woo_sync_log').find((r: any) => r.kind === 'push')!;
  assertEquals([tryRow.entity_id, tryRow.action, tryRow.result, tryRow.detail.repush], ['1001', 'push_status', 'error', true]);
  assertEquals(db.rows('woo_sync_log').find((r: any) => r.action === 'repush')!.detail, { asked: [1001], pushed: 0, failed: [1001] });
  assert(woo.calls.some((c: any) => c.path === 'wc/v3/orders/1001'));
  // a try 15 minutes ago (after the change) → not asked again inside the hour
  const soon = setup({ seed: { orders: [repushOrder(1001)], order_events: [statusEvent(1001)], woo_sync_log: [pushLog(1001, '2026-10-25T11:45:00.000Z', 'error', 'push_status')] }, routes, env: PUSH_ON });
  await call(soon.deps, { action: 'orders' });
  assertEquals(soon.woo.calls.filter((c: any) => c.path === 'wc/v3/orders/1001').length, 0);
  // six tries since the change (each over an hour ago) → never again
  const tries = Array.from({ length: 6 }, (_, i) => pushLog(1001, `2026-10-25T0${i}:40:00.000Z`, 'error', 'push_status'));
  const done = setup({ seed: { orders: [repushOrder(1001)], order_events: [statusEvent(1001, { at: '2026-10-24T20:00:00.000Z' })], woo_sync_log: tries }, routes, env: PUSH_ON });
  await call(done.deps, { action: 'orders' });
  assertEquals(done.woo.calls.filter((c: any) => c.path === 'wc/v3/orders/1001').length, 0);
});

Deno.test('the next run asks only for orders modified after the saved cursor (UTC with no zone on it — products_sync_test.ts)', async () => {
  const { woo, deps } = setup({ seed: { sync_state: [{ key: 'orders', value: { cursor: '2026-10-21T09:29:00Z' } }] }, routes: { 'GET wc/v3/orders': page([]) } });
  await call(deps, { action: 'orders' });
  assertEquals(woo.calls[0].query.modified_after, '2026-10-21T09:29:00');
});

Deno.test('decision 22: a quiet run writes no cursor; a run that moved it writes it once, with done', async () => {
  const kept = { cursor: '2026-10-21T09:30:00Z', last_run: 'earlier', count: 1, pages: 1, done: true };
  const quiet = setup({ seed: { sync_state: [{ key: 'orders', value: kept }] }, routes: { 'GET wc/v3/orders': page([]) } });
  assertEquals((await call(quiet.deps, { action: 'orders' })).res.status, 200);
  assertEquals(quiet.db.writes('sync_state').length, 0, 'a quiet run writes no cursor');
  assertEquals(quiet.db.row('sync_state', 'orders', 'key').value, kept);
  const moved = setup({ seed: { sync_state: [{ key: 'orders', value: kept }] }, routes: { 'GET wc/v3/orders': page([single(1004, 44, '2026-10-21T11:00:00')]) } });
  await call(moved.deps, { action: 'orders' });
  assertEquals(moved.db.writes('sync_state').map((c: any) => [c.rows[0].value.cursor, c.rows[0].value.done]), [['2026-10-21T11:00:00Z', true]]);
  // a saved state that never said done (an old row): written once with done, then quiet
  const old = setup({ seed: { sync_state: [{ key: 'orders', value: { cursor: '2026-10-21T09:29:00Z' } }] }, routes: { 'GET wc/v3/orders': page([]) } });
  await call(old.deps, { action: 'orders' });
  assertEquals(old.db.writes('sync_state').map((c: any) => [c.rows[0].value.cursor, c.rows[0].value.done]), [['2026-10-21T09:29:00Z', true]]);
  await call(old.deps, { action: 'orders' });
  assertEquals(old.db.writes('sync_state').length, 1, 'the next quiet run writes nothing');
});

Deno.test('pagination: a full page asks for the next one, X-WP-TotalPages ends the run', async () => {
  const many = Array.from({ length: 100 }, (_, i) => single(5000 + i, 44, `2026-10-21T10:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`));
  const rest = [single(6000, 44, '2026-10-22T08:00:00'), single(6001, 2376, '2026-10-22T08:00:01')];
  const { db, woo, deps } = setup({ routes: { 'GET wc/v3/orders': (c: any) => (c.query.page === '1' ? page(many, 2) : page(rest, 2)) } });
  const { body } = await call(deps, { action: 'orders' });
  assertEquals(woo.calls.map((c) => c.query.page), ['1', '2']);
  assertEquals(db.rows('orders').length, 102);
  assertEquals(body.counts.orders.pages, 2);
  assertEquals(db.row('sync_state', 'orders', 'key').value.cursor, '2026-10-22T08:00:01Z');
});

Deno.test('at most 50 pages per run: the run stops, keeps its place and says done = false; the cursor moves when the next run has read the rest', async () => {
  const pageOf = (n: number) => Array.from({ length: 100 }, (_, i) => single(7000 + i, 44, `2026-10-${String(1 + Math.floor(n / 3)).padStart(2, '0')}T0${n % 3}:00:${String(i % 60).padStart(2, '0')}`));
  const { db, woo, deps } = setup({ routes: { 'GET wc/v3/orders': (c: any) => (c.query.page === '51' ? page([single(9000, 44, '2026-10-02T00:00:00')], 51) : page(pageOf(Number(c.query.page)), 51)) } });
  const { body } = await call(deps, { action: 'orders' });
  assertEquals(woo.calls.length, 50);
  assertEquals([body.counts.orders.pages, body.counts.orders.done], [50, false]);
  assertEquals(db.row('sync_state', 'orders', 'key').value, { cursor: null, last_run: NOW, count: 5000, pages: 50, done: false, window: { page: 51, newest: '2026-10-17T02:00:59Z', from: NOW } });
  await call(deps, { action: 'orders' });
  assertEquals(woo.calls.slice(50).map((c) => c.query.page), ['50', '51'], 'from a page back');
  assertEquals(db.row('sync_state', 'orders', 'key').value, { cursor: '2026-10-17T02:00:59Z', last_run: NOW, count: 101, pages: 51, done: true });
});

Deno.test('a Dokan network error → the orders are written without a maker; the store is asked once per run (one error row) and again on the next run', async () => {
  const many = Array.from({ length: 100 }, (_, i) => single(5000 + i, 777, '2026-10-21T10:00:00'));
  const routes = {
    'GET wc/v3/orders': (c: any) => (c.query.page === '1' ? page(many, 2) : page([single(6000, 777, '2026-10-22T08:00:00')], 2)),
    'GET dokan/v1/stores/777': { error: new TypeError(`error sending request for url (https://woo.test/wp-json/dokan/v1/stores/777) ${PHONE}`) },
  };
  const { db, woo, deps } = setup({ routes });
  const { res, body } = await call(deps, { action: 'orders' });
  assertEquals([res.status, body.result], [200, 'ok']);
  const storeCalls = () => woo.calls.filter((c) => c.path === 'dokan/v1/stores/777').length;
  const vendorRows = () => db.rows('woo_sync_log').filter((r: any) => r.entity === 'vendor').map((r: any) => [r.kind, r.entity_id, r.result]);
  assertEquals([storeCalls(), vendorRows()], [1, [['sync', '777', 'error']]], '101 orders over two pages, one attempt');
  assertEquals(db.rows('orders').length, 101);
  assert(db.rows('order_items').every((i: any) => i.vendor_id === null));
  assertFalse(writtenText(db).includes(PHONE));
  await call(deps, { action: 'orders' });
  assertEquals(storeCalls(), 2, 'the next run asks again');
});

Deno.test('a sub-order whose parent fetch fails (500) → that sub-order is skipped with an error row; the rest of the page is processed', async () => {
  const items = [wooOrder(), wooSub(2001, 1001, 44), wooSub(3001, 9999, 44), single(1002, 44, '2026-10-21T09:30:00')];
  const { db, deps } = setup({ routes: { 'GET wc/v3/orders': page(items), 'GET wc/v3/orders/9999': { status: 500, text: 'down' } } });
  const { res, body } = await call(deps, { action: 'orders' });
  assertEquals([res.status, body.result], [200, 'ok']);
  assertEquals(db.rows('orders').map((o: any) => o.id), [1001, 1002]);
  assertEquals(db.rows('sub_orders').map((s: any) => s.woo_order_id), [2001]);
  const log = db.rows('woo_sync_log').find((r: any) => r.entity === 'sub_order')!;
  assertEquals([log.kind, log.entity_id, log.result, log.detail.reason, log.detail.parent_id], ['sync', '3001', 'error', 'parent_fetch_failed', 9999]);
});

Deno.test('one row refused with a data error (22xxx / 23xxx) in a batch of three → the other two written, one error row for it, the page goes on', async () => {
  const bad = (c: any) => c.table === 'orders' && c.op === 'upsert' && c.rows.some((r: any) => r.id === 1002)
    ? { code: '22P02', message: 'invalid input syntax for type numeric', details: `Failing row contains (1002, ${PHONE})` } : null;
  const items = [single(1001, 44, '2026-10-21T09:00:00'), single(1002, 44, '2026-10-21T09:10:00'), single(1003, 2376, '2026-10-21T09:20:00')];
  const { db, deps } = setup({ routes: { 'GET wc/v3/orders': page(items) }, fail: bad });
  const { res, body } = await call(deps, { action: 'orders' });
  assertEquals([res.status, body.result], [200, 'ok']);
  assertEquals([body.counts.orders.orders, body.counts.orders.failed], [2, 1]);
  assertEquals(db.rows('orders').map((o: any) => o.id), [1001, 1003]);
  assertEquals(db.rows('order_items').map((i: any) => i.order_id), [1001, 1003], 'the refused order takes its lines with it (no FK error rows)');
  assertEquals(db.writes('orders').map((w: any) => w.rows.map((r: any) => r.id)), [[1001, 1002, 1003], [1001], [1002], [1003]], 'the batch, then row by row');
  const errors = db.rows('woo_sync_log').filter((r: any) => r.result === 'error');
  assertEquals(errors.map((r: any) => [r.kind, r.direction, r.entity, r.entity_id, r.action]), [['sync', 'in', 'orders', '1002', 'upsert']]);
  assertEquals(errors[0].detail, { error: 'DbError: orders: invalid input syntax for type numeric' });
  assertEquals(db.row('sync_state', 'orders', 'key').value.cursor, '2026-10-21T09:20:00Z', 'the cursor moves past the page');
  assertFalse(writtenText(db).includes(PHONE));
});

Deno.test('any other database error (not 22xxx / 23xxx) still stops the part: 500 sync_failed, no row-by-row retry', async () => {
  const down = (c: any) => (c.table === 'orders' && c.op === 'upsert' ? { code: '57014', message: 'canceling statement due to statement timeout' } : null);
  const { db, deps } = setup({ routes: { 'GET wc/v3/orders': page([single(1001, 44, '2026-10-21T09:00:00'), single(1002, 44, '2026-10-21T09:10:00')]) }, fail: down });
  const { res, body } = await call(deps, { action: 'orders' });
  assertEquals([res.status, body.error, body.failed], [500, 'sync_failed', ['orders']]);
  assertEquals(db.writes('orders').length, 1);
  assertEquals(db.rows('woo_sync_log').map((r: any) => [r.entity, r.result, r.detail.error]), [['orders', 'error', 'DbError: orders: canceling statement due to statement timeout']]);
});

Deno.test('a multi-vendor parent whose lines carry no _dokan_vendor_id → each line linked to its sub-order by product id and given its maker', async () => {
  const parent = wooOrder({ id: 1005, number: '1005', date_modified_gmt: '2026-10-21T09:00:00', meta_data: [], line_items: [
    { id: 51, product_id: 501, name: 'كوباية', quantity: 1, total: '100', meta_data: [] },
    { id: 52, product_id: 502, variation_id: 7001, name: 'شنطة', quantity: 1, total: '250', meta_data: [] },
  ] });
  const subA = wooSub(2051, 1005, 44, { line_items: [{ id: 510, product_id: 501, quantity: 1, meta_data: [] }] });
  const subB = wooSub(2052, 1005, 2376, { line_items: [{ id: 520, product_id: 502, variation_id: 7001, quantity: 1, meta_data: [] }] });
  const { db, deps } = setup({ routes: { 'GET wc/v3/orders': page([parent, subA, subB]) } });
  assertEquals((await call(deps, { action: 'orders' })).res.status, 200);
  const sub = (id: number) => db.row('sub_orders', id, 'woo_order_id');
  assertEquals(db.rows('order_items').map((i: any) => [i.id, i.vendor_id, i.sub_order_id]), [[51, vendorId(44), sub(2051).id], [52, vendorId(2376), sub(2052).id]]);
  assertEquals(db.rows('woo_sync_log').filter((r: any) => r.result !== 'ok').length, 0);
});

// ---------------------------------------------------------------- probe_store

Deno.test('probe_store: the field names of one store and nothing else — no value leaves; auth says whether the WordPress password is set; the admin may call it, ops may not', async () => {
  const store = wooStore(44, { phone: '01000000999', email: 'x.dev@ibtekr.local', show_email: false, address: { street_1: 'شارع', city: 'القاهرة', country: 'EG' }, social: { fb: 'https://fb.test/x' } });
  const { woo, deps } = setup({ routes: { 'GET dokan/v1/stores': page([store]), 'GET dokan/v1/stores/44': { body: store } } });
  const { res, body } = await call(deps, { action: 'probe_store' }, { jwt: 'jwt-admin' });
  assertEquals(res.status, 200);
  assertEquals([body.store_id, body.auth, body.address_keys, body.has, body.show_email], [44, false, ['city', 'country', 'street_1'], { phone: true, email: true, address: true, banner: false, social: true, payment: false }, false]);
  assert(body.keys.includes('store_name') && body.keys.includes('phone'));
  assertEquals([body.shapes.address, body.shapes.social, body.commission.type], [{ city: 'string:filled', country: 'string:filled', street_1: 'string:filled' }, { fb: 'string:filled' }, 'undefined']); // shapes, never values
  assertFalse(JSON.stringify(body).includes('01000000999') || JSON.stringify(body).includes('ibtekr.local') || JSON.stringify(body).includes('القاهرة'));
  assertEquals([woo.calls[0].path, woo.calls[0].query], ['dokan/v1/stores', { per_page: '1', page: '1' }]);
  // with the WordPress password: Basic on dokan/ and auth true; store_id picks the single-store route
  const w2 = setup({ env: { WOO_WP_USER: 'admin', WOO_WP_APP_PASSWORD: 'abcd efgh' }, routes: { 'GET dokan/v1/stores/44': { body: store } } });
  const r2 = await call(w2.deps, { action: 'probe_store', store_id: 44 }, { jwt: 'jwt-admin' });
  assertEquals([r2.body.auth, w2.woo.calls[0].path, w2.woo.calls[0].headers.authorization], [true, 'dokan/v1/stores/44', 'Basic ' + btoa('admin:abcd efgh')]);
  const r3 = await call(deps, { action: 'probe_store' }, { jwt: 'jwt-ops' });
  assertEquals(r3.res.status, 401);
});

Deno.test('probe_dokan: shapes of the named dokan/ GET paths only — route names for an index, no value, bad paths dropped; admin only', async () => {
  const wd = { id: 7, amount: '1500.00', method: 'bank', note: 'سحب', user: { id: 44, store_name: 'متجر' } };
  const { woo, deps } = setup({ routes: { 'GET dokan/v1': { body: { namespace: 'dokan/v1', routes: { '/dokan/v1/withdraw': {}, '/dokan/v1/stores': {} } } }, 'GET dokan/v1/withdraw': page([wd]) } });
  const { res, body } = await call(deps, { action: 'probe_dokan', paths: ['dokan/v1', 'dokan/v1/withdraw', 'wc/v3/orders', 'dokan/v1/../x', 'dokan/v1/missing'] }, { jwt: 'jwt-admin' });
  assertEquals(res.status, 200);
  assertEquals(Object.keys(body.paths), ['dokan/v1', 'dokan/v1/withdraw', 'dokan/v1/missing']); // wc/ and dot segments dropped
  assertEquals(body.paths['dokan/v1'], { status: 200, routes: ['/dokan/v1/stores', '/dokan/v1/withdraw'] });
  assertEquals(body.paths['dokan/v1/withdraw'].shape, { array: 1, item: { amount: 'string:filled', id: 'number', method: 'string:filled', note: 'string:filled', user: { id: 'number', store_name: 'string:filled' } } });
  assertEquals(body.paths['dokan/v1/missing'].status, 404);
  assertFalse(JSON.stringify(body).includes('1500') || JSON.stringify(body).includes('متجر') || JSON.stringify(body).includes('سحب'));
  assert(woo.calls.every((c) => c.method === 'GET'));
  // `query`: the allowed filters only (a bad value or another key is dropped)
  await call(deps, { action: 'probe_dokan', paths: ['dokan/v1/withdraw'], query: { vendor_id: '44', start_date: '2026-10-01', end_date: 'x', search: 'a', status: 'pending' } }, { jwt: 'jwt-admin' });
  assertEquals(woo.calls.at(-1)?.query, { vendor_id: '44', start_date: '2026-10-01', status: 'pending', per_page: '1', page: '1' });
  assertEquals((await call(deps, { action: 'probe_dokan', paths: ['wc/v3/orders'] }, { jwt: 'jwt-admin' })).res.status, 400);
  assertEquals((await call(deps, { action: 'probe_dokan', paths: ['dokan/v1'] }, { jwt: 'jwt-ops' })).res.status, 401);
});

Deno.test('probe_dokan { options: true }: each route\'s schema names / types / readonly and methods — OPTIONS only, no value; admin only', async () => {
  const routes = { 'OPTIONS dokan/v1/products/501': { body: { endpoints: [{ methods: ['GET'] }, { methods: ['POST', 'PUT', 'PATCH'] }], schema: { properties: { name: { type: 'string', default: 'Secret' }, store_id: { type: 'integer' }, id: { type: 'integer', readonly: true } } } } } };
  const { woo, deps } = setup({ routes });
  const { body } = await call(deps, { action: 'probe_dokan', paths: ['dokan/v1/products/501'], options: true }, { jwt: 'jwt-admin' });
  assertEquals(body.paths['dokan/v1/products/501'], { status: 200, methods: ['GET', 'PATCH', 'POST', 'PUT'], schema: { id: 'integer:readonly', name: 'string', store_id: 'integer' } });
  assertFalse(JSON.stringify(body).includes('Secret'));
  assert(woo.calls.every((c) => c.method === 'OPTIONS'));
});

Deno.test('probe_dokan { earning }: Dokan\'s own commission for one product at a price — seller and admin as numbers, GET only; bad input 400; admin only', async () => {
  const routes = { 'GET dokan/v1/commission': (c: any) => ({ body: c.query.context === 'seller' ? '11375' : 6125 }) };
  const { woo, deps } = setup({ routes });
  const { body } = await call(deps, { action: 'probe_dokan', earning: { product_id: 181912, amount: '17500' } }, { jwt: 'jwt-admin' });
  assertEquals(body.earning, { product_id: 181912, amount: 17500, seller: 11375, admin: 6125 });
  assertEquals(woo.calls.map((c) => [c.method, c.query.product_id, c.query.amount, c.query.context]), [['GET', '181912', '17500', 'seller'], ['GET', '181912', '17500', 'admin']]);
  assertEquals((await call(deps, { action: 'probe_dokan', earning: { product_id: 'x', amount: 1 } }, { jwt: 'jwt-admin' })).res.status, 400);
  assertEquals((await call(deps, { action: 'probe_dokan', earning: { product_id: 1, amount: -5 } }, { jwt: 'jwt-admin' })).res.status, 400);
  assertEquals((await call(deps, { action: 'probe_dokan', earning: { product_id: 1, amount: 1 } }, { jwt: 'jwt-ops' })).res.status, 401);
});

// ---------------------------------------------------------------- accounts / statement (phase 4)

Deno.test('accounts: every withdraw request (status=all) → dokan_withdrawals without the bank details, IP or note; the next batch of makers → dokan_balances; GET only; admin / system only', async () => {
  const wd = (id: number, store: number, status: string) => ({ id, user: { id: store, store_name: 'متجر', phone: '01000000777' }, amount: 1500, charge: 15, receivable: 1485, status, method: 'bank',
    created: '2026-10-20 14:05:00', ip: '10.0.0.9', note: 'رقم 01000000777', details: { bank: { ac_name: 'اسم', ac_number: '123456789012', iban: 'EG000000000000000000000000001' } } });
  const routes = {
    'GET dokan/v1/withdraw': (c: any) => (c.query.status === 'all' ? page([wd(7, 44, 'pending'), wd(8, 2376, 'approved'), wd(9, 999, 'cancelled'), { id: 'x' }]) : page([])),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 2500.5, commission_rate: '20', commission_type: 'fixed', additional_fee: '', reviews: 0 }, revenue: { earning: 9000, orders: 12, sales: 11000 }, products: { sold: 3, total: 9, visitor: 4 } } },
    'GET dokan/v1/stores/2376/stats': { status: 404, body: { code: 'rest_no_store' } },
  };
  const { db, woo, deps } = setup({ routes });
  const { res, body } = await call(deps, { action: 'accounts' });
  assertEquals(res.status, 200);
  assertEquals(body.counts, { collect: { result: 'skipped', reason: 'push_disabled', counts: { due: 0, settled: 0, failed: 0, waiting: 0 } }, withdrawals: 3, skipped: 1, settled: 0, pages: 1, done: true, balances: 1, missing: 1, failed: 0, failed_rows: 0, offset: 0, next: 0 }); // 0078: an approved request from before 11 Nov settles nothing
  assertEquals(db.rows('dokan_withdrawals').map((r: any) => [r.id, r.woo_vendor_id, r.vendor_id, r.amount, r.charge, r.receivable, r.status, r.method, r.requested_at]),
    [[7, 44, vendorId(44), 1500, 15, 1485, 'pending', 'bank', '2026-10-20 14:05:00'], [8, 2376, vendorId(2376), 1500, 15, 1485, 'approved', 'bank', '2026-10-20 14:05:00'], [9, 999, null, 1500, 15, 1485, 'cancelled', 'bank', '2026-10-20 14:05:00']]);
  assertEquals(db.rows('dokan_balances').map((r: any) => [r.vendor_id, r.woo_vendor_id, r.balance, r.earning, r.sales, r.orders]), [[vendorId(44), 44, 2500.5, 9000, 11000, 12]]);
  assertEquals(db.row('sync_state', 'accounts', 'key').value.offset, 0);
  const written = JSON.stringify([db.rows('dokan_withdrawals'), db.rows('dokan_balances'), db.rows('woo_sync_log')]);
  for (const secret of ['123456789012', 'EG000000000000000000000000001', '10.0.0.9', '01000000777', 'رقم']) assertFalse(written.includes(secret), `never stored: ${secret}`);
  assert(woo.calls.every((c) => c.method === 'GET'), 'nothing is written to Dokan');
  assertEquals(db.rows('woo_sync_log').at(-1).entity, 'accounts');
  assertEquals((await call(deps, { action: 'accounts' }, { jwt: 'jwt-acct' })).res.status, 401, 'a member who is not admin cannot run the part');
});

Deno.test('accounts: the balances go round the makers ACCOUNTS_BATCH at a time (sync_state offset)', async () => {
  const vendors = Array.from({ length: 52 }, (_, i) => vendorRow(1000 + i));
  const routes: Record<string, any> = { 'GET dokan/v1/withdraw': page([]) };
  for (let i = 0; i < 52; i++) routes[`GET dokan/v1/stores/${1000 + i}/stats`] = { body: { others: { balance: i }, revenue: {} } };
  const { db, deps } = setup({ seed: { vendors }, routes });
  const first = (await call(deps, { action: 'accounts' })).body.counts;
  assertEquals([first.balances, first.offset, first.next], [30, 0, 30]);
  const second = (await call(deps, { action: 'accounts' })).body.counts;
  assertEquals([second.balances, second.offset, second.next], [22, 30, 0]);
  assertEquals(db.rows('dokan_balances').length, 52);
});

Deno.test('statement (Safwat 20 Dec): the maker\'s own rows from the admin log + his withdrawals — not vendor/reports/statement; read-only, not stored; accounts.view <> N; a bad range → 400', async () => {
  const routes = {
    'GET dokan/v1/admin/report-logs': (c: any) => (c.query.vendor_id === '44' ? page([
      { id: 1, order_id: 55, vendor_id: 44, order_status: 'wc-completed', vendor_earning: '500', date: '2026-09-20 10:00:00' },
      { id: 2, order_id: 56, vendor_id: 44, order_status: 'wc-completed', vendor_earning: '200.50', date: '2026-10-03 09:00:00' },
      { id: 3, order_id: 57, vendor_id: 44, order_status: 'wc-processing', vendor_earning: '900', date: '2026-10-04 09:00:00' },
      { id: 4, order_id: 58, vendor_id: 99, order_status: 'wc-completed', vendor_earning: '700', date: '2026-10-04 09:00:00' }]) : page([])),
    'GET dokan/v1/reports/withdraws': (c: any) => (c.query.user_id === '44' ? page([
      { id: 9, user_id: 44, amount: '300', status: 1, date: '2026-10-10 12:00:00', details: 'bank 123456789012' },
      { id: 10, user_id: 44, amount: '50', status: 0, date: '2026-10-11 12:00:00' },
      { id: 11, user_id: 44, amount: '40', status: 2, date: '2026-10-12 12:00:00' }]) : page([])),
    'GET dokan/v1/vendor/reports/statement': () => { throw new Error('the store-wide statement is never read'); },
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: '400.5' }, revenue: {} } },
  };
  const { db, woo, deps } = setup({ routes, seed: { sub_orders: [{ id: 'so-56', order_id: 7056, woo_order_id: 56, vendor_id: vendorId(44) }],
    order_events: [{ id: 1, order_id: 7056, item_id: null, kind: 'status', new_value: 'مكتمل', at: '2026-10-06T08:00:00Z' }],
    dokan_balances: [{ vendor_id: vendorId(44), woo_vendor_id: 44, balance: 1 }] } });
  const { res, body } = await call(deps, { action: 'statement', vendor_id: vendorId(44), from: '2026-10-01', to: '2026-10-27' }, { jwt: 'jwt-acct' });
  assertEquals(res.status, 200);
  assertEquals(body.rows.map((r: any) => [String(r.date).slice(0, 10), r.type, r.debit, r.credit, r.balance, r.ref]),
    [['2026-10-01', 'opening_balance', 0, 0, 500, null], ['2026-10-06', 'dokan_orders', 200.5, 0, 700.5, 56], ['2026-10-10', 'dokan_withdraw', 0, 300, 400.5, 9]]);
  assertEquals(woo.calls.find((c) => c.path === 'dokan/v1/admin/report-logs')?.query.start_date, '2026-06-03', 'the log from 120 days before the range');
  assertFalse(JSON.stringify(body).includes('123456789012'), 'no bank details');
  assertEquals(db.writes().length, 0, 'nothing is stored');
  assert(woo.calls.every((c) => c.method === 'GET'));
  assertEquals((await call(deps, { action: 'statement', vendor_id: vendorId(44), from: '2026-10-01', to: '2026-10-27' }, { jwt: 'jwt-ops' })).res.status, 401, 'accounts.view N');
  assertEquals((await call(deps, { action: 'statement', vendor_id: vendorId(44), from: '2026-10-27', to: '2026-10-01' }, { jwt: 'jwt-acct' })).res.status, 400);
  assertEquals((await call(deps, { action: 'statement', vendor_id: vendorId(44), from: '2024-01-01', to: '2026-10-01' }, { jwt: 'jwt-acct' })).res.status, 400, 'over 400 days');
});

// ---------------------------------------------------------------- withdraw_approve (phase 4.1)

const wdSeed = (status: string) => ({ dokan_withdrawals: [{ id: 7, woo_vendor_id: 44, vendor_id: vendorId(44), amount: 1500, charge: 15, receivable: 1485, status, method: 'bank', requested_at: '2026-10-20 14:05:00' }] });
const wdDokan = (status: string) => ({ id: 7, user: { id: 44 }, amount: '1500.00', status, method: 'bank', ip: '10.0.0.9', note: 'x', details: { bank: { ac_number: '123456789012', iban: 'EG000000000000000000000000001' } } });

Deno.test('withdraw_approve: a pending request → GET then PUT dokan/v1/withdraw/{id} { status: approved }; the mirror and the balance follow; nothing of the bank details logged', async () => {
  const routes = {
    'GET dokan/v1/withdraw/7': { body: wdDokan('pending') },
    'PUT dokan/v1/withdraw/7': (c: any) => ({ body: wdDokan(c.body.status) }),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 1000 }, revenue: { earning: 9000, orders: 12, sales: 11000 } } },
  };
  const settles: any[] = [];
  const rpc = { acc_settle_withdrawal: (a: any) => { settles.push(a); return { withdraw_id: 7, amount: 1500, moves_net: 500, carry_in: 0, consumed: 500, carry_out: 0, cash: 1000, moves: 2 }; } };
  const { db, woo, deps } = setup({ seed: wdSeed('pending'), routes, env: PUSH_ON, rpc });
  const { res, body } = await call(deps, { action: 'withdraw_approve', id: 7, amount: 1, status: 'cancelled' }, { jwt: 'jwt-approver' });
  assertEquals(res.status, 200);
  // 0078: the maker's open moves settle against it, by whoever approved — what it covered and the cash to transfer come back
  assertEquals(body, { action: 'withdraw_approve', result: 'ok', status: 'approved', settlement: { amount: 1500, consumed: 500, cash: 1000, carry_out: 0, moves: 2 }, transfer: null });
  assertEquals(db.rows('acc_account_moves'), [], 'no account named → no transfer recorded');
  assertEquals(settles, [{ p_withdraw: 7, p_source: 'system', p_by: 'uid-jwt-approver' }]);
  assertEquals(woo.calls.map((c: any) => [c.method, c.path, c.body ?? null]), [['GET', 'dokan/v1/withdraw/7', null], ['PUT', 'dokan/v1/withdraw/7', { status: 'approved' }], ['GET', 'dokan/v1/stores/44/stats', null]]);
  assertEquals(db.row('dokan_withdrawals', 7).status, 'approved');
  assertEquals(db.row('dokan_balances', vendorId(44), 'vendor_id').balance, 1000);
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.kind, log.direction, log.entity, log.entity_id, log.action, log.result, log.detail], ['push', 'out', 'dokan_withdrawals', '7', 'withdraw_approve', 'ok', { status: 'approved', amount: 1500, settled: 2, transfer: null }]);
  const written = JSON.stringify([db.rows('dokan_withdrawals'), db.rows('woo_sync_log')]);
  for (const secret of ['123456789012', 'EG000000000000000000000000001', '10.0.0.9']) assertFalse(written.includes(secret), `never stored: ${secret}`);
});

Deno.test('withdraw_approve (0143): with an account the cash after the settlement leaves it — one account move, the maker its beneficiary', async () => {
  const routes = {
    'GET dokan/v1/withdraw/7': { body: wdDokan('pending') },
    'PUT dokan/v1/withdraw/7': (c: any) => ({ body: wdDokan(c.body.status) }),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 1000 } } },
  };
  const rpc = { acc_settle_withdrawal: () => ({ withdraw_id: 7, amount: 1500, moves_net: 500, carry_in: 0, consumed: 500, carry_out: 0, cash: 1000, moves: 2 }) };
  const { db, deps } = setup({ seed: wdSeed('pending'), routes, env: PUSH_ON, rpc });
  const { body } = await call(deps, { action: 'withdraw_approve', id: 7, account: 'حساب البنك' }, { jwt: 'jwt-approver' });
  assertEquals([body.transfer.result, body.transfer.amount, body.transfer.account], ['ok', 1000, 'حساب البنك']);
  const m = db.rows('acc_account_moves')[0];
  assertEquals([m.account, m.direction, m.amount, m.beneficiary_kind, m.vendor_id, m.withdraw_id, m.created_by], ['حساب البنك', 'withdraw', 1000, 'vendor', vendorId(44), 7, 'uid-jwt-approver']);
  // an unknown account → nothing recorded
  const again = setup({ seed: wdSeed('pending'), routes, env: PUSH_ON, rpc });
  assertEquals((await call(again.deps, { action: 'withdraw_approve', id: 7, account: 'حساب تاني' }, { jwt: 'jwt-approver' })).body.transfer, null);
  assertEquals(again.db.rows('acc_account_moves'), []);
});

Deno.test('withdraw_approve: the admin or accounts.approve = F only; never the sync secret; a bad id → 400; unknown → 404', async () => {
  const { woo, deps } = setup({ seed: wdSeed('pending'), env: PUSH_ON });
  assertEquals((await call(deps, { action: 'withdraw_approve', id: 7 }, { jwt: 'jwt-acct' })).res.status, 401, 'accounts.view P, approve N');
  assertEquals((await call(deps, { action: 'withdraw_approve', id: 7 }, { jwt: 'jwt-ops' })).res.status, 401);
  assertEquals((await call(deps, { action: 'withdraw_approve', id: 7 })).res.status, 401, 'the sync secret never approves');
  assertEquals(woo.calls.length, 0);
  assertEquals((await call(deps, { action: 'withdraw_approve', id: 'x' }, { jwt: 'jwt-admin' })).res.status, 400);
  assertEquals((await call(deps, { action: 'withdraw_approve', id: 99 }, { jwt: 'jwt-admin' })).res.status, 404);
  assertEquals(woo.calls.length, 0);
});

Deno.test('withdraw_approve: WOO_PUSH_ENABLED off → skipped/push_disabled before any Dokan call; not pending here → skipped/not_pending', async () => {
  const off = setup({ seed: wdSeed('pending') });
  const a = await call(off.deps, { action: 'withdraw_approve', id: 7 }, { jwt: 'jwt-approver' });
  assertEquals([a.body.result, a.body.reason], ['skipped', 'push_disabled']);
  assertEquals(off.woo.calls.length, 0);
  assertEquals(off.db.row('dokan_withdrawals', 7).status, 'pending');
  const done = setup({ seed: wdSeed('approved'), env: PUSH_ON });
  const b = await call(done.deps, { action: 'withdraw_approve', id: 7 }, { jwt: 'jwt-approver' });
  assertEquals([b.body.result, b.body.reason], ['skipped', 'not_pending']);
  assertEquals(done.woo.calls.length, 0);
});

Deno.test('withdraw_approve: no longer pending on Dokan → skipped/stale, no PUT, the mirror corrected', async () => {
  const { db, woo, deps } = setup({ seed: wdSeed('pending'), routes: { 'GET dokan/v1/withdraw/7': { body: wdDokan('cancelled') } }, env: PUSH_ON });
  const { body } = await call(deps, { action: 'withdraw_approve', id: 7 }, { jwt: 'jwt-admin' });
  assertEquals([body.result, body.reason, body.status], ['skipped', 'stale', 'cancelled']);
  assert(woo.calls.every((c: any) => c.method === 'GET'));
  assertEquals(db.row('dokan_withdrawals', 7).status, 'cancelled');
});

Deno.test('withdraw_approve: Dokan refuses the PUT → 502 woo_error, logged as a push error, the mirror unchanged', async () => {
  const routes = { 'GET dokan/v1/withdraw/7': { body: wdDokan('pending') }, 'PUT dokan/v1/withdraw/7': { status: 400, body: { code: 'dokan_rest_invalid_status', message: 'no' } } };
  const { db, deps } = setup({ seed: wdSeed('pending'), routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'withdraw_approve', id: 7 }, { jwt: 'jwt-approver' });
  assertEquals([res.status, body.error], [502, 'woo_error']);
  assertEquals(db.row('dokan_withdrawals', 7).status, 'pending');
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.kind, log.entity, log.entity_id, log.result], ['push', 'dokan_withdrawals', '7', 'error']);
});

// ---------------------------------------------------------------- withdraw_reject (the owner 18 Nov)

Deno.test('withdraw_reject: a pending request → GET then PUT { status: cancelled, note }; the mirror and the balance follow; the note never logged', async () => {
  const routes = {
    'GET dokan/v1/withdraw/7': { body: wdDokan('pending') },
    'PUT dokan/v1/withdraw/7': (c: any) => ({ body: wdDokan(c.body.status) }),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 2500 }, revenue: { earning: 9000 } } },
  };
  const settles: any[] = [];
  const { db, woo, deps } = setup({ seed: wdSeed('pending'), routes, env: PUSH_ON, rpc: { acc_settle_withdrawal: (a: any) => { settles.push(a); return null; } } });
  const { res, body } = await call(deps, { action: 'withdraw_reject', id: 7, note: '  الحساب <b>البنكي</b>   غلط  ' }, { jwt: 'jwt-approver' });
  assertEquals(res.status, 200);
  assertEquals(body, { action: 'withdraw_reject', result: 'ok', status: 'cancelled' });
  assertEquals(woo.calls.map((c: any) => [c.method, c.path, c.body ?? null]), [['GET', 'dokan/v1/withdraw/7', null], ['PUT', 'dokan/v1/withdraw/7', { status: 'cancelled', note: 'الحساب bالبنكي/b غلط' }], ['GET', 'dokan/v1/stores/44/stats', null]]);
  assertEquals(db.row('dokan_withdrawals', 7).status, 'cancelled');
  assertEquals(db.row('dokan_balances', vendorId(44), 'vendor_id').balance, 2500);
  assertEquals(settles, [], 'nothing settles on a reject');
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.entity, log.entity_id, log.action, log.result, log.detail], ['dokan_withdrawals', '7', 'withdraw_reject', 'ok', { status: 'cancelled', amount: 1500 }]);
  assertFalse(JSON.stringify(db.rows('woo_sync_log')).includes('غلط'), 'the reason never reaches a log');
});

Deno.test('withdraw_reject: the admin or accounts.approve = F only (never the sync secret); a reason is required; the push gate; stale on Dokan', async () => {
  const { woo, deps } = setup({ seed: wdSeed('pending'), env: PUSH_ON, routes: { 'GET dokan/v1/withdraw/7': { body: wdDokan('approved') } } });
  assertEquals((await call(deps, { action: 'withdraw_reject', id: 7, note: 'سبب' })).res.status, 401, 'the sync secret never rejects');
  assertEquals((await call(deps, { action: 'withdraw_reject', id: 7, note: 'سبب' }, { jwt: 'jwt-acct' })).res.status, 401, 'accounts.approve N');
  assertEquals((await call(deps, { action: 'withdraw_reject', id: 7, note: ' ' }, { jwt: 'jwt-admin' })).res.status, 400, 'no reason');
  assertEquals(woo.calls.length, 0);
  const stale = await call(deps, { action: 'withdraw_reject', id: 7, note: 'سبب' }, { jwt: 'jwt-admin' });
  assertEquals([stale.body.result, stale.body.reason, stale.body.status], ['skipped', 'stale', 'approved']);
  assert(woo.calls.every((c: any) => c.method === 'GET'));
  const off = setup({ seed: wdSeed('pending') });
  const a = await call(off.deps, { action: 'withdraw_reject', id: 7, note: 'سبب' }, { jwt: 'jwt-approver' });
  assertEquals([a.body.result, a.body.reason], ['skipped', 'push_disabled']);
  assertEquals(off.woo.calls.length, 0);
});

Deno.test('withdrawals (phase 4.1, «تحديث من Dokan»): the requests, then every maker\'s balance (the owner 18 Nov), GET only; accounts.view <> N; the sync log row', async () => {
  const wd = (id: number, store: number, status: string) => ({ id, user: { id: store }, amount: 900, charge: 0, receivable: 900, status, method: 'bank', created: '2026-10-28 09:00:00', ip: '10.0.0.9', details: { bank: { ac_number: '123456789012' } } });
  const routes = { 'GET dokan/v1/withdraw': (c: any) => (c.query.status === 'all' ? page([wd(201, 44, 'pending'), { ...wd(7, 2376, 'approved'), note: 'تسوية من سيستم إبتكر' }]) : page([])),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 7010.46 }, revenue: { earning: 139203.9, sales: 270000, orders: 140 } } } };
  const { db, woo, deps } = setup({ routes });
  const { res, body } = await call(deps, { action: 'withdrawals' }, { jwt: 'jwt-acct' });
  assertEquals(res.status, 200);
  const makers = new Set(woo.calls.filter((c: any) => /^dokan\/v1\/stores\/\d+\/stats$/.test(c.path)).map((c: any) => c.path));
  assert(makers.has('dokan/v1/stores/44/stats') && makers.has('dokan/v1/stores/2376/stats'), 'every maker with a store is read');
  assertEquals([body.counts.withdrawals, body.counts.settled, body.counts.balances], [2, 0, 1]);
  assertEquals(db.rows('dokan_withdrawals').map((r: any) => [r.id, r.vendor_id, r.status]), [[201, vendorId(44), 'pending'], [7, vendorId(2376), 'approved']]);
  assertEquals(db.rows('dokan_withdrawals').map((r: any) => [r.id, r.internal === true]), [[201, false], [7, true]], 'the meeting of 23 Nov [#19]: withdraw_create\'s note → «داخلي»');
  assertFalse(JSON.stringify(db.rows('dokan_withdrawals')).includes('تسوية من سيستم'), 'the note itself is never stored');
  assert(woo.calls.every((c: any) => c.method === 'GET'));
  assertEquals(db.row('dokan_balances', vendorId(44), 'vendor_id').balance, 7010.46);
  assertFalse(JSON.stringify(db.rows('dokan_withdrawals')).includes('123456789012'));
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.entity, log.action, log.result], ['dokan_withdrawals', 'refresh', 'ok']);
  assertEquals((await call(deps, { action: 'withdrawals' }, { jwt: 'jwt-ops' })).res.status, 401, 'accounts.view N');
});

// ---------------------------------------------------------------- vendors / products / all

Deno.test('vendors: a new store is inserted whole (the phase-3.3 columns, its first snapshot, the site\'s rate as a vendor_rates row); an existing one goes through the store sync — the team\'s aliases / category / rate stay; no Authorization on dokan/', async () => {
  const seed = { vendors: [vendorRow(44, { name: 'اسم الفريق', status: 'inactive', phone: '01000000044', aliases: ['قديم'], commission_pct: 12.5, category: 'هدايا',
    joined_at: '2024-12-31', raw: { id: 44, store_name: 'Old 44' }, woo_snapshot: { name: 'اسم الفريق', phone: '01000000044', email: null, contact_name: null, address_parts: null, social: null, status: 'inactive', rate: { rate: 12.5, flat: null }, category_rates: [] } })],
    vendor_rates: [{ vendor_id: vendorId(44), rate: 12.5, since: '2026-10-01', set_by: 'x' }] };
  const { db, woo, deps } = setup({ seed, routes: { 'GET dokan/v1/stores': page([wooStore(44, { enabled: false, store_name: 'Store 44 renamed', phone: '01000000999' }), wooStoreFull(900)]) } });
  const { body } = await call(deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals([body.result, body.counts.vendors], ['ok', { vendors: 2, from_site: 1, conflicts: 0, pushed: 0, push_failed: 0, push_refused: 0, push_held: 0, removed: 0, back: 0, pages: 1, done: true }]);
  assertEquals([woo.calls[0].path, woo.calls[0].query], ['dokan/v1/stores', { per_page: '100', page: '1' }]);
  assertFalse('authorization' in woo.calls[0].headers);
  assertEquals(woo.calls.length, 1, 'nothing is written to the site');
  const v44 = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v44.id, v44.name, v44.status, v44.phone, v44.aliases, v44.commission_pct, v44.category, v44.joined_at],
    [vendorId(44), 'Store 44 renamed', 'inactive', '01000000999', ['قديم'], 12.5, 'هدايا', '2024-12-31'], 'the site changed name / phone since the snapshot → written here; the team columns stay');
  assertEquals(v44.raw, { id: 44, store_name: 'Store 44 renamed', shop_url: 'https://woo.test/store/44/', enabled: false, registered: '2025-01-02 10:00:00' }, 'raw follows the site');
  assertEquals([v44.woo_snapshot.name, v44.woo_snapshot.phone, v44.woo_synced_at, v44.push_pending], ['Store 44 renamed', '01000000999', NOW, null]);
  assertEquals(db.rows('vendor_rates').filter((r: any) => r.vendor_id === vendorId(44)).length, 1, 'the site has no rate (public shape): no rate row for 44');
  const v900 = db.row('vendors', 900, 'woo_vendor_id');
  assertEquals([v900.name, v900.status, v900.phone, v900.email, v900.joined_at, v900.aliases, v900.commission_pct, v900.lead_days, v900.contact_name, v900.address, v900.logo_url, v900.banner_url, v900.woo_payment_methods, v900.woo_synced_at],
    ['Store 900', 'active', '01000000000', 'store@example.test', '2025-01-02', [], null, 7, 'Maker Owner 900', 'شارع 900، القاهرة، EG-01', 'https://woo.test/g/900.jpg', 'https://woo.test/b/900.jpg', ['bank'], NOW], 'a new store: the full mapStore row, the team columns at their defaults');
  assertEquals(v900.address_parts, { street_1: 'شارع 900', street_2: '', city: 'القاهرة', state: 'EG-01', zip: '', country: 'EG' });
  assertEquals(v900.social.fb, 'https://fb.test/900');
  assertEquals(v900.woo_snapshot.rate, { type: 'fixed', rate: 30, flat: null });
  assertEquals(db.rows('vendor_rates').filter((r: any) => r.vendor_id === v900.id).map((r: any) => [r.rate, r.flat, r.since, r.set_by]), [[30, null, NOW.slice(0, 10), 'الموقع']], 'the site\'s commission of a new store → its first rate row');
  const writes = db.writes('vendors').map((w: any) => [w.op, w.onConflict ?? null, w.rows ? w.rows.map((r: any) => Object.keys(r).sort()) : Object.keys(w.patch).sort(), w.filters]);
  assertEquals(writes, [['upsert', 'woo_vendor_id', [['address', 'address_parts', 'banner_url', 'contact_name', 'email', 'joined_at', 'logo_url', 'name', 'phone', 'raw', 'social', 'status', 'woo_payment_methods', 'woo_snapshot', 'woo_synced_at', 'woo_vendor_id']], []],
    ['update', null, ['banner_url', 'email', 'logo_url', 'name', 'phone', 'push_pending', 'raw', 'woo_payment_methods', 'woo_snapshot', 'woo_synced_at'], [['eq', 'woo_vendor_id', 44]]]], 'new: the full row upserted (never aliases / commission_pct); existing: one update by woo_vendor_id with the mirrors + the fields the site changed');
  assertEquals(db.rows('activity_log').map((r: any) => [r.action, r.entity, r.entity_id, r.new_value]), [['vendor.sync', 'vendor', vendorId(44), 'name, phone, email']], 'one activity row per changed store: the field names only');
  assertFalse(JSON.stringify(db.rows('activity_log')).includes('01000000999'), 'no phone in activity_log');
  assertEquals(db.rows('woo_sync_log').at(-1).kind, 'manual');
});

Deno.test('vendors (the owner, 2 Nov): a store gone from the site marks its maker (site_removed_at, inactive) after a complete run — never deletes it; back on the site, the mark lifts; a run that saw no store marks no one', async () => {
  const seed = { vendors: [vendorRow(44), vendorRow(2376, { status: 'active' }), vendorRow(0, { woo_vendor_id: null, name: 'بدون متجر' })] };
  const gone = setup({ seed, routes: { 'GET dokan/v1/stores': page([wooStore(44)]) } });
  const r1 = await call(gone.deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals([r1.body.counts.vendors.removed, r1.body.counts.vendors.back], [1, 0]);
  const v = gone.db.row('vendors', 2376, 'woo_vendor_id');
  assertEquals([v.site_removed_at, v.status, gone.db.rows('vendors').length], [NOW, 'inactive', 3], 'marked and kept, not deleted');
  assertEquals([gone.db.row('vendors', 44, 'woo_vendor_id').site_removed_at ?? null, gone.db.row('vendors', 0, 'woo_vendor_id')?.site_removed_at ?? null], [null, null], 'the store still there and a maker without a store: untouched');
  // a second run with the store still gone: marked once, counted no more
  const again = await call(gone.deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals([again.body.counts.vendors.removed, again.body.counts.vendors.back], [0, 0]);
  // back on the site → the mark lifts (the status is the team's to set again)
  const back = setup({ seed: { vendors: [vendorRow(44), vendorRow(2376, { status: 'inactive', site_removed_at: '2026-10-30T10:00:00Z' })] }, routes: { 'GET dokan/v1/stores': page([wooStore(44), wooStore(2376)]) } });
  const r3 = await call(back.deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals([r3.body.counts.vendors.back, r3.body.counts.vendors.removed, back.db.row('vendors', 2376, 'woo_vendor_id').site_removed_at ?? null], [1, 0, null]);
  // the site answering no store at all: nothing marked
  const empty = setup({ seed, routes: { 'GET dokan/v1/stores': page([]) } });
  const r4 = await call(empty.deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals([r4.body.counts.vendors.removed, empty.db.rows('vendors').filter((x: any) => x.site_removed_at).length], [0, 0]);
});

Deno.test('vendors (usage plan decision 19): a second run over the same stores with no change on either side writes nothing — no UPDATE, no activity row, no «vendors» signal; the team\'s rename stays and is not pushed when nothing is pending', async () => {
  const { db, deps } = setup({ seed: { vendors: [] }, routes: { 'GET dokan/v1/stores': page([wooStore(44), wooStore(900)]) } });
  await call(deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals(db.rows('vendors').map((v: any) => [v.woo_vendor_id, v.name, v.joined_at]), [[44, 'Store 44', '2025-01-02'], [900, 'Store 900', '2025-01-02']]);
  // the same page again: nothing changed on the site, nothing changed here — the rows are not written (their woo_synced_at is fresh)
  const { body } = await call(deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals(body.counts.vendors.vendors, 2, 'both still counted as synced');
  assertEquals(db.writes('vendors').slice(1), [], 'an unchanged maker is never written');
  assertEquals(db.rows('activity_log'), []);
  // the team renamed one in between (the adapter's push is a separate call; here it is not pending), the site renamed the other
  const snap = (id: number) => db.row('vendors', id, 'woo_vendor_id').woo_snapshot;
  const { db: db2, woo: woo2, deps: deps2 } = setup({ seed: { vendors: [vendorRow(44, { name: 'اسم الفريق', woo_snapshot: snap(44) }), vendorRow(900, { name: 'Store 900', woo_snapshot: snap(900) })] },
    routes: { 'GET dokan/v1/stores': page([wooStore(44), wooStore(900, { store_name: 'Site 900' })]) }, env: PUSH_ON });
  const r2 = await call(deps2, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals([r2.body.counts.vendors.vendors, r2.body.counts.vendors.from_site, r2.body.counts.vendors.pushed], [2, 1, 0]);
  assertEquals(db2.rows('vendors').map((v: any) => [v.woo_vendor_id, v.name, v.raw.store_name]), [[44, 'اسم الفريق', 'Store 44'], [900, 'Site 900', 'Site 900']]);
  assertEquals(woo2.calls.filter((c) => c.method === 'PUT').length, 0, 'a system-side change that is not pending is left alone');
  assertEquals(db2.rows('activity_log').map((r: any) => [r.entity_id, r.new_value]), [[vendorId(900), 'name']]);
  assertEquals(db2.rows('woo_sync_log').filter((r: any) => r.result !== 'ok').length, 0, 'no error row: the write is an update, never a partial upsert');
});

Deno.test('vendors (usage plan decision 19): an unchanged maker\'s «آخر مزامنة مع الموقع» is confirmed at most every 6 hours — all of them in one UPDATE of woo_synced_at alone; a moved mirror (the logo) writes that maker only', async () => {
  const { db, deps } = setup({ seed: { vendors: [] }, routes: { 'GET dokan/v1/stores': page([wooStore(44), wooStore(900), wooStore(2376)]) } });
  await call(deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  const before = db.writes('vendors').length;
  // 44 and 900 last confirmed 7 hours ago, 2376 an hour ago — nothing changed on either side
  const ago = (h: number) => new Date(Date.parse(NOW) - h * 3600 * 1000).toISOString();
  db.patch('vendors', 44, { woo_synced_at: ago(7) }, 'woo_vendor_id'); db.patch('vendors', 900, { woo_synced_at: ago(7) }, 'woo_vendor_id'); db.patch('vendors', 2376, { woo_synced_at: ago(1) }, 'woo_vendor_id');
  const r1 = await call(deps, { action: 'vendors' }, { jwt: 'jwt-admin' });
  assertEquals(r1.body.counts.vendors.vendors, 3);
  assertEquals(db.writes('vendors').slice(before).map((w: any) => [w.op, w.patch, w.filters]), [['update', { woo_synced_at: NOW }, [['in', 'woo_vendor_id', [44, 900]]]]], 'one statement for the stale ones, woo_synced_at alone');
  assertEquals([db.row('vendors', 44, 'woo_vendor_id').woo_synced_at, db.row('vendors', 2376, 'woo_vendor_id').woo_synced_at], [NOW, ago(1)]);
  // the site changed 900's logo (a read-only mirror): that maker alone is written, with the whole patch as before
  const mid = db.writes('vendors').length;
  const { deps: deps2, db: db2 } = setup({ seed: { vendors: db.rows('vendors') }, routes: { 'GET dokan/v1/stores': page([wooStore(44), wooStore(900, { gravatar: 'https://woo.test/g/900-new.jpg' }), wooStore(2376)]) } });
  await call(deps2, { action: 'vendors' }, { jwt: 'jwt-admin' });
  const w2 = db2.writes('vendors');
  assertEquals(w2.map((w: any) => w.filters), [[['eq', 'woo_vendor_id', 900]]], 'only the maker whose mirror moved');
  assertEquals([w2[0].patch.logo_url, w2[0].patch.woo_synced_at], ['https://woo.test/g/900-new.jpg', NOW]);
  assert(mid >= before);
});

Deno.test('categories (usage plan decision 19): the quarter-hour pull writes only the categories and brands the site changed — the mirror read once a run (it also tells that menu_order / ar_id are there: no one-column probes); unchanged → no write, no «products» signal', async () => {
  const cats = [{ id: 10, name: 'Lighting', slug: 'lighting', parent: 0, menu_order: 1 }, { id: 11, name: 'Wall Lamp', slug: 'wall-lamp', parent: 10, menu_order: 2 }];
  const brands = [{ id: 70, name: 'Ibtekr', slug: 'ibtekr', parent: 0 }];
  const routes = { 'GET wc/v3/products/categories': page(cats), 'GET wc/v3/products/brands': page(brands) };
  const { db, deps } = setup({ routes });
  await call(deps, { action: 'categories' }, { jwt: 'jwt-admin' });
  assertEquals(db.rows('woo_categories').map((c: any) => [c.id, c.name, c.parent_id, c.menu_order]), [[10, 'Lighting', null, 1], [11, 'Wall Lamp', 10, 2]]);
  assertEquals(db.rows('woo_brands').map((b: any) => [b.id, b.name]), [[70, 'Ibtekr']]);
  // the same answer again: nothing is written
  const n = db.writes().length;
  const again = await call(deps, { action: 'categories' }, { jwt: 'jwt-admin' });
  assertEquals([again.body.counts.categories.categories, again.body.counts.categories.brands], [2, 1], 'still counted');
  assertEquals(db.writes().slice(n).filter((w: any) => w.table === 'woo_categories' || w.table === 'woo_brands'), [], 'unchanged terms are not written');
  assertFalse(db.calls.some((c: any) => c.table === 'woo_categories' && c.op === 'select' && (c.columns === 'menu_order' || c.columns === 'ar_id')), 'the one-column probes are not asked');
  // the site renamed one category and moved the brand's slug: those two rows alone
  const { db: db2, deps: deps2 } = setup({ seed: { woo_categories: db.rows('woo_categories'), woo_brands: db.rows('woo_brands') },
    routes: { 'GET wc/v3/products/categories': page([cats[0], { ...cats[1], name: 'Wall Lamps' }]), 'GET wc/v3/products/brands': page([{ ...brands[0], slug: 'ibtekr-club' }]) } });
  await call(deps2, { action: 'categories' }, { jwt: 'jwt-admin' });
  const w = db2.writes().filter((x: any) => x.table === 'woo_categories' || x.table === 'woo_brands');
  assertEquals(w.map((x: any) => [x.table, x.op, x.rows.map((r: any) => r.id)]), [['woo_categories', 'upsert', [11]], ['woo_brands', 'upsert', [70]]]);
  assertEquals([db2.row('woo_categories', 11).name, db2.row('woo_brands', 70).slug], ['Wall Lamps', 'ibtekr-club']);
});

Deno.test('products: pulled with the cursor params and upserted (image_url = images[0].src, maker linked or null, permalink https only)', async () => {
  const { db, woo, deps } = setup({ routes: { 'GET wc/v3/products': page([wooProduct(501, 44), wooProduct(502, null, { images: [], permalink: 'http://woo.test/p/502' })]) } });
  const { body } = await call(deps, { action: 'products' });
  assertEquals(body.counts.products.products, 2);
  assertEquals(woo.calls[0].query, { dates_are_gmt: 'true', orderby: 'id', order: 'asc', per_page: '100', page: '1' });
  assertEquals(db.rows('products').map((p: any) => [p.id, p.vendor_id, p.image_url, p.permalink]),
    [[501, vendorId(44), 'https://woo.test/img/501-a.jpg', 'https://woo.test/p/501'], [502, null, null, null]]);
  assertEquals(db.row('sync_state', 'products', 'key').value.cursor, '2026-10-21T09:00:00Z');
});

Deno.test('all → states, then vendors, then orders, then products (one request for the names first; the orders before the ~40 product pages)', async () => {
  const routes = { [STATES]: country([{ code: 'EG-01', name: 'محافظة 1' }]), [CATS]: page([{ id: 15, name: 'هدايا', slug: 'gifts', parent: 0 }]), 'GET dokan/v1/stores': page([wooStore(44, { store_name: 'متجر 44' })]), 'GET wc/v3/products': page([wooProduct(501, 44)]),
    'GET wc/v3/orders': page([single(1002, 44, '2026-10-21T09:30:00')]) };
  const { db, woo, deps } = setup({ routes });
  const { res, body } = await call(deps, { action: 'all' });
  assertEquals(res.status, 200);
  assertEquals(woo.calls.map((c) => c.path), ALL_PATHS);
  assertEquals(Object.keys(body.counts), ['states', 'categories', 'vendors', 'orders', 'products']);
  assertEquals(body.counts.states, { states: 1, skipped: 0, failed: 0 });
  assertEquals(body.counts.categories, { categories: 1, skipped: 0, failed: 0, brands: 0, pages: 1, done: true }); // brands: 404 (no route) = none
  assertEquals(body.counts.products, { products: 1, failed: 0, pages: 1, done: true, ar: 0, ar_done: true, trash: 0, attrs: 0 }); // the same product in the three lists: written once; attrs: 0221's backfill (none left)
  assertEquals(db.rows('woo_sync_log').map((r: any) => [r.entity, r.result]), [['states', 'ok'], ['categories', 'ok'], ['vendors', 'ok'], ['orders', 'ok'], ['products', 'ok']]);
});

Deno.test('decision 22: all → the five parts\' woo_sync_log rows in one insert, each at a later moment, in the parts\' order', async () => {
  const routes = { [STATES]: country([]), [CATS]: page([]), 'GET dokan/v1/stores': { status: 401, text: '{"code":"invalid_username"}' }, 'GET wc/v3/products': page([]), 'GET wc/v3/orders': page([]) };
  const { db, deps } = setup({ routes });
  assertEquals((await call(deps, { action: 'all' })).res.status, 502);
  const inserts = db.writes('woo_sync_log').filter((c: any) => c.rows.some((r: any) => r.action === 'sync'));
  assertEquals(inserts.length, 1, 'one insert');
  const rows = inserts[0].rows;
  assertEquals(rows.map((r: any) => [r.entity, r.result, r.kind, r.direction]), [['states', 'ok', 'cron', 'in'], ['categories', 'ok', 'cron', 'in'], ['vendors', 'error', 'cron', 'in'], ['orders', 'ok', 'cron', 'in'], ['products', 'ok', 'cron', 'in']]);
  const at = rows.map((r: any) => Date.parse(r.at));
  assert(at.every((t: number, i: number) => i === 0 || t > at[i - 1]), 'each a millisecond later at least (the clock here stands still)');
  // a single part stays one row
  const one = setup({ routes: { 'GET wc/v3/orders': page([]) } });
  await call(one.deps, { action: 'orders' });
  assertEquals(one.db.writes('woo_sync_log').map((c: any) => c.rows.map((r: any) => r.entity)), [['orders']]);
});

Deno.test('all keeps going when one part fails, answers 502 naming it, and the log holds neither the keys nor a phone', async () => {
  const echo = `{"code":"invalid_username","message":"bad ${ENV.WOO_CK}:${ENV.WOO_CS} for ${PHONE}","data":{"billing_phone":"${PHONE}"}}`;
  const routes = { [STATES]: country([]), [CATS]: page([]), 'GET dokan/v1/stores': { status: 401, text: echo }, 'GET wc/v3/products': page([]), 'GET wc/v3/orders': page([]) };
  const { db, woo, deps } = setup({ routes });
  const { res, body } = await call(deps, { action: 'all' });
  assertEquals(res.status, 502);
  assertEquals([body.error, body.failed], ['sync_failed', ['vendors']]);
  assertEquals(woo.calls.map((c) => c.path), ALL_PATHS);
  const err = db.rows('woo_sync_log').find((r: any) => r.result === 'error')!;
  assertEquals([err.entity, err.kind], ['vendors', 'cron']);
  for (const s of [PHONE, ENV.WOO_CK, ENV.WOO_CS]) assertFalse(writtenText(db).includes(s), `leaked ${s}`);
});

// ---------------------------------------------------------------- products (phase 5)

const prodSeed = { products: [
  { id: 501, name: 'Lamp', status: 'publish', lang: 'en', translation_ids: { ar: 601, en: 501 } },
  { id: 502, name: 'Vase', status: 'draft', lang: 'en', translation_ids: { en: 502 } },
] };

Deno.test('products: the default language, then lang=ar, then the trash (status=trash, every language), each with its own cursor', async () => {
  const { db, woo, deps } = setup({ routes: { 'GET wc/v3/products': (c: any) => page([wooProduct(c.query.lang === 'ar' ? 601 : c.query.status === 'trash' ? 700 : 501, 44, { lang: c.query.lang === 'ar' ? 'ar' : 'en', status: c.query.status === 'trash' ? 'trash' : 'publish' })]) } });
  const { body } = await call(deps, { action: 'products' });
  assertEquals(woo.calls.map((c) => [c.query.lang ?? '', c.query.status ?? '']), [['', ''], ['ar', ''], ['all', 'trash']]);
  assertEquals([body.counts.products.products, body.counts.products.ar, body.counts.products.trash], [1, 1, 1]);
  assertEquals(db.rows('products').map((p: any) => [p.id, p.lang, p.status, p.trashed_at]), [[501, 'en', 'publish', null], [601, 'ar', 'publish', null], [700, 'en', 'trash', '2026-10-21T09:00:00Z']]);
  assertEquals(['products', 'products_ar', 'products_trash'].map((k) => typeof db.row('sync_state', k, 'key')?.value.cursor), ['string', 'string', 'string']);
});

Deno.test('products: the product\'s own Dokan commission → product_commissions (rate null when not set)', async () => {
  const withComm = wooProduct(501, 44, { meta_data: [{ key: '_per_product_admin_commission', value: '20' }, { key: '_per_product_admin_commission_type', value: 'percentage' }, { key: '_wc_cog_cost', value: '999' }] });
  const { db, deps } = setup({ routes: { 'GET wc/v3/products': (c: any) => (c.query.lang || c.query.status ? page([]) : page([withComm, wooProduct(502, 44)])) } });
  await call(deps, { action: 'products' });
  assertEquals(db.rows('product_commissions').map((r: any) => [r.product_id, r.rate, r.type, r.fee]), [[501, 20, 'percentage', null], [502, null, null, null]]);
  assertFalse(JSON.stringify(db.rows('product_commissions')).includes('999'));
});

// Safwat 5 Dec (0221 — «المنتجات › التفاصيل» in the reports): the product's own attributes on the site go to the mirror (attrs — the
// colours / sizes / materials / styles by their names, read only); the rows no pull wrote since 0221 (attrs null) are read again by their
// ids, 300 a run, both languages; an id the site no longer returns is marked read ({}) so it is not asked again
Deno.test('0221: products.attrs — the colours, sizes, materials and styles by slug or name; the backfill reads the unread rows by their ids (lang all, status any), a gone id marked read', async () => {
  const attrs = [{ id: 3, name: 'Color', slug: 'pa_color', options: ['Black', 'Beige', 'Black'] }, { id: 4, name: 'Size', options: ['40×180 cm'] },
    { id: 5, name: 'الخامة', options: ['خشب <b>زان</b>'] }, { id: 6, name: 'Product Brand', slug: 'pa_brand', options: ['Art Craft'] }, { id: 7, name: 'Style', slug: 'pa_style', options: ['Bohemian'] }];
  const routes = { 'GET wc/v3/products': (c: any) => (c.query.include ? page([wooProduct(801, 44, { attributes: attrs }), wooProduct(802, 44, { attributes: [] })])
    : c.query.lang || c.query.status ? page([]) : page([wooProduct(501, 44, { attributes: attrs })])) };
  const seed = { products: [{ id: 801, name: 'Old', status: 'publish', lang: 'en' }, { id: 802, name: 'Old 2', status: 'draft', lang: 'ar' }, { id: 803, name: 'Gone', status: 'publish', lang: 'en' },
    { id: 804, name: 'Trashed', status: 'trash', lang: 'en', trashed_at: '2026-10-01T00:00:00Z' }, { id: 805, name: 'Read', status: 'publish', lang: 'en', attrs: { colors: ['Red'] }, photos: [] }] };
  const { db, woo, deps } = setup({ routes, seed });
  const { body } = await call(deps, { action: 'products' });
  const want = { colors: ['Black', 'Beige'], size: ['40×180 cm'], material: ['خشب bزان/b'], style: ['Bohemian'] }; // no brand, no markup, each name once
  assertEquals(db.row('products', 501).attrs, want, 'the delta pull writes them');
  const inc = woo.calls.find((c) => c.query.include)!;
  assertEquals([inc.path, inc.query.include, inc.query.lang, inc.query.status], ['wc/v3/products', '801,802,803', 'all', 'any'], 'the unread rows only — not the trashed, not the read');
  assertEquals([db.row('products', 801).attrs, db.row('products', 802).attrs, db.row('products', 803).attrs, db.row('products', 804).attrs, db.row('products', 805).attrs],
    [want, {}, {}, null, { colors: ['Red'] }], 'read, read with none, gone = {}, the trash left, the read kept');
  assertEquals(body.counts.products.attrs, 2);
  // the next run asks nothing more
  woo.calls.length = 0; await call(deps, { action: 'products' });
  assertEquals(woo.calls.filter((c) => c.query.include).length, 0);
  // the site not answering the read: nothing marked, the pull itself ok — the next run asks again
  const down = { 'GET wc/v3/products': (c: any) => (c.query.include ? { status: 500, body: { code: 'x' } } : page([])) };
  const d = setup({ routes: down, seed: { products: [{ id: 901, name: 'Unread', status: 'publish', lang: 'en' }] } });
  const r2 = await call(d.deps, { action: 'products' });
  assertEquals([r2.res.status, r2.body.counts.products.attrs, d.db.row('products', 901).attrs ?? null], [200, 0, null]);
});

// Safwat 22 Dec (0290 — the product a photo is of): the addresses of a product's photos go to the mirror (https, each once, in the site's
// order), a variation has none, the rows no pull read yet are read by their ids — by the pull, or now by «جهّز صور المنتجات»
Deno.test('0290: products.photos — the pull writes them; product_photos reads the unread rows now; products.edit = F or the admin, never the secret; the site down stops it', async () => {
  const U = 'https://woo.test/wp-content/uploads/2026/12/'; const images = [{ id: 1, src: U + 'a.webp' }, { id: 2, src: U + 'b.webp' }, { id: 3, src: U + 'a.webp' }, { id: 4, src: 'http://woo.test/no.webp' }, { id: 5 }];
  const routes = { 'GET wc/v3/products': (c: any) => (c.query.include ? page([wooProduct(811, 44, { images }), wooProduct(812, 44, { images: [] })]) : c.query.lang || c.query.status ? page([]) : page([wooProduct(501, 44, { images })])) };
  const seed = { products: [{ id: 811, name: 'Old', status: 'publish', lang: 'en', attrs: {} }, { id: 812, name: 'No photo', status: 'draft', lang: 'en', attrs: {} }, { id: 813, name: 'Gone', status: 'publish', lang: 'en', attrs: {} },
    { id: 814, name: 'Trashed', status: 'trash', lang: 'en', trashed_at: '2026-10-01T00:00:00Z' }, { id: 815, name: 'Read', status: 'publish', lang: 'en', attrs: {}, photos: [U + 'x.webp'] }] };
  const one = setup({ routes, seed: structuredClone(seed) }); await call(one.deps, { action: 'products' });
  assertEquals(one.db.row('products', 501).photos, [U + 'a.webp', U + 'b.webp'], 'the delta pull writes them'); assertEquals(one.db.row('products', 811).photos, [U + 'a.webp', U + 'b.webp'], 'and reads the unread ones');
  const { db, woo, deps } = setup({ routes, seed });
  assertEquals((await call(deps, { action: 'product_photos' })).res.status, 401, 'never the sync secret'); assertEquals((await call(deps, { action: 'product_photos' }, { jwt: 'jwt-pview' })).res.status, 401, 'a viewer does not read the site'); assertEquals(woo.calls.length, 0);
  const { res, body } = await call(deps, { action: 'product_photos' }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body], [200, { action: 'product_photos', result: 'ok', read: 2, down: false }]);
  const inc = woo.calls.filter((c) => c.query.include); assertEquals(inc.map((c) => [c.method, c.path, c.query.include]), [['GET', 'wc/v3/products', '811,812,813']], 'one read, of the unread rows only');
  assertEquals([811, 812, 813, 814, 815].map((id) => db.row('products', id).photos ?? null), [[U + 'a.webp', U + 'b.webp'], [], [], null, [U + 'x.webp']], 'none, gone = read with none; the trash left; the read kept');
  const down = setup({ routes: { 'GET wc/v3/products': { status: 500, body: { code: 'x' } } }, seed: { products: [{ id: 901, name: 'Unread', status: 'publish', lang: 'en' }] } });
  assertEquals((await call(down.deps, { action: 'product_photos' }, { jwt: 'jwt-admin' })).body, { action: 'product_photos', result: 'ok', read: 0, down: true }); assertEquals(down.db.row('products', 901).photos ?? null, null, 'nothing marked');
});

Deno.test('thumbs { whole }: each photo at its own shape — WordPress\'s «medium» by the shapes the site\'s photos have, then the original; never the square one first; up to 24 of them', async () => {
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 1]); const P = '/wp-content/uploads/2026/12/'; const U = 'https://woo.test' + P;
  const { woo, deps } = setup({ routes: { ['GET ' + P + 'rug-263x300.webp']: { bytes: PNG }, ['GET ' + P + 'wide-300x263.webp']: { bytes: PNG }, ['GET ' + P + 'odd.webp']: { bytes: PNG } } });
  const { body } = await call(deps, { action: 'thumbs', whole: true, urls: [U + 'rug.webp', U + 'wide.webp', U + 'odd.webp'] }, { jwt: 'jwt-pview' });
  assertEquals(body.images.map((x: any) => x.type), ['image/png', 'image/png', 'image/png']);
  assertEquals(woo.calls.filter((c) => c.path.includes('rug')).map((c) => c.path), [P + 'rug-263x300.webp']); assertEquals(woo.calls.some((c) => /150x150|300x300/.test(c.path)), false);
  assertEquals(woo.calls.filter((c) => c.path.includes('odd')).at(-1)!.path, P + 'odd.webp');
  const many = Array.from({ length: 25 }, (_, i) => U + 'rug.webp?' + i); assertEquals((await call(deps, { action: 'thumbs', whole: true, urls: many }, { jwt: 'jwt-pview' })).res.status, 400); assertEquals((await call(deps, { action: 'thumbs', urls: many.slice(0, 13) }, { jwt: 'jwt-pview' })).res.status, 400);
});

Deno.test('product_get: the product live (allow-listed: no meta, no store address), its Arabic name / descriptions, its variations; products.view <> N; never the secret', async () => {
  const en = wooProduct(501, 44, { type: 'variable', lang: 'en', translations: { ar: 601, en: 501 }, meta_data: [{ key: '_wc_cog_cost', value: '999' }], purchase_note: 'سر', short_description: 'short', categories: [{ id: 15, name: 'Decor' }], brands: [{ id: 3, name: 'B' }] });
  const routes = { 'GET wc/v3/products/501': { body: en }, 'GET wc/v3/products/601': { body: wooProduct(601, 44, { name: 'لمبة', lang: 'ar', short_description: 'وصف' }) },
    'GET wc/v3/products/501/variations': page([{ id: 9001, sku: 'V1', attributes: [{ name: 'Color', option: 'Red' }], regular_price: '200', sale_price: '', stock_quantity: 3, manage_stock: true, meta_data: [{ key: 'x', value: 'y' }] }]) };
  const { db, woo, deps } = setup({ routes });
  assertEquals((await call(deps, { action: 'product_get', id: 501 })).res.status, 401, 'the sync secret');
  assertEquals((await call(deps, { action: 'product_get', id: 501 }, { jwt: 'jwt-acct' })).res.status, 401, 'products.view N');
  const { res, body } = await call(deps, { action: 'product_get', id: 501 }, { jwt: 'jwt-pview' });
  assertEquals(res.status, 200);
  assertEquals([body.product.id, body.product.type, body.product.categories, body.product.brands, body.product.store], [501, 'variable', [{ id: 15, name: 'Decor' }], [{ id: 3, name: 'B' }], { id: 44, shop_name: 'Store 44' }]);
  assertEquals(body.ar, { id: 601, name: 'لمبة', short_description: 'وصف', description: '', seo_title: '', seo_description: '', status: 'publish' });
  assertEquals(body.variations.map((v: any) => [v.id, v.attributes, v.regular_price, v.stock_quantity]), [[9001, [{ name: 'Color', option: 'Red' }], '200', 3]]);
  for (const secret of ['999', 'سر', 'street_1', 'Owner Name', '_wc_cog_cost']) assertFalse(JSON.stringify(body).includes(secret), secret);
  assert(woo.calls.every((c) => c.method === 'GET'));
  assertEquals(db.rows('products').map((p: any) => p.id), [501, 601], 'the mirror refreshed on the way');
});

Deno.test('product_save: push disabled → skipped with no call; a field outside the list / a bad value / sale above regular → 400 with no call; products.edit = F only', async () => {
  const { db, woo, deps } = setup({ seed: prodSeed });
  const r0 = await call(deps, { action: 'product_save', id: 501, fields: { regular_price: '100' } }, { jwt: 'jwt-pedit' });
  assertEquals([r0.res.status, r0.body.result, r0.body.reason], [200, 'skipped', 'push_disabled']);
  assertEquals(db.rows('woo_sync_log').at(-1).detail, { reason: 'push_disabled', fields: ['regular_price'], ar: [], variations: 0 });
  const { deps: d2, woo: w2 } = setup({ seed: prodSeed, env: PUSH_ON });
  for (const [fields, field] of [[{ meta_data: [] }, 'meta_data'], [{ regular_price: '-1' }, 'regular_price'], [{ status: 'trash' }, 'status'], [{ stock_quantity: 1.5 }, 'stock_quantity'],
    [{ description: '<p onclick="x()">a</p>' }, 'description'], [{ short_description: '<script>x</script>' }, 'short_description'],
    [{ description: '<svg/onload=alert(1)>' }, 'description'], [{ description: '<a href="java&#115;cript:x">a</a>' }, 'description'], [{ description: '<a href="https://x" onclick="y">a</a>' }, 'description'],
    [{ description: '<p>ok<img src=x onerror=y' }, 'description'], [{ description: '<!-- x -->' }, 'description'], [{ name: '<b>x</b>' }, 'name'], [{ regular_price: '100', sale_price: '120' }, 'sale_price'], [{ store: { id: 1 } }, 'store']] as const) {
    const r = await call(d2, { action: 'product_save', id: 501, fields }, { jwt: 'jwt-pedit' });
    assertEquals([r.res.status, r.body.field], [400, field], JSON.stringify(fields));
  }
  assertEquals((await call(d2, { action: 'product_save', id: 501, fields: { name: 'x' } }, { jwt: 'jwt-pview' })).res.status, 401, 'products.edit N');
  assertEquals((await call(d2, { action: 'product_save', id: 501, fields: { name: 'x' } })).res.status, 401, 'the sync secret');
  assertEquals(woo.calls.length + w2.calls.length, 0);
});

// the «الصور» sheet of «تعديل منتج» (Safwat 29 Nov): an image by its link — the site's own uploads only, WooCommerce takes it into its media library
Deno.test('product_save: images by link — one of the site\'s own uploads goes as { src }; another host or a non-upload path → 400 with no call', async () => {
  const routes = { 'PUT wc/v3/products/501': (c: any) => ({ body: wooProduct(501, 44, { ...c.body, lang: 'en' }) }) };
  const { woo, deps } = setup({ seed: prodSeed, routes, env: { ...PUSH_ON, WOO_URL: 'https://shop.test' } });
  const src = 'https://shop.test/wp-content/uploads/2026/11/vase-IBTKB0999-01.webp';
  for (const bad of ['https://evil.test/wp-content/uploads/2026/11/x.webp', 'https://shop.test/wp-admin/x.webp']) {
    const r = await call(deps, { action: 'product_save', id: 501, fields: { images: [{ src: bad }] } }, { jwt: 'jwt-pedit' });
    assertEquals([r.res.status, r.body.field], [400, 'images'], bad);
  }
  assertEquals(woo.calls.length, 0);
  const ok = await call(deps, { action: 'product_save', id: 501, fields: { images: [{ src }, { id: 77 }] } }, { jwt: 'jwt-pedit' });
  assertEquals(ok.res.status, 200);
  const put = woo.calls.find((c: any) => c.method === 'PUT' && c.path === 'wc/v3/products/501');
  assertEquals(put?.body.images, [{ src }, { id: 77 }]);
});

Deno.test('product_save: PUT the product, the Arabic translation (its name + the shared status / price / stock), the variations by batch update; mirror from the answers; the log names fields only', async () => {
  const routes = {
    'PUT wc/v3/products/501': (c: any) => ({ body: wooProduct(501, 44, { ...c.body, lang: 'en', translations: { ar: 601, en: 501 } }) }),
    'PUT wc/v3/products/601': (c: any) => ({ body: wooProduct(601, 44, { ...c.body, lang: 'ar' }) }),
    'PUT wc/v3/products/502': (c: any) => ({ body: wooProduct(502, 44, { ...c.body, lang: 'en' }) }),
    'POST wc/v3/products/501/variations/batch': { body: { update: [{ id: 9001 }, { id: 9002, error: { code: 'x' } }] } },
  };
  const { db, woo, deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  const safe = '<p>Hand <strong>made</strong><br/>by <a href="https://ibtekr.club/x">us</a></p><ul><li>a</li></ul> 5 > 3';
  assertEquals((await call(deps, { action: 'product_save', id: 502, fields: { description: safe } }, { jwt: 'jwt-pedit' })).res.status, 200, 'the allowed tags pass');
  const { res, body } = await call(deps, { action: 'product_save', id: 501, fields: { name: ' Lamp 2 ', regular_price: '1500', sale_price: '1200', categories: [15, 15, 16], status: 'publish' },
    ar: { name: 'لمبة 2' }, variations: [{ id: 9001, regular_price: '300' }, { id: 9002, stock_quantity: 4, manage_stock: true }] }, { jwt: 'jwt-pedit' });
  assertEquals(res.status, 200);
  assertEquals(body.counts, { saved: 2, variations: 1, variations_failed: 1 });
  const put = woo.calls.filter((c) => c.method === 'PUT' && c.path !== 'wc/v3/products/502');
  assertEquals(put.map((c) => [c.path, c.body]), [
    ['wc/v3/products/501', { name: 'Lamp 2', regular_price: '1500', sale_price: '1200', categories: [{ id: 15 }, { id: 16 }], status: 'publish' }],
    ['wc/v3/products/601', { regular_price: '1500', sale_price: '1200', status: 'publish', name: 'لمبة 2' }],
  ]);
  assertEquals(woo.calls.find((c) => c.method === 'POST')?.body, { update: [{ id: 9001, regular_price: '300' }, { id: 9002, stock_quantity: 4, manage_stock: true }] });
  assertEquals(db.rows('products').find((p: any) => p.id === 501).sale_price, 1200);
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.entity, log.entity_id, log.action, log.result], ['products', '501', 'product_save', 'error']);
  assertFalse(JSON.stringify(log.detail).includes('1500'), 'no price in the log');
  // no translation for an Arabic field → 409, nothing written to the translation
  const r2 = await call(deps, { action: 'product_save', id: 502, ar: { name: 'x' } }, { jwt: 'jwt-pedit' });
  assertEquals([r2.res.status, r2.body.error], [409, 'no_translation']);
});

Deno.test('SEO (phase 5.1): product_get reads the two Rank Math keys only; product_save writes them as meta_data on the product and on its Arabic translation; tags and Rank Math variables outside SEO_VARS refused', async () => {
  const en = wooProduct(501, 44, { lang: 'en', translations: { ar: 601, en: 501 }, meta_data: [{ key: 'rank_math_title', value: 'Lamp | Ibtekr' }, { key: 'rank_math_description', value: 'A lamp' }, { key: 'rank_math_focus_keyword', value: 'secret-kw' }, { key: '_wc_cog_cost', value: '999' }] });
  const routes = { 'GET wc/v3/products/501': { body: en }, 'GET wc/v3/products/601': { body: wooProduct(601, 44, { lang: 'ar', meta_data: [{ key: 'rank_math_title', value: 'لمبة' }] }) },
    'PUT wc/v3/products/501': (c: any) => ({ body: wooProduct(501, 44, { lang: 'en', translations: { ar: 601, en: 501 } }) }), 'PUT wc/v3/products/601': (c: any) => ({ body: wooProduct(601, 44, { lang: 'ar' }) }) };
  const { woo, deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  const g = await call(deps, { action: 'product_get', id: 501 }, { jwt: 'jwt-pview' });
  assertEquals([g.body.product.seo_title, g.body.product.seo_description, g.body.ar.seo_title, g.body.ar.seo_description], ['Lamp | Ibtekr', 'A lamp', 'لمبة', '']);
  for (const secret of ['secret-kw', '999']) assertFalse(JSON.stringify(g.body).includes(secret), secret);
  for (const [fields, field] of [[{ seo_title: '<b>x</b>' }, 'seo_title'], [{ seo_description: 'x'.repeat(501) }, 'seo_description'],
    [{ seo_title: '%customfield(_wc_cog_cost)%' }, 'seo_title'], [{ seo_description: 'Lamp %post_author%' }, 'seo_description'], [{ seo_title: '%title%%cf_x%' }, 'seo_title'],
    [{ seo_title: '%customfield( _wc_cog_cost)%' }, 'seo_title'], [{ seo_title: 'x %customfield(_wc_cog_cost )%' }, 'seo_title'], [{ seo_description: '20%off' }, 'seo_description']] as const) {
    assertEquals((await call(deps, { action: 'product_save', id: 501, fields }, { jwt: 'jwt-pedit' })).body.field, field);
  }
  const r = await call(deps, { action: 'product_save', id: 501, fields: { seo_title: ' %title% %sep% %sitename% — 20% off ', seo_description: '' }, ar: { seo_title: 'لمبة — إبتكر' } }, { jwt: 'jwt-pedit' });
  assertEquals(r.res.status, 200);
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body]), [
    ['wc/v3/products/501', { meta_data: [{ key: 'rank_math_title', value: '%title% %sep% %sitename% — 20% off' }, { key: 'rank_math_description', value: '' }] }],
    ['wc/v3/products/601', { meta_data: [{ key: 'rank_math_title', value: 'لمبة — إبتكر' }] }],
  ]);
});

Deno.test('products_vendor (the owner, 1 Nov): the products\' maker on the site — Dokan\'s PUT post_author on each product and its translation, the answer checked; the mirror follows the ones that took it; a maker without a store 409; products.bulk; the gate', async () => {
  const puts: [number, unknown][] = [];
  const routes = {
    'PUT dokan/v1/products/501': (c: any) => { puts.push([501, c.body]); return { body: { id: 501, post_author: String(c.body.post_author) } }; },
    'PUT dokan/v1/products/601': (c: any) => { puts.push([601, c.body]); return { body: { id: 601, post_author: c.body.post_author } }; },
    'PUT dokan/v1/products/502': (c: any) => { puts.push([502, c.body]); return { body: { id: 502, post_author: 1 } }; }, // Dokan kept the caller: not moved
  };
  const { db, woo, deps } = setup({ seed: { ...prodSeed, vendors: [vendorRow(44), vendorRow(2376), vendorRow(900, { woo_vendor_id: null })] }, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'products_vendor', ids: [501, 502, 502], vendor_id: vendorId(2376) }, { jwt: 'jwt-pedit' });
  assertEquals(res.status, 200);
  assertEquals([body.counts, body.failed_ids], [{ moved: 1, failed: 1 }, [502]]);
  assertEquals(puts, [[501, { post_author: 2376 }], [601, { post_author: 2376 }], [502, { post_author: 2376 }]], 'the product, then its translation; each id once');
  assertEquals(db.rows('products').map((p: any) => [p.id, p.vendor_id ?? null]), [[501, vendorId(2376)], [502, null]], 'the mirror follows the one that took it');
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.action, log.result, log.detail.moved, log.detail.failed, log.detail.vendor_id], ['products_vendor', 'error', 1, 1, vendorId(2376)]);
  assertEquals((await call(deps, { action: 'products_vendor', ids: [501], vendor_id: vendorId(900) }, { jwt: 'jwt-pedit' })).res.status, 409, 'no store on the site');
  assertEquals((await call(deps, { action: 'products_vendor', ids: [501], vendor_id: vendorId(7) }, { jwt: 'jwt-pedit' })).res.status, 404, 'no such maker');
  assertEquals((await call(deps, { action: 'products_vendor', ids: [], vendor_id: vendorId(44) }, { jwt: 'jwt-pedit' })).body.field, 'ids');
  assertEquals((await call(deps, { action: 'products_vendor', ids: [501], vendor_id: '44' }, { jwt: 'jwt-pedit' })).body.field, 'vendor_id');
  assertEquals((await call(deps, { action: 'products_vendor', ids: [501], vendor_id: vendorId(44) }, { jwt: 'jwt-pone' })).res.status, 401, 'products.edit F without products.bulk');
  const off = setup({ seed: { ...prodSeed }, routes });
  const sk = await call(off.deps, { action: 'products_vendor', ids: [501], vendor_id: vendorId(44) }, { jwt: 'jwt-pedit' });
  assertEquals([sk.body.result, sk.body.reason, off.woo.calls.length], ['skipped', 'push_disabled', 0], 'the push gate');
  assertFalse(woo.calls.some((c) => c.method === 'DELETE'));
});

Deno.test('products_batch: wc/v3/products/batch with `update` only (never `delete`), the translations get the shared fields only; failed ids answered', async () => {
  const routes = { 'POST wc/v3/products/batch': (c: any) => ({ body: { update: c.body.update.map((u: any) => (u.id === 502 ? { id: 502, error: { code: 'woocommerce_rest_product_invalid_id' } } : wooProduct(u.id, 44, { ...u, categories: undefined, translations: u.id === 501 ? { ar: 601, en: 501 } : undefined }))) } }) };
  const { woo, deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  assertEquals((await call(deps, { action: 'products_batch', update: [{ id: 501, status: 'draft' }], delete: [501] }, { jwt: 'jwt-pedit' })).res.status, 200);
  assertFalse(woo.calls.some((c) => 'delete' in (c.body ?? {})), 'a batch never carries delete');
  const { res, body } = await call(deps, { action: 'products_batch', update: [{ id: 501, regular_price: '900', categories: [20] }, { id: 502, status: 'publish' }] }, { jwt: 'jwt-pedit' });
  assertEquals(res.status, 200);
  assertEquals([body.counts, body.failed_ids], [{ updated: 1, failed: 1, translations: 1 }, [502]]);
  const batches = woo.calls.filter((c) => c.path === 'wc/v3/products/batch').slice(-2).map((c) => c.body);
  assertEquals(batches, [{ update: [{ id: 501, regular_price: '900', categories: [{ id: 20 }] }, { id: 502, status: 'publish' }] }, { update: [{ id: 601, regular_price: '900' }] }]);
  for (const bad of [{ update: [] }, { update: [{ id: 501 }] }, { update: [{ id: 501, name: 'x' }] }, { update: Array.from({ length: 101 }, (_, i) => ({ id: i + 1, status: 'draft' })) }]) {
    assertEquals((await call(deps, { action: 'products_batch', ...bad }, { jwt: 'jwt-pedit' })).res.status, 400, JSON.stringify(bad).slice(0, 60));
  }
  assertEquals((await call(deps, { action: 'products_batch', update: [{ id: 501, status: 'draft' }] }, { jwt: 'jwt-ptrash' })).res.status, 401, 'products.bulk N');
  assertEquals((await call(deps, { action: 'products_batch', update: [{ id: 501, status: 'draft' }] }, { jwt: 'jwt-pone' })).res.status, 401, 'products.edit F without products.bulk');
});

// the brand in both places (the owner 15 Nov — comments plan decision 81): the WooCommerce brand a save or a batch sets is the
// product's «Product Brand» attribute (pa_brand) too — on the product, then on its Arabic translation
const ATTRS = { 'GET wc/v3/products/attributes': { body: [{ id: 12, slug: 'pa_color' }, { id: 13, slug: 'pa_brand' }] } };
const colorAttr = { id: 12, name: 'Color', slug: 'pa_color', position: 0, visible: true, variation: true, options: ['Red', 'Blue'] };
const ownAttr = { id: 0, name: 'Care', position: 1, visible: false, variation: false, options: ['Dry clean'] };
const brandAttr = (options: string[]) => ({ id: 13, name: 'Product Brand', slug: 'pa_brand', position: 2, visible: true, variation: false, options });

Deno.test('product_save with a brand: the pa_brand attribute follows the WooCommerce brand on the product and its translation (the Arabic term made first); the other attributes untouched; already right → no write; no brand → taken off; no such attribute → said, never an error', async () => {
  const terms: any[] = []; const attrPuts: any[] = [];
  const routes = { ...ATTRS,
    'PUT wc/v3/products/501': (c: any) => { if (c.body.attributes) { attrPuts.push([501, c.body]); return { body: { id: 501 } }; }
      return { body: wooProduct(501, 44, { lang: 'en', translations: { ar: 601, en: 501 }, brands: (c.body.brands ?? []).map((b: any) => ({ id: b.id, name: b.id === 3 ? 'Sugar &amp; Crafts' : 'Lusso', slug: 'x' })), attributes: [colorAttr, ownAttr, brandAttr(['Old Brand'])] }) }; },
    'GET wc/v3/products/601': { body: wooProduct(601, 44, { lang: 'ar', attributes: [{ ...colorAttr, options: ['أحمر', 'أزرق'] }, brandAttr(['Old Brand'])] }) },
    'PUT wc/v3/products/601': (c: any) => { attrPuts.push([601, c.body]); return { body: { id: 601 } }; },
    'GET wc/v3/products/attributes/13/terms': (c: any) => ({ body: c.query.lang === 'ar' ? terms : [{ id: 3055, name: 'Sugar &amp; Crafts' }] }),
    'POST wc/v3/products/attributes/13/terms': (c: any) => { terms.push({ id: 5701, name: c.body.name }); return { body: { id: 5701 } }; },
  };
  const { db, woo, deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'product_save', id: 501, fields: { brands: [3] } }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.result, body.brand_attr], [200, 'ok', 'ok']);
  const keepColor = { id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }; const keepOwn = { name: 'Care', position: 1, visible: false, variation: false, options: ['Dry clean'] };
  assertEquals(attrPuts, [
    [501, { attributes: [keepColor, keepOwn, { id: 13, position: 2, visible: true, variation: false, options: ['Sugar & Crafts'] }] }],
    [601, { attributes: [{ ...keepColor, options: ['أحمر', 'أزرق'] }, { id: 13, position: 2, visible: true, variation: false, options: ['Sugar & Crafts'] }] }],
  ], 'the brand by its plain name; every other attribute as the site returned it');
  assertEquals(woo.calls.find((c) => c.method === 'POST' && c.path.endsWith('/13/terms'))!.body, { name: 'Sugar & Crafts', lang: 'ar', translation_of: 3055 }, 'the Arabic term as the English term\'s translation');
  const order = woo.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`);
  assertEquals(order, ['PUT wc/v3/products/501', 'PUT wc/v3/products/501', 'POST wc/v3/products/attributes/13/terms', 'PUT wc/v3/products/601'], 'the brand, its attribute, the Arabic term, the translation');
  assertEquals(db.rows('woo_sync_log').at(-1).detail.brand_attr, 'ok');
  assertFalse(JSON.stringify(db.rows('woo_sync_log').at(-1).detail).includes('Sugar'), 'no brand name in the log');
  // the attribute already says the brand: nothing written for it
  const same = setup({ seed: prodSeed, env: PUSH_ON, routes: { ...ATTRS,
    'PUT wc/v3/products/502': (c: any) => ({ body: wooProduct(502, 44, { lang: 'en', brands: [{ id: 5, name: 'Lusso' }], attributes: [brandAttr(['lusso'])], ...('attributes' in c.body ? { wrote: true } : {}) }) }) } });
  const sm = await call(same.deps, { action: 'product_save', id: 502, fields: { brands: [5] } }, { jwt: 'jwt-pedit' });
  assertEquals([sm.body.brand_attr, same.woo.calls.filter((c) => c.method === 'PUT').length], ['same', 1]);
  // the brand cleared: the attribute goes
  const off: any[] = [];
  const cleared = setup({ seed: prodSeed, env: PUSH_ON, routes: { ...ATTRS,
    'PUT wc/v3/products/502': (c: any) => { if (c.body.attributes) { off.push(c.body); return { body: { id: 502 } }; } return { body: wooProduct(502, 44, { lang: 'en', brands: [], attributes: [colorAttr, brandAttr(['Lusso'])] }) }; } } });
  assertEquals((await call(cleared.deps, { action: 'product_save', id: 502, fields: { brands: [] } }, { jwt: 'jwt-pedit' })).body.brand_attr, 'ok');
  assertEquals(off, [{ attributes: [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }] }]);
  // a site with no pa_brand attribute: the brand is saved, the answer says so
  const bare = setup({ seed: prodSeed, env: PUSH_ON, routes: { 'GET wc/v3/products/attributes': { body: [{ id: 12, slug: 'pa_color' }] },
    'PUT wc/v3/products/502': { body: wooProduct(502, 44, { lang: 'en', brands: [{ id: 5, name: 'Lusso' }], attributes: [] }) } } });
  const br = await call(bare.deps, { action: 'product_save', id: 502, fields: { brands: [5] } }, { jwt: 'jwt-pedit' });
  assertEquals([br.res.status, br.body.result, br.body.brand_attr, bare.woo.calls.filter((c) => c.method === 'PUT').length], [200, 'ok', 'no_attribute', 1]);
  // a save without the brand asks nothing about attributes
  const plainSave = setup({ seed: prodSeed, env: PUSH_ON, routes: { 'PUT wc/v3/products/502': { body: wooProduct(502, 44, { lang: 'en' }) } } });
  const ps = await call(plainSave.deps, { action: 'product_save', id: 502, fields: { status: 'draft' } }, { jwt: 'jwt-pedit' });
  assertEquals(['brand_attr' in ps.body, plainSave.woo.calls.length], [false, 1]);
});

Deno.test('products_batch with a brand («نقل لبراند تاني»): one more batch writes the pa_brand attribute of the products that took the brand, their translations read in one list and written in one batch; a product the site refused is left alone', async () => {
  const batches: any[] = [];
  const routes = { ...ATTRS,
    'POST wc/v3/products/batch': (c: any) => { batches.push(c.body);
      if (c.body.update[0].attributes) return { body: { update: c.body.update.map((u: any) => ({ id: u.id })) } };
      return { body: { update: c.body.update.map((u: any) => (u.id === 503 ? { id: 503, error: { code: 'x' } } : wooProduct(u.id, 44, { lang: 'en', brands: [{ id: 5, name: 'Lusso' }], attributes: u.id === 501 ? [colorAttr] : [brandAttr(['Old'])] }))) } }; },
    'GET wc/v3/products': (c: any) => ({ body: String(c.query.include).split(',').map((id: string) => wooProduct(Number(id), 44, { lang: 'ar', attributes: [] })) }),
    'GET wc/v3/products/attributes/13/terms': { body: [{ id: 3055, name: 'Lusso' }, { id: 3056, name: 'Lusso' }] },
  };
  const seed = { products: [...prodSeed.products, { id: 504, name: 'Tray', status: 'publish', lang: 'en', translation_ids: { ar: 604, en: 504 } }, { id: 503, name: 'Cup', status: 'publish', lang: 'en', translation_ids: { en: 503 } }] };
  const { woo, deps } = setup({ seed, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'products_batch', update: [{ id: 501, brands: [5] }, { id: 504, brands: [5] }, { id: 503, brands: [5] }] }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.counts.updated, body.failed_ids, body.brand_attr], [200, 2, [503], 'ok']);
  const lusso = { id: 13, visible: true, variation: false, options: ['Lusso'] };
  assertEquals(batches, [
    { update: [{ id: 501, brands: [{ id: 5 }] }, { id: 504, brands: [{ id: 5 }] }, { id: 503, brands: [{ id: 5 }] }] },
    { update: [{ id: 501, attributes: [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }, { ...lusso, position: 1 }] }, { id: 504, attributes: [{ ...lusso, position: 2 }] }] },
    { update: [{ id: 601, attributes: [{ ...lusso, position: 0 }] }, { id: 604, attributes: [{ ...lusso, position: 0 }] }] },
  ]);
  const list = woo.calls.find((c) => c.method === 'GET' && c.path === 'wc/v3/products')!;
  assertEquals([list.query.include, list.query.lang], ['601,604', 'all'], 'the translations in one read');
  assertFalse(woo.calls.some((c) => 'delete' in (c.body ?? {})), 'never delete');
});

// Safwat 22 Dec (docs/superpowers/plans/2026-12-22-category-delete.md decision 1): WPML copies an added category onto the translation,
// never a removed one — so after a write that set categories, each translation takes exactly the Arabic twins of its product's ones
const twinCats = [{ id: 80, name: 'Lamps', slug: 'lamps', parent_id: 15, ar_id: 81 }, { id: 15, name: 'Home', slug: 'home', parent_id: null, ar_id: 16 },
  { id: 20, name: 'Sofas', slug: 'sofas', parent_id: null, ar_id: 21 }, { id: 77, name: 'Outlet', slug: 'outlet', parent_id: null }];

Deno.test('products_batch with categories: each translation takes the Arabic twins of its product\'s new categories — read as they are now (one list), one write for the ones that differ; an Arabic term that is no twin stays; never left with no category; the mirror and the log (counts only)', async () => {
  const batches: any[] = []; const puts: any[] = [];
  const arNow: Record<string, any[]> = { 601: [{ id: 81 }, { id: 16 }, { id: 99 }], 604: [{ id: 21 }], 605: [{ id: 81 }] };
  const routes = {
    'POST wc/v3/products/batch': (c: any) => { batches.push(c.body);
      if (c.body.update[0].id >= 600) return { body: { update: c.body.update.map((u: any) => wooProduct(u.id, 44, { lang: 'ar', categories: u.categories })) } };
      return { body: { update: c.body.update.map((u: any) => wooProduct(u.id, 44, { lang: 'en', categories: u.categories, translations: { en: u.id, ar: u.id + 100 } })) } }; },
    'GET wc/v3/products': (c: any) => ({ body: String(c.query.include).split(',').map((id: string) => wooProduct(Number(id), 44, { lang: 'ar', categories: arNow[id] })) }),
    'GET wc/v3/products/601': { body: wooProduct(601, 44, { lang: 'ar', categories: arNow[601] }) },
    'PUT wc/v3/products/601': (c: any) => { puts.push(c.body); return { body: wooProduct(601, 44, { lang: 'ar', categories: c.body.categories }) }; },
  };
  const seed = { woo_categories: twinCats, products: [...prodSeed.products, { id: 504, name: 'Sofa', status: 'publish', lang: 'en', translation_ids: { ar: 604, en: 504 } }, { id: 505, name: 'Mug', status: 'publish', lang: 'en', translation_ids: { ar: 605, en: 505 } }] };
  const { db, woo, deps } = setup({ seed, routes, env: PUSH_ON });
  // 501 left «Lamps» (80) for «Home» (15) only · 504 still in «Sofas» · 505 now in «Outlet» alone (no Arabic twin)
  const { res, body } = await call(deps, { action: 'products_batch', update: [{ id: 501, categories: [15] }, { id: 504, categories: [20] }, { id: 505, categories: [77] }] }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.counts.updated, body.ar_categories], [200, 3, 'ok']);
  assertEquals(batches, [{ update: [{ id: 501, categories: [{ id: 15 }] }, { id: 504, categories: [{ id: 20 }] }, { id: 505, categories: [{ id: 77 }] }] }]);
  assertEquals(puts, [{ categories: [{ id: 99 }, { id: 16 }] }], '601 leaves «Lamps» in Arabic, keeps the term that is no twin (99); 604 is right already; 605 would be left with none — not written');
  const list = woo.calls.find((c) => c.method === 'GET' && c.path === 'wc/v3/products')!;
  assertEquals([list.query.include, list.query.lang, list.query.status], ['601,604,605', 'all', 'any'], 'the translations in one read, as they are now');
  assertEquals(db.rows('products').find((p: any) => p.id === 601).category_ids, [99, 16], 'the mirror takes the translation\'s answer');
  const log = db.rows('woo_sync_log').at(-1).detail;
  assertEquals([log.ar_categories, log.ar_fixed], ['ok', 1]);
  // every translation right already: the read, no write
  const right = setup({ seed, env: PUSH_ON, routes: { ...routes, 'GET wc/v3/products/601': { body: wooProduct(601, 44, { lang: 'ar', categories: [{ id: 16 }] }) } } });
  const rb = await call(right.deps, { action: 'products_batch', update: [{ id: 501, categories: [15] }] }, { jwt: 'jwt-pedit' });
  assertEquals([rb.body.ar_categories, right.woo.calls.filter((c) => c.method !== 'GET').length], ['same', 1]);
  // a product with no translation, or a batch without categories: nothing asked
  const lone = setup({ seed, env: PUSH_ON, routes });
  const lb = await call(lone.deps, { action: 'products_batch', update: [{ id: 502, status: 'draft' }] }, { jwt: 'jwt-pedit' });
  assertEquals(['ar_categories' in lb.body, lone.woo.calls.filter((c) => c.method === 'GET').length], [false, 0]);
  // the translation could not be written: the English categories stand, the answer says so
  const stuck = setup({ seed, env: PUSH_ON, routes: { ...routes, 'PUT wc/v3/products/601': { status: 500, body: { code: 'x' } } } });
  const sb = await call(stuck.deps, { action: 'products_batch', update: [{ id: 501, categories: [15] }] }, { jwt: 'jwt-pedit' });
  assertEquals([sb.res.status, sb.body.result, sb.body.counts.updated, sb.body.ar_categories], [200, 'ok', 1, 'failed']);
});

Deno.test('product_save with categories: the translation takes the Arabic twins of the ones just written (the translation named by the site\'s answer when the mirror has none)', async () => {
  const puts: any[] = [];
  const routes = {
    'PUT wc/v3/products/502': (c: any) => ({ body: wooProduct(502, 44, { lang: 'en', categories: c.body.categories, translations: { en: 502, ar: 602 } }) }),
    'GET wc/v3/products/602': { body: wooProduct(602, 44, { lang: 'ar', categories: [{ id: 81 }] }) },
    'PUT wc/v3/products/602': (c: any) => { puts.push(c.body); return { body: wooProduct(602, 44, { lang: 'ar', categories: c.body.categories }) }; },
  };
  const { db, deps } = setup({ seed: { woo_categories: twinCats, products: prodSeed.products }, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'product_save', id: 502, fields: { categories: [20] } }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.result, body.ar_categories], [200, 'ok', 'ok']);
  assertEquals(puts, [{ categories: [{ id: 21 }] }], '«Lamps» off the translation, «Sofas» on');
  assertEquals(db.rows('products').find((p: any) => p.id === 602).category_ids, [21]);
  assertEquals(db.rows('woo_sync_log').at(-1).detail.ar_fixed, 1);
});

Deno.test('products_trash / products_restore: DELETE with no query at all (never force) on the product and its translation; restore = draft; products.trash = F only', async () => {
  const tr = { translations: { ar: 601, en: 501 } };
  const routes = { 'DELETE wc/v3/products/501': { body: wooProduct(501, 44, { status: 'trash', ...tr }) }, 'DELETE wc/v3/products/601': { body: wooProduct(601, 44, { status: 'trash', lang: 'ar' }) },
    'DELETE wc/v3/products/502': { status: 500, body: { code: 'x' } },
    'PUT wc/v3/products/501': (c: any) => ({ body: wooProduct(501, 44, { ...c.body, ...tr }) }), 'PUT wc/v3/products/601': (c: any) => ({ body: wooProduct(601, 44, c.body) }) };
  const { db, woo, deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  assertEquals((await call(deps, { action: 'products_trash', ids: [501] }, { jwt: 'jwt-pedit' })).res.status, 401, 'products.trash N');
  const { res, body } = await call(deps, { action: 'products_trash', ids: [501, 502] }, { jwt: 'jwt-ptrash' });
  assertEquals([res.status, body.counts, body.failed_ids], [200, { done: 1, failed: 1 }, [502]]);
  const dels = woo.calls.filter((c) => c.method === 'DELETE');
  assertEquals(dels.map((c) => [c.path, c.query]), [['wc/v3/products/501', {}], ['wc/v3/products/601', {}], ['wc/v3/products/502', {}]]);
  assertEquals(db.rows('products').find((p: any) => p.id === 501).status, 'trash');
  const back = await call(deps, { action: 'products_restore', ids: [501] }, { jwt: 'jwt-ptrash' });
  assertEquals(back.body.counts, { done: 1, failed: 0 });
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body]), [['wc/v3/products/501', { status: 'draft' }], ['wc/v3/products/601', { status: 'draft' }]]);
  assertEquals(db.rows('products').find((p: any) => p.id === 501).status, 'draft');
  const { woo: w2, deps: d2 } = setup({ seed: prodSeed, routes });
  assertEquals((await call(d2, { action: 'products_trash', ids: [501] }, { jwt: 'jwt-ptrash' })).body.reason, 'push_disabled');
  assertEquals(w2.calls.length, 0);
});

// ---------------------------------------------------------------- product_duplicate (phase 12 T2, decision 9)

Deno.test('product_duplicate: products.add only; the copy posted as a draft with the source\'s data, media ids, categories, brands and attributes under a new studio SKU (the serial from the member\'s sku_serial_take); the maker before the variations; the variations under their SKUs; the Arabic translation linked; the mirror; the gate', async () => {
  const src = wooProduct(501, 44, { sku: 'IBTAR0999', type: 'variable', lang: 'en', translations: { en: 501, ar: 601 }, description: '<p>d</p>', short_description: 's', regular_price: '', sale_price: '', manage_stock: false, stock_status: 'instock',
    categories: [{ id: 20, name: 'Lamps' }], brands: [{ id: 7, name: 'Art Craft' }], tags: [], attributes: [{ id: 12, name: 'Color', position: 0, visible: true, variation: true, options: ['Beige', 'Black'] }], weight: '1', dimensions: { length: '10', width: '', height: '' } });
  const posts: any[] = []; const puts: any[] = [];
  const routes = {
    'GET wc/v3/products/501': { body: src },
    'GET wc/v3/products/501/variations': { body: [{ id: 5011, sku: 'IBTARBE0999', regular_price: '150', sale_price: '120', manage_stock: true, stock_quantity: 3, attributes: [{ id: 12, name: 'Color', option: 'Beige' }], image: { id: 2, src: 'x' } }, { id: 5012, sku: 'IBTARBK0999', regular_price: '150', sale_price: '120', manage_stock: false, stock_status: 'onbackorder', attributes: [{ id: 12, name: 'Color', option: 'Black' }] }] },
    'GET wc/v3/products/601': { body: wooProduct(601, 44, { lang: 'ar', name: 'لمبة بوهو', sku: 'IBTAR0999', description: '<p>وصف</p>', attributes: [{ id: 12, name: 'اللون', position: 0, visible: true, variation: true, options: ['بيج', 'أسود'] }], translations: { en: 501, ar: 601 } }) },
    'POST wc/v3/products': (c: any) => { posts.push(c.body); return c.body.wpml_language === 'ar' ? { body: { id: 901, lang: 'ar', translations: { en: 900, ar: 901 } } } : { body: wooProduct(900, 44, { sku: c.body.sku, type: 'variable', status: 'draft' }) }; },
    'PUT dokan/v1/products/900': (c: any) => { puts.push([900, c.body]); return { body: { id: 900, post_author: String(c.body.post_author) } }; },
    'PUT dokan/v1/products/901': (c: any) => { puts.push([901, c.body]); return { body: { id: 901, post_author: c.body.post_author } }; },
    'POST wc/v3/products/900/variations/batch': (c: any) => ({ body: { create: c.body.create.map((_: any, i: number) => ({ id: 9100 + i })) } }),
    'GET wc/v3/products/900': { body: wooProduct(900, 44, { sku: 'IBTAR1234', type: 'variable', status: 'draft', lang: 'en', translations: { en: 900, ar: 901 } }) },
    'GET wc/v3/products/901': { body: wooProduct(901, 44, { sku: 'IBTAR1234', type: 'variable', status: 'draft', lang: 'ar', translations: { en: 900, ar: 901 } }) },
  };
  const { db, woo, members, deps } = setup({ seed: prodSeed, routes, env: WP_ENV });
  assertEquals((await call(deps, { action: 'product_duplicate', id: 501 }, { jwt: 'jwt-pedit' })).res.status, 401, 'products.edit is not products.add');
  assertEquals((await call(deps, { action: 'product_duplicate', id: 501 })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'product_duplicate', id: 'x' }, { jwt: 'jwt-padd' })).body.field, 'id');
  const { res, body } = await call(deps, { action: 'product_duplicate', id: 501 }, { jwt: 'jwt-padd' });
  assertEquals([res.status, body.result, body.id, body.sku, body.variations, body.ar, body.author], [200, 'ok', 900, 'IBTAR1234', { done: 2, failed: 0 }, 901, 'ok'], JSON.stringify(body));
  // the serial came from the member's own client (the RPC checks products.add), one number
  const padd = members.filter((m) => m.jwt === 'jwt-padd').at(-1).client;
  assertEquals(padd.calls.filter((c: any) => c.op === 'rpc' && c.name === 'sku_serial_take').map((c: any) => c.args), [{ n: 1 }]);
  // the copy: a draft with the source's data and the same media, under the new SKU; nothing of its identity
  assertEquals(posts[0], { name: 'منتج 501 (نسخة)', type: 'variable', status: 'draft', description: '<p>d</p>', short_description: 's', manage_stock: false, stock_status: 'instock', weight: '1', categories: [{ id: 20 }], tags: [], images: [{ id: 1 }, { id: 2 }],
    attributes: [{ id: 12, name: 'Color', position: 0, visible: true, variation: true, options: ['Beige', 'Black'] }], lang: 'en', wpml_language: 'en', brands: [{ id: 7 }], dimensions: { length: '10' }, sku: 'IBTAR1234' });
  // the Arabic copy linked to the new product, no SKU of its own
  assertEquals(posts[1], { name: 'لمبة بوهو (نسخة)', description: '<p>وصف</p>', short_description: '', attributes: [{ id: 12, name: 'اللون', position: 0, visible: true, variation: true, options: ['بيج', 'أسود'] }], type: 'variable', status: 'draft', lang: 'ar', wpml_language: 'ar', translation_of: 900 });
  const vars = woo.calls.find((c) => c.path === 'wc/v3/products/900/variations/batch')!.body.create;
  assertEquals(vars.map((v: any) => [v.sku, v.image?.id ?? null, v.manage_stock, v.stock_quantity ?? null, v.attributes]), [['IBTARBE1234', 2, true, 3, [{ id: 12, name: 'Color', option: 'Beige' }]], ['IBTARBK1234', null, false, null, [{ id: 12, name: 'Color', option: 'Black' }]]]);
  assertEquals(puts, [[900, { post_author: 44 }], [901, { post_author: 44 }]]);
  const order = woo.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`);
  assertEquals(order, ['POST wc/v3/products', 'PUT dokan/v1/products/900', 'POST wc/v3/products/900/variations/batch', 'POST wc/v3/products', 'PUT dokan/v1/products/901'], 'the maker before the variations');
  assert(db.rows('products').some((p: any) => p.id === 900) && db.rows('products').some((p: any) => p.id === 901), 'the mirror takes both rows');
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.action, log.result, log.entity_id, log.detail.source, log.detail.sku, log.detail.variations, log.detail.ar], ['product_duplicate', 'ok', '900', 501, 'IBTAR1234', { done: 2, failed: 0 }, 901]);
  assertFalse(woo.calls.some((c) => c.method === 'DELETE'));
  // the gate
  const off = setup({ seed: prodSeed, routes });
  const sk = await call(off.deps, { action: 'product_duplicate', id: 501 }, { jwt: 'jwt-padd' });
  assertEquals([sk.body.result, sk.body.reason, off.woo.calls.length], ['skipped', 'push_disabled', 0]);
});

Deno.test('product_duplicate: the Arabic row sent → copied from its English product; an unlinked Arabic answer is trashed (never force) and said; a simple product has no variations call; a refused product is 502 with a log row', async () => {
  const posts: any[] = [];
  const routes = {
    'GET wc/v3/products/601': { body: wooProduct(601, 44, { lang: 'ar', name: 'كوباية', sku: 'MUG-1', type: 'simple', translations: { en: 501, ar: 601 } }) },
    'GET wc/v3/products/501': { body: wooProduct(501, 44, { lang: 'en', name: 'Mug', sku: 'MUG-1', type: 'simple', regular_price: '100', sale_price: '80', manage_stock: true, stock_quantity: 5, translations: { en: 501, ar: 601 } }) },
    'POST wc/v3/products': (c: any) => { posts.push(c.body); return c.body.wpml_language === 'ar' ? { body: { id: 901, lang: 'ar', translations: { ar: 901 } } } : { body: wooProduct(900, 44, { sku: c.body.sku, type: 'simple', status: 'draft' }) }; },
    'PUT dokan/v1/products/900': (c: any) => ({ body: { id: 900, post_author: String(c.body.post_author) } }),
    'DELETE wc/v3/products/901': { body: { id: 901, status: 'trash' } },
    'GET wc/v3/products/900': { body: wooProduct(900, 44, { sku: 'MUG-1-1234', type: 'simple', status: 'draft', lang: 'en' }) },
  };
  const { woo, deps } = setup({ seed: prodSeed, routes, env: WP_ENV });
  const { res, body } = await call(deps, { action: 'product_duplicate', id: 601 }, { jwt: 'jwt-padd' });
  assertEquals([res.status, body.id, body.sku, body.variations, body.ar, body.ar_code, body.author], [200, 900, 'MUG-1-1234', null, null, 'not_linked', 'ok']);
  assertEquals([posts[0].name, posts[0].sku, posts[0].regular_price, posts[0].stock_quantity, posts[1].translation_of], ['Mug (نسخة)', 'MUG-1-1234', '100', 5, 900]);
  const del = woo.calls.filter((c) => c.method === 'DELETE'); assertEquals(del.map((c) => [c.path, c.query]), [['wc/v3/products/901', {}]], 'the orphan translation to the trash, never force');
  assertFalse(woo.calls.some((c) => c.path.endsWith('/variations')));
  // a refused product
  const r2 = setup({ seed: prodSeed, routes: { 'GET wc/v3/products/501': routes['GET wc/v3/products/501'], 'POST wc/v3/products': { status: 400, body: { code: 'product_invalid_sku', message: 'x' } } }, env: WP_ENV });
  const bad = await call(r2.deps, { action: 'product_duplicate', id: 501 }, { jwt: 'jwt-padd' });
  assertEquals([bad.res.status, bad.body.result, bad.body.error], [502, 'error', 'product_invalid_sku']);
  assertEquals(r2.db.rows('woo_sync_log').at(-1).result, 'error');
});

// ---------------------------------------------------------------- states (the site's governorate names)

Deno.test('states: GET wc/v3/data/countries/EG with the WC keys → woo_states upserted on code (trimmed, last name wins), malformed items skipped, nothing deleted, logged ok', async () => {
  const seed = { woo_states: [{ code: 'EG-01', name: 'اسم قديم', updated_at: '2026-10-01T00:00:00Z' }, { code: 'EG-25', name: 'محافظة اتشالت', updated_at: '2026-10-01T00:00:00Z' }] };
  const states = [
    { code: 'EG-01', name: 'محافظة 1' }, { code: ' EG-02 ', name: ' محافظة 2 ' }, { code: 'EG-03', name: 'محافظة 3 قديمة' }, { code: 'EG-03', name: 'محافظة 3' },
    { code: '', name: 'من غير كود' }, { code: 'EG-04', name: '  ' }, { code: 5, name: 'كود رقم' }, { code: 'EG-06' }, { name: 'اسم بس' },
    { code: 'EG-07', name: { ar: 'كائن' } }, null, 'EG-08', ['EG-09', 'x'],
  ];
  const { db, woo, deps } = setup({ seed, routes: { [STATES]: country(states) } });
  assertEquals((await call(deps, { action: 'states' }, { jwt: 'jwt-ops' })).res.status, 401, 'a member who is not admin');
  assertEquals(woo.calls.length, 0);

  const { res, body } = await call(deps, { action: 'states' }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body.action, body.result], [200, 'states', 'ok']);
  assertEquals(body.counts, { states: { states: 3, skipped: 9, failed: 0 } });
  assertEquals(woo.calls.map((c) => [c.method, c.path, c.query, c.headers.authorization]), [['GET', 'wc/v3/data/countries/EG', {}, WC_AUTH]]);
  assertEquals(db.rows('woo_states').map((r: any) => [r.code, r.name, r.updated_at]), [
    ['EG-01', 'محافظة 1', NOW], ['EG-25', 'محافظة اتشالت', '2026-10-01T00:00:00Z'], ['EG-02', 'محافظة 2', NOW], ['EG-03', 'محافظة 3', NOW]]);
  assertEquals(db.writes('woo_states').map((w: any) => [w.op, w.onConflict, w.rows.map((r: any) => Object.keys(r).sort().join(','))]),
    [['upsert', 'code', ['code,name,updated_at', 'code,name,updated_at', 'code,name,updated_at']]], 'one upsert on code, these three columns only');
  assertEquals(db.rows('woo_sync_log').map((r: any) => [r.kind, r.direction, r.entity, r.action, r.result, r.detail]),
    [['manual', 'in', 'states', 'sync', 'ok', { states: 3, skipped: 9, failed: 0 }]]);
});

Deno.test('states: no endpoint on the site (404) or an answer without a states array → an error row for the part, woo_states untouched, 502', async () => {
  const replies = [undefined, { body: { code: 'EG', name: 'Egypt' } }, { body: [{ code: 'EG-01', name: 'محافظة 1' }] }, country({ 'EG-01': 'محافظة 1' }), { body: null }];
  for (const reply of replies) {
    const seed = { woo_states: [{ code: 'EG-01', name: 'محافظة 1', updated_at: '2026-10-01T00:00:00Z' }] };
    const { db, deps } = setup({ seed, routes: reply ? { [STATES]: reply } : {} });
    const { res, body } = await call(deps, { action: 'states' });
    assertEquals([res.status, body.error, body.failed], [502, 'sync_failed', ['states']], JSON.stringify(reply));
    assertEquals(db.writes('woo_states').length, 0);
    assertEquals(db.rows('woo_states').map((r: any) => [r.code, r.updated_at]), [['EG-01', '2026-10-01T00:00:00Z']]);
    const log = db.rows('woo_sync_log');
    assertEquals(log.map((r: any) => [r.kind, r.entity, r.action, r.result]), [['cron', 'states', 'sync', 'error']]);
    assert(/^WooError: GET wc\/v3\/data\/countries\/EG → HTTP (404|200)/.test(log[0].detail.error), log[0].detail.error);
  }
});

Deno.test('all: the states part failing (403) logs its error; vendors, orders and products still run and write', async () => {
  const routes = {
    [STATES]: { status: 403, text: '{"code":"woocommerce_rest_cannot_view","message":"Sorry, you cannot list resources.","data":{"status":403}}' },
    [CATS]: page([]), 'GET dokan/v1/stores': page([wooStore(44, { store_name: 'متجر 44' })]), 'GET wc/v3/products': page([wooProduct(501, 44)]), 'GET wc/v3/orders': page([single(1002, 44, '2026-10-21T09:30:00')]),
  };
  const { db, woo, deps } = setup({ routes });
  const { res, body } = await call(deps, { action: 'all' });
  assertEquals([res.status, body.error, body.failed], [502, 'sync_failed', ['states']]);
  assertEquals(woo.calls.map((c) => c.path), ALL_PATHS);
  assertEquals(Object.keys(body.counts), ['categories', 'vendors', 'orders', 'products']);
  assertEquals([db.rows('orders').map((o: any) => o.id), db.rows('products').map((p: any) => p.id), db.rows('woo_states').length], [[1002], [501], 0]);
  assertEquals(db.rows('woo_sync_log').map((r: any) => [r.entity, r.result]), [['states', 'error'], ['categories', 'ok'], ['vendors', 'ok'], ['orders', 'ok'], ['products', 'ok']]);
  assert(db.rows('woo_sync_log')[0].detail.error.includes('HTTP 403'));
});

Deno.test('states: a name refused with a data error (22xxx) → that code gets one error row, the others are written', async () => {
  const bad = (c: any) => c.table === 'woo_states' && c.op === 'upsert' && c.rows.some((r: any) => r.code === 'EG-02')
    ? { code: '22001', message: 'value too long for type character varying(10)' } : null;
  const states = [{ code: 'EG-01', name: 'محافظة 1' }, { code: 'EG-02', name: 'محافظة 2' }, { code: 'EG-03', name: 'محافظة 3' }];
  const { db, deps } = setup({ routes: { [STATES]: country(states) }, fail: bad });
  const { res, body } = await call(deps, { action: 'states' });
  assertEquals([res.status, body.result, body.counts.states], [200, 'ok', { states: 2, skipped: 0, failed: 1 }]);
  assertEquals(db.rows('woo_states').map((r: any) => r.code), ['EG-01', 'EG-03']);
  assertEquals(db.rows('woo_sync_log').map((r: any) => [r.kind, r.direction, r.entity, r.entity_id, r.action, r.result]),
    [['sync', 'in', 'woo_states', 'EG-02', 'upsert', 'error'], ['cron', 'in', 'states', null, 'sync', 'ok']]);
});

// ---------------------------------------------------------------- push_status

Deno.test('push_status without WOO_PUSH_ENABLED = 1 (the default; also "true", "0", "yes", "") → skipped/push_disabled, no Woo call', async () => {
  for (const value of [undefined, 'true', '0', 'yes', '', '11']) {
    const env: Record<string, string> = value === undefined ? {} : { WOO_PUSH_ENABLED: value };
    const { db, woo, deps } = setup({ seed: pushSeed, env });
    const { res, body } = await call(deps, { action: 'push_status', order_id: 1001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
    assertEquals([res.status, body], [200, { action: 'push_status', result: 'skipped', reason: 'push_disabled', counts: { pushed: 0 } }], `WOO_PUSH_ENABLED=${value}`);
    assertEquals(woo.calls.length, 0);
    assertEquals(db.writes('orders').length, 0);
    assertFalse(db.calls.some((c: any) => c.table === 'status_map'), 'nothing is prepared for a push that will not happen');
    const log = db.rows('woo_sync_log');
    assertEquals(log.map((r: any) => [r.kind, r.direction, r.entity, r.entity_id, r.result, r.detail]), [['push', 'out', 'order', '1001', 'skipped', { status: 'جاهز للشحن', reason: 'push_disabled' }]]);
  }
});

Deno.test('push_status with WOO_PUSH_ENABLED = "1" (trimmed) pushes; the stale check still comes first', async () => {
  const routes = {
    'GET wc/v3/orders/1001': { body: { id: 1001, status: 'processing', date_modified_gmt: '2026-10-20T11:00:00' } },
    'PUT wc/v3/orders/1001': { body: { id: 1001, status: 'ready-shipping', date_modified_gmt: '2026-10-25T12:00:01' } },
  };
  const { db, woo, deps } = setup({ seed: pushSeed, routes, env: { WOO_PUSH_ENABLED: ' 1 ' } });
  const { body } = await call(deps, { action: 'push_status', order_id: 1001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals([body.result, body.counts], ['ok', { pushed: 1 }]);
  assertEquals(woo.calls.map((c) => c.method), ['GET', 'PUT']);
  const stale = await call(deps, { action: 'push_status', order_id: 1001, status: 'مكتمل' }, { jwt: 'jwt-ops' });
  assertEquals([stale.body.result, stale.body.reason], ['skipped', 'stale']);
  assertEquals(db.row('orders', 1001).woo_status, 'ready-shipping');
});

Deno.test('push_status by a member with orders.status = F → PUT wc/v3/orders/{id} {status}; woo_status / woo_updated_at updated; push logged ok', async () => {
  const routes = {
    'GET wc/v3/orders/1001': { body: { id: 1001, status: 'processing', date_modified_gmt: '2026-10-20T11:00:00' } },
    'PUT wc/v3/orders/1001': (c: any) => ({ body: { id: 1001, status: c.body.status, date_modified_gmt: '2026-10-25T12:00:01' } }),
  };
  const { db, woo, deps } = setup({ seed: pushSeed, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_status', order_id: 1001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals(body, { action: 'push_status', result: 'ok', conflict: false, counts: { pushed: 1 } });
  const put = woo.calls.find((c) => c.method === 'PUT')!;
  assertEquals([put.path, put.body, put.headers.authorization, put.headers['content-type']], ['wc/v3/orders/1001', { status: 'ready-shipping' }, WC_AUTH, 'application/json']);
  const o = db.row('orders', 1001);
  assertEquals([o.woo_status, o.woo_updated_at, o.status], ['ready-shipping', '2026-10-25T12:00:01Z', 'جاهز للشحن']);
  assertEquals(Object.keys(db.writes('orders')[0].patch).sort(), ['woo_status', 'woo_updated_at']);
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.kind, log.direction, log.entity, log.entity_id, log.result], ['push', 'out', 'order', '1001', 'ok']);
});

Deno.test('push_status «فشل» (0009: failed / from_woo) → skipped no_woo_status, no Woo call (never pushed to the site)', async () => {
  const routes = {
    'GET wc/v3/orders/1001': { body: { id: 1001, status: 'processing', date_modified_gmt: '2026-10-20T11:00:00' } },
    'PUT wc/v3/orders/1001': (c: any) => ({ body: { id: 1001, status: c.body.status, date_modified_gmt: '2026-10-25T12:00:01' } }),
  };
  const { db, woo, deps } = setup({ seed: { orders: [{ ...pushSeed.orders[0], status: 'فشل' }] }, routes, env: PUSH_ON });
  const { body } = await call(deps, { action: 'push_status', order_id: 1001, status: 'فشل' }, { jwt: 'jwt-ops' });
  assertEquals([body.result, body.reason, body.counts], ['skipped', 'no_woo_status', { pushed: 0 }]);
  assertEquals(woo.calls.length, 0);
  assertEquals([db.row('orders', 1001).status, db.row('orders', 1001).woo_status], ['فشل', pushSeed.orders[0].woo_status]);
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.kind, log.direction, log.result, log.detail.reason], ['push', 'out', 'skipped', 'no_woo_status']);
});

Deno.test('push_status for a status with no Woo slug (a from_system row; none today) → skipped, no Woo call', async () => {
  const teamOnly = { id: 10, system_status: 'حالة داخلية', woo_status: null, direction: 'from_system', sort: 11 };
  const { db, woo, deps } = setup({ seed: { status_map: [...STATUS_MAP, teamOnly], orders: [{ ...pushSeed.orders[0], status: teamOnly.system_status }] }, env: PUSH_ON });
  const { body } = await call(deps, { action: 'push_status', order_id: 1001, status: teamOnly.system_status }, { jwt: 'jwt-ops' });
  assertEquals([body.action, body.result, body.reason], ['push_status', 'skipped', 'no_woo_status']);
  assertEquals(woo.calls.length, 0);
  assertEquals(db.writes('orders').length, 0);
  assertEquals(db.rows('woo_sync_log')[0].result, 'skipped');
});

Deno.test('push_status with a status that is not the stored one (a stale page) → skipped/stale, no Woo call', async () => {
  const { db, woo, deps } = setup({ seed: pushSeed });
  const { res, body } = await call(deps, { action: 'push_status', order_id: 1001, status: 'مكتمل' }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body.result, body.reason], [200, 'skipped', 'stale']);
  assertEquals(woo.calls.length, 0);
  assertEquals(db.writes('orders').length, 0);
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.kind, log.result, log.detail], ['push', 'skipped', { status: 'مكتمل', reason: 'stale', current: 'جاهز للشحن' }]);
});

Deno.test('push_status when WooCommerce changed the status since our last sync → still pushed (system wins), conflict logged', async () => {
  const routes = {
    'GET wc/v3/orders/1001': { body: { id: 1001, status: 'on-hold', date_modified_gmt: '2026-10-22T00:00:00' } },
    'PUT wc/v3/orders/1001': { body: { id: 1001, status: 'ready-shipping', date_modified_gmt: '2026-10-25T12:00:01' } },
  };
  const { db, woo, deps } = setup({ seed: pushSeed, routes, env: PUSH_ON });
  const { body } = await call(deps, { action: 'push_status', order_id: 1001, status: 'جاهز للشحن' }, { secret: SYNC_SECRET });
  assertEquals([body.result, body.conflict], ['ok', true]);
  assertEquals(woo.calls.map((c) => c.method), ['GET', 'PUT']);
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.result, log.detail.woo_before, log.detail.woo_status], ['conflict', 'on-hold', 'ready-shipping']);
  assertEquals(db.row('orders', 1001).woo_status, 'ready-shipping');
});

Deno.test('push_status for an unknown order → 404; with a bad body → 400; no Woo call', async () => {
  const { woo, deps } = setup({ seed: pushSeed });
  assertEquals((await call(deps, { action: 'push_status', order_id: 4242, status: 'مكتمل' })).res.status, 404);
  assertEquals((await call(deps, { action: 'push_status', order_id: 'x', status: 'مكتمل' })).res.status, 400);
  assertEquals((await call(deps, { action: 'push_status', order_id: 1001 })).res.status, 400);
  assertEquals(woo.calls.length, 0);
});

// the owner 11 Nov («زي الـ automation»): Dokan recreates the sub-orders of a multi-vendor parent updated through the API (PR #3454)
const multiSeed = () => {
  const b = subSeed();
  return { ...b, orders: b.orders.map((o: any) => (o.id === 3001 ? { ...o, status: 'جاهز للشحن' } : o)),
    sub_orders: [...b.sub_orders.map((s: any) => (s.id === 11 || s.id === 12 ? { ...s, woo_status: 'processing' } : s)),
      { id: 14, order_id: 3001, vendor_id: null, woo_order_id: 3009, woo_status: 'processing' }, // left behind by an earlier re-split: no live line points to it
      { id: 15, order_id: 3001, vendor_id: null, woo_order_id: 3010, woo_status: 'trash' }] };
};
Deno.test('push_status on an order with Dokan sub-orders → PUT {status} on each current sub-order, never the parent; sub_orders.woo_status from the answers; orders.woo_status untouched', async () => {
  const puts: any[] = [];
  const answer = (id: number) => (c: any) => { puts.push([id, c.body]); return { body: { id, status: c.body.status } }; };
  const { db, woo, deps } = setup({ seed: multiSeed(), routes: { 'PUT wc/v3/orders/3002': answer(3002), 'PUT wc/v3/orders/3003': answer(3003) }, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_status', order_id: 3001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals(body, { action: 'push_status', result: 'ok', conflict: false, subs: [3002, 3003], woo_status: 'ready-shipping', counts: { pushed: 2 } });
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['PUT', 'wc/v3/orders/3002'], ['PUT', 'wc/v3/orders/3003']], 'never the parent 3001, nor the stale 3009, nor the trashed 3010');
  assertEquals(puts, [[3002, { status: 'ready-shipping' }], [3003, { status: 'ready-shipping' }]]);
  const subs = new Map(db.rows('sub_orders').map((s: any) => [s.woo_order_id, s.woo_status]));
  assertEquals([subs.get(3002), subs.get(3003), subs.get(3009), subs.get(3010)], ['ready-shipping', 'ready-shipping', 'processing', 'trash']);
  assertEquals(db.row('orders', 3001).woo_status, 'processing', 'the site\'s parent was not written');
  assertEquals(db.writes('orders').length, 0);
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.entity_id, log.result, log.detail], ['3001', 'ok', { status: 'جاهز للشحن', woo_status: 'ready-shipping', subs: [3002, 3003] }]);
});

Deno.test('push_status on sub-orders: a refusal → 502 after the rest (counted, logged); a sub-order gone from the site (404) is no failure; no live line → every sub-order row', async () => {
  const routes = { 'PUT wc/v3/orders/3002': { status: 500, body: { code: 'x' } }, 'PUT wc/v3/orders/3003': (c: any) => ({ body: { id: 3003, status: c.body.status } }) };
  const { db, woo, deps } = setup({ seed: multiSeed(), routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_status', order_id: 3001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body], [502, { error: 'woo_error', subs: [3003], failed: [3002] }]);
  assertEquals(woo.calls.map((c) => c.path), ['wc/v3/orders/3002', 'wc/v3/orders/3003']);
  assertEquals(db.rows('sub_orders').find((s: any) => s.woo_order_id === 3003).woo_status, 'ready-shipping');
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.result, log.detail.subs, log.detail.failed], ['error', [3003], [3002]]);
  // 404 = gone; and the lines point to no sub-order → every row of the order that is not trashed
  const loose = { ...multiSeed(), order_items: multiSeed().order_items.map((i: any) => ({ ...i, sub_order_id: i.order_id === 3001 ? null : i.sub_order_id })) };
  const g = setup({ seed: loose, routes: { 'PUT wc/v3/orders/3002': { status: 404, body: { code: 'woocommerce_rest_shop_order_invalid_id' } }, 'PUT wc/v3/orders/3003': (c: any) => ({ body: { id: 3003, status: c.body.status } }), 'PUT wc/v3/orders/3009': (c: any) => ({ body: { id: 3009, status: c.body.status } }) }, env: PUSH_ON });
  const r = await call(g.deps, { action: 'push_status', order_id: 3001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body.subs], [200, [3003, 3009]]);
  assertEquals(g.woo.calls.map((c) => c.path), ['wc/v3/orders/3002', 'wc/v3/orders/3003', 'wc/v3/orders/3009']);
  assertEquals(g.db.rows('woo_sync_log')[0].detail.gone, 1);
});

// Seen live 14–15 Nov (order 182236): WooCommerce answers an update of an order it cannot load with 400
// woocommerce_rest_shop_order_invalid_id («ID is invalid.») — not 404. Dokan had deleted those sub-orders in a re-split, and every
// status change of the order answered 502 to the member.
const INVALID_ID = { status: 400, body: { code: 'woocommerce_rest_shop_order_invalid_id', message: 'ID is invalid.', data: { status: 400 } } };
Deno.test('push_status on sub-orders: a sub-order Dokan deleted (PUT → 400 «ID is invalid.») is gone, not a failure — the rest move and the answer is ok; any other 400 is still a refusal', async () => {
  const ok = (id: number) => (c: any) => ({ body: { id, status: c.body.status } });
  const { db, woo, deps } = setup({ seed: multiSeed(), routes: { 'PUT wc/v3/orders/3002': INVALID_ID, 'PUT wc/v3/orders/3003': ok(3003) }, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_status', order_id: 3001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body], [200, { action: 'push_status', result: 'ok', conflict: false, subs: [3003], woo_status: 'ready-shipping', counts: { pushed: 1 } }]);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['PUT', 'wc/v3/orders/3002'], ['PUT', 'wc/v3/orders/3003']], 'the parent 3001 is never written');
  const subs = new Map(db.rows('sub_orders').map((s: any) => [s.woo_order_id, s.woo_status]));
  assertEquals([subs.get(3002), subs.get(3003)], ['processing', 'ready-shipping'], 'the gone one keeps the last status we knew');
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.result, log.detail], ['ok', { status: 'جاهز للشحن', woo_status: 'ready-shipping', subs: [3003], gone: 1 }]);
  // every sub-order of the order gone: nothing to write, still no failure
  const all = setup({ seed: multiSeed(), routes: { 'PUT wc/v3/orders/3002': INVALID_ID, 'PUT wc/v3/orders/3003': INVALID_ID }, env: PUSH_ON });
  const a = await call(all.deps, { action: 'push_status', order_id: 3001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals([a.res.status, a.body.result, a.body.subs, all.db.rows('woo_sync_log')[0].detail.gone], [200, 'ok', [], 2]);
  // a 400 that is not «the order does not exist» stays a refusal
  const bad = setup({ seed: multiSeed(), routes: { 'PUT wc/v3/orders/3002': { status: 400, body: { code: 'rest_invalid_param', message: 'Invalid parameter(s): status' } }, 'PUT wc/v3/orders/3003': ok(3003) }, env: PUSH_ON });
  const b = await call(bad.deps, { action: 'push_status', order_id: 3001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals([b.res.status, b.body], [502, { error: 'woo_error', subs: [3003], failed: [3002] }]);
});

// Safwat 29 Dec («الرصيد بتاع المبتكر في صفحة الحسابات مش مطابق لرصيد بوابة المبتكر» — IB-184421 made «مكتمل» from the system): a
// push that moves a maker's Dokan balance reads that balance at once, so the accounts page (dokan_balances) shows what the portal
// reads live — not the hourly round's older number.
const STATS = (balance: number) => ({ body: { others: { balance }, revenue: { earning: 62040.4, sales: 1000, orders: 16 } } });
const oneMaker = (status: string, woo: string) => ({ orders: [{ ...pushSeed.orders[0], status, woo_status: woo }],
  order_items: [{ id: 10011, order_id: 1001, sub_order_id: null, vendor_id: vendorId(44), name: 'a', qty: 1, total: 7365, removed: false }],
  dokan_balances: [{ vendor_id: vendorId(44), woo_vendor_id: 44, balance: 0.4, synced_at: '2026-10-25T11:07:00.000Z' }] });
const wooPut = (id: number) => (c: any) => ({ body: { id, status: c.body.status, date_modified_gmt: '2026-10-25T12:00:01' } });
const wooPaths = (woo: any) => woo.calls.map((c: any) => `${c.method} ${c.path}`);

Deno.test('movesBalance: onto or off a status Dokan counts in the balance; the same status, or two it does not count, is no move', () => {
  for (const [from, to] of [['processing', 'completed'], ['completed', 'processing'], [null, 'refunded'], ['on-hold', 'cancelled'], ['completed', 'failed']]) assert(movesBalance(from, to), `${from} → ${to}`);
  for (const [from, to] of [['processing', 'ready-shipping'], ['completed', 'completed'], [null, 'processing'], [undefined, undefined]]) assertFalse(movesBalance(from, to), `${from} → ${to}`);
});

Deno.test('push_status «مكتمل» on one maker\'s order → his Dokan balance is read right after the push (dokan_balances), not left for the hourly round', async () => {
  const routes = { 'GET wc/v3/orders/1001': { body: { id: 1001, status: 'processing', date_modified_gmt: '2026-10-20T11:00:00' } }, 'PUT wc/v3/orders/1001': wooPut(1001), 'GET dokan/v1/stores/44/stats': STATS(5155.4) };
  const { db, woo, deps } = setup({ seed: oneMaker('مكتمل', 'processing'), routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_status', order_id: 1001, status: 'مكتمل' }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body], [200, { action: 'push_status', result: 'ok', conflict: false, counts: { pushed: 1 } }]);
  assertEquals(wooPaths(woo), ['GET wc/v3/orders/1001', 'PUT wc/v3/orders/1001', 'GET dokan/v1/stores/44/stats']);
  const b = db.rows('dokan_balances').find((r: any) => r.vendor_id === vendorId(44));
  assertEquals([Number(b.balance), b.synced_at], [5155.4, NOW]);
});

Deno.test('push_status: two statuses Dokan does not count read no balance; leaving «completed» reads it (the balance goes down)', async () => {
  const quiet = setup({ seed: oneMaker('جاهز للشحن', 'processing'), routes: { 'GET wc/v3/orders/1001': { body: { id: 1001, status: 'processing' } }, 'PUT wc/v3/orders/1001': wooPut(1001), 'GET dokan/v1/stores/44/stats': STATS(1) }, env: PUSH_ON });
  await call(quiet.deps, { action: 'push_status', order_id: 1001, status: 'جاهز للشحن' }, { jwt: 'jwt-ops' });
  assertEquals(wooPaths(quiet.woo), ['GET wc/v3/orders/1001', 'PUT wc/v3/orders/1001']);
  assertEquals(Number(quiet.db.rows('dokan_balances')[0].balance), 0.4);
  // our row still says processing, the site says completed (the GET before the push): the site's own status is what Dokan counted
  const back = setup({ seed: oneMaker('جاري التنفيذ', 'processing'), routes: { 'GET wc/v3/orders/1001': { body: { id: 1001, status: 'completed' } }, 'PUT wc/v3/orders/1001': wooPut(1001), 'GET dokan/v1/stores/44/stats': STATS(0.4) }, env: PUSH_ON });
  await call(back.deps, { action: 'push_status', order_id: 1001, status: 'جاري التنفيذ' }, { jwt: 'jwt-ops' });
  assertEquals(wooPaths(back.woo), ['GET wc/v3/orders/1001', 'PUT wc/v3/orders/1001', 'GET dokan/v1/stores/44/stats']);
});

Deno.test('push_status «مكتمل»: Dokan not answering the balance read never fails the push — logged, the last balance kept', async () => {
  const routes = { 'GET wc/v3/orders/1001': { body: { id: 1001, status: 'processing' } }, 'PUT wc/v3/orders/1001': wooPut(1001), 'GET dokan/v1/stores/44/stats': { status: 500, body: { code: 'x' } } };
  const { db, deps } = setup({ seed: oneMaker('مكتمل', 'processing'), routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_status', order_id: 1001, status: 'مكتمل' }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body.result], [200, 'ok']);
  assertEquals(Number(db.rows('dokan_balances')[0].balance), 0.4);
  assertEquals(db.row('orders', 1001).woo_status, 'completed', 'the push itself went through');
  const log = db.rows('woo_sync_log').find((r: any) => r.entity === 'dokan_balances');
  assertEquals([log.action, log.result, log.entity_id], ['stats', 'error', '44']);
});

Deno.test('push_status «مكتمل» on an order of several makers → the maker of each sub-order that moved is read once; a refused sub-order\'s maker is not', async () => {
  const m = multiSeed();
  const seed = { ...m, orders: m.orders.map((o: any) => (o.id === 3001 ? { ...o, status: 'مكتمل' } : o)) };
  const routes = { 'PUT wc/v3/orders/3002': wooPut(3002), 'PUT wc/v3/orders/3003': { status: 500, body: { code: 'x' } }, 'GET dokan/v1/stores/44/stats': STATS(100), 'GET dokan/v1/stores/2376/stats': STATS(200) };
  const { db, woo, deps } = setup({ seed, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_status', order_id: 3001, status: 'مكتمل' }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body], [502, { error: 'woo_error', subs: [3002], failed: [3003] }]);
  assertEquals(wooPaths(woo), ['PUT wc/v3/orders/3002', 'PUT wc/v3/orders/3003', 'GET dokan/v1/stores/44/stats']);
  const bal = new Map(db.rows('dokan_balances').map((r: any) => [r.vendor_id, Number(r.balance)]));
  assertEquals([bal.get(vendorId(44)), bal.has(vendorId(2376))], [100, false]);
});

Deno.test('suborder_status «completed» → the sub-order\'s maker is read right after; «ready-shipping» reads nothing', async () => {
  const l = lineSeed();
  const seed = { ...l, status_map: [...l.status_map, { system_status: 'مكتمل', woo_status: 'completed', direction: 'both', sort: 7 }] };
  const routes = { 'PUT wc/v3/orders/3002': wooPut(3002), 'GET dokan/v1/stores/44/stats': STATS(321.5) };
  const { db, woo, deps } = setup({ seed, routes, env: PUSH_ON });
  const r = await call(deps, { action: 'suborder_status', order_id: 3001, sub_id: 3002, status: 'completed' }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body.status], [200, 'completed']);
  assertEquals(wooPaths(woo), ['PUT wc/v3/orders/3002', 'GET dokan/v1/stores/44/stats']);
  assertEquals(Number(db.rows('dokan_balances').find((x: any) => x.vendor_id === vendorId(44)).balance), 321.5);
  const q = setup({ seed, routes, env: PUSH_ON });
  await call(q.deps, { action: 'suborder_status', order_id: 3001, sub_id: 3002, status: 'ready-shipping' }, { jwt: 'jwt-ops' });
  assertEquals(wooPaths(q.woo), ['PUT wc/v3/orders/3002']);
});

// ---------------------------------------------------------------- register_webhooks

Deno.test('register_webhooks creates ours next to the n8n ones, re-activates ours, never touches a foreign webhook', async () => {
  const list = [
    { id: 66, name: 'Send Order - Air table', topic: 'order.created', status: 'active', delivery_url: 'https://x.app.n8n.cloud/webhook/abc' },
    { id: 75, name: 'n8n', topic: 'order.updated', status: 'disabled', delivery_url: 'https://x.app.n8n.cloud/webhook/def' },
    { id: 80, name: 'ibtekr-ops:order.updated', topic: 'order.updated', status: 'active', delivery_url: 'https://elsewhere.test/hook' },
    { id: 81, name: 'ibtekr-ops:order.created', topic: 'order.created', status: 'disabled', delivery_url: OURS },
    { id: '1/../2', name: 'ibtekr-ops:product.created', topic: 'product.created', status: 'disabled', delivery_url: OURS },
  ];
  let next = 100;
  const routes = {
    'GET wc/v3/webhooks': page(list),
    'POST wc/v3/webhooks': (c: any) => ({ status: 201, body: { id: next++, name: c.body.name, topic: c.body.topic, status: c.body.status, delivery_url: c.body.delivery_url, secret: c.body.secret } }),
    'PUT wc/v3/webhooks/81': (c: any) => ({ body: { ...list[3], status: c.body.status } }),
  };
  const { woo, deps } = setup({ routes });
  const { res, body } = await call(deps, { action: 'register_webhooks', delivery_url: OURS }, { jwt: 'jwt-admin' });
  assertEquals(res.status, 200);

  const writes = woo.calls.filter((c) => c.method !== 'GET');
  assertEquals(writes.map((c) => `${c.method} ${c.path}`), ['PUT wc/v3/webhooks/81', 'POST wc/v3/webhooks', 'POST wc/v3/webhooks', 'POST wc/v3/webhooks', 'POST wc/v3/webhooks', 'POST wc/v3/webhooks']);
  assertEquals(writes[0].body, { status: 'active', secret: ENV.WOO_WEBHOOK_SECRET });
  assertEquals(writes.slice(1).map((c) => c.body), ['order.updated', 'order.deleted', 'order.restored', 'product.created', 'product.updated'].map((topic) =>
    ({ name: `ibtekr-ops:${topic}`, topic, delivery_url: OURS, secret: ENV.WOO_WEBHOOK_SECRET, status: 'active' })));
  assert(woo.calls.every((c) => c.headers.authorization === WC_AUTH));
  assertFalse(woo.calls.some((c) => /\/(66|75|80)$/.test(c.path)), 'foreign webhooks untouched');
  assert(writes.every((c) => /^wc\/v3\/webhooks(\/\d+)?$/.test(c.path)), 'a webhook id that is not an integer is never put in a path');

  assertEquals(body.counts, { created: 5, updated: 1, unchanged: 0 });
  assertEquals(body.webhooks.map((h: any) => [h.id, h.topic, h.status]), [[81, 'order.created', 'active'], [100, 'order.updated', 'active'], [101, 'order.deleted', 'active'], [102, 'order.restored', 'active'], [103, 'product.created', 'active'], [104, 'product.updated', 'active']]);
  assertFalse(JSON.stringify(body).includes(ENV.WOO_WEBHOOK_SECRET), 'the secret is never returned');
});

Deno.test('register_webhooks refuses a delivery_url that is not our woo-webhook function', async () => {
  const { woo, deps } = setup();
  const { res, body } = await call(deps, { action: 'register_webhooks', delivery_url: 'https://evil.test/hook' }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body], [400, { error: 'delivery_url_mismatch' }]);
  assertEquals(woo.calls.length, 0);
});

// ---------------------------------------------------------------- store sync (phase 3.3, decisions 3 / 4 a)

// A full-payload store and a vendors row that match it, with the snapshot of a previous run (every value made up).
// the digest of wooStoreFull's payment.bank (phase 3.5): a snapshot that already knows the site's bank
const SITE_BANK = { ac_name: 'x', ac_number: '1', ac_type: '', bank_name: '', bank_addr: '', iban: 'EG00TEST', swift: '', routing_number: '' };
const BANK_KEY = await bankDigest(SITE_BANK);
const SNAP44 = { name: 'Store 44', phone: '01000000000', email: 'store@example.test', contact_name: 'Maker Owner 44', status: 'active', bank: BANK_KEY,
  address_parts: { street_1: 'شارع 44', street_2: '', city: 'القاهرة', state: 'EG-01', zip: '', country: 'EG' },
  social: { fb: 'https://fb.test/44', instagram: '', twitter: '', youtube: '', linkedin: '', pinterest: '', threads: '', flickr: '' },
  rate: { rate: 30, flat: null }, category_rates: [] };
const synced44 = (extra: any = {}) => vendorRow(44, { ...SNAP44, rate: undefined, category_rates: undefined, woo_snapshot: SNAP44, address: 'شارع 44، القاهرة، EG-01', ...extra });
const rate44 = (rate: number, since = '2026-10-01', extra: any = {}) => ({ vendor_id: vendorId(44), rate, since, set_by: 'x', ...extra });
const activity = (db: any) => db.rows('activity_log').map((r: any) => [r.action, r.entity_id, r.new_value]);
const conflictRows = (db: any) => db.rows('woo_sync_log').filter((r: any) => r.result === 'conflict').map((r: any) => [r.entity, r.entity_id, r.detail.fields, r.detail.first_run]);

Deno.test('store sync — the four cases of decision 3: site only → written here + vendor.sync; system only (not pending) → left alone; both → the site wins + conflict rows; same → nothing', async () => {
  // site only: phone; system only (not pending): contact_name; both: name; same: the rest
  const seed = { vendors: [synced44({ name: 'اسم الفريق', contact_name: 'صاحب من الفريق' })], vendor_rates: [rate44(30)] };
  const store = wooStoreFull(44, { store_name: 'Site 44', phone: '01000000011' });
  const { db, woo, deps } = setup({ seed, routes: { 'GET dokan/v1/stores': page([store]) }, env: PUSH_ON });
  const { body } = await call(deps, { action: 'vendors' });
  assertEquals(body.counts.vendors, { vendors: 1, from_site: 1, conflicts: 1, pushed: 0, push_failed: 0, push_refused: 0, push_held: 0, removed: 0, back: 0, pages: 1, done: true });
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.name, v.phone, v.contact_name, v.status, v.push_pending], ['Site 44', '01000000011', 'صاحب من الفريق', 'active', null]);
  assertEquals([v.woo_snapshot.name, v.woo_snapshot.phone, v.woo_snapshot.contact_name], ['Site 44', '01000000011', 'Maker Owner 44'], 'the snapshot is the site as of this run');
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').length, 0, 'a system-only change that is not pending is never pushed by the sync');
  assertEquals(activity(db), [['vendor.sync', vendorId(44), 'name, phone'], ['vendor.sync.conflict', vendorId(44), 'name']]);
  assertEquals(conflictRows(db), [['vendor', '44', ['name'], false]]);
  assertEquals(db.rows('vendor_rates').length, 1, 'the rate is the same on both sides: no new row');
  const text = writtenText(db) + JSON.stringify(db.rows('activity_log'));
  assertFalse(text.includes('01000000011') || text.includes('اسم الفريق') || text.includes('Site 44'), 'the logs carry field names, never a value');
});

Deno.test('store sync — pending push: a system-only field in push_pending is PUT to the site in the same run (those fields only, from the row), the snapshot takes the answer and push_pending is cleared; a 4xx keeps it pending with an error row', async () => {
  const seed = { vendors: [synced44({ phone: '01000000022', contact_name: 'Maker Owner 44 Jr', push_pending: ['phone', 'contact_name', 'name'] })], vendor_rates: [rate44(30)] };
  const store = wooStoreFull(44);
  const routes = { 'GET dokan/v1/stores': page([store]), 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, phone: c.body.phone, first_name: c.body.first_name, last_name: c.body.last_name } }) };
  const { db, woo, deps } = setup({ seed, routes, env: PUSH_ON });
  const { body } = await call(deps, { action: 'vendors' });
  assertEquals([body.counts.vendors.pushed, body.counts.vendors.from_site], [1, 0]);
  const put = woo.calls.find((c) => c.method === 'PUT')!;
  assertEquals([put.path, put.body, 'authorization' in put.headers], ['dokan/v1/stores/44', { phone: '01000000022', first_name: 'Maker', last_name: 'Owner 44 Jr' }, false], 'the pending fields only; name is not pending-and-changed, so it is not sent');
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.phone, v.contact_name, v.push_pending, v.woo_snapshot.phone, v.woo_snapshot.contact_name], ['01000000022', 'Maker Owner 44 Jr', null, '01000000022', 'Maker Owner 44 Jr']);
  const out = db.rows('woo_sync_log').find((r: any) => r.direction === 'out')!;
  assertEquals([out.kind, out.entity, out.entity_id, out.result, out.detail.fields, out.detail.accepted, out.detail.refused], ['push', 'vendor', '44', 'ok', ['phone', 'contact_name'], ['phone', 'contact_name'], []]);
  assertEquals(activity(db), [], 'a push is not a site-side change');
  // the same with the site down (500) → pending stays, an error row without the phone, the run goes on
  const w2 = setup({ seed, routes: { 'GET dokan/v1/stores': page([store]), 'PUT dokan/v1/stores/44': { status: 500, text: `{"code":"internal_server_error","message":"boom ${PHONE}"}` } }, env: PUSH_ON });
  const r2 = await call(w2.deps, { action: 'vendors' });
  assertEquals([r2.res.status, r2.body.counts.vendors.push_failed, r2.body.counts.vendors.push_refused, r2.body.counts.vendors.pushed], [200, 1, 0, 0]);
  const v2 = w2.db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v2.push_pending, v2.woo_snapshot.phone], [['phone', 'contact_name'], '01000000000'], 'still pending (name dropped: not a change); the snapshot keeps the site\'s value');
  const err = w2.db.rows('woo_sync_log').find((r: any) => r.result === 'error')!;
  assertEquals([err.direction, err.entity, err.detail.fields], ['out', 'vendor', ['phone', 'contact_name']]);
  assertFalse(writtenText(w2.db).includes(PHONE));
  assertEquals(activity(w2.db), []);
  // the site refusing the values (400 — review I-3): the fields leave push_pending, one skipped/refused row (not error), one activity row
  // with the names only; a second run sends nothing
  const w3 = setup({ seed, routes: { 'GET dokan/v1/stores': page([store]), 'PUT dokan/v1/stores/44': { status: 400, text: `{"code":"rest_invalid_param","message":"bad ${PHONE}"}` } }, env: PUSH_ON });
  const r3 = await call(w3.deps, { action: 'vendors' });
  assertEquals([r3.res.status, r3.body.counts.vendors.push_failed, r3.body.counts.vendors.push_refused, r3.body.counts.vendors.pushed], [200, 0, 1, 0]);
  const v3 = w3.db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v3.push_pending, v3.woo_snapshot.phone, v3.phone], [null, '01000000000', '01000000022'], 'nothing pending any more; the snapshot and our row are untouched');
  const ref = w3.db.rows('woo_sync_log').find((r: any) => r.direction === 'out')!;
  assertEquals([ref.result, ref.detail.reason, ref.detail.fields, ref.detail.error.includes('HTTP 400')], ['skipped', 'refused', ['phone', 'contact_name'], true]);
  assertEquals(w3.db.rows('woo_sync_log').filter((r: any) => r.result === 'error').length, 0);
  assertEquals(activity(w3.db), [['vendor.sync.refused', vendorId(44), 'phone, contact_name']]);
  assertFalse(writtenText(w3.db).includes(PHONE));
  w3.woo.calls.length = 0;
  await call(w3.deps, { action: 'vendors' });
  assertEquals(w3.woo.calls.filter((c) => c.method === 'PUT').length, 0, 'not retried');
});
Deno.test('store sync — a future-dated rate (review I-2) is held: pending `rate` is not pushed while the newest row is after today, stays pending, and goes on its day with that row\'s figure', async () => {
  const store = wooStoreFull(44);
  const routes = { 'GET dokan/v1/stores': page([store]), 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, ...c.body } }) };
  const seed = { vendors: [synced44({ push_pending: ['rate'] })], vendor_rates: [rate44(30), rate44(50, '2026-10-26')] };
  const { db, woo, deps } = setup({ seed, routes, env: PUSH_ON });
  const { body } = await call(deps, { action: 'vendors' });
  assertEquals([body.counts.vendors.pushed, body.counts.vendors.push_held, woo.calls.filter((c) => c.method === 'PUT').length], [0, 1, 0]);
  assertEquals(db.row('vendors', 44, 'woo_vendor_id').push_pending, ['rate'], 'kept for its day');
  // Cairo's calendar: 22:30 UTC on the 25th is already the 26th in Cairo → the row applies, the push goes
  const late = { ...deps, now: () => '2026-10-25T22:30:00.000Z' };
  const r2 = await call(late, { action: 'vendors' });
  const put = woo.calls.find((c) => c.method === 'PUT')!;
  assertEquals([r2.body.counts.vendors.pushed, r2.body.counts.vendors.push_held, put.body], [1, 0, { admin_commission_type: 'fixed', admin_commission: '50' }]);
  assertEquals([db.row('vendors', 44, 'woo_vendor_id').push_pending, db.row('vendors', 44, 'woo_vendor_id').woo_snapshot.rate], [null, { type: 'fixed', rate: 50, flat: null }]);
});
Deno.test('cairoDate: the team\'s day is Cairo\'s (UTC+3 in October, UTC+2 in December); a bad value falls back to its first ten characters', () => {
  assertEquals([cairoDate('2026-10-25T22:30:00.000Z'), cairoDate('2026-10-25T12:00:00.000Z'), cairoDate('2026-12-01T22:30:00Z'), cairoDate('2026-12-01T21:30:00Z'), cairoDate('2026-13-99')],
    ['2026-10-26', '2026-10-25', '2026-12-02', '2026-12-01', '2026-13-99']);
});

Deno.test('store sync — the gate: with WOO_PUSH_ENABLED unset the pending fields are not pushed (no PUT), stay pending, and the site\'s own changes are still written', async () => {
  const seed = { vendors: [synced44({ phone: '01000000022', push_pending: ['phone'] })], vendor_rates: [rate44(30)] };
  const { db, woo, deps } = setup({ seed, routes: { 'GET dokan/v1/stores': page([wooStoreFull(44, { store_name: 'Site 44' })]) } });
  await call(deps, { action: 'vendors' });
  assertEquals(woo.calls.map((c) => c.method), ['GET']);
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.name, v.phone, v.push_pending], ['Site 44', '01000000022', ['phone']]);
});

Deno.test('store sync — both sides changed the same pending field → the site wins, it leaves push_pending, conflict rows', async () => {
  const seed = { vendors: [synced44({ phone: '01000000022', push_pending: ['phone'] })], vendor_rates: [rate44(30)] };
  const { db, woo, deps } = setup({ seed, routes: { 'GET dokan/v1/stores': page([wooStoreFull(44, { phone: '01000000033' })]) }, env: PUSH_ON });
  await call(deps, { action: 'vendors' });
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').length, 0);
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.phone, v.push_pending], ['01000000033', null]);
  assertEquals(activity(db), [['vendor.sync', vendorId(44), 'phone'], ['vendor.sync.conflict', vendorId(44), 'phone']]);
  assertEquals(conflictRows(db), [['vendor', '44', ['phone'], false]]);
});

Deno.test('store sync — the first run (no snapshot): empty fields are filled from the site, filled and equal stay, filled and different stay with a conflict row (first_run true), nothing is pushed even when pending; status follows enabled', async () => {
  const seed = { vendors: [vendorRow(44, { name: 'ورشة الفريق', phone: null, email: null, contact_name: null, address_parts: null, social: null, address: null, status: 'active', push_pending: ['name'] })] };
  const { db, woo, deps } = setup({ seed, routes: { 'GET dokan/v1/stores': page([wooStoreFull(44, { enabled: false })]) }, env: PUSH_ON });
  const { body } = await call(deps, { action: 'vendors' });
  assertEquals([body.counts.vendors.from_site, body.counts.vendors.conflicts, body.counts.vendors.pushed], [1, 1, 0]);
  assertEquals(woo.calls.map((c) => c.method), ['GET'], 'no PUT on a first run');
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.name, v.phone, v.contact_name, v.address, v.status, v.push_pending], ['ورشة الفريق', '01000000000', 'Maker Owner 44', 'شارع 44، القاهرة، EG-01', 'inactive', ['name']], 'name stays (ours, filled, pending for the next run); the rest filled; enabled false → inactive');
  assertEquals(v.address_parts, SNAP44.address_parts);
  assertEquals(v.woo_snapshot.name, 'Store 44', 'the snapshot is the site: the next run sees our name as a system-side change');
  assertEquals(activity(db), [['vendor.sync', vendorId(44), 'phone, email, contact_name, address_parts, social, status, rate, bank'], ['vendor.sync.conflict', vendorId(44), 'name']]);
  assertEquals(db.rows('vendor_bank').map((r: any) => [r.holder, r.account_number, r.iban, r.method, r.updated_by]), [['x', '1', 'EG00TEST', 'bank', 'الموقع']], 'phase 3.5: the site\'s bank written on the first run');
  assertEquals(conflictRows(db), [['vendor', '44', ['name'], true]]);
  assertEquals(db.rows('vendor_rates').map((r: any) => [r.rate, r.flat, r.since, r.set_by]), [[30, null, NOW.slice(0, 10), 'الموقع']], 'the rate was empty here: filled from the site');
  // the second run: our pending name is pushed now
  const store = wooStoreFull(44, { enabled: false });
  const w2 = setup({ seed: { vendors: [db.row('vendors', 44, 'woo_vendor_id')], vendor_rates: db.rows('vendor_rates') }, routes: { 'GET dokan/v1/stores': page([store]), 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, store_name: c.body.store_name } }) }, env: PUSH_ON });
  await call(w2.deps, { action: 'vendors' });
  assertEquals(w2.woo.calls.find((c) => c.method === 'PUT')!.body, { store_name: 'ورشة الفريق' });
  assertEquals([w2.db.row('vendors', 44, 'woo_vendor_id').push_pending, w2.db.row('vendors', 44, 'woo_vendor_id').woo_snapshot.name], [null, 'ورشة الفريق']);
});

Deno.test('store sync — status: enabled false → inactive; enabled true keeps «في إجازة» (leave) and reactivates an inactive row; a site name that is a #placeholder never overwrites ours', async () => {
  const snap900 = { ...SNAP44, name: 'Store 900', status: 'inactive', contact_name: 'Maker Owner 900', address_parts: { ...SNAP44.address_parts, street_1: 'شارع 900' }, social: { ...SNAP44.social, fb: 'https://fb.test/900' } };
  const row900 = vendorRow(900, { ...snap900, rate: undefined, category_rates: undefined, name: 'اسم عندنا', woo_snapshot: snap900 });
  const seed = { vendors: [synced44({ status: 'leave' }), row900], vendor_rates: [rate44(30), { vendor_id: vendorId(900), rate: 30, since: '2026-10-01' }] };
  const { db, deps } = setup({ seed, routes: { 'GET dokan/v1/stores': page([wooStoreFull(44, { enabled: true }), wooStoreFull(900, { enabled: true, store_name: '' })]) } });
  await call(deps, { action: 'vendors' });
  assertEquals([db.row('vendors', 44, 'woo_vendor_id').status, db.row('vendors', 900, 'woo_vendor_id').status, db.row('vendors', 900, 'woo_vendor_id').name], ['leave', 'active', 'اسم عندنا']);
  assertEquals(activity(db), [['vendor.sync', vendorId(900), 'status']], 'leave is no change; 900 reactivated; the #900 name is ignored');
  // enabled false on the leave row → inactive
  const w2 = setup({ seed: { vendors: [synced44({ status: 'leave' })] }, routes: { 'GET dokan/v1/stores': page([wooStoreFull(44, { enabled: false })]) } });
  await call(w2.deps, { action: 'vendors' });
  assertEquals(w2.db.row('vendors', 44, 'woo_vendor_id').status, 'inactive');
});

Deno.test('store sync — the commission (decision 2): a site-side change of the effective percentage → one vendor_rates row (today, «الموقع», flat kept) and commission_pct; the next run writes nothing more; category items → vendor_category_rates rows, a dropped category → rate null', async () => {
  const seed = { vendors: [synced44()], vendor_rates: [rate44(30)] };
  const store = wooStoreFull(44, { admin_commission_type: 'category_based', admin_commission: '30', admin_additional_fee: '5',
    admin_category_commission: { all: { flat: '5', percentage: '35' }, items: { '15': { flat: '0', percentage: '20' }, '16': { flat: '', percentage: '25' }, 'x': { percentage: '1' } } } });
  const { db, deps } = setup({ seed, routes: { 'GET dokan/v1/stores': page([store]) } });
  await call(deps, { action: 'vendors' });
  const today = NOW.slice(0, 10);
  assertEquals(db.rows('vendor_rates').map((r: any) => [r.rate, r.flat, r.since, r.set_by, r.commission_type ?? 'fixed']), [[30, null, '2026-10-01', 'x', 'fixed'], [35, 5, today, 'الموقع', 'category_based']]);
  assertEquals(db.rows('vendor_category_rates').map((r: any) => [r.woo_category_id, r.rate, r.flat, r.since, r.set_by]), [[15, 20, 0, today, 'الموقع'], [16, 25, null, today, 'الموقع']]);
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.commission_pct, v.woo_snapshot.rate, v.woo_snapshot.category_rates], [35, { type: 'category_based', rate: 35, flat: 5 }, [{ woo_category_id: 15, rate: 20, flat: 0 }, { woo_category_id: 16, rate: 25, flat: null }]]);
  assertEquals(activity(db), [['vendor.sync', vendorId(44), 'rate, category_rates']]);
  // the same payload again: nothing changed since the snapshot → no new rows, no activity
  const w2 = setup({ seed: { vendors: [v], vendor_rates: db.rows('vendor_rates'), vendor_category_rates: db.rows('vendor_category_rates') }, routes: { 'GET dokan/v1/stores': page([store]) } });
  await call(w2.deps, { action: 'vendors' });
  assertEquals([w2.db.rows('vendor_rates').length, w2.db.rows('vendor_category_rates').length, activity(w2.db)], [2, 2, []]);
  // the site goes back to fixed 30: a fixed 30 row for today (replacing today's 35: last change wins); our hand-set category rows stay
  // (plan 3.4, decision 4: a site on `fixed` leaves them alone — a later switch back to category_based finds them)
  const w3 = setup({ seed: { vendors: [v], vendor_rates: db.rows('vendor_rates'), vendor_category_rates: db.rows('vendor_category_rates') }, routes: { 'GET dokan/v1/stores': page([wooStoreFull(44)]) } });
  await call(w3.deps, { action: 'vendors' });
  assertEquals(w3.db.rows('vendor_rates').map((r: any) => [r.rate, r.flat, r.since, r.commission_type ?? 'fixed']), [[30, null, '2026-10-01', 'fixed'], [30, null, today, 'fixed']]);
  assertEquals(w3.db.rows('vendor_category_rates').map((r: any) => [r.woo_category_id, r.rate]), [[15, 20], [16, 25]]);
  assertEquals(w3.db.row('vendors', 44, 'woo_vendor_id').commission_pct, 30);
  assertFalse(JSON.stringify(w3.db.rows('activity_log')).includes('30'), 'no figure in activity_log');
});

Deno.test('plan 3.4 — category_based on the tree: the push sends every category with its figure (a parent\'s figure inherited by its children, a hand-set child kept, the rest the default); the pull reads inherited items back as inherited (no rows), a hand-set child as hand-set', async () => {
  // the tree: 100 → 110 → 111, 100 → 120; 200 alone
  const cats = [{ id: 100, name: 'A', parent_id: null }, { id: 110, name: 'A1', parent_id: 100 }, { id: 111, name: 'A11', parent_id: 110 }, { id: 120, name: 'A2', parent_id: 100 }, { id: 200, name: 'B', parent_id: null }];
  const store = wooStoreFull(44);
  const routes = { 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, ...c.body } }) };
  const seed = { vendors: [PUSH_ROW], woo_categories: cats, vendor_rates: [rate44(40, '2026-10-20', { commission_type: 'category_based' })],
    vendor_category_rates: [{ vendor_id: vendorId(44), woo_category_id: 100, rate: 30, flat: 0, since: '2026-10-21' }, { vendor_id: vendorId(44), woo_category_id: 111, rate: 20, flat: 0, since: '2026-10-21' }] };
  const { woo, deps, db } = setup({ seed, routes, env: PUSH_ON });
  const { body } = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['rate', 'category_rates'] }, { jwt: 'jwt-admin' });
  assertEquals([body.result, body.accepted], ['ok', ['rate', 'category_rates']]);
  const fig = (p: string, f = '0') => ({ percentage: p, flat: f });
  assertEquals(woo.calls[0].body.admin_category_commission, { all: { percentage: '40', flat: '' }, items: { '100': fig('30'), '110': fig('30'), '111': fig('20'), '120': fig('30'), '200': { percentage: '40', flat: '' } } },
    'A and its children 30 (inherited), A11 20 (by hand), B the default');
  // the pull of the same items: nothing changes (the meaning is the same), no rows, no activity
  const pulled = wooStoreFull(44, { admin_commission_type: 'category_based', admin_commission: '40', admin_category_commission: woo.calls[0].body.admin_category_commission });
  const w2 = setup({ seed: { vendors: [db.row('vendors', 44, 'woo_vendor_id')], woo_categories: cats, vendor_rates: seed.vendor_rates, vendor_category_rates: seed.vendor_category_rates },
    routes: { 'GET dokan/v1/stores': page([pulled]) } });
  await call(w2.deps, { action: 'vendors' });
  assertEquals([w2.db.rows('vendor_rates').length, w2.db.rows('vendor_category_rates').length, activity(w2.db)], [1, 2, []]);
  // the site changes A to 35 and sets A2 to 10: A becomes 35 (by hand), A1 inherits (no row), A11 stays 20, A2 10 by hand
  const changed = structuredClone(pulled);
  Object.assign(changed.admin_category_commission.items, { '100': fig('35'), '110': fig('35'), '120': fig('10') });
  const w3 = setup({ seed: { vendors: [db.row('vendors', 44, 'woo_vendor_id')], woo_categories: cats, vendor_rates: seed.vendor_rates, vendor_category_rates: seed.vendor_category_rates },
    routes: { 'GET dokan/v1/stores': page([changed]) } });
  await call(w3.deps, { action: 'vendors' });
  const today = NOW.slice(0, 10);
  assertEquals(w3.db.rows('vendor_category_rates').filter((r: any) => r.since === today).map((r: any) => [r.woo_category_id, r.rate]), [[100, 35], [120, 10]]);
  assertEquals(activity(w3.db), [['vendor.sync', vendorId(44), 'category_rates']]);
});
Deno.test('store sync — the site\'s commission figure missing (the public shape) says nothing: our rate stays, no row, no conflict', async () => {
  const seed = { vendors: [vendorRow(44, { name: 'Store 44' })], vendor_rates: [rate44(30)] };
  const { db, deps } = setup({ seed, routes: { 'GET dokan/v1/stores': page([wooStore(44)]) } });
  await call(deps, { action: 'vendors' });
  assertEquals([db.rows('vendor_rates').length, conflictRows(db).length, activity(db).map((a: any) => a[2])], [1, 0, ['phone, email']], 'the phone is filled (first run); the rate is not touched or reported');
});

// ---------------------------------------------------------------- push_vendor (phase 3.3, decision 4 b)

const PUSH_ROW = synced44({ name: 'ورشة الفريق', phone: '01000000022', social: { ...SNAP44.social, instagram: 'https://instagram.test/x' } });

Deno.test('push_vendor by a vendors follow-up member (vendors.edit F): the row\'s values (never the body\'s) → one PUT dokan/v1/stores/{id} with the asked fields only; snapshot + woo_synced_at updated, push_pending minus them; accepted / refused from the answer', async () => {
  const store = wooStoreFull(44);
  const routes = { 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, store_name: c.body.store_name, phone: c.body.phone, social: { ...store.social, ...c.body.social, instagram: '' } } }) };
  const { db, woo, deps } = setup({ seed: { vendors: [{ ...PUSH_ROW, push_pending: ['phone', 'email'] }] }, routes, env: { ...PUSH_ON, WOO_WP_USER: 'admin', WOO_WP_APP_PASSWORD: 'abcd efgh' } });
  const { res, body } = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['name', 'phone', 'social'], name: 'من الجسم', phone: '01099999999' }, { jwt: 'jwt-vf' });
  assertEquals(res.status, 200);
  assertEquals(body, { action: 'push_vendor', result: 'ok', fields: ['name', 'phone', 'social'], accepted: ['name', 'phone'], refused: ['social'], dropped: [], held: [], counts: { pushed: 1 } });
  assertEquals(woo.calls.map((c) => c.method), ['PUT']);
  const put = woo.calls[0];
  assertEquals([put.path, put.body, put.headers.authorization], ['dokan/v1/stores/44', { store_name: 'ورشة الفريق', phone: '01000000022', social: PUSH_ROW.social }, 'Basic ' + btoa('admin:abcd efgh')]);
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.woo_snapshot.name, v.woo_snapshot.phone, v.woo_snapshot.social.instagram, v.woo_synced_at, v.push_pending], ['ورشة الفريق', '01000000022', '', NOW, ['email']], 'the snapshot takes the site\'s answer (instagram refused there), email stays pending');
  assertEquals([v.name, v.phone], ['ورشة الفريق', '01000000022'], 'the row itself is untouched');
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.kind, log.direction, log.entity, log.entity_id, log.result, log.detail], ['push', 'out', 'vendor', '44', 'ok', { vendor_id: vendorId(44), fields: ['name', 'phone', 'social'], accepted: ['name', 'phone'], refused: ['social'], dropped: [] }]);
  assertFalse(writtenText(db).includes('01000000022'));
});

Deno.test('push_vendor: the commission fields need sensitive.commission = F (the admin passes); the PUT carries toDokanCommission of the effective rows', async () => {
  const store = wooStoreFull(44);
  const routes = { 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, ...c.body } }) };
  const seed = { vendors: [PUSH_ROW], vendor_rates: [rate44(30), rate44(40, '2026-10-20', { flat: 2, commission_type: 'category_based' })],
    vendor_category_rates: [{ vendor_id: vendorId(44), woo_category_id: 15, rate: 20, flat: null, since: '2026-10-02' }, { vendor_id: vendorId(44), woo_category_id: 15, rate: 22, flat: 1, since: '2026-10-21' }, { vendor_id: vendorId(44), woo_category_id: 16, rate: null, since: '2026-10-21' }] };
  const { woo, deps, db } = setup({ seed, routes, env: PUSH_ON });
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['rate'] }, { jwt: 'jwt-vf' })).res.status, 401, 'vendors.edit F without sensitive.commission');
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone', 'category_rates'] }, { jwt: 'jwt-vf' })).res.status, 401);
  // ops (vendors.edit P): the contact fields it may edit pass; name, status or a rate field do not; an empty list is 400 after a pass
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['name'] }, { jwt: 'jwt-ops' })).res.status, 401, 'ops: name is not a contact field');
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone', 'status'] }, { jwt: 'jwt-ops' })).res.status, 401, 'ops: status needs F');
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone', 'rate'] }, { jwt: 'jwt-ops' })).res.status, 401, 'ops: a rate field needs F + commission');
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: [] }, { jwt: 'jwt-ops' })).res.status, 401, 'ops: nothing to push is not a contact push');
  const opsPush = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone', 'social'] }, { jwt: 'jwt-ops' });
  assertEquals([opsPush.res.status, opsPush.body.result], [200, 'ok'], 'ops: the contact fields push');
  woo.calls.length = 0;
  const { res, body } = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['rate', 'category_rates'] }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body.result, body.accepted], [200, 'ok', ['rate', 'category_rates']]);
  assertEquals(woo.calls[0].body, { admin_commission_type: 'category_based', admin_category_commission: { all: { percentage: '40', flat: '2' }, items: { '15': { percentage: '22', flat: '1' } } } }, 'the effective rows today: 40 / 2, category 15 at 22 (16 removed)');
  assertEquals(db.row('vendors', 44, 'woo_vendor_id').woo_snapshot.rate, { type: 'category_based', rate: 40, flat: 2 });
  // without category rates: fixed
  const w2 = setup({ seed: { vendors: [PUSH_ROW], vendor_rates: [rate44(30)] }, routes, env: PUSH_ON });
  await call(w2.deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['rate'] }, { jwt: 'jwt-admin' });
  assertEquals(w2.woo.calls[0].body, { admin_commission_type: 'fixed', admin_commission: '30' });
  // no rate at all → placeholder-like skip (nothing to send)
  const w3 = setup({ seed: { vendors: [PUSH_ROW] }, routes, env: PUSH_ON });
  const r3 = await call(w3.deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['rate'] }, { jwt: 'jwt-admin' });
  assertEquals([r3.body.result, r3.body.reason, w3.woo.calls.length], ['skipped', 'placeholder', 0]);
});

Deno.test('push_vendor: a #placeholder name is never sent (dropped; alone → skipped/placeholder, no Woo call)', async () => {
  const store = wooStoreFull(44);
  const routes = { 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, ...c.body } }) };
  const { db, woo, deps } = setup({ seed: { vendors: [{ ...PUSH_ROW, name: '#44', push_pending: ['name'] }] }, routes, env: PUSH_ON });
  const { body } = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['name'] }, { jwt: 'jwt-admin' });
  assertEquals([body.result, body.reason, woo.calls.length], ['skipped', 'placeholder', 0]);
  assertEquals(db.rows('woo_sync_log')[0].detail, { vendor_id: vendorId(44), fields: ['name'], reason: 'placeholder' });
  const r2 = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['name', 'phone'] }, { jwt: 'jwt-admin' });
  assertEquals([r2.body.result, r2.body.fields, r2.body.dropped, woo.calls[0].body], ['ok', ['phone'], ['name'], { phone: '01000000022' }]);
  assertEquals(db.row('vendors', 44, 'woo_vendor_id').push_pending, null, 'a dropped placeholder leaves push_pending too');
});

Deno.test('push_vendor: WOO_PUSH_ENABLED unset → skipped/push_disabled before any Woo call, the fields join push_pending', async () => {
  const { db, woo, deps } = setup({ seed: { vendors: [{ ...PUSH_ROW, push_pending: ['email'] }] } });
  const { res, body } = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone', 'phone'] }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body], [200, { action: 'push_vendor', result: 'skipped', reason: 'push_disabled', fields: ['phone'], counts: { pushed: 0 } }]);
  assertEquals(woo.calls.length, 0);
  assertEquals(db.row('vendors', 44, 'woo_vendor_id').push_pending, ['email', 'phone']);
  assertEquals([db.rows('woo_sync_log')[0].result, db.rows('woo_sync_log')[0].detail.reason], ['skipped', 'push_disabled']);
});

Deno.test('push_vendor: a retryable failure from Dokan (403 here; 5xx, 401, 408, 429 too) → 502 woo_error pending:true, the fields join push_pending, one out/vendor error row without the phone', async () => {
  const routes = { 'PUT dokan/v1/stores/44': { status: 403, text: `{"code":"dokan_rest_cannot_edit","message":"no ${PHONE}"}` } };
  const { db, deps } = setup({ seed: { vendors: [PUSH_ROW] }, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone'] }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body], [502, { error: 'woo_error', action: 'push_vendor', fields: ['phone'], pending: true }]);
  const v = db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.push_pending, v.woo_snapshot.phone], [['phone'], '01000000000']);
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.kind, log.direction, log.entity, log.entity_id, log.result, log.detail.fields], ['push', 'out', 'vendor', '44', 'error', ['phone']]);
  assert(log.detail.error.includes('HTTP 403'));
  assertFalse(writtenText(db).includes(PHONE));
  assertEquals(activity(db), []);
  // the site's final answer (422 — review I-3): nothing pending, a refused row, an activity row with the names only
  const w2 = setup({ seed: { vendors: [{ ...PUSH_ROW, push_pending: ['email'] }] }, routes: { 'PUT dokan/v1/stores/44': { status: 422, text: `{"code":"rest_invalid_param","message":"bad ${PHONE}"}` } }, env: PUSH_ON });
  const r2 = await call(w2.deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone'] }, { jwt: 'jwt-admin' });
  assertEquals([r2.res.status, r2.body], [502, { error: 'woo_error', action: 'push_vendor', fields: ['phone'], pending: false }]);
  assertEquals(w2.db.row('vendors', 44, 'woo_vendor_id').push_pending, ['email'], 'the earlier pending field stays; the refused one is not added');
  const ref = w2.db.rows('woo_sync_log')[0];
  assertEquals([ref.result, ref.detail.reason, ref.detail.fields, ref.detail.error.includes('HTTP 422')], ['skipped', 'refused', ['phone'], true]);
  assertEquals(activity(w2.db), [['vendor.sync.refused', vendorId(44), 'phone']]);
  assertFalse(writtenText(w2.db).includes(PHONE));
});
Deno.test('push_vendor: a future-dated rate (review I-2) is held — alone → skipped/future with `rate` pending and no PUT; with a contact field → that field goes, `rate` is held pending', async () => {
  const store = wooStoreFull(44);
  const routes = { 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, ...c.body } }) };
  const { db, woo, deps } = setup({ seed: { vendors: [PUSH_ROW], vendor_rates: [rate44(30), rate44(50, '2099-01-01')] }, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['rate'] }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body, woo.calls.length], [200, { action: 'push_vendor', result: 'skipped', reason: 'future', fields: ['rate'], counts: { pushed: 0 } }, 0]);
  assertEquals(db.row('vendors', 44, 'woo_vendor_id').push_pending, ['rate']);
  const r2 = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone', 'rate'] }, { jwt: 'jwt-admin' });
  assertEquals([r2.body.result, r2.body.fields, r2.body.held, woo.calls.length, woo.calls[0].body], ['ok', ['phone'], ['rate'], 1, { phone: '01000000022' }]);
  assertEquals(db.row('vendors', 44, 'woo_vendor_id').push_pending, ['rate'], 'still waiting for its day');
  assertEquals(db.rows('woo_sync_log').map((r: any) => [r.result, r.detail.reason ?? null]), [['skipped', 'future'], ['ok', null]]);
});

Deno.test('push_vendor: a maker without a store → skipped/no_store (nothing pending); unknown maker → 404; bad body (no fields, a field outside the list, a bad uuid) → 400; no Woo call', async () => {
  const { db, woo, deps } = setup({ seed: { vendors: [vendorRow(44), { id: '00000000-0000-4000-8000-00000000aaaa', name: 'يدوي', woo_vendor_id: null }] }, env: PUSH_ON });
  const r = await call(deps, { action: 'push_vendor', vendor_id: '00000000-0000-4000-8000-00000000aaaa', fields: ['phone'] }, { jwt: 'jwt-admin' });
  assertEquals([r.res.status, r.body.result, r.body.reason], [200, 'skipped', 'no_store']);
  assertEquals(db.row('vendors', '00000000-0000-4000-8000-00000000aaaa').push_pending, null);
  assertEquals(db.rows('woo_sync_log')[0].entity_id, '00000000-0000-4000-8000-00000000aaaa');
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: '00000000-0000-4000-8000-00000000bbbb', fields: ['phone'] }, { jwt: 'jwt-admin' })).res.status, 404);
  for (const bad of [{ vendor_id: vendorId(44) }, { vendor_id: vendorId(44), fields: [] }, { vendor_id: vendorId(44), fields: ['raw'] }, { vendor_id: 44, fields: ['phone'] }, { vendor_id: "x' or 1=1", fields: ['phone'] }]) {
    assertEquals((await call(deps, { action: 'push_vendor', ...bad }, { jwt: 'jwt-admin' })).res.status, 400, JSON.stringify(bad));
  }
  assertEquals(woo.calls.length, 0);
});

Deno.test('push_vendor: accounts, a truthy-but-wrong admin and nobody are refused with 401 and nothing is read; ops (vendors.edit P) only for a name / status field; the cron secret may push', async () => {
  const store = wooStoreFull(44);
  const { db, woo, deps } = setup({ seed: { vendors: [PUSH_ROW] }, routes: { 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, ...c.body } }) }, env: PUSH_ON });
  for (const jwt of ['jwt-acct', 'jwt-admin-text', 'jwt-nobody']) {
    assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone'] }, { jwt })).res.status, 401, jwt);
  }
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['name'] }, { jwt: 'jwt-ops' })).res.status, 401, 'ops: name');
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['status'] }, { jwt: 'jwt-ops' })).res.status, 401, 'ops: status');
  assertEquals([db.writes().length, woo.calls.length], [0, 0]);
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['phone'] })).body.result, 'ok');
});

// ---------------------------------------------------------------- categories (phase 3.3)

Deno.test('categories: GET wc/v3/products/categories with the WC keys, page by page → woo_categories upserted on id (parent 0 → null, malformed items skipped, nothing deleted), logged ok', async () => {
  const seed = { woo_categories: [{ id: 15, name: 'اسم قديم', slug: 'old', parent_id: null, updated_at: '2026-10-01T00:00:00Z' }, { id: 99, name: 'فئة اتشالت', updated_at: '2026-10-01T00:00:00Z' }] };
  const items = [{ id: 15, name: ' هدايا ', slug: 'gifts', parent: 0, count: 12, description: 'x', image: null, _links: {} }, { id: 16, name: 'شموع', slug: 'candles', parent: 15 },
    { id: 'x', name: 'بدون رقم' }, { id: 17, name: '  ' }, { id: 18 }, { id: 16, name: 'شموع معطرة', parent: 15 }];
  const { db, woo, deps } = setup({ seed, routes: { [CATS]: page(items), 'GET wc/v3/products/brands': page([{ id: 3, name: ' Lusso ', slug: 'lusso', parent: 0, count: 4 }, { id: 'x' }]) } });
  const { res, body } = await call(deps, { action: 'categories' }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body.result, body.counts.categories], [200, 'ok', { categories: 2, skipped: 3, failed: 0, brands: 1, pages: 1, done: true }]);
  assertEquals(db.rows('woo_brands').map((b: any) => [b.id, b.name, b.slug, b.parent_id]), [[3, 'Lusso', 'lusso', null]], 'phase 5: the site\'s brands too');
  assertEquals([woo.calls[0].path, woo.calls[0].query, woo.calls[0].headers.authorization], ['wc/v3/products/categories', { per_page: '100', page: '1' }, WC_AUTH]);
  assertEquals(db.rows('woo_categories').map((c: any) => [c.id, c.name, c.slug, c.parent_id, c.updated_at]),
    [[15, 'هدايا', 'gifts', null, NOW], [99, 'فئة اتشالت', null, null, '2026-10-01T00:00:00Z'], [16, 'شموع معطرة', null, 15, NOW]]);
  assertEquals(db.rows('woo_sync_log').map((r: any) => [r.entity, r.result]), [['categories', 'ok']]);
  assertEquals((await call(deps, { action: 'categories' }, { jwt: 'jwt-ops' })).res.status, 401);
});

// ---------------------------------------------------------------- phase 3.5: the bank two-way

const { bank: _b, ...SNAP44_OLD } = SNAP44; // a snapshot from before phase 3.5 (no `bank` key)
const OUR_BANK = { vendor_id: vendorId(44), method: 'wallet', wallet: '01000000044', holder: 'Our Holder', account_number: '999', account_type: 'personal', bank_name: 'Our Bank', bank_address: '', routing_number: '', iban: '', swift: 'OURBEGCX', updated_by: 'x' };

Deno.test('bank (3.5) — the first run of the field: the site\'s bank wins over ours (method / wallet kept); a site without a bank keeps ours and nothing is pushed; the snapshot holds the digest only', async () => {
  const { db, woo, deps } = setup({ seed: { vendors: [synced44({ woo_snapshot: SNAP44_OLD })], vendor_bank: [OUR_BANK] }, routes: { 'GET dokan/v1/stores': page([wooStoreFull(44)]) }, env: PUSH_ON });
  await call(deps, { action: 'vendors' });
  const b = db.rows('vendor_bank')[0];
  assertEquals([b.holder, b.account_number, b.account_type, b.bank_name, b.iban, b.swift, b.method, b.wallet, b.updated_by], ['x', '1', null, null, 'EG00TEST', null, 'wallet', '01000000044', 'الموقع']);
  assertEquals(activity(db), [['vendor.sync', vendorId(44), 'bank']]);
  const snap = db.row('vendors', 44, 'woo_vendor_id').woo_snapshot;
  assertEquals(snap.bank, BANK_KEY);
  assertFalse(JSON.stringify(snap).includes('EG00TEST'), 'no bank value in the snapshot');
  assertFalse(JSON.stringify(db.rows('woo_sync_log')).includes('EG00TEST') || JSON.stringify(db.rows('activity_log')).includes('EG00TEST'), 'nor in a log');
  assertEquals(woo.calls.map((c) => c.method), ['GET']);
  // the site without a bank: ours stays, no PUT, no activity
  const empty = wooStoreFull(44, { payment: { bank: { ac_name: '', ac_number: '' }, paypal: { email: '' } } });
  const w2 = setup({ seed: { vendors: [synced44({ woo_snapshot: SNAP44_OLD })], vendor_bank: [OUR_BANK] }, routes: { 'GET dokan/v1/stores': page([empty]) }, env: PUSH_ON });
  await call(w2.deps, { action: 'vendors' });
  assertEquals([w2.db.rows('vendor_bank')[0].account_number, activity(w2.db), w2.woo.calls.map((c) => c.method)], ['999', [], ['GET']]);
});

Deno.test('bank (3.5) — a change on the site is written to vendor_bank; ours pending is PUT as payment.bank alone (never paypal) and the snapshot takes the answer\'s digest; an empty bank of ours is never sent', async () => {
  // the site changed its bank since the snapshot; ours did not move
  const site = wooStoreFull(44, { payment: { bank: { ...SITE_BANK, ac_number: '2' }, paypal: { email: 'p@example.test' } } });
  const theirs = { vendor_id: vendorId(44), holder: 'x', account_number: '1', iban: 'EG00TEST', updated_by: 'x' };
  const { db, deps } = setup({ seed: { vendors: [synced44()], vendor_bank: [theirs] }, routes: { 'GET dokan/v1/stores': page([site]) }, env: PUSH_ON });
  await call(deps, { action: 'vendors' });
  assertEquals([db.rows('vendor_bank')[0].account_number, db.rows('vendor_bank')[0].updated_by], ['2', 'الموقع']);
  assertEquals(activity(db), [['vendor.sync', vendorId(44), 'bank']]);
  // ours changed and pending → PUT { payment: { bank } } only
  const store = wooStoreFull(44);
  const w2 = setup({ seed: { vendors: [synced44({ push_pending: ['bank'] })], vendor_bank: [OUR_BANK] }, env: PUSH_ON,
    routes: { 'GET dokan/v1/stores': page([store]), 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, payment: { ...store.payment, bank: c.body.payment.bank } } }) } });
  await call(w2.deps, { action: 'vendors' });
  const put = w2.woo.calls.find((c) => c.method === 'PUT')!;
  assertEquals(put.body, { payment: { bank: { ac_name: 'Our Holder', ac_number: '999', ac_type: 'personal', bank_name: 'Our Bank', bank_addr: '', routing_number: '', iban: '', swift: 'OURBEGCX' } } });
  const v = w2.db.row('vendors', 44, 'woo_vendor_id');
  assertEquals([v.push_pending, v.woo_snapshot.bank === await bankDigest(put.body.payment.bank)], [null, true]);
  const ok = w2.db.rows('woo_sync_log').find((r: any) => r.kind === 'push');
  assertEquals([ok.result, ok.detail.fields, ok.detail.accepted], ['ok', ['bank'], ['bank']]);
  assertFalse(JSON.stringify(w2.db.rows('woo_sync_log')).includes('999'), 'no value in the log');
  // push_vendor ['bank'] with no bank row of ours: dropped, nothing sent
  const w3 = setup({ seed: { vendors: [synced44()] }, env: PUSH_ON, routes: { 'PUT dokan/v1/stores/44': () => ({ body: store }) } });
  const { body } = await call(w3.deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['bank'] }, { jwt: 'jwt-admin' });
  assertEquals([body.result, body.reason], ['skipped', 'placeholder']);
  assertEquals(w3.woo.calls.filter((c) => c.method === 'PUT').length, 0);
});

Deno.test('bank (3.5) — push_vendor: `bank` needs sensitive.vendor_bank = F (accounts with vendors.edit = N may push it alone; with a store field it needs vendors.edit too); ops and vendors.edit = F without the key get 401', async () => {
  const store = wooStoreFull(44);
  const routes = { 'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...store, payment: { ...store.payment, bank: c.body.payment?.bank ?? store.payment.bank }, store_name: c.body.store_name ?? store.store_name } }) };
  const { deps, woo } = setup({ seed: { vendors: [synced44()], vendor_bank: [OUR_BANK] }, routes, env: PUSH_ON });
  const ok = await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['bank'] }, { jwt: 'jwt-bank' });
  assertEquals([ok.res.status, ok.body.result, ok.body.accepted], [200, 'ok', ['bank']]);
  assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['bank', 'name'] }, { jwt: 'jwt-bank' })).res.status, 401);
  for (const jwt of ['jwt-ops', 'jwt-vf']) assertEquals((await call(deps, { action: 'push_vendor', vendor_id: vendorId(44), fields: ['bank'] }, { jwt })).res.status, 401, jwt);
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').length, 1);
});


// ---------------------------------------------------------------- the product studio (phase 5.2)

const SB = '0b6f2f5e-1d2c-4a8b-9e3f-1234567890ab';
const BRAND = '00000000-0000-4000-8000-00000000b001';
const studioItem = { nameEn: 'Boho Cushion', nameAr: 'مخدة بوهيمي', serial: 999, colors: ['BE', 'BK'], sizes: [], material: 'Cotton', categories: [20],
  images: [`${SB}/1-1.webp`], variations: [{ color: 'BE', sale: 1200, regular: 1500, stock: 3, image: `${SB}/1-be.webp` }, { color: 'BK', sale: 1200, regular: 1500, onDemand: true }] };
const studioSeed = (item: any = studioItem) => ({
  brands: [{ id: BRAND, name: 'Art Craft', code: 'A' }], sku_colors: [{ id: 1, name_en: 'Beige', name_ar: 'بيج', code: 'BE' }, { id: 2, name_en: 'Black', name_ar: 'أسود', code: 'BK' }],
  woo_brands: [{ id: 4363, name: 'Art Craft', slug: 'art-craft' }], // the site's WooCommerce brand of the batch's brand (a missing one is made — the test of decision 81)
  studio_batches: [{ id: SB, title: 'دفعة', brand_id: BRAND, vendor_id: vendorId(44), type: 'Variable', state: { items: [item] }, step: 8, status: 'draft' }],
});
const STUDIO_FILES = { [`studio/${SB}/1-1.webp`]: new Uint8Array([1, 2, 3]), [`studio/${SB}/1-be.webp`]: new Uint8Array([4, 5]) };
const WP_ENV = { ...PUSH_ON, WOO_WP_USER: 'wp-user', WOO_WP_APP_PASSWORD: 'wp app pass' };
// the attribute terms the site has, both languages (the fake ignores the query: a search answers the whole list) — the Arabic
// terms exist, so the standard upload makes none (the owner, 2 Nov)
const TERMS: Record<number, any[]> = {
  12: [{ id: 26, name: 'Beige' }, { id: 27, name: 'Black' }, { id: 201, name: 'بيج' }, { id: 202, name: 'أسود' }],
  3: [{ id: 351, name: '40*50 Cm' }, { id: 409, name: '40*50 سم' }],
  15: [{ id: 601, name: 'Cotton' }, { id: 602, name: 'Linen' }],
  13: [{ id: 3055, name: 'Art Craft' }, { id: 3056, name: '@Art-craft' }],
};
function studioRoutes(over: Record<string, any> = {}) {
  let media = 7000;
  return {
    'GET wc/v3/products/attributes': { body: [{ id: 12, slug: 'pa_color' }, { id: 3, slug: 'pa_size' }, { id: 15, slug: 'pa_material' }, { id: 13, slug: 'pa_brand' }] },
    ...Object.fromEntries(Object.entries(TERMS).map(([id, list]) => [`GET wc/v3/products/attributes/${id}/terms`, { body: list }])),
    'POST wp/v2/media': () => ({ body: { id: ++media } }),
    'POST wc/v3/products': (c: any) => (c.body.wpml_language === 'ar' ? { body: { id: 901, lang: 'ar', translations: { en: 900, ar: 901 } } } : { body: wooProduct(900, 44, { type: 'variable', sku: c.body.sku }) }),
    'POST wc/v3/products/900/variations/batch': (c: any) => ({ body: { create: c.body.create.map((_: any, i: number) => ({ id: 9100 + i })) } }),
    'PUT dokan/v1/products/900': (c: any) => ({ body: { id: 900, post_author: String(c.body.post_author), store: { id: c.body.post_author } } }),
    'PUT dokan/v1/products/901': (c: any) => ({ body: { id: 901, post_author: String(c.body.post_author), store: { id: c.body.post_author } } }),
    'GET wc/v3/products/900': { body: wooProduct(900, 44, { type: 'variable', sku: 'IBTAR0999', status: 'draft', lang: 'en', translations: { en: 900, ar: 901 } }) },
    'GET wc/v3/products/901': { body: wooProduct(901, 44, { type: 'variable', status: 'draft', lang: 'ar', translations: { en: 900, ar: 901 } }) },
    ...over,
  };
}

Deno.test('studio_upload (phase 5.2): products.add only; images to the media library, the draft product with its SKU, the variations, the Arabic translation, the maker as author, the mirror; the result on the batch; a retry repeats nothing', async () => {
  const { woo, db, deps } = setup({ seed: studioSeed(), routes: studioRoutes(), env: WP_ENV, storage: STUDIO_FILES });
  assertEquals((await call(deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-pedit' })).res.status, 401, 'products.edit is not products.add');
  assertEquals((await call(deps, { action: 'studio_upload', batch_id: SB, index: 0 })).res.status, 401, 'never the sync secret');
  const { res, body } = await call(deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([res.status, body.result], [200, 'ok']);
  const media = woo.calls.filter((c) => c.path === 'wp/v2/media');
  assertEquals(media.map((c) => c.headers['content-disposition']), ['attachment; filename="Boho-Cushion-01-IBTAR0999.webp"', 'attachment; filename="Boho-Cushion-01-IBTARBE0999.webp"']);
  assertEquals(media.map((c) => [c.headers['content-type'], c.headers.authorization, c.body]), [['image/webp', 'Basic ' + btoa('wp-user:wp app pass'), { bytes: 3 }], ['image/webp', 'Basic ' + btoa('wp-user:wp app pass'), { bytes: 2 }]]);
  const [en, ar] = woo.calls.filter((c) => c.method === 'POST' && c.path === 'wc/v3/products');
  assertEquals([en.body.status, en.body.type, en.body.sku, en.body.wpml_language, en.body.images, en.body.categories], ['draft', 'variable', 'IBTAR0999', 'en', [{ id: 7001 }], [{ id: 20 }]]);
  assertEquals(en.body.attributes.slice(0, 2), [{ id: 12, visible: true, variation: true, options: ['Beige', 'Black'] }, { id: 15, visible: true, variation: false, options: ['Cotton'] }]);
  assertEquals(en.headers.authorization, WC_AUTH);
  assertEquals([ar.body.lang, ar.body.wpml_language, ar.body.translation_of, ar.body.name, ar.body.status, ar.body.sku], ['ar', 'ar', 900, 'مخدة بوهيمي', 'draft', undefined]);
  // the owner (2 Nov): the translation carries the attributes with the Arabic terms (the color from sku_colors), the same ids
  assertEquals(ar.body.attributes.slice(0, 2), [{ id: 12, visible: true, variation: true, options: ['بيج', 'أسود'] }, { id: 15, visible: true, variation: false, options: ['Cotton'] }]);
  assertEquals(body.item.arAttrs, 'ok');
  assertEquals(en.body.lang, 'en');
  const vars = woo.calls.find((c) => c.path === 'wc/v3/products/900/variations/batch')!.body.create;
  assertEquals(vars.map((v: any) => [v.sku, v.image?.id ?? null, v.manage_stock, v.stock_status ?? null]), [['IBTARBE0999', 7002, true, null], ['IBTARBK0999', null, false, 'onbackorder']]);
  const order = woo.calls.filter((c) => c.method !== 'GET' && c.path !== 'wp/v2/media').map((c) => `${c.method} ${c.path}`);
  assertEquals(order, ['POST wc/v3/products', 'PUT dokan/v1/products/900', 'POST wc/v3/products/900/variations/batch', 'POST wc/v3/products', 'PUT dokan/v1/products/901'], 'the maker before the variations (a new variation takes its product\'s vendor)');
  const authors = woo.calls.filter((c) => c.method === 'PUT' && c.path.startsWith('dokan/v1/products/'));
  assertEquals(authors.map((c) => [c.path, c.body, c.headers.authorization]), [['dokan/v1/products/900', { post_author: 44 }, 'Basic ' + btoa('wp-user:wp app pass')], ['dokan/v1/products/901', { post_author: 44 }, 'Basic ' + btoa('wp-user:wp app pass')]], 'the product and its translation, by Dokan with the Application Password');
  const batch = db.row('studio_batches', SB);
  assertEquals(batch.status, 'done');
  assertEquals([batch.result.items[0].productId, batch.result.items[0].arId, batch.result.items[0].author, batch.result.items[0].variations, batch.result.items[0].sku], [900, 901, 'ok', { done: 2, failed: 0 }, 'IBTAR0999']);
  assert(db.rows('products').some((p) => p.id === 900), 'the mirror');
  const n = woo.calls.length;
  await call(deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertFalse(woo.calls.slice(n).some((c) => c.method === 'POST' || c.method === 'PUT'), 'a retry writes nothing again');
});

// the studio's three flows (docs/superpowers/plans/2026-11-14-studio-flows.md): the photos go up first under the sheet's names,
// then the products take them; the item carries its own SKUs, its type, the Arabic attribute words and a variation's gallery
const flowItem = { flow: 2, type: 'Variable', sku: 'IBTGLS1020', nameEn: 'Ceramic Pendant Light C102', nameAr: 'نجفة سيراميك', colors: ['BE', 'BK'], sizes: [], material: 'Ceramic, Glass', materialAr: 'سيراميك، زجاج', categories: [20],
  images: [`${SB}/f1.webp`], variations: [{ color: 'BE', sku: 'IBTGLS1020-BE', sale: 1360, regular: 1600, image: `${SB}/f1.webp`, gallery: [`${SB}/f2.webp`] }, { color: 'BK', sku: 'IBTGLS1020-BK', sale: 1360, regular: 1600 }] };
const FLOW_FILES = { [`studio/${SB}/f1.webp`]: new Uint8Array([1, 2, 3]), [`studio/${SB}/f2.webp`]: new Uint8Array([4, 5]) };
Deno.test('studio_media (the three flows): products.add only, never the sync secret; one batch photo under the sheet\'s name; once per path; the push gate; a name / path outside the rules refused before the site', async () => {
  const routes = studioRoutes({ 'POST wp/v2/media': () => ({ body: { id: 7101, source_url: 'https://ibtekr.club/wp-content/uploads/2026/11/Ceramic-Pendant-Light-C102-IBTGLS1020-BE-01.webp' } }) });
  const { woo, db, deps } = setup({ seed: studioSeed(flowItem), routes, env: WP_ENV, storage: FLOW_FILES });
  const args = { action: 'studio_media', batch_id: SB, path: `${SB}/f1.webp`, name: 'Ceramic-Pendant-Light-C102-IBTGLS1020-BE-01.webp' };
  assertEquals((await call(deps, args)).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, args, { jwt: 'jwt-pedit' })).res.status, 401, 'products.edit is not products.add');
  assertEquals((await call(deps, { ...args, name: '../x.webp' }, { jwt: 'jwt-padd' })).res.status, 400);
  assertEquals((await call(deps, { ...args, name: 'Ceramic-01.png' }, { jwt: 'jwt-padd' })).res.status, 400, 'the extension is the file\'s');
  assertEquals((await call(deps, { ...args, path: '00000000-0000-4000-8000-000000000000/f1.webp' }, { jwt: 'jwt-padd' })).res.status, 400, 'another batch\'s path');
  const { res, body } = await call(deps, args, { jwt: 'jwt-padd' });
  assertEquals([res.status, body.id, body.url], [200, 7101, 'https://ibtekr.club/wp-content/uploads/2026/11/Ceramic-Pendant-Light-C102-IBTGLS1020-BE-01.webp']);
  assertEquals(woo.calls.filter((c) => c.path === 'wp/v2/media').map((c) => c.headers['content-disposition']), ['attachment; filename="Ceramic-Pendant-Light-C102-IBTGLS1020-BE-01.webp"']);
  assertEquals(db.row('studio_batches', SB).result.media[`${SB}/f1.webp`], 7101);
  const n = woo.calls.length;
  assertEquals((await call(deps, args, { jwt: 'jwt-padd' })).body.id, 7101);
  assertEquals(woo.calls.length, n, 'once per path');
  const off = setup({ seed: studioSeed(flowItem), routes, env: {}, storage: FLOW_FILES });
  assertEquals((await call(off.deps, args, { jwt: 'jwt-padd' })).body.reason, 'push_disabled');
  assertEquals(off.woo.calls.length, 0);
});
Deno.test('studio_upload (the three flows): the photos must be up first (images_first, no product); then the product takes them as they are, its own SKUs, the Arabic material words, a variation\'s gallery meta; the result\'s media kept', async () => {
  const { woo, db, deps } = setup({ seed: studioSeed(flowItem), routes: studioRoutes(), env: WP_ENV, storage: FLOW_FILES });
  const first = await call(deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([first.body.result, first.body.item.error], ['error', 'images_first']);
  assertFalse(woo.calls.some((c) => c.method === 'POST'), 'nothing written');
  for (const [k, f] of [[1, 'f1'], [2, 'f2']]) await call(deps, { action: 'studio_media', batch_id: SB, path: `${SB}/${f}.webp`, name: `Ceramic-Pendant-Light-C102-IBTGLS1020-BE-0${k}.webp` }, { jwt: 'jwt-padd' });
  const before = woo.calls.filter((c) => c.path === 'wp/v2/media').length;
  const { body } = await call(deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals(body.result, 'ok');
  assertEquals(woo.calls.filter((c) => c.path === 'wp/v2/media').length, before, 'no second copy of a photo');
  const [en, ar] = woo.calls.filter((c) => c.method === 'POST' && c.path === 'wc/v3/products');
  assertEquals([en.body.sku, en.body.images], ['IBTGLS1020', [{ id: 7001 }]]);
  assertEquals(en.body.attributes.find((a: any) => a.id === 15).options, ['Ceramic', 'Glass']);
  assertEquals(ar.body.attributes.find((a: any) => a.id === 15).options, ['سيراميك', 'زجاج']);
  const vars = woo.calls.find((c) => c.path === 'wc/v3/products/900/variations/batch')!.body.create;
  assertEquals(vars.map((v: any) => [v.sku, v.image?.id ?? null, v.meta_data ?? null]), [['IBTGLS1020-BE', 7001, [{ key: 'woo_variation_gallery_images', value: [7002] }]], ['IBTGLS1020-BK', null, null]]);
  const r = db.row('studio_batches', SB).result;
  assertEquals([r.items[0].productId, r.media[`${SB}/f2.webp`]], [900, 7002], 'the media kept next to the items');
});
Deno.test('buildStudio (the three flows): a flow item needs its SKU (valid, every one its own); a classic item is untouched', () => {
  const o = { batchId: SB, type: 'Simple', brand: 'glasstora', colors: { BE: 'Beige', BK: 'Black' }, attrs: {} };
  assertEquals((buildStudio({ ...flowItem, sku: 'bad sku' }, o) as any).field, 'sku');
  assertEquals((buildStudio({ ...flowItem, variations: [{ ...flowItem.variations[0], sku: 'IBTGLS1020' }, flowItem.variations[1]] }, o) as any).field, 'variations.sku');
  assertEquals((buildStudio(flowItem, o) as any).sku, 'IBTGLS1020', 'the item\'s type wins over the batch\'s');
  assertEquals((buildStudio({ ...studioItem, flow: undefined }, { ...o, type: 'Variable', brand: 'Art Craft' }) as any).sku, 'IBTAR0999');
});

Deno.test('studio_upload: the push gate before any call; an item refused before the site; a duplicate SKU recorded as the reason; an Arabic answer not linked to the product is trashed (never force); no Application Password = the images refused', async () => {
  const off = setup({ seed: studioSeed(), routes: studioRoutes(), env: {}, storage: STUDIO_FILES });
  assertEquals((await call(off.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' })).body.reason, 'push_disabled');
  assertEquals(off.woo.calls.length, 0);
  const bad = setup({ seed: studioSeed({ ...studioItem, colors: ['ZZ'] }), routes: studioRoutes(), env: WP_ENV, storage: STUDIO_FILES });
  const r = await call(bad.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([r.res.status, r.body.field, bad.woo.calls.length], [400, 'colors', 0]);
  assertEquals((await call(bad.deps, { action: 'studio_upload', batch_id: SB, index: 3 }, { jwt: 'jwt-padd' })).res.status, 404);
  const dup = setup({ seed: studioSeed(), env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({ 'POST wc/v3/products': { status: 400, body: { code: 'product_invalid_sku', message: 'Invalid or duplicated SKU.' } } }) });
  const d = await call(dup.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([d.body.result, d.body.item.error], ['error', 'product_invalid_sku']);
  assertEquals(dup.db.row('studio_batches', SB).status, 'uploading');
  const loose = setup({ seed: studioSeed(), env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({
    'POST wc/v3/products': (c: any) => ({ body: c.body.wpml_language === 'ar' ? { id: 951, lang: 'ar' } : wooProduct(900, 44, { type: 'variable' }) }), 'DELETE wc/v3/products/951': { body: { id: 951, status: 'trash' } } }) });
  const l = await call(loose.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([l.body.item.arId, l.body.item.arNote], [null, 'not_linked']);
  const del = loose.woo.calls.find((c) => c.method === 'DELETE')!;
  assertEquals([del.path, del.query], ['wc/v3/products/951', {}]);
  // the site refusing the translation (the live 422 of 29 / 31 Oct): the product stays, the code and the scrubbed answer are in
  // the item and in the log row (ar_code / ar_error — never a key named note, which redactPII masks)
  let arActive = false;
  const refused = setup({ seed: studioSeed(), env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({
    'POST wc/v3/products': (c: any) => (c.body.lang !== 'ar' ? { body: wooProduct(900, 44, { type: 'variable' }) } : arActive ? { body: { ...wooProduct(901, 44, { type: 'variable' }), translations: { en: 900 } } } : { status: 422, body: { code: 'wcml_invalid_language', message: 'Language ar is not active.', data: { status: 422 } } }),
    // the product was published from the product page before the retry: the translation takes that status
    'GET wc/v3/products/900': () => ({ body: wooProduct(900, 44, { type: 'variable', sku: 'IBTAR0999', status: arActive ? 'publish' : 'draft', lang: 'en', translations: arActive ? { en: 900, ar: 901 } : { en: 900 } }) }) }) });
  const rf = await call(refused.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([rf.body.result, rf.body.item.productId, rf.body.item.arId, rf.body.item.arNote], ['ok', 900, null, 'wcml_invalid_language']);
  assert(String(rf.body.item.arError).includes('Language ar is not active'), rf.body.item.arError);
  const rlog = refused.db.rows('woo_sync_log').find((r: any) => r.action === 'studio_upload')!;
  assertEquals([rlog.detail.ar, rlog.detail.ar_code, 'ar_note' in rlog.detail, String(rlog.detail.ar_error).includes('wcml_invalid_language')], [null, 'wcml_invalid_language', false, true]);
  // a retry asks for the translation again and nothing else (the product, its variations and its brand are not sent twice)
  arActive = true;
  const rn = refused.woo.calls.length;
  const rr = await call(refused.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([rr.body.result, rr.body.item.productId, rr.body.item.arId, 'arNote' in rr.body.item, 'arError' in rr.body.item, rr.body.item.author], ['ok', 900, 901, false, false, 'ok']);
  assertEquals(refused.woo.calls.slice(rn).filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path} ${c.body?.lang ?? ''}`.trim()), ['POST wc/v3/products ar', 'PUT dokan/v1/products/901'], 'the translation and its maker only');
  const arPosts = refused.woo.calls.filter((c) => c.method === 'POST' && c.path === 'wc/v3/products' && c.body?.lang === 'ar').map((c) => c.body.status);
  assertEquals(arPosts, ['draft', 'publish'], 'a translation made with the product is a draft; one added after the product was published is published');
  assertEquals(refused.db.row('studio_batches', SB).result.items[0].arId, 901);
  const nowp = setup({ seed: studioSeed(), routes: studioRoutes(), env: PUSH_ON, storage: STUDIO_FILES });
  const w = await call(nowp.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([w.body.result, w.body.item.error, nowp.woo.calls.some((c) => c.method === 'POST')], ['error', 'config', false]);
  // Dokan writes the caller when the maker cannot dokan_add_product: the answer is checked → author_failed, and the
  // variations and the translation wait (a variation keeps the author it is created with); a retry asks again and goes on
  let dokanAnswer = '1';
  const admin = setup({ seed: studioSeed(), env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({ 'PUT dokan/v1/products/900': () => ({ body: { id: 900, post_author: dokanAnswer } }) }) });
  const x = await call(admin.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([x.body.result, x.body.item.error, x.body.item.productId, x.body.item.author], ['error', 'author_failed', 900, 'failed']);
  assertFalse(admin.woo.calls.some((c) => c.path === 'wc/v3/products/900/variations/batch' || c.body?.wpml_language === 'ar'), 'no variation and no translation before the maker');
  assertEquals(admin.db.row('studio_batches', SB).status, 'uploading');
  let m = admin.woo.calls.length;
  await call(admin.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals(admin.woo.calls.slice(m).filter((c) => c.method !== 'GET').map((c) => c.path), ['dokan/v1/products/900'], 'the product is not created again');
  dokanAnswer = '44';
  m = admin.woo.calls.length;
  const y = await call(admin.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([y.body.result, y.body.item.author, y.body.item.authorIds], ['ok', 'ok', [900, 901]]);
  assertEquals(admin.woo.calls.slice(m).filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`),
    ['PUT dokan/v1/products/900', 'POST wc/v3/products/900/variations/batch', 'POST wc/v3/products', 'PUT dokan/v1/products/901'], 'the maker, then the variations, the translation and its maker');
  const nostore = setup({ seed: { ...studioSeed(), studio_batches: [{ ...studioSeed().studio_batches[0], vendor_id: null }] }, env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes() });
  const ns = await call(nostore.deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });
  assertEquals([ns.body.item.author, nostore.woo.calls.some((c) => c.path.startsWith('dokan/'))], ['no_store', false]);
});

const studioSimple = { nameEn: 'Linen Lamp', nameAr: 'أباجورة كتان', serial: 1000, colors: ['BE'], sizes: [], material: 'Linen', categories: [20], images: [`${SB}/1-1.webp`], sale: 900, regular: 1100, stock: 2 };
const simpleSeed = (result: any = null) => { const s = studioSeed(studioSimple); return { ...s, studio_batches: [{ ...s.studio_batches[0], type: 'Simple', result }] }; };
// the batch's maker as the page changes it (studio_batches.vendor_id; null = no maker)
const setMaker = (db: any, woo: number | null) => db.from('studio_batches').update({ vendor_id: woo === null ? null : vendorId(woo) }).eq('id', SB);
// what a run wrote on the site, in order (a maker PUT with the post_author it asked for)
const siteWrites = (woo: any, from: number) => woo.calls.slice(from).filter((c: any) => c.method !== 'GET').map((c: any) => `${c.method} ${c.path}${c.path.startsWith('dokan/') ? ` → ${c.body.post_author}` : ''}`);
const upload = (deps: any) => call(deps, { action: 'studio_upload', batch_id: SB, index: 0 }, { jwt: 'jwt-padd' });

Deno.test('studio_upload: the maker stays on the result with the ids it took (authorOwner); the batch\'s maker changed with no variation made → a retry asks Dokan again for the new maker, on the product and its translation; a result from before authorOwner counts as the batch\'s maker', async () => {
  const { woo, db, deps } = setup({ seed: simpleSeed(), routes: studioRoutes(), env: WP_ENV, storage: STUDIO_FILES });
  const first = await upload(deps);
  assertEquals([first.body.item.author, first.body.item.authorOwner, first.body.item.authorIds], ['ok', 44, [900, 901]]);
  await setMaker(db, 2376);
  let n = woo.calls.length;
  const moved = await upload(deps);
  assertEquals(siteWrites(woo, n), ['PUT dokan/v1/products/900 → 2376', 'PUT dokan/v1/products/901 → 2376'], 'nothing made again; the new maker on both');
  assertEquals([moved.body.result, moved.body.item.author, moved.body.item.authorOwner, moved.body.item.authorIds], ['ok', 'ok', 2376, [900, 901]]);
  assertEquals([db.row('studio_batches', SB).status, db.row('studio_batches', SB).result.items[0].authorOwner], ['done', 2376]);
  n = woo.calls.length;
  await upload(deps);
  assertEquals(siteWrites(woo, n), [], 'the same maker: a retry writes nothing');
  // woo-sync v32 kept the ids without their maker: they count as the batch's maker (nothing asked again), and it is written
  const old = simpleSeed({ items: [{ sku: 'IBTARBE1000', productId: 900, arId: 901, media: { [`${SB}/1-1.webp`]: 7001 }, authorIds: [900, 901], author: 'ok', arAttrs: 'ok', wooBrand: 4363, error: null }] });
  const v32 = setup({ seed: old, routes: studioRoutes(), env: WP_ENV, storage: STUDIO_FILES });
  const l = await upload(v32.deps);
  assertEquals([siteWrites(v32.woo, 0), l.body.item.author, l.body.item.authorOwner], [[], 'ok', 44]);
});

Deno.test('studio_upload: the batch\'s maker changed after the variations were made → maker_changed and nothing written (Dokan cannot move a variation: the product stays whole on its maker), the record kept until the maker is back; a maker with no store keeps it too', async () => {
  const { woo, db, deps } = setup({ seed: studioSeed(), routes: studioRoutes(), env: WP_ENV, storage: STUDIO_FILES });
  assertEquals((await upload(deps)).body.item.variations, { done: 2, failed: 0 });
  await setMaker(db, 2376);
  let n = woo.calls.length;
  const x = await upload(deps);
  assertEquals(siteWrites(woo, n), [], 'no maker PUT, nothing made again');
  assertEquals([x.body.result, x.body.item.error, x.body.item.author, x.body.item.authorOwner, x.body.item.authorIds, x.body.item.productId], ['error', 'maker_changed', 'failed', 44, [900, 901], 900], 'never author ok; the record is the site\'s');
  assertEquals(db.row('studio_batches', SB).status, 'uploading');
  n = woo.calls.length;
  assertEquals([(await upload(deps)).body.item.error, siteWrites(woo, n)], ['maker_changed', []], 'asked again: the same answer, the record not overwritten');
  await setMaker(db, null);
  const ns = await upload(deps);
  assertEquals([ns.body.item.author, ns.body.item.error, ns.body.item.authorOwner], ['no_store', null, 44]);
  await setMaker(db, 44);
  n = woo.calls.length;
  const back = await upload(deps);
  assertEquals([siteWrites(woo, n), back.body.result, back.body.item.author, back.body.item.error], [[], 'ok', 'ok', null], 'the maker back: whole again, nothing written');
  assertEquals(db.row('studio_batches', SB).status, 'done');
  // variations made while the product had no maker (it did not stick, then a maker with no store): theirs is none, so a
  // maker set afterwards is maker_changed too — never a product moved away from its variations
  let answer = '1';
  const z = setup({ seed: studioSeed(), env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({ 'PUT dokan/v1/products/900': () => ({ body: { id: 900, post_author: answer } }) }) });
  assertEquals([(await upload(z.deps)).body.item.error, z.db.row('studio_batches', SB).result.items[0].authorOwner], ['author_failed', 44]);
  await setMaker(z.db, null);
  const ns2 = await upload(z.deps);
  assertEquals([ns2.body.item.author, ns2.body.item.variations, ns2.body.item.authorOwner, ns2.body.item.authorIds], ['no_store', { done: 2, failed: 0 }, null, []]);
  await setMaker(z.db, 44); answer = '44';
  n = z.woo.calls.length;
  const late = await upload(z.deps);
  assertEquals([late.body.item.error, late.body.item.author, siteWrites(z.woo, n)], ['maker_changed', 'failed', []]);
});

// the SKU (decision 2): fixed with the product. The batch's brand as the page (or a member's direct write) changes it, a brand
// renamed on the vendors page, and the item as the page saves it.
const BRAND_B = '00000000-0000-4000-8000-00000000b002';
const twoBrands = (s: any) => ({ ...s, brands: [...s.brands, { id: BRAND_B, name: 'Bian eg', code: 'B' }] });
const setBrand = (db: any, id: string) => db.from('studio_batches').update({ brand_id: id }).eq('id', SB);
const renameBrand = (db: any, name: string) => db.from('brands').update({ name }).eq('id', BRAND);
const setItem = (db: any, item: any) => db.from('studio_batches').update({ state: { items: [item] } }).eq('id', SB);

Deno.test('studio_upload: the SKU stays the one the product was made with — the batch\'s brand changed (another brand, or its name to other letters) → brand_changed and nothing written while the variations wait, the record\'s SKU kept; the same letters → the retry goes on, the variations with the product\'s SKU', async () => {
  let answer = '1';
  const { woo, db, deps } = setup({ seed: twoBrands(studioSeed()), env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({ 'PUT dokan/v1/products/900': () => ({ body: { id: 900, post_author: answer } }) }) });
  const first = await upload(deps);
  assertEquals([first.body.item.error, first.body.item.sku, first.body.item.variations], ['author_failed', 'IBTAR0999', undefined], 'the product made, its variations wait for the maker');
  await setBrand(db, BRAND_B); answer = '44';
  let n = woo.calls.length;
  const x = await upload(deps);
  assertEquals(siteWrites(woo, n), [], 'no image, no maker, no variation, no translation');
  assertEquals([x.body.result, x.body.item.error, x.body.item.sku, x.body.item.productId, x.body.item.variations], ['error', 'brand_changed', 'IBTAR0999', 900, undefined]);
  assertEquals([db.row('studio_batches', SB).status, db.row('studio_batches', SB).result.items[0].sku], ['uploading', 'IBTAR0999'], 'the site\'s SKU stays on the record (never IBTBI0999)');
  await setBrand(db, BRAND); await renameBrand(db, 'Crafty Art'); // the same brand, renamed: CR
  n = woo.calls.length;
  assertEquals([(await upload(deps)).body.item.error, siteWrites(woo, n)], ['brand_changed', []]);
  await renameBrand(db, 'ART & Craft Studio'); // renamed again, the same letters
  n = woo.calls.length;
  const back = await upload(deps);
  assertEquals([back.body.result, back.body.item.error, back.body.item.author, back.body.item.sku], ['ok', null, 'ok', 'IBTAR0999']);
  assertEquals(siteWrites(woo, n), ['PUT dokan/v1/products/900 → 44', 'POST wc/v3/products/900/variations/batch', 'POST wc/v3/products', 'PUT dokan/v1/products/901 → 44']);
  assertEquals(woo.calls.find((c) => c.path === 'wc/v3/products/900/variations/batch')!.body.create.map((v: any) => v.sku), ['IBTARBE0999', 'IBTARBK0999'], 'the variations under their product\'s SKU');
  assertEquals(db.row('studio_batches', SB).status, 'done');
  // a product made on v33 (no wooBrand on its result yet) whose batch went to another brand: refused before the WooCommerce
  // brand a retry would add (decision 5) — never the new brand's on a product made with the old one's SKU
  const old = simpleSeed({ items: [{ sku: 'IBTARBE1000', productId: 900, arId: 901, media: { [`${SB}/1-1.webp`]: 7001 }, authorIds: [900, 901], authorOwner: 44, author: 'ok', arAttrs: 'ok', error: null }] });
  const v33 = setup({ seed: { ...twoBrands(old), woo_brands: [{ id: 77, name: 'Bian eg', slug: 'bian-eg' }] }, routes: studioRoutes(), env: WP_ENV, storage: STUDIO_FILES });
  await setBrand(v33.db, BRAND_B);
  const r = await upload(v33.deps);
  assertEquals([r.body.item.error, r.body.item.sku, r.body.item.wooBrand, siteWrites(v33.woo, 0)], ['brand_changed', 'IBTARBE1000', undefined, []], 'no brands PUT either');
});

Deno.test('studio_upload: once the product is made, an item that builds another SKU for the rest (a Simple\'s color, the serial) → sku_changed and nothing written, until it builds the product\'s again; before the product is made a retry builds it from the batch as it is (another brand\'s letters)', async () => {
  let answer = '1';
  const { woo, db, deps } = setup({ seed: simpleSeed(), env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({ 'PUT dokan/v1/products/900': () => ({ body: { id: 900, post_author: answer } }) }) });
  assertEquals([(await upload(deps)).body.item.error, db.row('studio_batches', SB).result.items[0].sku], ['author_failed', 'IBTARBE1000']);
  answer = '44';
  for (const [patch, sku] of [[{ colors: ['BK'] }, 'IBTARBK1000'], [{ serial: 1005 }, 'IBTARBE1005']] as const) {
    await setItem(db, { ...studioSimple, ...patch });
    const n = woo.calls.length;
    const r = await upload(deps);
    assertEquals([r.body.item.error, r.body.item.sku, siteWrites(woo, n)], ['sku_changed', 'IBTARBE1000', []], `the item builds ${sku}`);
  }
  await setItem(db, studioSimple);
  const n = woo.calls.length;
  const ok = await upload(deps);
  assertEquals([ok.body.result, ok.body.item.author, siteWrites(woo, n)], ['ok', 'ok', ['PUT dokan/v1/products/900 → 44', 'POST wc/v3/products', 'PUT dokan/v1/products/901 → 44']]);
  // the site refused the product (no productId): the SKU is not the site's yet
  let refuse = true;
  const en = (c: any) => (c.body.wpml_language === 'ar' ? { body: { id: 901, lang: 'ar', translations: { en: 900, ar: 901 } } } : { body: wooProduct(900, 44, { sku: c.body.sku }) });
  const nm = setup({ seed: twoBrands(simpleSeed()), env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({
    'POST wc/v3/products': (c: any) => (refuse ? { status: 400, body: { code: 'product_invalid_sku', message: 'Invalid or duplicated SKU.' } } : en(c)) }) });
  assertEquals((await upload(nm.deps)).body.item.error, 'product_invalid_sku');
  await setBrand(nm.db, BRAND_B); refuse = false;
  const made = await upload(nm.deps);
  assertEquals([made.body.result, made.body.item.sku, nm.db.row('studio_batches', SB).result.items[0].sku], ['ok', 'IBTBIBE1000', 'IBTBIBE1000']);
  assertEquals(nm.woo.calls.filter((c) => c.method === 'POST' && c.path === 'wc/v3/products' && c.body.wpml_language === 'en').map((c) => c.body.sku), ['IBTARBE1000', 'IBTBIBE1000']);
});

Deno.test('studio_upload (decision 5 + the brand in both places): the site\'s WooCommerce brand named like the batch\'s («@Art-craft» = «Art Craft») goes with the product, not its translation; none → made on the site first (term_exists = its id; two alike = unset; a refusal never stops the product); a product made before gets it on a retry, once', async () => {
  const seed = { ...studioSeed(), brands: [{ id: BRAND, name: '@Art-craft', code: 'A' }], woo_brands: [{ id: 4363, name: 'Art Craft', slug: 'art-craft' }, { id: 5, name: 'Lusso', slug: 'lusso' }] };
  const { woo, deps } = setup({ seed, routes: studioRoutes(), env: WP_ENV, storage: STUDIO_FILES });
  const r = await upload(deps);
  const [en, ar] = woo.calls.filter((c) => c.method === 'POST' && c.path === 'wc/v3/products');
  assertEquals([en.body.brands, ar.body.brands, r.body.item.wooBrand, r.body.result], [[{ id: 4363 }], undefined, 4363, 'ok']);
  // the brand in both places (the owner 15 Nov, comments plan decision 81): no such brand on the site → it is made there under the
  // brand's own name, before the product, which takes it; the mirror gets its row; a retry makes nothing again
  const lusso = [{ id: 5, name: 'Lusso', slug: 'lusso' }];
  const none = setup({ seed: { ...studioSeed(), woo_brands: lusso }, routes: studioRoutes({ 'POST wc/v3/products/brands': (c: any) => ({ body: { id: 4400, name: c.body.name, slug: 'art-craft' } }) }), env: WP_ENV, storage: STUDIO_FILES });
  const n = await upload(none.deps);
  const enN = none.woo.calls.find((c) => c.method === 'POST' && c.path === 'wc/v3/products')!;
  const brandPost = none.woo.calls.find((c) => c.path === 'wc/v3/products/brands')!;
  assertEquals([brandPost.body, enN.body.brands, n.body.item.wooBrand, n.body.item.wooBrandNew, n.body.result], [{ name: 'Art Craft' }, [{ id: 4400 }], 4400, true, 'ok']);
  assert(none.woo.calls.indexOf(brandPost) < none.woo.calls.indexOf(enN), 'the brand before the product');
  assertEquals(none.db.rows('woo_brands').map((b: any) => [b.id, b.name]), [[5, 'Lusso'], [4400, 'Art Craft']], 'the mirror');
  const again = none.woo.calls.length;
  await upload(none.deps);
  assertEquals(siteWrites(none.woo, again), [], 'a retry makes no brand and writes nothing');
  // there already but not in the mirror: the site answers term_exists with its id, which the product takes
  const exists = setup({ seed: { ...studioSeed(), woo_brands: lusso }, env: WP_ENV, storage: STUDIO_FILES,
    routes: studioRoutes({ 'POST wc/v3/products/brands': { status: 400, body: { code: 'term_exists', message: 'x', data: { status: 400, resource_id: 4363 } } } }) });
  const ex = await upload(exists.deps);
  assertEquals([exists.woo.calls.find((c) => c.method === 'POST' && c.path === 'wc/v3/products')!.body.brands, ex.body.item.wooBrand, ex.body.item.wooBrandNew], [[{ id: 4363 }], 4363, undefined]);
  // two brands of the site named like it: none is made, the product goes up with the attribute only and the report says so
  const two = setup({ seed: { ...studioSeed(), woo_brands: [{ id: 7, name: 'Art Craft', slug: 'art-craft' }, { id: 8, name: 'art-craft', slug: 'art-craft-2' }] }, routes: studioRoutes(), env: WP_ENV, storage: STUDIO_FILES });
  const tw = await upload(two.deps);
  assertEquals([two.woo.calls.some((c) => c.path === 'wc/v3/products/brands'), 'brands' in two.woo.calls.find((c) => c.method === 'POST' && c.path === 'wc/v3/products')!.body, tw.body.item.wooBrand, tw.body.result], [false, false, null, 'ok']);
  // the site refusing the new brand never stops the product: it goes up with the attribute, and a retry asks again
  const refused = setup({ seed: { ...studioSeed(), woo_brands: lusso }, routes: studioRoutes({ 'POST wc/v3/products/brands': { status: 500, body: { code: 'x' } } }), env: WP_ENV, storage: STUDIO_FILES });
  const rf = await upload(refused.deps);
  assertEquals(['brands' in refused.woo.calls.find((c) => c.method === 'POST' && c.path === 'wc/v3/products')!.body, rf.body.item.wooBrand, rf.body.result], [false, null, 'ok']);
  // a product that went up while the site had no such brand takes it on a retry, once
  const late = setup({ seed: { ...simpleSeed({ items: [{ sku: 'IBTARBE1000', productId: 900, arId: 901, media: { [`${SB}/1-1.webp`]: 7001 }, authorIds: [900, 901], authorOwner: 44, author: 'ok', arAttrs: 'ok', wooBrand: null, error: null }] }), woo_brands: lusso }, env: WP_ENV, storage: STUDIO_FILES,
    routes: studioRoutes({ 'POST wc/v3/products/brands': (c: any) => ({ body: { id: 4400, name: c.body.name, slug: 'art-craft' } }), 'PUT wc/v3/products/900': (c: any) => ({ body: { id: 900, brands: c.body.brands } }) }) });
  const lt = await upload(late.deps);
  assertEquals([siteWrites(late.woo, 0), late.woo.calls.find((c) => c.method === 'PUT')!.body, lt.body.item.wooBrand], [['POST wc/v3/products/brands', 'PUT wc/v3/products/900'], { brands: [{ id: 4400 }] }, 4400]);
  const old = simpleSeed({ items: [{ sku: 'IBTARBE1000', productId: 900, arId: 901, media: { [`${SB}/1-1.webp`]: 7001 }, authorIds: [900, 901], authorOwner: 44, author: 'ok', arAttrs: 'ok', error: null }] });
  const v33 = setup({ seed: { ...old, woo_brands: [{ id: 4363, name: 'Art Craft', slug: 'art-craft' }] }, env: WP_ENV, storage: STUDIO_FILES,
    routes: studioRoutes({ 'PUT wc/v3/products/900': (c: any) => ({ body: { id: 900, brands: c.body.brands } }) }) });
  const l = await upload(v33.deps);
  assertEquals([siteWrites(v33.woo, 0), v33.woo.calls.find((c) => c.method === 'PUT')!.body, l.body.item.wooBrand], [['PUT wc/v3/products/900'], { brands: [{ id: 4363 }] }, 4363]);
  const m = v33.woo.calls.length;
  await upload(v33.deps);
  assertEquals(siteWrites(v33.woo, m), [], 'once');
});

Deno.test('studio_upload (the owner, 2 Nov): a size typed as numbers gets «cm» / «سم»; an Arabic term the site lacks is made as the English term\'s translation (lang ar + translation_of) before the translation is posted; a translation made before this gets its attributes on a retry (the terms, one PUT), once; a term the site refuses → arAttrs partial, never the item\'s error', async () => {
  const posts: any[] = [];
  const made = { 3: [] as any[], 13: [] as any[] };
  // the site answers by language (lang=ar): the Arabic size and brand terms are missing, the English ones are there
  const routes = studioRoutes({
    'GET wc/v3/products/attributes/3/terms': (c: any) => ({ body: c.query.lang === 'ar' ? [TERMS[3][1], ...made[3]] : [TERMS[3][0], { id: 5635, name: '40×50 cm' }] }),
    'GET wc/v3/products/attributes/13/terms': (c: any) => ({ body: c.query.lang === 'ar' ? made[13] : [TERMS[13][0]] }),
    'POST wc/v3/products/attributes/3/terms': (c: any) => { posts.push([3, c.body]); const t = { id: 5700, name: c.body.name }; made[3].push(t); return { body: t }; },
    'POST wc/v3/products/attributes/13/terms': (c: any) => { posts.push([13, c.body]); const t = { id: 5701, name: c.body.name }; made[13].push(t); return { body: t }; },
  });
  const sized = studioSeed({ ...studioSimple, sizes: ['40×50'] });
  const { woo, deps } = setup({ seed: { ...sized, studio_batches: [{ ...sized.studio_batches[0], type: 'Simple' }] }, routes, env: WP_ENV, storage: STUDIO_FILES });
  const r = await upload(deps);
  assertEquals(r.body.result, 'ok');
  const [en, ar] = woo.calls.filter((c) => c.method === 'POST' && c.path === 'wc/v3/products');
  assertEquals(en.body.attributes.find((a: any) => a.id === 3).options, ['40×50 cm'], 'the English size with cm');
  assertEquals(ar.body.attributes.map((a: any) => [a.id, a.options]), [[12, ['بيج']], [3, ['40×50 سم']], [15, ['Linen']], [13, ['Art Craft']]], 'the Arabic size with سم, the color in Arabic, the rest as typed');
  // the Arabic terms made: the size (its English term 5635 found by name) and the brand (3055) — the color and the material had theirs
  assertEquals(posts, [[3, { name: '40×50 سم', lang: 'ar', translation_of: 5635 }], [13, { name: 'Art Craft', lang: 'ar', translation_of: 3055 }]]);
  assertEquals(r.body.item.arAttrs, 'ok');
  const termsBefore = woo.calls.findIndex((c) => c.method === 'POST' && c.path.endsWith('/terms')) < woo.calls.indexOf(ar);
  assert(termsBefore, 'the terms before the translation is posted');
  // a translation from before this (no arAttrs on the result): the terms, then the attributes on the translation; a second retry writes nothing
  const old = simpleSeed({ items: [{ sku: 'IBTARBE1000', productId: 900, arId: 901, media: { [`${SB}/1-1.webp`]: 7001 }, authorIds: [900, 901], authorOwner: 44, author: 'ok', wooBrand: 4363, error: null }] });
  const prior = setup({ seed: old, env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({ 'PUT wc/v3/products/901': (c: any) => ({ body: { id: 901, attributes: c.body.attributes } }) }) });
  const p = await upload(prior.deps);
  assertEquals([siteWrites(prior.woo, 0), p.body.item.arAttrs], [['PUT wc/v3/products/901'], 'ok']);
  assertEquals(prior.woo.calls.find((c) => c.method === 'PUT' && c.path === 'wc/v3/products/901')!.body, { attributes: [{ id: 12, visible: true, variation: false, options: ['بيج'] }, { id: 15, visible: true, variation: false, options: ['Linen'] }, { id: 13, visible: true, variation: false, options: ['Art Craft'] }] });
  const m = prior.woo.calls.length;
  await upload(prior.deps);
  assertEquals(siteWrites(prior.woo, m), [], 'once');
  // the site refusing a term: the translation still gets its attributes, arAttrs says partial, the item is ok
  const refused = setup({ seed: old, env: WP_ENV, storage: STUDIO_FILES, routes: studioRoutes({
    'GET wc/v3/products/attributes/13/terms': (c: any) => ({ body: c.query.lang === 'ar' ? [] : [TERMS[13][0]] }),
    'POST wc/v3/products/attributes/13/terms': { status: 400, body: { code: 'rest_invalid_param', message: 'Invalid parameter(s): lang' } },
    'PUT wc/v3/products/901': (c: any) => ({ body: { id: 901, attributes: c.body.attributes } }) }) });
  const rf = await upload(refused.deps);
  assertEquals([rf.body.result, rf.body.item.error, rf.body.item.arAttrs, siteWrites(refused.woo, 0)], ['ok', null, 'partial', ['POST wc/v3/products/attributes/13/terms', 'PUT wc/v3/products/901']]);
});

Deno.test('category_create (phase 5.2): products.add; the English category then its Arabic translation; woo_categories written; names with tags refused', async () => {
  // the site keeps the slug it is given (WPML lets two languages share one — Safwat 22 Dec, category-ai decision 1)
  const routes = { 'POST wc/v3/products/categories': (c: any) => ({ body: c.body.wpml_language === 'ar' ? { id: 81, name: c.body.name, slug: c.body.slug ?? 'ar-81', parent: 0 } : { id: 80, name: c.body.name, slug: 'lamps', parent: c.body.parent } }) };
  const { woo, db, deps } = setup({ routes, env: PUSH_ON });
  assertEquals((await call(deps, { action: 'category_create', name_en: 'Lamps' }, { jwt: 'jwt-pedit' })).res.status, 401);
  assertEquals((await call(deps, { action: 'category_create', name_en: '<b>x</b>' }, { jwt: 'jwt-padd' })).res.status, 400);
  const { body } = await call(deps, { action: 'category_create', name_en: 'Lamps', name_ar: 'أباجورات', parent: 15 }, { jwt: 'jwt-padd' });
  assertEquals([body.result, body.id, body.ar_id, body.ar_slug, body.slug], ['ok', 80, 81, 'same', 'lamps']);
  assertEquals(woo.calls.filter((c) => c.method === 'POST').map((c) => c.body), [{ name: 'Lamps', parent: 15, lang: 'en', wpml_language: 'en' }, { name: 'أباجورات', slug: 'lamps', lang: 'ar', wpml_language: 'ar', translation_of: 80 }]); // the parent says no translation: WPML places it; the English term's slug as the site answered it
  assertEquals(db.rows('woo_categories').map((c) => [c.id, c.ar_id]), [[80, 81]], 'B4: the English term only — the mirror is the default language\'s list; its Arabic twin right away (category-delete plan decision 1)');
  // decision 56: a sub-category's Arabic translation goes under the parent's Arabic translation
  const sub = setup({ routes: { ...routes, 'GET wc/v3/products/categories/15': { body: { id: 15, name: 'Home', parent: 0, translations: { en: 15, ar: 16 } } } }, env: PUSH_ON });
  await call(sub.deps, { action: 'category_create', name_en: 'Lamps', name_ar: 'أباجورات', parent: 15 }, { jwt: 'jwt-padd' });
  assertEquals(sub.woo.calls.map((c) => [c.method, c.path]), [['POST', 'wc/v3/products/categories'], ['GET', 'wc/v3/products/categories/15'], ['POST', 'wc/v3/products/categories']]);
  assertEquals(sub.woo.calls[2].body, { name: 'أباجورات', slug: 'lamps', lang: 'ar', wpml_language: 'ar', translation_of: 80, parent: 16 });
  // a top category: no read of a parent
  const top = setup({ routes, env: PUSH_ON });
  await call(top.deps, { action: 'category_create', name_en: 'Gifts', name_ar: 'هدايا' }, { jwt: 'jwt-padd' });
  assertEquals(top.woo.calls.map((c) => c.method), ['POST', 'POST']);
});

// ---------------------------------------------------------------- B4: the categories tab (the owner, 11 Nov)

// a WebP's first bytes (RIFF....WEBP) and anything else, as the page sends them (base64)
const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
const WEBP = b64([0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 1, 2, 3, 4]);
const NOT_IMAGE = b64([...new TextEncoder().encode('<svg onload=alert(1)>')]);
const catEn = (extra: any = {}) => ({ id: 80, name: 'Lamps', slug: 'lamps', parent: 15, count: 0, image: null, translations: { en: 80, ar: 81 }, ...extra });
const catAr = (extra: any = {}) => ({ id: 81, name: 'أباجورات', slug: 'ar-81', parent: 16, count: 0, image: null, translations: { en: 80, ar: 81 }, ...extra });
// WPML answers the Arabic term only when asked in Arabic (else it hands the English one back — never written on then)
const arRoute = (ar: any) => (c: any) => ({ body: c.query.lang === 'ar' ? ar : catEn() });
const wooWrites = (woo: any) => woo.calls.filter((c: any) => c.method !== 'GET').map((c: any) => `${c.method} ${c.path}${Object.keys(c.query).length ? '?' + new URLSearchParams(c.query) : ''}`);

Deno.test('B4 category_create: a square image (base64, checked by its bytes) → wp/v2/media → `image: { id }` on the English term and its translation; not an image → 400 before any call; no Application Password → media_refused, no category', async () => {
  const routes = { 'POST wp/v2/media': { body: { id: 700, source_url: 'https://woo.test/cat.webp' } },
    'POST wc/v3/products/categories': (c: any) => ({ body: c.body.wpml_language === 'ar' ? { id: 81, name: c.body.name, slug: c.body.slug, parent: 0 } : { id: 80, name: c.body.name, slug: 'decor', parent: 0, image: { id: 700, src: 'https://woo.test/cat.webp' } } }) };
  const bad = setup({ routes, env: WP_ENV });
  const r400 = await call(bad.deps, { action: 'category_create', name_en: 'Decor', image: { data: NOT_IMAGE } }, { jwt: 'jwt-padd' });
  assertEquals([r400.res.status, r400.body.field, bad.woo.calls.length], [400, 'image', 0]);
  assertEquals((await call(bad.deps, { action: 'category_create', name_en: 'Decor', image: 'x' }, { jwt: 'jwt-padd' })).res.status, 400);
  const { woo, db, deps } = setup({ routes, env: WP_ENV });
  const { body } = await call(deps, { action: 'category_create', name_en: 'Decor', name_ar: 'ديكور', image: { data: WEBP } }, { jwt: 'jwt-padd' });
  assertEquals([body.result, body.id, body.ar_id, body.image], ['ok', 80, 81, 'https://woo.test/cat.webp']);
  assertEquals(woo.calls.map((c) => `${c.method} ${c.path}`), ['POST wp/v2/media', 'POST wc/v3/products/categories', 'POST wc/v3/products/categories']);
  assertEquals([woo.calls[0].body, woo.calls[0].headers['content-type'], /^attachment; filename="category-Decor-\d+\.webp"$/.test(woo.calls[0].headers['content-disposition'])], [{ bytes: 20 }, 'image/webp', true]);
  assertEquals([woo.calls[1].body.image, woo.calls[2].body.image], [{ id: 700 }, { id: 700 }]);
  assertEquals(db.rows('woo_categories').map((c) => c.id), [80]);
  assertEquals(db.rows('woo_sync_log').at(-1).detail, { ar: 81, image: true, ar_slug: 'same' });
  assertEquals(woo.calls[2].body.slug, 'decor', 'category-ai decision 1: the translation takes the English slug');
  const noPass = setup({ routes, env: PUSH_ON });
  const np = await call(noPass.deps, { action: 'category_create', name_en: 'Decor', image: { data: WEBP } }, { jwt: 'jwt-padd' });
  assertEquals([np.body.result, np.body.reason, noPass.woo.calls.length, noPass.db.rows('woo_categories').length], ['error', 'media_refused', 0, 0]);
});

Deno.test('B4 category_get: products.add (never products.edit or the sync secret); the English term and its Arabic translation read with lang=ar — names, parent, count, the https image only; a translation that is not linked → ar null; 404 → not_found; nothing written', async () => {
  const routes = { 'GET wc/v3/products/categories/80': { body: catEn({ count: 3, image: { id: 700, src: 'https://woo.test/lamps.webp', name: 'x' }, description: 'kept out' }) }, 'GET wc/v3/products/categories/81': arRoute(catAr({ image: { src: 'http://woo.test/plain.webp' } })) };
  const { woo, db, deps } = setup({ routes });
  assertEquals((await call(deps, { action: 'category_get', id: 80 }, { jwt: 'jwt-pedit' })).res.status, 401);
  assertEquals((await call(deps, { action: 'category_get', id: 80 })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'category_get', id: 'x' }, { jwt: 'jwt-padd' })).res.status, 400);
  const { body } = await call(deps, { action: 'category_get', id: 80 }, { jwt: 'jwt-padd' });
  assertEquals(body, { action: 'category_get', result: 'ok', category: { id: 80, name: 'Lamps', parent: 15, count: 3, image: 'https://woo.test/lamps.webp' }, ar: { id: 81, name: 'أباجورات', parent: 16, count: 0, image: null } });
  assertEquals(woo.calls.map((c) => [c.path, c.query]), [['wc/v3/products/categories/80', {}], ['wc/v3/products/categories/81', { lang: 'ar' }]]);
  const loose = setup({ routes: { ...routes, 'GET wc/v3/products/categories/81': { body: catEn() } } });
  assertEquals((await call(loose.deps, { action: 'category_get', id: 80 }, { jwt: 'jwt-padd' })).body.ar, null, 'WPML handed the English term back: no translation');
  const gone = setup({ routes: {} });
  assertEquals((await call(gone.deps, { action: 'category_get', id: 80 }, { jwt: 'jwt-padd' })).res.status, 404);
  assertEquals([db.writes().length, db.rows('woo_sync_log').length], [0, 0]);
});

Deno.test('category_order (comments decision 56): one parent\'s children in the dragged order → WooCommerce menu_order 1, 2, 3 … in one batch with only the categories whose number changes, the Arabic terms after them (lang=ar, soft); the list must be the mirror\'s children of that parent (409 stale); products.add; the switch off → skipped; the mirror follows', async () => {
  const mirror = [{ id: 15, name: 'Home', slug: 'home', parent_id: null }, { id: 80, name: 'Lamps', slug: 'lamps', parent_id: 15 }, { id: 82, name: 'Vases', slug: 'vases', parent_id: 15 }, { id: 84, name: 'Rugs', slug: 'rugs', parent_id: 15 }, { id: 20, name: 'Gifts', slug: 'gifts', parent_id: null }];
  const site = (o: Record<number, number>) => [{ id: 80, name: 'Lamps', slug: 'lamps', parent: 15, menu_order: o[80] ?? 0, translations: { en: 80, ar: 81 } }, { id: 82, name: 'Vases', slug: 'vases', parent: 15, menu_order: o[82] ?? 0, translations: { en: 82, ar: 83 } }, { id: 84, name: 'Rugs', slug: 'rugs', parent: 15, menu_order: o[84] ?? 0, translations: { en: 84 } }];
  const batch = (c: any) => ({ body: { update: c.body.update.map((u: any) => ({ id: u.id, menu_order: u.menu_order })) } });
  const routes = { 'GET wc/v3/products/categories': { body: site({ 84: 1 }) }, 'POST wc/v3/products/categories/batch': batch };
  const off = setup({ seed: { woo_categories: mirror }, routes });
  assertEquals([(await call(off.deps, { action: 'category_order', parent: 15, ids: [84, 80, 82] }, { jwt: 'jwt-padd' })).body.reason, off.woo.calls.length], ['push_disabled', 0]);
  const { woo, db, deps } = setup({ seed: { woo_categories: mirror }, routes, env: PUSH_ON });
  assertEquals((await call(deps, { action: 'category_order', parent: 15, ids: [84, 80, 82] }, { jwt: 'jwt-pedit' })).res.status, 401, 'products.edit alone');
  assertEquals((await call(deps, { action: 'category_order', parent: 15, ids: [84, 80, 82] })).res.status, 401, 'never the sync secret');
  for (const [body, field] of [[{ parent: 'x', ids: [80, 82] }, 'parent'], [{ parent: 15, ids: [80] }, 'ids'], [{ parent: 15, ids: [80, 80, 82] }, 'ids'], [{ parent: 15, ids: [80, 'b'] }, 'ids'], [{ parent: 15 }, 'ids']] as [any, string][]) assertEquals((await call(deps, { action: 'category_order', ...body }, { jwt: 'jwt-padd' })).body.field, field);
  // not that parent's children as the mirror has them: one missing, one of another parent, the wrong parent
  for (const body of [{ parent: 15, ids: [80, 82] }, { parent: 15, ids: [80, 82, 20] }, { parent: 20, ids: [80, 82, 84] }]) { const r = await call(deps, { action: 'category_order', ...body }, { jwt: 'jwt-padd' }); assertEquals([r.res.status, r.body.error], [409, 'stale']); }
  assertEquals(woo.calls.length, 0, 'nothing asked of the site so far');
  // Rugs stays first (already 1 on the site): only the two that move are written; their Arabic terms take the same numbers
  const { res, body } = await call(deps, { action: 'category_order', parent: 15, ids: [84, 82, 80] }, { jwt: 'jwt-padd' });
  assertEquals([res.status, body.result, body.count, body.moved, body.ar], [200, 'ok', 3, 2, 'ok']);
  assertEquals(woo.calls.map((c) => [c.method, c.path, c.query]), [['GET', 'wc/v3/products/categories', { include: '84,82,80', per_page: '100' }], ['POST', 'wc/v3/products/categories/batch', {}], ['POST', 'wc/v3/products/categories/batch', { lang: 'ar' }]]);
  assertEquals(woo.calls.filter((c) => c.method === 'POST').map((c) => c.body), [{ update: [{ id: 80, menu_order: 3 }, { id: 82, menu_order: 2 }] }, { update: [{ id: 81, menu_order: 3 }, { id: 83, menu_order: 2 }] }]);
  assertEquals(db.rows('woo_categories').filter((c: any) => c.parent_id === 15).map((c: any) => [c.id, c.menu_order]).sort((a: any, b: any) => a[1] - b[1]), [[84, 1], [82, 2], [80, 3]]);
  assertEquals(db.rows('woo_categories').find((c: any) => c.id === 80).name, 'Lamps', 'the names are as they were');
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.action, log.entity_id, log.result, log.detail], ['category_order', '15', 'ok', { count: 3, moved: 2, ar: 'ok' }]);
  // the main categories (parent 0); the same order again: read, nothing written
  const top = setup({ seed: { woo_categories: mirror }, routes: { 'GET wc/v3/products/categories': { body: [{ id: 20, name: 'Gifts', parent: 0, menu_order: 1 }, { id: 15, name: 'Home', parent: 0, menu_order: 2 }] }, 'POST wc/v3/products/categories/batch': batch }, env: PUSH_ON });
  const r2 = await call(top.deps, { action: 'category_order', parent: 0, ids: [20, 15] }, { jwt: 'jwt-padd' });
  assertEquals([r2.body.result, r2.body.moved, r2.body.ar, wooWrites(top.woo)], ['ok', 0, 'none', []]);
  // the site kept another number for one of them: said, the mirror not touched
  const kept = setup({ seed: { woo_categories: mirror }, routes: { ...routes, 'POST wc/v3/products/categories/batch': (c: any) => ({ body: { update: c.body.update.map((u: any) => (u.id === 82 ? { id: 82, error: { code: 'woocommerce_rest_term_invalid' } } : u)) } }) }, env: PUSH_ON });
  const r3 = await call(kept.deps, { action: 'category_order', parent: 15, ids: [84, 82, 80] }, { jwt: 'jwt-padd' });
  assertEquals([r3.res.status, r3.body.error, r3.body.kept], [502, 'woo_kept_order', 1]);
  assertEquals(kept.db.rows('woo_categories').find((c: any) => c.id === 80).menu_order ?? 0, 0);
  // the Arabic batch refused: the English order stands, the answer says so
  const soft = setup({ seed: { woo_categories: mirror }, routes: { ...routes, 'POST wc/v3/products/categories/batch': (c: any) => (c.query.lang === 'ar' ? { status: 500, body: { code: 'internal' } } : batch(c)) }, env: PUSH_ON });
  const r4 = await call(soft.deps, { action: 'category_order', parent: 15, ids: [84, 82, 80] }, { jwt: 'jwt-padd' });
  assertEquals([r4.body.result, r4.body.moved, r4.body.ar === 'ok' || r4.body.ar === 'none'], ['ok', 2, false]);
  // a category the site no longer has: stale, nothing written
  const gone = setup({ seed: { woo_categories: mirror }, routes: { ...routes, 'GET wc/v3/products/categories': { body: site({}).slice(0, 2) } }, env: PUSH_ON });
  const r5 = await call(gone.deps, { action: 'category_order', parent: 15, ids: [84, 82, 80] }, { jwt: 'jwt-padd' });
  assertEquals([r5.res.status, r5.body.error, wooWrites(gone.woo)], [409, 'stale', []]);
});

Deno.test('wooApi.orderCategories (comments decision 56): the categories\' batch route with `update` alone — an id and its menu_order, nothing else passed on; lang=ar for the Arabic terms; a bad list is refused before any request', async () => {
  const woo = fakeWoo({ 'POST wc/v3/products/categories/batch': (c: any) => ({ body: { update: c.body.update } }) });
  const api = wooApi(ENV, woo.fetch);
  await api.orderCategories([{ id: 80, menu_order: 2, name: 'x', delete: true }, { id: '82', menu_order: '1' }]);
  await api.orderCategories([{ id: 81, menu_order: 2 }], 'ar');
  assertEquals(woo.calls.map((c: any) => [c.method, c.path, c.query, c.body]), [['POST', 'wc/v3/products/categories/batch', {}, { update: [{ id: 80, menu_order: 2 }, { id: 82, menu_order: 1 }] }], ['POST', 'wc/v3/products/categories/batch', { lang: 'ar' }, { update: [{ id: 81, menu_order: 2 }] }]]);
  for (const bad of [[], 'x', [{ id: 0, menu_order: 1 }], [{ id: 5, menu_order: -1 }], [{ id: 5 }], Array.from({ length: 101 }, (_, i) => ({ id: i + 1, menu_order: i }))]) {
    let threw = false; try { await api.orderCategories(bad as any); } catch (e) { threw = e instanceof ConfigError; }
    assert(threw, JSON.stringify(bad).slice(0, 40));
  }
  assertEquals(woo.calls.length, 2);
});

Deno.test('before 0108 is applied: the categories are still written — without menu_order, the column asked for once a run; with the column there every row carries it (0 when the site gave none)', async () => {
  const { writeCategories } = await import('../_shared/woo-write.js');
  const stub = (has: boolean) => { const writes: any[] = []; let asked = 0;
    const db = { from: () => ({ select: () => ({ limit: () => { asked += 1; return Promise.resolve(has ? { data: [], error: null } : { data: null, error: { code: '42703', message: 'column woo_categories.menu_order does not exist' } }); } }), upsert: (rows: any[]) => { writes.push(...rows); return Promise.resolve({ data: null, error: null }); } }) };
    return { ctx: { db, now: () => '2026-11-16T00:00:00Z', woo: { scrub: (x: string) => x } } as any, writes, asked: () => asked }; };
  const before = stub(false);
  const r = await writeCategories(before.ctx, [{ id: 5, name: 'A', parent: 0, menu_order: 3 }]); await writeCategories(before.ctx, [{ id: 6, name: 'B', parent: 5, menu_order: 1 }]);
  assertEquals([r.written, before.asked(), before.writes.map((x) => [x.id, 'menu_order' in x, 'ar_id' in x])], [[5], 2, [[5, false, false], [6, false, false]]]); // menu_order (0108) and ar_id (0121), each asked once a run
  const after = stub(true);
  await writeCategories(after.ctx, [{ id: 5, name: 'A', parent: 0, menu_order: 3 }, { id: 6, name: 'B', parent: 5 }, { id: 7, name: 'C', parent: 5, menu_order: 'x' }]);
  assertEquals(after.writes.map((x) => [x.id, x.menu_order]), [[5, 3], [6, 0], [7, 0]]);
});

Deno.test('0121 (the owner 17 Nov): each English category keeps its Arabic translation id — WPML translations.ar, never itself; none = null', async () => {
  const { writeCategories } = await import('../_shared/woo-write.js');
  const writes: any[] = [];
  const db = { from: () => ({ select: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }), upsert: (rows: any[]) => { writes.push(...rows); return Promise.resolve({ data: null, error: null }); } }) };
  const ctx = { db, now: () => '2026-11-17T00:00:00Z', woo: { scrub: (x: string) => x } } as any;
  await writeCategories(ctx, [{ id: 53, name: 'CUSHIONS', parent: 3672, translations: { en: 53, ar: 177 } }, { id: 99, name: 'Solo', parent: 0, translations: { en: 99, ar: 99 } }, { id: 98, name: 'None', parent: 0 }]);
  assertEquals(writes.map((x) => [x.id, x.ar_id]), [[53, 177], [99, null], [98, null]]);
});

Deno.test('B4 category_update: the English name and image, then the linked Arabic translation (lang=ar) — only what changed; a translation not linked is never written; none yet → made under the parent\'s translation; the switch off → skipped with no call', async () => {
  const seed = { woo_categories: [{ id: 80, name: 'Lamps', slug: 'lamps', parent_id: 15 }] };
  const routes = { 'GET wc/v3/products/categories/80': { body: catEn() }, 'GET wc/v3/products/categories/81': arRoute(catAr()),
    'POST wp/v2/media': { body: { id: 701 } },
    'PUT wc/v3/products/categories/80': (c: any) => ({ body: catEn({ ...c.body, image: c.body.image ? { id: 701, src: 'https://woo.test/n.webp' } : null }) }),
    'PUT wc/v3/products/categories/81': (c: any) => ({ body: catAr(c.body) }) };
  const off = setup({ seed, routes });
  assertEquals([(await call(off.deps, { action: 'category_update', id: 80, name_en: 'Lights' }, { jwt: 'jwt-padd' })).body.reason, off.woo.calls.length], ['push_disabled', 0]);
  const { woo, db, deps } = setup({ seed, routes, env: WP_ENV });
  assertEquals((await call(deps, { action: 'category_update', id: 80 }, { jwt: 'jwt-padd' })).body.field, 'nothing');
  assertEquals((await call(deps, { action: 'category_update', id: 80, name_en: 'a<b' }, { jwt: 'jwt-padd' })).res.status, 400);
  assertEquals((await call(deps, { action: 'category_update', id: 80, image: { data: NOT_IMAGE } }, { jwt: 'jwt-padd' })).body.field, 'image');
  assertEquals((await call(deps, { action: 'category_update', id: 80, name_en: 'Lights' }, { jwt: 'jwt-pedit' })).res.status, 401);
  assertEquals(woo.calls.length, 0);
  const { body } = await call(deps, { action: 'category_update', id: 80, name_en: 'Lights', name_ar: 'إضاءة', image: { data: WEBP } }, { jwt: 'jwt-padd' });
  assertEquals([body.result, body.ar, body.image], ['ok', 'ok', 'https://woo.test/n.webp']);
  assertEquals(wooWrites(woo), ['POST wp/v2/media', 'PUT wc/v3/products/categories/80', 'PUT wc/v3/products/categories/81?lang=ar']);
  assertEquals([woo.calls.find((c) => c.path.endsWith('/80') && c.method === 'PUT')!.body, woo.calls.find((c) => c.path.endsWith('/81') && c.method === 'PUT')!.body], [{ name: 'Lights', image: { id: 701 } }, { name: 'إضاءة', image: { id: 701 } }]);
  assertEquals(db.rows('woo_categories').map((c) => [c.id, c.name]), [[80, 'Lights']]);
  assertEquals(db.rows('woo_sync_log').at(-1).detail, { name: true, slug: false, parent: false, image: true, ar: 'ok' });
  assertEquals(db.rows('woo_categories')[0].image_url, 'https://woo.test/n.webp', 'decision 9 (0088): the image goes to the mirror');
  // the same names: nothing sent but the reads
  const same = setup({ seed, routes, env: PUSH_ON });
  assertEquals([(await call(same.deps, { action: 'category_update', id: 80, name_en: 'Lamps', name_ar: 'أباجورات' }, { jwt: 'jwt-padd' })).body.ar, wooWrites(same.woo)], ['ok', []]);
  // WPML hands the English term back for the Arabic id: the translation is left alone
  const loose = setup({ seed, routes: { ...routes, 'GET wc/v3/products/categories/81': { body: catEn() } }, env: PUSH_ON });
  assertEquals([(await call(loose.deps, { action: 'category_update', id: 80, name_ar: 'إضاءة' }, { jwt: 'jwt-padd' })).body.ar, wooWrites(loose.woo)], ['not_linked', []]);
  // no translation yet: made like category_create's, under the parent's Arabic term
  const none = setup({ seed, routes: { ...routes, 'GET wc/v3/products/categories/80': { body: catEn({ translations: { en: 80 } }) }, 'GET wc/v3/products/categories/15': { body: { id: 15, name: 'Home', parent: 0, translations: { en: 15, ar: 16 } } }, 'POST wc/v3/products/categories': { body: catAr({ id: 82 }) } }, env: PUSH_ON });
  assertEquals((await call(none.deps, { action: 'category_update', id: 80, name_ar: 'إضاءة' }, { jwt: 'jwt-padd' })).body.ar, 'made');
  assertEquals(none.db.rows('woo_categories').find((c: any) => c.id === 80).ar_id, 82, 'the twin just made goes to the mirror right away');
  assertEquals(none.woo.calls.find((c) => c.method === 'POST')!.body, { name: 'إضاءة', slug: 'lamps', lang: 'ar', wpml_language: 'ar', translation_of: 80, parent: 16 }); // category-ai decision 1: the English slug
  // the Arabic PUT answered by the English term (WPML mapped the id): its English name goes straight back, the answer says so
  const mapped = setup({ seed, routes: { ...routes, 'PUT wc/v3/products/categories/81': (c: any) => ({ body: catEn(c.body) }) }, env: PUSH_ON });
  assertEquals((await call(mapped.deps, { action: 'category_update', id: 80, name_ar: 'إضاءة' }, { jwt: 'jwt-padd' })).body.ar, 'mismatch');
  assertEquals(mapped.woo.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body]), [['wc/v3/products/categories/81', { name: 'إضاءة' }], ['wc/v3/products/categories/80', { name: 'Lamps' }]]);
  // a category the site no longer has
  const gone = setup({ seed, routes: {}, env: PUSH_ON });
  assertEquals((await call(gone.deps, { action: 'category_update', id: 80, name_en: 'Lights' }, { jwt: 'jwt-padd' })).res.status, 404);
});

Deno.test('B4 category_delete: refused (409, nothing on the site) while a product (any status), a sub-category, a maker\'s main category or a product the site holds uses it; then DELETE force=true on the term and its Arabic translation, and both leave the mirror', async () => {
  const mirror = [{ id: 80, name: 'Lamps', slug: 'lamps', parent_id: 15, ar_id: 81 }, { id: 15, name: 'Home', slug: 'home', parent_id: null }];
  const routes = { 'GET wc/v3/products/categories/80': { body: catEn() }, 'GET wc/v3/products/categories/81': arRoute(catAr()), [CATS]: page([]), 'GET wc/v3/products': page([]),
    'DELETE wc/v3/products/categories/80': { body: { deleted: true } }, 'DELETE wc/v3/products/categories/81': { body: { deleted: true } } };
  const used = async (seed: any, routeOver: any = {}) => { const s = setup({ seed: { woo_categories: mirror, ...seed }, routes: { ...routes, ...routeOver }, env: PUSH_ON }); const r = await call(s.deps, { action: 'category_delete', id: 80 }, { jwt: 'jwt-padd' }); return [r.res.status, r.body.error, r.body.count, wooWrites(s.woo).length, s.db.rows('woo_categories').length]; };
  assertEquals(await used({ products: [{ id: 9, name: 'Desk lamp', status: 'draft', category_ids: [15, 80] }] }), [409, 'has_products', 1, 0, 2]);
  assertEquals(await used({ products: [{ id: 9, name: 'Desk lamp', status: 'trash', category_ids: [80], trashed_at: NOW }] }), [409, 'has_products', 1, 0, 2], 'the trash too');
  // decision 2 (Safwat 22 Dec): a product made in Arabic only sits in the Arabic twin — the page counts it in the category (0121)
  assertEquals(await used({ products: [{ id: 9, name: 'مصباح', status: 'publish', lang: 'ar', category_ids: [81], translation_ids: { ar: 9 } }] }), [409, 'has_products', 1, 0, 2], 'an Arabic-only product');
  assertEquals(await used({ woo_categories: [...mirror, { id: 90, name: 'Desk', slug: 'desk', parent_id: 80 }] }), [409, 'has_children', 1, 0, 3]);
  assertEquals(await used({ vendors: [{ ...vendorRow(44), main_categories: [80] }] }), [409, 'has_makers', 1, 0, 2]);
  assertEquals(await used({}, { [CATS]: (c: any) => (c.query.parent === '80' ? page([{ id: 91, name: 'Shades', parent: 80 }]) : page([])) }), [409, 'has_children', 1, 0, 2]);
  assertEquals((await call(setup({ routes }).deps, { action: 'category_delete', id: 80 }, { jwt: 'jwt-pedit' })).res.status, 401);
  const off = setup({ seed: { woo_categories: mirror }, routes });
  assertEquals([(await call(off.deps, { action: 'category_delete', id: 80 }, { jwt: 'jwt-padd' })).body.reason, off.woo.calls.length], ['push_disabled', 0]);
  const { woo, db, deps } = setup({ seed: { woo_categories: mirror, products: [{ id: 9, name: 'Desk lamp', status: 'publish', category_ids: [15] }, { id: 609, name: 'مصباح مكتب', status: 'publish', lang: 'ar', category_ids: [81], translation_ids: { ar: 609, en: 9 } }] }, routes, env: PUSH_ON });
  const { body } = await call(deps, { action: 'category_delete', id: 80 }, { jwt: 'jwt-padd' });
  assertEquals([body.result, body.ar, body.ar_left], ['ok', 'ok', 0], 'an Arabic translation in the twin in the mirror is no reason (its English product left the category)');
  assertEquals(wooWrites(woo), ['DELETE wc/v3/products/categories/80?force=true', 'DELETE wc/v3/products/categories/81?force=true&lang=ar']);
  assertEquals(woo.calls.find((c) => c.path === CATS.slice(4))!.query, { parent: '80', per_page: '1' });
  assertEquals(woo.calls.filter((c) => c.method === 'GET' && c.path === 'wc/v3/products').map((c) => c.query), [
    { category: '80', status: 'any', lang: 'all', per_page: '100', page: '1' }, { category: '81', status: 'any', lang: 'all', per_page: '100', page: '1' }], 'both terms, any status but the trash, every language');
  assertEquals(db.rows('woo_categories').map((c) => c.id), [15]);
  assertEquals(db.rows('woo_sync_log').at(-1).detail, { ar: 'ok' });
  // gone from the site already: it leaves the mirror, nothing deleted there
  const gone = setup({ seed: { woo_categories: mirror }, routes: {}, env: PUSH_ON });
  assertEquals([(await call(gone.deps, { action: 'category_delete', id: 80 }, { jwt: 'jwt-padd' })).body.gone, gone.db.rows('woo_categories').map((c) => c.id)], [true, [15]]);
  // the translation could not be read (the site errs): nothing deleted anywhere
  const arDown = setup({ seed: { woo_categories: mirror }, routes: { ...routes, 'GET wc/v3/products/categories/81': { status: 500, body: { code: 'internal_server_error' } } }, env: PUSH_ON });
  const ad = await call(arDown.deps, { action: 'category_delete', id: 80 }, { jwt: 'jwt-padd' });
  assertEquals([ad.body.result, wooWrites(arDown.woo), arDown.db.rows('woo_categories').length], ['error', [], 2]);
  // the site refuses the delete: the mirror keeps it
  const refused = setup({ seed: { woo_categories: mirror }, routes: { ...routes, 'DELETE wc/v3/products/categories/80': { status: 500, body: { code: 'term_delete_failed', message: 'x' } } }, env: PUSH_ON });
  const rr = await call(refused.deps, { action: 'category_delete', id: 80 }, { jwt: 'jwt-padd' });
  assertEquals([rr.body.result, rr.body.reason, refused.db.rows('woo_categories').length, wooWrites(refused.woo)], ['error', 'term_delete_failed', 2, ['DELETE wc/v3/products/categories/80?force=true']]);
});

Deno.test('category_delete (Safwat 22 Dec — the category-delete plan decision 2): the site is asked which products are in it, not its counts — a stale count is no reason; a product the site holds in the English term, or one made in Arabic only in the twin, refuses it by name; an Arabic product whose English one left the category goes with the delete (ar_left)', async () => {
  const mirror = [{ id: 80, name: 'Lamps', slug: 'lamps', parent_id: 15, ar_id: 81 }, { id: 15, name: 'Home', slug: 'home', parent_id: null }];
  const base = { 'GET wc/v3/products/categories/80': { body: catEn() }, 'GET wc/v3/products/categories/81': arRoute(catAr()), [CATS]: page([]),
    'DELETE wc/v3/products/categories/80': { body: { deleted: true } }, 'DELETE wc/v3/products/categories/81': { body: { deleted: true } } };
  const run = async (routes: any) => { const s = setup({ seed: { woo_categories: mirror }, routes: { ...base, ...routes }, env: PUSH_ON }); const r = await call(s.deps, { action: 'category_delete', id: 80 }, { jwt: 'jwt-padd' }); return { ...r, s }; };
  const byTerm = (lists: Record<string, any>) => (c: any) => lists[c.query.category] ?? page([]);
  // the 13 of 19 Dec: both counts say 13, the products have left both terms — deleted
  const stale = await run({ 'GET wc/v3/products/categories/80': { body: catEn({ count: 13 }) }, 'GET wc/v3/products/categories/81': arRoute(catAr({ count: 13 })), 'GET wc/v3/products': page([]) });
  assertEquals([stale.body.result, wooWrites(stale.s.woo).length], ['ok', 2], 'a count is no reason');
  // the English term on a product of the site (one the mirror does not hold): refused by name, the count from X-WP-Total; nothing deleted
  const lamp = (id: number, extra: any = {}) => ({ id, name: `Desk &amp; Lamp ${id}`, sku: `L-${id}`, lang: 'en', status: 'draft', translations: { en: id, ar: id + 100 }, categories: [{ id: 15 }, { id: 80 }], ...extra });
  const en = await run({ 'GET wc/v3/products': byTerm({ '80': { body: [lamp(1), lamp(2)], headers: { 'X-WP-Total': '4', 'X-WP-TotalPages': '1' } } }) });
  assertEquals([en.res.status, en.body.error, en.body.count, en.body.where, en.body.products], [409, 'has_products', 4, 'site', [{ id: 1, name: 'Desk & Lamp 1', sku: 'L-1' }, { id: 2, name: 'Desk & Lamp 2', sku: 'L-2' }]]);
  assertEquals([wooWrites(en.s.woo), en.s.db.rows('woo_categories').length], [[], 2]);
  const log = en.s.db.rows('woo_sync_log').at(-1);
  assertEquals([log.result, log.detail], ['skipped', { reason: 'has_products', count: 4, where: 'site' }], 'no name in the log');
  // a product under it by a sub-category the tax query takes too (or another language WPML hands back): not the term itself — no reason
  const child = await run({ 'GET wc/v3/products': byTerm({ '80': page([lamp(3, { categories: [{ id: 90 }] })]), '81': page([lamp(4, { categories: [{ id: 80 }] })]) }) });
  assertEquals(child.body.result, 'ok');
  // the Arabic leftovers (translations of English products that left the category): they go with the delete, the answer counts them
  const left = (id: number) => ({ id, name: `مصباح ${id}`, sku: '', lang: 'ar', status: 'publish', translations: { en: id - 100, ar: id }, categories: [{ id: 81 }, { id: 16 }] });
  const ar = await run({ 'GET wc/v3/products': byTerm({ '81': page([left(601), left(602), left(603)]) }) });
  assertEquals([ar.body.result, ar.body.ar, ar.body.ar_left, wooWrites(ar.s.woo)], ['ok', 'ok', 3, ['DELETE wc/v3/products/categories/80?force=true', 'DELETE wc/v3/products/categories/81?force=true&lang=ar']]);
  assertEquals(ar.s.db.rows('woo_sync_log').at(-1).detail, { ar: 'ok', ar_left: 3 });
  // a product made in Arabic only, in the twin: a real product of the category — refused by name
  const own = await run({ 'GET wc/v3/products': byTerm({ '81': page([left(601), { id: 700, name: 'مصباح عربي', sku: 'AR-700', lang: 'ar', translations: { ar: 700 }, categories: [{ id: 81 }] }]) }) });
  assertEquals([own.res.status, own.body.count, own.body.where, own.body.products, wooWrites(own.s.woo)], [409, 1, 'site_ar', [{ id: 700, name: 'مصباح عربي', sku: 'AR-700' }], []]);
  // more Arabic products than the scan reads (5 pages of 100): refused, nothing deleted
  const many = Array.from({ length: 100 }, (_, i) => left(1000 + i));
  const big = await run({ 'GET wc/v3/products': byTerm({ '81': { body: many, headers: { 'X-WP-Total': '650', 'X-WP-TotalPages': '7' } } }) });
  assertEquals([big.res.status, big.body.count, big.body.where, wooWrites(big.s.woo)], [409, 650, 'site_ar', []]);
  assertEquals(big.s.woo.calls.filter((c: any) => c.method === 'GET' && c.path === 'wc/v3/products' && c.query.category === '81').map((c: any) => c.query.page), ['1', '2', '3', '4', '5']);
  // the English term: pages of products that are not in the term itself (a sub-category's, another language's) past what the scan
  // reads — refused, never deleted on a partial read; a later page that holds it stops the scan there
  const others = Array.from({ length: 100 }, (_, i) => lamp(2000 + i, { categories: [{ id: 15 }] }));
  const longEn = await run({ 'GET wc/v3/products': byTerm({ '80': { body: others, headers: { 'X-WP-Total': '720', 'X-WP-TotalPages': '8' } } }) });
  assertEquals([longEn.res.status, longEn.body.count, longEn.body.where, wooWrites(longEn.s.woo)], [409, 720, 'site', []]);
  assertEquals(longEn.s.woo.calls.filter((c: any) => c.method === 'GET' && c.path === 'wc/v3/products' && c.query.category === '80').map((c: any) => c.query.page), ['1', '2', '3', '4', '5']);
  const second = await run({ 'GET wc/v3/products': (c: any) => (c.query.category === '80' ? { body: c.query.page === '2' ? [lamp(3000)] : others, headers: { 'X-WP-Total': '300', 'X-WP-TotalPages': '3' } } : page([])) });
  assertEquals([second.res.status, second.body.products, second.s.woo.calls.filter((c: any) => c.method === 'GET' && c.path === 'wc/v3/products').map((c: any) => c.query.page)], [409, [{ id: 3000, name: 'Desk & Lamp 3000', sku: 'L-3000' }], ['1', '2']]);
  // the products could not be read: nothing deleted
  const down = await run({ 'GET wc/v3/products': { status: 500, body: { code: 'internal_server_error' } } });
  assertEquals([down.body.result, wooWrites(down.s.woo), down.s.db.rows('woo_sync_log').at(-1).detail.step], ['error', [], 'products']);
});

Deno.test('B4 woo-api: delCategory sends force=true on a category\'s own route only (and lang=ar for its translation); del stays without a query; put carries a query', async () => {
  const woo = fakeWoo({ 'DELETE wc/v3/products/categories/5': { body: {} }, 'DELETE wc/v3/products/7': { body: {} }, 'PUT wc/v3/products/categories/6': { body: {} } });
  const api = wooApi(ENV, woo.fetch);
  await api.delCategory(5); await api.delCategory('5', 'ar'); await api.del('wc/v3/products/7'); await api.put('wc/v3/products/categories/6', { name: 'x' }, { lang: 'ar' });
  assertEquals(woo.calls.map((c) => [c.method, c.path, c.query]), [['DELETE', 'wc/v3/products/categories/5', { force: 'true' }], ['DELETE', 'wc/v3/products/categories/5', { force: 'true', lang: 'ar' }], ['DELETE', 'wc/v3/products/7', {}], ['PUT', 'wc/v3/products/categories/6', { lang: 'ar' }]]);
  for (const bad of ['x', 0, -1, 1.5, '5/../products/9']) { let err: unknown = null; try { await api.delCategory(bad); } catch (e) { err = e; } assert(err instanceof ConfigError, String(bad)); }
  assertEquals(woo.calls.length, 4);
});

Deno.test('studio_sheet (decision 13): products.add only, never the sync secret; the CSV of a published Google Sheet through its redirect, built from the link\'s id; a link that is not a sheet → 400 before any call; a sheet that is not published → not_published; nothing written', async () => {
  const PUB = '2PACX-1vTq3x9Abc_def-GHIjkLMNopQRstuVWxyz0123456789';
  const link = `https://docs.google.com/spreadsheets/d/e/${PUB}/pubhtml?gid=7&single=true`;
  const { woo, db, deps } = setup({ routes: {
    [`GET /spreadsheets/d/e/${PUB}/pub`]: { status: 307, headers: { location: `https://doc-0k-3g-sheets.googleusercontent.com/pub/x/y/1/${PUB}?gid=7&single=true&output=csv` } },
    [`GET /pub/x/y/1/${PUB}`]: { text: 'Name EN,Vendor Price\nStudio Test,500\n', headers: { 'content-type': 'text/csv' } },
  } });
  assertEquals((await call(deps, { action: 'studio_sheet', url: link })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'studio_sheet', url: link }, { jwt: 'jwt-pedit' })).res.status, 401, 'products.edit is not products.add');
  assertEquals(woo.calls.length, 0);
  const { res, body } = await call(deps, { action: 'studio_sheet', url: link }, { jwt: 'jwt-padd' });
  assertEquals([res.status, body], [200, { action: 'studio_sheet', result: 'ok', csv: 'Name EN,Vendor Price\nStudio Test,500\n' }]);
  assertEquals(woo.calls.map((c) => [c.path, c.query, c.redirect, 'authorization' in c.headers]), [
    [`/spreadsheets/d/e/${PUB}/pub`, { output: 'csv', gid: '7', single: 'true' }, 'manual', false],
    [`/pub/x/y/1/${PUB}`, { gid: '7', single: 'true', output: 'csv' }, 'manual', false]], 'the built URL, then Google\'s redirect — no key ever sent');
  const bad = await call(deps, { action: 'studio_sheet', url: 'https://evil.example/a.csv' }, { jwt: 'jwt-padd' });
  assertEquals([bad.res.status, bad.body.error, woo.calls.length], [400, 'bad_link', 2]);
  const closed = setup({ routes: { [`GET /spreadsheets/d/e/${PUB}/pub`]: { status: 302, headers: { location: 'https://accounts.google.com/ServiceLogin' } } } });
  assertEquals((await call(closed.deps, { action: 'studio_sheet', url: link }, { jwt: 'jwt-padd' })).body, { action: 'studio_sheet', result: 'error', reason: 'not_published' });
  assertEquals(db.rows('woo_sync_log').length, 0, 'a read: nothing logged or written');
});

Deno.test('woo-api (phase 5.2): of WordPress only wp/v2/media, with the Application Password; any other wp/ path refused; without the password a ConfigError, no call', async () => {
  const woo = fakeWoo({ 'POST wp/v2/media': { body: { id: 1 } } });
  const api = wooApi({ ...ENV, WOO_WP_USER: 'u', WOO_WP_APP_PASSWORD: 'p w' }, woo.fetch);
  for (const path of ['wp/v2/users', 'wp/v2/product', 'wp/v2/product/1', 'wp/v2/posts/1', 'wp/v2/media/5', 'wp/v2/product/1/revisions']) {
    let err: unknown = null; try { await api.post(path, {}); } catch (e) { err = e; }
    assert(err instanceof ConfigError, path);
  }
  assertEquals((await api.upload('wp/v2/media', new Uint8Array([1]), 'a b/../c.webp', 'image/webp')).data, { id: 1 });
  assertEquals(woo.calls[0].headers['content-disposition'], 'attachment; filename="a-b-..-c.webp"');
  const bare = wooApi(ENV, woo.fetch);
  let err: unknown = null; try { await bare.upload('wp/v2/media', new Uint8Array([1]), 'x.webp', 'image/webp'); } catch (e) { err = e; }
  assert(err instanceof ConfigError);
  assertEquals(woo.calls.length, 1);
});

// ---------------------------------------------------------------- product_images_add (phase 5.4 T8)

Deno.test('vendor_photo (phase 13 decision 51): the uploaded photo is recorded on the maker; with a store and the switch on it goes to wp/v2/media and becomes the Dokan store photo (gravatar_id), logo_url follows; no store / switch off → recorded only; vendors.edit F, never the secret; a path outside the maker\'s folder → 400', async () => {
  const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 9, 9]);
  const V = vendorId(44); const path = `${V}/1700-logo.png`;
  const routes = {
    'POST wp/v2/media': () => ({ body: { id: 777, source_url: 'https://woo.test/up/logo.png' } }),
    'PUT dokan/v1/stores/44': (c: any) => ({ body: { ...wooStoreFull(44), gravatar: c.body.gravatar_id === 777 ? 'https://woo.test/up/logo-150.png' : null } }),
  };
  const { db, woo, deps } = setup({ seed: { vendors: [{ ...PUSH_ROW }] }, routes, env: WP_ENV, storage: { [`vendor-photos/${path}`]: PNG } });
  assertEquals((await call(deps, { action: 'vendor_photo', vendor_id: V, path })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'vendor_photo', vendor_id: V, path }, { jwt: 'jwt-bank' })).res.status, 401, 'vendors.edit N');
  assertEquals((await call(deps, { action: 'vendor_photo', vendor_id: V, path: `${vendorId(45)}/x.png` }, { jwt: 'jwt-vf' })).body.field, 'path');
  assertEquals((await call(deps, { action: 'vendor_photo', vendor_id: V, path: `${V}/x.gif` }, { jwt: 'jwt-vf' })).body.field, 'path');
  const miss = await call(deps, { action: 'vendor_photo', vendor_id: V, path: `${V}/gone.png` }, { jwt: 'jwt-vf' });
  assertEquals([miss.res.status, woo.calls.length], [404, 0]);
  const { res, body } = await call(deps, { action: 'vendor_photo', vendor_id: V, path }, { jwt: 'jwt-vf' });
  assertEquals([res.status, body.result, body.site, body.media], [200, 'ok', 'ok', 777]);
  assertEquals(woo.calls.filter((c: any) => c.method === 'PUT').map((c: any) => [c.path, c.body]), [['dokan/v1/stores/44', { gravatar_id: 777 }]]);
  const row = db.rows('vendors').find((v: any) => v.id === V);
  assertEquals([row.photo_path, row.logo_url], [path, 'https://woo.test/up/logo-150.png']);
  // the switch off: recorded, nothing sent
  const off = setup({ seed: { vendors: [{ ...PUSH_ROW }] }, routes, env: {}, storage: { [`vendor-photos/${path}`]: PNG } });
  const r2 = await call(off.deps, { action: 'vendor_photo', vendor_id: V, path }, { jwt: 'jwt-vf' });
  assertEquals([r2.body.result, r2.body.site, r2.body.reason, off.woo.calls.length], ['ok', 'skipped', 'push_disabled', 0]);
  assertEquals(off.db.rows('vendors').find((v: any) => v.id === V).photo_path, path);
  // no store on the site: recorded only
  const ns = setup({ seed: { vendors: [{ ...PUSH_ROW, woo_vendor_id: null }] }, routes, env: WP_ENV, storage: { [`vendor-photos/${path}`]: PNG } });
  const r3 = await call(ns.deps, { action: 'vendor_photo', vendor_id: V, path }, { jwt: 'jwt-vf' });
  assertEquals([r3.body.site, r3.body.reason, ns.woo.calls.length], ['skipped', 'no_store', 0]);
  // the bytes decide, not the name or the declared type: a non-image named .png → 400, nothing kept, nothing sent
  const fake = setup({ seed: { vendors: [{ ...PUSH_ROW }] }, routes, env: WP_ENV, storage: { [`vendor-photos/${path}`]: new TextEncoder().encode('<svg onload=alert(1)></svg>') } });
  const r4 = await call(fake.deps, { action: 'vendor_photo', vendor_id: V, path }, { jwt: 'jwt-vf' });
  assertEquals([r4.res.status, r4.body.error, fake.woo.calls.length, fake.db.rows('vendors')[0].photo_path ?? null], [400, 'bad_type', 0, null]);
});

// ---------------------------------------------------------------- vendor_store (the owner, 11 Nov — «إضافة مبتكر» on the site)

const NEW_V = vendorId(901);
const NEW_ROW = { id: NEW_V, woo_vendor_id: null, name: 'ورشة جديدة', phone: '01011112222', email: 'new@maker.test', contact_name: 'سلمى علي', status: 'active', woo_snapshot: null, push_pending: null, photo_path: null,
  address_parts: { street_1: 'شارع 9', street_2: '', city: 'الجيزة', state: 'EG-21', zip: '', country: 'EG' }, social: { fb: 'https://fb.test/new', instagram: '', twitter: '', youtube: '', linkedin: '', pinterest: '', threads: '', flickr: '' } };
const NEW_SEED = () => ({ vendors: [{ ...NEW_ROW }], vendor_logins: [{ vendor_id: NEW_V, username: 'warsha.new', email: 'new@maker.test' }],
  vendor_rates: [{ id: 1, vendor_id: NEW_V, rate: 25, flat: 5, since: '2026-10-01', commission_type: 'fixed' }], vendor_bank: [{ vendor_id: NEW_V, holder: 'سلمى علي', account_number: '1234567890', iban: '', bank_name: 'NBE' }],
  brands: [{ id: 'b1', name: 'ورشة جديدة', origin_vendor_id: NEW_V, created_by: 'system', store_vendor_id: null }, { id: 'b2', name: 'براند تاني', origin_vendor_id: NEW_V, created_by: 'سارة', store_vendor_id: null }] });
const PW = 'Temp1234pw';
// as the live site (owner batch 14 Nov, store 2479): Dokan's «create» keeps the store but not its phone nor its bank — the update does
const storeRoutes = (posted: any[], extra: Record<string, any> = {}, put: any[] = []) => ({
  'POST dokan/v1/stores': (c: any) => { posted.push(c.body); return { body: wooStoreFull(901, { store_name: c.body.store_name, email: c.body.email, phone: '', admin_commission: c.body.admin_commission ?? '', admin_additional_fee: c.body.admin_additional_fee ?? '', shop_url: `https://woo.test/store/${c.body.user_nicename}/`, payment: { bank: {} } }) }; },
  'PUT dokan/v1/stores/901': (c: any) => { put.push(c.body); return { body: wooStoreFull(901, { store_name: c.body.store_name, email: 'new@maker.test', phone: c.body.phone, first_name: c.body.first_name, last_name: c.body.last_name, address: c.body.address, social: c.body.social, admin_commission: c.body.admin_commission ?? '', admin_additional_fee: c.body.admin_additional_fee ?? '', admin_commission_type: c.body.admin_commission_type ?? 'fixed', payment: { bank: c.body.payment?.bank ?? {} } }) }; },
  ...extra,
});

Deno.test('vendor_store: a maker without a store → one POST dokan/v1/stores (his portal login, the typed password, the shop URL, the row\'s store fields); the row is linked (woo_vendor_id, snapshot, nothing pending), his automatic brand tied; the password never kept nor logged; vendors.edit F, never the secret', async () => {
  const posted: any[] = []; const put: any[] = [];
  const { db, woo, deps } = setup({ seed: NEW_SEED(), routes: storeRoutes(posted, {}, put), env: WP_ENV });
  assertEquals((await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-bank' })).res.status, 401, 'vendors.edit N');
  for (const pw of ['short1', 'no digits here', 'with space 12', 'x'.repeat(64) + '1', 12345678]) assertEquals((await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: pw }, { jwt: 'jwt-vf' })).body.field, 'password', String(pw));
  assertEquals((await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW, shop_url: 'Bad URL!' }, { jwt: 'jwt-vf' })).body.field, 'shop_url');
  assertEquals((await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW, trusted: 'yes' }, { jwt: 'jwt-vf' })).body.field, 'toggles');
  assertEquals(woo.calls.length, 0);
  // vendors.edit F without sensitive.commission / vendor_bank: the store carries the commission saved here (the owner 16 Nov — set by
  // someone allowed to; no figure comes back) but not the bank
  const { res, body } = await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW, trusted: true }, { jwt: 'jwt-vf' });
  assertEquals([res.status, body.result, body.store, body.adopted, body.commission, body.bank, body.shop_url], [200, 'ok', 901, false, true, false, 'https://woo.test/store/warsha-new/']);
  assert(!/"(25|5)"/.test(JSON.stringify(body)), 'no figure in the answer');
  const p = posted[0];
  assertEquals([p.user_login, p.email, p.user_pass, p.user_nicename, p.store_name, p.phone, p.first_name, p.last_name, p.enabled, p.notify_vendor, p.trusted, p.featured],
    ['warsha.new', 'new@maker.test', PW, 'warsha-new', 'ورشة جديدة', '01011112222', 'سلمى', 'علي', true, true, true, false]);
  assertEquals([p.address.city, p.address.state, p.social.fb, p.admin_commission_type, p.admin_commission, p.admin_additional_fee, 'payment' in p], ['الجيزة', 'EG-21', 'https://fb.test/new', 'fixed', '25', '5', false]);
  assertEquals(db.rows('vendors').find((v: any) => v.id === NEW_V).store_error, null, 'a made store clears the flag');
  // the create dropped the phone (as the live site): the same fields went again as one PUT — never the login or the password
  assertEquals([body.followup, put.length, put[0].phone, put[0].store_name, 'user_pass' in put[0], 'user_login' in put[0], 'payment' in put[0]], ['ok', 1, '01011112222', 'ورشة جديدة', false, false, false]);
  const linked = db.rows('vendors').find((v: any) => v.id === NEW_V);
  assertEquals([linked.woo_vendor_id, linked.push_pending, linked.woo_snapshot.name, linked.woo_snapshot.phone, linked.woo_synced_at, linked.raw.id], [901, null, 'ورشة جديدة', '01011112222', NOW, 901]);
  assertEquals(db.rows('brands').map((b: any) => [b.id, b.store_vendor_id]), [['b1', NEW_V], ['b2', null]], 'the automatic brand only');
  assertEquals(db.rows('activity_log').map((a: any) => [a.action, a.entity_id, a.new_value]), [['vendor.store.create', NEW_V, '#901']]);
  const logs = db.rows('woo_sync_log').filter((l: any) => l.action === 'vendor_store');
  assertEquals(logs.at(-1).result, 'ok');
  const kept = writtenText(db) + JSON.stringify(db.rows('activity_log')) + JSON.stringify(db.rows('vendors'));
  assert(!kept.includes(PW), 'the password is never kept or logged');
  // a second call: the maker has a store now — nothing sent
  const again = await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' });
  assertEquals([again.res.status, again.body.error, posted.length], [409, 'has_store', 1]);
  // 0112 (security review): an archived maker gets no store — nothing asked of the site, the row left as it is
  const ar = setup({ seed: { ...NEW_SEED(), vendors: [{ ...NEW_ROW, archived_at: NOW }] }, routes: storeRoutes([], {}, []), env: WP_ENV });
  const ra = await call(ar.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' });
  assertEquals([ra.res.status, ra.body.error, ar.woo.calls.length, ar.db.rows('vendors')[0].store_error ?? null], [409, 'archived', 0, null]);
});

Deno.test('vendor_store: the admin\'s store carries the commission and the bank (Dokan keys); notify off and the shop URL as asked; switch off → skipped, nothing sent; no login → 409', async () => {
  const posted: any[] = []; const put: any[] = [];
  const { db, deps } = setup({ seed: NEW_SEED(), routes: storeRoutes(posted, {}, put), env: WP_ENV });
  const r = await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW, notify: false, shop_url: 'my-shop', featured: true }, { jwt: 'jwt-admin' });
  assertEquals([r.body.result, r.body.commission, r.body.bank, r.body.followup], ['ok', true, true, 'ok']);
  assertEquals([put.length, put[0].payment.bank.ac_number, put[0].payment.bank.bank_name, put[0].phone], [1, '1234567890', 'NBE', '01011112222'], 'the bank and the phone again on the update');
  assertEquals(db.rows('vendors').find((v: any) => v.id === NEW_V).push_pending, null);
  const p = posted[0];
  assertEquals([p.admin_commission_type, p.admin_commission, p.admin_additional_fee, p.payment.bank.ac_number, p.payment.bank.bank_name, p.notify_vendor, p.user_nicename, p.featured, p.trusted],
    ['fixed', '25', '5', '1234567890', 'NBE', false, 'my-shop', true, false]);
  const snap = db.rows('vendors').find((v: any) => v.id === NEW_V).woo_snapshot;
  assertEquals([snap.rate.rate, snap.rate.flat, snap.bank.length], [25, 5, 64], 'the bank as its digest only');
  assert(!JSON.stringify(db.rows('vendors')).includes('1234567890') && !writtenText(db).includes('1234567890'), 'no account number kept outside vendor_bank');
  // the switch off: skipped, nothing sent, the maker as he was
  const off = setup({ seed: NEW_SEED(), routes: storeRoutes([]), env: {} });
  const r2 = await call(off.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-admin' });
  assertEquals([r2.body.result, r2.body.reason, off.woo.calls.length, off.db.rows('vendors')[0].woo_vendor_id], ['skipped', 'push_disabled', 0, null]);
  // no portal login (and no e-mail of his own) → 409, nothing sent
  const nl = setup({ seed: { ...NEW_SEED(), vendor_logins: [], vendors: [{ ...NEW_ROW, email: null }] }, routes: storeRoutes([]), env: WP_ENV });
  const r3 = await call(nl.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-admin' });
  assertEquals([r3.res.status, r3.body.error, nl.woo.calls.length], [409, 'no_login', 0]);
});

Deno.test('vendor_store: the site\'s login / e-mail taken → the Dokan store with that e-mail is linked when no maker of ours has it (adopted, nothing written on the site), else 409; a taken shop URL → 409; a failure on the way → 502 and the maker stays without a store', async () => {
  const taken = (code: string) => ({ status: 400, body: { code, message: 'Sorry, that username already exists!', data: null } });
  const REG = '2026-10-25 11:59:40'; // WordPress's user_registered (GMT): the store made 20 s before NOW
  const found = (reg = REG) => [wooStoreFull(901, { email: 'NEW@maker.test', registered: reg }), wooStoreFull(902, { email: 'other@maker.test', registered: '2026-01-01 10:00:00' })];
  const byEmail = (reg = REG) => ({ 'POST dokan/v1/stores': () => taken('existing_user_login'), 'GET dokan/v1/stores': (c: any) => ({ body: c.query.search === 'new@maker.test' ? found(reg) : [] }) });
  // our own try that timed out after Dokan made the store: the first call fails on the way (an error row bound to the account by a
  // digest — no e-mail in the log), the retry meets the taken login → the store with his e-mail, registered around that try, is
  // linked — for vendors.edit F too
  let first = true;
  const a = setup({ seed: NEW_SEED(), env: WP_ENV, routes: { ...byEmail(), 'POST dokan/v1/stores': () => (first ? (first = false, { status: 504, text: 'Gateway Timeout' }) : taken('existing_user_login')) } });
  const r0 = await call(a.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' });
  assertEquals([r0.res.status, r0.body.error, a.db.rows('vendors')[0].woo_vendor_id], [502, 'woo_error', null]);
  const tryRow = a.db.rows('woo_sync_log').filter((l: any) => l.action === 'vendor_store').at(-1);
  assertEquals([tryRow.result, tryRow.at, /^[0-9a-f]{64}$/.test(tryRow.detail.attempt), JSON.stringify(tryRow).includes('new@maker.test')], ['error', NOW, true, false]);
  const r = await call(a.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' });
  assertEquals([r.body.result, r.body.store, r.body.adopted, r.body.commission], ['ok', 901, true, false]);
  assertEquals(a.woo.calls.filter((c: any) => c.method !== 'GET').map((c: any) => c.method + ' ' + c.path), ['POST dokan/v1/stores', 'POST dokan/v1/stores'], 'nothing else written on the site');
  assertEquals([a.db.rows('vendors').find((v: any) => v.id === NEW_V).woo_vendor_id, a.db.rows('activity_log').map((x: any) => x.action)], [901, ['vendor.store.link']]);
  // (security review) not ours → 409 store_unlinked, nothing linked, for a member: no earlier try; an earlier try for another
  // account (the login's e-mail changed after it); an earlier try for this account but the store registered long before it
  const tryOf = (attempt: string) => ({ id: 1, at: NOW, kind: 'push', direction: 'out', entity: 'vendor', entity_id: NEW_V, action: 'vendor_store', result: 'error', detail: { vendor_id: NEW_V, attempt, error: 'WooError: 504' } });
  const f = setup({ seed: NEW_SEED(), env: WP_ENV, routes: byEmail() });
  const h = setup({ seed: { ...NEW_SEED(), woo_sync_log: [tryOf('0'.repeat(64))] }, env: WP_ENV, routes: byEmail() });
  const i = setup({ seed: { ...NEW_SEED(), woo_sync_log: [tryOf(tryRow.detail.attempt)] }, env: WP_ENV, routes: byEmail('2026-09-01 10:00:00') });
  for (const w of [f, h, i]) {
    const rw = await call(w.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' });
    assertEquals([rw.res.status, rw.body.error, w.db.rows('vendors')[0].woo_vendor_id, w.db.rows('activity_log').length], [409, 'store_unlinked', null, 0]);
  }
  // … and the admin links it (a store made by hand on the site)
  const g = setup({ seed: NEW_SEED(), env: WP_ENV, routes: byEmail('2026-09-01 10:00:00') });
  const rg = await call(g.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-admin' });
  assertEquals([rg.body.result, rg.body.store, rg.body.adopted, g.db.rows('vendors')[0].woo_vendor_id], ['ok', 901, true, 901]);
  // the store with that e-mail is already one of our makers → 409 with its name
  const b = setup({ seed: { ...NEW_SEED(), vendors: [{ ...NEW_ROW }, { id: vendorId(950), woo_vendor_id: 901, name: 'مبتكر قديم' }] }, env: WP_ENV, routes: { 'POST dokan/v1/stores': () => taken('existing_user_email'), 'GET dokan/v1/stores': () => ({ body: [wooStoreFull(901, { email: 'new@maker.test' })] }) } });
  const r2 = await call(b.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' });
  assertEquals([r2.res.status, r2.body.error, r2.body.name, b.db.rows('vendors').find((v: any) => v.id === NEW_V).woo_vendor_id], [409, 'exists_store', 'مبتكر قديم', null]);
  // no store with that e-mail (a customer's WordPress account) → 409 email_taken
  const c = setup({ seed: NEW_SEED(), env: WP_ENV, routes: { 'POST dokan/v1/stores': () => taken('existing_user_email'), 'GET dokan/v1/stores': () => ({ body: [] }) } });
  assertEquals((await call(c.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' })).body.error, 'email_taken');
  // a shop URL another store has
  const d = setup({ seed: NEW_SEED(), env: WP_ENV, routes: { 'POST dokan/v1/stores': () => ({ status: 400, body: { code: 'shop-url-error', message: 'Shop URL is not available' } }) } });
  const r4 = await call(d.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' });
  assertEquals([r4.res.status, r4.body.error], [409, 'shop_url_taken']);
  assertEquals([d.db.rows('vendors')[0].store_error, d.db.rows('vendors')[0].store_try_at], ['shop_url_taken', NOW], '0112: the failure is on the row for «جرّب تاني»');
  // a 500 on the way: maybe made — 502, the maker stays without a store (a retry links it); an answer that echoes the request
  // (a proxy's error page) never puts the password in the log
  const e = setup({ seed: NEW_SEED(), env: WP_ENV, routes: { 'POST dokan/v1/stores': () => ({ status: 500, text: `<html><body>Bad gateway — the request was: warsha.new ${PW}</body></html>` }) } });
  const r5 = await call(e.deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-vf' });
  assertEquals([r5.res.status, r5.body.error, e.db.rows('vendors')[0].woo_vendor_id], [502, 'woo_error', null]);
  for (const w of [a, b, c, d, e, f, g, h, i]) assert(!writtenText(w.db).includes(PW), 'never the password in a log');
});

Deno.test('product_images_add: the member\'s own ai-images paths onto a product — each to wp/v2/media, one PUT with the current images + the new ones (first → ahead); products.edit = F, never the secret; another member\'s folder → 401; a missing object → 404 before any upload; push disabled → skipped; the log counts only', async () => {
  const UID = '00000000-0000-4000-8000-0000000000e1', OTHER = '00000000-0000-4000-8000-0000000000e2';
  const PNG = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  const storage = { [`ai-images/${UID}/abc-1.webp`]: PNG, [`ai-images/${UID}/abc-2.png`]: PNG, [`ai-images/${OTHER}/x.webp`]: PNG };
  let media = 900;
  const routes = {
    'GET wc/v3/products/501': () => ({ body: wooProduct(501, 44, { name: 'Boho Lamp', images: [{ id: 7, src: 'https://woo.test/img/7.jpg' }] }) }),
    'POST wp/v2/media': () => ({ body: { id: ++media } }),
    'PUT wc/v3/products/501': (c: any) => ({ body: wooProduct(501, 44, { name: 'Boho Lamp', images: c.body.images.map((i: any) => ({ id: i.id, src: `https://woo.test/img/${i.id}.jpg` })) }) }),
  };
  const userId = async (jwt: string) => (jwt === 'jwt-pedit' ? UID : jwt === 'jwt-admin' ? '00000000-0000-4000-8000-0000000000a1' : null);
  const { db, woo, deps } = setup({ seed: prodSeed, routes, env: WP_ENV, storage });
  const d = { ...deps, userId };
  const paths = [`${UID}/abc-1.webp`, `${UID}/abc-2.png`];
  assertEquals((await call(d, { action: 'product_images_add', id: 501, paths }, { jwt: 'jwt-pview' })).res.status, 401, 'products.view alone');
  assertEquals((await call(d, { action: 'product_images_add', id: 501, paths })).res.status, 401, 'never the sync secret');
  assertEquals((await call(d, { action: 'product_images_add', id: 501, paths: [`${OTHER}/x.webp`] }, { jwt: 'jwt-pedit' })).res.status, 401, 'another member\'s folder');
  assertEquals((await call(d, { action: 'product_images_add', id: 501, paths: ['loose.webp'] }, { jwt: 'jwt-pedit' })).body.field, 'paths');
  assertEquals((await call(d, { action: 'product_images_add', id: 501, paths: [] }, { jwt: 'jwt-pedit' })).body.field, 'paths');
  assertEquals((await call(d, { action: 'product_images_add', id: 'x', paths }, { jwt: 'jwt-pedit' })).body.field, 'id');
  const miss = await call(d, { action: 'product_images_add', id: 501, paths: [paths[0], `${UID}/gone.webp`] }, { jwt: 'jwt-pedit' });
  assertEquals([miss.res.status, miss.body.error], [404, 'not_found']);
  assertEquals(woo.calls.length, 0, 'nothing sent so far');
  const { res, body } = await call(d, { action: 'product_images_add', id: 501, paths }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.result, body.media, body.count, body.images], [200, 'ok', [901, 902], 2, 3]);
  const up = woo.calls.filter((c) => c.path === 'wp/v2/media');
  assertEquals(up.length, 2);
  assert(/^attachment; filename="Boho-Lamp-ai-\d{10}-01\.webp"$/.test(up[0].headers['content-disposition']), up[0].headers['content-disposition']);
  assertEquals([up[1].headers['content-type'], up[1].headers.authorization, up[1].body], ['image/png', 'Basic ' + btoa('wp-user:wp app pass'), { bytes: 7 }]);
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body]), [['wc/v3/products/501', { images: [{ id: 7 }, { id: 901 }, { id: 902 }] }]]);
  assertEquals(db.rows('products').find((p: any) => p.id === 501).image_url, 'https://woo.test/img/7.jpg', 'the mirror follows the answer');
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.entity, log.entity_id, log.action, log.result, log.detail], ['products', '501', 'product_images_add', 'ok', { count: 2, first: false, media: 2, images: 3 }]);
  assertFalse(JSON.stringify(log).includes('abc-1'), 'no path in the log');
  // first → the new ones ahead; the admin may send any folder
  const r2 = await call(d, { action: 'product_images_add', id: 501, paths: [`${OTHER}/x.webp`], first: true }, { jwt: 'jwt-admin' });
  assertEquals([r2.res.status, r2.body.media], [200, [903]]);
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').at(-1)?.body, { images: [{ id: 903 }, { id: 7 }] });
  // the gate
  const off = setup({ seed: prodSeed, routes, storage });
  const r3 = await call({ ...off.deps, userId }, { action: 'product_images_add', id: 501, paths }, { jwt: 'jwt-pedit' });
  assertEquals([r3.body.result, r3.body.reason, off.woo.calls.length], ['skipped', 'push_disabled', 0]);
});

Deno.test('product_images_add (comments decision 55 — «اضافة صورة من الجهاز»): pictures sent as { data: base64 } — known by their own bytes (PNG / JPEG / WebP, 3 MB each, four a request), each to wp/v2/media as «…-up-…» and one PUT after the current images; with paths too; products.edit = F; the log counts only', async () => {
  const UID = '00000000-0000-4000-8000-0000000000e1';
  const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4];
  const JPG = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8];
  const WEBP = [0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1, 2];
  let media = 900;
  const routes = {
    'GET wc/v3/products/501': () => ({ body: wooProduct(501, 44, { name: 'Boho Lamp', images: [{ id: 7, src: 'https://woo.test/img/7.jpg' }] }) }),
    'POST wp/v2/media': () => ({ body: { id: ++media } }),
    'PUT wc/v3/products/501': (c: any) => ({ body: wooProduct(501, 44, { name: 'Boho Lamp', images: c.body.images.map((i: any) => ({ id: i.id, src: `https://woo.test/img/${i.id}.jpg` })) }) }),
  };
  const userId = async (jwt: string) => (jwt === 'jwt-pedit' ? UID : null);
  const storage = { [`ai-images/${UID}/abc-1.webp`]: new Uint8Array([137, 80, 78, 71, 1, 2, 3]) };
  const { db, woo, deps } = setup({ seed: prodSeed, routes, env: WP_ENV, storage });
  const d = { ...deps, userId };
  const images = [{ data: b64(PNG) }, { data: b64(JPG) }, { data: b64(WEBP) }];
  assertEquals((await call(d, { action: 'product_images_add', id: 501, images }, { jwt: 'jwt-pview' })).res.status, 401, 'products.view alone');
  assertEquals((await call(d, { action: 'product_images_add', id: 501, images })).res.status, 401, 'never the sync secret');
  // not a picture by its bytes, not base64, not a list, too many: nothing sent
  for (const bad of [[{ data: b64([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) }], [{ data: '<svg onload=x>' }], [{ data: '' }], [{ url: 'https://x.test/a.png' }], 'x', Array(5).fill({ data: b64(PNG) }), [images[0], { data: b64([0x47, 0x49, 0x46, 0x38, 1, 2, 3, 4, 5, 6, 7, 8]) }]]) {
    const r = await call(d, { action: 'product_images_add', id: 501, images: bad }, { jwt: 'jwt-pedit' });
    assertEquals([r.res.status, r.body.field], [400, 'images'], JSON.stringify(bad).slice(0, 40));
  }
  assertEquals((await call(d, { action: 'product_images_add', id: 501, images: [] }, { jwt: 'jwt-pedit' })).body.field, 'paths', 'neither paths nor pictures');
  assertEquals(woo.calls.length, 0, 'nothing sent so far');
  const { res, body } = await call(d, { action: 'product_images_add', id: 501, images }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.result, body.media, body.count, body.images], [200, 'ok', [901, 902, 903], 3, 4]);
  const up = woo.calls.filter((c) => c.path === 'wp/v2/media');
  assertEquals(up.map((c) => c.headers['content-type']), ['image/png', 'image/jpeg', 'image/webp']);
  assert(/^attachment; filename="Boho-Lamp-up-\d{10}-01\.png"$/.test(up[0].headers['content-disposition']), up[0].headers['content-disposition']);
  assert(/-up-\d{10}-03\.webp"$/.test(up[2].headers['content-disposition']), up[2].headers['content-disposition']);
  assertEquals(up.map((c) => c.body), [{ bytes: 12 }, { bytes: 12 }, { bytes: 14 }]);
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').map((c) => c.body), [{ images: [{ id: 7 }, { id: 901 }, { id: 902 }, { id: 903 }] }]);
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.action, log.result, log.detail], ['product_images_add', 'ok', { count: 3, first: false, uploaded: 3, media: 3, images: 4 }]);
  assertFalse(JSON.stringify(log).includes(b64(PNG)), 'no picture in the log');
  // the tool's paths and the device's pictures in one request: the paths first
  const r2 = await call(d, { action: 'product_images_add', id: 501, paths: [`${UID}/abc-1.webp`], images: [images[1]], first: true }, { jwt: 'jwt-pedit' });
  assertEquals([r2.res.status, r2.body.media, r2.body.count], [200, [904, 905], 2]);
  const last2 = woo.calls.filter((c) => c.path === 'wp/v2/media').slice(-2).map((c) => c.headers['content-disposition']);
  assert(/-ai-\d{10}-01\.webp"$/.test(last2[0]) && /-up-\d{10}-02\.jpg"$/.test(last2[1]), last2.join(' | '));
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').at(-1)?.body, { images: [{ id: 904 }, { id: 905 }, { id: 7 }] });
  // the gate
  const off = setup({ seed: prodSeed, routes });
  const r3 = await call({ ...off.deps, userId }, { action: 'product_images_add', id: 501, images }, { jwt: 'jwt-pedit' });
  assertEquals([r3.body.result, r3.body.reason, off.woo.calls.length], ['skipped', 'push_disabled', 0]);
});

// ---------------------------------------------------------------- order_trash (phase 5.5 decision 10)

const trashSeed = {
  orders: [{ id: 1001, number: '1001', customer_name: 'x', status: 'ملغي', woo_status: 'cancelled', placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' },
    { id: 1003, number: '1003', customer_name: 'y', status: 'جاري التنفيذ', woo_status: 'processing', placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' }],
  sub_orders: [{ id: 1, order_id: 1001, vendor_id: vendorId(44), woo_order_id: 1002, woo_status: 'cancelled' }, { id: 2, order_id: 1001, vendor_id: vendorId(2376), woo_order_id: 1004, woo_status: 'cancelled' }],
};

Deno.test('order_trash: orders.status = F only, never the sync secret; a bad id → 400; unknown → 404; nothing on Woo', async () => {
  const { woo, deps } = setup({ seed: trashSeed, env: PUSH_ON });
  assertEquals((await call(deps, { action: 'order_trash', order_id: 1001 }, { jwt: 'jwt-acct' })).res.status, 401, 'orders.status P');
  assertEquals((await call(deps, { action: 'order_trash', order_id: 1001 }, { jwt: 'jwt-noview' })).res.status, 401, 'orders.view N (the same two checks as order_delete)');
  assertEquals((await call(deps, { action: 'order_trash', order_id: 1001 })).res.status, 401, 'the sync secret never deletes an order');
  assertEquals((await call(deps, { action: 'order_trash', order_id: 'x' }, { jwt: 'jwt-ops' })).res.status, 400);
  assertEquals((await call(deps, { action: 'order_trash', order_id: 99 }, { jwt: 'jwt-ops' })).res.status, 404);
  const gone = setup({ seed: { ...trashSeed, orders: [{ ...trashSeed.orders[0], deleted_at: '2026-11-02T10:00:00Z' }] }, env: PUSH_ON });
  assertEquals((await call(gone.deps, { action: 'order_trash', order_id: 1001 }, { jwt: 'jwt-ops' })).res.status, 404, 'already marked deleted');
  assertEquals(woo.calls.length + gone.woo.calls.length, 0);
});

Deno.test('order_trash: an order that is not «ملغي» → skipped/not_cancelled; WOO_PUSH_ENABLED off → skipped/push_disabled; no Woo call either way', async () => {
  const { db, woo, deps } = setup({ seed: trashSeed, env: PUSH_ON });
  const { body } = await call(deps, { action: 'order_trash', order_id: 1003 }, { jwt: 'jwt-ops' });
  assertEquals(body, { action: 'order_trash', result: 'skipped', reason: 'not_cancelled', counts: { trashed: 0, already: 0 } });
  const off = setup({ seed: trashSeed });
  const r = await call(off.deps, { action: 'order_trash', order_id: 1001 }, { jwt: 'jwt-ops' });
  assertEquals([r.body.result, r.body.reason], ['skipped', 'push_disabled']);
  assertEquals(woo.calls.length + off.woo.calls.length, 0);
  assertEquals(db.rows('woo_sync_log').map((x: any) => [x.kind, x.direction, x.entity, x.entity_id, x.action, x.result, x.detail]), [['push', 'out', 'order', '1003', 'trash', 'skipped', { reason: 'not_cancelled', current: 'جاري التنفيذ' }]]);
});

Deno.test('order_trash: DELETE wc/v3/orders/{sub} for each Dokan sub-order, then the parent, never `force`; 410 (already trashed) counts as done; logged ok', async () => {
  const routes = {
    'DELETE wc/v3/orders/1002': { body: { id: 1002, status: 'trash' } },
    'DELETE wc/v3/orders/1004': { status: 410, body: { code: 'woocommerce_rest_already_trashed', message: 'The order has already been deleted.' } },
    'DELETE wc/v3/orders/1001': { body: { id: 1001, status: 'trash' } },
  };
  const { db, woo, deps } = setup({ seed: trashSeed, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'order_trash', order_id: 1001 }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals(body, { action: 'order_trash', result: 'ok', counts: { trashed: 2, already: 1 } });
  assertEquals(woo.calls.map((c) => [c.method, c.path, c.headers.authorization]), [['DELETE', 'wc/v3/orders/1002', WC_AUTH], ['DELETE', 'wc/v3/orders/1004', WC_AUTH], ['DELETE', 'wc/v3/orders/1001', WC_AUTH]]);
  assert(woo.calls.every((c) => !JSON.stringify(c.query ?? null).includes('force')), 'never force');
  assertEquals(db.writes('orders').length, 0); // the mark is the adapter's RPC, not this action
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.kind, log.direction, log.entity, log.entity_id, log.action, log.result, log.detail], ['push', 'out', 'order', '1001', 'trash', 'ok', { trashed: 2, already: 1, sub_orders: 2 }]);
});

Deno.test('order_trash: a Woo failure (500) → 502 woo_error, an error row, the parent not touched after a failed sub-order', async () => {
  const routes = { 'DELETE wc/v3/orders/1002': { status: 500, body: { code: 'x' } } };
  const { db, woo, deps } = setup({ seed: trashSeed, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'order_trash', order_id: 1001 }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body], [502, { error: 'woo_error' }]);
  assertEquals(woo.calls.map((c) => c.path), ['wc/v3/orders/1002']);
  const log = db.rows('woo_sync_log')[0];
  assertEquals([log.kind, log.entity, log.entity_id, log.action, log.result], ['push', 'order', '1001', 'order_trash', 'error']);
});

// ---------------------------------------------------------------- suborder_trash (phase 13 decision 54)
const subSeed = () => ({
  orders: [{ id: 3001, number: '3001', customer_name: 'x', status: 'جاري التنفيذ', woo_status: 'processing', total: 300, placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' },
    { id: 3101, number: '3101', customer_name: 'y', status: 'مكتمل', woo_status: 'completed', placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' }],
  sub_orders: [{ id: 11, order_id: 3001, vendor_id: vendorId(44), woo_order_id: 3002 }, { id: 12, order_id: 3001, vendor_id: vendorId(2376), woo_order_id: 3003 },
    { id: 13, order_id: 3101, vendor_id: vendorId(44), woo_order_id: 3102 }],
  order_items: [{ id: 30010, order_id: 3001, sub_order_id: 11, name: 'a', qty: 1, total: 100, removed: false, pulled: true, sku: 'IBT-A' },
    { id: 30011, order_id: 3001, sub_order_id: 11, name: 'b', qty: 1, total: 50, removed: false, pulled: false },
    { id: 30020, order_id: 3001, sub_order_id: 12, name: 'c', qty: 1, total: 150, removed: false, pulled: false },
    { id: 31010, order_id: 3101, sub_order_id: 13, name: 'd', qty: 1, total: 10, removed: false, pulled: false }],
  inv_lots: [{ id: 'lt1', sku: 'IBT-A', name: 'a', reason: 'متاح للبيع', status: 'محجوز لأوردر', closed_at: null }],
  inv_moves: [{ id: 1, lot_id: 'lt1', type: 'in', qty: 1, ref: null, note: null }, { id: 2, lot_id: 'lt1', type: 'reserve', qty: 1, ref: 'IB-3001', note: 'سحب تلقائي · سطر #30010' }],
});
const parentAfter = wooOrder({ id: 3001, number: '3001', status: 'processing', total: '150.00', date_modified_gmt: '2026-11-10T10:00:00', meta_data: [],
  line_items: [{ id: 30020, product_id: 9, name: 'c', quantity: 1, total: '150', meta_data: [{ key: '_dokan_vendor_id', value: '2376' }] }] });

Deno.test('suborder_trash: orders.status = F only, never the sync secret; bad input → 400; a completed order → 409 closed; the only sub-order → 409 only_sub; push off → skipped, no Woo call', async () => {
  const { woo, deps } = setup({ seed: subSeed(), env: PUSH_ON });
  const a = { action: 'suborder_trash', order_id: 3001, sub_id: 3002, reason: 'أوردر مكرر' };
  assertEquals((await call(deps, a, { jwt: 'jwt-acct' })).res.status, 401, 'orders.status P');
  assertEquals((await call(deps, a)).res.status, 401, 'the sync secret never deletes');
  assertEquals((await call(deps, { ...a, reason: ' ' }, { jwt: 'jwt-ops' })).res.status, 400, 'a reason is required');
  assertEquals((await call(deps, { ...a, sub_id: 'x' }, { jwt: 'jwt-ops' })).res.status, 400);
  assertEquals((await call(deps, { ...a, sub_id: 9999 }, { jwt: 'jwt-ops' })).res.status, 404, 'not a sub-order of this order');
  const closed = await call(deps, { ...a, order_id: 3101, sub_id: 3102 }, { jwt: 'jwt-ops' });
  assertEquals([closed.res.status, closed.body.error], [409, 'closed']);
  const one = setup({ seed: { ...subSeed(), order_items: subSeed().order_items.filter((i) => i.sub_order_id !== 12) }, env: PUSH_ON });
  const only = await call(one.deps, a, { jwt: 'jwt-ops' });
  assertEquals([only.res.status, only.body.error], [409, 'only_sub']);
  const off = setup({ seed: subSeed() });
  const r = await call(off.deps, a, { jwt: 'jwt-ops' });
  assertEquals([r.body.result, r.body.reason], ['skipped', 'push_disabled']);
  assertEquals(woo.calls.length + one.woo.calls.length + off.woo.calls.length, 0);
  assertEquals(off.db.rows('order_items').filter((i: any) => i.removed).length, 0, 'nothing changes here either');
});

Deno.test('suborder_trash: DELETE the sub-order (never force) and nothing else on the site — the parent is never written (Dokan PR #3454); its lines flagged here (removed + dropped_at), the sub-order trashed, the hub reservation released', async () => {
  const routes = { 'DELETE wc/v3/orders/3002': { body: { id: 3002, status: 'trash' } } };
  const { db, woo, deps } = setup({ seed: subSeed(), routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'suborder_trash', order_id: 3001, sub_id: 3002, reason: 'أوردر مكرر' }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals([body.result, body.lines, body.already, body.released, body.total], ['ok', 2, false, 1, null]);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['DELETE', 'wc/v3/orders/3002']], 'the parent 3001 is never written');
  assert(woo.calls.every((c) => !JSON.stringify(c.query ?? null).includes('force')), 'never force');
  const items = new Map(db.rows('order_items').map((i: any) => [i.id, i]));
  assertEquals([items.get(30010).removed, items.get(30011).removed, items.get(30020).removed], [true, true, false]);
  assertEquals([items.get(30010).dropped_at, items.get(30011).dropped_at, items.get(30020).dropped_at], [NOW, NOW, null], 'dropped here: the sync cannot bring them back (0079)');
  assertEquals(items.get(30010).pulled, false);
  assertEquals(db.rows('sub_orders').find((x: any) => x.woo_order_id === 3002).woo_status, 'trash');
  assertEquals(Number(db.rows('orders').find((o: any) => o.id === 3001).total), 300, 'the order keeps the site\'s total');
  const rel = db.rows('inv_moves').filter((m: any) => m.type === 'release');
  assertEquals(rel.map((m: any) => [m.lot_id, m.qty, m.ref, m.note, m.by]), [['lt1', 1, 'IB-3001', 'سحب تلقائي · سطر #30010', null]]);
  assertEquals(db.rows('inv_lots')[0].status, 'متاح');
  const log = db.rows('woo_sync_log').find((x: any) => x.action === 'suborder_trash');
  assertEquals([log.result, log.detail], ['ok', { sub: 3002, lines: 2, already: false, released: 1 }]);
  // again (a retry): the lines are gone → 404, nothing sent
  const again = await call(deps, { action: 'suborder_trash', order_id: 3001, sub_id: 3002, reason: 'أوردر مكرر' }, { jwt: 'jwt-ops' });
  assertEquals(again.res.status, 404);
  assertEquals(woo.calls.length, 1);
});

Deno.test('suborder_trash: the trash fails → 502, nothing flagged; already trashed (410) → done, the lines flagged all the same', async () => {
  const bad = setup({ seed: subSeed(), routes: { 'DELETE wc/v3/orders/3002': { status: 500, body: { code: 'x' } } }, env: PUSH_ON });
  const r = await call(bad.deps, { action: 'suborder_trash', order_id: 3001, sub_id: 3002, reason: 'x' }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body], [502, { error: 'woo_error', step: 'trash' }]);
  assertEquals(bad.woo.calls.map((c) => c.method), ['DELETE']);
  assertEquals(bad.db.rows('order_items').filter((i: any) => i.removed || i.dropped_at).length, 0);
  const k = setup({ seed: subSeed(), routes: { 'DELETE wc/v3/orders/3002': { status: 410, body: { code: 'woocommerce_rest_already_trashed' } } }, env: PUSH_ON });
  const r2 = await call(k.deps, { action: 'suborder_trash', order_id: 3001, sub_id: 3002, reason: 'x' }, { jwt: 'jwt-ops' });
  assertEquals([r2.res.status, r2.body.result, r2.body.already], [200, 'ok', true]);
  assertEquals(k.woo.calls.map((c) => c.method), ['DELETE']);
  assertEquals(k.db.rows('order_items').filter((i: any) => i.removed).map((i: any) => i.id).sort(), [30010, 30011]);
});

// ---------------------------------------------------------------- line_trash / suborder_status (the owner 11 Nov)
const lineSeed = () => { const b = subSeed();
  return { ...b, status_map: [{ system_status: 'جاري التنفيذ', woo_status: 'processing', direction: 'both', sort: 2 }, { system_status: 'جاهز للشحن', woo_status: 'ready-shipping', direction: 'both', sort: 4 }, { system_status: 'تم RTC', woo_status: null, direction: 'from_system', sort: 6 }],
    order_items: b.order_items.map((i: any) => ({ ...i, product_id: i.id === 30010 ? 77 : i.id === 30011 ? 78 : 79 })) }; };
const subOrder3002 = { id: 3002, status: 'processing', line_items: [{ id: 9001, product_id: 77, variation_id: 0, quantity: 1, total: '100' }, { id: 9002, product_id: 78, variation_id: 0, quantity: 1, total: '50' }] };
const parentWithout30010 = wooOrder({ id: 3001, number: '3001', status: 'processing', total: '200.00', date_modified_gmt: '2026-11-11T10:00:00', meta_data: [],
  line_items: [{ id: 30011, product_id: 78, name: 'b', quantity: 1, total: '50', meta_data: [{ key: '_dokan_vendor_id', value: '44' }] }, { id: 30020, product_id: 79, name: 'c', quantity: 1, total: '150', meta_data: [{ key: '_dokan_vendor_id', value: '2376' }] }] });

Deno.test('line_trash: orders.status = F only, never the sync secret; bad input → 400; closed → 409; the last line of its sub-order → 409 only_in_sub; the order\'s last line → 409 only_line; push off → skipped', async () => {
  const { woo, deps } = setup({ seed: lineSeed(), env: PUSH_ON });
  const a = { action: 'line_trash', order_id: 3001, item_id: 30010, reason: 'العميل لغى المنتج' };
  assertEquals((await call(deps, a, { jwt: 'jwt-acct' })).res.status, 401);
  assertEquals((await call(deps, a)).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { ...a, reason: '' }, { jwt: 'jwt-ops' })).res.status, 400);
  assertEquals((await call(deps, { ...a, item_id: 99999 }, { jwt: 'jwt-ops' })).res.status, 404);
  const cl = await call(deps, { ...a, order_id: 3101, item_id: 31010 }, { jwt: 'jwt-ops' });
  assertEquals([cl.res.status, cl.body.error], [409, 'closed']);
  const sub = await call(deps, { ...a, item_id: 30020 }, { jwt: 'jwt-ops' });
  assertEquals([sub.res.status, sub.body.error, sub.body.sub], [409, 'only_in_sub', 3003]);
  const one = setup({ seed: { ...lineSeed(), order_items: lineSeed().order_items.filter((i: any) => i.id === 30010 || i.id === 31010) }, env: PUSH_ON });
  const only = await call(one.deps, a, { jwt: 'jwt-ops' });
  assertEquals([only.res.status, only.body.error], [409, 'only_line']);
  const off = setup({ seed: lineSeed() });
  const r = await call(off.deps, a, { jwt: 'jwt-ops' });
  assertEquals([r.body.result, r.body.reason], ['skipped', 'push_disabled']);
  assertEquals(woo.calls.length + one.woo.calls.length + off.woo.calls.length, 0);
});

Deno.test('the orders archive (0182): a person\'s order action on an archived order → 409 archived with its id, before any read or write on the site; out of the archive it goes on as before', async () => {
  const seed = lineSeed();
  const arch = { ...seed, orders: seed.orders.map((o: any) => (o.id === 3001 ? { ...o, archived_at: '2026-11-30T10:00:00Z' } : o)) };
  const { woo, deps } = setup({ seed: arch, env: PUSH_ON });
  const r = await call(deps, { action: 'line_trash', order_id: 3001, item_id: 30010, reason: 'العميل لغى المنتج' }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body.error, r.body.ids], [409, 'archived', [3001]]);
  const st = await call(deps, { action: 'suborder_status', order_id: 3001, sub_id: 3002, status: 'processing' }, { jwt: 'jwt-ops' });
  assertEquals([st.res.status, st.body.error], [409, 'archived']);
  assertEquals(woo.calls.length, 0, 'nothing read or written on the site');
  const out = setup({ seed: lineSeed(), env: PUSH_ON });
  const ok = await call(out.deps, { action: 'line_trash', order_id: 3001, item_id: 30020, reason: 'العميل لغى المنتج' }, { jwt: 'jwt-ops' });
  assertEquals([ok.res.status, ok.body.error], [409, 'only_in_sub'], 'not archived: the action\'s own rules answer');
});

Deno.test('the orders archive (0182) — the security review of 30 Nov: the guard reads the ids with the action\'s own parsers (a pickup\'s typed Arabic digits / «IB-») and fails closed (a read that fails → 503, nothing on the site; only a project before 0182 has no archive)', async () => {
  const seed = lineSeed();
  const arch = { ...seed, orders: seed.orders.map((o: any) => (o.id === 3001 ? { ...o, archived_at: '2026-11-30T10:00:00Z' } : o)) };
  const a = setup({ seed: arch, env: PUSH_ON });
  const pk = await call(a.deps, { action: 'bosta_pickup', location: 'L1', date: '2026-12-01', slot: '10:00 to 13:00', orders: 'IB-٣٠٠١' }, { jwt: 'jwt-ops' });
  assertEquals([pk.res.status, pk.body.error, pk.body.ids], [409, 'archived', [3001]], 'bosta.js orderIdsOf reads ٣٠٠١ as 3001 — so does the guard');
  const bs = await call(a.deps, { action: 'bosta_send', ids: ['3001'] }, { jwt: 'jwt-ops' });
  assertEquals([bs.res.status, bs.body.error], [409, 'archived']);
  assertEquals(a.woo.calls.length, 0);
  // the archive cannot be read → refused (fail closed), nothing on the site
  const down = setup({ seed: arch, env: PUSH_ON, fail: (c: any) => (c.table === 'orders' && c.op === 'select' && c.columns === 'id' ? { code: 'XX000', message: 'down' } as any : null) });
  const r = await call(down.deps, { action: 'line_trash', order_id: 3001, item_id: 30010, reason: 'العميل لغى المنتج' }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body.error], [503, 'archive_check']);
  assertEquals(down.woo.calls.length, 0);
  // a project before 0182 (no archived_at — 42703) has nothing in the archive: the action's own rules answer
  const old = setup({ seed: lineSeed(), env: PUSH_ON, fail: (c: any) => (c.table === 'orders' && c.op === 'select' && c.columns === 'id' ? { code: '42703', message: 'column orders.archived_at does not exist' } as any : null) });
  const o = await call(old.deps, { action: 'line_trash', order_id: 3001, item_id: 30020, reason: 'العميل لغى المنتج' }, { jwt: 'jwt-ops' });
  assertEquals([o.res.status, o.body.error], [409, 'only_in_sub']);
});

Deno.test('line_trash: the line off the maker\'s sub-order (found by product) and nothing else on the site — the parent is never written (Dokan PR #3454); flagged here (removed + dropped_at), the hub hold released; an unclear sub-order line → 409 sub_line and nothing written', async () => {
  const puts: any[] = [];
  const routes = { 'GET wc/v3/orders/3002': { body: subOrder3002 }, 'PUT wc/v3/orders/3002': (c: any) => { puts.push(['sub', c.body]); return { body: { ...subOrder3002, line_items: [subOrder3002.line_items[1]] } }; } };
  const { db, woo, deps } = setup({ seed: lineSeed(), routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'line_trash', order_id: 3001, item_id: 30010, reason: 'العميل لغى المنتج' }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals([body.result, body.sub, body.released, body.total], ['ok', 3002, 1, null]);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['GET', 'wc/v3/orders/3002'], ['PUT', 'wc/v3/orders/3002']], 'the parent 3001 is never written');
  assertEquals(puts, [['sub', { line_items: [{ id: 9001, product_id: null }] }]]);
  const items = new Map(db.rows('order_items').map((i: any) => [i.id, i]));
  assertEquals([items.get(30010).removed, items.get(30011).removed, items.get(30020).removed], [true, false, false]);
  assertEquals([items.get(30010).dropped_at, items.get(30011).dropped_at], [NOW, null]);
  assertEquals(Number(db.rows('orders').find((o: any) => o.id === 3001).total), 300, 'the order keeps the site\'s total');
  assertEquals(db.rows('inv_moves').filter((m: any) => m.type === 'release').map((m: any) => m.note), ['سحب تلقائي · سطر #30010']);
  // two lines of the same product on the sub-order, neither matching the quantity and total → refused, nothing written
  const twin = { ...subOrder3002, line_items: [{ id: 9001, product_id: 77, quantity: 2, total: '200' }, { id: 9003, product_id: 77, quantity: 3, total: '300' }, subOrder3002.line_items[1]] };
  const t = setup({ seed: lineSeed(), routes: { 'GET wc/v3/orders/3002': { body: twin } }, env: PUSH_ON });
  const r = await call(t.deps, { action: 'line_trash', order_id: 3001, item_id: 30010, reason: 'x' }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body.error, r.body.matches], [409, 'sub_line', 0]);
  assertEquals(t.woo.calls.map((c) => c.method), ['GET']);
  assertEquals(t.db.rows('order_items').filter((i: any) => i.removed).length, 0);
});

Deno.test('line_trash: an order of one maker (no sub-order) → off the order itself (PUT, mirrored, its total); a line of an order with sub-orders that points to none → 409 sub_line, no Woo call', async () => {
  const one = { ...lineSeed(), orders: [...lineSeed().orders, { id: 3201, number: '3201', customer_name: 'z', status: 'جاري التنفيذ', woo_status: 'processing', total: 300, placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' }],
    order_items: [...lineSeed().order_items, { id: 32010, order_id: 3201, name: 'e', qty: 1, total: 100, removed: false, pulled: false, product_id: 80 }, { id: 32011, order_id: 3201, name: 'f', qty: 1, total: 200, removed: false, pulled: false, product_id: 81 }] };
  const after = wooOrder({ id: 3201, number: '3201', status: 'processing', total: '200.00', date_modified_gmt: '2026-11-11T10:00:00', meta_data: [{ key: '_dokan_vendor_id', value: '44' }],
    line_items: [{ id: 32011, product_id: 81, name: 'f', quantity: 1, total: '200', meta_data: [] }] });
  const puts: any[] = [];
  const { db, woo, deps } = setup({ seed: one, routes: { 'PUT wc/v3/orders/3201': (c: any) => { puts.push(c.body); return { body: after }; } }, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'line_trash', order_id: 3201, item_id: 32010, reason: 'x' }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body.result, body.sub, body.total], [200, 'ok', null, '200.00']);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['PUT', 'wc/v3/orders/3201']]);
  assertEquals(puts, [{ line_items: [{ id: 32010, product_id: null }] }]);
  assertEquals(db.rows('order_items').find((i: any) => i.id === 32010).removed, true);
  assertEquals(Number(db.rows('orders').find((o: any) => o.id === 3201).total), 200);
  // order 3001 has sub-orders: a line that points to none cannot be taken off the site safely
  const loose = { ...lineSeed(), order_items: lineSeed().order_items.map((i: any) => (i.id === 30011 ? { ...i, sub_order_id: null } : i)) };
  const l = setup({ seed: loose, env: PUSH_ON });
  const r = await call(l.deps, { action: 'line_trash', order_id: 3001, item_id: 30011, reason: 'x' }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body.error], [409, 'sub_line']);
  assertEquals(l.woo.calls.length, 0);
  assertEquals(l.db.rows('order_items').filter((i: any) => i.removed).length, 0);
});

Deno.test('suborder_status: the site status of a sub-order (a status_map slug), kept from WooCommerce\'s answer; unknown slug / the order itself / no sub → 400 / 404; push off → skipped; the site keeps another status → 502', async () => {
  const puts: any[] = [];
  const routes = { 'PUT wc/v3/orders/3002': (c: any) => { puts.push(c.body); return { body: { id: 3002, status: c.body.status } }; } };
  const { db, woo, deps } = setup({ seed: lineSeed(), routes, env: PUSH_ON });
  const a = { action: 'suborder_status', order_id: 3001, sub_id: 3002, status: 'ready-shipping' };
  assertEquals((await call(deps, a, { jwt: 'jwt-acct' })).res.status, 401);
  assertEquals((await call(deps, a)).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { ...a, status: 'trash' }, { jwt: 'jwt-ops' })).body.error, 'bad_status', 'only what status_map knows');
  assertEquals((await call(deps, { ...a, status: 'Bad Slug' }, { jwt: 'jwt-ops' })).res.status, 400);
  assertEquals((await call(deps, { ...a, sub_id: 3001 }, { jwt: 'jwt-ops' })).res.status, 400, 'the order itself is not a sub-order');
  assertEquals((await call(deps, { ...a, sub_id: 9999 }, { jwt: 'jwt-ops' })).res.status, 404);
  const { res, body } = await call(deps, a, { jwt: 'jwt-ops' });
  assertEquals([res.status, body.result, body.status], [200, 'ok', 'ready-shipping']);
  assertEquals(puts, [{ status: 'ready-shipping' }]);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['PUT', 'wc/v3/orders/3002']]);
  assertEquals(db.rows('sub_orders').find((x: any) => x.woo_order_id === 3002).woo_status, 'ready-shipping');
  assertEquals(db.rows('order_items').find((i: any) => i.id === 30010).status || '', '', 'the team\'s line status is untouched');
  const off = setup({ seed: lineSeed() });
  assertEquals((await call(off.deps, a, { jwt: 'jwt-ops' })).body.reason, 'push_disabled');
  assertEquals(off.woo.calls.length, 0);
  const kept = setup({ seed: lineSeed(), routes: { 'PUT wc/v3/orders/3002': { body: { id: 3002, status: 'processing' } } }, env: PUSH_ON });
  const k = await call(kept.deps, a, { jwt: 'jwt-ops' });
  assertEquals([k.res.status, k.body.error], [502, 'woo_kept_status']);
  assertEquals(kept.db.rows('sub_orders').find((x: any) => x.woo_order_id === 3002).woo_status ?? null, null);
});

Deno.test('a sub-order the site no longer has (Dokan deleted it in a re-split): suborder_status / line_qty / line_trash answer 404 sub_gone, write nothing here and log it skipped', async () => {
  const st = setup({ seed: lineSeed(), routes: { 'PUT wc/v3/orders/3002': INVALID_ID }, env: PUSH_ON });
  const s = await call(st.deps, { action: 'suborder_status', order_id: 3001, sub_id: 3002, status: 'ready-shipping' }, { jwt: 'jwt-ops' });
  assertEquals([s.res.status, s.body], [404, { error: 'sub_gone', sub: 3002 }]);
  assertEquals(st.db.rows('sub_orders').find((x: any) => x.woo_order_id === 3002).woo_status ?? null, null, 'the mirror keeps the last status we knew (none in this seed)');
  assertEquals(st.db.writes('sub_orders').length, 0);
  const log = st.db.rows('woo_sync_log')[0];
  assertEquals([log.action, log.result, log.detail], ['suborder_status', 'skipped', { reason: 'sub_gone', sub: 3002, status: 'ready-shipping' }]);
  // the sub-order's read answers 404: the quantity, the delete and the add of a product stop there
  const gone = { 'GET wc/v3/orders/3002': { status: 404, body: { code: 'woocommerce_rest_shop_order_invalid_id', message: 'Invalid ID.' } } };
  const q = setup({ seed: lineSeed(), routes: gone, env: PUSH_ON });
  const rq = await call(q.deps, { action: 'line_qty', order_id: 3001, item_id: 30011, qty: 3 }, { jwt: 'jwt-ops' });
  assertEquals([rq.res.status, rq.body.error, wooWrites(q.woo)], [404, 'sub_gone', []]);
  assertEquals(q.db.rows('woo_sync_log')[0].detail.reason, 'sub_gone');
  const d = setup({ seed: lineSeed(), routes: gone, env: PUSH_ON });
  const rd = await call(d.deps, { action: 'line_trash', order_id: 3001, item_id: 30010, reason: 'x' }, { jwt: 'jwt-ops' });
  assertEquals([rd.res.status, rd.body.error, wooWrites(d.woo), d.db.rows('order_items').filter((i: any) => i.removed).length], [404, 'sub_gone', [], 0]);
});

// ---------------------------------------------------------------- line_qty (the owner 14 Nov — «تعديل كمية في الصب اوردر الفرعي»)
const sub3002Priced = { ...subOrder3002, total: '150.00', line_items: [subOrder3002.line_items[0], { ...subOrder3002.line_items[1], subtotal: '60', total: '50' }] };

Deno.test('line_qty: orders.status = F only, never the sync secret; qty an integer 1–99; closed → 409; the same quantity → 409 same; a line in the hub (pulled, or an open lot) → 409 in_hub; push off → skipped, no Woo call', async () => {
  const { woo, deps } = setup({ seed: lineSeed(), env: PUSH_ON });
  const a = { action: 'line_qty', order_id: 3001, item_id: 30011, qty: 3 };
  assertEquals((await call(deps, a, { jwt: 'jwt-acct' })).res.status, 401);
  assertEquals((await call(deps, a)).res.status, 401, 'never the sync secret');
  for (const qty of [0, 1.5, 100, '2', null]) assertEquals((await call(deps, { ...a, qty }, { jwt: 'jwt-ops' })).res.status, 400, 'qty ' + qty);
  assertEquals((await call(deps, { ...a, item_id: 99999 }, { jwt: 'jwt-ops' })).res.status, 404);
  const cl = await call(deps, { ...a, order_id: 3101, item_id: 31010 }, { jwt: 'jwt-ops' });
  assertEquals([cl.res.status, cl.body.error], [409, 'closed']);
  const same = await call(deps, { ...a, qty: 1 }, { jwt: 'jwt-ops' });
  assertEquals([same.res.status, same.body.error], [409, 'same']);
  const pulled = await call(deps, { ...a, item_id: 30010 }, { jwt: 'jwt-ops' });
  assertEquals([pulled.res.status, pulled.body.error], [409, 'in_hub'], 'a line pulled from the hub');
  const lot = setup({ seed: { ...lineSeed(), inv_lots: [...lineSeed().inv_lots, { id: 'lt2', sku: 'IBT-B', name: 'b', reason: 'تجميع أوردر', status: 'في المخزن', item_id: 30011, closed_at: null }] }, env: PUSH_ON });
  const inHub = await call(lot.deps, a, { jwt: 'jwt-ops' });
  assertEquals([inHub.res.status, inHub.body.error], [409, 'in_hub'], 'a line with an open lot in the hub');
  const off = setup({ seed: lineSeed() });
  const r = await call(off.deps, a, { jwt: 'jwt-ops' });
  assertEquals([r.body.result, r.body.reason], ['skipped', 'push_disabled']);
  assertEquals(woo.calls.length + lot.woo.calls.length + off.woo.calls.length, 0);
  assertEquals(off.db.rows('order_items').find((i: any) => i.id === 30011).qty, 1);
});

Deno.test('line_qty: the maker\'s sub-order line gets the new quantity at its own piece price and nothing else on the site — the parent is never written (PR #3454); stamped here (qty_set / total_set, 0091), the sub-order total from the answer; the site keeping the old quantity → 502, nothing written', async () => {
  const puts: any[] = [];
  const routes = { 'GET wc/v3/orders/3002': { body: sub3002Priced },
    'PUT wc/v3/orders/3002': (c: any) => { puts.push(c.body); return { body: { ...sub3002Priced, total: '250.00', line_items: [sub3002Priced.line_items[0], { ...sub3002Priced.line_items[1], quantity: 3, subtotal: '180.00', total: '150.00' }] } }; } };
  const { db, woo, deps } = setup({ seed: lineSeed(), routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'line_qty', order_id: 3001, item_id: 30011, qty: 3 }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200, JSON.stringify(body));
  assertEquals([body.result, body.sub, body.qty, body.line_total, body.total], ['ok', 3002, 3, 150, null]);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['GET', 'wc/v3/orders/3002'], ['PUT', 'wc/v3/orders/3002']], 'the parent 3001 is never written');
  assertEquals(puts, [{ line_items: [{ id: 9002, quantity: 3, subtotal: '180.00', total: '150.00' }] }]);
  const it = db.rows('order_items').find((i: any) => i.id === 30011);
  assertEquals([it.qty, it.total, it.qty_set, it.total_set, it.removed], [3, 150, 3, 150, false]);
  assertEquals(Number(db.rows('sub_orders').find((x: any) => x.id === 11).total), 250);
  assertEquals(Number(db.rows('orders').find((o: any) => o.id === 3001).total), 300, 'the order keeps the site\'s total');
  const log = db.rows('woo_sync_log').find((x: any) => x.action === 'line_qty');
  assertEquals([log.result, log.detail], ['ok', { line: 30011, sub: 3002, from: 1, to: 3 }]);
  // down again (a piece off): 3 → 2 at the same piece price
  const down = setup({ seed: { ...lineSeed(), order_items: lineSeed().order_items.map((i: any) => (i.id === 30011 ? { ...i, qty: 3, total: 150 } : i)) },
    routes: { 'GET wc/v3/orders/3002': { body: { ...sub3002Priced, line_items: [sub3002Priced.line_items[0], { ...sub3002Priced.line_items[1], quantity: 3, subtotal: '180', total: '150' }] } },
      'PUT wc/v3/orders/3002': (c: any) => ({ body: { ...sub3002Priced, line_items: [{ ...c.body.line_items[0] }] } }) }, env: PUSH_ON });
  const d = await call(down.deps, { action: 'line_qty', order_id: 3001, item_id: 30011, qty: 2 }, { jwt: 'jwt-ops' });
  assertEquals([d.res.status, d.body.qty, d.body.line_total], [200, 2, 100]);
  assertEquals(down.woo.calls[1].body, { line_items: [{ id: 9002, quantity: 2, subtotal: '120.00', total: '100.00' }] });
  // the site keeps the old quantity → 502, nothing stamped
  const kept = setup({ seed: lineSeed(), routes: { 'GET wc/v3/orders/3002': { body: sub3002Priced }, 'PUT wc/v3/orders/3002': { body: sub3002Priced } }, env: PUSH_ON });
  const k = await call(kept.deps, { action: 'line_qty', order_id: 3001, item_id: 30011, qty: 3 }, { jwt: 'jwt-ops' });
  assertEquals([k.res.status, k.body.error], [502, 'woo_kept_qty']);
  const ki = kept.db.rows('order_items').find((i: any) => i.id === 30011);
  assertEquals([ki.qty, ki.qty_set ?? null], [1, null]);
  // two lines of the same product on the sub-order, neither matching → 409 sub_line, no PUT
  const twin = { ...subOrder3002, line_items: [subOrder3002.line_items[0], { id: 9002, product_id: 78, quantity: 2, total: '100' }, { id: 9003, product_id: 78, quantity: 4, total: '200' }] };
  const tw = setup({ seed: lineSeed(), routes: { 'GET wc/v3/orders/3002': { body: twin } }, env: PUSH_ON });
  const t = await call(tw.deps, { action: 'line_qty', order_id: 3001, item_id: 30011, qty: 3 }, { jwt: 'jwt-ops' });
  assertEquals([t.res.status, t.body.error], [409, 'sub_line']);
  assertEquals(tw.woo.calls.map((c) => c.method), ['GET']);
});

Deno.test('line_qty: an order of one maker → the order itself (GET + PUT), mirrored from the answer (its line and its total), no stamp; a line of an order with sub-orders that points to none → 409 sub_line, no Woo call', async () => {
  const one = { ...lineSeed(), orders: [...lineSeed().orders, { id: 3201, number: '3201', customer_name: 'z', status: 'جاري التنفيذ', woo_status: 'processing', total: 400, placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' }],
    order_items: [...lineSeed().order_items, { id: 32010, order_id: 3201, name: 'e', qty: 2, total: 200, removed: false, pulled: false, product_id: 80 }, { id: 32011, order_id: 3201, name: 'f', qty: 1, total: 200, removed: false, pulled: false, product_id: 81 }] };
  const live = wooOrder({ id: 3201, number: '3201', status: 'processing', total: '400.00', date_modified_gmt: '2026-11-14T09:00:00', meta_data: [{ key: '_dokan_vendor_id', value: '44' }],
    line_items: [{ id: 32010, product_id: 80, name: 'e', quantity: 2, subtotal: '200', total: '200', meta_data: [] }, { id: 32011, product_id: 81, name: 'f', quantity: 1, subtotal: '200', total: '200', meta_data: [] }] });
  const after = wooOrder({ id: 3201, number: '3201', status: 'processing', total: '300.00', date_modified_gmt: '2026-11-14T10:00:00', meta_data: [{ key: '_dokan_vendor_id', value: '44' }],
    line_items: [{ id: 32010, product_id: 80, name: 'e', quantity: 1, subtotal: '100.00', total: '100.00', meta_data: [] }, { id: 32011, product_id: 81, name: 'f', quantity: 1, subtotal: '200', total: '200', meta_data: [] }] });
  const puts: any[] = [];
  const { db, woo, deps } = setup({ seed: one, routes: { 'GET wc/v3/orders/3201': { body: live }, 'PUT wc/v3/orders/3201': (c: any) => { puts.push(c.body); return { body: after }; } }, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'line_qty', order_id: 3201, item_id: 32010, qty: 1 }, { jwt: 'jwt-ops' });
  assertEquals([res.status, body.result, body.sub, body.qty, body.total], [200, 'ok', null, 1, '300.00']);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['GET', 'wc/v3/orders/3201'], ['PUT', 'wc/v3/orders/3201']]);
  assertEquals(puts, [{ line_items: [{ id: 32010, quantity: 1, subtotal: '100.00', total: '100.00' }] }]);
  const it = db.rows('order_items').find((i: any) => i.id === 32010);
  assertEquals([it.qty, Number(it.total), it.qty_set ?? null], [1, 100, null]);
  assertEquals(Number(db.rows('orders').find((o: any) => o.id === 3201).total), 300);
  const loose = { ...lineSeed(), order_items: lineSeed().order_items.map((i: any) => (i.id === 30011 ? { ...i, sub_order_id: null } : i)) };
  const l = setup({ seed: loose, env: PUSH_ON });
  const r = await call(l.deps, { action: 'line_qty', order_id: 3001, item_id: 30011, qty: 2 }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body.error], [409, 'sub_line']);
  assertEquals(l.woo.calls.length, 0);
});

// ---------------------------------------------------------------- phase 7 (decision 1 c): the site quantity from the hub
const invLot = (id: string, sku: string, o: Record<string, unknown> = {}) => ({ id, sku, name: sku, reason: 'متاح للبيع', status: 'متاح', mode: 'ملك ابتكر', cost: 0, since: '2026-11-01', closed_at: null, ...o });
const invSeed = {
  products: [{ id: 501, sku: 'IBT-OWN', name: 'Lamp', status: 'publish', lang: 'en', translation_ids: { ar: 601, en: 501 } }, { id: 601, sku: 'IBT-OWN', name: 'لمبة', status: 'publish', lang: 'ar', translation_ids: { ar: 601, en: 501 } },
    { id: 502, sku: 'IBT-AM', name: 'Vase', status: 'publish', lang: 'en', translation_ids: { en: 502 } }],
  inv_lots: [invLot('l1', 'IBT-OWN'), invLot('l2', 'IBT-AM', { mode: 'أمانة' }), invLot('l3', 'IBT-GONE')],
  inv_moves: [{ id: 1, lot_id: 'l1', type: 'in', qty: 4 }, { id: 2, lot_id: 'l1', type: 'reserve', qty: 1 }, { id: 3, lot_id: 'l2', type: 'in', qty: 9 }, { id: 4, lot_id: 'l3', type: 'in', qty: 2 }],
  settings: [{ section: 'inventory', data: { wooSync: true } }],
};

// ---------------------------------------------------------------- carts (phase 12 T7, decisions 7 / 13)

Deno.test('carts: the site snippet\'s rows → cs_carts on cart_id (phone, name, total, items, status, the recovery link on the site only — no contents); the snippet missing (404) → installed false and no log row; the cron or the admin only', async () => {
  const feed = [
    { id: 41, email: 'noha@example.test', phone: '+20 101 234 5678', name: 'نهى عبد الرحمن', total: 1250.5, items: 2, status: 'normal', unsubscribed: false, updated_at: '2026-10-25T08:00:00+00:00', url: 'https://woo.test/checkout/?wcf_ac_token=abc', cart_contents: 'never read' },
    { id: 42, email: '', phone: '01099999999', name: '', total: 300, items: 1, status: 'completed', unsubscribed: true, updated_at: '2026-10-25T07:00:00+00:00', url: 'https://evil.test/checkout/' },
    { id: 'x' },
  ];
  const { db, woo, deps } = setup({ routes: { 'GET ibtekr/v1/carts': (c: any) => (c.query.probe === '1' ? { body: { tables: [{ table: 'wp_woodmart_abandoned_carts', columns: ['ID', 'email'], rows: 3 }], woodmart: true } } : c.query.hours === '48' ? { body: feed } : { status: 400, body: {} }) } });
  const { res, body } = await call(deps, { action: 'carts' });
  assertEquals(res.status, 200, JSON.stringify(body));
  assertEquals(body.counts, { installed: true, carts: 2, bad: 1, failed_rows: 0 });
  assertEquals(db.rows('cs_carts').map((r: any) => [r.cart_id, r.email, r.phone, r.name, r.total, r.items, r.status, r.unsubscribed, r.url, r.site_updated_at]),
    [[41, 'noha@example.test', '+201012345678', 'نهى عبد الرحمن', 1250.5, 2, 'normal', false, 'https://woo.test/checkout/?wcf_ac_token=abc', '2026-10-25T08:00:00.000Z'],
     [42, '', '01099999999', '', 300, 1, 'completed', true, '', '2026-10-25T07:00:00.000Z']]);
  assertFalse(JSON.stringify(db.rows('cs_carts')).includes('never read'), 'the cart contents never land');
  assert(woo.calls.every((c) => c.method === 'GET' && c.path === 'ibtekr/v1/carts'), 'one read-only route');
  assertEquals(woo.calls[0].headers.authorization, WC_AUTH, 'the WooCommerce keys');
  assertEquals([db.rows('woo_sync_log').at(-1).entity, db.rows('woo_sync_log').at(-1).result], ['cs_carts', 'ok']);
  // the admin by hand; a member who is not admin cannot; the snippet missing = skipped, not an error
  assertEquals((await call(deps, { action: 'carts' }, { jwt: 'jwt-admin' })).res.status, 200);
  assertEquals((await call(deps, { action: 'carts' }, { jwt: 'jwt-ops' })).res.status, 401);
  // the probe: the admin reads what the site has (tables + columns, no rows); the cron cannot
  const pr = await call(deps, { action: 'carts', probe: true }, { jwt: 'jwt-admin' });
  assertEquals([pr.res.status, pr.body.installed], [200, true]); assertEquals(woo.calls.at(-1)!.query.probe, '1');
  assertEquals((await call(deps, { action: 'carts', probe: true })).res.status, 401, 'the sync secret cannot probe');
  const none = setup();
  const r2 = await call(none.deps, { action: 'carts' });
  assertEquals([r2.res.status, r2.body.counts], [200, { installed: false, carts: 0, bad: 0, failed_rows: 0 }]);
  assertEquals(none.db.rows('woo_sync_log').filter((r: any) => r.entity === 'cs_carts').length, 0, 'no log row while the snippet is not on the site'); assertEquals(none.db.rows('cs_carts').length, 0);
  // the live site without the snippet (9–14 Nov): WordPress answers the unknown route with 401 invalid_username (it reads the WC keys as
  // an application password) — the same «not installed», for the pull and the probe; any other 401 is still a failure
  const wp401 = { status: 401, body: { code: 'invalid_username', message: 'Unknown username.', data: { status: 401 } } };
  const off = setup({ routes: { 'GET ibtekr/v1/carts': wp401 } });
  const r3 = await call(off.deps, { action: 'carts' });
  assertEquals([r3.res.status, r3.body.counts], [200, { installed: false, carts: 0, bad: 0, failed_rows: 0 }]);
  assertEquals(off.db.rows('woo_sync_log').filter((r: any) => r.entity === 'cs_carts' || r.result === 'error').length, 0, 'no error row');
  const p3 = await call(off.deps, { action: 'carts', probe: true }, { jwt: 'jwt-admin' });
  assertEquals([p3.res.status, p3.body.installed], [200, false]);
  const bad = setup({ routes: { 'GET ibtekr/v1/carts': { status: 401, body: { code: 'woocommerce_rest_cannot_view', message: 'no' } } } });
  assert((await call(bad.deps, { action: 'carts' })).res.status >= 500, 'a refusal of the keys by the snippet itself stays a failure');
});

Deno.test('inventory_push: the owned SKUs\' available pieces onto the product and its translation (manage_stock + stock_quantity), the mirror follows; a «أمانة» SKU untouched; a SKU not on the site counted missing; inventory.edit + products.edit; never the sync secret', async () => {
  const puts: [string, unknown][] = [];
  const routes = { 'PUT wc/v3/products/501': (c: any) => { puts.push(['501', c.body]); return { body: { id: 501 } }; }, 'PUT wc/v3/products/601': (c: any) => { puts.push(['601', c.body]); return { body: { id: 601 } }; } };
  const { db, deps } = setup({ seed: invSeed, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'inventory_push' }, { jwt: 'jwt-inv' });
  assertEquals(res.status, 200);
  assertEquals([body.counts, body.missing], [{ pushed: 1, missing: 1, failed: 0 }, ['IBT-GONE']]);
  assertEquals(puts, [['501', { manage_stock: true, stock_quantity: 3 }], ['601', { manage_stock: true, stock_quantity: 3 }]], '4 in − 1 reserved; the Arabic translation too; IBT-AM (أمانة) never');
  assertEquals(db.rows('products').map((p: any) => [p.id, p.stock_quantity ?? null]), [[501, 3], [601, 3], [502, null]]);
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.action, log.result, log.detail.pushed, log.detail.missing], ['inventory_push', 'ok', 1, 1]);
  assertEquals((await call(deps, { action: 'inventory_push', skus: ['IBT-AM'] }, { jwt: 'jwt-inv' })).body.counts, { pushed: 0, missing: 0, failed: 0 }, 'a maker\'s SKU is not followed');
  assertEquals((await call(deps, { action: 'inventory_push', skus: 'IBT-OWN' }, { jwt: 'jwt-inv' })).body.field, 'skus');
  assertEquals((await call(deps, { action: 'inventory_push' }, { jwt: 'jwt-pedit' })).res.status, 401, 'products.edit is not inventory.edit');
  assertEquals((await call(deps, { action: 'inventory_push' }, { jwt: 'jwt-invonly' })).res.status, 401, 'inventory.edit alone cannot set a product\'s stock (the lot\'s mode and SKU are the member\'s input)');
  assertEquals((await call(deps, { action: 'inventory_push' })).res.status, 401, 'never the sync secret');
  assertEquals(puts.length, 2);
});

Deno.test('inventory_push is off by default (wooSync not set) and gated by WOO_PUSH_ENABLED', async () => {
  const off = setup({ seed: { ...invSeed, settings: [] }, env: PUSH_ON });
  assertEquals((await call(off.deps, { action: 'inventory_push' }, { jwt: 'jwt-inv' })).body, { action: 'inventory_push', result: 'skipped', reason: 'off' });
  const gate = setup({ seed: invSeed });
  assertEquals((await call(gate.deps, { action: 'inventory_push' }, { jwt: 'jwt-admin' })).body, { action: 'inventory_push', result: 'skipped', reason: 'push_disabled' });
  assertEquals([...off.woo.calls, ...gate.woo.calls].length, 0);
});

// ---------------------------------------------------------------- an order from the chat (phase 13 T3, decision 7)
Deno.test('order_create: orders.status = F (a person, never the sync secret); the customer from our row, the lines from the mirror; POST wc/v3/orders pending / unpaid; mirrored at once; the pay link; a trashed product → 400; order_pay_link for a pending order of that customer only', async () => {
  const CUST = '00000000-0000-4000-8000-00000000c0b1';
  const posts: any[] = [];
  const woo = { id: 7001, number: '7001', status: 'pending', total: '1500.00', order_key: 'wc_order_AbC123xyz', payment_url: 'https://shop.test/checkout/order-pay/7001/?pay_for_order=true&key=wc_order_AbC123xyz', date_created_gmt: '2026-11-09T12:00:00', date_modified_gmt: '2026-11-09T12:00:00', created_via: 'ibtekr-ops', billing: { first_name: 'نهى', last_name: 'ع', phone: '01012345678', city: 'القاهرة', address_1: 'شارع 9' }, shipping: {}, meta_data: [], line_items: [{ id: 70010, product_id: 9001, name: 'Cushion', quantity: 2, total: '1500', meta_data: [] }] };
  const { db, deps } = setup({ env: { WOO_PUSH_ENABLED: '1', WOO_URL: 'https://shop.test' }, seed: { cs_customers: [{ id: CUST, name: 'نهى عبد الرحمن', phone: '01012345678', city: 'القاهرة', address: 'شارع 9' }], products: [{ id: 9001, sku: 'S1', name: 'Cushion', vendor_id: vendorId(44) }, { id: 9002, sku: 'S2', name: 'Gone', vendor_id: vendorId(44), trashed_at: NOW }] },
    routes: { 'POST wc/v3/orders': (c: any) => { posts.push(c.body); return { body: woo }; }, 'GET wc/v3/orders': (c: any) => (c.query.parent ? { body: [] } : undefined), 'GET wc/v3/orders/7001': { body: woo } } });
  assertEquals((await call(deps, { action: 'order_create', customer_id: CUST, items: [{ product_id: 9001, qty: 2 }] })).res.status, 401, 'the sync secret never makes an order');
  assertEquals((await call(deps, { action: 'order_create', customer_id: CUST, items: [{ product_id: 9001, qty: 2 }] }, { jwt: 'jwt-acct' })).res.status, 401, 'orders.status P');
  assertEquals((await call(deps, { action: 'order_create', customer_id: CUST, items: [{ product_id: 9002 }] }, { jwt: 'jwt-ops' })).body, { error: 'bad_request', field: 'product', product_id: 9002 });
  const r = await call(deps, { action: 'order_create', customer_id: CUST, items: [{ product_id: 9001, qty: 2 }], note: 'بعد 5 م', conversation_id: '00000000-0000-4000-8000-00000000d0d1' }, { jwt: 'jwt-ops' });
  assertEquals(r.body, { action: 'order_create', result: 'ok', id: 7001, number: '7001', payment_url: 'https://shop.test/checkout/order-pay/7001/?pay_for_order=true&key=wc_order_AbC123xyz' });
  assertEquals([posts[0].status, posts[0].set_paid, posts[0].billing.phone, posts[0].billing.first_name, posts[0].line_items, posts[0].customer_note], ['pending', false, '01012345678', 'نهى', [{ product_id: 9001, quantity: 2 }], 'بعد 5 م']);
  assertEquals(db.row('orders', 7001)?.status, 'قيد الانتظار', 'mirrored at once');
  assertFalse(JSON.stringify(db.row('orders', 7001).raw).includes('wc_order_'), 'the order key never sits in the mirror');
  assertEquals(db.rows('woo_sync_log').filter((l: any) => l.action === 'create').map((l: any) => [l.result, l.detail.lines]), [['ok', 1]]);
  // the pay link of that order for that customer; another customer / a completed order / the sync secret: no
  const p = await call(deps, { action: 'order_pay_link', order_id: 7001, customer_id: CUST }, { jwt: 'jwt-ops' });
  assertEquals(p.body, { action: 'order_pay_link', result: 'ok', id: 7001, number: '7001', url: 'https://shop.test/checkout/order-pay/7001/?pay_for_order=true&key=wc_order_AbC123xyz' });
  assertEquals((await call(deps, { action: 'order_pay_link', order_id: 7001, customer_id: '00000000-0000-4000-8000-00000000c0b9' }, { jwt: 'jwt-ops' })).res.status, 404);
  await db.from('orders').update({ status: 'مكتمل' }).eq('id', 7001);
  assertEquals((await call(deps, { action: 'order_pay_link', order_id: 7001 }, { jwt: 'jwt-ops' })).body.error, 'not_payable');
  assertEquals((await call(deps, { action: 'order_pay_link', order_id: 7001 })).res.status, 401);
  // the gate off: nothing posted
  const off = setup({ env: { WOO_URL: 'https://shop.test' }, seed: { cs_customers: [{ id: CUST, name: 'نهى', phone: '01012345678' }], products: [{ id: 9001, sku: 'S1', name: 'C', vendor_id: vendorId(44) }] } });
  assertEquals((await call(off.deps, { action: 'order_create', customer_id: CUST, items: [{ product_id: 9001 }] }, { jwt: 'jwt-ops' })).body.reason, 'push_disabled');
});

// ---------------------------------------------------------------- 0078: the settlement and «تسوية دلوقتي» (withdraw_create)

const STORE_BANK = { id: 44, payment: { bank: { ac_name: 'Art Craft', ac_number: '123456789012', bank_name: 'CIB' } } }; // a store with its bank account on Dokan

Deno.test('0078 withdrawals: a request that turned approved on Dokan (pending here before, or new and asked from 11 Nov) settles the maker; the history and an already-approved one never', async () => {
  const wd = (id: number, status: string, created: string) => ({ id, user: { id: 44 }, amount: '900.00', status, method: 'bank', created });
  const seed = { dokan_withdrawals: [
    { id: 1, woo_vendor_id: 44, vendor_id: vendorId(44), amount: 900, status: 'pending', method: 'bank', requested_at: '2026-10-28 10:00:00' },
    { id: 2, woo_vendor_id: 44, vendor_id: vendorId(44), amount: 900, status: 'approved', method: 'bank', requested_at: '2026-11-12 10:00:00' }] };
  const routes = { 'GET dokan/v1/withdraw': page([wd(1, 'approved', '2026-10-28 10:00:00'), wd(2, 'approved', '2026-11-12 10:00:00'), wd(3, 'approved', '2026-11-12 11:00:00'), wd(4, 'approved', '2026-09-01 10:00:00'), wd(5, 'pending', '2026-11-12 12:00:00')]),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 120 }, revenue: { earning: 5000, sales: 7000, orders: 9 } } } };
  const settles: any[] = [];
  const { db, woo, deps } = setup({ seed, routes, rpc: { acc_settle_withdrawal: (a: any) => { settles.push(a); return { amount: 900, consumed: 0, cash: 900, carry_out: 0, moves: 0 }; } } });
  const { body } = await call(deps, { action: 'withdrawals' }, { jwt: 'jwt-acct' });
  assertEquals(body.counts.settled, 2);
  assertEquals(settles, [{ p_withdraw: 1, p_source: 'dokan', p_by: null }, { p_withdraw: 3, p_source: 'dokan', p_by: null }]);
  // the settled maker's Dokan balance is read after the requests (with every maker's — the owner 18 Nov), once
  assertEquals(woo.calls.filter((c: any) => c.method === 'GET' && c.path === 'dokan/v1/stores/44/stats').length, 1);
  const bal = db.rows('dokan_balances').find((r: any) => r.vendor_id === vendorId(44));
  assertEquals([bal.balance, bal.earning, bal.sales, bal.orders], [120, 5000, 7000, 9]);
  assertEquals(woo.calls.filter((c: any) => c.path === 'dokan/v1/stores/2376/stats').length, 1, 'every maker read once (the owner 18 Nov)');
});

Deno.test('0078 withdrawals: a settlement the database refuses is logged with its code only and the pull goes on', async () => {
  const routes = { 'GET dokan/v1/withdraw': page([{ id: 3, user: { id: 44 }, amount: '900.00', status: 'approved', method: 'bank', created: '2026-11-12 11:00:00' }]) };
  const { db, deps } = setup({ routes, rpc: { acc_settle_withdrawal: () => { throw Object.assign(new Error('nope'), { code: '22023' }); } } });
  const { res, body } = await call(deps, { action: 'withdrawals' }, { jwt: 'jwt-acct' });
  assertEquals([res.status, body.counts.withdrawals, body.counts.settled], [200, 1, 0]);
  const log = db.rows('woo_sync_log').find((r: any) => r.entity === 'acc_vendor_settlements');
  assertEquals([log.entity_id, log.action, log.result, log.detail], ['3', 'settle', 'error', { code: '22023' }]);
});

Deno.test('0078 withdraw_create: the admin or accounts.approve = F only (never the sync secret); a request for the maker\'s whole Dokan balance by bank, pending, mirrored at once', async () => {
  const routes = {
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 25000 }, revenue: { earning: 30000 } } },
    'GET dokan/v1/stores/44': { body: STORE_BANK },
    'POST dokan/v1/withdraw': (c: any) => ({ status: 201, body: { id: 77, user: { id: c.body.user_id }, amount: String(c.body.amount), status: 'pending', method: c.body.method, created: '2026-11-11 15:00:00', note: c.body.note, details: { bank: { ac_number: '123456789012' } } } }),
  };
  const { db, woo, deps } = setup({ routes, env: PUSH_ON });
  assertEquals((await call(deps, { action: 'withdraw_create', vendor_id: vendorId(44) })).res.status, 401, 'the sync secret never asks');
  assertEquals((await call(deps, { action: 'withdraw_create', vendor_id: vendorId(44) }, { jwt: 'jwt-acct' })).res.status, 401, 'accounts.approve N');
  assertEquals(woo.calls.length, 0);
  const { res, body } = await call(deps, { action: 'withdraw_create', vendor_id: vendorId(44), user_id: 2376 }, { jwt: 'jwt-approver' });
  assertEquals(res.status, 200);
  assertEquals(body, { action: 'withdraw_create', result: 'ok', id: 77, amount: 25000, status: 'pending' });
  assertEquals(woo.calls.map((c: any) => [c.method, c.path, c.body ?? null]), [['GET', 'dokan/v1/stores/44/stats', null], ['GET', 'dokan/v1/stores/44', null], ['POST', 'dokan/v1/withdraw', { user_id: 44, amount: 25000, method: 'bank', note: 'تسوية من سيستم إبتكر' }]]);
  const row = db.row('dokan_withdrawals', 77);
  assertEquals([row.woo_vendor_id, row.vendor_id, row.amount, row.status, row.method], [44, vendorId(44), 25000, 'pending', 'bank']);
  assertEquals(row.internal, true, 'the meeting of 23 Nov [#19]: the system made it — «داخلي»');
  assertFalse(JSON.stringify(db.rows('dokan_withdrawals')).includes('123456789012'), 'never the bank details');
  // a second ask while it is pending → skipped, no call
  const again = await call(deps, { action: 'withdraw_create', vendor_id: vendorId(44) }, { jwt: 'jwt-admin' });
  assertEquals([again.body.result, again.body.reason, again.body.id], ['skipped', 'pending_exists', 77]);
  assertEquals(woo.calls.length, 3);
});

Deno.test('the owner 22 Nov withdraw_create: the amount typed (up to the Dokan balance read now) — over it is skipped with the balance, a bad one 400, nothing written', async () => {
  const routes = {
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 31998.2 } } },
    'GET dokan/v1/stores/44': { body: STORE_BANK },
    'POST dokan/v1/withdraw': (c: any) => ({ status: 201, body: { id: 78, user: { id: c.body.user_id }, amount: String(c.body.amount), status: 'pending', method: c.body.method, created: '2026-11-22 15:00:00' } }),
  };
  const over = setup({ routes, env: PUSH_ON });
  const a = await call(over.deps, { action: 'withdraw_create', vendor_id: vendorId(44), amount: 32000 }, { jwt: 'jwt-admin' });
  assertEquals([a.res.status, a.body.result, a.body.reason, a.body.balance], [200, 'skipped', 'over_balance', 31998.2]);
  assert(over.woo.calls.every((c: any) => c.method === 'GET'));
  assertEquals(over.db.rows('dokan_withdrawals').length, 0);
  for (const bad of [0, -5, 10.005, 'abc', 1e9]) assertEquals((await call(over.deps, { action: 'withdraw_create', vendor_id: vendorId(44), amount: bad }, { jwt: 'jwt-admin' })).res.status, 400, String(bad));
  const ok = setup({ routes, env: PUSH_ON });
  const b = await call(ok.deps, { action: 'withdraw_create', vendor_id: vendorId(44), amount: 1000.5 }, { jwt: 'jwt-admin' });
  assertEquals(b.body, { action: 'withdraw_create', result: 'ok', id: 78, amount: 1000.5, status: 'pending' });
  assertEquals(ok.woo.calls.find((c: any) => c.method === 'POST')?.body, { user_id: 44, amount: 1000.5, method: 'bank', note: 'تسوية من سيستم إبتكر' });
  const all = setup({ routes, env: PUSH_ON });
  assertEquals((await call(all.deps, { action: 'withdraw_create', vendor_id: vendorId(44), amount: 31998.2 }, { jwt: 'jwt-admin' })).body.amount, 31998.2, 'the whole balance typed is allowed');
});

Deno.test('0078 withdraw_create: WOO_PUSH_ENABLED off, no balance, no store, a bad id — and Dokan\'s refusal comes back with its code', async () => {
  const off = setup({ routes: { 'GET dokan/v1/stores/44/stats': { body: { others: { balance: 100 } } } } });
  const a = await call(off.deps, { action: 'withdraw_create', vendor_id: vendorId(44) }, { jwt: 'jwt-admin' });
  assertEquals([a.body.result, a.body.reason], ['skipped', 'push_disabled']);
  assertEquals(off.woo.calls.length, 0);
  const empty = setup({ routes: { 'GET dokan/v1/stores/44/stats': { body: { others: { balance: 0 } } } }, env: PUSH_ON });
  const b = await call(empty.deps, { action: 'withdraw_create', vendor_id: vendorId(44) }, { jwt: 'jwt-admin' });
  assertEquals([b.body.result, b.body.reason], ['skipped', 'no_balance']);
  assert(empty.woo.calls.every((c: any) => c.method === 'GET'));
  const none = setup({ seed: { vendors: [{ ...vendorRow(44), woo_vendor_id: null }] }, env: PUSH_ON });
  assertEquals((await call(none.deps, { action: 'withdraw_create', vendor_id: vendorId(44) }, { jwt: 'jwt-admin' })).res.status, 409);
  assertEquals((await call(none.deps, { action: 'withdraw_create', vendor_id: 'x' }, { jwt: 'jwt-admin' })).res.status, 400);
  const refused = setup({ routes: { 'GET dokan/v1/stores/44/stats': { body: { others: { balance: 300 } } }, 'GET dokan/v1/stores/44': { body: STORE_BANK }, 'POST dokan/v1/withdraw': { status: 400, body: { code: 'dokan_rest_withdraw_error', message: 'Withdraw amount must be greater than 500' } } }, env: PUSH_ON });
  const c = await call(refused.deps, { action: 'withdraw_create', vendor_id: vendorId(44) }, { jwt: 'jwt-admin' });
  assertEquals([c.res.status, c.body.result, c.body.reason, c.body.hint], [409, 'refused', 'dokan_rest_withdraw_error', 'limit']);
  assertEquals(refused.db.rows('dokan_withdrawals').length, 0);
  const log = refused.db.rows('woo_sync_log').find((r: any) => r.action === 'withdraw_create');
  assertEquals(log.detail, { reason: 'refused', code: 'dokan_rest_withdraw_error', hint: 'limit' });
  assertFalse(JSON.stringify(refused.db.rows('woo_sync_log')).includes('greater'), 'never Dokan\'s text');
});

Deno.test('the owner 16 Nov: withdraw_create for a store with no bank account on Dokan stops before the request (no_bank) — nothing of the account kept', async () => {
  for (const bank of [null, {}, { ac_name: 'x', ac_number: '  ', iban: '' }]) {
    const { woo, db, deps } = setup({ routes: { 'GET dokan/v1/stores/44/stats': { body: { others: { balance: 1206 } } }, 'GET dokan/v1/stores/44': { body: { id: 44, payment: bank === null ? {} : { bank } } } }, env: PUSH_ON });
    const { res, body } = await call(deps, { action: 'withdraw_create', vendor_id: vendorId(44) }, { jwt: 'jwt-admin' });
    assertEquals([res.status, body.result, body.reason], [200, 'skipped', 'no_bank']);
    assert(woo.calls.every((c: any) => c.method === 'GET'), 'no request on Dokan');
    assertEquals(db.rows('woo_sync_log').find((r: any) => r.action === 'withdraw_create').detail, { reason: 'no_bank' });
  }
});

Deno.test('owner batch 14 Nov (decision 9): category_create / category_update take a slug (small letters, digits, «-»); category_update moves a category under another parent — never itself or one under it — and its Arabic translation under that parent\'s', async () => {
  const seed = { woo_categories: [{ id: 15, name: 'Home', slug: 'home', parent_id: 0 }, { id: 80, name: 'Lamps', slug: 'lamps', parent_id: 15 }, { id: 90, name: 'Desk', slug: 'desk', parent_id: 80 }, { id: 20, name: 'Gifts', slug: 'gifts', parent_id: 0 }] };
  const routes = { 'POST wc/v3/products/categories': (c: any) => ({ body: { id: 99, name: c.body.name, slug: c.body.slug ?? 'x', parent: c.body.parent ?? 0 } }),
    'GET wc/v3/products/categories/80': { body: catEn() }, 'GET wc/v3/products/categories/81': arRoute(catAr()),
    'GET wc/v3/products/categories/20': { body: { id: 20, name: 'Gifts', parent: 0, translations: { en: 20, ar: 21 } } },
    'PUT wc/v3/products/categories/80': (c: any) => ({ body: catEn(c.body) }), 'PUT wc/v3/products/categories/81': (c: any) => ({ body: catAr(c.body) }) };
  const { woo, db, deps } = setup({ seed, routes, env: PUSH_ON });
  for (const bad of ['Lamps', 'a b', 'a--b', '-a', 'ل']) assertEquals((await call(deps, { action: 'category_create', name_en: 'X', slug: bad }, { jwt: 'jwt-padd' })).body.field, 'slug', bad);
  assertEquals(woo.calls.length, 0);
  await call(deps, { action: 'category_create', name_en: 'Desk Lamps', slug: 'desk-lamps-2' }, { jwt: 'jwt-padd' });
  assertEquals(woo.calls.at(-1)!.body.slug, 'desk-lamps-2');
  // the parent: itself / a category under it → 400 before any call
  const n0 = woo.calls.length;
  assertEquals((await call(deps, { action: 'category_update', id: 80, parent: 80 }, { jwt: 'jwt-padd' })).body.field, 'parent');
  assertEquals((await call(deps, { action: 'category_update', id: 80, parent: 90 }, { jwt: 'jwt-padd' })).body.field, 'parent');
  assertEquals(woo.calls.length, n0);
  const { body } = await call(deps, { action: 'category_update', id: 80, parent: 20, slug: 'lights' }, { jwt: 'jwt-padd' });
  assertEquals(body.result, 'ok');
  const puts = woo.calls.filter((c) => c.method === 'PUT');
  // category-ai decision 1 (Safwat 22 Dec): the slug changed from «تعديل» goes on the Arabic translation too, in its own PUT after the rest
  assertEquals(puts.map((c) => [c.path, c.body, c.query.lang ?? null]), [['wc/v3/products/categories/80', { slug: 'lights', parent: 20 }, null], ['wc/v3/products/categories/81', { parent: 21 }, 'ar'], ['wc/v3/products/categories/81', { slug: 'lights' }, 'ar']]);
  assertEquals([body.ar, body.ar_slug, db.rows('woo_sync_log').at(-1).detail.ar_slug], ['ok', 'same', 'same']);
  assertEquals(db.rows('woo_categories').find((c) => c.id === 80)!.parent_id, 20);
  // back to a main category (0): the translation goes to the top too
  const top = setup({ seed, routes, env: PUSH_ON });
  await call(top.deps, { action: 'category_update', id: 80, parent: 0 }, { jwt: 'jwt-padd' });
  assertEquals(top.woo.calls.filter((c) => c.method === 'PUT').map((c) => c.body), [{ parent: 0 }, { parent: 0 }]);
});

Deno.test('category-ai decision 1 (Safwat 22 Dec — «ال slug العربي هو هو الانجليزي»): category_create gives the Arabic translation the English term\'s slug as the site answered it; another slug answered → asked once more in Arabic (PUT ?lang=ar); refused → different, the category stands; the POST with it refused (4xx) → made as before without it; a 5xx never posted twice', async () => {
  const made = (arAnswer: (c: any) => any, extra: Record<string, any> = {}) => setup({ routes: { 'POST wc/v3/products/categories': (c: any) => (c.body.wpml_language === 'ar' ? arAnswer(c) : { body: { id: 80, name: c.body.name, slug: c.body.slug ?? 'garden-lights', parent: 0 } }), ...extra }, env: PUSH_ON });
  // the site makes the English slug from the name (none given): the Arabic takes that one, and keeps it
  const a = made((c) => ({ body: { id: 81, name: c.body.name, slug: c.body.slug, parent: 0 } }));
  const ra = await call(a.deps, { action: 'category_create', name_en: 'Garden Lights', name_ar: 'إضاءة حدائق' }, { jwt: 'jwt-padd' });
  assertEquals([ra.body.result, ra.body.ar_id, ra.body.ar_slug, ra.body.slug, a.woo.calls[1].body.slug], ['ok', 81, 'same', 'garden-lights', 'garden-lights']);
  assertEquals(a.db.rows('woo_sync_log').at(-1).detail, { ar: 81, image: false, ar_slug: 'same' });
  // another slug answered (a suffix): one PUT on the Arabic term, in Arabic, with the English slug
  const b = made(() => ({ body: { id: 81, name: 'إضاءة حدائق', slug: 'garden-lights-2', parent: 0 } }), { 'PUT wc/v3/products/categories/81': (c: any) => ({ body: { id: 81, name: 'إضاءة حدائق', slug: c.body.slug, parent: 0 } }) });
  const rb = await call(b.deps, { action: 'category_create', name_en: 'Garden Lights', name_ar: 'إضاءة حدائق', slug: 'garden-lights' }, { jwt: 'jwt-padd' });
  assertEquals([rb.body.ar_slug, wooWrites(b.woo)], ['same', ['POST wc/v3/products/categories', 'POST wc/v3/products/categories', 'PUT wc/v3/products/categories/81?lang=ar']]);
  assertEquals(b.woo.calls[2].body, { slug: 'garden-lights' });
  // that PUT refused (duplicate_term_slug): the slug differs, the category and its translation stand (the twin in the mirror)
  const c3 = made(() => ({ body: { id: 81, name: 'إضاءة حدائق', slug: 'garden-lights-2', parent: 0 } }), { 'PUT wc/v3/products/categories/81': { status: 400, body: { code: 'duplicate_term_slug', message: 'x' } } });
  const rc = await call(c3.deps, { action: 'category_create', name_en: 'Garden Lights', name_ar: 'إضاءة حدائق' }, { jwt: 'jwt-padd' });
  assertEquals([rc.body.result, rc.body.ar_id, rc.body.ar_slug, c3.db.rows('woo_sync_log').at(-1).detail], ['ok', 81, 'different', { ar: 81, image: false, ar_slug: 'different' }]);
  assertEquals(c3.db.rows('woo_categories').map((x: any) => [x.id, x.ar_id]), [[80, 81]]);
  // WPML answering the English term for the Arabic id: the Arabic did not take it
  const m = made(() => ({ body: { id: 81, name: 'إضاءة حدائق', slug: 'garden-lights-2', parent: 0 } }), { 'PUT wc/v3/products/categories/81': (c: any) => ({ body: { id: 80, name: 'Garden Lights', slug: c.body.slug, parent: 0 } }) });
  assertEquals((await call(m.deps, { action: 'category_create', name_en: 'Garden Lights', name_ar: 'إضاءة حدائق' }, { jwt: 'jwt-padd' })).body.ar_slug, 'different');
  // the Arabic POST with the slug refused (a 4xx — nothing made): made as before, from its Arabic name
  const d = made((c) => (c.body.slug ? { status: 400, body: { code: 'term_exists', message: 'x' } } : { body: { id: 81, name: c.body.name, slug: '%d8%a5', parent: 0 } }));
  const rd = await call(d.deps, { action: 'category_create', name_en: 'Garden Lights', name_ar: 'إضاءة حدائق' }, { jwt: 'jwt-padd' });
  assertEquals([rd.body.ar_id, rd.body.ar_slug, d.woo.calls.filter((x) => x.method === 'POST').map((x) => x.body.slug ?? null)], [81, 'different', [null, 'garden-lights', null]]);
  // a 5xx (or a timeout) on it: never posted again — the term may stand already; the category stands without its translation id
  const e = made(() => ({ status: 503, body: { code: 'down' } }));
  const re = await call(e.deps, { action: 'category_create', name_en: 'Garden Lights', name_ar: 'إضاءة حدائق' }, { jwt: 'jwt-padd' });
  assertEquals([re.body.result, re.body.ar_id, re.body.ar_slug, e.woo.calls.filter((x) => x.method === 'POST').length], ['ok', null, null, 2]);
  // no Arabic name: nothing in Arabic, no slug state
  const f = made(() => ({ body: {} }));
  const rf = await call(f.deps, { action: 'category_create', name_en: 'Garden Lights' }, { jwt: 'jwt-padd' });
  assertEquals([rf.body.ar_id, rf.body.ar_slug, f.woo.calls.length], [null, null, 1]);
});

Deno.test('category-ai decision 1: category_update — a changed slug goes on the Arabic translation in its own PUT (a refusal leaves its name); a name change alone never touches the Arabic slug (the categories made before keep their links — decision 2)', async () => {
  const seed = { woo_categories: [{ id: 80, name: 'Lamps', slug: 'lamps', parent_id: 15 }] };
  const routes = { 'GET wc/v3/products/categories/80': { body: catEn() }, 'GET wc/v3/products/categories/81': arRoute(catAr()),
    'PUT wc/v3/products/categories/80': (c: any) => ({ body: catEn(c.body) }), 'PUT wc/v3/products/categories/81': (c: any) => ({ body: catAr(c.body) }) };
  const n = setup({ seed, routes, env: PUSH_ON });
  const rn = await call(n.deps, { action: 'category_update', id: 80, name_en: 'Lights', name_ar: 'إضاءة' }, { jwt: 'jwt-padd' });
  assertEquals([rn.body.ar, rn.body.ar_slug], ['ok', null]);
  assertEquals(n.woo.calls.filter((c) => c.method === 'PUT').map((c) => c.body), [{ name: 'Lights' }, { name: 'إضاءة' }]);
  // the slug and the Arabic name: the name first, then the slug alone
  const s2 = setup({ seed, routes, env: PUSH_ON });
  const rs = await call(s2.deps, { action: 'category_update', id: 80, slug: 'lights', name_ar: 'إضاءة' }, { jwt: 'jwt-padd' });
  assertEquals([rs.body.ar, rs.body.ar_slug], ['ok', 'same']);
  assertEquals(s2.woo.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body]), [['wc/v3/products/categories/80', { slug: 'lights' }], ['wc/v3/products/categories/81', { name: 'إضاءة' }], ['wc/v3/products/categories/81', { slug: 'lights' }]]);
  // the Arabic refusing the slug: its name stands, the answer says the slug differs
  const r2 = setup({ seed, routes: { ...routes, 'PUT wc/v3/products/categories/81': (c: any) => (c.body.slug ? { status: 400, body: { code: 'duplicate_term_slug', message: 'x' } } : { body: catAr(c.body) }) }, env: PUSH_ON });
  const rr = await call(r2.deps, { action: 'category_update', id: 80, slug: 'lights', name_ar: 'إضاءة' }, { jwt: 'jwt-padd' });
  assertEquals([rr.body.result, rr.body.ar, rr.body.ar_slug, r2.db.rows('woo_sync_log').at(-1).detail.ar_slug], ['ok', 'ok', 'different', 'different']);
  // the Arabic term already holding the new slug: no PUT for it
  const h = setup({ seed, routes: { ...routes, 'GET wc/v3/products/categories/81': arRoute(catAr({ slug: 'lights' })) }, env: PUSH_ON });
  const rh = await call(h.deps, { action: 'category_update', id: 80, slug: 'lights' }, { jwt: 'jwt-padd' });
  assertEquals([rh.body.ar_slug, h.woo.calls.filter((c) => c.method === 'PUT').map((c) => c.path)], ['same', ['wc/v3/products/categories/80']]);
  // a translation that is not linked: nothing in Arabic
  const loose = setup({ seed, routes: { ...routes, 'GET wc/v3/products/categories/81': { body: catEn() } }, env: PUSH_ON });
  const rl = await call(loose.deps, { action: 'category_update', id: 80, slug: 'lights' }, { jwt: 'jwt-padd' });
  assertEquals([rl.body.ar, rl.body.ar_slug, loose.woo.calls.filter((c) => c.method === 'PUT').map((c) => c.path)], ['not_linked', null, ['wc/v3/products/categories/80']]);
});

Deno.test('vendor_store (owner batch 14 Nov): the follow-up update failing on the way leaves the fields pending for the next sync — the store stands', async () => {
  const posted: any[] = [];
  const { db, deps } = setup({ seed: NEW_SEED(), routes: storeRoutes(posted, { 'PUT dokan/v1/stores/901': { status: 503, text: '{"code":"down","message":"busy"}' } }), env: WP_ENV });
  const r = await call(deps, { action: 'vendor_store', vendor_id: NEW_V, password: PW }, { jwt: 'jwt-admin' });
  assertEquals([r.res.status, r.body.result, r.body.store, r.body.followup], [200, 'ok', 901, 'pending']);
  const row = db.rows('vendors').find((v: any) => v.id === NEW_V);
  assertEquals(row.woo_vendor_id, 901);
  for (const f of ['phone', 'bank', 'name']) assert((row.push_pending ?? []).includes(f), 'pending: ' + f);
  assert(!writtenText(db).includes(PW), 'the password is never kept or logged');
});

// ---------------------------------------------------------------- line_add (the owner 14 Nov — «زر اضافة منتج ف ال sub order»)
const addSeed = () => { const b = lineSeed();
  return { ...b, sub_orders: b.sub_orders.map((s: any) => ({ ...s, woo_status: 'processing' })),
    order_items: b.order_items.map((i: any) => ({ ...i, vendor_id: i.sub_order_id === 12 ? vendorId(2376) : vendorId(44) })),
    products: [{ id: 90, name: 'Lamp', sku: 'IBT-L', vendor_id: vendorId(44), type: 'simple', lang: 'en', trashed_at: null },
      { id: 91, name: 'Other', sku: 'IBT-O', vendor_id: vendorId(2376), type: 'simple', lang: 'en', trashed_at: null },
      { id: 92, name: 'Chair', sku: 'IBT-C', vendor_id: vendorId(44), type: 'variable', lang: 'en', trashed_at: null },
      { id: 93, name: 'Old', sku: 'IBT-X', vendor_id: vendorId(44), type: 'simple', lang: 'en', trashed_at: '2026-11-01T00:00:00Z' }] }; };

Deno.test('line_add: orders.status = F only, never the sync secret; bad input → 400; closed → 409; a product of another maker → 409 other_maker; a trashed product → 400; the sub-order missing → 400 / 404; push off → skipped, no Woo call', async () => {
  const { woo, deps } = setup({ seed: addSeed(), env: PUSH_ON });
  const a = { action: 'line_add', order_id: 3001, sub_id: 3002, product_id: 90, qty: 2, price: 120 };
  assertEquals((await call(deps, a, { jwt: 'jwt-acct' })).res.status, 401);
  assertEquals((await call(deps, a)).res.status, 401, 'never the sync secret');
  for (const bad of [{ qty: 0 }, { qty: 100 }, { qty: 1.5 }, { price: -1 }, { price: '120' }, { price: 2_000_000 }, { product_id: null }])
    assertEquals((await call(deps, { ...a, ...bad }, { jwt: 'jwt-ops' })).res.status, 400, JSON.stringify(bad));
  const noSub = await call(deps, { ...a, sub_id: undefined }, { jwt: 'jwt-ops' });
  assertEquals([noSub.res.status, noSub.body.field], [400, 'sub_id'], 'an order with sub-orders names the sub-order');
  assertEquals((await call(deps, { ...a, sub_id: 9999 }, { jwt: 'jwt-ops' })).body.error, 'sub_missing');
  const cl = await call(deps, { ...a, order_id: 3101, sub_id: 3102 }, { jwt: 'jwt-ops' });
  assertEquals([cl.res.status, cl.body.error], [409, 'closed']);
  const other = await call(deps, { ...a, product_id: 91 }, { jwt: 'jwt-ops' });
  assertEquals([other.res.status, other.body.error], [409, 'other_maker'], 'the other maker\'s product on this maker\'s sub-order');
  assertEquals((await call(deps, { ...a, product_id: 93 }, { jwt: 'jwt-ops' })).body.field, 'product');
  const cancelled = setup({ seed: { ...addSeed(), sub_orders: addSeed().sub_orders.map((s: any) => (s.woo_order_id === 3002 ? { ...s, woo_status: 'cancelled' } : s)) }, env: PUSH_ON });
  const cs = await call(cancelled.deps, a, { jwt: 'jwt-ops' });
  assertEquals([cs.res.status, cs.body.error], [409, 'closed'], 'a sub-order cancelled on the site');
  const off = setup({ seed: addSeed() });
  const r = await call(off.deps, a, { jwt: 'jwt-ops' });
  assertEquals([r.body.result, r.body.reason], ['skipped', 'push_disabled']);
  assertEquals(woo.calls.length + cancelled.woo.calls.length + off.woo.calls.length, 0);
});

Deno.test('line_add: the product goes on the maker\'s sub-order only at the typed price (the parent is never written — PR #3454); the new line kept here with added_at, the sub-order total from the answer; the site not adding it → 502, nothing written', async () => {
  const puts: any[] = [];
  const routes = { 'GET wc/v3/orders/3002': { body: subOrder3002 },
    'PUT wc/v3/orders/3002': (c: any) => { puts.push(c.body); return { body: { ...subOrder3002, total: '390.00', line_items: [...subOrder3002.line_items, { id: 9050, product_id: 90, variation_id: 0, name: 'Lamp', sku: 'IBT-L', quantity: 2, total: '240.00' }] } }; } };
  const { db, woo, deps } = setup({ seed: addSeed(), routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'line_add', order_id: 3001, sub_id: 3002, product_id: 90, qty: 2, price: 120 }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200, JSON.stringify(body));
  assertEquals([body.result, body.sub, body.line, body.total], ['ok', 3002, { id: 9050, name: 'Lamp', sku: 'IBT-L', qty: 2, total: 240 }, null]);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['GET', 'wc/v3/orders/3002'], ['PUT', 'wc/v3/orders/3002']], 'the parent 3001 is never written');
  assertEquals(puts, [{ line_items: [{ product_id: 90, quantity: 2, subtotal: '240.00', total: '240.00' }] }]);
  const it = db.rows('order_items').find((i: any) => i.id === 9050);
  assertEquals([it.order_id, it.sub_order_id, it.vendor_id, it.product_id, it.qty, it.total, it.removed, it.added_at], [3001, 11, vendorId(44), 90, 2, 240, false, NOW]);
  assertEquals(Number(db.rows('sub_orders').find((x: any) => x.id === 11).total), 390);
  assertEquals(Number(db.rows('orders').find((o: any) => o.id === 3001).total), 300, 'the order keeps the site\'s total');
  const log = db.rows('woo_sync_log').find((x: any) => x.action === 'line_add');
  assertEquals([log.result, log.detail], ['ok', { line: 9050, sub: 3002, product: 90, qty: 2 }], 'no price in the log');
  // the site answers without the new line → 502, nothing inserted
  const kept = setup({ seed: addSeed(), routes: { 'GET wc/v3/orders/3002': { body: subOrder3002 }, 'PUT wc/v3/orders/3002': { body: subOrder3002 } }, env: PUSH_ON });
  const k = await call(kept.deps, { action: 'line_add', order_id: 3001, sub_id: 3002, product_id: 90, qty: 2, price: 120 }, { jwt: 'jwt-ops' });
  assertEquals([k.res.status, k.body.error], [502, 'woo_kept_line']);
  assertEquals(kept.db.rows('order_items').length, addSeed().order_items.length);
});

Deno.test('line_add: a variable product without its variation → 409 need_variation with the variations read live (no write); with one of them → added as that variation; a variation of another product → 400', async () => {
  const vars = [{ id: 921, parent_id: 92, price: '300', sku: 'IBT-C-40', attributes: [{ name: 'Size', option: '40' }] }, { id: 922, parent_id: 92, price: '350', sku: 'IBT-C-60', attributes: [{ name: 'Size', option: '60' }] }];
  const routes = { 'GET wc/v3/products/92/variations': { body: vars }, 'GET wc/v3/products/92/variations/922': { body: vars[1] }, 'GET wc/v3/products/92/variations/555': { body: { id: 555, parent_id: 70 } },
    'GET wc/v3/orders/3002': { body: subOrder3002 },
    'PUT wc/v3/orders/3002': (c: any) => ({ body: { ...subOrder3002, total: '500', line_items: [...subOrder3002.line_items, { id: 9060, product_id: 92, variation_id: 922, name: 'Chair - 60', quantity: 1, total: '350.00' }] } }) };
  const { db, woo, deps } = setup({ seed: addSeed(), routes, env: PUSH_ON });
  const a = { action: 'line_add', order_id: 3001, sub_id: 3002, product_id: 92, qty: 1, price: 350 };
  const need = await call(deps, a, { jwt: 'jwt-ops' });
  assertEquals([need.res.status, need.body.error, need.body.variations], [409, 'need_variation', [{ id: 921, label: '40', price: 300, sku: 'IBT-C-40' }, { id: 922, label: '60', price: 350, sku: 'IBT-C-60' }]]);
  assertEquals(woo.calls.map((c) => c.method), ['GET'], 'read only');
  const bad = await call(deps, { ...a, variation_id: 555 }, { jwt: 'jwt-ops' });
  assertEquals([bad.res.status, bad.body.field], [400, 'variation']);
  const ok = await call(deps, { ...a, variation_id: 922 }, { jwt: 'jwt-ops' });
  assertEquals([ok.res.status, ok.body.line.id], [200, 9060]);
  assertEquals(woo.calls.at(-1)!.body, { line_items: [{ product_id: 92, variation_id: 922, quantity: 1, subtotal: '350.00', total: '350.00' }] });
  assertEquals(db.rows('order_items').find((i: any) => i.id === 9060).added_at, NOW);
});

Deno.test('line_add: an order of one maker → the order itself (GET + PUT), mirrored from the answer (the new line and the order\'s total), no added_at', async () => {
  const one = { ...addSeed(), orders: [...addSeed().orders, { id: 3201, number: '3201', customer_name: 'z', status: 'جاري التنفيذ', woo_status: 'processing', total: 200, placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' }],
    order_items: [...addSeed().order_items, { id: 32010, order_id: 3201, name: 'e', qty: 2, total: 200, removed: false, pulled: false, product_id: 80, vendor_id: vendorId(44) }] };
  const live = wooOrder({ id: 3201, number: '3201', status: 'processing', total: '200.00', date_modified_gmt: '2026-11-14T09:00:00', meta_data: [{ key: '_dokan_vendor_id', value: '44' }],
    line_items: [{ id: 32010, product_id: 80, name: 'e', quantity: 2, subtotal: '200', total: '200', meta_data: [] }] });
  const after = wooOrder({ id: 3201, number: '3201', status: 'processing', total: '320.00', date_modified_gmt: '2026-11-14T10:00:00', meta_data: [{ key: '_dokan_vendor_id', value: '44' }],
    line_items: [{ id: 32010, product_id: 80, name: 'e', quantity: 2, subtotal: '200', total: '200', meta_data: [] }, { id: 32099, product_id: 90, name: 'Lamp', quantity: 1, subtotal: '120.00', total: '120.00', meta_data: [] }] });
  const { db, woo, deps } = setup({ seed: one, routes: { 'GET wc/v3/orders/3201': { body: live }, 'PUT wc/v3/orders/3201': { body: after } }, env: PUSH_ON });
  const r = await call(deps, { action: 'line_add', order_id: 3201, product_id: 90, qty: 1, price: 120 }, { jwt: 'jwt-ops' });
  assertEquals(r.res.status, 200, JSON.stringify(r.body));
  assertEquals([r.body.sub, r.body.line.id, r.body.total], [null, 32099, '320.00']);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['GET', 'wc/v3/orders/3201'], ['PUT', 'wc/v3/orders/3201']]);
  const it = db.rows('order_items').find((i: any) => i.id === 32099);
  assertEquals([it.qty, Number(it.total), it.added_at ?? null], [1, 120, null]);
  assertEquals(Number(db.rows('orders').find((o: any) => o.id === 3201).total), 320);
});

// ---------------------------------------------------------------- thumbs (2026-11-15-comments.md decision 10)

Deno.test('styles (comments decision 51): whoever sees the products, never the sync secret; the site\'s «Product Style» terms with their Arabic names where WPML links one; a term handed back in English for lang=ar has no Arabic; no such attribute → an empty list; GET only, nothing logged', async () => {
  const EN = [{ id: 71, name: 'Boho', translations: { en: 71, ar: 171 } }, { id: 72, name: 'Wabi Sabi' }, { id: 73, name: 'Mid-Century', translations: { en: 73 } }, { id: 74, name: '<b>bad</b>' }];
  const AR = [{ id: 171, name: 'بوهو', translations: { en: 71, ar: 171 } }, { id: 72, name: 'Wabi Sabi' }, { id: 173, name: 'ميد سنشري', translations: { en: 73, ar: 173 } }];
  const routes = { 'GET wc/v3/products/attributes': { body: [{ id: 12, slug: 'pa_color' }, { id: 14, slug: 'pa_style' }] },
    'GET wc/v3/products/attributes/14/terms': (c: any) => ({ body: c.query.lang === 'ar' ? AR : EN }) };
  const { woo, db, deps } = setup({ routes });
  assertEquals((await call(deps, { action: 'styles' })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'styles' }, { jwt: 'jwt-bank' })).res.status, 401, 'products.view N');
  assertEquals(woo.calls.length, 0);
  const { res, body } = await call(deps, { action: 'styles' }, { jwt: 'jwt-pview' });
  assertEquals(res.status, 200);
  assertEquals({ ...body, styles: body.styles.map(({ count: _c, arId: _a, ...x }: any) => x) }, { action: 'styles', result: 'ok', attribute: true, styles: [{ id: 71, en: 'Boho', ar: 'بوهو' }, { id: 72, en: 'Wabi Sabi', ar: '' }, { id: 73, en: 'Mid-Century', ar: 'ميد سنشري' }] });
  assert(body.styles.every((x: any) => typeof x.count === 'number'), 'each style says how many products carry it (the owner 18 Nov)');
  assertEquals(woo.calls.every((c: any) => c.method === 'GET'), true);
  assertEquals(db.rows('woo_sync_log').length, 0);
  // the site has no style attribute
  const none = setup({ routes: { 'GET wc/v3/products/attributes': { body: [{ id: 12, slug: 'pa_color' }] } } });
  assertEquals((await call(none.deps, { action: 'styles' }, { jwt: 'jwt-pview' })).body, { action: 'styles', result: 'ok', attribute: false, styles: [] });
  // the Arabic read refused: the English names alone
  const half = setup({ routes: { 'GET wc/v3/products/attributes': { body: [{ id: 14, slug: 'pa_style' }] }, 'GET wc/v3/products/attributes/14/terms': (c: any) => (c.query.lang === 'ar' ? { status: 500, body: { code: 'x' } } : { body: EN.slice(0, 1) }) } });
  assertEquals((await call(half.deps, { action: 'styles' }, { jwt: 'jwt-pview' })).body.styles.map(({ count: _c, arId: _a, ...x }: any) => x), [{ id: 71, en: 'Boho', ar: '' }]);
  // the English read handed every language back (owner 16 Nov — «بوهيمي» twice): one entry per style, asked for in English
  const mixed = [{ id: 81, name: 'Bohemian', translations: { en: 81, ar: 181 } }, { id: 181, name: 'بوهيمي', translations: { en: 81, ar: 181 } }, { id: 82, name: 'Minimal' }];
  const both = setup({ routes: { 'GET wc/v3/products/attributes': { body: [{ id: 14, slug: 'pa_style' }] }, 'GET wc/v3/products/attributes/14/terms': (c: any) => ({ body: c.query.lang === 'ar' ? mixed.slice(1, 2) : mixed }) } });
  assertEquals((await call(both.deps, { action: 'styles' }, { jwt: 'jwt-pview' })).body.styles.map(({ count: _c, arId: _a, ...x }: any) => x), [{ id: 81, en: 'Bohemian', ar: 'بوهيمي' }, { id: 82, en: 'Minimal', ar: '' }]);
  assertEquals(both.woo.calls.filter((c: any) => c.path.endsWith('/terms')).map((c: any) => c.query.lang), ['en', 'ar']);
});

// the owner 18 Nov — «لما اضيف استايل … ضيفه علي الويبسايت انجليزي و عربي … اعملي مكان ليه فالاعدادات»; «المسح لا»
const STYLE_ROUTES = (extra: Record<string, unknown> = {}) => {
  const terms: any[] = [{ id: 81, name: 'Bohemian', count: 1107, translations: { en: 81, ar: 181 } }, { id: 181, name: 'بوهيمى', count: 1235, translations: { en: 81, ar: 181 } }, { id: 82, name: 'Modern', count: 333 }, { id: 183, name: 'تراثى', count: 40, translations: { ar: 183 } }];
  return { 'GET wc/v3/products/attributes': { body: [{ id: 14, slug: 'pa_style' }] },
    'GET wc/v3/products/attributes/14/terms': (c: any) => ({ body: c.query.lang === 'ar' ? terms.filter((x) => x.id > 100) : terms }),
    'POST wc/v3/products/attributes/14/terms': (c: any) => ({ status: 201, body: { id: c.body.lang === 'ar' ? 190 : 90, name: c.body.name } }),
    'PUT wc/v3/products/attributes/14/terms/81': (c: any) => ({ body: { id: 81, name: c.body.name } }),
    'PUT wc/v3/products/attributes/14/terms/181': (c: any) => ({ body: { id: 181, name: c.body.name } }),
    'PUT wc/v3/products/attributes/14/terms/82': (c: any) => ({ body: { id: 82, name: c.body.name } }),
    'PUT wc/v3/products/attributes/14/terms/183': (c: any) => ({ body: { id: 183, name: c.body.name } }), ...extra };
};
Deno.test('style_create: the English term, then the Arabic as its WPML translation; the admin or products.add only, never the sync secret; WOO_PUSH_ENABLED; a name the site has = 409', async () => {
  const { db, woo, deps } = setup({ routes: STYLE_ROUTES(), env: PUSH_ON });
  assertEquals((await call(deps, { action: 'style_create', en: 'Rustic', ar: 'ريفى' })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'style_create', en: 'Rustic', ar: 'ريفى' }, { jwt: 'jwt-pview' })).res.status, 401, 'products.view only');
  assertEquals((await call(deps, { action: 'style_create', en: 'Rustic', ar: 'Rustic' }, { jwt: 'jwt-admin' })).res.status, 400, 'the Arabic name in Arabic');
  assertEquals((await call(deps, { action: 'style_create', en: 'Rustic' }, { jwt: 'jwt-admin' })).res.status, 400, 'both names');
  const dup = await call(deps, { action: 'style_create', en: 'bohemian', ar: 'جديد' }, { jwt: 'jwt-admin' });
  assertEquals([dup.res.status, dup.body.error, dup.body.field], [409, 'exists', 'en']);
  assertEquals((await call(deps, { action: 'style_create', en: 'Rural', ar: 'بوهيمي' }, { jwt: 'jwt-admin' })).body.field, 'ar', '«بوهيمي» = «بوهيمى»');
  const { res, body } = await call(deps, { action: 'style_create', en: ' Rustic ', ar: 'ريفى' }, { jwt: 'jwt-admin' });
  assertEquals([res.status, body.result, body.id, body.arId, body.ar], [200, 'ok', 90, 190, 'ok']);
  const posts = woo.calls.filter((c: any) => c.method === 'POST').map((c: any) => c.body);
  assertEquals(posts, [{ name: 'Rustic', lang: 'en', wpml_language: 'en' }, { name: 'ريفى', lang: 'ar', wpml_language: 'ar', translation_of: 90 }]);
  assertEquals(woo.calls.some((c: any) => c.method === 'DELETE'), false);
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.entity, log.action, log.result, log.detail], ['pa_style', 'style_create', 'ok', { id: 90, ar_id: 190, ar: 'ok' }]);
  const off = setup({ routes: STYLE_ROUTES() });
  assertEquals((await call(off.deps, { action: 'style_create', en: 'Rustic', ar: 'ريفى' }, { jwt: 'jwt-admin' })).body.reason, 'push_disabled');
  assertEquals(off.woo.calls.length, 0);
});

Deno.test('style_update: the English by its id, the Arabic on its translation (lang=ar), made when the style has none; a missing id = 404; never a delete', async () => {
  const { woo, deps } = setup({ routes: STYLE_ROUTES(), env: PUSH_ON });
  const a = await call(deps, { action: 'style_update', id: 81, en: 'Boho Chic', ar: 'بوهو شيك' }, { jwt: 'jwt-admin' });
  assertEquals([a.body.result, a.body.id, a.body.arId, a.body.ar], ['ok', 81, 181, 'ok']);
  const puts = woo.calls.filter((c: any) => c.method === 'PUT').map((c: any) => [c.path, c.body, c.query ?? null]);
  assertEquals(puts, [['wc/v3/products/attributes/14/terms/81', { name: 'Boho Chic' }, {}], ['wc/v3/products/attributes/14/terms/181', { name: 'بوهو شيك' }, { lang: 'ar' }]]);
  const b = await call(deps, { action: 'style_update', id: 82, ar: 'مودرن' }, { jwt: 'jwt-admin' });
  assertEquals([b.body.result, b.body.arId], ['ok', 190], 'Modern had no Arabic: it is made');
  assertEquals(woo.calls.at(-1)!.body, { name: 'مودرن', lang: 'ar', wpml_language: 'ar', translation_of: 82 });
  assertEquals((await call(deps, { action: 'style_update', id: 999, en: 'X y' }, { jwt: 'jwt-admin' })).res.status, 404);
  assertEquals((await call(deps, { action: 'style_update', id: 82, en: 'Bohemian' }, { jwt: 'jwt-admin' })).res.status, 409, 'another style\'s name');
  const c = await call(deps, { action: 'style_update', id: 183, ar: 'تراثي قديم' }, { jwt: 'jwt-admin' });
  assertEquals([c.body.result, c.body.arId], ['ok', 183], 'a style only in Arabic: its own term is renamed, no new translation');
  assertEquals([woo.calls.at(-1)!.method, woo.calls.at(-1)!.path, woo.calls.at(-1)!.query], ['PUT', 'wc/v3/products/attributes/14/terms/183', { lang: 'ar' }]);
  assertEquals(woo.calls.some((c: any) => c.method === 'DELETE'), false);
});

// ST33 v4 (Claude's answer of 2 Jan 2027, `answer-ST33-v1.md`): the styles of the catalogue from a sheet — the count first, then the
// write 10 products a request, the Arabic name from the site's own terms, and the way back.
const STYLE_TERMS = () => [
  { id: 81, name: 'Bohemian', count: 1100, translations: { en: 81, ar: 181 } }, { id: 181, name: 'بوهيمى', count: 1200, translations: { en: 81, ar: 181 } },
  { id: 82, name: 'Modern', count: 300, translations: { en: 82, ar: 182 } }, { id: 182, name: 'حديث', count: 290, translations: { en: 82, ar: 182 } },
  { id: 83, name: 'Rustic', count: 200, translations: { en: 83, ar: 183 } }, { id: 183, name: 'ريفى', count: 200, translations: { en: 83, ar: 183 } },
  { id: 84, name: 'Vintage', count: 90, translations: { en: 84, ar: 184 } }, { id: 184, name: 'كلاسيكى', count: 90, translations: { en: 84, ar: 184 } },
];
const sColor = { id: 12, name: 'Color', position: 0, visible: true, variation: true, options: ['Red', 'Blue'] };
const sSize = { id: 15, name: 'Size', position: 1, visible: true, variation: false, options: ['40×50'] };
const sStyle = (options: string[]) => ({ id: 14, name: 'Style', position: 2, visible: true, variation: false, options });
// the site: its attributes and styles, and the products the read answers — `extra` overrides any route
const STYLE_V4 = (products: Record<number, unknown>, extra: Record<string, unknown> = {}) => {
  const terms = STYLE_TERMS();
  return {
    'GET wc/v3/products/attributes': { body: [{ id: 12, slug: 'pa_color' }, { id: 15, slug: 'pa_size' }, { id: 14, slug: 'pa_style' }] },
    'GET wc/v3/products/attributes/14/terms': (c: any) => ({ body: c.query.lang === 'ar' ? terms.filter((t) => t.id > 100) : terms }),
    'GET wc/v3/products': (c: any) => ({ body: String(c.query.include ?? '').split(',').filter(Boolean).map((id: string) => products[Number(id)]).filter(Boolean) }),
    ...extra,
  };
};
// a product as the site answers it for this action (both languages read with lang=all)
const styleProduct = (id: number, attributes: unknown[], extra: Record<string, unknown> = {}) => wooProduct(id, 44, { sku: `SKU-${id}`, attributes, ...extra });

// the site's own answer to a style write: the product as WooCommerce returns it, its attributes named as the site names them
const siteEcho = (u: any) => wooProduct(u.id, 44, { sku: `SKU-${u.id}`, attributes: (Array.isArray(u.attributes) ? u.attributes : []).map((a: any) => ({
  ...a, name: a.id === 12 ? 'Color' : a.id === 15 ? 'Size' : 'Style', slug: a.id === 12 ? 'pa_color' : a.id === 15 ? 'pa_size' : 'pa_style' })) });

Deno.test('products_style count (no commit): the site is read only — add / replace / same / missing / sku / not_en counted, the rows that are not a plain add said with the style they have now', async () => {
  const products: Record<number, unknown> = {
    501: styleProduct(501, [sColor, sSize], { translations: { en: 501, ar: 601 } }), // no style → add
    502: styleProduct(502, [sColor, sStyle(['Bohemian'])], { translations: { en: 502 } }), // Bohemian, asked for bohemian → same
    503: styleProduct(503, [sColor, sStyle(['Vintage'])], { translations: { en: 503 } }), // Vintage, asked for Modern → replace
    505: styleProduct(505, [sColor]), // the row's SKU says another product → sku
    601: styleProduct(601, [sColor], { translations: { en: 501, ar: 601 } }), // the Arabic copy → not_en
  };
  const { woo, deps } = setup({ seed: prodSeed, routes: STYLE_V4(products), env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'products_style', updates: [
    { id: 501, sku: 'SKU-501', styles: ['Rustic'] }, { id: 502, sku: 'SKU-502', styles: ['bohemian'] }, { id: 503, sku: 'SKU-503', styles: ['Modern'] },
    { id: 504, sku: 'SKU-504', styles: ['Rustic'] }, { id: 505, sku: 'OTHER', styles: ['Rustic'] }, { id: 601, sku: 'SKU-601', styles: ['Rustic'] },
  ] }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.dry, body.counts], [200, true, { add: 1, replace: 1, same: 1, missing: 1, sku: 1, not_en: 1 }]);
  assertEquals(body.rows, [
    { id: 502, state: 'same', now: ['Bohemian'] }, { id: 503, state: 'replace', now: ['Vintage'] }, { id: 504, state: 'missing', now: [] },
    { id: 505, state: 'sku', now: [] }, { id: 601, state: 'not_en', now: [] },
  ], 'every row that is not a plain add, with what the site says now');
  assertEquals(woo.calls.filter((c: any) => c.method !== 'GET').length, 0, 'a count writes nothing');
  assertEquals(woo.calls.some((c: any) => c.method === 'POST' && /\/terms$/.test(c.path)), false, 'and makes no term');
});

Deno.test('products_style write: one batch of 10 products a request (never more), the style attribute set with the site\'s own names and the brand, the colour and the size back as the site returned them; the Arabic takes «بوهيمى» with no new term; the mirror and the log (before, counts)', async () => {
  const batches: any[] = [];
  const products: Record<number, unknown> = {
    501: styleProduct(501, [sColor, sSize], { translations: { en: 501, ar: 601 } }),
    502: styleProduct(502, [sColor, sStyle(['Bohemian'])], { translations: { en: 502 } }),
    503: styleProduct(503, [sColor, sStyle(['Vintage'])], { translations: { en: 503 } }),
    601: styleProduct(601, [sColor, sSize], { translations: { en: 501, ar: 601 } }),
  };
  const routes = STYLE_V4(products, {
    'POST wc/v3/products/batch': (c: any) => { batches.push(c.body.update.map((u: any) => u.id));
      return { body: { update: c.body.update.map((u: any) => siteEcho(u)) } }; },
  });
  const { db, woo, deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  const { res, body } = await call(deps, { action: 'products_style', commit: true, updates: [
    { id: 501, sku: 'SKU-501', styles: ['Rustic'] }, { id: 502, sku: 'SKU-502', styles: ['Bohemian'] }, { id: 503, sku: 'SKU-503', styles: ['Modern'] },
  ] }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.result, body.counts], [200, 'ok', { written: 2, same: 1, failed: 0, ar_written: 1, ar_failed: 0, no_ar: 2 }]);
  assertEquals([body.failed_ids, body.ar_failed_ids, body.changed_other], [[], [], []]);
  assertEquals(body.before, [{ id: 501, styles: [] }, { id: 502, styles: ['Bohemian'] }, { id: 503, styles: ['Vintage'] }], 'the way back');
  assertEquals(batches, [[501, 503], [601]], 'the English changes, then the one Arabic copy that follows (501 has one, 502 and 503 none)');
  const first = woo.calls.filter((c: any) => c.path === 'wc/v3/products/batch')[0].body.update;
  assertEquals(first, [
    { id: 501, attributes: [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }, { id: 15, position: 1, visible: true, variation: false, options: ['40×50'] }, { id: 14, position: 2, visible: true, variation: false, options: ['Rustic'] }] },
    { id: 503, attributes: [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }, { id: 14, position: 2, visible: true, variation: false, options: ['Modern'] }] },
  ]);
  const ar = woo.calls.filter((c: any) => c.path === 'wc/v3/products/batch')[1].body.update;
  assertEquals(ar, [{ id: 601, attributes: [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }, { id: 15, position: 1, visible: true, variation: false, options: ['40×50'] }, { id: 14, position: 2, visible: true, variation: false, options: ['ريفى'] }] }], 'the Arabic name of the site, never «Rustic»');
  assertEquals(woo.calls.some((c: any) => c.method === 'POST' && /\/terms$/.test(c.path)), false, 'no term is made for a style the site has');
  assertEquals(db.row('products', 501, 'id')?.attrs?.style, ['Rustic'], 'the mirror row took the style');
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.entity, log.action, log.result], ['products', 'products_style', 'ok']);
  assertEquals(log.detail.before, [{ id: 501, styles: [] }, { id: 502, styles: ['Bohemian'] }, { id: 503, styles: ['Vintage'] }]);
  assertEquals(log.detail.written, 2);
});

Deno.test('products_style: the gate before any call to the site; a name the site has not (or one with no Arabic) = 400 by its name; an empty list only on a restore; more than 100 rows = 400 too_many; the admin or products.bulk, never the sync secret', async () => {
  const products: Record<number, unknown> = { 501: styleProduct(501, [sColor], { translations: { en: 501 } }) };
  const off = setup({ seed: prodSeed, routes: STYLE_V4(products) });
  const skip = await call(off.deps, { action: 'products_style', commit: true, updates: [{ id: 501, sku: 'SKU-501', styles: ['Rustic'] }] }, { jwt: 'jwt-pedit' });
  assertEquals([skip.res.status, skip.body.result, skip.body.reason], [200, 'skipped', 'push_disabled']);
  assertEquals(off.woo.calls.length, 0, 'the gate is read before the site is called');
  const { deps, woo } = setup({ seed: prodSeed, routes: STYLE_V4(products), env: PUSH_ON });
  assertEquals((await call(deps, { action: 'products_style', updates: [{ id: 501, sku: 'SKU-501', styles: ['Rustic'] }] })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'products_style', updates: [{ id: 501, sku: 'SKU-501', styles: ['Rustic'] }] }, { jwt: 'jwt-pone' })).res.status, 401, 'products.edit F without products.bulk');
  assertEquals((await call(deps, { action: 'products_style', updates: [{ id: 501, sku: 'SKU-501', styles: ['Rustic'] }] }, { jwt: 'jwt-ptrash' })).res.status, 401);
  const unknown = await call(deps, { action: 'products_style', updates: [{ id: 501, sku: 'SKU-501', styles: ['Boho Chic'] }] }, { jwt: 'jwt-pedit' });
  assertEquals([unknown.res.status, unknown.body.error, unknown.body.name], [400, 'unknown_style', 'Boho Chic']);
  for (const bad of [{ updates: [] }, { updates: [{ id: 501, sku: 'SKU-501', styles: [] }] }, { updates: [{ id: 501, styles: [''] }] }, { updates: [{ id: 0, styles: ['Rustic'] }] },
    { updates: Array.from({ length: 101 }, (_, i) => ({ id: i + 1, sku: `SKU-${i + 1}`, styles: ['Rustic'] })) }]) {
    const r = await call(deps, { action: 'products_style', ...bad }, { jwt: 'jwt-pedit' });
    assertEquals(r.res.status, 400, JSON.stringify(bad).slice(0, 50));
  }
  assertEquals((await call(deps, { action: 'products_style', updates: [{ id: 501, sku: 'SKU-501', styles: ['Rustic'] }] }, { jwt: 'jwt-pedit' })).res.status, 200, 'and none of them wrote anything');
  assertEquals(woo.calls.filter((c: any) => c.method !== 'GET').length, 0);
});

Deno.test('products_style: a style with no Arabic on the site is refused by its name (the Arabic product would take the English one), and a restore may send an empty list to take the style off', async () => {
  const terms = STYLE_TERMS().filter((t) => t.id !== 184); // «Vintage» without its Arabic
  const products: Record<number, unknown> = { 501: styleProduct(501, [sColor, sStyle(['Rustic'])], { translations: { en: 501 } }) };
  const routes = STYLE_V4(products, { 'GET wc/v3/products/attributes/14/terms': (c: any) => ({ body: c.query.lang === 'ar' ? terms.filter((t) => t.id > 100) : terms }),
    'POST wc/v3/products/batch': (c: any) => ({ body: { update: c.body.update.map((u: any) => siteEcho(u)) } }) });
  const { woo, deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  const noAr = await call(deps, { action: 'products_style', updates: [{ id: 501, sku: 'SKU-501', styles: ['Vintage'] }] }, { jwt: 'jwt-pedit' });
  assertEquals([noAr.res.status, noAr.body.error, noAr.body.name], [400, 'unknown_style', 'Vintage']);
  const restore = await call(deps, { action: 'products_style', commit: true, restore: true, updates: [{ id: 501, sku: 'SKU-501', styles: [] }] }, { jwt: 'jwt-pedit' });
  assertEquals([restore.res.status, restore.body.counts.written, restore.body.before], [200, 1, [{ id: 501, styles: ['Rustic'] }]]);
  const put = woo.calls.filter((c: any) => c.method === 'POST' && c.path === 'wc/v3/products/batch').at(-1)!;
  assertEquals(put.body.update, [{ id: 501, attributes: [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }] }], 'the style attribute goes, the colour stays');
});

Deno.test('products_style: a write the site did not answer is checked on the site — and a style that did not change is not counted written (the attribute id is the same, the options are not)', async () => {
  let posts = 0; const products: Record<number, unknown> = { 501: styleProduct(501, [sColor, sStyle(['Bohemian'])], { translations: { en: 501 } }) };
  const routes = STYLE_V4(products, {
    // the first request is lost after the site kept the old style: the re-read shows «Bohemian», so it is sent once more and taken
    'POST wc/v3/products/batch': (c: any) => { posts += 1;
      if (posts === 1) return { status: 500, body: { code: 'server_error' } };
      return { body: { update: c.body.update.map((u: any) => siteEcho(u)) } }; },
  });
  const { deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  const { body } = await call(deps, { action: 'products_style', commit: true, updates: [{ id: 501, sku: 'SKU-501', styles: ['Rustic'] }] }, { jwt: 'jwt-pedit' });
  assertEquals([body.counts.written, body.counts.failed, posts], [1, 0, 2], 'sent again after the lost answer, not counted written on the id alone');
});

Deno.test('products_style re-run: the Arabic of a product the first run left as «same» is written the second time (WPML may not have carried it), and the site\'s answer of the write is what the mirror takes', async () => {
  const batches: any[] = []; let arFails = 2; // both attempts of the first run are lost: the Arabic does not take it
  const products: Record<number, unknown> = {
    501: styleProduct(501, [sColor, sStyle(['Rustic'])], { translations: { en: 501, ar: 601 } }),
    601: styleProduct(601, [sColor, sStyle(['بوهيمى'])], { translations: { en: 501, ar: 601 } }),
  };
  const routes = STYLE_V4(products, {
    'POST wc/v3/products/batch': (c: any) => { const ids = c.body.update.map((u: any) => u.id); batches.push(ids);
      if (ids[0] === 601 && arFails > 0) { arFails -= 1; return { status: 500, body: { code: 'server_error' } }; }
      return { body: { update: c.body.update.map((u: any) => siteEcho(u)) } }; },
  });
  const { db, deps } = setup({ seed: prodSeed, routes, env: PUSH_ON });
  const one = await call(deps, { action: 'products_style', commit: true, updates: [{ id: 501, sku: 'SKU-501', styles: ['Rustic'] }] }, { jwt: 'jwt-pedit' });
  assertEquals([one.body.counts.same, one.body.counts.ar_written, one.body.counts.ar_failed, one.body.ar_failed_ids], [1, 0, 1, [501]], 'the English was already right, the Arabic did not take it');
  const two = await call(deps, { action: 'products_style', commit: true, updates: [{ id: 501, sku: 'SKU-501', styles: ['Rustic'] }] }, { jwt: 'jwt-pedit' });
  assertEquals([two.body.counts.same, two.body.counts.ar_written, two.body.counts.ar_failed, two.body.ar_failed_ids], [1, 1, 0, []], 'the second run writes the Arabic of the same product');
  assertEquals(batches.at(-1), [601]);
  assertEquals(db.row('products', 601, 'id')?.attrs?.style, ['ريفى'], 'the Arabic row of the mirror took its own name');
});

Deno.test('thumbs (comments decision 10): a member who sees the orders or the products, never the sync secret; only the site\'s own uploads, the smallest copy first, never a redirect, by the bytes themselves; what cannot be read is null; nothing written or logged', async () => {
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 1, 2, 3]);
  const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 9]);
  const U = 'https://woo.test/wp-content/uploads/2026/11/';
  const { woo, db, deps } = setup({ env: { IMAGE_HOSTS: 'cdn.woo.test' }, routes: {
    'GET /wp-content/uploads/2026/11/lamp-150x150.webp': { bytes: PNG, headers: { 'content-type': 'image/webp' } }, // the small copy is there
    'GET /wp-content/uploads/2026/11/vase.jpg': { bytes: JPG, headers: { 'content-type': 'image/jpeg' } }, // only the original
    'GET /wp-content/uploads/2026/11/page-150x150.png': { text: '<html>login</html>', headers: { 'content-type': 'image/png' } }, // says png, is not
    'GET /wp-content/uploads/2026/11/big-150x150.png': { bytes: PNG, headers: { 'content-length': String(5 * 1024 * 1024) } }, // too big by its header
  } });
  const urls = [U + 'lamp.webp', U + 'vase.jpg', U + 'page.png', U + 'big.png', 'https://evil.test/wp-content/uploads/a.png', 'https://woo.test/wp-admin/a.png'];
  assertEquals((await call(deps, { action: 'thumbs', urls })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'thumbs', urls }, { jwt: 'jwt-bank' })).res.status, 401, 'neither orders.view nor products.view');
  assertEquals(woo.calls.length, 0);
  for (const bad of [undefined, [], 'x', [5], new Array(13).fill(0).map((_, i) => U + i + '.png')]) {
    const r = await call(deps, { action: 'thumbs', urls: bad }, { jwt: 'jwt-pview' });
    assertEquals([r.res.status, r.body], [400, { error: 'bad_request', field: 'urls' }]);
  }
  assertEquals(woo.calls.length, 0);
  const { res, body } = await call(deps, { action: 'thumbs', urls }, { jwt: 'jwt-pview' }); // products.view = P is enough
  assertEquals(res.status, 200);
  assertEquals(body.images.map((x: any) => [x.url, x.type, x.data]), [
    [urls[0], 'image/png', btoa(String.fromCharCode(...PNG))], // by its bytes, not its name
    [urls[1], 'image/jpeg', btoa(String.fromCharCode(...JPG))],
    [urls[2], null, null], [urls[3], null, null], [urls[4], null, null], [urls[5], null, null]]);
  // the small copies first; another host and a path outside the uploads are never asked; no redirect is followed, no key is sent
  assertEquals(woo.calls.filter((c) => c.path.includes('lamp')).map((c) => c.path), ['/wp-content/uploads/2026/11/lamp-150x150.webp']);
  assertEquals(woo.calls.filter((c) => c.path.includes('vase')).map((c) => c.path), ['/wp-content/uploads/2026/11/vase-150x150.jpg', '/wp-content/uploads/2026/11/vase-300x300.jpg', '/wp-content/uploads/2026/11/vase.jpg']);
  assertEquals(woo.calls.some((c) => c.path.includes('wp-admin') || c.path === '/wp-content/uploads/a.png'), false);
  assertEquals(woo.calls.every((c) => c.redirect === 'error' && c.timed && !('authorization' in c.headers)), true);
  assertEquals(db.writes().length, 0);
  // orders.view is enough too; a paused / unset site = no host to read from → every photo null, nothing asked
  assertEquals((await call(deps, { action: 'thumbs', urls: [U + 'lamp.webp'] }, { jwt: 'jwt-ops' })).body.images[0].type, 'image/png');
  const none = setup({ env: { WOO_URL: '' } });
  assertEquals((await call(none.deps, { action: 'thumbs', urls: [U + 'lamp.webp'] }, { jwt: 'jwt-ops' })).body.images, [{ url: U + 'lamp.webp', type: null, data: null }]);
  assertEquals(none.woo.calls.length, 0);
});

// comments decision 71 («تحديثات ووردبريس» — the developer's section): WooCommerce's system status report + WordPress.org's newest
// release → names and versions only, kept as the one row site_checks('wp_updates')
const SYS = {
  environment: { wp_version: '6.7.2', version: '9.8.1', php_version: '8.2.20', home_url: 'https://woo.test', log_directory: '/home/site/wc-logs/' },
  theme: { name: 'Woodmart', version: '8.0.4', version_latest: '8.1.0' },
  active_plugins: [{ plugin: 'woocommerce/woocommerce.php', name: 'WooCommerce', version: '9.8.1', version_latest: '9.8.1' }, { plugin: 'dokan-pro/dokan-pro.php', name: 'Dokan Pro', version: '4.0.2', version_latest: '4.0.5' }],
  inactive_plugins: [{ name: 'Hello Dolly', version: '1.7.2', version_latest: '1.7.2' }] };
Deno.test('wp_updates (comments decision 71): the admin or marketing.create, never the sync secret; two GETs (the system status with the WC keys, WordPress.org); the list of names and versions is answered and kept as one row — no path or address of the server in it', async () => {
  const routes = { 'GET wc/v3/system_status': { body: SYS }, 'GET /core/version-check/1.7/': { body: { offers: [{ response: 'upgrade', current: '6.8.3' }] } } };
  const { woo, db, deps } = setup({ routes });
  assertEquals((await call(deps, { action: 'wp_updates' })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'wp_updates' }, { jwt: 'jwt-pedit' })).res.status, 401, 'marketing.create N');
  assertEquals(woo.calls.length, 0);
  const { res, body } = await call(deps, { action: 'wp_updates' }, { jwt: 'jwt-mkt' });
  assertEquals([res.status, body.result, body.stored, body.checked_at], [200, 'ok', true, NOW]);
  assertEquals(body.data.core, { version: '6.7.2', latest: '6.8.3', update: true, known: true });
  assertEquals([body.data.woo, body.data.php, body.data.updates], [{ version: '9.8.1' }, '8.2.20', 3]);
  assertEquals(body.data.theme, { name: 'Woodmart', version: '8.0.4', latest: '8.1.0', active: true, update: true });
  assertEquals(body.data.plugins.map((p: any) => [p.name, p.version, p.latest, p.active, p.update]), [['Dokan Pro', '4.0.2', '4.0.5', true, true], ['WooCommerce', '9.8.1', '', true, false], ['Hello Dolly', '1.7.2', '', false, false]]);
  // the two reads: the report with the WC keys and its four parts only; WordPress.org with no key at all
  assertEquals(woo.calls.map((c: any) => [c.method, c.path]), [['GET', 'wc/v3/system_status'], ['GET', '/core/version-check/1.7/']]);
  assertEquals([woo.calls[0].query._fields, woo.calls[0].headers.authorization, woo.calls[1].headers.authorization], ['environment,active_plugins,inactive_plugins,theme', WC_AUTH, undefined]);
  // kept as one row, by who checked; a second check replaces it
  assertEquals(db.rows('site_checks').map((r: any) => [r.kind, r.checked_by, r.checked_at, r.data.updates]), [['wp_updates', 'uid-jwt-mkt', NOW, 3]]);
  await call(deps, { action: 'wp_updates' }, { jwt: 'jwt-admin' });
  assertEquals(db.rows('site_checks').map((r: any) => r.checked_by), ['uid-jwt-admin']);
  const kept = JSON.stringify(db.rows('site_checks')) + JSON.stringify(body);
  for (const leak of ['wc-logs', 'woo.test', 'woocommerce.php', 'ck_test']) assertEquals(kept.includes(leak), false, leak);
  assertEquals(db.rows('woo_sync_log').length, 0);
});

Deno.test('wp_updates: WordPress.org not answering claims no core update; the site refusing the report is an error with its code and nothing kept; before 0109 the list is answered without being kept', async () => {
  const a = setup({ routes: { 'GET wc/v3/system_status': { body: SYS } } }); // WordPress.org → 404
  const one = await call(a.deps, { action: 'wp_updates' }, { jwt: 'jwt-admin' });
  assertEquals([one.body.result, one.body.data.core, one.body.data.updates], ['ok', { version: '6.7.2', latest: '', update: false, known: false }, 2]);
  const b = setup({ routes: { 'GET wc/v3/system_status': { status: 401, body: { code: 'woocommerce_rest_cannot_view', message: 'Sorry' } } } });
  const two = await call(b.deps, { action: 'wp_updates' }, { jwt: 'jwt-admin' });
  assertEquals([two.res.status, two.body], [200, { action: 'wp_updates', result: 'error', reason: 'woocommerce_rest_cannot_view' }]);
  assertEquals([b.db.rows('site_checks').length, b.woo.calls.length], [0, 1]);
  const c = setup({ routes: { 'GET wc/v3/system_status': { body: SYS } }, fail: (q: any) => (q.table === 'site_checks' ? { code: '42P01', message: 'relation "public.site_checks" does not exist' } : null) });
  const three = await call(c.deps, { action: 'wp_updates' }, { jwt: 'jwt-admin' });
  assertEquals([three.body.result, three.body.stored, three.body.data.plugins.length], ['ok', false, 3]);
});

// ش45 decision 1 («أداء الموقع» for the developer): Google PageSpeed on the linked site's pages, mobile and desktop — read only, kept as
// site_checks('pagespeed'); the daily cron by the sync secret
const PSI_BODY = (score: number) => ({ lighthouseResult: { categories: { performance: { score } }, audits: { 'largest-contentful-paint': { numericValue: 3100 },
  'render-blocking-resources': { title: 'Eliminate render-blocking resources', score: 0.1, details: { overallSavingsMs: 900, items: [{ url: 'https://woo.test/wp-content/x.js' }] } } } } });
Deno.test('site_speed (ش45): the admin, marketing.create or the sync secret; PageSpeed reads of the site\'s own pages (2 devices each); numbers and titles kept, no resource address', async () => {
  const routes = { 'GET /pagespeedonline/v5/runPagespeed': { body: PSI_BODY(0.52) } };
  const seed = { products: [{ id: 7, status: 'publish', permalink: 'https://woo.test/product/vase/' }, { id: 9, status: 'publish', permalink: 'https://other.test/product/x/' }, { id: 12, status: 'draft', permalink: 'https://woo.test/product/d/' }] };
  const { woo, db, deps } = setup({ routes, seed });
  assertEquals((await call(deps, { action: 'site_speed' }, { jwt: 'jwt-pedit' })).res.status, 401, 'marketing.create N');
  assertEquals(woo.calls.length, 0);
  const { res, body } = await call(deps, { action: 'site_speed' }, { jwt: 'jwt-mkt' });
  assertEquals([res.status, body.result, body.stored, body.data.score, body.data.ok], [200, 'ok', true, 52, 4]);
  const urls = woo.calls.map((c: any) => [c.query.url, c.query.strategy, c.query.category]);
  assertEquals(urls.length, 4);
  assertEquals(new Set(urls.map((u: any) => u[0])), new Set(['https://woo.test/', 'https://woo.test/shop/']), 'the newest product is on another host — left out');
  assertEquals(new Set(urls.map((u: any) => u[1] + u[2])), new Set(['mobileperformance', 'desktopperformance']));
  assertEquals(woo.calls.every((c: any) => c.headers.authorization === undefined && !('key' in c.query)), true, 'no WC keys and no PageSpeed key');
  assertEquals(db.rows('site_checks').map((r: any) => [r.kind, r.checked_by]), [['pagespeed', 'uid-jwt-mkt']]);
  assertEquals(JSON.stringify(db.rows('site_checks')).includes('wp-content'), false);
  assertEquals(body.data.pages[0].mobile.opps, [{ title: 'Eliminate render-blocking resources', ms: 900 }]);
  // the cron by the sync secret, with the key when set
  const k = setup({ routes, seed: { products: [{ id: 7, status: 'publish', permalink: 'https://woo.test/product/vase/' }] }, env: { PAGESPEED_API_KEY: 'psi-key' } });
  const cron = await call(k.deps, { action: 'site_speed' });
  assertEquals([cron.body.result, k.woo.calls.length, k.woo.calls[0].query.key], ['ok', 6, 'psi-key']);
  assertEquals(new Set(k.woo.calls.map((c: any) => c.query.url)), new Set(['https://woo.test/', 'https://woo.test/product/vase/', 'https://woo.test/shop/']));
  assertEquals(k.db.rows('site_checks')[0].checked_by, null);
});

Deno.test('site_speed: Google refusing every read is an error with its code and nothing kept; no site link = config', async () => {
  const a = setup({ routes: { 'GET /pagespeedonline/v5/runPagespeed': { status: 429, body: { error: { code: 429 } } } } });
  const one = await call(a.deps, { action: 'site_speed' }, { jwt: 'jwt-admin' });
  assertEquals([one.body.result, one.body.reason, a.db.rows('site_checks').length], ['error', 'http_429', 0]);
  const b = setup({ env: { WOO_URL: '' } });
  assertEquals((await call(b.deps, { action: 'site_speed' }, { jwt: 'jwt-admin' })).body, { action: 'site_speed', result: 'error', reason: 'config' });
});

// the owner 16 Nov (plan 2026-11-16 decision 6): the maker's brand on the site in both places — WooCommerce Brands (made when the
// site has none by that name) with its own picture, and the «Product Brand» term with its Arabic translation; vendors.edit F, never
// the secret; a bad picture refused before any call; the switch off → skipped
Deno.test('brand_site: the brand made on WooCommerce Brands with its picture, the pa_brand term and its Arabic one; an existing brand reused; bad picture 400; switch off skipped', async () => {
  const BR = 'c0000000-0000-4000-8000-000000000001';
  const png = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52));
  const terms: any[] = [];
  const routes = { ...ATTRS,
    'POST wc/v3/products/brands': (c: any) => ({ body: { id: 77, name: c.body.name, slug: 'karam' } }),
    'PUT wc/v3/products/brands/77': (c: any) => ({ body: { id: 77, name: 'Karam', slug: 'karam', image: { id: c.body.image.id, src: 'https://woo.test/k.png' } } }),
    'POST wp/v2/media': { body: { id: 555 } },
    'GET wc/v3/products/attributes/13/terms': (c: any) => ({ body: c.query.lang === 'ar' ? terms.filter((t) => t.lang === 'ar') : terms.filter((t) => !t.lang) }),
    'POST wc/v3/products/attributes/13/terms': (c: any) => { const t = { id: 6000 + terms.length, name: c.body.name, lang: c.body.lang }; terms.push(t); return { body: { id: t.id } }; } };
  const seed = { brands: [{ id: BR, name: 'Karam', origin_vendor_id: NEW_V, created_by: 'system' }], woo_brands: [] };
  const { db, woo, deps } = setup({ seed, env: WP_ENV, routes });
  assertEquals((await call(deps, { action: 'brand_site', brand_id: BR })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'brand_site', brand_id: BR }, { jwt: 'jwt-bank' })).res.status, 401, 'vendors.edit N');
  assertEquals((await call(deps, { action: 'brand_site', brand_id: BR, image: { data: btoa('not an image at all') } }, { jwt: 'jwt-vf' })).body.field, 'image');
  assertEquals(woo.calls.length, 0);
  const r = await call(deps, { action: 'brand_site', brand_id: BR, image: { data: png } }, { jwt: 'jwt-vf' });
  assertEquals([r.res.status, r.body.result, r.body.brand, r.body.made, r.body.image, r.body.attr], [200, 'ok', 77, true, 'ok', 'ok']);
  assertEquals(terms.map((t) => [t.name, t.lang ?? null]), [['Karam', null], ['Karam', 'ar']], 'the term and its Arabic translation');
  assertEquals(db.rows('woo_brands').map((b: any) => [b.id, b.name]), [[77, 'Karam']]);
  assertEquals(db.rows('activity_log').map((a: any) => [a.action, a.entity_id, a.new_value]), [['vendor.brand.site', NEW_V, '#77']]);
  // a second call: the brand is in the mirror now — reused, nothing made, the term already there
  const again = await call(deps, { action: 'brand_site', brand_id: BR }, { jwt: 'jwt-vf' });
  assertEquals([again.body.brand, again.body.made, again.body.image, again.body.attr], [77, false, 'none', 'same']);
  // the switch off: nothing asked of the site
  const off = setup({ seed, env: { ...WP_ENV, WOO_PUSH_ENABLED: '0' }, routes });
  assertEquals((await call(off.deps, { action: 'brand_site', brand_id: BR }, { jwt: 'jwt-vf' })).body.result, 'skipped');
  assertEquals(off.woo.calls.length, 0);
});

// Safwat 21 Dec («اعمل مكان في السيستم امسحه منه و يسمع في الويبسايت»): the site's brands with their counts (a read — products.view),
// and a brand deleted for good in both places brand_site makes it — refused first while anything carries it, every read before the
// first delete, the admin or products.add = F, never the secret, WOO_PUSH_ENABLED
Deno.test('site_brands / brand_delete: the brands read with their counts; a brand in use refused before any delete; the brand and its pa_brand terms (English, Arabic) deleted with force=true; the mirror follows', async () => {
  const terms: any[] = [{ id: 6001, name: 'Karam &amp; Co', count: 0 }, { id: 6002, name: 'Karam &amp; Co', count: 0, lang: 'ar' }, { id: 6003, name: 'Other', count: 3 }];
  const termsRoute = (c: any) => ({ body: terms.filter((t) => (c.query.lang === 'ar' ? t.lang === 'ar' : !t.lang)).filter((t) => !c.query.search || t.name.replace('&amp;', '&').includes(c.query.search)) });
  const BRANDS = 'GET wc/v3/products/brands';
  const routes: any = { ...ATTRS,
    [BRANDS]: (c: any) => (c.query.parent ? page([]) : page([{ id: 77, name: 'Karam &amp; Co', slug: 'karam', count: 0, parent: 0 }, { id: 78, name: 'Big', slug: 'big', count: 12, parent: 0 }])),
    'GET wc/v3/products/brands/77': { body: { id: 77, name: 'Karam &amp; Co', count: 0, parent: 0 } },
    'GET wc/v3/products/attributes/13/terms': termsRoute,
    'DELETE wc/v3/products/brands/77': { body: { deleted: true } },
    'DELETE wc/v3/products/attributes/13/terms/6001': { body: { deleted: true } }, 'DELETE wc/v3/products/attributes/13/terms/6002': { body: { deleted: true } } };
  const mirror = [{ id: 77, name: 'Karam &amp; Co', slug: 'karam', parent_id: null }, { id: 78, name: 'Big', slug: 'big', parent_id: null }];
  // the read: whoever sees the products; the names as the site shows them, the counts, the mirror takes the names
  const rd = setup({ seed: { woo_brands: [] }, routes });
  assertEquals((await call(rd.deps, { action: 'site_brands' })).res.status, 401, 'never the sync secret');
  assertEquals((await call(rd.deps, { action: 'site_brands' }, { jwt: 'jwt-bank' })).res.status, 401, 'products.view N');
  const list = await call(rd.deps, { action: 'site_brands' }, { jwt: 'jwt-pview' });
  assertEquals([list.body.result, list.body.plugin, list.body.brands], ['ok', true, [{ id: 77, name: 'Karam & Co', count: 0, parent: 0 }, { id: 78, name: 'Big', count: 12, parent: 0 }]]);
  assertEquals(rd.db.rows('woo_brands').map((b: any) => b.id), [77, 78]);
  assertEquals(wooWrites(rd.woo), [], 'a read writes nothing on the site');
  // a site without WooCommerce Brands: none, not an error
  assertEquals((await call(setup({ routes: {} }).deps, { action: 'site_brands' }, { jwt: 'jwt-pview' })).body, { action: 'site_brands', result: 'ok', plugin: false, brands: [] });
  // the delete: refused first while anything carries the brand — nothing deleted on the site, the mirror kept
  const used = async (seed: any, over: any = {}) => { const s = setup({ seed: { woo_brands: mirror, ...seed }, routes: { ...routes, ...over }, env: PUSH_ON }); const r = await call(s.deps, { action: 'brand_delete', id: 77 }, { jwt: 'jwt-padd' }); return [r.res.status, r.body.error, r.body.count, wooWrites(s.woo).length, s.db.rows('woo_brands').length]; };
  assertEquals(await used({ products: [{ id: 9, name: 'Cup', status: 'trash', brand_ids: [77], trashed_at: NOW }] }), [409, 'has_products', 1, 0, 2], 'a product in the mirror — the trash too');
  assertEquals(await used({ woo_brands: [...mirror, { id: 79, name: 'Karam Kids', slug: 'kk', parent_id: 77 }] }), [409, 'has_children', 1, 0, 3]);
  assertEquals(await used({}, { 'GET wc/v3/products/brands/77': { body: { id: 77, name: 'Karam &amp; Co', count: 2 } } }), [409, 'has_products', 2, 0, 2], 'the site counts products we do not mirror');
  assertEquals(await used({}, { [BRANDS]: (c: any) => (c.query.parent === '77' ? page([{ id: 80, name: 'Sub', parent: 77 }]) : page([])) }), [409, 'has_children', 1, 0, 2]);
  terms[1].count = 4; assertEquals(await used({}), [409, 'has_products', 4, 0, 2], 'the Arabic attribute term carries products'); terms[1].count = 0;
  // who: the admin or products.add = F; never the secret; the switch off = nothing asked of the site
  assertEquals((await call(setup({ seed: { woo_brands: mirror }, routes, env: PUSH_ON }).deps, { action: 'brand_delete', id: 77 }, { jwt: 'jwt-pedit' })).res.status, 401, 'products.edit is not enough');
  assertEquals((await call(setup({ seed: { woo_brands: mirror }, routes, env: PUSH_ON }).deps, { action: 'brand_delete', id: 77 })).res.status, 401, 'never the sync secret');
  assertEquals((await call(setup({ routes, env: PUSH_ON }).deps, { action: 'brand_delete', id: 'x' }, { jwt: 'jwt-padd' })).res.status, 400);
  const off = setup({ seed: { woo_brands: mirror }, routes });
  assertEquals([(await call(off.deps, { action: 'brand_delete', id: 77 }, { jwt: 'jwt-padd' })).body.reason, off.woo.calls.length], ['push_disabled', 0]);
  // done: the brand, then its terms — the Arabic one with lang=ar —, all force=true; the mirror loses the brand; the log holds no name
  const { woo, db, deps } = setup({ seed: { woo_brands: mirror, products: [{ id: 9, name: 'Mug', status: 'publish', brand_ids: [78] }] }, routes, env: PUSH_ON });
  const done = await call(deps, { action: 'brand_delete', id: 77 }, { jwt: 'jwt-padd' });
  assertEquals([done.body.result, done.body.gone, done.body.attr, done.body.ar], ['ok', false, 'ok', 'none']);
  assertEquals(wooWrites(woo), ['DELETE wc/v3/products/brands/77?force=true', 'DELETE wc/v3/products/attributes/13/terms/6002?force=true&lang=ar', 'DELETE wc/v3/products/attributes/13/terms/6001?force=true']);
  assertEquals(woo.calls.filter((c: any) => c.path === 'wc/v3/products/attributes/13/terms').map((c: any) => c.query.search), ['Karam & Co', 'Karam & Co'], 'searched by its letters, not its HTML');
  assertEquals(db.rows('woo_brands').map((b: any) => b.id), [78]);
  assert(!JSON.stringify(db.rows('woo_sync_log')).includes('Karam'), 'no name in the log');
  // a brand already gone from the site: its terms still go by the mirror's name, the mirror row too
  const gone = setup({ seed: { woo_brands: mirror }, routes: { ...routes, 'GET wc/v3/products/brands/77': { status: 404, body: { code: 'woocommerce_rest_term_invalid' } } }, env: PUSH_ON });
  const g = await call(gone.deps, { action: 'brand_delete', id: 77 }, { jwt: 'jwt-padd' });
  assertEquals([g.body.result, g.body.gone, wooWrites(gone.woo).length, gone.db.rows('woo_brands').map((b: any) => b.id)], ['ok', true, 2, [78]]);
  // the attribute could not be read: nothing deleted anywhere
  const down = setup({ seed: { woo_brands: mirror }, routes: { ...routes, 'GET wc/v3/products/attributes/13/terms': { status: 500, body: { code: 'internal_server_error' } } }, env: PUSH_ON });
  const d = await call(down.deps, { action: 'brand_delete', id: 77 }, { jwt: 'jwt-padd' });
  assertEquals([d.body.result, wooWrites(down.woo), down.db.rows('woo_brands').length], ['error', [], 2]);
  // the site refuses the brand's delete: the terms stay, the mirror keeps it
  const refused = setup({ seed: { woo_brands: mirror }, routes: { ...routes, 'DELETE wc/v3/products/brands/77': { status: 500, body: { code: 'term_delete_failed' } } }, env: PUSH_ON });
  const rf = await call(refused.deps, { action: 'brand_delete', id: 77 }, { jwt: 'jwt-padd' });
  assertEquals([rf.body.result, rf.body.reason, wooWrites(refused.woo), refused.db.rows('woo_brands').length], ['error', 'term_delete_failed', ['DELETE wc/v3/products/brands/77?force=true'], 2]);
});

Deno.test('woo-api: delBrand / delTerm send force=true on a brand\'s / an attribute term\'s own route only (lang=ar for a translation); bad ids refused before any call', async () => {
  const woo = fakeWoo({ 'DELETE wc/v3/products/brands/5': { body: {} }, 'DELETE wc/v3/products/attributes/13/terms/6': { body: {} } });
  const api = wooApi(ENV, woo.fetch);
  await api.delBrand(5); await api.delBrand('5', 'ar'); await api.delTerm(13, 6); await api.delTerm('13', '6', 'ar');
  assertEquals(woo.calls.map((c) => [c.method, c.path, c.query]), [['DELETE', 'wc/v3/products/brands/5', { force: 'true' }], ['DELETE', 'wc/v3/products/brands/5', { force: 'true', lang: 'ar' }], ['DELETE', 'wc/v3/products/attributes/13/terms/6', { force: 'true' }], ['DELETE', 'wc/v3/products/attributes/13/terms/6', { force: 'true', lang: 'ar' }]]);
  for (const bad of ['x', 0, -1, 1.5, '5/../products/9']) { let err: unknown = null; try { await api.delBrand(bad); } catch (e) { err = e; } assert(err instanceof ConfigError, String(bad)); }
  for (const [a, t] of [[0, 6], [13, 'x'], ['13/../9', 6]]) { let err: unknown = null; try { await api.delTerm(a, t); } catch (e) { err = e; } assert(err instanceof ConfigError, String([a, t])); }
  assertEquals(woo.calls.length, 4);
});

// the owner 16 Nov (plan 2026-11-16 decision 7): «حذف المبتكر» — the admin only, a reason; the store deleted on the site with its
// products reassigned to the site's admin (never without reassign); here deleted, or archived when something points at him; the
// site refusing = nothing changed here; a store already gone counts as deleted
Deno.test('vendor_delete: admin only with a reason; the Dokan store deleted with reassign; deleted here or archived on 23503; a site failure changes nothing', async () => {
  const dels: any[] = [];
  const routes = { 'GET wc/v3/customers': { body: [{ id: 1, role: 'administrator' }] },
    'DELETE dokan/v1/stores/44': (c: any) => { dels.push(c.query); return { body: { id: 44 } }; } };
  const V44 = vendorId(44);
  const a = setup({ env: PUSH_ON, routes });
  assertEquals((await call(a.deps, { action: 'vendor_delete', vendor_id: V44, reason: 'x' }, { jwt: 'jwt-vf' })).res.status, 401, 'vendors.edit is not enough');
  assertEquals((await call(a.deps, { action: 'vendor_delete', vendor_id: V44, reason: 'x' })).res.status, 401, 'never the sync secret');
  assertEquals((await call(a.deps, { action: 'vendor_delete', vendor_id: V44, reason: '  ' }, { jwt: 'jwt-admin' })).body.field, 'reason');
  const r = await call(a.deps, { action: 'vendor_delete', vendor_id: V44, reason: 'مكرر' }, { jwt: 'jwt-admin' });
  assertEquals([r.res.status, r.body.mode, r.body.store], [200, 'deleted', 44]);
  assertEquals(dels, [{ reassign: '1' }], 'the store deleted, its products to the site\'s admin');
  assertEquals(a.db.rows('vendors').some((v: any) => v.id === V44), false);
  assertEquals(a.db.rows('activity_log').map((x: any) => [x.action, x.new_value]), [['vendor.delete', '#44, deleted']]);
  // orders point at him → archived with the reason, inactive
  const b = setup({ env: PUSH_ON, routes, fail: (c) => (c.table === 'vendors' && c.op === 'delete' ? { code: '23503', message: 'update or delete on table "vendors" violates foreign key constraint' } : null) });
  const rb = await call(b.deps, { action: 'vendor_delete', vendor_id: V44, reason: 'وقف التعامل' }, { jwt: 'jwt-admin' });
  const row = b.db.rows('vendors').find((v: any) => v.id === V44);
  assertEquals([rb.body.mode, row.archived_by, row.archive_reason, row.status, typeof row.archived_at], ['archived', 'uid-jwt-admin', 'وقف التعامل', 'inactive', 'string']);
  // the site refuses → nothing changed here
  const c = setup({ env: PUSH_ON, routes: { ...routes, 'DELETE dokan/v1/stores/44': { status: 500, body: { code: 'x' } } } });
  const rc = await call(c.deps, { action: 'vendor_delete', vendor_id: V44, reason: 'x' }, { jwt: 'jwt-admin' });
  assertEquals([rc.res.status, c.db.rows('vendors').some((v: any) => v.id === V44)], [502, true]);
  // a store already gone from the site (404) → deleted here all the same
  const d = setup({ env: PUSH_ON, routes: { ...routes, 'DELETE dokan/v1/stores/44': { status: 404, body: { code: 'dokan_rest_invalid_store' } } } });
  assertEquals((await call(d.deps, { action: 'vendor_delete', vendor_id: V44, reason: 'x' }, { jwt: 'jwt-admin' })).body.mode, 'deleted');
  // the switch off → refused before the site
  const e = setup({ env: { WOO_PUSH_ENABLED: '0' }, routes });
  assertEquals([(await call(e.deps, { action: 'vendor_delete', vendor_id: V44, reason: 'x' }, { jwt: 'jwt-admin' })).body.error, e.woo.calls.length], ['push_disabled', 0]);
  // before 0112 (no archived_at): refused before the site — a maker with orders could not be archived after his store went
  const f = setup({ env: PUSH_ON, routes, fail: (c) => (c.table === 'vendors' && c.op === 'select' && JSON.stringify(c).includes('archived_at') ? { code: '42703', message: 'column vendors.archived_at does not exist' } : null) });
  const before = dels.length;
  const rf = await call(f.deps, { action: 'vendor_delete', vendor_id: V44, reason: 'x' }, { jwt: 'jwt-admin' });
  assertEquals([rf.res.status, rf.body.error, dels.length - before, f.db.rows('vendors').some((v: any) => v.id === V44)], [503, 'not_ready', 0, true]);
});

// ---------------------------------------------------------------- 0127: the store is not WooCommerce any more

Deno.test('the store switched off WooCommerce (settings «store» platform shopify) → 409 store_off, no Woo call; thumbs / studio_sheet stay open', async () => {
  const { woo, deps } = setup({ seed: { ...pushSeed, settings: [{ section: 'store', data: { platform: 'shopify' } }] }, env: PUSH_ON });
  for (const action of ['orders', 'products', 'push_status']) {
    const { res, body } = await call(deps, { action, order_id: 1001 });
    assertEquals(res.status, 409);
    assertEquals(body, { error: 'store_off', action });
  }
  assertEquals(woo.calls.length, 0);
});

Deno.test('no row «store» (or platform woo) → WooCommerce as always', async () => {
  const { deps } = setup({ seed: { settings: [{ section: 'store', data: { platform: 'woo', mode: 'single' } }] }, routes: { 'GET wc/v3/orders': page([]) } });
  const { res } = await call(deps, { action: 'orders' });
  assertEquals(res.status, 200);
});

Deno.test('data-real decision 9: the site unlinked (no WOO_URL) — the cron is skipped quietly (200 not_linked, no log row, no call); a member still gets not_configured', async () => {
  const { db, woo, deps } = setup({ env: { WOO_URL: '' } });
  for (const action of ['all', 'accounts', 'withdrawals', 'carts']) {
    const { res, body } = await call(deps, { action });
    assertEquals(res.status, 200);
    assertEquals(body, { action, result: 'skipped', reason: 'not_linked' });
  }
  assertEquals(woo.calls.length, 0);
  assertEquals(db.rows('woo_sync_log').length, 0);
});

Deno.test('single-seller mode: Dokan actions are skipped (200 single_mode, no call); «all» pulls everything but the stores', async () => {
  const { woo, deps } = setup({ seed: { settings: [{ section: 'store', data: { mode: 'single' } }] }, routes: { 'GET wc/v3/orders': page([]) } });
  for (const action of ['vendors', 'accounts', 'withdrawals', 'statement']) {
    const { res, body } = await call(deps, { action, vendor_id: 'x' });
    assertEquals(res.status, 200);
    assertEquals(body, { action, result: 'skipped', reason: 'single_mode' });
  }
  assertEquals(woo.calls.length, 0);
  const r = await call(deps, { action: 'orders' });
  assertEquals(r.res.status, 200);
});

// the owner 19 Nov («ابعت لبوسطة», decision 9 in docs/superpowers/plans/2026-11-19-orders-batch.md): a person with orders.status F (never
// the sync secret); the key from the settings or 409 no_key; each order the way the site's Bosta plugin sends it; a sent order is
// left out; the tracking number lands on the order here and the site's order is never written
Deno.test('bosta_send: the key from the settings, each order to Bosta like the plugin (4.5.7 — bulk, then the tracking), the tracking number saved here, a sent one left out, nothing written on the site', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const orders = [
    { id: 501, number: '501', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', customer_address: '12 شارع الهرم', payment_method: 'cod', total: 1200, deposit: 200, customer_note: null, bosta_tracking: null, deleted_at: null,
      customer_phone: '0100 123 4567', // live 19 Nov: the site's copy of the order has no phone — the order's own column carries it
      raw: { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', state: 'EG-25' }, meta_data: [{ key: '_billing_area', value: 'dst-77' }] } },
    { id: 502, number: '502', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'سارة', customer_state: 'EG-01', payment_method: 'cod', total: 300, deposit: 0, bosta_tracking: '7011111', deleted_at: null, raw: {} },
    { id: 503, number: '503', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'هبة', customer_state: 'EG-99', payment_method: 'cod', total: 300, deposit: 0, bosta_tracking: null, deleted_at: null, raw: { billing: { first_name: 'هبة', phone: '01001234567', address_1: 'شارع طويل كفاية' } } },
  ];
  const seed = { orders, order_items: [{ order_id: 501, name: 'Lamp', qty: 2, qty_set: null, total: 900, removed: false }, { order_id: 501, name: 'Gone', qty: 1, total: 5, removed: true }], woo_states: [{ code: 'EG-25', name: 'Giza' }, { code: 'EG-01', name: 'Cairo' }] };
  const noKey = setup({ seed });
  assertEquals((await call(noKey.deps, { action: 'bosta_send', ids: [501] })).res.status, 401, 'never the sync secret');
  assertEquals((await call(noKey.deps, { action: 'bosta_send', ids: [501] }, { jwt: 'jwt-pview' })).res.status, 401, 'orders.status F is needed');
  assertEquals((await call(noKey.deps, { action: 'bosta_send', ids: [501] }, { jwt: 'jwt-ops' })).body, { error: 'no_key' });
  const { db, woo, deps } = setup({ seed, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'POST /api/v2/deliveries/bulk': { status: 200, body: { data: { createdDeliveriesIds: ['d1'], failedDeliveries: [] } } },
      'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'd1', uniqueBusinessReference: 'WC_501', trackingNumber: 7099001, state: { value: 'Pickup requested' } }] } } } });
  assertEquals((await call(deps, { action: 'bosta_send', ids: [] }, { jwt: 'jwt-ops' })).res.status, 400);
  const { res, body } = await call(deps, { action: 'bosta_send', ids: [501, 502, 503] }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals(body.counts, { sent: 1, already: 1, failed: 1 });
  assertEquals(body.results.map((x: any) => [x.id, x.result, x.tracking ?? x.reason]), [[501, 'ok', '7099001'], [502, 'already', '7011111'], [503, 'error', 'no_city']]);
  assertEquals(db.rows('woo_sync_log').filter((l: any) => l.action === 'bosta_send').at(-1).detail.reasons, ['503:no_city'], 'the log says why (our code only)');
  const sent = woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk');
  assertEquals(sent.length, 1);
  assertEquals(sent[0].headers.authorization, KEY);
  assertEquals(sent[0].body, { deleteFailedDeliveries: false, deliveries: [{ id: 501, type: 10, notes: '', uniqueBusinessReference: 'WC_501', businessReference: 'Woocommerce_501',
    specs: { packageDetails: { itemsCount: 2, description: 'Lamp x 2' } }, receiver: { firstName: 'منى', lastName: 'عادل', phone: '01001234567' },
    dropOffAddress: { firstLine: '12 شارع الهرم الرئيسي', secondLine: '', city: 'Giza', districtId: 'dst-77' }, cod: 1000, goodsInfo: { amount: 900 } }] });
  assertEquals(woo.calls.filter((c) => c.path === '/api/v2/deliveries/woocommerce-data').map((c) => c.body), [{ deliveriesIds: ['d1'] }]);
  assertEquals(db.row('orders', 501).bosta_tracking, '7099001');
  assertEquals([db.row('orders', 501).bosta_delivery, db.row('orders', 501).bosta_cod], ['d1', 1000], '0144: the delivery and its cash');
  assertEquals(woo.calls.some((c) => c.path.includes('wc/v3/orders')), false, 'the site order is never written');
});

// Safwat 21 Dec: «السماح للعميل بفتح الشحنة» (allowToOpenPackage + the products' photos from the mirror) and «فليكس شيب» (the order's
// shipping on the site, or the typed amount); bosta_prep reads them for the popup; an order without a photo / with 0 is refused unsent
Deno.test('bosta_send open + flex: the photos and the amount in the create body; bosta_prep reads the shipping and the photo count', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const raw = (ship: string) => ({ shipping_total: ship, billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' }, meta_data: [{ key: '_billing_area', value: 'dst-77' }] });
  const base = { status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 1200, deposit: 200, bosta_tracking: null, deleted_at: null };
  const orders = [{ id: 701, number: '701', ...base, raw: raw('150.00') }, { id: 702, number: '702', ...base, raw: raw('0') }, { id: 703, number: '703', ...base, raw: raw('80') }];
  const order_items = [{ order_id: 701, product_id: 11, name: 'Lamp', qty: 1, total: 1000, removed: false }, { order_id: 702, product_id: 12, name: 'Vase', qty: 1, total: 1000, removed: false }, { order_id: 703, product_id: 11, name: 'Lamp', qty: 1, total: 1000, removed: false }];
  const products = [{ id: 11, image_url: 'https://ibtekr.club/wp-content/uploads/lamp.webp' }, { id: 12, image_url: null }];
  const { woo, deps } = setup({ seed: { orders, order_items, products, woo_states: [{ code: 'EG-25', name: 'Giza' }] }, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'POST /api/v2/deliveries/bulk': { status: 200, body: { data: { createdDeliveriesIds: ['d1'], failedDeliveries: [] } } },
      'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'd1', uniqueBusinessReference: 'WC_701', trackingNumber: 7099001, state: { value: 'Pickup requested' } }] } } } });
  assertEquals((await call(deps, { action: 'bosta_prep', ids: [701] })).res.status, 401, 'never the sync secret');
  const prep = await call(deps, { action: 'bosta_prep', ids: [701, 702, 703] }, { jwt: 'jwt-ops' });
  assertEquals(prep.body.orders, [{ id: 701, ship: 150, pics: 1 }, { id: 702, ship: 0, pics: 0 }, { id: 703, ship: 80, pics: 1 }]);
  assertEquals((await call(deps, { action: 'bosta_send', ids: [701], flex: true, flex_amounts: { 701: -5 } }, { jwt: 'jwt-ops' })).res.status, 400);
  const { body } = await call(deps, { action: 'bosta_send', ids: [701, 702], open: true, flex: true }, { jwt: 'jwt-ops' });
  assertEquals(body.results.map((x: any) => [x.id, x.result, x.reason ?? null]), [[701, 'ok', null], [702, 'error', 'no_images']]);
  const sent = woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk');
  assertEquals(sent.length, 1);
  assertEquals(sent[0].body.deliveries[0].allowToOpenPackage, true);
  assertEquals(sent[0].body.deliveries[0].deliveryImages, [{ type: 'ALLOW_TO_OPEN_THE_PACKAGE', images: ['https://ibtekr.club/wp-content/uploads/lamp.webp'] }]);
  assertEquals(sent[0].body.deliveries[0].flexShippingInfo, { isOrderEligible: true, amountToBeCollected: 150 });
  // the typed amount wins; flex alone sends no photos; 0 is refused
  const two = await call(deps, { action: 'bosta_send', ids: [703], flex: true, flex_amounts: { 703: 95 } }, { jwt: 'jwt-ops' });
  assertEquals(two.body.counts.sent, 1);
  const last = woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').at(-1)!;
  assertEquals([last.body.deliveries[0].flexShippingInfo, last.body.deliveries[0].allowToOpenPackage], [{ isOrderEligible: true, amountToBeCollected: 95 }, undefined]);
});

// Safwat 21 Dec «ياخد الصور من السيستم او من الموقع»: a product the mirror has no photo for gets its first image from the site
Deno.test('bosta_send open: a product without a photo in the system takes its photo from the site', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const raw = { shipping_total: '90', billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' }, meta_data: [{ key: '_billing_area', value: 'dst-77' }] };
  const orders = [{ id: 711, number: '711', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 1200, deposit: 200, bosta_tracking: null, deleted_at: null, raw }];
  const order_items = [{ order_id: 711, product_id: 12, name: 'Vase', qty: 1, total: 1000, removed: false }];
  const { woo, deps } = setup({ seed: { orders, order_items, products: [{ id: 12, image_url: null }], woo_states: [{ code: 'EG-25', name: 'Giza' }] }, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'GET wc/v3/products': { status: 200, body: [{ id: 12, images: [{ src: 'https://ibtekr.club/wp-content/uploads/vase.webp' }] }] },
      'POST /api/v2/deliveries/bulk': { status: 200, body: { data: { createdDeliveriesIds: ['d1'], failedDeliveries: [] } } },
      'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'd1', uniqueBusinessReference: 'WC_711', trackingNumber: 7099011, state: { value: 'Pickup requested' } }] } } } });
  const prep = await call(deps, { action: 'bosta_prep', ids: [711] }, { jwt: 'jwt-ops' });
  assertEquals(prep.body.orders, [{ id: 711, ship: 90, pics: 1 }]);
  const { body } = await call(deps, { action: 'bosta_send', ids: [711], open: true }, { jwt: 'jwt-ops' });
  assertEquals(body.results.map((x: any) => x.result), ['ok']);
  const sent = woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk');
  assertEquals(sent[0].body.deliveries[0].deliveryImages, [{ type: 'ALLOW_TO_OPEN_THE_PACKAGE', images: ['https://ibtekr.club/wp-content/uploads/vase.webp'] }]);
  assertEquals(woo.calls.some((c) => c.method !== 'GET' && c.path.includes('wc/v3')), false, 'the site is only read');
});

// 0144 (the owner 19 Nov): the cash follows the deposit (bosta_cod — the cron or the page, only what the trigger marked due), the
// waybills as one PDF (bosta_awb), a maker pickup = a delivery to the warehouse + the courier's visit (bosta_pickup)
Deno.test('bosta_cod: the due orders get the plugin\'s edit with the new cash; a refusal ends with the reason; the cron with the secret', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const raw = { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' } };
  const orders = [
    { id: 601, number: '601', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 1200, deposit: 500, bosta_delivery: 'd601', bosta_cod: 1200, bosta_cod_due: true, deleted_at: null, raw },
    { id: 602, number: '602', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 800, deposit: 100, bosta_delivery: 'd602', bosta_cod: 800, bosta_cod_due: true, deleted_at: null, raw },
    { id: 603, number: '603', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 300, deposit: 0, bosta_delivery: 'd603', bosta_cod: 300, bosta_cod_due: false, deleted_at: null, raw },
  ];
  const { db, woo, deps } = setup({ seed: { orders, order_items: [{ order_id: 601, name: 'Lamp', qty: 1, total: 1200, removed: false }], woo_states: [{ code: 'EG-25', name: 'Giza' }] },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'PUT /api/v2/deliveries/business/d601': { status: 200, body: { success: true } }, 'PUT /api/v2/deliveries/business/d602': { status: 400, body: { success: false, message: 'Delivery can not be updated' } } } });
  assertEquals((await call(deps, { action: 'bosta_cod' }, { jwt: 'jwt-pview' })).res.status, 401, 'orders.view is needed');
  const { res, body } = await call(deps, { action: 'bosta_cod' });
  assertEquals(res.status, 200);
  assertEquals(body.counts, { updated: 1, refused: 1, kept: 0 });
  const put = woo.calls.filter((c) => c.method === 'PUT');
  assertEquals(put.length, 2, 'the order not due is left');
  assertEquals(put[0].headers.authorization, KEY);
  assertEquals(put[0].body.cod, 700);
  assertEquals(put[0].body.receiver, { fullName: 'منى عادل', phone: '01001234567' });
  assertEquals([db.row('orders', 601).bosta_cod, db.row('orders', 601).bosta_cod_due, db.row('orders', 601).bosta_cod_error], [700, false, null]);
  assertEquals([db.row('orders', 602).bosta_cod, db.row('orders', 602).bosta_cod_due, db.row('orders', 602).bosta_cod_error], [800, false, 'Delivery can not be updated']);
  assertEquals(woo.calls.some((c) => c.path.includes('wc/v3')), false, 'the site is never written');
});

// 1 Dec: «kept: 1, ok» every 5 minutes from 20 Nov (14 orders stuck due, no «وجود عطل») — an edit Bosta answers 401 / 403 is checked by
// a neutral read with the same key: refused too = the key is rejected (an error with reason bad_key — never the key —, the cron calls
// Bosta with it once an hour at most, a member's own run still tries, another key is tried at once and clears the mark)
const bostaOrder = (id: number, more: Record<string, unknown> = {}) => ({ id, number: String(id), status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 1200, deposit: 500,
  bosta_delivery: 'd' + id, bosta_cod: 1200, bosta_cod_due: true, deleted_at: null, raw: { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' } }, ...more });
Deno.test('bosta_cod: a key Bosta rejects (the edit and the neutral read both 401) is a logged error bad_key; the cron tries it once an hour, another key at once', async () => {
  const OLD = 'bk_' + 'o'.repeat(30); const NEW = 'bk_' + 'n'.repeat(30); let key = OLD;
  const byKey = (c: any) => (c.headers.authorization === OLD ? { status: 401, body: { success: false, message: 'Unauthorized' } } : { status: 200, body: { success: true, data: { list: [] } } });
  const { db, woo, deps } = setup({ seed: { orders: [bostaOrder(611), bostaOrder(612, { total: 800, deposit: 100, bosta_cod: 800 })], order_items: [{ order_id: 611, name: 'Lamp', qty: 1, total: 1200, removed: false }], woo_states: [{ code: 'EG-25', name: 'Giza' }] },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key }) : null) },
    routes: { 'PUT /api/v2/deliveries/business/d611': byKey, 'PUT /api/v2/deliveries/business/d612': byKey, 'GET /api/v2/pickup-locations': byKey } });
  const sent = () => [woo.calls.filter((c) => c.method === 'PUT').length, woo.calls.filter((c) => c.method === 'GET').length];
  const logs = () => db.rows('woo_sync_log').filter((r: any) => r.action === 'bosta_cod');
  // the cron with the old key: the first edit 401, the read 401 — the run stops there, an error with the reason, the orders stay due
  const first = await call(deps, { action: 'bosta_cod' });
  assertEquals(first.res.status, 200);
  assertEquals([first.body.result, first.body.reason, first.body.counts], ['error', 'bad_key', { updated: 0, refused: 0, kept: 1 }]);
  assertEquals(sent(), [1, 1], 'one edit and one read — a rejected key is not tried on every order');
  assertEquals(logs().map((r: any) => [r.result, r.detail.reason, r.detail.kept]), [['error', 'bad_key', 1]]);
  assertEquals([db.row('orders', 611).bosta_cod_due, db.row('orders', 612).bosta_cod_due, db.row('orders', 611).bosta_cod_error ?? null], [true, true, null], 'nothing is lost: still due, no order blamed');
  const st = db.row('sync_state', 'bosta_bad_key', 'key').value;
  assert(/^[0-9a-f]{24}$/.test(st.digest), 'the key\'s mark'); assertEquals(st.at, NOW);
  const plain = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(OLD))).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
  assert(st.digest !== plain, 'not the key\'s bare hash: a guess cannot be checked against it without the server\'s secret');
  assertFalse(JSON.stringify(db.rows('woo_sync_log')).includes(OLD) || JSON.stringify(db.rows('sync_state')).includes(OLD), 'the key itself is never stored or logged');
  // the cron within the hour: Bosta is not called, no new row
  const again = await call(deps, { action: 'bosta_cod' });
  assertEquals([again.res.status, again.body.result, again.body.reason], [200, 'skipped', 'bad_key']);
  assertEquals([sent(), logs().length], [[1, 1], 1]);
  // a member's own run (a deposit just saved) still tries — and is logged
  const mine = await call(deps, { action: 'bosta_cod', ids: [611] }, { jwt: 'jwt-ops' });
  assertEquals([mine.res.status, mine.body.result, mine.body.reason], [200, 'error', 'bad_key']);
  assertEquals([sent(), logs().length], [[2, 2], 2]);
  // an hour on: the cron tries the same key once more (it may work again on Bosta's side) — still rejected, logged, the hour starts again
  const LATER = new Date(Date.parse(NOW) + 61 * 60 * 1000).toISOString(); deps.now = () => LATER;
  const hour = await call(deps, { action: 'bosta_cod' });
  assertEquals([hour.body.result, hour.body.reason, sent(), logs().length], ['error', 'bad_key', [3, 3], 3]);
  assertEquals(db.row('sync_state', 'bosta_bad_key', 'key').value.at, LATER);
  assertEquals((await call(deps, { action: 'bosta_cod' })).body.result, 'skipped');
  // the admin puts another key: the cron calls Bosta at once, both orders go out, the mark is cleared
  key = NEW;
  const fixed = await call(deps, { action: 'bosta_cod' });
  assertEquals([fixed.body.result, fixed.body.reason, fixed.body.counts], ['ok', undefined, { updated: 2, refused: 0, kept: 0 }]);
  assertEquals([db.row('orders', 611).bosta_cod_due, db.row('orders', 612).bosta_cod_due, db.row('orders', 611).bosta_cod], [false, false, 700]);
  assertEquals(db.row('sync_state', 'bosta_bad_key', 'key').value, {});
  assertEquals([logs().at(-1).result, logs().at(-1).detail.reason], ['ok', undefined]);
  assertEquals(woo.calls.some((c) => c.path.includes('wc/v3')), false, 'the site is never written');
});

// … and the read working = the key is fine: Bosta refuses that one delivery to it — the order ends like any refusal (its reason on the
// order) and the run goes on, so one delivery never holds the others back (live, 20 Nov: IB-174354 first in every run)
Deno.test('bosta_cod: 403 on one delivery with a working key ends that order only — the next ones still get their cash; the key is never called rejected', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const { db, woo, deps } = setup({ seed: { orders: [bostaOrder(621), bostaOrder(622), bostaOrder(623)], woo_states: [{ code: 'EG-25', name: 'Giza' }] },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'PUT /api/v2/deliveries/business/d621': { status: 403, body: { success: false, message: 'Forbidden' } }, 'PUT /api/v2/deliveries/business/d622': { status: 200, body: { success: true } },
      'PUT /api/v2/deliveries/business/d623': { status: 403, body: { success: false } }, 'GET /api/v2/pickup-locations': { status: 200, body: { success: true, data: { list: [] } } } } });
  const { res, body } = await call(deps, { action: 'bosta_cod' });
  assertEquals(res.status, 200);
  assertEquals([body.result, body.reason, body.counts], ['ok', undefined, { updated: 1, refused: 2, kept: 0 }]);
  assertEquals(body.results.map((r: any) => [r.id, r.result, r.reason ?? null]), [[621, 'error', 'forbidden'], [622, 'ok', null], [623, 'error', 'forbidden']]);
  assertEquals(woo.calls.filter((c) => c.method === 'GET').length, 1, 'the key is checked once a run');
  assertEquals([db.row('orders', 621).bosta_cod_due, db.row('orders', 621).bosta_cod_error], [false, 'Forbidden'], 'Bosta\'s own word on the order');
  assertEquals([db.row('orders', 623).bosta_cod_due, db.row('orders', 623).bosta_cod_error], [false, 'forbidden']);
  assertEquals([db.row('orders', 622).bosta_cod, db.row('orders', 622).bosta_cod_due, db.row('orders', 622).bosta_cod_error], [700, false, null]);
  assertEquals(db.rows('sync_state').filter((r: any) => r.key === 'bosta_bad_key' && r.value.digest).length, 0, 'no mark: the key works');
  const log = db.rows('woo_sync_log').filter((r: any) => r.action === 'bosta_cod');
  assertEquals(log.map((r: any) => [r.result, r.detail.reason, r.detail.refused, r.detail.updated]), [['ok', undefined, 2, 1]]);
});

// … and the read saying neither (Bosta down mid-run): nothing is decided — the orders stay due, no mark, but the row is an error
Deno.test('bosta_cod: 403 on an edit while the key cannot be checked decides nothing — still due, no mark, an error row (unverified)', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const { db, deps } = setup({ seed: { orders: [bostaOrder(631), bostaOrder(632)], woo_states: [{ code: 'EG-25', name: 'Giza' }] },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'PUT /api/v2/deliveries/business/d631': { status: 403, body: { success: false } }, 'GET /api/v2/pickup-locations': { status: 502, body: null } } });
  const { body } = await call(deps, { action: 'bosta_cod' });
  assertEquals([body.result, body.reason, body.counts], ['error', 'unverified', { updated: 0, refused: 0, kept: 1 }]);
  assertEquals([db.row('orders', 631).bosta_cod_due, db.row('orders', 632).bosta_cod_due, db.row('orders', 631).bosta_cod_error ?? null], [true, true, null]);
  assertEquals(db.rows('sync_state').filter((r: any) => r.key === 'bosta_bad_key').length, 0);
  assertEquals(db.rows('woo_sync_log').filter((r: any) => r.action === 'bosta_cod').map((r: any) => [r.result, r.detail.reason]), [['error', 'unverified']]);
  assertEquals((await call(deps, { action: 'bosta_cod' })).body.reason, 'unverified', 'the next run tries again — no hour to wait');
});

Deno.test('bosta_awb: the orders\' and the pickups\' deliveries in one mass-awb call, the PDF back, the ones without a delivery listed', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const orders = [
    { id: 701, number: '701', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'أ', total: 1, deposit: 0, bosta_delivery: 'dA', deleted_at: null, raw: {} },
    { id: 702, number: '702', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'ب', total: 1, deposit: 0, bosta_delivery: null, deleted_at: null, raw: {} },
  ];
  const { woo, deps } = setup({ seed: { orders, bosta_pickups: [{ id: 5, location_id: 'L1', scheduled_date: '2026-11-20', slot: '10:00 to 13:00', receiver_name: 'مدير', delivery_id: 'dP', state: 'sent' }] },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'GET /api/v2/deliveries/mass-awb': { status: 200, body: { data: 'JVBERi0xLjQKJ' } } } });
  assertEquals((await call(deps, { action: 'bosta_awb', ids: [701] })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'bosta_awb', ids: [701] }, { jwt: 'jwt-pview' })).res.status, 401, 'the waybill has the whole phone — those who ship only');
  const { res, body } = await call(deps, { action: 'bosta_awb', ids: [701, 702], pickups: [5] }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals([body.pdf, body.count, body.missing], ['JVBERi0xLjQKJ', 2, [702]]);
  assertEquals(woo.calls[0].query, { ids: 'dA,dP', lang: 'ar' });
  assertEquals((await call(deps, { action: 'bosta_awb', ids: [702] }, { jwt: 'jwt-ops' })).body, { error: 'no_delivery', missing: [702] });
});

// the shipping plan's decision 25 (14 Dec): Bosta takes a normal delivery's return address at its creation only (the update's is «For
// Exchange orders only» — live 184271: «returnAddress can't be updated»), so «عنوان المرتجع» goes with bosta_send / bosta_pickup and
// the print never writes
const RET_LOCS = { data: { list: [
  { _id: 'WH1', locationName: 'المخزن', isDefault: true, address: { city: { name: 'Giza' }, district: { _id: 'dst1' }, firstLine: 'طلعت عبد الدايم - فيصل', buildingNumber: '10' } },
  { _id: 'ZAAN', locationName: 'Zaan', address: { city: { name: 'Cairo' }, district: { _id: 'dZ' }, firstLine: 'شارع النزهة الكبير' } },
  { _id: 'BARE', locationName: 'من غير منطقة', address: { city: { name: 'Cairo' }, firstLine: 'شارع من غير منطقة' } }] } };
Deno.test('bosta_send return_to: the location\'s address in the create body (the spec\'s shape), read back after; a location Bosta does not list / a half address sends nothing', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const raw = { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' } };
  const orders = [521, 522, 523].map((id) => ({ id, number: String(id), status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 500, deposit: 0, bosta_tracking: null, deleted_at: null, raw }));
  let made = 0;
  const routes: any = { 'GET /api/v2/pickup-locations': { status: 200, body: RET_LOCS },
    'POST /api/v2/deliveries/bulk': () => ({ status: 200, body: { data: { createdDeliveriesIds: ['d' + (++made)], failedDeliveries: [] } } }),
    'POST /api/v2/deliveries/woocommerce-data': (c: any) => ({ status: 200, body: { data: [{ _id: c.body.deliveriesIds[0], uniqueBusinessReference: 'x', trackingNumber: 7000 + made, state: { value: 'Pickup requested' } }] } }),
    'GET /api/v2/deliveries/business/d1': { status: 200, body: { data: { state: { value: 'Pickup requested' }, returnAddress: { firstLine: 'طلعت عبد الدايم - فيصل', district: { _id: 'dst1' } } } } },
    'GET /api/v2/deliveries/business/d2': { status: 200, body: { data: { state: { value: 'Pickup requested' }, returnAddress: { businessLocationId: 'OTHER', firstLine: 'غيره' } } } } };
  const { db, woo, deps } = setup({ seed: { orders, woo_states: [{ code: 'EG-25', name: 'Giza' }] }, routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  assertEquals((await call(deps, { action: 'bosta_send', ids: [521], return_to: 'WH1' })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'bosta_send', ids: [521], return_to: 'a b' }, { jwt: 'jwt-ops' })).body, { error: 'bad_request', field: 'return_to' });
  assertEquals((await call(deps, { action: 'bosta_send', ids: [521], return_to: 'NOPE' }, { jwt: 'jwt-ops' })).body, { error: 'bad_request', field: 'return_to' }, 'a location Bosta does not list');
  const half = await call(deps, { action: 'bosta_send', ids: [521], return_to: 'BARE' }, { jwt: 'jwt-ops' });
  assertEquals([half.res.status, half.body], [409, { error: 'no_return_address' }], 'no area — never a half address');
  assertEquals(woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').length, 0, 'nothing sent before the address is sure');
  const { res, body } = await call(deps, { action: 'bosta_send', ids: [521, 522], return_to: 'WH1' }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals(body.counts, { sent: 2, already: 0, failed: 0, ret_set: 0, ret_street: 1, ret_ignored: 1 });
  assertEquals(body.results.map((x: any) => [x.id, x.result, x.ret]), [[521, 'ok', 'street'], [522, 'ok', 'ignored']], 'what Bosta kept is read back, never guessed — the street without the location id is «street»');
  const sent = woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').map((c) => c.body.deliveries[0]);
  assertEquals(sent.map((d: any) => d.returnAddress), [0, 1].map(() => ({ firstLine: 'طلعت عبد الدايم - فيصل', secondLine: '', city: 'Giza', districtId: 'dst1', buildingNumber: '10', businessLocationId: 'WH1' })), 'Safwat 21 Dec: the location id inside the return address — Bosta\'s dashboard names it');
  assertEquals(sent.map((d: any) => d.businessLocationId), ['WH1', 'WH1'], 'decision 39: the delivery\'s own location = the chosen return location (Bosta\'s dashboard names it; the courier picks up there too)');
  assertEquals(sent[0].dropOffAddress.firstLine, '12 شارع الهرم الرئيسي', 'the customer\'s address untouched');
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').length, 0, 'no edit — the address goes with the creation');
  const log = db.rows('woo_sync_log').filter((r: any) => r.action === 'bosta_send').at(-1);
  assertEquals([log.detail.ret_street, log.detail.ret_ignored, log.detail.return_to], [1, 1, true]);
  assertEquals(JSON.stringify(db.rows('woo_sync_log')).includes('فيصل'), false, 'no address in the log');
  // without return_to: Bosta's default, as before — no location read
  const reads = woo.calls.filter((c) => c.path === '/api/v2/pickup-locations').length;
  const plain = await call(deps, { action: 'bosta_send', ids: [523] }, { jwt: 'jwt-ops' });
  assertEquals([plain.body.counts, plain.body.results[0].ret], [{ sent: 1, already: 0, failed: 0 }, undefined]);
  assertEquals(['returnAddress' in woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').at(-1)!.body.deliveries[0], 'businessLocationId' in woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').at(-1)!.body.deliveries[0]], [false, false], 'no return chosen — Bosta\'s default location');
  assertEquals(woo.calls.filter((c) => c.path === '/api/v2/pickup-locations').length, reads);
});

Deno.test('bosta_send return_to (Safwat 21 Dec): Bosta refuses the return address with the location id → once more with the spec\'s plain address', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const raw = { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' } };
  const orders = [{ id: 531, number: '531', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 500, deposit: 0, bosta_tracking: null, deleted_at: null, raw }];
  const routes: any = { 'GET /api/v2/pickup-locations': { status: 200, body: RET_LOCS },
    'POST /api/v2/deliveries/bulk': (c: any) => ('businessLocationId' in c.body.deliveries[0].returnAddress ? { status: 400, body: { message: 'returnAddress.businessLocationId is not allowed' } } : { status: 200, body: { data: { createdDeliveriesIds: ['dR'], failedDeliveries: [] } } }),
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'dR', trackingNumber: 7100, state: { value: 'Pickup requested' } }] } },
    'GET /api/v2/deliveries/business/dR': { status: 200, body: { data: { state: { value: 'Pickup requested' }, returnAddress: { businessLocationId: 'WH1' } } } } };
  const { woo, deps } = setup({ seed: { orders, woo_states: [{ code: 'EG-25', name: 'Giza' }] }, routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const { body } = await call(deps, { action: 'bosta_send', ids: [531], return_to: 'WH1' }, { jwt: 'jwt-ops' });
  assertEquals([body.counts.sent, body.counts.failed, body.results[0].ret], [1, 0, 'set']);
  const sent = woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').map((c) => c.body.deliveries[0].returnAddress);
  assertEquals([sent.length, 'businessLocationId' in sent[0], 'businessLocationId' in sent[1]], [2, true, false]);
});

Deno.test('bosta_pickup return_to: the orders to their customers carry the return address, the warehouse waybills never; read back', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const raw = { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' } };
  const orders = [{ id: 731, number: '731', status: 'جاري التنفيذ', placed_at: '2026-10-24T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 1200, deposit: 200, bosta_tracking: null, bosta_delivery: null, deleted_at: null, raw }];
  const routes = { 'GET /api/v2/pickup-locations': { status: 200, body: RET_LOCS },
    'POST /api/v2/deliveries/bulk': { status: 200, body: { data: { createdDeliveriesIds: ['dP1'], failedDeliveries: [] } } },
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'dP1', trackingNumber: 7055, state: { value: 'Created' } }] } },
    'GET /api/v2/deliveries/business/dP1': { status: 200, body: { data: { state: { value: 'Created' }, returnAddress: { businessLocationId: 'WH1' } } } },
    'POST /api/v0/pickups': { status: 200, body: { success: true, message: { _id: 'PK9' } } } };
  const { woo, deps } = setup({ seed: { orders, woo_states: [{ code: 'EG-25', name: 'Giza' }] }, routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const input = { action: 'bosta_pickup', location: 'ZAAN', date: '2026-10-26', slot: '10:00 to 13:00', receiver: 'محمد هشام', phone: '01100000189', warehouse: [{ note: '1001', parcels: 1 }], orders: '731', return_to: 'WH1' };
  assertEquals((await call(deps, { ...input, return_to: 'BARE' }, { jwt: 'jwt-ops' })).body, { error: 'no_return_address' });
  assertEquals(woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').length, 0);
  const { body } = await call(deps, input, { jwt: 'jwt-ops' });
  assertEquals(body.result, 'ok');
  assertEquals(body.deliveries.map((d: any) => [d.kind, d.ret ?? null]), [['warehouse', null], ['order', 'set']]);
  const sent = woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').map((c) => c.body.deliveries[0]);
  assertEquals(['returnAddress' in sent[0], sent[1].returnAddress, sent[1].businessLocationId], [false, { firstLine: 'طلعت عبد الدايم - فيصل', secondLine: '', city: 'Giza', districtId: 'dst1', buildingNumber: '10', businessLocationId: 'WH1' }, 'ZAAN'], 'the pickup stays from the maker; the return names the warehouse');
  // warehouse rows only: return_to not needed, never checked
  const only = await call(deps, { ...input, orders: '', return_to: 'NOPE' }, { jwt: 'jwt-ops' });
  assertEquals(only.body.result, 'ok');
});

Deno.test('bosta_awb never writes on Bosta: a return_to is not read — the print only', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const orders = [{ id: 741, number: '741', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'أ', total: 1, deposit: 0, bosta_delivery: 'd741', deleted_at: null, raw: {} }];
  const { db, woo, deps } = setup({ seed: { orders }, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'GET /api/v2/deliveries/mass-awb': { status: 200, body: { data: 'JVBERi0xLjQKJ' } }, 'GET /api/v2/pickup-locations': { status: 200, body: RET_LOCS } } });
  const r = await call(deps, { action: 'bosta_awb', ids: [741], return_to: 'WH1' }, { jwt: 'jwt-ops' });
  assertEquals([r.res.status, r.body.pdf, r.body.returned], [200, 'JVBERi0xLjQKJ', undefined]);
  assertEquals(woo.calls.map((c) => [c.method, c.path]), [['GET', '/api/v2/deliveries/mass-awb']]);
  assertEquals(db.rows('woo_sync_log').filter((x: any) => x.action === 'bosta_return').length, 0);
});

Deno.test('bosta_pickup (0145): several warehouse waybills (cash 0, a note each) + orders straight to their customers from the maker, one courier visit; the row keeps every waybill', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const locs = { data: { total: 2, list: [
    { _id: 'WH1', locationName: 'مكتب فيصل', isDefault: true, address: { city: { name: 'Giza', nameAr: 'الجيزه' }, district: { _id: 'dst1', name: 'Faisal' }, firstLine: 'طلعت عبد الدايم - فيصل', buildingNumber: '10' }, contactPerson: { name: 'أحمد', phone: '01001112223' } },
    { _id: 'ZAAN', locationName: 'Zaan', address: { city: { name: 'Cairo' }, firstLine: 'شارع النزهة' } }] } };
  const vid = '00000000-0000-4000-8000-0000000000aa';
  const routes = { 'GET /api/v2/pickup-locations': { status: 200, body: locs },
    'POST /api/v2/deliveries/bulk': { status: 200, body: { data: { createdDeliveriesIds: ['dP1'], failedDeliveries: [] } } },
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'dP1', trackingNumber: 7055, state: { value: 'Created' } }] } },
    'POST /api/v0/pickups': { status: 200, body: { success: true, message: { _id: 'PK9' } } } };
  const raw = { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' } };
  const orders = [
    { id: 701, number: '701', status: 'جاري التنفيذ', placed_at: '2026-10-24T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 1200, deposit: 200, bosta_tracking: null, bosta_delivery: null, deleted_at: null, raw },
    { id: 702, number: '702', status: 'جاري التنفيذ', placed_at: '2026-10-24T10:00:00Z', customer_name: 'سارة', total: 300, deposit: 0, bosta_tracking: '7011', bosta_delivery: 'dX', deleted_at: null, raw: {} },
  ];
  const { db, woo, deps } = setup({ seed: { vendors: [{ id: vid, name: 'Zaan', aliases: [], status: 'active' }], orders, woo_states: [{ code: 'EG-25', name: 'Giza' }] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const input = { action: 'bosta_pickup', vendor_id: vid, location: 'ZAAN', date: '2026-10-26', slot: '10:00 to 13:00', receiver: 'محمد هشام', phone: '01100000189', warehouse: [{ note: '1001 1002', parcels: 2 }, { note: '1003', parcels: 1 }], orders: '701 702 703', fragile: true, bulky: true };
  assertEquals((await call(deps, input)).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, input, { jwt: 'jwt-pview' })).res.status, 401, 'orders.status F');
  assertEquals((await call(deps, { ...input, date: '2026-10-20' }, { jwt: 'jwt-ops' })).body, { error: 'bad_request', field: 'date' });
  assertEquals((await call(deps, { ...input, location: 'WH1' }, { jwt: 'jwt-ops' })).body, { error: 'bad_request', field: 'location' }, 'not from the warehouse to itself');
  const { res, body } = await call(deps, input, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals([body.result, body.pickup], ['ok', 'PK9']);
  // two warehouse waybills (cash 0, each its note and cartons) + order 701 to its customer from the maker; 702 on Bosta already (its own delivery), 703 missing
  assertEquals(body.deliveries.map((d: any) => [d.kind, d.order_id, d.delivery, d.error]), [['warehouse', null, 'dP1', null], ['warehouse', null, 'dP1', null], ['order', 701, 'dP1', null], ['order', 702, 'dX', null], ['order', 703, null, 'missing']]);
  assertEquals(body.deliveries[3].existing, true, '702 on Bosta already: its own waybill prints with the rest, never a second one');
  const sent = woo.calls.filter((c) => c.path === '/api/v2/deliveries/bulk').map((c) => c.body.deliveries[0]);
  assertEquals(sent.length, 3);
  assertEquals(sent.map((d: any) => [d.businessLocationId, d.cod, d.notes]), [['ZAAN', 0, '1001 1002'], ['ZAAN', 0, '1003'], ['ZAAN', 1000, '']]);
  assertEquals(sent[0].receiver, { firstName: 'محمد', lastName: 'هشام', phone: '01100000189' });
  assertEquals(sent[0].dropOffAddress, { firstLine: 'طلعت عبد الدايم - فيصل', secondLine: '', city: 'Giza', districtId: 'dst1', buildingNumber: '10' });
  assertEquals([sent[0].uniqueBusinessReference, sent[1].uniqueBusinessReference, sent[2].uniqueBusinessReference], ['IBP_1001_1', 'IBP_1001_2', 'WC_701']);
  assertEquals(sent[2].receiver.firstName, 'منى', 'the order goes to its own customer');
  assertEquals(woo.calls.filter((c) => c.path === '/api/v0/pickups').map((c) => c.body), [{ scheduledDate: '2026-10-26', scheduledTimeSlot: '10:00 to 13:00', businessLocationId: 'ZAAN', packageType: 'Light Bulky', hasBigItems: true, hasFragileItems: true }], 'one courier visit, with the fragile / bulky flags');
  assertEquals([db.row('orders', 701).bosta_delivery, db.row('orders', 701).bosta_tracking, db.row('orders', 701).bosta_cod], ['dP1', '7055', 1000]);
  const row = db.rows('bosta_pickups').at(-1);
  assertEquals([row.state, row.vendor_id, row.delivery_id, row.pickup_id, row.deliveries.length, row.created_by], ['sent', vid, 'dP1', 'PK9', 5, 'uid-jwt-ops']);
});

Deno.test('bosta_pickup: the create answer as the ids list (live 19 Nov), or unreadable → the delivery looked up by its reference; the courier is asked', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const locs = { data: { list: [{ _id: 'WH1', locationName: 'مكتب فيصل', isDefault: true, address: { city: { name: 'Giza' }, district: { _id: 'dst1', name: 'Faisal' }, firstLine: 'فيصل' } }, { _id: 'ZAAN', locationName: 'Zaan', address: { city: { name: 'Cairo' }, firstLine: 'النزهة' } }] } };
  const input = { action: 'bosta_pickup', location: 'ZAAN', date: '2026-10-26', slot: '10:00 to 13:00', receiver: 'محمد هشام', phone: '01100000189', warehouse: [{ note: '1001', parcels: 1 }] };
  for (const [bulk, search, want] of [
    [{ data: ['dL1'] }, null, 'dL1'],
    [{ data: { weird: true } }, { data: { deliveries: [{ _id: 'dS1', businessReference: 'Ibtekr_pickup_1001-1', trackingNumber: 3880, state: { value: 'Pickup requested' } }] } }, 'dS1'],
  ] as const) {
    const routes: any = { 'GET /api/v2/pickup-locations': { status: 200, body: locs }, 'POST /api/v2/deliveries/bulk': { status: 200, body: bulk },
      'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } }, 'POST /api/v0/pickups': { status: 200, body: { success: true, message: { _id: 'PK1' } } } };
    if (search) routes['POST /api/v2/deliveries/search'] = { status: 200, body: search };
    const { woo, deps } = setup({ routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
    const { body } = await call(deps, input, { jwt: 'jwt-ops' });
    assertEquals([body.result, body.pickup, body.deliveries[0].delivery], ['ok', 'PK1', want]);
    if (search) assertEquals(woo.calls.filter((c) => c.path === '/api/v2/deliveries/search').map((c) => c.body), [{ businessReference: 'Ibtekr_pickup_1001-1', pageLimit: 5 }]);
  }
});

// «اطلب المندوب يوم تاني» (Safwat 23 Dec — live pickup 15: Bosta made the warehouse waybill and refused the courier, «You can schedule
// only one pickup per district per day»; the popup's «جرّب تاني» would have made a second waybill for the same carton): the same
// location's courier asked again on another day — never a new waybill; the row turns «sent»; Bosta saying no keeps it failed
const AGAIN_KEY = 'bk_' + 'x'.repeat(30);
const againRow = { id: 15, vendor_id: null, vendor_name: 'Antikiano', location_id: 'MEDO', location_name: 'Medo crafts', scheduled_date: '2026-10-26', slot: '10:00 to 13:00', parcels: 1,
  delivery_id: 'dW1', tracking: '7001', pickup_id: null, state: 'failed', error: 'pickup: You can schedule only one pickup per district per day. Please select a different district or date.',
  deliveries: [{ kind: 'warehouse', order_id: null, note: '1001', parcels: 1, delivery: 'dW1', tracking: '7001', cod: 0, error: null, message: null }], created_at: '2026-10-25T10:00:00Z' };
Deno.test('bosta_pickup_again: the courier for the waybills already made, on another day — no new waybill; the row turns sent; asked once; guards', async () => {
  const sent = { ...againRow, id: 16, pickup_id: 'PKold', state: 'sent', error: null };
  const none = { ...againRow, id: 17, delivery_id: null, tracking: null, deliveries: [{ kind: 'warehouse', delivery: null, error: 'refused', message: 'Your Account Is Locked due to negative balance amount' }] };
  const routes: any = { 'POST /api/v0/pickups': { status: 200, body: { success: true, message: { _id: 'PK9' } } } };
  const { db, woo, deps } = setup({ seed: { bosta_pickups: [againRow, sent, none] }, routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: AGAIN_KEY }) : null) } });
  const base = { action: 'bosta_pickup_again', id: 15, date: '2026-10-27', slot: '13:00 to 16:00', fragile: true };
  assertEquals((await call(deps, base)).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, base, { jwt: 'jwt-pview' })).res.status, 401, 'orders.status is needed');
  assertEquals((await call(deps, base, { jwt: 'jwt-noview' })).res.status, 401, 'orders.view is needed');
  assertEquals((await call(deps, { ...base, date: '2026-10-24' }, { jwt: 'jwt-ops' })).body.field, 'date', 'a day gone by');
  assertEquals((await call(deps, { ...base, slot: '9 to 10' }, { jwt: 'jwt-ops' })).body.field, 'slot');
  assertEquals((await call(deps, { ...base, id: 'x' }, { jwt: 'jwt-ops' })).body.field, 'id');
  assertEquals((await call(deps, { ...base, id: 16 }, { jwt: 'jwt-ops' })).body.error, 'already', 'a pickup with its courier');
  assertEquals((await call(deps, { ...base, id: 17 }, { jwt: 'jwt-ops' })).body.error, 'no_waybill', 'no waybill was made — the pickup itself again');
  assertEquals((await call(deps, { ...base, id: 99 }, { jwt: 'jwt-ops' })).res.status, 404);
  assertEquals(woo.calls.length, 0, 'nothing asked of Bosta yet');
  const { res, body } = await call(deps, base, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals([body.result, body.pickup, body.date, body.slot, body.made], ['ok', 'PK9', '2026-10-27', '13:00 to 16:00', 1]);
  assertEquals(woo.calls.map((c) => c.method + ' ' + c.path), ['POST /api/v0/pickups'], 'the courier only — no waybill made');
  assertEquals(woo.calls[0].headers.authorization, AGAIN_KEY);
  assertEquals(woo.calls[0].body, { scheduledDate: '2026-10-27', scheduledTimeSlot: '13:00 to 16:00', businessLocationId: 'MEDO', packageType: 'Normal', hasBigItems: false, hasFragileItems: true });
  const row = db.row('bosta_pickups', 15);
  assertEquals([row.state, row.pickup_id, row.scheduled_date, row.slot, row.error], ['sent', 'PK9', '2026-10-27', '13:00 to 16:00', null]);
  assertEquals(row.deliveries, againRow.deliveries, 'the waybills as they were');
  const w = db.writes('bosta_pickups').at(-1);
  assert(w.filters.some((f: any) => f[0] === 'is' && f[1] === 'pickup_id' && f[2] === null), 'written only while the row has no pickup');
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.action, log.result, log.detail], ['bosta_pickup_again', 'ok', { pickup: 15, state: 'sent', made: 1 }]);
  assertEquals((await call(deps, base, { jwt: 'jwt-ops' })).body.error, 'already', 'asked once');
  assertEquals(woo.calls.length, 1);
  assertEquals(woo.calls.some((c) => c.path.includes('wc/v3') || c.path.includes('deliveries')), false, 'the site never written, no waybill made');
});

Deno.test('bosta_pickup_again: Bosta says no again → the row stays failed with its words (the day it had); the key refused → bad_key', async () => {
  const day = 'You can schedule only one pickup per district per day. Please select a different district or date.';
  const routes: any = { 'POST /api/v0/pickups': { status: 400, body: { success: false, message: day } } };
  const { db, deps } = setup({ seed: { bosta_pickups: [againRow] }, routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: AGAIN_KEY }) : null) } });
  const { res, body } = await call(deps, { action: 'bosta_pickup_again', id: 15, date: '2026-10-28', slot: '10:00 to 13:00' }, { jwt: 'jwt-ops' });
  assertEquals(res.status, 200);
  assertEquals([body.result, body.error, body.step, body.message], ['failed', 'refused', 'pickup', day]);
  const row = db.row('bosta_pickups', 15);
  assertEquals([row.state, row.pickup_id, row.scheduled_date], ['failed', null, '2026-10-26'], 'the day it had');
  assertEquals(row.error, 'pickup: ' + day.slice(0, 150));
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.action, log.result, log.detail.reason], ['bosta_pickup_again', 'error', 'pickup']);
  // the key refused
  const k = setup({ seed: { bosta_pickups: [againRow] }, routes: { 'POST /api/v0/pickups': { status: 401, body: { message: 'Unauthorized' } } }, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: AGAIN_KEY }) : null) } });
  const r2 = await call(k.deps, { action: 'bosta_pickup_again', id: 15, date: '2026-10-28', slot: '10:00 to 13:00' }, { jwt: 'jwt-ops' });
  assertEquals([r2.res.status, r2.body.error], [409, 'bad_key']);
  assertEquals(k.db.row('bosta_pickups', 15).state, 'failed');
  // no key at all
  const n = setup({ seed: { bosta_pickups: [againRow] } });
  assertEquals((await call(n.deps, { action: 'bosta_pickup_again', id: 15, date: '2026-10-28', slot: '10:00 to 13:00' }, { jwt: 'jwt-ops' })).body.error, 'no_key');
});

// decision 15 (Safwat 24 Dec — live pickup 15: Antikiano's piece was asked from «Medo crafts»' location, his own is 200 km away): a maker's
// pickup from a location another maker has on his page and he has not is refused before any waybill (409 other_maker, that maker's
// name) unless the person said the pieces are there (other_ok); his own location and one nobody has pass; the courier asked again for
// such a pickup is refused the same way
const OTHER_V1 = '00000000-0000-4000-8000-0000000000a1'; const OTHER_V2 = '00000000-0000-4000-8000-0000000000a2';
const otherSeed = () => ({ vendors: [{ id: OTHER_V1, name: 'Antikiano', aliases: [], status: 'active' }, { id: OTHER_V2, name: 'Medo .crafts', aliases: [], status: 'active' }],
  vendor_addresses: [{ id: 'va-medo', vendor_id: OTHER_V2, name: 'Medo crafts', bosta_id: 'MEDO' }, { id: 'va-anti', vendor_id: OTHER_V1, name: 'انتيكانوا', bosta_id: 'ANTI' }] });
Deno.test('bosta_pickup (decision 15): another maker\'s location → 409 other_maker with his name before any waybill; other_ok → made; his own and nobody\'s pass', async () => {
  const locs = { data: { list: [{ _id: 'WH1', locationName: 'مكتب فيصل', isDefault: true, address: { city: { name: 'Giza' }, district: { _id: 'dst1', name: 'Faisal' }, firstLine: 'فيصل' } },
    { _id: 'MEDO', locationName: 'Medo crafts', address: { city: { name: 'Damietta' }, firstLine: 'رأس البر' } }, { _id: 'ANTI', locationName: 'انتيكانوا', address: { city: { name: 'Giza' }, firstLine: 'العمرانية' } },
    { _id: 'ZAAN', locationName: 'Zaan', address: { city: { name: 'Cairo' }, firstLine: 'النزهة' } }] } };
  const routes: any = { 'GET /api/v2/pickup-locations': { status: 200, body: locs }, 'POST /api/v2/deliveries/bulk': { status: 200, body: { data: ['dL1'] } },
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } }, 'POST /api/v0/pickups': { status: 200, body: { success: true, message: { _id: 'PK1' } } } };
  const { db, woo, deps } = setup({ seed: otherSeed(), routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: AGAIN_KEY }) : null) } });
  const input = { action: 'bosta_pickup', vendor_id: OTHER_V1, location: 'MEDO', date: '2026-10-26', slot: '10:00 to 13:00', receiver: 'محمد هشام', phone: '01100000189', warehouse: [{ note: '184430', parcels: 1 }] };
  const { res, body } = await call(deps, input, { jwt: 'jwt-ops' });
  assertEquals([res.status, body], [409, { error: 'other_maker', owner: 'Medo .crafts', field: 'location' }]);
  assertEquals(woo.calls.some((c) => c.path.includes('deliveries') || c.path.includes('pickups')), false, 'no waybill, no courier');
  assertEquals(db.rows('bosta_pickups').length, 0, 'no pickup row');
  // the person said the pieces are there
  const ok = await call(deps, { ...input, other_ok: true }, { jwt: 'jwt-ops' });
  assertEquals([ok.res.status, ok.body.result, ok.body.pickup], [200, 'ok', 'PK1']);
  assertEquals(woo.calls.filter((c) => c.path === '/api/v0/pickups').map((c) => c.body.businessLocationId), ['MEDO']);
  assertEquals(db.rows('bosta_pickups').at(-1).location_id, 'MEDO');
  // his own location, and one no maker has on his page
  for (const location of ['ANTI', 'ZAAN']) assertEquals((await call(deps, { ...input, location }, { jwt: 'jwt-ops' })).body.result, 'ok', location);
  // no maker on the pickup (a pickup asked without one) — nothing to compare
  assertEquals((await call(deps, { ...input, vendor_id: null }, { jwt: 'jwt-ops' })).body.result, 'ok');
});

Deno.test('bosta_pickup_again (decision 15): the stuck pickup made from another maker\'s location → 409 other_maker before Bosta; other_ok → the courier asked', async () => {
  const row = { ...againRow, id: 21, vendor_id: OTHER_V1, location_id: 'MEDO' };
  const routes: any = { 'POST /api/v0/pickups': { status: 200, body: { success: true, message: { _id: 'PK9' } } } };
  const { db, woo, deps } = setup({ seed: { ...otherSeed(), bosta_pickups: [row] }, routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: AGAIN_KEY }) : null) } });
  const base = { action: 'bosta_pickup_again', id: 21, date: '2026-10-27', slot: '13:00 to 16:00' };
  const { res, body } = await call(deps, base, { jwt: 'jwt-ops' });
  assertEquals([res.status, body], [409, { error: 'other_maker', owner: 'Medo .crafts' }]);
  assertEquals(woo.calls.length, 0, 'Bosta never asked');
  assertEquals(db.row('bosta_pickups', 21).state, 'failed');
  const ok = await call(deps, { ...base, other_ok: true }, { jwt: 'jwt-ops' });
  assertEquals([ok.res.status, ok.body.result, ok.body.pickup], [200, 'ok', 'PK9']);
  assertEquals(woo.calls.map((c) => c.body.businessLocationId), ['MEDO']);
  assertEquals(db.row('bosta_pickups', 21).state, 'sent');
});

Deno.test('bosta_pickup: a refused courier after the waybills logs its reason (pickup) — the programmer check words it apart', async () => {
  const locs = { data: { list: [{ _id: 'WH1', locationName: 'مكتب فيصل', isDefault: true, address: { city: { name: 'Giza' }, district: { _id: 'dst1', name: 'Faisal' }, firstLine: 'فيصل' } }, { _id: 'ZAAN', locationName: 'Zaan', address: { city: { name: 'Cairo' }, firstLine: 'النزهة' } }] } };
  const routes: any = { 'GET /api/v2/pickup-locations': { status: 200, body: locs }, 'POST /api/v2/deliveries/bulk': { status: 200, body: { data: ['dL1'] } },
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } }, 'POST /api/v0/pickups': { status: 400, body: { success: false, message: 'You can schedule only one pickup per district per day. Please select a different district or date.' } } };
  const { db, deps } = setup({ routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: AGAIN_KEY }) : null) } });
  const { body } = await call(deps, { action: 'bosta_pickup', location: 'ZAAN', date: '2026-10-26', slot: '10:00 to 13:00', receiver: 'محمد هشام', phone: '01100000189', warehouse: [{ note: '1001', parcels: 1 }] }, { jwt: 'jwt-ops' });
  assertEquals([body.result, body.step, body.deliveries[0].delivery], ['partial', 'pickup', 'dL1']);
  const log = db.rows('woo_sync_log').at(-1);
  assertEquals([log.action, log.result, log.detail.step, log.detail.reason], ['bosta_pickup', 'error', 'pickup', 'pickup']);
  assertEquals(db.rows('bosta_pickups').at(-1).state, 'failed');
});

// the order's address (the owner 19 Nov — «تعديل العنوان و خليه يسمع ف بوسطة و ف الويبسايت»): Bosta's areas list; the address checked
// against it, kept here, written on the site for an order of one maker only (0079), and sent to the order's Bosta delivery
Deno.test('order_address: the areas from Bosta, the address here + on the site (one maker only) + on the Bosta delivery; several makers → the site untouched', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const zoning = { data: [
    { cityCode: 'EG-01', cityName: 'Cairo', cityOtherName: 'القاهرة', dropOffAvailability: true, districts: [
      { districtId: 'dNasr', districtName: 'Nasr City', districtOtherName: 'مدينة نصر', zoneName: 'East', zoneOtherName: 'شرق', dropOffAvailability: true },
      { districtId: 'dOff', districtName: 'Closed', districtOtherName: 'مقفولة', zoneName: 'X', zoneOtherName: 'اكس', dropOffAvailability: false }] },
    { cityCode: 'EG-99', cityName: 'Nowhere', cityOtherName: 'مفيش', dropOffAvailability: false, districts: [{ districtId: 'dz', districtName: 'z', districtOtherName: 'ز', dropOffAvailability: true }] }] };
  const raw = { billing: { first_name: 'منى', last_name: 'عادل', address_1: 'العنوان القديم في الجيزة', state: 'EG-25' }, meta_data: [{ key: '_billing_area', value: 'old-area' }] };
  const orders = [
    { id: 601, number: '601', status: 'جاري التنفيذ', customer_name: 'منى عادل', customer_phone: '01001234567', customer_state: 'EG-25', customer_address: 'العنوان القديم في الجيزة', payment_method: 'cod', total: 1200, deposit: 200, bosta_delivery: 'dlv601', deleted_at: null, placed_at: '2026-11-18T10:00:00Z', raw },
    { id: 602, number: '602', status: 'جاري التنفيذ', customer_name: 'سارة', customer_phone: '01001234568', customer_state: 'EG-25', customer_address: 'عنوان قديم تاني هنا', payment_method: 'cod', total: 300, deposit: 0, bosta_delivery: null, deleted_at: null, placed_at: '2026-11-18T10:00:00Z', raw: {} },
  ];
  const routes: any = {
    'GET /api/v2/cities/getAllDistricts': { status: 200, body: zoning },
    'PUT /api/v2/deliveries/business/dlv601': { status: 200, body: { success: true } },
    'PUT wc/v3/orders/601': (c: any) => ({ body: { id: 601, billing: c.body.billing } }),
  };
  const { db, woo, deps } = setup({ seed: { orders, order_items: [{ order_id: 601, name: 'Lamp', qty: 1, total: 1000, removed: false }], sub_orders: [{ id: 9, order_id: 602, woo_order_id: 6021 }] }, routes, env: PUSH_ON,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  // the list: only what Bosta delivers to
  const z = await call(deps, { action: 'bosta_zones' }, { jwt: 'jwt-ops' });
  assertEquals(z.body.zones, [{ code: 'EG-01', name: 'القاهرة', en: 'Cairo', areas: [{ id: 'dNasr', name: 'شرق - مدينة نصر' }] }]);
  const a = { action: 'order_address', order_id: 601, address: '15 شارع عباس العقاد الدور 3', state: 'EG-01', district: 'dNasr' };
  assertEquals((await call(deps, a)).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, a, { jwt: 'jwt-pview' })).res.status, 401, 'orders.edit F');
  assertEquals((await call(deps, { ...a, district: 'dOff' }, { jwt: 'jwt-ops' })).body, { error: 'bad_request', field: 'district' }, 'an area Bosta does not deliver to');
  assertEquals((await call(deps, { ...a, address: 'قصير' }, { jwt: 'jwt-ops' })).body, { error: 'bad_request', field: 'address' });
  const { body } = await call(deps, a, { jwt: 'jwt-ops' });
  assertEquals([body.result, body.site, body.bosta], ['ok', 'ok', 'ok']);
  const row = db.row('orders', 601);
  assertEquals([row.customer_address, row.customer_state, row.customer_city, row.bosta_district, !!row.address_set_at], ['15 شارع عباس العقاد الدور 3', 'EG-01', 'شرق - مدينة نصر', 'dNasr', true]);
  const put = woo.calls.filter((c) => c.path === 'wc/v3/orders/601')[0];
  assertEquals(put.body, { billing: { address_1: '15 شارع عباس العقاد الدور 3', address_2: '', state: 'EG-01', city: 'شرق - مدينة نصر' }, shipping: { address_1: '15 شارع عباس العقاد الدور 3', address_2: '', state: 'EG-01', city: 'شرق - مدينة نصر' }, meta_data: [{ key: '_billing_area', value: 'dNasr' }] });
  const edit = woo.calls.filter((c) => c.path === '/api/v2/deliveries/business/dlv601')[0];
  assertEquals(edit.body.dropOffAddress, { firstLine: '15 شارع عباس العقاد الدور 3', secondLine: '', city: 'Cairo', districtId: 'dNasr' }, 'the new address on Bosta, not the site copy');
  // an order of several makers: here only (no delivery yet) — the site is never written
  const two = await call(deps, { ...a, order_id: 602 }, { jwt: 'jwt-ops' });
  assertEquals([two.body.site, two.body.bosta], ['multi', 'none']);
  assertEquals(woo.calls.some((c) => c.path === 'wc/v3/orders/602'), false);
  assertEquals(db.row('orders', 602).bosta_district, 'dNasr');
});

Deno.test('the meeting of 23 Nov [#19]: internalRequest = Dokan keeps withdraw_create\'s fixed note (the maker\'s own requests are not)', () => {
  assertEquals(internalRequest({ id: 1, note: 'تسوية من سيستم إبتكر' }), true);
  assertEquals(internalRequest({ id: 2, note: ' تسوية من سيستم إبتكر ' }), true);
  assertEquals(internalRequest({ id: 3, note: 'محتاج الفلوس' }), false);
  assertEquals(internalRequest({ id: 4 }), false);
  assertEquals(internalRequest(null as any), false);
});

// ---------------------------------------------------------------- legacy_report (the meeting of 23 Nov phase 9 — the dry run)

Deno.test('legacy_report (meeting 23 Nov phase 9): read only — the site\'s totals by status and month, the statuses without a status_map row, the system\'s orders that differ from the site, November\'s numbers and statuses, Dokan\'s totals; no write, no customer data; the sync secret or the admin', async () => {
  const seed = { orders: [
    { id: 1001, number: '1001', customer_name: 'عميل سري', customer_phone: PHONE, status: 'مكتمل', woo_status: 'completed', placed_at: '2026-10-20T10:00:00Z', woo_updated_at: '2026-10-20T11:00:00Z' },
    { id: 1002, number: '1002', customer_name: 'عميل تاني', status: 'جاري التنفيذ', woo_status: 'processing', placed_at: '2026-10-21T10:00:00Z', woo_updated_at: '2026-10-21T11:00:00Z' }] };
  const routes: Record<string, any> = {
    'GET wc/v3/reports/orders/totals': { body: [{ slug: 'completed', name: 'Completed', total: 900 }, { slug: 'processing', name: 'Processing', total: 40 }, { slug: 'wc-custom-x', name: 'Custom', total: 3 }, { slug: 'refunded', name: 'Refunded', total: 0 }] },
    'GET wc/v3/orders': (c: any) => c.query.include ? { body: [{ id: 1001, status: 'completed' }, { id: 1002, status: 'cancelled' }] }
      : c.query.after === '2026-11-01T00:00:00' && c.query._fields?.includes('number') ? page([{ id: 2001, number: '2001', status: 'processing', date_created: '2026-11-03T10:00:00', parent_id: 0 }, { id: 2002, number: '2002', status: 'processing', date_created: '2026-11-03T10:00:00', parent_id: 2001 }])
      : c.query.orderby === 'date' ? { body: [{ id: 5, date_created: '2026-09-01T10:00:00' }], headers: { 'X-WP-Total': '943' } }
      : { body: [{ id: 1 }], headers: { 'X-WP-Total': c.query.after?.startsWith('2026-10') ? '500' : '10' } },
    'GET dokan/v1/withdraw': { body: [{ id: 1 }], headers: { 'X-WP-Total': '240' } },
    'GET dokan/v1/stores': { body: [{ id: 44 }], headers: { 'X-WP-Total': '50' } },
  };
  const { woo, db, deps } = setup({ seed, routes, env: { WOO_WP_USER: 'admin', WOO_WP_APP_PASSWORD: 'abcd efgh' } });
  const before = db.calls.length;
  const { res, body } = await call(deps, { action: 'legacy_report' });
  assertEquals(res.status, 200);
  assertEquals([body.read_only, body.site_orders, body.first_day], [true, 943, '2026-09-01']);
  assertEquals(body.months.map((m: any) => m.month), ['2026-09', '2026-10']); // up to this month (NOW)
  assertEquals(body.months[1].orders, 500);
  assertEquals(body.unmapped.map((u: any) => u.slug), ['custom-x']); // refunded has none on the site; completed / processing are mapped
  assertEquals(body.differences, [{ id: 1002, system: 'جاري التنفيذ', site: 'cancelled', site_as: 'ملغي' }]);
  assertEquals(body.november, [{ id: 2001, number: '2001', status: 'processing', day: '2026-11-03' }]); // the sub-order left out
  assertEquals(body.dokan, { withdraw_site: 240, withdraw_ours: 0, stores_site: 50, stores_ours: 2 });
  // nothing written anywhere, only GETs on the site, no customer's name or phone
  assertEquals(db.calls.slice(before).filter((c: any) => !['select', 'rpc'].includes(c.op)).map((c: any) => c.op), []);
  assert(woo.calls.every((c: any) => c.method === 'GET'));
  assertFalse(JSON.stringify(body).includes('عميل') || JSON.stringify(body).includes(PHONE));
  // ops may not; the admin may
  assertEquals((await call(deps, { action: 'legacy_report', months: false }, { jwt: 'jwt-ops' })).res.status, 401);
  assertEquals((await call(deps, { action: 'legacy_report', months: false }, { jwt: 'jwt-admin' })).res.status, 200);
});

// ---------------------------------------------------------------- legacy_import (the meeting of 23 Nov phase 9 — the import)

Deno.test('legacy_import (meeting 23 Nov phase 9): the site\'s orders before START_DATE by id, through the sync\'s writers — parents, lines, sub-orders; an order of the sync\'s side skipped; no stock reserved even with firstWarehouse on; the state keeps the next page; dry writes nothing; the admin or the sync secret', async () => {
  const OLD = { date_created_gmt: '2026-03-02T10:00:00', date_modified_gmt: '2026-03-05T10:00:00', date_created: '2026-03-02T12:00:00' };
  const old = wooOrder({ id: 501, number: '501', ...OLD });
  const oldDone = wooOrder({ id: 502, number: '502', status: 'completed', ...OLD, line_items: [{ id: 21, product_id: 501, name: 'x', sku: 'CUP-1', quantity: 1, total: '10', meta_data: [] }] });
  const oldSub = wooSub(503, 501, 44, { date_created_gmt: '2026-03-02T10:00:05' });
  const newer = wooOrder({ id: 1009, number: '1009' }); // 2026-10-20 — the sync's, never the import's
  const seed = {
    settings: [{ section: 'inventory', data: { firstWarehouse: true } }],
    inv_lots: [{ id: 'lt1', sku: 'CUP-1', name: 'cup', reason: 'متاح للبيع', status: 'متاح', closed_at: null }],
    inv_moves: [{ id: 'm1', lot_id: 'lt1', type: 'in', qty: 5 }],
  };
  const { db, woo, deps } = setup({ seed, routes: { 'GET wc/v3/orders': page([old, oldDone, oldSub, newer]) } });
  // dry: counted, nothing written
  const dry = await call(deps, { action: 'legacy_import', dry: true });
  assertEquals(dry.res.status, 200);
  assertEquals([dry.body.dry, dry.body.run.parents, dry.body.run.sub_orders, dry.body.run.open, dry.body.run.exists], [true, 3, 1, 2, 0]);
  assertEquals(dry.body.run.by_status, { processing: 2, completed: 1 });
  assertEquals(dry.body.run.by_month, { '2026-03': 2, '2026-10': 1 });
  assertEquals(db.rows('orders').length, 0);
  assert(!db.rows('sync_state').some((r: any) => r.key === 'legacy_import'));
  assertEquals(woo.calls[0].query, { before: '2026-08-14T00:00:00', dates_are_gmt: 'true', orderby: 'id', order: 'asc', status: 'any', per_page: '100', page: '1' });
  // the import
  const { res, body } = await call(deps, { action: 'legacy_import' });
  assertEquals(res.status, 200);
  assertEquals([body.run.written, body.run.subs_written, body.run.skipped, body.run.failed, body.done], [2, 1, 1, 0, true]);
  assertEquals(db.rows('orders').map((o: any) => o.id).sort(), [501, 502]);
  assertEquals(db.row('orders', 502).status, 'مكتمل');
  assertEquals(db.row('sub_orders', 503, 'woo_order_id').order_id, 501);
  assert(db.rows('order_items').some((i: any) => i.id === 21));
  // no side effect: no reservation, no line pulled, no bell row
  assertEquals(db.rows('inv_moves').length, 1);
  assert(db.rows('order_items').every((i: any) => !i.pulled));
  assertEquals(db.rows('alerts').length, 0);
  const st = db.row('sync_state', 'legacy_import', 'key').value;
  assertEquals([st.done, st.totals.written], [true, 2]);
  assertFalse(JSON.stringify(body).includes(PHONE) || JSON.stringify(body).includes('سلوى'));
  // a run again (restart): the same rows, no duplicate
  await call(deps, { action: 'legacy_import', restart: true });
  assertEquals(db.rows('orders').length, 2);
  // ops may not; the admin may
  assertEquals((await call(deps, { action: 'legacy_import', dry: true }, { jwt: 'jwt-ops' })).res.status, 401);
  assertEquals((await call(deps, { action: 'legacy_import', dry: true }, { jwt: 'jwt-admin' })).res.status, 200);
});

// Safwat 2 Dec («تحصيل بوسطة ماتحدثش» on 9 old orders, all delivered or back on Bosta): a finished shipment can't be edited — bosta_cod
// leaves it (no PUT), clears its marks and counts it apart; an open one beside it still gets its edit
Deno.test('bosta_cod: a shipment Bosta finished (Delivered) is left with its marks cleared and no call; the open one is edited', async () => {
  const KEY = 'bk_' + 'd'.repeat(30);
  const { db, woo, deps } = setup({ seed: { orders: [bostaOrder(621, { bosta_state: 'Delivered', bosta_cod_error: 'cod can\'t be updated' }), bostaOrder(622, { bosta_state: 'Pickup requested' })],
    order_items: [{ order_id: 622, name: 'Lamp', qty: 1, total: 1200, removed: false }], woo_states: [{ code: 'EG-25', name: 'Giza' }] },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) },
    routes: { 'PUT /api/v2/deliveries/business/d622': { status: 200, body: { success: true } } } });
  const { res, body } = await call(deps, { action: 'bosta_cod' });
  assertEquals(res.status, 200);
  assertEquals([body.result, body.counts, body.done], ['ok', { updated: 1, refused: 0, kept: 0 }, 1]);
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').map((c) => c.path), ['/api/v2/deliveries/business/d622'], 'no edit sent for the delivered one');
  assertEquals([db.row('orders', 621).bosta_cod_due, db.row('orders', 621).bosta_cod_error], [false, null]);
  assertEquals(db.row('orders', 621).bosta_cod, 1200, 'its cash on our side is left as it was');
});

Deno.test('bosta_probe (shipping plan task 1): shapes only — no name / phone / address back; the admin or the sync secret, never a member', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const one = { success: true, data: { _id: 'd1', trackingNumber: 7011, receiver: { fullName: 'سارة علي', phone: '01001234567' }, dropOffAddress: { firstLine: '12 شارع الهرم' }, state: { code: 45, value: 'Delivered' }, cod: 850, shipmentFees: 62.5,
    // decision 40: the values the tracking table reads — and a courier and a free reason the facts must leave out
    type: { code: 10, value: 'Send' }, specs: { packageType: 'Parcel', size: 'SMALL', weight: 1, packageDetails: { itemsCount: 2, description: 'كرسي' } },
    attemptsCount: 1, deliveryAttemptsLength: 1, numberOfAttempts: 3, star: { name: 'مندوب بوسطة', phone: '01112223334' },
    attempts: [{ type: 'DELIVERY', state: 2, attemptDate: '2026-12-21T10:00:00.000Z', star: { name: 'مندوب بوسطة', phone: '01112223334' }, exception: { code: 1, reason: 'العميل قال تعالى بكرة' } }],
    sla: { orderSla: { orderSlaTimestamp: '2026-12-24T21:59:59.999Z', isExceededOrderSla: false }, e2eSla: { e2eSlaTimestamp: '2026-12-26T21:59:59.999Z', isExceededE2ESla: false } },
    createdAt: '2026-12-20T09:55:12.000Z', updatedAt: '2026-12-22T18:59:00.000Z', flexShippingInfo: { amountToBeCollected: 150, isAmountCollected: false, status: 'NOT_DUE', isOrderEligible: true } } };
  const routes = { 'GET /api/v2/deliveries/business/d1': { status: 200, body: one }, 'GET /api/v2/deliveries/business/7011': { status: 200, body: one },
    'POST /api/v2/deliveries/search': { status: 200, body: { data: { deliveries: [one.data] } } } };
  const { deps } = setup({ seed: { orders: [{ id: 801, number: '801', placed_at: '2026-10-24T10:00:00Z', bosta_delivery: 'd1', bosta_tracking: '7011', bosta_state: 'Pickup requested', deleted_at: null }] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  assertEquals((await call(deps, { action: 'bosta_probe' }, { jwt: 'jwt-ops' })).res.status, 401, 'a member who is not the admin');
  const r = await call(deps, { action: 'bosta_probe' });
  assertEquals(r.res.status, 200);
  const d = r.body.deliveries[0];
  assertEquals([d.order, d.state_here, d.by_delivery.status, d.by_delivery.shape.data.state, d.by_delivery.shape.data.cod, d.by_delivery.shape.data.shipmentFees], [801, 'Pickup requested', 200, { code: 45, value: 'Delivered' }, 850, 62.5]);
  const f = d.by_delivery.facts;
  assertEquals([f.type.value, f.size, f.package, f.items, f.attempts, f.allowed, f.order_sla, f.e2e_sla, f.created, f.updated, f.cod, f.flex.amount, f.tries[0].code],
    ['Send', 'SMALL', 'Parcel', 2, 1, 3, '2026-12-24T21:59:59.999Z', '2026-12-26T21:59:59.999Z', '2026-12-20T09:55:12.000Z', '2026-12-22T18:59:00.000Z', 850, 150, 1]);
  assertEquals(d.search.facts, undefined, 'the facts are read from a GET only');
  const text = JSON.stringify(r.body);
  for (const x of ['سارة', '01001234567', 'الهرم', '01112223334', 'تعالى بكرة', 'كرسي']) assertEquals(text.includes(x), false, x);
  assertEquals((await call(deps, { action: 'bosta_probe' }, { jwt: 'jwt-admin' })).res.status, 200);
});

Deno.test('bosta_track (shipping plan task 1): the open Bosta rows move on from Bosta\'s own words; finished stays finished; unknown words kept and named', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const rows = [
    { order_id: 901, company: 'bosta', delivery_id: 'dA', tracking: '7001', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null },
    { order_id: 902, company: 'bosta', delivery_id: 'dB', tracking: '7002', stage: 'transit', carrier_state: 'Received at warehouse', finished_at: null, checked_at: null },
    { order_id: 903, company: 'bosta', delivery_id: 'dC', tracking: '7003', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null },
    { order_id: 904, company: 'bosta', delivery_id: null, tracking: '7004', stage: 'label', carrier_state: null, finished_at: null, checked_at: null },
    { order_id: 905, company: 'bosta', delivery_id: 'dE', tracking: '7005', stage: 'delivered', carrier_state: 'Delivered', finished_at: '2026-10-20T10:00:00Z', checked_at: null },
  ];
  const answer = { data: [{ _id: 'dA', trackingNumber: 7001, state: { value: 'Out for delivery' } }, { _id: 'dB', trackingNumber: 7002, state: { value: 'Delivered' } }, { _id: 'dC', trackingNumber: 7003, state: { value: 'Something new' } }] };
  const { db, woo, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: [] }, routes: { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: answer } },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  assertEquals((await call(deps, { action: 'bosta_track' }, { jwt: 'jwt-ops' })).res.status, 401);
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals([r.body.result, r.body.counts.read, r.body.counts.moved, r.body.counts.finished, r.body.counts.no_delivery, r.body.unknown], ['ok', 3, 3, 1, 1, ['Something new']]);
  const t = db.rows('order_tracking');
  const by = (id: number) => t.find((x) => x.order_id === id);
  assertEquals([by(901).stage, by(901).carrier_state, by(901).finished_at], ['out', 'Out for delivery', null]);
  assertEquals([by(902).stage, typeof by(902).finished_at], ['delivered', 'string']);
  assertEquals([by(903).stage, by(903).carrier_state], ['waiting', 'Something new'], 'an unknown word keeps the last stage');
  assertEquals(by(905).finished_at, '2026-10-20T10:00:00Z');
  assertEquals(db.rows('order_tracking_events').map((e) => [e.order_id, e.stage, e.source]), [[901, 'out', 'pull'], [902, 'delivered', 'pull'], [903, 'waiting', 'pull']]);
});

// decision 40 (Safwat 22 Dec — the tracking table like Bosta's): the pull reads each open Bosta shipment's own info — size, attempts,
// promised days, cash, its times — into 0286's columns: the stalest first, a fresh one left, one finished in the last day after its info
// read again, a maker's part and an old finished one never; nothing about a person stored; a 429 ends the reads (the next pull goes on)
Deno.test('bosta_track (decision 40): the carrier\'s info — size, attempts, promised days, cash, times — on the open shipments; fresh left; a 429 stops', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const ago = (min: number) => new Date(Date.parse(NOW) - min * 60000).toISOString();
  const rows = [
    { order_id: 961, company: 'bosta', delivery_id: 'dI1', tracking: '7961', stage: 'transit', carrier_state: 'Received at warehouse', finished_at: null, checked_at: null, info_at: null },
    { order_id: 962, company: 'bosta', delivery_id: 'dI2', tracking: '7962', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null, info_at: ago(5) },
    { order_id: 963, company: 'bosta', delivery_id: 'dI3', tracking: '7963', stage: 'delivered', carrier_state: 'Delivered', finished_at: ago(120), checked_at: null, info_at: ago(180) },
    { order_id: 964, company: 'bosta', delivery_id: 'dI4', tracking: '7964', stage: 'delivered', carrier_state: 'Delivered', finished_at: ago(3 * 1440), checked_at: null, info_at: ago(4 * 1440) },
    { order_id: 965, company: 'bosta', delivery_id: 'dI5', tracking: '7965', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null, info_at: null, vendor_id: '00000000-0000-4000-8000-000000000044', id: 99 },
  ];
  const one = (o: any) => ({ status: 200, body: { success: true, data: { receiver: { fullName: 'منى أحمد', phone: '01099998888' }, star: { name: 'كريم المندوب', phone: '01111111111' },
    dropOffAddress: { firstLine: '12 شارع النصر', city: { name: 'Cairo', nameAr: 'القاهرة' }, zone: { name: 'Nasr City', nameAr: 'مدينة نصر' } }, state: { code: 24, value: 'Received at warehouse' }, ...o } } });
  const routes: Record<string, any> = {
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } },
    // live's shape (22 Dec): packageType «Small», numberOfAttempts the count again (not the most), the latest day = the next working day after the scheduled one
    'GET /api/v2/deliveries/business/dI1': one({ type: { code: 10, value: 'Send' }, specs: { packageType: 'Small', weight: 1 }, packageHandlingOption: 'OPEN', attemptsCount: 1, numberOfAttempts: 1, cod: 2576,
      sla: { orderSla: { orderSlaTimestamp: '2026-10-27T21:59:59.999Z', isExceededOrderSla: false }, e2eSla: { e2eSlaTimestamp: '2026-11-03T21:59:59.999Z', isExceededE2ESla: false } },
      scheduledAt: '2026-10-27T21:59:59.999Z', nextWorkingDayAfterScheduledAt: '2026-10-29T21:59:59.999Z', createdAt: '2026-10-23T09:55:12.000Z', updatedAt: '2026-10-25T11:40:00.000Z' }),
    'GET /api/v2/deliveries/business/dI3': one({ specs: { packageType: 'Light Bulky' }, deliveryAttemptsLength: 2, cod: 0, state: { value: 'Delivered' }, createdAt: '2026-10-20T08:00:00.000Z', updatedAt: '2026-10-25T10:00:00.000Z' }),
  };
  const { db, woo, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), tracking_bosta_due: () => [] } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals(r.res.status, 200);
  assertEquals([r.body.info.result, r.body.info.counts.due, r.body.info.counts.written], ['ok', 2, 2]);
  const gets = woo.calls.filter((c: any) => c.method === 'GET' && /deliveries\/business\/dI/.test(c.path)).map((c: any) => c.path.split('/').pop());
  assertEquals(gets, ['dI1', 'dI3'], 'never read first, then the stalest; the fresh, the old finished and the maker\'s part are not asked');
  const by = (id: number) => db.rows('order_tracking').find((x: any) => x.order_id === id);
  const a = by(961);
  assertEquals([a.pkg_size, a.pkg_type, a.pkg_handling, a.pkg_weight, a.attempts, a.promise_at, a.promise_max_at, a.promise_late, a.carrier_cod, a.carrier_created_at, a.carrier_updated_at, a.area_city, a.area_zone, a.info_at],
    [null, 'Small', 'OPEN', 1, 1, '2026-10-27T21:59:59.999Z', '2026-10-29T21:59:59.999Z', false, 2576, '2026-10-23T09:55:12.000Z', '2026-10-25T11:40:00.000Z', 'القاهرة', 'مدينة نصر', NOW]);
  assertEquals('attempts_max' in a, false, 'numberOfAttempts is not the most — Bosta\'s table says «of 3»');
  assertEquals([by(963).pkg_size, by(963).pkg_type, by(963).pkg_handling, by(963).attempts, by(963).carrier_cod, by(963).promise_max_at], [null, 'Light Bulky', null, 2, 0, null]);
  assertEquals([by(962).info_at, by(962).attempts], [ago(5), null], 'read 5 minutes ago — left');
  assertEquals(by(965).info_at, null, 'a maker\'s part is no Bosta shipment of ours');
  const text = JSON.stringify(db.rows('order_tracking')) + JSON.stringify(db.rows('woo_sync_log'));
  for (const x of ['منى', '01099998888', 'كريم', '01111111111', 'النصر']) assertEquals(text.includes(x), false, x);
  // a 429: the run's reads end; the row asked waits for the next pull
  const t2 = setup({ seed: { order_tracking: [{ ...rows[0] }, { ...rows[2] }], order_tracking_events: [] },
    routes: { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } }, 'GET /api/v2/deliveries/business/dI1': { status: 429, body: { message: 'Too many requests' } }, 'GET /api/v2/deliveries/business/dI3': routes['GET /api/v2/deliveries/business/dI3'] },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), tracking_bosta_due: () => [] } });
  const r2 = await call(t2.deps, { action: 'bosta_track' });
  assertEquals([r2.body.info.result, r2.body.info.reason, r2.body.info.counts.written], ['ok', 'busy', 0]);
  assertEquals(t2.woo.calls.filter((c: any) => /deliveries\/business\/dI3/.test(c.path)).length, 0, 'nothing asked after the 429');
  assertEquals(t2.db.rows('order_tracking').map((x: any) => x.info_at), [null, ago(180)], 'both wait for the next pull');
});

// usage plan decision 20: a shipment Bosta's word did not move is not written (a checked_at alone was an «orders» signal to every open
// page), and the info the row already holds is not written again — a finished row is marked read once
Deno.test('bosta_track (usage plan decision 20): an unmoved shipment and the same info are not written; a moved one and new info are', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const ago = (min: number) => new Date(Date.parse(NOW) - min * 60000).toISOString();
  const held = { pkg_size: null, pkg_type: 'Small', pkg_handling: null, pkg_weight: 1, carrier_type: 'Send', attempts: 1, promise_at: '2026-10-27T21:59:59.999+00:00', promise_max_at: null, promise_late: false,
    carrier_cod: 2576, carrier_created_at: '2026-10-23T09:55:12+00:00', carrier_updated_at: '2026-10-25T11:40:00+00:00', area_city: 'القاهرة', area_zone: 'مدينة نصر' };
  const rows = [
    { order_id: 981, company: 'bosta', delivery_id: 'dK1', tracking: '7981', stage: 'transit', carrier_state: 'Received at warehouse', finished_at: null, checked_at: ago(30), info_at: ago(30), ...held },
    { order_id: 982, company: 'bosta', delivery_id: 'dK2', tracking: '7982', stage: 'transit', carrier_state: 'Received at warehouse', finished_at: null, checked_at: ago(30), info_at: ago(30), ...held },
  ];
  const one = (o: any) => ({ status: 200, body: { success: true, data: { type: { code: 10, value: 'Send' }, specs: { packageType: 'Small', weight: 1 }, attemptsCount: 1, cod: 2576,
    sla: { orderSla: { orderSlaTimestamp: '2026-10-27T21:59:59.999Z', isExceededOrderSla: false } }, createdAt: '2026-10-23T09:55:12.000Z', updatedAt: '2026-10-25T11:40:00.000Z',
    dropOffAddress: { city: { name: 'Cairo', nameAr: 'القاهرة' }, zone: { name: 'Nasr City', nameAr: 'مدينة نصر' } }, state: { code: 24, value: 'Received at warehouse' }, ...o } } });
  const routes: Record<string, any> = {
    // 981 still at the warehouse (same word), 982 out for delivery
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'dK1', trackingNumber: 7981, state: { value: 'Received at warehouse' } }, { _id: 'dK2', trackingNumber: 7982, state: { value: 'Out for delivery' } }] } },
    'GET /api/v2/deliveries/business/dK1': one({}),
    'GET /api/v2/deliveries/business/dK2': one({ attemptsCount: 2, updatedAt: '2026-10-25T12:00:00.000Z', state: { code: 41, value: 'Out for delivery' } }),
  };
  const { db, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), tracking_bosta_due: () => [] } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals([r.res.status, r.body.counts.read, r.body.counts.moved], [200, 2, 1]);
  assertEquals([r.body.info.counts.due, r.body.info.counts.read, r.body.info.counts.same, r.body.info.counts.written], [2, 2, 1, 1]);
  const ups = db.writes('order_tracking').filter((w: any) => w.op === 'update');
  assertEquals(ups.every((w: any) => w.filters.some((f: any) => f[0] === 'eq' && f[1] === 'order_id' && f[2] === 982)), true, 'only 982 is written: its stage moved and its info changed');
  const by = (id: number) => db.rows('order_tracking').find((x: any) => x.order_id === id);
  assertEquals([by(981).checked_at, by(981).info_at, by(981).stage], [ago(30), ago(30), 'transit'], 'the unmoved one is left as it was');
  assertEquals([by(982).stage, by(982).attempts, by(982).info_at], ['out', 2, NOW]);
  // a finished one whose info is older than its finish: read once and marked, even with the same info
  const t2 = setup({ seed: { order_tracking: [{ ...rows[0], order_id: 983, delivery_id: 'dK3', tracking: '7983', stage: 'delivered', carrier_state: 'Delivered', finished_at: ago(60), info_at: ago(90) }], order_tracking_events: [] },
    routes: { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } }, 'GET /api/v2/deliveries/business/dK3': one({ state: { code: 45, value: 'Delivered' } }) },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), tracking_bosta_due: () => [] } });
  const r2 = await call(t2.deps, { action: 'bosta_track' });
  assertEquals([r2.body.info.counts.same, r2.body.info.counts.written, t2.db.rows('order_tracking')[0].info_at], [0, 1, NOW]);
});

// decision 42 (23 Dec — Bosta's own answer on live): «Picked up» (state 41, maskedState «Out for delivery») is the courier carrying the
// shipment to the customer → «out»; the 30-minute GET keeps the delivery's type, and a delivery Bosta turned into a return (Return to
// Origin) walks its words back as «returning». The GET restages the row it reads (one event), and the first time a Send's type is known
// its past «Picked up» steps read «out» — a return's stay as they were; «Picked up from business» stays «picked»
Deno.test('bosta_track (decision 42): «Picked up» is out for delivery; a return to origin is «returning»; the GET restages and fixes a Send\'s past steps', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const rows = [
    { order_id: 971, company: 'bosta', delivery_id: 'dJ1', tracking: '7971', stage: 'picked', carrier_state: 'Picked up', carrier_type: null, stage_at: '2026-10-21T10:00:00Z', finished_at: null, checked_at: null, info_at: null },
    { order_id: 972, company: 'bosta', delivery_id: 'dJ2', tracking: '7972', stage: 'picked', carrier_state: 'Picked up', carrier_type: null, stage_at: '2026-10-21T11:00:00Z', finished_at: null, checked_at: null, info_at: null },
    { order_id: 973, company: 'bosta', delivery_id: 'dJ3', tracking: '7973', stage: 'transit', carrier_state: 'Received at warehouse', carrier_type: 'Return to Origin', stage_at: '2026-10-22T08:00:00Z', finished_at: null, checked_at: null, info_at: null },
    // decision 36: «لسه مفيش بيك أب» reads «Pickup requested» too — the pickup run decides it, the GET never moves it to «waiting»
    { order_id: 974, company: 'bosta', delivery_id: 'dJ4', tracking: '7974', stage: 'label', carrier_state: 'Pickup requested', carrier_type: null, finished_at: null, checked_at: null, info_at: null },
  ];
  const events = [
    { order_id: 971, stage: 'picked', carrier_state: 'Picked up from business', source: 'hook', at: '2026-10-20T10:00:00Z' },
    { order_id: 971, stage: 'picked', carrier_state: 'Picked up', source: 'hook', at: '2026-10-21T10:00:00Z' },
    { order_id: 972, stage: 'picked', carrier_state: 'Picked up', source: 'hook', at: '2026-10-21T11:00:00Z' },
  ];
  const one = (o: any) => ({ status: 200, body: { success: true, data: { specs: { packageType: 'Small', weight: 1 }, attemptsCount: 3, ...o } } });
  const routes: Record<string, any> = {
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [
      { _id: 'dJ1', trackingNumber: 7971, state: { value: 'Picked up' } }, { _id: 'dJ2', trackingNumber: 7972, state: { value: 'Picked up' } }, { _id: 'dJ3', trackingNumber: 7973, state: { value: 'Received at warehouse' } },
      { _id: 'dJ4', trackingNumber: 7974, state: { value: 'Pickup requested' } }] } },
    // live's own answers (23 Dec): 184267 a Send on its third try, 183825 a Return to Origin with the courier bringing it back
    'GET /api/v2/deliveries/business/dJ1': one({ type: { code: 10, value: 'Send' }, state: { code: 41, value: 'Picked up' }, maskedState: 'Out for delivery' }),
    'GET /api/v2/deliveries/business/dJ2': one({ type: { code: 20, value: 'Return to Origin' }, state: { code: 41, value: 'Picked up' }, maskedState: 'Out for delivery' }),
    'GET /api/v2/deliveries/business/dJ3': one({ type: { code: 20, value: 'Return to Origin' }, state: { code: 24, value: 'Received at warehouse' }, maskedState: 'in Transit' }),
    'GET /api/v2/deliveries/business/dJ4': one({ type: { code: 10, value: 'Send' }, state: { code: 10, value: 'Pickup requested' }, attemptsCount: 0 }),
  };
  const { db, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: events }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), tracking_bosta_due: () => [] } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals(r.res.status, 200);
  assertEquals([r.body.counts.read, r.body.counts.moved], [4, 0], 'the words did not change — the pull\'s step leaves them');
  assertEquals([r.body.info.counts.written, r.body.info.counts.restaged], [4, 3]);
  const by = (id: number) => db.rows('order_tracking').find((x: any) => x.order_id === id);
  // a restage names the stage the word was at all along: its time stays the word's own («واقفة» counts from it)
  assertEquals([by(971).stage, by(971).carrier_type, by(971).stage_at, by(971).finished_at], ['out', 'Send', '2026-10-21T10:00:00Z', null]);
  assertEquals([by(972).stage, by(972).carrier_type, by(972).stage_at], ['returning', 'Return to Origin', '2026-10-21T11:00:00Z']);
  assertEquals([by(973).stage, by(973).carrier_type, by(973).stage_at], ['returning', 'Return to Origin', '2026-10-22T08:00:00Z']);
  assertEquals([by(974).stage, by(974).carrier_type], ['label', 'Send'], 'decision 36 keeps its own choice');
  const ev = db.rows('order_tracking_events');
  // the step that began the stage takes the new name (no second step); a row with no such step gets one, now
  assertEquals(ev.filter((e: any) => e.source === 'pull').map((e: any) => [e.order_id, e.stage, e.carrier_state, e.at]), [[973, 'returning', 'Received at warehouse', NOW]]);
  assertEquals(ev.filter((e: any) => e.source === 'hook').map((e: any) => [e.order_id, e.carrier_state, e.stage]),
    [[971, 'Picked up from business', 'picked'], [971, 'Picked up', 'out'], [972, 'Picked up', 'returning']], 'the current step renamed; «Picked up from business» stays «picked»');
  // the next pull: nothing moves again; a return's next word stays «returning» and «Returned to business» ends it
  const r2 = await call(deps, { action: 'bosta_track' });
  assertEquals([r2.body.counts.moved, r2.body.info.counts.restaged ?? 0], [0, 0]);
  const t2 = setup({ seed: { order_tracking: [{ ...by(972), checked_at: null }], order_tracking_events: [] },
    routes: { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'dJ2', trackingNumber: 7972, state: { value: 'Received at warehouse' } }] } } },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), tracking_bosta_due: () => [] } });
  await call(t2.deps, { action: 'bosta_track' });
  assertEquals([t2.db.rows('order_tracking')[0].stage, t2.db.rows('order_tracking')[0].carrier_state], ['returning', 'Received at warehouse']);
  assertEquals(t2.db.rows('order_tracking_events').map((e: any) => e.stage), ['returning']);
});

// decision 42: the GET's stage move is on the row as it was read — Bosta's call (bosta-hook) finishing the shipment while Bosta answered
// the GET wins; the info is still written
Deno.test('bosta_track (decision 42): a row the hook moved while Bosta answered keeps the hook\'s stage — no restage, no event', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const rows = [{ order_id: 981, company: 'bosta', delivery_id: 'dK1', tracking: '7981', stage: 'picked', carrier_state: 'Picked up', carrier_type: null, finished_at: null, checked_at: null, info_at: null }];
  let dbRef: any = null;
  const routes: Record<string, any> = {
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'dK1', trackingNumber: 7981, state: { value: 'Picked up' } }] } },
    'GET /api/v2/deliveries/business/dK1': () => {
      dbRef.patch('order_tracking', 981, { stage: 'delivered', carrier_state: 'Delivered', finished_at: NOW }, 'order_id'); // the hook, meanwhile
      return { status: 200, body: { success: true, data: { type: { code: 10, value: 'Send' }, state: { code: 41, value: 'Picked up' }, specs: { packageType: 'Small' }, attemptsCount: 1 } } };
    },
  };
  const { db, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), tracking_bosta_due: () => [] } });
  dbRef = db;
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals([r.body.info.counts.written, r.body.info.counts.restaged], [1, 0]);
  const row = db.rows('order_tracking')[0];
  assertEquals([row.stage, row.carrier_state, row.finished_at, row.carrier_type], ['delivered', 'Delivered', NOW, 'Send']);
  assertEquals(db.rows('order_tracking_events').filter((e: any) => e.stage === 'out').length, 0);
});

Deno.test('bosta_track (shipping plan task 5): a delivered shipment\'s net from Bosta\'s own cod and shipmentFees; Bosta silent = waits; a refused key stops', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const recorded: any[] = [];
  const routes = {
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } },
    'GET /api/v2/deliveries/business/dM1': { status: 200, body: { success: true, data: { cod: 1550, shipmentFees: 122.5, state: { value: 'Delivered', code: 45 }, receiver: { phone: '01000000000' } } } },
    'GET /api/v2/deliveries/business/dM2': { status: 200, body: { success: true, data: { cod: 0, state: { value: 'Delivered' } } } },
    'GET /api/v2/deliveries/business/dM3': { status: 200, body: { success: true, data: { cod: 300, shipmentFees: 90, state: { value: 'Returned to business' } } } },
  };
  const { deps } = setup({ seed: { order_tracking: [], order_tracking_events: [] }, routes,
    rpc: {
      app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null),
      tracking_bosta_due: () => [{ order_id: 951, delivery_id: 'dM1' }, { order_id: 952, delivery_id: 'dM2' }, { order_id: 953, delivery_id: 'dM3' }, { order_id: 954, delivery_id: 'bad id!' }],
      tracking_bosta_money: (a: any) => { recorded.push(a); return { recorded: 1, move: 5, net: a.p_cod - a.p_fees }; },
    } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals(r.body.money.result, 'ok');
  assertEquals(r.body.money.counts, { due: 3, recorded: 2, waiting: 1, skipped: 0 }, 'no fees on Bosta = waits; a bad id is never asked');
  // 0279: a return = its fees only (cod 0 — the collection is never counted)
  assertEquals(recorded, [{ p_order: 951, p_cod: 1550, p_fees: 122.5 }, { p_order: 953, p_cod: 0, p_fees: 90 }]);
  assertEquals(JSON.stringify(r.body).includes('0100'), false, 'nothing about the customer comes back');
  // a refused key: the money run stops
  const r2 = await call(setup({ seed: { order_tracking: [], order_tracking_events: [] }, routes: { ...routes, 'GET /api/v2/deliveries/business/dM1': { status: 401, body: {} } },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), tracking_bosta_due: () => [{ order_id: 951, delivery_id: 'dM1' }], tracking_bosta_money: () => { throw new Error('never'); } } }).deps, { action: 'bosta_track' });
  assertEquals([r2.body.money.result, r2.body.money.reason], ['error', 'bad_key']);
});

// the shipping plan's decisions 29 and 30 (Safwat 15 Dec)
Deno.test('bosta_terminate (decisions 29 / 35): a person stops the shipments the courier has not taken; a taken one (or one on its trip back) is «picked», nothing sent; a 403 with a working key is that shipment\'s refusal; the cron never', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const rows = [
    { order_id: 961, company: 'bosta', delivery_id: 'dT1', tracking: '7961', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' },
    { order_id: 962, company: 'bosta', delivery_id: 'dT2', tracking: '7962', stage: 'transit', carrier_state: 'In transit', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' },
    // 183872 on live: cancelled in transit, its trip back «Route Assigned» → «مستني المندوب» before decision 35 — Bosta answered the stop 403
    { order_id: 964, company: 'bosta', delivery_id: 'dT4', tracking: '7964', stage: 'waiting', carrier_state: 'Route Assigned', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' },
    { order_id: 965, company: 'bosta', delivery_id: 'dT5', tracking: '7965', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' },
  ];
  const events = [{ order_id: 964, stage: 'transit', carrier_state: 'Received at warehouse', source: 'pull', at: '2026-10-24T16:34:00Z' }, { order_id: 964, stage: 'waiting', carrier_state: 'Route Assigned', source: 'pull', at: '2026-10-24T20:59:00Z' }];
  // the terminated delivery leaves Bosta's read and its own GET answers «Delivery not found» (live, 15–19 Dec)
  const routes = { 'DELETE /api/v2/deliveries/business/7961/terminate': { status: 200, body: { success: true, message: 'Delivery has been terminated successfully.' } },
    'DELETE /api/v2/deliveries/business/7965/terminate': { status: 403, body: { success: false, message: 'Access to the requested resource is forbidden', errorCode: 1008 } },
    'GET /api/v2/pickup-locations': { status: 200, body: { success: true, data: [] } },
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } },
    'GET /api/v2/deliveries/business/7961': { status: 400, body: { success: false, message: 'Delivery not found', errorCode: 1066 } } };
  const { db, woo, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: events }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  assertEquals((await call(deps, { action: 'bosta_terminate', ids: [961] })).res.status, 401, 'never by the sync secret');
  const r = await call(deps, { action: 'bosta_terminate', ids: [961, 962, 963, 964, 965] }, { jwt: 'jwt-ops' });
  assertEquals(r.res.status, 200);
  assertEquals(r.body.results.map((x: any) => [x.id, x.result]).sort(), [[961, 'stopped'], [962, 'picked'], [963, 'missing'], [964, 'picked'], [965, 'refused']]);
  assertEquals(woo.calls.filter((c) => c.method === 'DELETE').map((c) => c.path), ['/api/v2/deliveries/business/7961/terminate', '/api/v2/deliveries/business/7965/terminate'], 'the trip back never asked');
  const t = db.rows('order_tracking').find((x) => x.order_id === 961);
  assertEquals([t.stage, t.carrier_state, typeof t.finished_at], ['cancelled', 'Terminated', 'string'], 'Bosta\'s own GET: «Delivery not found» → «اتلغت»');
  assertEquals(db.rows('order_tracking').find((x) => x.order_id === 965).finished_at, null);
  const log = db.rows('woo_sync_log').filter((x) => x.action === 'bosta_terminate').at(-1);
  assertEquals([log.result, log.detail.reason, log.detail.refusals], ['ok', undefined, [{ id: 965, status: 403, code: '1008' }]], 'a 403 with a key that reads = that shipment, never «bad key»');
  assertEquals(JSON.stringify(log.detail).includes('forbidden'), false, 'Bosta\'s message never logged');
  // the same 403 while the key itself is refused too → the key (409 bad_key), nothing after it asked
  const bad = setup({ seed: { order_tracking: rows.slice(3), order_tracking_events: [] }, routes: { ...routes, 'GET /api/v2/pickup-locations': { status: 401, body: { success: false, errorCode: 1007 } } },
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const r2 = await call(bad.deps, { action: 'bosta_terminate', ids: [965] }, { jwt: 'jwt-ops' });
  assertEquals([r2.res.status, r2.body.error], [409, 'bad_key']);
});

// decision 35 (19 Dec): live had six cancelled orders' shipments stopped on Bosta on the first ask, then left «مستني المندوب» and asked again
// every 30 minutes for days — Bosta drops a terminated delivery from the plugin's read, and its own GET answers «Delivery not found»
Deno.test('bosta_track (decision 35): a delivery the read drops is asked by its own GET — «Delivery not found» → «اتلغت» finished; a state moves it; no answer leaves it; «Route Assigned» after the hub keeps «في الطريق»', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const rows = [
    { order_id: 981, company: 'bosta', delivery_id: 'dG1', tracking: '7981', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' },
    { order_id: 982, company: 'bosta', delivery_id: 'dG2', tracking: '7982', stage: 'transit', carrier_state: 'In transit', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' },
    { order_id: 983, company: 'bosta', delivery_id: 'dG3', tracking: '7983', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' },
    { order_id: 984, company: 'bosta', delivery_id: 'dG4', tracking: '7984', stage: 'transit', carrier_state: 'Received at warehouse', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' },
  ];
  const routes = {
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'dG4', trackingNumber: 7984, state: { value: 'Route Assigned' } }] } },
    'GET /api/v2/deliveries/business/7981': { status: 400, body: { success: false, message: 'Delivery not found', errorCode: 1066 } },
    'GET /api/v2/deliveries/business/7982': { status: 200, body: { success: true, data: { state: { code: 41, value: 'Out for delivery' }, receiver: { phone: '01001234567', fullName: 'سارة علي' } } } },
    'GET /api/v2/deliveries/business/7983': { status: 503, body: null },
  };
  const { db, woo, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals(r.res.status, 200);
  assertEquals([r.body.result, r.body.counts.read, r.body.counts.missing, r.body.counts.gone, r.body.counts.moved, r.body.counts.finished], ['ok', 3, 1, 1, 3, 1]);
  const by = (id: number) => db.rows('order_tracking').find((x) => x.order_id === id);
  assertEquals([by(981).stage, by(981).carrier_state, typeof by(981).finished_at], ['cancelled', 'Terminated', 'string']);
  assertEquals([by(982).stage, by(982).carrier_state], ['out', 'Out for delivery']);
  assertEquals([by(983).stage, by(983).finished_at], ['waiting', null], 'Bosta silent = left for the next pull');
  assertEquals([by(984).stage, by(984).carrier_state], ['transit', 'Route Assigned'], 'never back to «مستني المندوب»');
  assertEquals(db.rows('order_tracking_events').map((e) => [e.order_id, e.stage, e.carrier_state, e.source]).sort(), [[981, 'cancelled', 'Terminated', 'pull'], [982, 'out', 'Out for delivery', 'pull'], [984, 'transit', 'Route Assigned', 'pull']]);
  // decision 40: the info run reads every open shipment by its delivery id (dG…) after this — the dropped ones' own GET is by the number
  assertEquals(woo.calls.filter((c) => c.method === 'GET' && /^\/api\/v2\/deliveries\/business\/\d+$/.test(c.path)).map((c) => c.path).sort(), ['/api/v2/deliveries/business/7981', '/api/v2/deliveries/business/7982', '/api/v2/deliveries/business/7983'], 'only the dropped ones, by their tracking number');
  assertEquals(JSON.stringify(r.body).includes('0100') || JSON.stringify(db.rows('woo_sync_log')).includes('سارة'), false, 'nothing about the customer kept');
});

Deno.test('bosta_track (decision 35): the pull\'s stop — Bosta\'s «no» asked once and given up (one fault), no answer three runs then given up, a 403 while the read works is no bad key; never asked again', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const long = new Date(Date.parse(NOW) - 3600000).toISOString();
  const rows = [991, 992, 993].map((id) => ({ order_id: id, company: 'bosta', delivery_id: 'dK' + id, tracking: '7' + id, stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null, started_at: '2026-10-20T10:00:00Z' }));
  const orders = [991, 992, 993].map((id) => ({ id, number: String(id), customer_name: 'عميل', status: 'ملغي', placed_at: '2026-10-20T10:00:00Z', deleted_at: null, archived_at: null }));
  const routes = {
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: rows.map((r) => ({ _id: r.delivery_id, trackingNumber: Number(r.tracking), state: { value: 'Pickup requested' } })) } },
    'DELETE /api/v2/deliveries/business/7991/terminate': { status: 400, body: { success: false, message: 'Delivery can not be terminated', errorCode: 1234 } },
    'DELETE /api/v2/deliveries/business/7992/terminate': { status: 503, body: null },
    'DELETE /api/v2/deliveries/business/7993/terminate': { status: 403, body: { success: false, errorCode: 1008 } },
  };
  const { db, woo, deps } = setup({ seed: { orders, order_tracking: rows, order_tracking_events: [], order_events: [991, 992, 993].map((id) => ({ order_id: id, kind: 'status', new_value: 'ملغي', at: long })) }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const stops = () => woo.calls.filter((c) => c.method === 'DELETE').map((c) => c.path.split('/')[5]);
  const logs = () => db.rows('woo_sync_log').filter((x) => x.action === 'bosta_terminate');
  const r1 = await call(deps, { action: 'bosta_track' });
  assertEquals(r1.res.status, 200);
  assertEquals(stops(), ['7991', '7992', '7993']);
  assertEquals(woo.calls.some((c) => c.path === '/api/v2/pickup-locations'), false, 'the read worked with the key this run — no extra check');
  let l = logs().at(-1);
  assertEquals([l.result, l.detail.reason, l.detail.gave_up, l.detail.refused, l.detail.unreachable], ['error', 'stop_refused', [991, 993], 2, 1]);
  assertEquals(l.detail.refusals, [{ id: 991, status: 400, code: '1234' }, { id: 992, status: 503 }, { id: 993, status: 403, code: '1008' }]);
  assertEquals(JSON.stringify(l.detail).includes('terminated'), false, 'Bosta\'s message never logged');
  const mem = () => db.row('sync_state', 'bosta_stop', 'key').value;
  assertEquals([mem()['991'].done, mem()['992'].n, mem()['992'].done, mem()['993'].done, mem()['991'].s], [true, 1, false, true, '2026-10-20T10:00:00Z']);
  assertEquals(JSON.stringify(mem()).includes('7991'), false, 'no tracking number kept');
  assertEquals(db.rows('sync_state').some((x) => x.key === 'bosta_bad_key' && x.value?.digest), false, 'no «bad key»');
  await call(deps, { action: 'bosta_track' });
  assertEquals(stops().slice(3), ['7992'], 'the refused ones are never asked again');
  l = logs().at(-1);
  assertEquals([l.result, l.detail.reason, l.detail.gave_up], ['error', 'unreachable', undefined], 'Bosta silent, asked again later');
  await call(deps, { action: 'bosta_track' });
  assertEquals(stops().slice(4), ['7992']);
  l = logs().at(-1);
  assertEquals([l.result, l.detail.reason, l.detail.gave_up], ['error', 'stop_refused', [992]], 'the third silence gives it up');
  const n = logs().length;
  await call(deps, { action: 'bosta_track' });
  assertEquals([stops().length, logs().length], [5, n], 'nothing more asked, nothing more logged');
});

Deno.test('bosta_track (decisions 29 / 30): a cancelled order\'s untaken shipment stopped after the grace; an open order with its shipment on the way → «قيد الشحن»; the hub\'s order left', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const rows = [
    { order_id: 971, company: 'bosta', delivery_id: 'dS1', tracking: '7971', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null },
    { order_id: 972, company: 'bosta', delivery_id: 'dS2', tracking: '7972', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null },
    { order_id: 973, company: 'bosta', delivery_id: 'dS3', tracking: '7973', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null },
    { order_id: 974, company: 'bosta', delivery_id: 'dS4', tracking: '7974', stage: 'transit', carrier_state: 'In transit', finished_at: null, checked_at: null },
    { order_id: 975, company: 'uber', delivery_id: null, tracking: null, stage: 'out', carrier_state: null, finished_at: null, checked_at: null },
    { order_id: 976, company: 'bosta', delivery_id: 'dS6', tracking: '7976', stage: 'label', carrier_state: 'Created', finished_at: null, checked_at: null },
  ];
  const states = { data: rows.filter((r) => r.delivery_id).map((r) => ({ _id: r.delivery_id, trackingNumber: Number(r.tracking), state: { value: r.carrier_state } })) };
  const long = new Date(Date.parse(NOW) - 3600000).toISOString(), just = new Date(Date.parse(NOW) - 60000).toISOString();
  const orders = [
    { id: 971, number: '971', customer_name: 'عميل', status: 'ملغي', placed_at: '2026-12-01T10:00:00Z', deleted_at: null, archived_at: null },
    { id: 972, number: '972', customer_name: 'عميل', status: 'ملغي', placed_at: '2026-12-01T10:00:00Z', deleted_at: null, archived_at: null },
    { id: 973, number: '973', customer_name: 'عميل', status: 'جاري التنفيذ', placed_at: '2026-12-01T10:00:00Z', deleted_at: null, archived_at: null },
    { id: 974, number: '974', customer_name: 'عميل', status: 'جاهز للشحن', placed_at: '2026-12-01T10:00:00Z', deleted_at: null, archived_at: null },
    { id: 975, number: '975', customer_name: 'عميل', status: 'جاري التنفيذ', placed_at: '2026-12-01T10:00:00Z', deleted_at: null, archived_at: null },
    { id: 976, number: '976', customer_name: 'عميل', status: 'جاري التنفيذ', placed_at: '2026-12-01T10:00:00Z', deleted_at: null, archived_at: null },
  ];
  const routes = { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: states },
    'DELETE /api/v2/deliveries/business/7971/terminate': { status: 200, body: { success: true } } };
  const { db, woo, deps } = setup({ seed: { orders, order_tracking: rows, order_tracking_events: [],
    order_events: [{ order_id: 971, kind: 'status', new_value: 'ملغي', at: long }, { order_id: 972, kind: 'status', new_value: 'ملغي', at: just }],
    inv_lots: [{ id: 'L1', order_id: 974, reason: 'تجميع أوردر', closed_at: null }], inv_consolidations: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals(r.res.status, 200);
  assertEquals(woo.calls.filter((c) => c.method === 'DELETE').map((c) => c.path), ['/api/v2/deliveries/business/7971/terminate'], 'cancelled a minute ago = not yet');
  assertEquals(r.body.stopped.counts.stopped, 1);
  assertEquals(db.row('orders', 973).status, 'جاري التنفيذ', 'Bosta «Pickup requested» = not with the courier yet (decision 33)');
  assertEquals(db.row('orders', 975).status, 'قيد الشحن', 'a manual company out');
  assertEquals(db.row('orders', 974).status, 'جاهز للشحن', 'pieces in the hub = left for the orders page');
  assertEquals(db.row('orders', 976).status, 'جاري التنفيذ', '«Created» is not with the courier yet');
  assertEquals([r.body.shipped.counts.shipped, r.body.shipped.counts.held], [1, 1]);
});

Deno.test('bosta_track (Safwat 19 Dec): a shipment asked to stop once is never asked again — stopped or refused — while Bosta still reads «Pickup requested»; unreachable is asked again', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const rows = [971, 972, 973].map((n) => ({ order_id: n, company: 'bosta', delivery_id: 'dT' + n, tracking: '8' + n, stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null, checked_at: null }));
  const states = { data: rows.map((r) => ({ _id: r.delivery_id, trackingNumber: Number(r.tracking), state: { value: 'Pickup requested' } })) };
  const long = new Date(Date.parse(NOW) - 3600000).toISOString();
  const orders = rows.map((r) => ({ id: r.order_id, number: String(r.order_id), customer_name: 'عميل', status: 'ملغي', placed_at: '2026-12-01T10:00:00Z', deleted_at: null, archived_at: null }));
  const routes: Record<string, unknown> = { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: states },
    'DELETE /api/v2/deliveries/business/8971/terminate': { status: 200, body: { success: true } },
    'DELETE /api/v2/deliveries/business/8972/terminate': { status: 400, body: { success: false } },
    'DELETE /api/v2/deliveries/business/8973/terminate': { error: new TypeError('unreachable') } };
  const { db, woo, deps } = setup({ seed: { orders, order_tracking: rows, order_tracking_events: [],
    order_events: rows.map((r) => ({ order_id: r.order_id, kind: 'status', new_value: 'ملغي', at: long })), inv_lots: [], inv_consolidations: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const del = () => woo.calls.filter((c) => c.method === 'DELETE').map((c) => c.path.split('/')[5]);
  await call(deps, { action: 'bosta_track' });
  assertEquals(del(), ['8971', '8972', '8973']);
  assertEquals(db.rows('order_tracking').find((x: any) => x.order_id === 971).stage, 'waiting', 'the row stays Bosta\'s word — never closed from here');
  routes['DELETE /api/v2/deliveries/business/8973/terminate'] = { status: 200, body: { success: true } };
  await call(deps, { action: 'bosta_track' });
  assertEquals(del(), ['8971', '8972', '8973', '8973'], 'stopped / refused once = never again; unreachable = asked again');
  await call(deps, { action: 'bosta_track' });
  assertEquals(del().length, 4);
});

Deno.test('bosta_send (shipping plan task 1): a new delivery carries our hook URL with the token of 0236 — never the sync secret; none before 0236', async () => {
  const KEY = 'bk_' + 'x'.repeat(30); const TOKEN = 'c'.repeat(64);
  const raw = { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567', state: 'EG-25' } };
  const seed = { orders: [{ id: 511, number: '511', status: 'جاري التنفيذ', placed_at: '2026-11-18T10:00:00Z', customer_name: 'منى عادل', customer_state: 'EG-25', payment_method: 'cod', total: 500, deposit: 0, bosta_tracking: null, deleted_at: null, raw }],
    order_items: [{ order_id: 511, name: 'Lamp', qty: 1, total: 500, removed: false }], woo_states: [{ code: 'EG-25', name: 'Giza' }] };
  const routes = { 'POST /api/v2/deliveries/bulk': { status: 200, body: { data: { createdDeliveriesIds: ['d9'], failedDeliveries: [] } } },
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [{ _id: 'd9', trackingNumber: 7099009, state: { value: 'Pickup requested' } }] } } };
  const { woo, deps } = setup({ seed, routes, rpc: { bosta_hook_token: () => TOKEN, app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  await call(deps, { action: 'bosta_send', ids: [511] }, { jwt: 'jwt-ops' });
  const sent = woo.calls.find((c) => c.path === '/api/v2/deliveries/bulk')!;
  assertEquals(sent.body.deliveries[0].webhookUrl, ENV.SUPABASE_URL + '/functions/v1/bosta-hook?t=' + TOKEN);
  assertEquals(JSON.stringify(sent.body).includes(SYNC_SECRET), false);
});

// 0246 (Safwat 13 Dec — docs/superpowers/plans/2026-12-13-maker-exec.md): the makers' execution limits — exec_tick (the cron) puts a maker's
// published products to draft once his «قيد التنفيذ» orders or pieces reach his limit (the ids kept), near / back are events only;
// exec_resume (a person) publishes back only what this system put to draft and is still draft
Deno.test('exec_tick / exec_resume: off = nothing; the limit reached → his published products to draft once (kept), an event; back under → «back»; resume publishes what is still draft', async () => {
  const exec = { on: true, orders: 8, pieces: 8, warn: 2, back: 2 };
  let counts = [{ vendor_id: vendorId(44), orders: 8, pieces: 3 }, { vendor_id: vendorId(2376), orders: 6, pieces: 1 }];
  const routes = { 'POST wc/v3/products/batch': (c: any) => ({ body: { update: c.body.update.map((u: any) => wooProduct(u.id, 44, { status: u.status })) } }) };
  const seed = { settings: [{ section: 'makers', data: { exec } }], products: [
    { id: 501, name: 'Lamp', status: 'publish', lang: 'en', vendor_id: vendorId(44) }, { id: 601, name: 'لمبة', status: 'publish', lang: 'ar', vendor_id: vendorId(44) },
    { id: 502, name: 'Vase', status: 'draft', lang: 'en', vendor_id: vendorId(44) }] };
  const off = setup({ seed: { ...seed, settings: [{ section: 'makers', data: { exec: { ...exec, on: false } } }] }, routes, env: PUSH_ON, rpc: { maker_exec_counts: () => counts } });
  const o = await call(off.deps, { action: 'exec_tick' });
  assertEquals([o.body.result, o.body.reason, off.woo.calls.length], ['skipped', 'off', 0]);
  const { db, woo, deps } = setup({ seed, routes, env: PUSH_ON, rpc: { maker_exec_counts: () => counts } });
  const t1 = await call(deps, { action: 'exec_tick' });
  assertEquals(t1.body.counts, { near: 1, paused: 1, back: 0, held: 0, drafted: 2 });
  const sent = woo.calls.filter((c) => c.path === 'wc/v3/products/batch').map((c) => c.body.update);
  assertEquals(sent, [[{ id: 501, status: 'draft' }, { id: 601, status: 'draft' }]], 'the published ones only, each language by its own id');
  const row = db.rows('maker_exec').find((r: any) => r.vendor_id === vendorId(44));
  assertEquals([!!row.paused_at, row.product_ids], [true, [501, 601]]);
  assertEquals(db.rows('maker_exec_events').map((e: any) => [e.vendor_id === vendorId(44) ? 44 : 2376, e.kind]).sort(), [[2376, 'near'], [44, 'paused']]);
  // a second tick at the limit: nothing twice
  const t2 = await call(deps, { action: 'exec_tick' });
  assertEquals(t2.body.counts, { near: 0, paused: 0, back: 0, held: 0, drafted: 0 });
  // back under by 2 → «back»
  counts = [{ vendor_id: vendorId(44), orders: 6, pieces: 3 }];
  const t3 = await call(deps, { action: 'exec_tick' });
  assertEquals(t3.body.counts.back, 1);
  // the cron never resumes; a member without the right neither
  assertEquals((await call(deps, { action: 'exec_resume', vendor_id: vendorId(44) })).res.status, 401, 'the sync secret never resumes');
  assertEquals((await call(deps, { action: 'exec_resume', vendor_id: vendorId(44) }, { jwt: 'jwt-pview' })).res.status, 401);
  // somebody published 601 by hand meanwhile: only 501 goes back
  await db.from('products').update({ status: 'publish' }).eq('id', 601);
  const r = await call(deps, { action: 'exec_resume', vendor_id: vendorId(44) }, { jwt: 'jwt-pone' });
  assertEquals([r.res.status, r.body.published, r.body.skipped, r.body.still], [200, 1, 1, false]);
  assertEquals(woo.calls.filter((c) => c.path === 'wc/v3/products/batch').slice(-1)[0].body.update, [{ id: 501, status: 'publish' }]);
  const after = db.rows('maker_exec').find((x: any) => x.vendor_id === vendorId(44));
  assertEquals([after.paused_at, after.product_ids, after.armed, after.resumed_by], [null, [], true, 'uid-jwt-pone']);
  assertEquals((await call(deps, { action: 'exec_resume', vendor_id: vendorId(44) }, { jwt: 'jwt-pone' })).res.status, 409, 'not paused any more');
  // the push gate: no pause at all when the site is not written
  const held = setup({ seed, routes, rpc: { maker_exec_counts: () => [{ vendor_id: vendorId(44), orders: 9, pieces: 0 }] } });
  const h = await call(held.deps, { action: 'exec_tick' });
  assertEquals([h.body.counts.held, held.woo.calls.length, (held.db.rows('maker_exec') ?? []).length], [1, 0, 0]);
});

Deno.test('bosta_track (decision 36): «Pickup requested» with no open Bosta pickup → «label»; an open pickup at the default location or our own maker pickup → «waiting»; a refused read changes nothing', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const rows = [
    { order_id: 951, company: 'bosta', delivery_id: 'dP1', tracking: '9951', stage: 'waiting', carrier_state: 'Pickup requested', started_at: '2026-12-07T10:00:00Z', finished_at: null, checked_at: null }, // covered: stays
    { order_id: 952, company: 'bosta', delivery_id: 'dP2', tracking: '9952', stage: 'label', carrier_state: 'Created', started_at: '2026-12-07T10:00:00Z', finished_at: null, checked_at: null }, // covered → waiting
    { order_id: 953, company: 'bosta', delivery_id: 'dP3', tracking: '9953', stage: 'waiting', carrier_state: 'Pickup requested', started_at: '2026-12-07T10:00:00Z', finished_at: null, checked_at: null }, // our pickup P9 is not open → label
  ];
  const states = { data: rows.map((r) => ({ _id: r.delivery_id, trackingNumber: Number(r.tracking), state: { value: r.carrier_state } })) };
  const routes: Record<string, unknown> = { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: states },
    'GET /api/v2/pickups/search': { status: 200, body: { success: true, data: { list: [
      { _id: '070000000001', businessLocationId: 'DEFLOC', state: 'Requested', scheduledDate: '12/31/2099, 00:00:00' },
      { _id: '070000000009', businessLocationId: 'MAKERLOC', state: 'Canceled', scheduledDate: '12/31/2099, 00:00:00' }] } } } };
  const ours = [{ id: 1, location_id: 'MAKERLOC', pickup_id: '070000000009', state: 'sent', parcels: 1, created_at: new Date(Date.parse(NOW) - 86400000).toISOString(), deliveries: [{ delivery: 'dP3', order_id: 953 }] }];
  const { db, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: [], bosta_pickups: ours, orders: [], inv_lots: [], inv_consolidations: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals([r.body.pickup.result, r.body.pickup.counts.label, r.body.pickup.counts.waiting], ['ok', 1, 1]);
  const by = (id: number) => db.rows('order_tracking').find((x) => x.order_id === id);
  assertEquals([951, 952, 953].map((id) => by(id).stage), ['waiting', 'waiting', 'label']);
  assertEquals(db.rows('order_tracking_events').map((e) => [e.order_id, e.stage, e.source]).sort(), [[952, 'waiting', 'pull'], [953, 'label', 'pull']]);
  // Bosta refuses the pickups read: nothing moves
  routes['GET /api/v2/pickups/search'] = { status: 403, body: { success: false } };
  const before = db.rows('order_tracking_events').length;
  const r2 = await call(deps, { action: 'bosta_track' });
  assertEquals([r2.body.pickup.result, r2.body.pickup.reason], ['error', 'bad_key']);
  assertEquals(db.rows('order_tracking_events').length, before);
});

Deno.test('bosta_track (19 Dec — «وسّع القراية»): every pickup page is read until Bosta\'s total; the open one on page 3 counts; a read cut by the cap moves nothing to «label»', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const mk = () => [
    { order_id: 961, company: 'bosta', delivery_id: 'dQ1', tracking: '9961', stage: 'label', carrier_state: 'Pickup requested', started_at: '2026-12-07T10:00:00Z', finished_at: null, checked_at: null }, // covered on page 3 → waiting
    { order_id: 962, company: 'bosta', delivery_id: 'dQ2', tracking: '9962', stage: 'waiting', carrier_state: 'Pickup requested', started_at: '2099-12-31T10:00:00Z', finished_at: null, checked_at: null }, // no pickup on or after its day → label (whole read only)
  ];
  const states = (rows: any[]) => ({ data: rows.map((r) => ({ _id: r.delivery_id, trackingNumber: Number(r.tracking), state: { value: r.carrier_state } })) });
  const pickup = (i: number, open: boolean) => ({ _id: String(70000000000 + i).padStart(12, '0'), businessLocationId: 'DEFLOC', state: open ? 'Requested' : 'Picked up', scheduledDate: open ? '12/31/2026, 00:00:00' : '1/1/2026, 00:00:00' });
  const run = async (total: number, last: number) => {
    const rows = mk();
    const pages: number[] = [];
    const routes: Record<string, unknown> = { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: states(rows) },
      'GET /api/v2/pickups/search': (c: any) => {
        const n = Number(c.query.page); pages.push(n);
        const list = [];
        for (let i = n * 50; i < Math.min((n + 1) * 50, last); i++) list.push(pickup(i, i === 120));
        return { status: 200, body: { success: true, data: { total, list } } };
      } };
    const { db, deps } = setup({ seed: { order_tracking: rows, order_tracking_events: [], bosta_pickups: [], orders: [], inv_lots: [], inv_consolidations: [] }, routes,
      rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
    const r = await call(deps, { action: 'bosta_track' });
    return { r, pages, stage: (id: number) => db.rows('order_tracking').find((x) => x.order_id === id).stage };
  };
  // 130 pickups: three pages (the last one short), the open pickup is the 121st
  const a = await run(130, 130);
  assertEquals(a.pages, [0, 1, 2]);
  assertEquals([a.r.body.pickup.counts.pickups, a.r.body.pickup.counts.total, a.r.body.pickup.counts.partial], [130, 130, false]);
  assertEquals([a.stage(961), a.stage(962)], ['waiting', 'label']);
  // more than the cap: partial — 961 still moves to «waiting», 962 is not sent to «label»
  const b = await run(100000, 100000);
  assertEquals([b.pages.length, b.r.body.pickup.counts.partial, b.r.body.pickup.counts.label], [40, true, 0]);
  assertEquals([b.stage(961), b.stage(962)], ['waiting', 'waiting']);
});

// 0268 (ship-money-pickup ب4 — Safwat 15 Dec, decision 11): «مكتمل» → the maker's part of the order from his Dokan statement as an internal
// request, approved at once, and that collection move alone settled (acc_settle_collect); once; nothing without WOO_PUSH_ENABLED; a
// failure waits an hour
Deno.test('accounts (0268 ب4): a completed order the maker\'s courier collected → an internal Dokan request for his part, approved, settled once', async () => {
  const due = [{ move_id: 501, vendor_id: vendorId(44), woo_vendor_id: 44, order_id: 7001, amount: 1000, sub_id: 7002, placed_at: '2026-10-20T10:00:00Z' }];
  let settled: any[] = []; let dueNow = due;
  const posted: any[] = []; const puts: any[] = [];
  const routes: Record<string, any> = { 'GET dokan/v1/withdraw': page([]),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 900 }, revenue: {} } }, 'GET dokan/v1/stores/2376/stats': { body: { others: { balance: 0 }, revenue: {} } },
    'GET dokan/v1/admin/report-logs': { body: [{ order_id: 7002, vendor_id: 44, vendor_earning: '700.00' }, { order_id: 6000, vendor_id: 44, vendor_earning: '99.00' }, { order_id: 7002, vendor_id: 2376, vendor_earning: '50.00' }] },
    'POST dokan/v1/withdraw': (c: any) => { posted.push(c.body); return { body: { id: 9901, user: { id: 44 }, amount: c.body.amount, status: 'pending', method: 'bank', note: c.body.note } }; },
    'PUT dokan/v1/withdraw/9901': (c: any) => { puts.push(c.body); return { body: { id: 9901, user: { id: 44 }, amount: 700, status: 'approved' } }; } };
  const rpc = { maker_collect_due: () => dueNow, acc_settle_collect: (a: any) => { settled.push(a); dueNow = []; return { withdraw_id: a.p_withdraw }; } };
  // the push off: nothing at all
  const off = setup({ routes, rpc });
  const r0 = await call(off.deps, { action: 'accounts' });
  assertEquals([r0.body.counts.collect.result, r0.body.counts.collect.reason, posted.length], ['skipped', 'push_disabled', 0]);
  // on: the 700 of order 7002 (the other row is another order), approved, settled with the move
  const on = setup({ routes, rpc, env: PUSH_ON });
  const r1 = await call(on.deps, { action: 'accounts' });
  assertEquals(r1.body.counts.collect.counts.settled, 1);
  assertEquals(posted, [{ user_id: 44, amount: 700, method: 'bank', note: 'تحصيل مندوب المبتكر من سيستم إبتكر' }]);
  assertEquals(puts, [{ status: 'approved' }]);
  assertEquals(settled, [{ p_withdraw: 9901, p_move: 501 }]);
  const w = on.db.rows('dokan_withdrawals').find((x: any) => x.id === 9901);
  assertEquals([w.status, w.internal], ['approved', true]);
  // the next hour: nothing due → no second request
  await call(on.deps, { action: 'accounts' }); assertEquals(posted.length, 1);
});

Deno.test('accounts (0268 ب4): Dokan has not credited the order yet / a pending request → logged with the reason, tried again only after an hour', async () => {
  const due = [{ move_id: 502, vendor_id: vendorId(44), woo_vendor_id: 44, order_id: 7101, amount: 500, sub_id: 7102, placed_at: '2026-10-20T10:00:00Z' }];
  let reads = 0;
  const routes: Record<string, any> = { 'GET dokan/v1/withdraw': page([]),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 900 }, revenue: {} } }, 'GET dokan/v1/stores/2376/stats': { body: { others: { balance: 0 }, revenue: {} } },
    'GET dokan/v1/admin/report-logs': () => { reads++; return { body: [] }; } };
  const s = setup({ routes, rpc: { maker_collect_due: () => due }, env: PUSH_ON });
  const r = await call(s.deps, { action: 'accounts' });
  assertEquals(r.body.counts.collect.counts.failed, 1);
  const log = s.db.rows('woo_sync_log').filter((x: any) => x.action === 'collect_withdraw');
  assertEquals(log.map((x: any) => [x.result, x.detail.reason]), [['error', 'no_earning']]);
  await call(s.deps, { action: 'accounts' }); // the same hour: waits
  assertEquals(reads, 1);
  // a pending request of the maker: refused before any read
  const p = setup({ routes, seed: { dokan_withdrawals: [{ id: 1, woo_vendor_id: 44, vendor_id: vendorId(44), amount: 50, status: 'pending' }] }, rpc: { maker_collect_due: () => due }, env: PUSH_ON });
  await call(p.deps, { action: 'accounts' });
  assertEquals(p.db.rows('woo_sync_log').filter((x: any) => x.action === 'collect_withdraw').map((x: any) => x.detail.reason), ['pending_exists']);
});

// security review (19 Dec): the request is the least of Dokan's earning and what the maker collected; a request already made for the
// move is resumed (approved / settled) on the next try — never a second POST
Deno.test('accounts (0268 ب4): never more than the maker collected, and a retry resumes its own request instead of asking Dokan again', async () => {
  const due = [{ move_id: 503, vendor_id: vendorId(44), woo_vendor_id: 44, order_id: 7201, amount: 500, sub_id: 7202, placed_at: '2026-10-20T10:00:00Z' }];
  const posted: any[] = []; const settled: any[] = []; let settleFails = true;
  const routes: Record<string, any> = { 'GET dokan/v1/withdraw': page([]),
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 900 }, revenue: {} } }, 'GET dokan/v1/stores/2376/stats': { body: { others: { balance: 0 }, revenue: {} } },
    'GET dokan/v1/admin/report-logs': { body: [{ order_id: 7202, vendor_id: 44, vendor_earning: '700.00' }] },
    'POST dokan/v1/withdraw': (c: any) => { posted.push(c.body); return { body: { id: 9902, user: { id: 44 }, amount: c.body.amount, status: 'pending', method: 'bank' } }; },
    'GET dokan/v1/withdraw/9902': { body: { id: 9902, user: { id: 44 }, amount: 500, status: 'approved' } },
    'PUT dokan/v1/withdraw/9902': { body: { id: 9902, user: { id: 44 }, amount: 500, status: 'approved' } } };
  const rpc = { maker_collect_due: () => due,
    acc_settle_collect: (a: any) => { if (settleFails) throw Object.assign(new Error('x'), { code: '40001' }); settled.push(a); return { withdraw_id: a.p_withdraw }; } };
  const s = setup({ routes, rpc, env: PUSH_ON });
  await call(s.deps, { action: 'accounts' });
  assertEquals(posted.map((x) => x.amount), [500]); // 500 collected, not the 700 earned
  const st = s.db.rows('sync_state').find((x: any) => x.key === 'maker_collect');
  assertEquals(st.value.tried['503'].wd, 9902);
  // the next try (an hour on): the same request, approved already → settled, no new POST
  settleFails = false;
  await call({ ...s.deps, now: () => new Date(Date.parse(s.deps.now()) + 2 * 3_600_000).toISOString() }, { action: 'accounts' });
  assertEquals([posted.length, settled], [1, [{ p_withdraw: 9902, p_move: 503 }]]);
});

// the live test of IB-184405 (20 Dec): the earning is Dokan's admin log of the order (the statement route takes no vendor at all)
Deno.test('collectEarning: the vendor_earning of the order\'s own log rows for that maker only', () => {
  const rows = [{ order_id: 184405, vendor_id: 6, vendor_earning: '34370.00' }, { order_id: 184405, vendor_id: 1, vendor_earning: '500.00' },
    { order_id: 999, vendor_id: 6, vendor_earning: '300.00' }, { order_id: 184405, vendor_id: 6, vendor_earning: 'x' }];
  assertEquals(collectEarning(rows, 6, 184405), 34370);
  assertEquals(collectEarning([], 6, 7), 0);
});

// 0275 (Safwat 20 Dec — IB-184405): the collection's own action (the 5-minute cron), a try again after 10 minutes, one run at a time
Deno.test('collect (0275): its own action settles at once; a run already going is not doubled; a failure tries again after 10 minutes', async () => {
  const due = [{ move_id: 504, vendor_id: vendorId(44), woo_vendor_id: 44, order_id: 7301, amount: 800, sub_id: 7301, placed_at: '2026-10-20T10:00:00Z' }];
  let credited = false; let reads = 0; const posted: any[] = []; const settled: any[] = [];
  const routes: Record<string, any> = {
    'GET dokan/v1/stores/44/stats': { body: { others: { balance: 900 }, revenue: {} } },
    'GET dokan/v1/admin/report-logs': (c: any) => { reads++; return { body: credited && c.query.vendor_id === '44' && c.query.order_id === '7301' ? [{ order_id: 7301, vendor_id: 44, vendor_earning: '720.00' }] : [] }; },
    'POST dokan/v1/withdraw': (c: any) => { posted.push(c.body); return { body: { id: 9903, user: { id: 44 }, amount: c.body.amount, status: 'pending', method: 'bank' } }; },
    'PUT dokan/v1/withdraw/9903': { body: { id: 9903, user: { id: 44 }, amount: 720, status: 'approved' } } };
  let dueNow = due;
  const rpc = { maker_collect_due: () => dueNow, acc_settle_collect: (a: any) => { settled.push(a); dueNow = []; return { withdraw_id: a.p_withdraw }; } };
  // another run holds the lease: nothing read
  const s = setup({ routes, rpc, env: PUSH_ON, seed: { sync_state: [{ key: 'maker_collect', value: { tried: {}, running_at: NOW } }] } });
  const busy = await call(s.deps, { action: 'collect' });
  assertEquals([busy.res.status, busy.body.result, busy.body.reason, reads], [200, 'skipped', 'running', 0]);
  // the lease is old (a run that died): Dokan has not credited yet → no_earning
  const later = (min: number) => { const iso = new Date(Date.parse(NOW) + min * 60_000).toISOString(); s.setClock(iso); return { ...s.deps, now: () => iso }; };
  const r1 = await call(later(4), { action: 'collect' });
  assertEquals([r1.body.counts.failed, reads], [1, 1]);
  // 5 minutes on: still waits; 15 minutes on: tried again — credited now → the request, approved, settled
  await call(later(9), { action: 'collect' }); assertEquals(reads, 1);
  credited = true;
  const r2 = await call(later(20), { action: 'collect' });
  assertEquals([r2.body.counts.settled, posted.map((x) => x.amount), settled], [1, [720], [{ p_withdraw: 9903, p_move: 504 }]]);
});

// ship-money-pickup ج4 (0269): Bosta's courier picked up our maker pickup → its products move once: a one-maker order's to «تم الشحن للعميل»,
// a group order's to «تم الشحن للمخزن»; another maker's line and a cancelled one stay; not again on the next pull; even with no open shipment
Deno.test('bosta_track (0269 ج4): a picked-up maker pickup moves its lines once — one maker to the customer, a group order to the warehouse', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const routes: Record<string, unknown> = { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } },
    'GET /api/v2/pickups/search': { status: 200, body: { success: true, data: { list: [
      { _id: '070000000077', businessLocationId: 'MAKERLOC', state: 'Picked up', scheduledDate: '12/18/2026, 00:00:00' }] } } } };
  const A = vendorId(44), B = vendorId(2376);
  const items = [
    { id: 11, name: 'منتج', qty: 1, total: 100, pulled: false, order_id: 961, vendor_id: A, status: 'مؤكد', removed: false }, // alone in its order → to the customer
    { id: 12, name: 'منتج', qty: 1, total: 100, pulled: false, order_id: 962, vendor_id: A, status: 'قيد التنفيذ', removed: false }, // a group order → to the warehouse
    { id: 13, name: 'منتج', qty: 1, total: 100, pulled: false, order_id: 962, vendor_id: B, status: 'مؤكد', removed: false }, // another maker: stays
    { id: 14, name: 'منتج', qty: 1, total: 100, pulled: false, order_id: 961, vendor_id: A, status: 'ملغي', removed: false }, // cancelled: stays
  ];
  const ours = [{ id: 7, location_id: 'MAKERLOC', pickup_id: '070000000077', state: 'sent', parcels: 1, created_at: NOW, deliveries: [], item_ids: [11, 12, 14], lines_done_at: null }];
  const { db, deps } = setup({ seed: { order_tracking: [], order_tracking_events: [], bosta_pickups: ours, order_items: items, orders: [{ id: 961, number: '961', status: 'جاري التنفيذ' }, { id: 962, number: '962', status: 'جاري التنفيذ' }], inv_lots: [], inv_consolidations: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals(r.body.pickup.counts.lines, 2);
  const st = (id: number) => db.rows('order_items').find((x: any) => x.id === id).status;
  assertEquals([st(11), st(12), st(13), st(14)], ['تم الشحن للعميل', 'تم الشحن للمخزن', 'مؤكد', 'ملغي']);
  assert(db.rows('bosta_pickups')[0].lines_done_at);
  // once: a line set back by hand is not moved again
  await db.from('order_items').update({ status: 'مؤكد' }).eq('id', 11);
  const r2 = await call(deps, { action: 'bosta_track' });
  assertEquals([r2.body.pickup.counts?.lines ?? 0, st(11)], [0, 'مؤكد']);
});

// ship-money-pickup ج3 (decision 23): the maker's pickup location added on Bosta — the body in the shape of Bosta's own spec, a field
// missing = 409 with nothing sent, the list read again for the new one; a person only
Deno.test('bosta_location_add (ج3): Bosta\'s spec shape; a missing field = 409 with nothing sent; the list read again', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const zoning = { data: [{ cityCode: 'EG-01', cityName: 'Cairo', cityOtherName: 'القاهرة', dropOffAvailability: true, districts: [
    { districtId: 'dNasr', districtName: 'Nasr City', districtOtherName: 'مدينة نصر', zoneName: 'East', zoneOtherName: 'شرق', dropOffAvailability: true }] }] };
  let listed: any[] = [{ _id: 'OLD1', locationName: 'مخزن', isDefault: true, address: { firstLine: 'x' } }];
  const routes: any = { 'GET /api/v2/cities/getAllDistricts': { status: 200, body: zoning },
    'GET /api/v2/pickup-locations': () => ({ status: 200, body: { data: { list: listed } } }),
    'POST /api/v2/pickup-locations': (c: any) => { listed = [...listed, { _id: 'NEW1', locationName: c.body.locationName, address: c.body.address }]; return { status: 200, body: { success: true, data: { pickupId: 'NEW1' } } }; } };
  const { woo, deps } = setup({ routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const a = { action: 'bosta_location_add', name: 'ورشة أنتيكيانو', first: 'محمد', last: 'علي', phone: '01012345678', address: '12 شارع النصر الدور التاني', state: 'EG-01', district: 'dNasr', floor: '2' };
  assertEquals((await call(deps, a)).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { ...a, phone: '123' }, { jwt: 'jwt-ops' })).body, { error: 'missing', field: 'phone' });
  assertEquals((await call(deps, { ...a, address: 'قصير' }, { jwt: 'jwt-ops' })).body, { error: 'missing', field: 'address' });
  assertEquals((await call(deps, { ...a, district: 'dNone' }, { jwt: 'jwt-ops' })).body, { error: 'missing', field: 'district' });
  assertEquals(woo.calls.filter((c) => c.method === 'POST' && c.path === '/api/v2/pickup-locations').length, 0, 'nothing sent before every field is right');
  const { body } = await call(deps, a, { jwt: 'jwt-ops' });
  assertEquals([body.result, body.id], ['ok', 'NEW1']);
  const sent = woo.calls.filter((c) => c.method === 'POST' && c.path === '/api/v2/pickup-locations').map((c) => c.body);
  assertEquals(sent, [{ locationName: 'ورشة أنتيكيانو', contacts: [{ firstName: 'محمد', lastName: 'علي', phone: '01012345678', isDefault: true }],
    address: { city: 'Cairo', districtId: 'dNasr', firstLine: '12 شارع النصر الدور التاني', floor: '2' } }]);
  assert(body.locations.some((l: any) => l.id === 'NEW1'));
});

// phase د (decisions 24–27): «من المخزن» — the courier comes to the warehouse, the waybills go to the customers only; the row says so
// (source warehouse); when Bosta says the pickup was picked up, the pull hands it to bosta_warehouse_shipped once
Deno.test('bosta_pickup from the warehouse (د1) and the pull after the courier took it (د2)', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const locs = { data: { list: [{ _id: 'WH1', locationName: 'مكتب فيصل', isDefault: true, address: { city: { name: 'Giza' }, district: { _id: 'dst1', name: 'Faisal' }, firstLine: 'فيصل' } }, { _id: 'ZAAN', locationName: 'Zaan', address: { city: { name: 'Cairo' }, firstLine: 'النزهة' } }] } };
  const routes: any = { 'GET /api/v2/pickup-locations': { status: 200, body: locs }, 'POST /api/v0/pickups': { status: 200, body: { success: true, message: { _id: 'PKW' } } },
    'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } },
    'GET /api/v2/pickups/search': { status: 200, body: { success: true, data: { list: [{ _id: 'PKW', businessLocationId: 'WH1', state: 'Picked up', scheduledDate: '10/26/2026, 00:00:00' }] } } } };
  const calls: any[] = [];
  const orders = [{ id: 801, number: '801', status: 'جاري التنفيذ', customer_name: 'منى', bosta_delivery: 'dE1', bosta_tracking: '7801', deleted_at: null, placed_at: '2026-10-20T10:00:00Z' }];
  const { db, woo, deps } = setup({ seed: { orders, order_tracking: [], order_tracking_events: [], inv_lots: [], inv_consolidations: [] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null), bosta_warehouse_shipped: (a: any) => { calls.push(a); return []; } } });
  const base = { action: 'bosta_pickup', from: 'warehouse', location: 'WH1', date: '2026-10-26', slot: '10:00 to 13:00', warehouse: [], orders: '801' };
  assertEquals((await call(deps, { ...base, location: 'ZAAN' }, { jwt: 'jwt-ops' })).body, { error: 'bad_request', field: 'location' }, 'from the warehouse = the warehouse');
  assertEquals((await call(deps, { ...base, warehouse: [{ note: 'x', parcels: 1 }], receiver: 'محمد', phone: '01100000189' }, { jwt: 'jwt-ops' })).body.field, 'warehouse', 'no row to the warehouse');
  const { body } = await call(deps, base, { jwt: 'jwt-ops' });
  assertEquals([body.result, body.pickup, body.deliveries[0].existing], ['ok', 'PKW', true]);
  assertEquals(woo.calls.filter((c) => c.path === '/api/v0/pickups').map((c) => c.body.businessLocationId), ['WH1']);
  const row = db.rows('bosta_pickups').at(-1);
  assertEquals([row.source, row.vendor_id, row.pickup_id], ['warehouse', null, 'PKW']);
  // the pull: the courier took it → handed over once
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals([r.body.pickup.counts.warehouse, calls.map((c) => c.p_pickup)], [1, [row.id]]);
});

// 0279 (decision 13 — Safwat 21 Dec): every pickup the courier picked up on the account costs its fee once — ours or one made on Bosta
Deno.test('bosta_track: the pickup fee of every picked-up pickup from 22 Dec, once (bosta_pickup_fees); an open one or an older one is not charged', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const fees: any[] = [];
  const routes: any = { 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { data: [] } },
    'GET /api/v2/pickups/search': { status: 200, body: { success: true, data: { list: [
      { _id: 'PF1', state: 'Picked up', scheduledDate: '12/22/2026, 00:00:00' },
      { _id: 'PF2', state: 'Route Assigned', scheduledDate: '12/23/2026, 00:00:00' },
      { _id: 'PF3', state: 'Picked up', scheduledDate: '12/20/2026, 00:00:00' },
      { _id: 'PF4', state: 'Picked up', scheduledDate: '12/23/2026, 00:00:00' }] } } } };
  const { deps } = setup({ seed: { order_tracking: [], order_tracking_events: [], bosta_pickup_fees: [{ pickup_id: 'PF4', day: '2026-12-23' }] }, routes,
    rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null),
      bosta_pickup_fee: (a: any) => { fees.push(a); return { recorded: a.p_pickup, move: 9, amount: 70 }; } } });
  const r = await call(deps, { action: 'bosta_track' });
  assertEquals([r.body.pickup.result, r.body.pickup.counts.fees], ['ok', 1]);
  assertEquals(fees, [{ p_pickup: 'PF1', p_day: '2026-12-22' }]);
});

// ---------------------------------------------------------------- stock_push (Safwat 19 Dec — product stock stage 2, 0273)
Deno.test('stock_push: each due SKU on its site entity (a product + its translation, or a variation) — the site read first (its SKU, what it had); a sale the system has not taken yet waits; switched off = put back; products.edit or the sync secret; WOO_PUSH_ENABLED', async () => {
  const seed = {
    products: [{ id: 501, sku: 'IBT-S', name: 'Lamp', status: 'publish', lang: 'en', translation_ids: { ar: 601, en: 501 } }, { id: 601, sku: 'IBT-S', name: 'لمبة', status: 'publish', lang: 'ar', translation_ids: { ar: 601, en: 501 } }],
    product_stock: [{ sku: 'IBT-S', site_sync: true }, { sku: 'IBT-V-RED', site_sync: true }, { sku: 'IBT-OFF', site_sync: false }, { sku: 'IBT-WAIT', site_sync: true }, { sku: 'IBT-BAD', site_sync: true }],
  };
  const due = [
    { sku: 'IBT-S', product_id: 501, variation_id: null, site_sync: true, desired: { manage_stock: true, stock_quantity: 5, backorders: 'yes' }, pushed: null, pushed_at: null, site_before: null, recent: 0 },
    { sku: 'IBT-V-RED', product_id: 700, variation_id: 701, site_sync: true, desired: { manage_stock: false, stock_status: 'onbackorder' }, pushed: { manage_stock: true, stock_quantity: 1, backorders: 'yes' }, pushed_at: '2026-10-01T00:00:00Z', site_before: { manage_stock: false, stock_status: 'onbackorder' }, recent: 1 },
    { sku: 'IBT-OFF', product_id: 800, variation_id: null, site_sync: false, desired: { manage_stock: false, stock_status: 'instock' }, pushed: { manage_stock: true, stock_quantity: 2, backorders: 'no' }, pushed_at: '2026-10-01T00:00:00Z', site_before: { manage_stock: false, stock_status: 'instock' }, recent: 0 },
    { sku: 'IBT-WAIT', product_id: 900, variation_id: null, site_sync: true, desired: { manage_stock: true, stock_quantity: 4, backorders: 'yes' }, pushed: { manage_stock: true, stock_quantity: 4, backorders: 'yes' }, pushed_at: NOW, site_before: {}, recent: 0 },
    { sku: 'IBT-BAD', product_id: 950, variation_id: 951, site_sync: true, desired: { manage_stock: true, stock_quantity: 1, backorders: 'yes' }, pushed: null, pushed_at: null, site_before: null, recent: 0 },
  ];
  const puts: [string, unknown][] = [];
  const put = (id: string) => (c: any) => { puts.push([id, c.body]); return { body: { id: Number(id.split('/').pop()), sku: 'x' } }; };
  const routes = {
    'GET wc/v3/products/501': { body: { id: 501, sku: 'IBT-S', manage_stock: false, stock_status: 'onbackorder', backorders: 'no' } },
    'PUT wc/v3/products/501': put('501'), 'PUT wc/v3/products/601': put('601'),
    'GET wc/v3/products/700/variations/701': { body: { id: 701, sku: 'IBT-V-RED', manage_stock: true, stock_quantity: 1 } },
    'PUT wc/v3/products/700/variations/701': put('700/701'),
    'GET wc/v3/products/800': { body: { id: 800, sku: 'IBT-OFF', manage_stock: true, stock_quantity: 2 } }, 'PUT wc/v3/products/800': put('800'),
    'GET wc/v3/products/900': { body: { id: 900, sku: 'IBT-WAIT', manage_stock: true, stock_quantity: 3 } }, // the site sold one we have not read
    'GET wc/v3/products/950/variations/951': { body: { id: 951, sku: 'SOMEONE-ELSE' } },
  };
  const { db, deps } = setup({ seed, routes, env: PUSH_ON, rpc: { product_stock_due: () => due } });
  const { res, body } = await call(deps, { action: 'stock_push' });
  assertEquals(res.status, 200);
  assertEquals([body.counts, body.failed], [{ pushed: 2, restored: 1, waiting: 1, failed: 1 }, ['IBT-BAD']]);
  assertEquals(puts, [['501', { manage_stock: true, stock_quantity: 5, backorders: 'yes' }], ['601', { manage_stock: true, stock_quantity: 5, backorders: 'yes' }],
    ['700/701', { manage_stock: false, stock_status: 'onbackorder' }], ['800', { manage_stock: false, stock_status: 'instock' }]], 'the translation too; a variation on its own route; the put-back; nothing for the waiting / mismatched ones');
  const row = (sku: string) => db.rows('product_stock').find((r: any) => r.sku === sku);
  assertEquals([row('IBT-S').pushed, row('IBT-S').site_before], [{ manage_stock: true, stock_quantity: 5, backorders: 'yes' }, { manage_stock: false, stock_status: 'onbackorder', backorders: 'no' }], 'the figure written and what the site had');
  assertEquals([row('IBT-OFF').pushed, row('IBT-OFF').site_before], [null, null], 'put back');
  assertEquals(row('IBT-BAD').push_error, 'sku_mismatch');
  assertEquals([row('IBT-WAIT').pushed, row('IBT-WAIT').tried_at], [null, null], 'the waiting row is not touched');
  assertEquals(db.rows('woo_sync_log').at(-1).action, 'stock_push');
  // a person (products.edit) names SKUs; a viewer cannot; the push gate
  puts.length = 0;
  assertEquals((await call(deps, { action: 'stock_push', skus: ['IBT-S'] }, { jwt: 'jwt-pedit' })).body.counts.pushed, 1);
  assertEquals(puts.map((p) => p[0]), ['501', '601']);
  assertEquals((await call(deps, { action: 'stock_push' }, { jwt: 'jwt-pview' })).res.status, 401);
  const gate = setup({ seed, routes, rpc: { product_stock_due: () => due } });
  assertEquals((await call(gate.deps, { action: 'stock_push' })).body, { action: 'stock_push', result: 'skipped', reason: 'push_disabled' });
});

// «عناوين المبتكر» (Safwat 21 Dec — 0280): register a row on Bosta, edit it (Bosta first), delete it (Bosta then the row), link a
// location already on Bosta; a person with vendors.edit F / P only
Deno.test('vendor_address_* (0280): register / update / delete on Bosta, link an existing location; vendors.edit only', async () => {
  const KEY = 'bk_' + 'x'.repeat(30);
  const V = '11111111-1111-4111-8111-111111111111';
  const zoning = { data: [{ cityCode: 'EG-01', cityName: 'Cairo', cityOtherName: 'القاهرة', dropOffAvailability: true, districts: [
    { districtId: 'dNasr', districtName: 'Nasr City', districtOtherName: 'مدينة نصر', dropOffAvailability: true }] }] };
  const row = { id: '22222222-2222-4222-8222-222222222222', vendor_id: V, name: 'أنتيكيانو 1', first_name: 'محمد', last_name: 'علي', phone: '01012345678', state: 'EG-01', district: 'dNasr', first_line: '12 شارع النصر الكبير', second_line: 'جنب البنك', floor: '2', is_store: true, bosta_id: null };
  let listed: any[] = [{ _id: 'OLD9', locationName: 'antekama', contactPerson: { name: 'يوسف جو', phone: '+201000000426' }, address: { city: { name: 'Cairo', nameAr: 'القاهرة' }, district: { _id: 'dNasr', nameAr: 'مدينة نصر' }, firstLine: 'شارع التجربة 10', buildingNumber: '3' } }];
  const routes: any = { 'GET /api/v2/cities/getAllDistricts': { status: 200, body: zoning },
    'GET /api/v2/pickup-locations': () => ({ status: 200, body: { data: { list: listed } } }),
    'POST /api/v2/pickup-locations': (c: any) => { listed = [...listed, { _id: 'NEWB1', locationName: c.body.locationName }]; return { status: 200, body: { success: true, data: { pickupId: 'NEWB1' } } }; },
    'PUT /api/v2/pickup-locations/NEWB1': { status: 200, body: { success: true } },
    'DELETE /api/v2/pickup-locations/NEWB1': { status: 200, body: { success: true } } };
  const { db, woo, deps } = setup({ seed: { vendors: [{ id: V, name: 'أنتيكيانو', status: 'active' }], vendor_addresses: [row] }, routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  assertEquals((await call(deps, { action: 'vendor_address_bosta', id: row.id })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'vendor_address_bosta', id: row.id }, { jwt: 'jwt-acct' })).res.status, 401, 'vendors.edit N');
  // register
  const reg = await call(deps, { action: 'vendor_address_bosta', id: row.id }, { jwt: 'jwt-ops' });
  assertEquals([reg.res.status, reg.body.bosta_id], [200, 'NEWB1']);
  const posted = woo.calls.filter((c) => c.method === 'POST' && c.path === '/api/v2/pickup-locations').map((c) => c.body);
  assertEquals(posted, [{ locationName: 'أنتيكيانو 1', contacts: [{ firstName: 'محمد', lastName: 'علي', phone: '01012345678', isDefault: true }],
    address: { districtId: 'dNasr', firstLine: '12 شارع النصر الكبير', city: 'Cairo', secondLine: 'جنب البنك', floor: '2' } }]);
  assertEquals([db.row('vendor_addresses', row.id).bosta_id, db.row('vendor_addresses', row.id).district_name], ['NEWB1', 'مدينة نصر']);
  assertEquals((await call(deps, { action: 'vendor_address_bosta', id: row.id }, { jwt: 'jwt-ops' })).body.error, 'already', 'never twice');
  // update: a field wrong = nothing sent; then the PUT (no city — the spec's update) and the row
  const upd = { action: 'vendor_address_update', id: row.id, name: 'أنتيكيانو 1', first: 'محمد', last: 'علي', phone: '01012345678', address: '14 شارع النصر الكبير', state: 'EG-01', district: 'dNasr', apartment: '5' };
  assertEquals((await call(deps, { ...upd, phone: '12' }, { jwt: 'jwt-ops' })).body, { error: 'missing', field: 'phone' });
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').length, 0);
  const u = await call(deps, upd, { jwt: 'jwt-ops' });
  assertEquals(u.res.status, 200);
  assertEquals(woo.calls.filter((c) => c.method === 'PUT').map((c) => c.body), [{ locationName: 'أنتيكيانو 1', contacts: [{ firstName: 'محمد', lastName: 'علي', phone: '01012345678', isDefault: true }],
    address: { districtId: 'dNasr', firstLine: '14 شارع النصر الكبير', apartment: '5' } }]);
  assertEquals([db.row('vendor_addresses', row.id).first_line, db.row('vendor_addresses', row.id).second_line], ['14 شارع النصر الكبير', null]);
  // link an existing location (antekama) to the maker; twice = linked
  const ln = await call(deps, { action: 'vendor_address_link', vendor_id: V, bosta_id: 'OLD9' }, { jwt: 'jwt-ops' });
  assertEquals([ln.res.status, ln.body.row.bosta_id, ln.body.row.first_name, ln.body.row.phone, ln.body.row.state], [200, 'OLD9', 'يوسف', '01000000426', 'EG-01']);
  assertEquals((await call(deps, { action: 'vendor_address_link', vendor_id: V, bosta_id: 'OLD9' }, { jwt: 'jwt-ops' })).body.error, 'linked');
  // the warehouse / Bosta's default is never a maker's; the section's own list leaves it out
  listed = [...listed, { _id: 'WHD', locationName: 'مكتب فيصل', isDefault: true, address: { firstLine: 'فيصل' } }];
  assertEquals((await call(deps, { action: 'vendor_address_link', vendor_id: V, bosta_id: 'WHD' }, { jwt: 'jwt-ops' })).body.error, 'warehouse');
  const ls = await call(deps, { action: 'vendor_address_locations' }, { jwt: 'jwt-ops' });
  assertEquals([ls.res.status, ls.body.locations.some((l: any) => l.id === 'WHD'), 'receiver' in ls.body], [200, false, false]);
  assertEquals((await call(deps, { action: 'bosta_locations' }, { jwt: 'jwt-vf' })).res.status, 401, 'the pickup list stays the orders\' people\'s');
  // delete: Bosta then the row
  const del = await call(deps, { action: 'vendor_address_delete', id: row.id }, { jwt: 'jwt-ops' });
  assertEquals(del.res.status, 200);
  assertEquals(woo.calls.filter((c) => c.method === 'DELETE').map((c) => c.path), ['/api/v2/pickup-locations/NEWB1']);
  assertEquals(db.rows('vendor_addresses').map((r: any) => r.bosta_id), ['OLD9']);
  assertEquals(JSON.stringify(db.rows('woo_sync_log')).includes('01012345678') || JSON.stringify(db.rows('woo_sync_log')).includes('النصر'), false, 'no phone, no address in the log');
});

// ---- 0284 (Safwat 22 Dec — «نسبة نجاح استلام العميل من بوسطة»): the customer's delivery success rate, the site plugin's consignee/ranking ----
const RATE_KEY = 'bk_' + 'r'.repeat(30);
const RATE_URL = 'POST /api/v2/consignee/ranking';
const rateOrder = (id: number, phone: string, more: Record<string, unknown> = {}) => ({ id, number: String(id), customer_name: 'عميلة', customer_phone: phone, status: 'جاري التنفيذ', woo_status: 'processing',
  placed_at: '2026-12-20T10:00:00Z', deleted_at: null, archived_at: null, bosta_rate_tries: 0, ...more });
const CU1 = '00000000-0000-4000-8000-0000000284c1'; const CU2 = '00000000-0000-4000-8000-0000000284c2'; const CU3 = '00000000-0000-4000-8000-0000000284c3';
// bosta_rates_put as 0284 writes it: an order once (the first writer wins), the customer only through an order this call wrote, or the one
// ask (no order) while it has no rate
function ratesPutFake(box: { db?: any }) {
  return async ({ p_orders, p_customers }: any) => {
    const db = box.db; const wrote: number[] = []; let customers = 0;
    for (const o of p_orders ?? []) {
      const row = db.row('orders', o.id); if (!row || row.bosta_rate_at) continue;
      await db.from('orders').update({ bosta_rate: o.rate ?? null, bosta_rate_state: o.state ?? null, bosta_rate_trend: o.trend ?? null, bosta_rate_at: o.at ?? null, bosta_rate_tries: o.tries ?? row.bosta_rate_tries }).eq('id', o.id);
      wrote.push(Number(o.id));
    }
    for (const c of p_customers ?? []) {
      const row = c.id ? db.row('cs_customers', c.id) : db.rows('cs_customers').find((r: any) => r.phone === c.phone);
      if (!row) continue;
      if (c.order_id != null ? !wrote.includes(Number(c.order_id)) : row.bosta_rate_at) continue;
      await db.from('cs_customers').update({ bosta_rate: c.rate ?? null, bosta_rate_state: c.state, bosta_rate_trend: c.trend ?? null, bosta_rate_at: c.at }).eq('id', row.id);
      customers++;
    }
    return { orders: wrote.length, customers };
  };
}
function rateSetup(seed: Record<string, any[]>, routes: Record<string, any>) {
  const box: { db?: any } = {};
  const s = setup({ seed, routes, rpc: { app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: RATE_KEY }) : null), bosta_rates_put: ratesPutFake(box) } });
  box.db = s.db;
  return s;
}

Deno.test('bosta_rates: each waiting order asks Bosta like the plugin (consignee/ranking, +20 phones, one call), keeps its rate, and the customer the latest with the arrow', async () => {
  const { db, woo, deps } = rateSetup({
    orders: [
      rateOrder(9101, '01000000001'), // the customer was at 90 → 60 now: down
      rateOrder(9102, '0100 000 0002'), // Bosta has no history for him
      rateOrder(9103, ''), // no phone
      rateOrder(9104, '01000000004', { archived_at: '2026-12-21T10:00:00Z' }), // in the archive: never asked
      rateOrder(9105, '01000000005', { placed_at: '2026-07-01T10:00:00Z' }), // an old imported order (before LIVE_FROM): never asked
      rateOrder(9106, '01000000006', { bosta_rate: 50, bosta_rate_state: 'rated', bosta_rate_at: '2026-12-20T11:00:00Z' }), // rated already
    ],
    cs_customers: [{ id: CU1, phone: '01000000001', name: 'أ', created_from: 'orders', bosta_rate: 90, bosta_rate_state: 'rated', bosta_rate_at: '2026-12-01T10:00:00Z' }, { id: CU2, phone: '01000000002', name: 'ب', created_from: 'orders' }],
  }, { [RATE_URL]: { status: 200, body: { success: true, message: 'Done', data: { consigneesRanking: [{ consigneePhone: '+201000000001', deliverySuccessRate: 60 }] } } } });
  assertEquals((await call(deps, { action: 'bosta_rates' }, { jwt: 'jwt-ops' })).res.status, 401, 'the run is the admin\'s or the poke\'s');
  const { res, body } = await call(deps, { action: 'bosta_rates' });
  assertEquals(res.status, 200);
  const posts = woo.calls.filter((c) => c.method === 'POST');
  assertEquals(posts.length, 1, 'one call for every phone');
  assertEquals(posts[0].path, '/api/v2/consignee/ranking');
  assertEquals(posts[0].headers.authorization, RATE_KEY);
  assertEquals(posts[0].body, { phoneNumbers: ['+201000000001', '+201000000002'] });
  assertEquals([db.row('orders', 9101).bosta_rate, db.row('orders', 9101).bosta_rate_state, db.row('orders', 9101).bosta_rate_trend], [60, 'rated', 'down']);
  assertEquals([db.row('orders', 9102).bosta_rate, db.row('orders', 9102).bosta_rate_state, db.row('orders', 9102).bosta_rate_trend], [null, 'new', null]);
  assertEquals(db.row('orders', 9103).bosta_rate_state, 'none');
  assertEquals([db.row('orders', 9104).bosta_rate_at ?? null, db.row('orders', 9105).bosta_rate_at ?? null, db.row('orders', 9104).bosta_rate_tries, db.row('orders', 9105).bosta_rate_tries], [null, null, 0, 0], 'the archive and the old orders are never asked');
  assertEquals(db.row('orders', 9106).bosta_rate, 50, 'an order keeps the rate it took');
  assertEquals([db.row('cs_customers', CU1).bosta_rate, db.row('cs_customers', CU1).bosta_rate_trend], [60, 'down'], 'the customer: the latest and its arrow');
  assertEquals(db.row('cs_customers', CU2).bosta_rate_state, 'new');
  assertEquals(body.counts.orders, 3);
  assertEquals([body.counts.rated, body.counts.new, body.counts.none, body.counts.calls, body.counts.failed_calls], [1, 1, 1, 1, 0]);
  const log = db.rows('woo_sync_log').filter((r: any) => r.action === 'bosta_rates');
  assertEquals(log.length, 1); assertEquals(log[0].result, 'ok');
  assertEquals(JSON.stringify(log).includes('01000000'), false, 'no phone in the log');
  // a second run finds nothing waiting: no call, no log row
  await call(deps, { action: 'bosta_rates' });
  assertEquals(woo.calls.filter((c) => c.method === 'POST').length, 1);
  assertEquals(db.rows('woo_sync_log').filter((r: any) => r.action === 'bosta_rates').length, 1);
  assertEquals(woo.calls.some((c) => c.path.includes('wc/v3')), false, 'the site is never touched');
});

Deno.test('bosta_rates: Bosta not answering counts a try and the order waits; the last try is «failed»; an answer of another shape is a failure, never «new»', async () => {
  const { db, deps } = rateSetup({ orders: [rateOrder(9201, '01000000011'), rateOrder(9202, '01000000012', { bosta_rate_tries: 5 })] },
    { [RATE_URL]: { status: 200, body: { success: true, data: { ranking: [] } } } });
  const { body } = await call(deps, { action: 'bosta_rates' });
  assertEquals(body.result, 'error'); assertEquals(body.reason, 'shape');
  assertEquals([db.row('orders', 9201).bosta_rate_at, db.row('orders', 9201).bosta_rate_tries, db.row('orders', 9201).bosta_rate_state], [null, 1, null], 'waits for the next run');
  assertEquals([db.row('orders', 9202).bosta_rate_state, db.row('orders', 9202).bosta_rate_tries], ['failed', 6], 'the last try ends it');
  assertEquals(db.rows('woo_sync_log').find((r: any) => r.action === 'bosta_rates')?.result, 'error', '«وجود عطل» reads it');
});

Deno.test('bosta_rates: a 401 with a key the neutral read takes is «refused» (Bosta closed the route to the key), with the read refused too it is the key — marked once an hour', async () => {
  const one = rateSetup({ orders: [rateOrder(9301, '01000000021')] }, { [RATE_URL]: { status: 401, body: { success: false, message: 'Unauthorized' } }, 'GET /api/v2/pickup-locations': { status: 200, body: { success: true, data: { list: [] } } } });
  const a = await call(one.deps, { action: 'bosta_rates' });
  assertEquals(a.body.reason, 'refused');
  assertEquals((await one.db.from('sync_state').select('value').eq('key', 'bosta_bad_key').maybeSingle()).data, null, 'the key is not marked');
  const two = rateSetup({ orders: [rateOrder(9302, '01000000022')] }, { [RATE_URL]: { status: 401, body: {} }, 'GET /api/v2/pickup-locations': { status: 401, body: {} } });
  const b = await call(two.deps, { action: 'bosta_rates' });
  assertEquals(b.body.reason, 'bad_key');
  const mark = (await two.db.from('sync_state').select('value').eq('key', 'bosta_bad_key').maybeSingle()).data;
  assert(mark && mark.value.digest, 'the key\'s mark (its digest, never the key)');
  const again = await call(two.deps, { action: 'bosta_rates' });
  assertEquals(again.body.reason, 'bad_key'); assertEquals(again.body.result, 'skipped', 'the poke does not call Bosta with it again within the hour');
});

Deno.test('bosta_rate: the customer-service panel asks once for a customer with no rate — by his phone, stored on him; asked again it answers from what is stored', async () => {
  const { db, woo, deps } = rateSetup({ cs_customers: [
    { id: CU1, phone: '01000000031', name: 'أ', created_from: 'channel' },
    { id: CU2, phone: null, name: 'ب', created_from: 'channel' },
    { id: CU3, phone: '01000000033', name: 'ج', created_from: 'orders', merged_into: CU1 },
  ] }, { [RATE_URL]: { status: 200, body: { success: true, data: { consigneesRanking: [{ consigneePhone: '+201000000031', deliverySuccessRate: 72.5 }] } } } });
  assertEquals((await call(deps, { action: 'bosta_rate', customer_id: CU1 }, { jwt: 'jwt-pview' })).res.status, 401, 'cs.view is needed');
  assertEquals((await call(deps, { action: 'bosta_rate', customer_id: CU1 })).res.status, 401, 'a person\'s ask, never the secret');
  assertEquals((await call(deps, { action: 'bosta_rate', customer_id: 'x' }, { jwt: 'jwt-cs' })).res.status, 400);
  const first = await call(deps, { action: 'bosta_rate', customer_id: CU1 }, { jwt: 'jwt-cs' });
  assertEquals(first.res.status, 200);
  assertEquals([first.body.asked, first.body.rate, first.body.state], [true, 72.5, 'rated']);
  assertEquals(woo.calls.filter((c) => c.method === 'POST').map((c) => c.body), [{ phoneNumbers: ['+201000000031'] }]);
  assertEquals([db.row('cs_customers', CU1).bosta_rate, db.row('cs_customers', CU1).bosta_rate_state], [72.5, 'rated']);
  const second = await call(deps, { action: 'bosta_rate', customer_id: CU1 }, { jwt: 'jwt-csf' });
  assertEquals([second.body.asked, second.body.rate], [false, 72.5]);
  assertEquals(woo.calls.filter((c) => c.method === 'POST').length, 1, 'once');
  const merged = await call(deps, { action: 'bosta_rate', customer_id: CU3 }, { jwt: 'jwt-cs' });
  assertEquals([merged.body.id, merged.body.rate], [CU1, 72.5], 'a merged customer answers for the one he was merged into');
  const nophone = await call(deps, { action: 'bosta_rate', customer_id: CU2 }, { jwt: 'jwt-cs' });
  assertEquals([nophone.body.asked, nophone.body.state], [false, 'none']);
  assertEquals(woo.calls.filter((c) => c.method === 'POST').length, 1, 'no phone, no call');
  assertEquals(JSON.stringify(db.rows('woo_sync_log')).includes('0100000003'), false, 'no phone in the log');
});

Deno.test('bosta_rate: Bosta not answering stores nothing (the panel asks again next time); the 30-minute pull runs the waiting orders too', async () => {
  const { db, deps } = rateSetup({ cs_customers: [{ id: CU1, phone: '01000000041', name: 'أ', created_from: 'channel' }], orders: [rateOrder(9401, '01000000042')], woo_states: [] },
    { [RATE_URL]: { status: 500, body: {} }, 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: { success: true, data: [] } } });
  const r = await call(deps, { action: 'bosta_rate', customer_id: CU1 }, { jwt: 'jwt-cs' });
  assertEquals(r.res.status, 502);
  assertEquals(db.row('cs_customers', CU1).bosta_rate_at ?? null, null);
  const t = await call(deps, { action: 'bosta_track' });
  assertEquals(t.res.status, 200);
  assert(t.body.rates && t.body.rates.counts && t.body.rates.counts.orders === 1, 'the pull asked for the waiting order');
  assertEquals(db.row('orders', 9401).bosta_rate_tries, 1);
});

Deno.test('bosta_rates (decision 8): Bosta\'s «too many» (429) stops the run — the phones it did not ask count no try, the route rests (no call, no log row), and it is no fault', async () => {
  // 21 orders → two calls: the first answered, the second «too many»
  const orders = Array.from({ length: 21 }, (_, i) => rateOrder(9601 + i, '010000006' + String(i).padStart(2, '0')));
  let n = 0;
  const { db, woo, deps } = rateSetup({ orders }, { [RATE_URL]: (c: any) => (++n === 1
    ? { status: 200, body: { success: true, data: { consigneesRanking: c.body.phoneNumbers.map((p: string) => ({ consigneePhone: p, deliverySuccessRate: 80 })) } } }
    : { status: 429, body: { message: 'Too Many Requests' } }) });
  const { body } = await call(deps, { action: 'bosta_rates' });
  assertEquals([body.result, body.reason, body.counts.rated, body.counts.later, body.counts.waiting], ['ok', 'busy', 20, 1, 0]);
  assertEquals(db.row('orders', 9601).bosta_rate, 80);
  assertEquals([db.row('orders', 9621).bosta_rate_at ?? null, db.row('orders', 9621).bosta_rate_tries], [null, 0], 'not asked — no try counted');
  const mark = (await db.from('sync_state').select('value').eq('key', 'bosta_rate_busy').maybeSingle()).data;
  assert(mark && mark.value.at, 'the route is marked busy');
  assertEquals(db.rows('woo_sync_log').filter((r: any) => r.action === 'bosta_rates').map((r: any) => [r.result, r.detail.reason]), [['ok', 'busy']], 'no error row — «وجود عطل» does not read it');
  // while the mark stands: no call to Bosta and no log row
  const again = await call(deps, { action: 'bosta_rates' });
  assertEquals([again.body.result, again.body.reason], ['skipped', 'busy']);
  assertEquals(woo.calls.filter((c) => c.method === 'POST').length, 2);
  assertEquals(db.rows('woo_sync_log').filter((r: any) => r.action === 'bosta_rates').length, 1);
  // nothing answered before the 429: «skipped», still no error row
  const one = rateSetup({ orders: [rateOrder(9631, '01000000631')] }, { [RATE_URL]: { status: 429, body: {} } });
  const r = await call(one.deps, { action: 'bosta_rates' });
  assertEquals([r.body.result, r.body.reason, one.db.row('orders', 9631).bosta_rate_tries], ['skipped', 'busy', 0]);
  assertEquals(one.db.rows('woo_sync_log').filter((x: any) => x.result === 'error').length, 0);
});

Deno.test('bosta_rates (decision 8): an old busy mark does not stop a run; a 5xx is «unreachable» (the fault says it retries by itself) and counts a try', async () => {
  const { db, woo, deps } = rateSetup({ orders: [rateOrder(9701, '01000000071')], sync_state: [{ key: 'bosta_rate_busy', value: { at: '2026-10-25T11:58:00.000Z' } }] }, { [RATE_URL]: { status: 503, body: {} } });
  const { body } = await call(deps, { action: 'bosta_rates' });
  assertEquals(woo.calls.filter((c) => c.method === 'POST').length, 1, 'the mark is two minutes old: Bosta is asked');
  assertEquals([body.result, body.reason], ['error', 'unreachable']);
  assertEquals(db.row('orders', 9701).bosta_rate_tries, 1);
});

Deno.test('bosta_rate (decision 8): a 429 answers «busy» and marks the route — the next ask calls no one while it stands; nothing stored, no error row', async () => {
  const { db, woo, deps } = rateSetup({ cs_customers: [{ id: CU1, phone: '01000000081', name: 'أ', created_from: 'channel' }, { id: CU2, phone: '01000000082', name: 'ب', created_from: 'channel' }] }, { [RATE_URL]: { status: 429, body: {} } });
  const a = await call(deps, { action: 'bosta_rate', customer_id: CU1 }, { jwt: 'jwt-cs' });
  assertEquals([a.res.status, a.body.error], [503, 'busy']);
  assertEquals(db.row('cs_customers', CU1).bosta_rate_at ?? null, null);
  const b = await call(deps, { action: 'bosta_rate', customer_id: CU2 }, { jwt: 'jwt-cs' });
  assertEquals([b.res.status, b.body.error], [503, 'busy']);
  assertEquals(woo.calls.filter((c) => c.method === 'POST').length, 1, 'no second call while busy');
  assertEquals(db.rows('woo_sync_log').filter((r: any) => r.result === 'error').length, 0);
});

Deno.test('bosta_rate_probe: the rate the site\'s plugin saved on each order (its meta, read from WooCommerce) next to ours — the admin or the sync secret, no phone in the answer', async () => {
  const { deps } = rateSetup({ orders: [
    rateOrder(9501, '01000000051', { bosta_rate: 85, bosta_rate_state: 'rated', bosta_rate_at: '2026-12-22T09:00:00Z' }),
    rateOrder(9502, '01000000052', { bosta_rate: null, bosta_rate_state: 'new', bosta_rate_at: '2026-12-22T09:00:00Z' }),
    rateOrder(9503, '01000000053', { bosta_rate: 40, bosta_rate_state: 'rated', bosta_rate_at: '2026-12-22T09:00:00Z' }),
  ] }, { 'GET wc/v3/orders': { body: [
    { id: 9501, meta_data: [{ key: 'bosta_consignee_ranking', value: { consigneePhone: '+201000000051', deliverySuccessRate: 85, isNewCustomer: false } }] },
    { id: 9502, meta_data: [{ key: 'bosta_consignee_ranking', value: { consigneePhone: '+201000000052', deliverySuccessRate: null, isNewCustomer: true } }] },
    { id: 9503, meta_data: [{ key: 'other', value: 'x' }] },
  ] } });
  assertEquals((await call(deps, { action: 'bosta_rate_probe' }, { jwt: 'jwt-cs' })).res.status, 401);
  assertEquals((await call(deps, { action: 'bosta_rate_probe', ids: [9501] })).res.status, 200, 'the sync secret may read it too (a check through pg_net)');
  const { res, body } = await call(deps, { action: 'bosta_rate_probe', ids: [9501, 9502, 9503] }, { jwt: 'jwt-admin' });
  assertEquals(res.status, 200);
  const by = Object.fromEntries(body.orders.map((o: any) => [o.order, o]));
  assertEquals([by[9501].plugin.rate, by[9501].ours.rate, by[9501].same], [85, 85, true]);
  assertEquals([by[9502].plugin.new, by[9502].ours.state, by[9502].same], [true, 'new', true]);
  assertEquals([by[9503].plugin, by[9503].same], [null, null], 'the plugin saved nothing on it');
  assertEquals(JSON.stringify(body).includes('01000000'), false, 'no phone in the answer');
  assertEquals(by[9501].bosta_now, undefined, 'Bosta is asked only with bosta: true');
});

Deno.test('bosta_rate_probe (decision 9): with bosta: true Bosta is asked now — every entry it lists for each order\'s phone (a phone listed twice shows both), no phone in the answer; never while the route rests', async () => {
  const { woo, deps } = rateSetup({ orders: [
    rateOrder(9511, '01000000061', { bosta_rate: 96.3, bosta_rate_state: 'rated', bosta_rate_at: '2026-12-22T09:00:00Z' }),
    rateOrder(9512, '01000000062', { bosta_rate: 50, bosta_rate_state: 'rated', bosta_rate_at: '2026-12-22T09:00:00Z' }),
  ] }, {
    'GET wc/v3/orders': { body: [{ id: 9511, meta_data: [] }, { id: 9512, meta_data: [] }] },
    [RATE_URL]: { status: 200, body: { success: true, data: { consigneesRanking: [{ consigneePhone: '+201000000061', deliverySuccessRate: 96.3 }, { consigneePhone: '+201000000061', deliverySuccessRate: 0 }] } } },
  });
  const { body } = await call(deps, { action: 'bosta_rate_probe', ids: [9511, 9512], bosta: true }, { jwt: 'jwt-admin' });
  const by = Object.fromEntries(body.orders.map((o: any) => [o.order, o]));
  assertEquals(by[9511].bosta_now, [96.3, 0], 'both entries, in Bosta\'s order');
  assertEquals(by[9512].bosta_now, [], 'not listed now');
  assertEquals(woo.calls.filter((c) => c.method === 'POST').map((c) => c.body), [{ phoneNumbers: ['+201000000061', '+201000000062'] }], 'one call');
  assertEquals(JSON.stringify(body).includes('01000000'), false, 'no phone in the answer');
  const rest = rateSetup({ orders: [rateOrder(9513, '01000000063', { bosta_rate: 1, bosta_rate_state: 'rated', bosta_rate_at: '2026-12-22T09:00:00Z' })], sync_state: [{ key: 'bosta_rate_busy', value: { at: '2026-10-25T11:59:30.000Z' } }] },
    { 'GET wc/v3/orders': { body: [{ id: 9513, meta_data: [] }] }, [RATE_URL]: { status: 200, body: { success: true, data: { consigneesRanking: [] } } } });
  const b = await call(rest.deps, { action: 'bosta_rate_probe', ids: [9513], bosta: true }, { jwt: 'jwt-admin' });
  assertEquals(b.body.orders[0].bosta_now, 'busy');
  assertEquals(rest.woo.calls.filter((c) => c.method === 'POST').length, 0, 'the route rests: no call');
});

// «تخيّل» decision 16 (Safwat 23 Dec «رقم ٣»): one coupon a fixed value on the cart — imagine-<min> (decision 22), a minimum spend of the value
Deno.test('imagine_coupons: one coupon a fixed value on the cart (made / updated), the prefix\'s strays to draft (never deleted), the switch in SQL; a person only; WOO_PUSH_ENABLED', async () => {
  const routes = {
    'GET wc/v3/coupons': { body: [{ id: 7, code: 'imagine-20000', status: 'publish' }, { id: 8, code: 'imagine-00000002', status: 'publish' }, { id: 9, code: 'summer', status: 'publish' }, { id: 10, code: 'imagine-winter', status: 'publish' }] },
    'POST wc/v3/coupons': (c: any) => ({ status: 201, body: { id: 70, code: c.body.code } }),
    'PUT wc/v3/coupons/7': () => ({ body: { id: 7 } }), 'PUT wc/v3/coupons/8': () => ({ body: { id: 8 } }),
  };
  const cfg = () => ({ on: true, sell: { discount: 5, coupon: null, whatsapp: '201040353675', tiers: [{ min: 10000, pct: 5 }, { min: 20000, pct: 8 }] } });
  const sets: boolean[] = [];
  const { woo, deps } = setup({ routes, env: PUSH_ON, rpc: { imagine_cfg: cfg, imagine_sell_coupon_set: (a: any) => { sets.push(a.p_on); return null; } } });
  assertEquals((await call(deps, { action: 'imagine_coupons' })).res.status, 401, 'never the sync secret');
  assertEquals((await call(deps, { action: 'imagine_coupons' }, { jwt: 'jwt-pview' })).res.status, 401, 'not an editor of «تخيّل»');
  const { body } = await call(deps, { action: 'imagine_coupons' }, { jwt: 'jwt-admin' });
  assertEquals([body.result, body.counts, body.coupon], ['ok', { made: 1, updated: 1, drafted: 1, failed: 0 }, 'imagine']);
  const post = woo.calls.find((c: any) => c.method === 'POST')!.body;
  assertEquals([post.code, post.discount_type, post.amount, post.individual_use, post.minimum_amount, post.product_ids], ['imagine-10000', 'percent', '5', true, '10000', []]);
  const puts = woo.calls.filter((c: any) => c.method === 'PUT').map((c: any) => [c.path, c.body.status]);
  assertEquals(puts, [['wc/v3/coupons/7', 'publish'], ['wc/v3/coupons/8', 'draft']]);
  assertFalse(woo.calls.some((c: any) => c.method === 'DELETE' || String(c.path).endsWith('/9') || String(c.path).endsWith('/10')), 'another coupon of the site never touched — «imagine-winter» only starts the same (decision 22)');
  assertEquals(sets, [true], 'only the coupon name, in SQL');
  const off = setup({ routes, rpc: { imagine_cfg: cfg } });
  assertEquals((await call(off.deps, { action: 'imagine_coupons' }, { jwt: 'jwt-admin' })).body.reason, 'push_disabled');
  assertEquals(off.woo.calls.length, 0);
});

// ---------------- Safwat 27 Dec (docs/superpowers/plans/2026-12-27-products-fixes.md decision 1): a slow site is asked, never guessed
const SLOW = { ...PUSH_ON, WOO_RECHECK_MS: '1' };
const timedOut = () => ({ error: new DOMException('Signal timed out.', 'TimeoutError') });
Deno.test('products_batch on a slow site: a batch with no answer is read back — what took the write is done, the rest alone is sent once more; the Arabic copies follow', async () => {
  const posts: any[] = []; const gets: any[] = [];
  const routes = {
    'POST wc/v3/products/batch': (c: any) => { posts.push(c.body.update); if (posts.length === 1) return timedOut(); return { body: { update: c.body.update.map((u: any) => wooProduct(u.id, 44, { ...u, categories: undefined })) } }; },
    'GET wc/v3/products': (c: any) => { gets.push(c.query); return { body: [wooProduct(501, 44, { status: 'draft', lang: 'en', translations: { ar: 601, en: 501 } }), wooProduct(502, 44, { status: 'publish', lang: 'en' })] }; },
  };
  const { woo, deps, db } = setup({ seed: prodSeed, routes: routes as any, env: SLOW });
  const { res, body } = await call(deps, { action: 'products_batch', update: [{ id: 501, status: 'draft' }, { id: 502, status: 'draft' }] }, { jwt: 'jwt-pedit' });
  assertEquals([res.status, body.counts, body.failed_ids, body.ar_failed_ids], [200, { updated: 2, failed: 0, translations: 1 }, [], []]);
  assertEquals(posts, [[{ id: 501, status: 'draft' }, { id: 502, status: 'draft' }], [{ id: 502, status: 'draft' }], [{ id: 601, status: 'draft' }]]);
  assertEquals([gets.length, gets[0].include, gets[0].status], [1, '501,502', 'any']);
  assertFalse(woo.calls.some((c) => c.method === 'DELETE'));
  assertEquals(db.rows('woo_sync_log').at(-1).result, 'ok');
});
Deno.test('products_batch: a site that never answers says which products are left; an Arabic copy that keeps its status is named — never «ok» in silence; five products a request', async () => {
  const down = setup({ seed: prodSeed, env: SLOW, routes: { 'POST wc/v3/products/batch': timedOut, 'GET wc/v3/products': timedOut } as any });
  const d = await call(down.deps, { action: 'products_batch', update: [{ id: 501, status: 'draft' }] }, { jwt: 'jwt-pedit' });
  assertEquals([d.res.status, d.body.counts.updated, d.body.failed_ids], [200, 0, [501]]);
  assertEquals([down.woo.calls.filter((c) => c.method === 'POST').length, down.db.rows('woo_sync_log').at(-1).result], [2, 'error'], 'twice, then left');
  const stay = setup({ seed: prodSeed, env: SLOW, routes: { 'POST wc/v3/products/batch': (c: any) => ({ body: { update: c.body.update.map((u: any) => wooProduct(u.id, 44, { ...u, ...(u.id === 601 ? { status: 'publish' } : {}) })) } }) } });
  const s = await call(stay.deps, { action: 'products_batch', update: [{ id: 501, status: 'draft' }] }, { jwt: 'jwt-pedit' });
  assertEquals([s.body.failed_ids, s.body.ar_failed_ids, stay.db.rows('woo_sync_log').at(-1).detail.ar_failed], [[], [501], 1]);
  const many = setup({ seed: prodSeed, env: SLOW, routes: { 'POST wc/v3/products/batch': (c: any) => ({ body: { update: c.body.update.map((u: any) => wooProduct(u.id, 44, u)) } }) } });
  await call(many.deps, { action: 'products_batch', update: Array.from({ length: 12 }, (_, i) => ({ id: 701 + i, status: 'draft' })) }, { jwt: 'jwt-pedit' });
  assertEquals(many.woo.calls.filter((c) => c.method === 'POST').map((c) => c.body.update.length), [5, 5, 2]);
});
Deno.test('product_save on a slow site: the write is found on the site, not sent twice; the Arabic copy the site refused is said (ar_failed)', async () => {
  const { woo, deps } = setup({ seed: prodSeed, env: SLOW, routes: { 'PUT wc/v3/products/501': timedOut, 'GET wc/v3/products/501': { body: wooProduct(501, 44, { status: 'draft', regular_price: '900.00' }) }, 'PUT wc/v3/products/601': { status: 400, body: { code: 'no' } } } as any });
  const r = await call(deps, { action: 'product_save', id: 501, fields: { status: 'draft', regular_price: '900' } }, { jwt: 'jwt-pedit' });
  assertEquals([r.res.status, r.body.result, r.body.ar_failed, woo.calls.filter((c) => c.method === 'PUT' && c.path.endsWith('/501')).length], [200, 'ok', true, 1]);
});

// SF-031 §3 — the styles on the site's own attribute: the product and its Arabic twin, every other attribute as it was,
// and `staging_only` refusing the whole batch **before any write** on a site that is not `https://stage.`
Deno.test('SF-031 products_batch styles: pa_style on the product and its Arabic twin; a site that is not stage. refuses staging_only with nothing written', async () => {
  const routes = {
    'GET wc/v3/products/attributes': { body: [{ id: 14, slug: 'pa_style' }] },
    'POST wc/v3/products/batch': (c: any) => ({ body: { update: c.body.update.map((u: any) => wooProduct(u.id, 44, {
      attributes: [{ id: 12, name: 'Color', options: ['Red'], visible: true, variation: false }] })) } }),
    'GET wc/v3/products/601': { body: wooProduct(601, 44, { lang: 'ar', attributes: [{ id: 12, name: 'اللون', options: ['أحمر'], visible: true, variation: false }] }) },
    'PUT wc/v3/products/501': { body: wooProduct(501, 44) },
    'PUT wc/v3/products/601': { body: wooProduct(601, 44) },
  };
  const stage = { ...PUSH_ON, WOO_URL: 'https://stage.woo.test' };
  const { woo, deps } = setup({ seed: prodSeed, routes, env: stage });
  const { res, body } = await call(deps, { action: 'products_batch', staging_only: true,
    update: [{ id: 501, styles: ['Rustic', 'Modern'], styles_ar: ['روستيك', 'عصري'] }] }, { jwt: 'jwt-pedit' });
  assertEquals(res.status, 200);
  assertEquals(body.style_attr, 'ok');
  // the product: pa_style with the two names, and the colour attribute it already had is still there
  const enPut = woo.calls.find((c) => c.method === 'PUT' && c.path === 'wc/v3/products/501');
  assertEquals(enPut?.body?.attributes, [
    { id: 12, position: 0, visible: true, variation: false, options: ['Red'] },
    { id: 14, position: 1, visible: true, variation: false, options: ['Rustic', 'Modern'] },
  ]);
  // the Arabic twin: the same styles in Arabic, and its own colour kept
  const arPut = woo.calls.find((c) => c.method === 'PUT' && c.path === 'wc/v3/products/601');
  assertEquals(arPut?.body?.attributes?.at(-1), { id: 14, position: 1, visible: true, variation: false, options: ['روستيك', 'عصري'] });
  assertEquals(arPut?.body?.attributes?.[0]?.options, ['أحمر']);

  // a site that is not stage.: the whole batch is refused and the site is not called once
  const live = setup({ seed: prodSeed, routes, env: ENV });
  const before = live.woo.calls.length;
  const refused = await call(live.deps, { action: 'products_batch', staging_only: true, update: [{ id: 501, styles: ['Rustic'] }] }, { jwt: 'jwt-pedit' });
  assertEquals(refused.res.status, 409);
  assertEquals(refused.body.error, 'staging_only');
  assertEquals(live.woo.calls.length, before, 'a refused batch wrote nothing');

  // a fourth style, or an empty one, is a bad field — refused before any write
  for (const bad of [{ styles: ['a', 'b', 'c', 'd'] }, { styles: ' , ' }]) {
    const again = setup({ seed: prodSeed, routes, env: stage });
    const n = again.woo.calls.length;
    assertEquals((await call(again.deps, { action: 'products_batch', update: [{ id: 501, ...bad }] }, { jwt: 'jwt-pedit' })).res.status, 400, JSON.stringify(bad));
    assertEquals(again.woo.calls.length, n);
  }
});
