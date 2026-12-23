// deno-lint-ignore-file no-explicit-any
// imagine handler tests (docs/superpowers/plans/2026-12-23-imagine.md, phase 1): the page off / on, the room's published looks best fit
// first with the products' public fields only (no vendor, no commission, no raw), a piece taken off the site leaves the look and a look
// with no piece left leaves the list, the Arabic name from the translation, the request limit (429), and the anonymous counts.
// The fake database of ../_test/fakes.ts; no network.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { callerOf, handler, ipKey } from './index.ts';
import { ENV, NOW, fakeDb, vendorId, vendorRow } from '../_test/fakes.ts';

const CFG = {
  on: true,
  rooms: [{ v: 'living', ar: 'غرفة معيشة' }, { v: 'bedroom', ar: 'غرفة نوم' }],
  styles: [{ v: 'boho', ar: 'بوهيمي' }, { v: 'modern', ar: 'حديث' }],
  colors: [{ v: 'warm', ar: 'دافي' }],
  budgets: [{ v: 'value', ar: 'اقتصادي', min: 0, max: 10000 }, { v: 'premium', ar: 'فاخر', min: 10000, max: null }],
};
const prod = (id: number, extra: any = {}) => ({ id, name: 'Piece ' + id, price: 1000 * (id % 10 || 1), image_url: `https://ibtekr.club/wp-content/uploads/${id}.jpg`,
  permalink: `https://ibtekr.club/product/p-${id}/`, status: 'publish', stock_status: 'instock', vendor_id: vendorId(7), raw: { cost: 1 }, ...extra });
const look = (id: string, extra: any = {}) => ({ id, title: 'لوك ' + id, room: 'living', styles: ['boho'], colors: ['warm'], image_path: `looks/${id}.jpg`, status: 'pub', sort: 0,
  items: [{ id: 101, x: 40, y: 60 }], ...extra });
const L1 = '00000000-0000-4000-8000-0000000000a1', L2 = '00000000-0000-4000-8000-0000000000a2', L3 = '00000000-0000-4000-8000-0000000000a3', L4 = '00000000-0000-4000-8000-0000000000a4';

function setup(opts: { on?: boolean; busy?: boolean; push?: boolean; tiers?: any } = {}) {
  const counts: any[] = []; const tags: string[] = [];
  const db = fakeDb({
    vendors: [vendorRow(7)],
    products: [prod(101, { translation_ids: { ar: 201 } }), prod(201, { name: 'كنبة بامبو', lang: 'ar' }), prod(102), prod(103, { status: 'draft' }), prod(104, { stock_status: 'outofstock' })],
    imagine_looks: [
      look(L1, { styles: ['modern'], colors: [], sort: 0, items: [{ id: 101, x: 40, y: 60 }, { id: 102, x: 10, y: 10 }] }),
      look(L2, { sort: 1, items: [{ id: 101, x: 50, y: 50 }, { id: 104 }] }),
      look(L3, { sort: 2, items: [{ id: 103 }] }), // its only piece is off the site
      look(L4, { room: 'bedroom' }),
      look('00000000-0000-4000-8000-0000000000a5', { status: 'draft' }),
    ],
  }, {
    rpc: {
      imagine_rate_take: ({ p_tag }: any) => { tags.push(p_tag); return !opts.busy; },
      imagine_public: () => (opts.on === false ? { on: false } : opts.tiers ? { ...CFG, sell: { discount: 5, tiers: opts.tiers } } : CFG),
      imagine_count: (a: any) => { counts.push([a.p_kind, a.p_key]); return true; },
    },
    storage: { [`imagine/looks/${L1}.jpg`]: new Uint8Array([1]), [`imagine/looks/${L2}.jpg`]: new Uint8Array([1]), [`imagine/looks/${L3}.jpg`]: new Uint8Array([1]), [`imagine/looks/${L4}.jpg`]: new Uint8Array([1]) },
  });
  const posts: any[] = [];
  const woo = async () => ({ env: { WOO_PUSH_ENABLED: opts.push === false ? '0' : '1' }, api: { post: async (path: string, body: any) => { posts.push([path, body]); return { id: 1 }; } } });
  const deps = { env: { ...ENV, IMAGINE_SALT: 'salt' }, db, now: () => NOW, woo, random: () => 'abc123def456' };
  const call = async (body: any, ip = '203.0.113.9') => {
    const res = await handler(new Request('https://x/imagine', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify(body) }), deps as any);
    return { status: res.status, body: await res.json() };
  };
  return { call, counts, tags, posts };
}

Deno.test('imagine: off = on false, and nothing else answers', async () => {
  const { call } = setup({ on: false });
  assertEquals(await call({ action: 'config' }), { status: 200, body: { on: false } });
  assertEquals((await call({ action: 'looks', room: 'living' })).status, 403);
  assertEquals((await call({ action: 'track', kind: 'open' })).status, 403);
});

