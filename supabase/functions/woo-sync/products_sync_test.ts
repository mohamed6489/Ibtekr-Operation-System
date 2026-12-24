// deno-lint-ignore-file no-explicit-any
// No product of the site is lost (docs/superpowers/plans/2026-12-24-products-sync.md): the pulls and the numbers' check against a site that
// answers as WooCommerce does (../_test/woo-site.ts). The defect these tests hold: `modified_after` was sent as «…Z», the site turned it
// into its own time, and every run that started from a saved cursor jumped over the two (three in summer) hours after it.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import { ENV, NOW, STATUS_MAP, fakeDb, fakeWoo, vendorRow, wooOrder, wooProduct } from '../_test/fakes.ts';
import { comparedAs, siteItem, siteList } from '../_test/woo-site.ts';

const SECRET = 'sync-test-secret';
type Row = Record<string, any>;
type Opts = { seed?: Record<string, any[]>; routes?: Record<string, any>; now?: string };

function setup({ seed = {}, routes = {}, now = NOW }: Opts = {}) {
  let clock = now;
  const db = fakeDb({ status_map: STATUS_MAP, vendors: [vendorRow(44)], ...seed }, { rpc: { sync_secret_matches: ({ candidate }: any) => candidate === SECRET } });
  const woo = fakeWoo(routes);
  const deps: any = { env: { ...ENV }, fetch: woo.fetch, db, now: () => clock };
  return { db, woo, deps, at: (iso: string) => { clock = iso; }, later: (ms: number) => { clock = new Date(Date.parse(clock) + ms).toISOString(); } };
}
async function call(deps: any, body: unknown) {
  const res = await handler(new Request('https://fn.test/woo-sync', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-secret': SECRET }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
const LIST = 'GET wc/v3/products';
const PULL = { action: 'products' };
const gmt = (ms: number) => new Date(ms).toISOString().slice(0, 19);
const product = (id: number, modified: string, extra: Row = {}): Row => wooProduct(id, 44, { lang: 'en', date_modified_gmt: modified, attributes: [], ...extra });
// the mirror's row of a product, as the sync left it
const held = (p: Row, extra: Row = {}): Row => ({ id: p.id, name: p.name, lang: p.lang, type: p.type, status: p.status, woo_modified_at: `${p.date_modified_gmt}+00:00`, photos: [], attrs: {}, ...extra });
const ids = (list: Row[]) => list.map((r) => r.id).sort((a, b) => a - b);
const state = (db: any, key: string) => db.row('sync_state', key, 'key')?.value;
const cursorAt = (cursor: string, key = 'products') => ({ key, value: { cursor, done: true } });
const written = (db: any) => db.writes('products').map((w: any) => (w.rows ? ids(w.rows) : w.patch));

// the products' three cursors, at 08:00 of 24 Dec
const quiet = ['products', 'products_ar', 'products_trash'].map((k) => cursorAt('2026-12-24T08:00:00Z', k));

// ---------------------------------------------------------------- the pull

Deno.test('the site itself: a date that names its zone means the site\'s own time — two hours later in winter, three in summer; a date with none is taken as it is', () => {
  assertEquals([comparedAs('2026-11-03T15:32:41Z'), comparedAs('2026-07-15T09:00:00Z'), comparedAs('2026-11-03T15:32:41')], ['2026-11-03T17:32:41', '2026-07-15T12:00:00', '2026-11-03T15:32:41']);
});

Deno.test('24 Dec: the products changed in the two hours after the cursor come in (the gap of 3 Nov: 15:33:45 → 15:55:48 after a cursor of 15:32:41)', async () => {
  const site = [product(1, '2026-11-03T15:33:45'), product(2, '2026-11-03T15:55:48'), product(3, '2026-11-03T18:14:05')];
  const { db, woo, deps } = setup({ routes: { [LIST]: siteList(() => site) }, seed: { sync_state: [cursorAt('2026-11-03T15:32:41Z')] }, now: '2026-11-19T14:01:00.000Z' });
  assertEquals((await call(deps, PULL)).res.status, 200);
  assertEquals(ids(db.rows('products')), [1, 2, 3]);
  assertEquals(woo.calls[0].query.modified_after, '2026-11-03T15:32:41', 'UTC, with no zone on it');
});

Deno.test('24 Dec: the orders had the same gap — one changed 34 minutes after the cursor, that no delivery brought', async () => {
  const site = [wooOrder({ id: 1002, number: '1002', date_modified_gmt: '2026-12-24T13:13:45', meta_data: [{ key: '_dokan_vendor_id', value: '44' }] })];
  const { db, deps } = setup({ routes: { 'GET wc/v3/orders': siteList(() => site) }, seed: { sync_state: [cursorAt('2026-12-24T12:39:25Z', 'orders')] }, now: '2026-12-24T13:30:00.000Z' });
  await call(deps, { action: 'orders' });
  assertEquals([ids(db.rows('orders')), state(db, 'orders').cursor], [[1002], '2026-12-24T13:13:45Z']);
});

Deno.test('many products of the very same second over four pages, the site giving that second another order at every request: each comes in, none is lost', async () => {
  const same = '2026-11-03T15:50:13';
  const site = [...Array.from({ length: 330 }, (_, i) => product(1000 + i, same)), product(5000, '2026-11-03T15:50:14')];
  const { db, woo, deps } = setup({ routes: { [LIST]: siteList(() => site, { ties: true }) } });
  const { body } = await call(deps, PULL);
  assertEquals(ids(db.rows('products')), ids(site));
  assertEquals([body.counts.products.products, body.counts.products.pages, body.counts.products.done], [331, 4, true]);
  assert(woo.calls.every((c) => c.query.orderby === 'id' && c.query.order === 'asc'), 'read in the order of the ids: no two share one');
});

Deno.test('a run that is cut in the middle: the next one goes on from where it stopped — every product is in, though one of the first page left the list meanwhile', async () => {
  // 3 Nov as it was: a change every 25 seconds from 14:41, over 5 pages; the run dies on page 3 (the 150 seconds / the site not answering)
  const t0 = Date.parse('2026-11-03T14:41:00Z');
  const site = Array.from({ length: 450 }, (_, i) => product(10_000 - i, gmt(t0 + i * 25_000)));
  let cut = true;
  const { db, woo, deps, at } = setup({ routes: { [LIST]: siteList(() => site, { before: (c) => (cut && c.query.page === '3' && !c.query.lang ? { error: new TypeError('connection closed') } : undefined) }) }, now: '2026-11-19T14:00:39.000Z' });
  assertEquals((await call(deps, PULL)).res.status, 502);
  assertEquals(db.rows('products').length, 200);
  assertEquals([state(db, 'products').done, state(db, 'products').window.page], [false, 3], 'its place is kept, the cursor has not moved');
  assertEquals(state(db, 'products').cursor ?? null, null);
  Object.assign(site.find((p) => p.id === 9551)!, { status: 'trash', date_modified_gmt: '2026-11-19T14:05:00' }); // the first product of page 1: page 3 begins a product later now
  cut = false; at('2026-11-19T14:16:55.000Z'); woo.calls.length = 0;
  assertEquals((await call(deps, PULL)).res.status, 200);
  assertEquals(woo.calls.filter((c) => !c.query.lang).map((c) => c.query.page), ['2', '3', '4', '5'], 'from a page back');
  assertEquals([ids(db.rows('products')), db.row('products', 9551).status], [ids(site), 'trash'], 'all 450');
  assertEquals([state(db, 'products').cursor, state(db, 'products').done, state(db, 'products').window ?? null], ['2026-11-03T17:48:05Z', true, null]);
});

Deno.test('a product saved again while the pages are read costs no other its place, and comes again itself with the next run', async () => {
  const site = Array.from({ length: 250 }, (_, i) => product(100 + i, gmt(Date.parse('2026-11-03T14:41:00Z') + i * 1000)));
  const again = { name: 'اتعدّل', date_modified_gmt: '2026-11-19T14:00:41' }; // between page 1 and page 2: sorted by the change it left page 1, and page 2 began a product later
  const { db, deps, at } = setup({ routes: { [LIST]: siteList(() => site, { before: (c) => { if (c.query.page === '2' && !c.query.lang) Object.assign(site[0], again); } }) }, now: '2026-11-19T14:00:39.000Z' });
  await call(deps, PULL);
  assertEquals([ids(db.rows('products')), db.row('products', 100).name], [ids(site), 'منتج 100']);
  at('2026-11-19T14:30:39.000Z');
  await call(deps, PULL);
  assertEquals(db.row('products', 100).name, 'اتعدّل');
});

Deno.test('a page the site gives short (an item it cannot load is left out) is not the end of the list', async () => {
  const site = Array.from({ length: 250 }, (_, i) => product(100 + i, '2026-11-03T14:41:00'));
  const list = siteList(() => site);
  const { db, deps } = setup({ routes: { [LIST]: (c: any) => { const r = list(c); return { ...r, body: (r.body as Row[]).filter((p) => p.id !== 120) }; } } });
  const { body } = await call(deps, PULL);
  assertEquals([body.counts.products.pages, ids(db.rows('products'))], [3, ids(site.filter((p) => p.id !== 120))]);
});

Deno.test('what the webhook brought already is not written again; saved in the minute before the run it is read once more, then a quiet run writes nothing (usage plan decisions 19 / 22)', async () => {
  const site = [product(1, '2026-12-24T08:40:00'), product(2, '2026-12-24T08:59:50')];
  const { db, deps, at } = setup({ routes: { [LIST]: siteList(() => site) }, seed: { products: [held(site[0])], sync_state: quiet }, now: '2026-12-24T09:00:00.000Z' });
  await call(deps, PULL);
  assertEquals([written(db), state(db, 'products').cursor], [[[2]], '2026-12-24T08:59:00Z'], 'a minute before the run began, at the latest');
  site.push(product(3, '2026-12-24T08:59:50')); // the same second as 2, there only after the page was read
  at('2026-12-24T09:30:00.000Z');
  await call(deps, PULL);
  assertEquals([written(db), state(db, 'products').cursor], [[[2], [3]], '2026-12-24T08:59:50Z']);
  at('2026-12-24T09:45:00.000Z');
  const before = db.writes().length;
  await call(deps, PULL);
  assertEquals(db.writes().slice(before).map((w: any) => w.table), ['woo_sync_log'], 'the run\'s own row');
});

// ---------------------------------------------------------------- the numbers' check

// a site of 950 products in both languages — 10 pages of ids — and a mirror of it with one of every kind of difference
function shop() {
  const site = Array.from({ length: 950 }, (_, i) => product(1000 + i, '2026-11-01T10:00:00', { lang: i % 2 ? 'ar' : 'en', status: i % 50 === 0 ? 'draft' : 'publish' }));
  const by = (id: number) => site.find((p) => p.id === id)!;
  const lacks = [1002, 1003, 1050, 1501, 1502, 1940]; // three of page 1, two of page 6, one of page 10 (1050 a draft)
  Object.assign(by(1700), { status: 'trash', date_modified_gmt: '2026-12-01T08:00:00' }); // in the trash there, nobody told
  Object.assign(by(1010), { name: 'اسم جديد', date_modified_gmt: '2026-12-02T08:00:00' }); // changed there, nobody told
  by(1020).status = 'pending'; // and one whose status alone was turned, its date as it was
  const mirror = [
    ...site.filter((p) => !lacks.includes(p.id)).map((p) => ([1010, 1020, 1700].includes(p.id) ? held({ ...p, name: 'قديم', status: 'publish', date_modified_gmt: '2026-11-01T10:00:00' }) : held(p))),
    held(product(900, '2026-10-01T10:00:00')), // the site deleted it for good
    held(product(901, '2026-10-01T10:00:00', { status: 'trash' }), { trashed_at: '2026-10-02T10:00:00+00:00' }), // and this one after its trash was known here
    held(product(1951, '2026-11-01T10:00:00', { type: 'variation', lang: null })), // a variation: no product of the list
  ];
  const routes = (o = {}) => ({ [LIST]: siteList(() => site, o), ...Object.fromEntries([900, 901, 1700, 1951].map((id) => [`${LIST}/${id}`, siteItem(() => site, id)])) });
  return { site, mirror, routes };
}
const published = (list: Row[]) => list.filter((p) => p.status === 'publish' && !p.trashed_at && p.type !== 'variation').length;
const checks = (woo: any) => woo.calls.filter((c: any) => c.query._fields);

Deno.test('full + dry: how many are missing, by language and status, and what the mirror holds that the site does not — read only: nothing written, no product read whole, no place kept', async () => {
  const { mirror, routes } = shop();
  const { db, woo, deps } = setup({ routes: routes(), seed: { products: mirror } });
  const { res, body } = await call(deps, { ...PULL, full: true, dry: true });
  assertEquals([res.status, body.dry], [200, true]);
  assertEquals(body.counts, { listed: 949, missing: { 'en publish': 3, 'ar publish': 2, 'en draft': 1 }, no_language: 0, changed: 2, absent: 2, pulled: 0, trashed: 1, gone: [900], failed: 0, done: true });
  assertEquals(db.writes(), []);
  assertEquals(checks(woo).map((c: any) => c.query.page), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  assert(woo.calls.every((c) => c.query._fields === 'id,status,lang,date_modified_gmt' || /\/(900|1700)$/.test(c.path)), 'the ids, and the two the list does not have by their own number');
  assert(woo.calls.every((c) => c.method === 'GET'));
});

Deno.test('full: the missing come in and only they are read whole, with the two at another version; the trash and the deletion follow the site; the same numbers after it, and a second run writes no product', async () => {
  const { site, mirror, routes } = shop();
  const { db, woo, deps } = setup({ routes: routes(), seed: { products: mirror } });
  assert(published(mirror) !== published(site));
  const { body } = await call(deps, { ...PULL, full: true });
  assertEquals([body.counts.pulled, body.counts.changed, body.counts.trashed, body.counts.gone, body.counts.failed, body.counts.done], [9, 2, 1, [900], 0, true]);
  assertEquals(woo.calls.filter((c) => c.query.include).map((c) => c.query.include), ['1002,1003,1010,1020,1050', '1501,1502', '1940']);
  assertEquals(written(db), [[1002, 1003, 1010, 1020, 1050], { status: 'trash', trashed_at: NOW }, [1501, 1502, 1700], [1940]], 'one statement for the products of a stretch');
  assert(woo.calls.every((c) => c.method === 'GET'), 'nothing is written on the site');
  assertEquals(published(db.rows('products')), published(site), 'the published here = the published there');
  assertEquals([1002, 1010, 1700, 900, 901, 1951].map((id) => [db.row('products', id).name, db.row('products', id).status]),
    [['منتج 1002', 'publish'], ['اسم جديد', 'publish'], ['منتج 1700', 'trash'], ['منتج 900', 'trash'], ['منتج 901', 'trash'], ['منتج 1951', 'publish']]);
  assertEquals(state(db, 'products_full'), { page: 1, after: 0, last_run: NOW });
  assertEquals(db.rows('woo_sync_log').map((l: any) => [l.entity, l.action, l.result, l.detail.missing]), [['products', 'full', 'ok', { 'en publish': 3, 'ar publish': 2, 'en draft': 1 }]]);
  const before = db.writes('products').length;
  const again = await call(deps, { ...PULL, full: true });
  assertEquals([again.body.counts.missing, again.body.counts.changed, again.body.counts.absent, db.writes('products').length - before], [{}, 0, 0, 0]);
});

Deno.test('a product WPML gave no language («published» in the admin, «page not found» to a customer) stays out and is counted, by hand and by itself; one the mirror holds follows the site; it comes in the day it has a language', async () => {
  const old = '2026-11-01T10:00:00';
  const site = [product(1, old), product(2, old, { lang: 'ar' }), product(3, old, { lang: null }), product(4, old, { lang: null, status: 'draft' }), product(5, '2026-12-02T08:00:00', { lang: null, name: 'اسم جديد' })];
  const { db, deps, at } = setup({ routes: { [LIST]: siteList(() => site) }, seed: { products: [held(product(1, old)), held(product(5, old, { lang: null }))], sync_state: quiet } });
  const dry = await call(deps, { ...PULL, full: true, dry: true });
  assertEquals([dry.body.counts.missing, dry.body.counts.no_language, dry.body.counts.changed], [{ 'ar publish': 1 }, 2, 1]);
  const { body } = await call(deps, { ...PULL, full: true });
  assertEquals([body.counts.pulled, body.counts.no_language, ids(db.rows('products')), db.row('products', 5).name], [2, 2, [1, 2, 5], 'اسم جديد']);
  at('2026-12-24T10:16:00.000Z');
  assertEquals((await call(deps, PULL)).body.counts.products.check, { listed: 5, pulled: 0, gone: 0 });
  site[2].lang = 'ar'; // the team gave it one on the site: its last change stays as it was
  at('2026-12-24T11:16:00.000Z');
  assertEquals([(await call(deps, PULL)).body.counts.products.check, ids(db.rows('products'))], [{ listed: 5, pulled: 1, gone: 0 }, [1, 2, 3, 5]]);
});

Deno.test('a product with no language alone in the last stretch (a copy made a minute ago in the admin) stays out too: the mirror knows the shop has languages', async () => {
  const site = [...Array.from({ length: 400 }, (_, i) => product(1000 + i, '2026-11-01T10:00:00')), product(9000, '2026-12-24T08:50:00', { lang: null, status: 'draft' })];
  const { db, deps } = setup({ routes: { [LIST]: siteList(() => site) }, seed: { products: site.slice(0, 400).map((p) => held(p)) } });
  const { body } = await call(deps, { ...PULL, full: true });
  assertEquals([body.counts.listed, body.counts.missing, body.counts.no_language, db.row('products', 9000) ?? null], [401, {}, 1, null]);
});

Deno.test('a shop with no languages at all: no product names one, and the missing ones come in', async () => {
  const site = [1, 2, 3].map((id) => product(id, '2026-11-01T10:00:00', { lang: undefined }));
  const { db, deps } = setup({ routes: { [LIST]: siteList(() => site) }, seed: { products: [held(site[0])] } });
  const { body } = await call(deps, { ...PULL, full: true });
  assertEquals([body.counts.missing, body.counts.no_language, ids(db.rows('products'))], [{ publish: 2 }, 0, [1, 2, 3]]);
});

Deno.test('full, on a site that does not answer for a product it left out of the list: nothing is marked here and the place stays — only WooCommerce\'s own «Invalid ID.» says a product is gone', async () => {
  for (const reply of [{ status: 500, body: { code: 'internal_server_error' } }, { status: 404, body: { code: 'rest_no_route' } }, { status: 401, body: { code: 'woocommerce_rest_cannot_view' } }]) {
    const { mirror, routes } = shop();
    const { db, deps } = setup({ routes: { ...routes(), [`${LIST}/900`]: reply }, seed: { products: mirror } });
    assertEquals((await call(deps, { ...PULL, full: true })).res.status, 502);
    assertEquals([db.writes('products').length, db.writes('sync_state').length, db.row('products', 900).status], [0, 0, 'publish']);
  }
});

Deno.test('full, on a slow site: it stops before the gateway gives up and says where to call it again from', async () => {
  const { site, mirror, routes } = shop();
  const { db, woo, deps, later } = setup({ routes: {}, seed: { products: mirror } });
  Object.assign(deps, { fetch: fakeWoo(routes({ before: (c: any) => { if (c.query._fields) later(10_000); } })).fetch }); // ten seconds a page of ids
  const first = await call(deps, { ...PULL, full: true });
  assertEquals([first.body.counts.done, first.body.counts.next, first.body.counts.listed], [false, { page: 9, after: 1800 }, 800]);
  assertEquals([state(db, 'products_full').page, state(db, 'products_full').after], [9, 1800]);
  const rest = await call(deps, { ...PULL, full: true, ...first.body.counts.next });
  assertEquals([rest.body.counts.done, rest.body.counts.listed, published(db.rows('products'))], [true, 149, published(site)]);
  assertEquals(woo.calls.length, 0);
});

Deno.test('by itself: a stretch an hour from where it stopped, once a person ran it — a deploy alone brings nothing; what it finds comes in and has a row in the log, a stretch with nothing new writes its place alone', async () => {
  const { site, mirror, routes } = shop();
  const never = setup({ routes: routes(), seed: { products: mirror, sync_state: quiet }, now: '2026-12-24T09:16:00.000Z' });
  await call(never.deps, PULL);
  assertEquals([checks(never.woo).length, never.db.writes('products').length], [0, 0]);

  const { db, woo, deps, at } = setup({ routes: routes(), seed: { products: mirror, sync_state: [...quiet, { key: 'products_full', value: { page: 1, after: 0, last_run: 'earlier' } }] } });
  const run = async (time: string) => { at(`2026-12-24T${time}:00.000Z`); woo.calls.length = 0; const { body } = await call(deps, PULL); return [checks(woo).map((c: any) => Number(c.query.page)), body.counts.products.check ?? null]; };
  for (const other of ['09:00', '09:30', '09:45']) assertEquals(await run(other), [[], null], 'the other three runs of the hour: none');
  assertEquals(await run('10:16'), [[1, 2, 3, 4], { listed: 400, pulled: 5, gone: 1 }]);
  assertEquals([state(db, 'products_full').page, state(db, 'products_full').after], [5, 1399]);
  assertEquals(await run('11:16'), [[5, 6, 7, 8], { listed: 400, pulled: 3, gone: 0 }]);
  assertEquals(await run('12:16'), [[9, 10], { listed: 149, pulled: 1, gone: 0 }]);
  assertEquals(published(db.rows('products')), published(site));
  const own = () => db.rows('woo_sync_log').filter((l: any) => l.action === 'check').length;
  assertEquals([own(), state(db, 'products_full').page], [3, 1], 'the round ended: the next one starts from the first page');
  const before = db.writes().length;
  assertEquals(await run('13:16'), [[1, 2, 3, 4], { listed: 400, pulled: 0, gone: 0 }]);
  assertEquals([db.writes().slice(before).map((w: any) => w.table), own()], [['sync_state', 'woo_sync_log'], 3], 'its place, and the pull\'s own row');
});

Deno.test('by itself, on a site that does not answer: the pull is not failed, the place stays, the log says it', async () => {
  const { mirror, routes } = shop();
  const { db, deps } = setup({ routes: routes({ before: (c: any) => (c.query._fields ? { status: 500, body: { code: 'internal_server_error' } } : undefined) }),
    seed: { products: mirror, sync_state: [...quiet, { key: 'products_full', value: { page: 5, after: 1399, last_run: 'earlier' } }] }, now: '2026-12-24T09:16:00.000Z' });
  const { res, body } = await call(deps, PULL);
  assertEquals([res.status, body.counts.products.check, state(db, 'products_full').page, db.writes('products').length], [200, 'error', 5, 0]);
  assertEquals(db.rows('woo_sync_log').map((l: any) => [l.action, l.result]), [['check', 'error'], ['sync', 'ok']]);
});