Deno.test('imagine: config hands the lists and «fashion soon»', async () => {
  const { call } = setup();
  const r = await call({ action: 'config' });
  assertEquals(r.status, 200);
  assertEquals(r.body.fashion, 'soon');
  assertEquals(r.body.rooms.length, 2);
});

Deno.test('imagine: the room\'s published looks, best fit first, public fields only', async () => {
  const { call } = setup();
  const r = await call({ action: 'looks', room: 'living', styles: ['boho', 'punk'], colors: ['warm'], budget: 'value' });
  assertEquals(r.status, 200);
  const ids = r.body.looks.map((l: any) => l.id);
  assertEquals(ids, [L2, L1]); // L2 fits the style and colour; L3 has no piece left; L4 is another room; the draft never shows
  const top = r.body.looks[0];
  assertEquals(top.items.length, 2);
  assertEquals(top.items[0].name, 'كنبة بامبو'); // the Arabic translation's name
  assertEquals(top.items[0].x, 50);
  assertEquals(top.items[1].in_stock, false);
  assert(top.image.startsWith('https://signed.test/imagine/looks/'));
  const text = JSON.stringify(r.body);
  for (const bad of ['vendor', 'raw', 'cost', 'commission', 'image_path']) assert(!text.includes(bad), bad + ' leaked');
});

Deno.test('imagine: a room is required and must be in the list', async () => {
  const { call } = setup();
  assertEquals((await call({ action: 'looks' })).status, 400);
  assertEquals((await call({ action: 'looks', room: 'garage' })).status, 400);
});

Deno.test('imagine: the request limit answers 429 and never stores the address', async () => {
  const { call, tags } = setup({ busy: true });
  assertEquals((await call({ action: 'config' })).status, 429);
  assertEquals(tags.length, 1);
  assert(/^[0-9a-f]{64}$/.test(tags[0]) && !tags[0].includes('203.0.113.9'));
});

Deno.test('imagine: track counts names from the lists only', async () => {
  const { call, counts } = setup();
  assertEquals((await call({ action: 'track', kind: 'open' })).status, 200);
  assertEquals((await call({ action: 'track', kind: 'room', key: 'living' })).status, 200);
  assertEquals((await call({ action: 'track', kind: 'product', key: '101' })).status, 200);
  assertEquals((await call({ action: 'track', kind: 'room', key: 'Free text 0100' })).status, 400);
  assertEquals((await call({ action: 'track', kind: 'phone', key: '0100' })).status, 400);
  assertEquals(counts, [['open', ''], ['room', 'living'], ['product', '101']]);
});

Deno.test('imagine: unknown action / bad json', async () => {
  const { call } = setup();
  assertEquals((await call({ action: 'admin' })).status, 400);
});

Deno.test('imagine: the caller is the platform\'s, not the client\'s leftmost forwarded entry', () => {
  const r = (h: Record<string, string>) => new Request('https://x/imagine', { method: 'POST', headers: h });
  assertEquals(callerOf(r({ 'cf-connecting-ip': '198.51.100.4', 'x-forwarded-for': '1.2.3.4' })), '198.51.100.4');
  assertEquals(callerOf(r({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' })), '203.0.113.9');
  assertEquals(callerOf(r({ 'x-forwarded-for': 'not-an-ip' })), 'unknown');
  assertEquals(callerOf(r({})), 'unknown');
});

Deno.test('imagine: IPv6 callers by their /64, IPv4-mapped back to IPv4, junk = unknown', () => {
  assertEquals(ipKey('2001:db8:1:2:aaaa::1'), ipKey('2001:0db8:0001:0002:ffff:1:2:3'));
  assertEquals(ipKey('2001:db8:1:2::1'), '2001:0db8:0001:0002::/64');
  assert(ipKey('2001:db8:1:3::1') !== ipKey('2001:db8:1:2::1'));
  assertEquals(ipKey('::ffff:203.0.113.9'), '203.0.113.9');
  assertEquals(ipKey('300.1.1.1'), null);
  assertEquals(ipKey('1:2:3'), null);
  assertEquals(ipKey('a::b::c'), null);
});

Deno.test('imagine: catalog = the prototype\'s shape — looks, products (public fields + the store name), alternatives, tree', async () => {
  const { call } = setup();
  const r = await call({ action: 'catalog' });
  assertEquals(r.status, 200);
  const ids = r.body.looks.map((l: any) => l.id);
  assert(ids.includes(L1) && ids.includes(L2) && ids.includes(L4) && !ids.includes(L3)); // L3's only piece is off the site; the draft never shows
  const l1 = r.body.looks.find((l: any) => l.id === L1);
  assertEquals(l1.kind, 'room');
  assertEquals(l1.title.ar, 'لوك ' + L1);
  assertEquals(l1.items, [{ id: 101, qty: 1 }, { id: 102, qty: 1 }]);
  assertEquals(l1.hotspots['101'], [40, 60]);
  assertEquals(l1.hero, 101);
  const p = r.body.products['101'];
  assertEquals(p.ar, 'كنبة بامبو');
  assertEquals(p.maker, vendorRow(7).name);
  assertEquals(r.body.products['104'].oos, true);
  assertEquals(r.body.products['103'], undefined); // a draft product is not on sale
  const text = JSON.stringify(r.body);
  for (const bad of ['vendor_id', 'raw', 'cost', 'commission', 'image_path', 'phone']) assert(!text.includes(bad), bad + ' leaked');
});

Deno.test('imagine: track takes the shopper\'s actions (0292) — names only', async () => {
  const { call, counts } = setup();
  assertEquals((await call({ action: 'track', kind: 'cart', key: L1 })).status, 200);
  assertEquals((await call({ action: 'track', kind: 'notify' })).status, 200);
  assertEquals((await call({ action: 'track', kind: 'light', key: 'neon' })).status, 400);
  assertEquals((await call({ action: 'track', kind: 'wa', key: 'not-an-id' })).status, 400);
  assert(counts.some((c) => c[0] === 'cart' && c[1] === L1.replace(/-/g, '')));
});

Deno.test('imagine: shelf = every product on sale under the home roots, in stock, with the tree', async () => {
  const counts: any[] = [];
  const db = fakeDb({
    vendors: [vendorRow(7)],
    woo_categories: [{ id: 241, name: 'Furniture', parent_id: 0 }, { id: 4596, name: 'Nightstands', parent_id: 241 }, { id: 900, name: 'Fashion', parent_id: 0 }],
    products: [prod(301, { category_ids: [4596], attrs: { size: ['60*50*50 cm'], style: ['Bohemian'], material: ['Rattan'] } }), prod(302, { category_ids: [900] }),
      prod(303, { category_ids: [4596], stock_status: 'outofstock' }), prod(304, { category_ids: [4596], status: 'draft' })],
  }, { rpc: { imagine_rate_take: () => true, imagine_public: () => CFG, imagine_count: (a: any) => { counts.push(a); return true; } } });
  const res = await handler(new Request('https://x/imagine', { method: 'POST', body: JSON.stringify({ action: 'shelf' }) }), { env: ENV, db, now: () => NOW } as any);
  assertEquals(res.status, 200);
  const b = await res.json();
  assertEquals(Object.keys(b.products), ['301']);
  assertEquals(b.products['301'].dims, { w: 60, d: 50, h: 50 });
  assertEquals(b.products['301'].styles, ['boho', 'natural']);
  assertEquals(b.products['301'].group, 'furniture');
  assertEquals(b.tree['241'].kids, [4596]);
  assertEquals(b.tree['4596'].n, 1);
  assertEquals(b.roots, [241]);
  assert(!b.tree['900']);
});

Deno.test('imagine: items = named products in the prototype\'s shape, with the page off too (the team\'s panel)', async () => {
  const { call } = setup({ on: false });
  const r = await call({ action: 'items', ids: [101, 104, 103, 'x', -1] });
  assertEquals(r.status, 200);
  assertEquals(Object.keys(r.body.products).sort(), ['101', '104']);
  assertEquals(r.body.products['104'].oos, true);
  assertEquals((await call({ action: 'catalog' })).status, 403); // the customer's catalogue stays shut
  assertEquals((await call({ action: 'shelf' })).status, 200);
});

const TIERS = [{ to: 12, pieces: 2, pct: 5 }, { to: 20, pieces: 6, pct: 7 }, { to: 30, pieces: 9, pct: 10 }, { to: null, pieces: 12, pct: 12 }];
Deno.test('imagine: «صمّم أوضتك» = a one-use coupon for the room\'s own pieces at the lower of its area\'s and pieces\' tier', async () => {
  const { call, posts } = setup({ tiers: TIERS });
  const r = await call({ action: 'room_coupon', area: 40, items: [{ id: 101, qty: 3 }, { id: 102, qty: 4 }] }); // 40 m² but 2 distinct pieces = 5 %
  assertEquals([r.status, r.body.coupon, r.body.pct], [200, 'tkroom-abc123def456', 5]);
  const [path, b] = posts[0];
  assertEquals([path, b.discount_type, b.amount, b.individual_use, b.product_ids, b.limit_usage_to_x_items, b.usage_limit, b.minimum_amount], ['wc/v3/coupons', 'percent', '5', true, [101, 102], 7, 1, '11000']);
  assertEquals(b.date_expires > NOW.slice(0, 10), true);
  // a piece not on sale, a single piece, a bad area: no coupon written
  assertEquals((await call({ action: 'room_coupon', area: 20, items: [{ id: 101 }, { id: 103 }] })).status, 400);
  assertEquals((await call({ action: 'room_coupon', area: 20, items: [{ id: 101 }] })).status, 400);
  assertEquals((await call({ action: 'room_coupon', area: 0, items: [{ id: 101 }, { id: 102 }] })).status, 400);
  assertEquals(posts.length, 1);
  // pushing off = nothing on the site
  const off = setup({ tiers: TIERS, push: false });
  assertEquals((await off.call({ action: 'room_coupon', area: 20, items: [{ id: 101 }, { id: 102 }] })).status, 503);
  assertEquals(off.posts.length, 0);
});
