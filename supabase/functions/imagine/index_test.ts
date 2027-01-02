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

function setup(opts: { on?: boolean; busy?: boolean; perTag?: boolean } = {}) {
  const counts: any[] = []; const tags: string[] = [];
  // SF-021 21.4: the limit as the function itself keeps it — one counter per salted caller, not one for the shop
  const spent = new Map<string, number>();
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
      imagine_rate_take: ({ p_tag, p_max }: any) => {
        tags.push(p_tag);
        if (!opts.perTag) return !opts.busy;
        const n = (spent.get(p_tag) ?? 0) + 1; spent.set(p_tag, n);
        return n <= Number(p_max);
      },
      imagine_public: () => (opts.on === false ? { on: false } : CFG),
      imagine_count: (a: any) => { counts.push([a.p_kind, a.p_key]); return true; },
    },
    storage: { [`imagine/looks/${L1}.jpg`]: new Uint8Array([1]), [`imagine/looks/${L2}.jpg`]: new Uint8Array([1]), [`imagine/looks/${L3}.jpg`]: new Uint8Array([1]), [`imagine/looks/${L4}.jpg`]: new Uint8Array([1]) },
  });
  const deps = { env: { ...ENV, IMAGINE_SALT: 'salt' }, db, now: () => NOW };
  const call = async (body: any, ip = '203.0.113.9') => {
    const res = await handler(new Request('https://x/imagine', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify(body) }), deps as any);
    return { status: res.status, body: await res.json() };
  };
  return { call, counts, tags, spent };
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
  assertEquals(p.arId, 201); // its page on the Arabic store
  assertEquals(p.opts, false);
  assertEquals(p.maker, vendorRow(7).name);
  assertEquals(r.body.products['104'].oos, true);
  assertEquals(r.body.products['103'], undefined); // a draft product is not on sale
  const text = JSON.stringify(r.body);
  for (const bad of ['vendor_id', 'raw', 'cost', 'commission', 'image_path', 'phone']) assert(!text.includes(bad), bad + ' leaked');
});

Deno.test('imagine: track takes the shopper\'s actions (0294) — names only', async () => {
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
    woo_categories: [{ id: 4117, name: 'Best Seller', parent_id: 0 }, { id: 241, name: 'Furniture', parent_id: 0, ar_id: 255 }, { id: 4596, name: 'Nightstands', parent_id: 241, ar_id: 4600 }, { id: 900, name: 'Fashion', parent_id: 0 }],
    sync_state: [],
    products: [prod(301, { category_ids: [4117, 4596], attrs: { size: ['60*50*50 cm'], style: ['Bohemian'], material: ['Rattan'] } }), prod(302, { category_ids: [900] }),
      prod(303, { category_ids: [4596], stock_status: 'outofstock' }), prod(304, { category_ids: [4596], status: 'draft' }),
      prod(305, { category_ids: [4596], lang: 'ar', translation_ids: { ar: 305, en: 301 } }), // the Arabic copy of 301 = the same piece
      prod(306, { category_ids: [4596], lang: 'ar', type: 'variable', translation_ids: { ar: 306 } }), // in Arabic only on the store
      prod(307, { category_ids: [4596], translation_ids: { ar: 250, en: 307 } }), prod(250, { name: 'صينية تقديم', lang: 'ar', translation_ids: { ar: 250, en: 307 } }), // a lamp the store joined to a tray
      prod(308, { category_ids: [4596], translation_ids: { ar: 408, en: 308 } }), prod(408, { name: 'كومودينو', lang: 'ar', status: 'pending', image_url: 'https://ibtekr.club/wp-content/uploads/308.jpg', translation_ids: { ar: 408, en: 308 } })],
  }, { rpc: { imagine_rate_take: () => true, imagine_public: () => CFG, imagine_count: (a: any) => { counts.push(a); return true; } } });
  const asked: string[] = []; let down = false;
  const store = (u: string) => { asked.push(u); return Promise.resolve(down ? new Response('no', { status: 503 }) : new Response(JSON.stringify([{ id: 255, name: 'أثاث' }, { id: 4600, name: 'كومودينو &amp; أدراج' }]), { status: 200 })); };
  const call = async (now = NOW) => { const r = await handler(new Request('https://x/imagine', { method: 'POST', body: JSON.stringify({ action: 'shelf' }) }), { env: ENV, db, now: () => now, fetch: store } as any); return { status: r.status, body: await r.json() }; };
  // the store does not answer: the English names, and it is not asked again before an hour
  down = true; assertEquals((await call()).body.tree['241'].ar, 'Furniture'); assertEquals((await call()).body.tree['241'].ar, 'Furniture'); assertEquals(asked.length, 1);
  down = false; const { status, body: b } = await call(new Date(Date.parse(NOW) + 3700_000).toISOString());
  assertEquals(status, 200);
  assertEquals(asked[1], 'https://ibtekr.club/ar/wp-json/wc/store/v1/products/categories?per_page=100&page=1');
  assertEquals([b.tree['241'].ar, b.tree['241'].en, b.tree['4596'].ar], ['أثاث', 'Furniture', 'كومودينو & أدراج']); // the categories in Arabic, from the store's own list
  await call(new Date(Date.parse(NOW) + 7200_000).toISOString()); assertEquals(asked.length, 2); // … asked once a day
  assertEquals(Object.keys(b.products), ['301', '306', '308']); // 307's Arabic page is another product's: off the page until the store puts it right
  assertEquals([b.products['308'].ar, b.products['308'].arId], ['كومودينو', null]); // its Arabic page is not published: the name, never a dead link
  assertEquals([b.products['301'].arId, b.products['301'].opts], [null, false]);
  assertEquals([b.products['306'].arId, b.products['306'].opts], [306, true]);
  assertEquals(b.products['301'].dims, { w: 60, d: 50, h: 50 });
  assertEquals(b.products['301'].styles, ['boho', 'natural']);
  assertEquals([b.products['301'].cat, b.products['301'].group], [4596, 'furniture']); // not «Best Seller», where the store files it first
  assertEquals(b.tree['241'].kids, [4596]);
  assertEquals(b.tree['4596'].n, 3);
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

Deno.test('imagine: the light copies, the home page\'s pictures in one call, and a fashion the team hid stays hidden', async () => {
  const lid = '00000000-0000-4000-8000-0000000000b1';
  const files: any = {}; for (const f of [`looks/${lid}-l.webp`, `looks/${lid}-s.webp`, 'home/hero-l.webp', 'home/hero-s.webp', 'home/old.jpg']) files['imagine/' + f] = new Uint8Array([1]);
  const cfg = { ...CFG, fashion: 'hidden', stamp: 5, looks_n: 1,
    home: { hero: { img: 'home/hero-l.webp' }, rooms: { items: [{ v: 'living', img: 'home/old.jpg' }, { v: 'bedroom', img: 'look:' + lid }] }, banners: [{ id: 'b1', title: { ar: 'x' }, img: 'home/gone-l.webp' }] } };
  const db = fakeDb({ vendors: [vendorRow(7)], products: [prod(101)], imagine_looks: [look(lid, { image_path: `looks/${lid}-l.webp` })] },
    { rpc: { imagine_rate_take: () => true, imagine_public: () => cfg, imagine_count: () => true }, storage: files });
  const deps = { env: { ...ENV, IMAGINE_SALT: 'salt' }, db, now: () => NOW };
  const call = async (body: any) => { const res = await handler(new Request('https://x/imagine', { method: 'POST', body: JSON.stringify(body) }), deps as any); return { status: res.status, body: await res.json() }; };
  const c = (await call({ action: 'config' })).body;
  assertEquals(c.fashion, 'hidden');
  assertEquals(Object.keys(c.pics).sort(), ['home/hero-l.webp', 'home/old.jpg']); // the file that is gone has no link; a design's picture is the catalogue's
  assert(c.pics['home/hero-l.webp'].s.includes('hero-s.webp') && c.pics['home/old.jpg'].s === c.pics['home/old.jpg'].l);
  assertEquals(c.stamp, undefined); assertEquals(c.looks_n, undefined);
  const a = (await call({ action: 'catalog' })).body;
  assert(a.looks[0].image.includes('-l.webp') && a.looks[0].thumb.includes('-s.webp'));
  // the same catalogue again: nothing read and nothing signed a second time — until the team saves something (the stamp)
  const n = db.calls.length; const again = (await call({ action: 'catalog' })).body;
  assertEquals(again, a); assertEquals(db.calls.slice(n).filter((x: any) => x.op !== 'rpc').length, 0);
  cfg.stamp = 6; const m = db.calls.length; await call({ action: 'catalog' });
  assert(db.calls.slice(m).some((x: any) => x.table === 'imagine_looks'));
  assert(!db.calls.slice(m).some((x: any) => x.op === 'signs')); // the links are still good
});

// decision 34 — the two buttons on the store's product pages: one answer for the whole store
const unpack = (s: string) => { let at = 0; return String(s || '').split('.').filter(Boolean).map((x) => (at += parseInt(x, 36))); };
const BTN_CATS = [{ id: 4117, name: 'Best Seller', parent_id: 0 }, { id: 241, name: 'Furniture', parent_id: 0, ar_id: 255 }, { id: 4596, name: 'Nightstands', parent_id: 241 }, { id: 4482, name: 'Sofas', parent_id: 241 },
  { id: 42, name: 'Lighting', parent_id: 0 }, { id: 4106, name: 'Chandeliers', parent_id: 42 }, { id: 900, name: 'Fashion', parent_id: 0 }];
function store(cfg: any) {
  const pic = (id: number) => `https://ibtekr.club/wp-content/uploads/${id}.jpg`;
  const db = fakeDb({
    vendors: [vendorRow(7)], woo_categories: BTN_CATS, sync_state: [],
    products: [
      prod(301, { category_ids: [4117, 4596], translation_ids: { ar: 401, en: 301 } }), prod(401, { lang: 'ar', name: 'كومودينو', image_url: pic(301), translation_ids: { ar: 401, en: 301 } }),
      prod(302, { category_ids: [4482], translation_ids: { ar: 402, en: 302 } }), prod(402, { lang: 'ar', status: 'pending', image_url: pic(302), translation_ids: { ar: 402, en: 302 } }), // its Arabic page is not published
      prod(303, { category_ids: [4482], stock_status: 'outofstock' }), prod(304, { category_ids: [4106], translation_ids: { ar: 404, en: 304 } }), // the mirror does not keep 404: the page is there
      prod(305, { category_ids: [4106], translation_ids: { ar: 250, en: 305 } }), prod(250, { lang: 'ar', name: 'صينية', translation_ids: { ar: 250, en: 305 } }), // joined to another product's page
      prod(306, { category_ids: [900] }), prod(307, { category_ids: [900] }), prod(308, { category_ids: [4482], lang: 'ar', translation_ids: { ar: 308 } }), // in Arabic only
      prod(309, { category_ids: [4482], status: 'draft' }),
    ],
  }, { rpc: { imagine_public: () => cfg.now, imagine_rate_take: () => { throw new Error('a page of the store never takes a caller\'s place'); }, imagine_count: () => { throw new Error('nothing is counted'); } } });
  let at = Date.parse(NOW);
  const get = async (url = 'https://x/imagine?buttons=1') => { const r = await handler(new Request(url), { env: ENV, db, now: () => new Date(at).toISOString() } as any); return { status: r.status, cache: r.headers.get('cache-control'), cors: r.headers.get('access-control-allow-origin'), body: await r.json() }; };
  return { db, get, later: (ms: number) => { at += ms; } };
}
Deno.test('imagine: the store\'s buttons are off until the team turns them on, and with the page off', async () => {
  const cfg: any = { now: CFG }; const s = store(cfg);
  const a = await s.get(); assertEquals([a.status, a.body, a.cache, a.cors], [200, { on: false }, 'public, max-age=120', '*']);
  cfg.now = { ...CFG, on: false, buttons: { on: true, all: 'both' } }; s.later(61_000);
  assertEquals((await s.get()).body, { on: false });
  assertEquals((await s.get('https://x/imagine')).status, 405); assertEquals((await s.get('https://x/imagine?buttons=2')).status, 405);
  assert(!s.db.calls.some((c: any) => c.table === 'products'));
});
Deno.test('imagine: which product pages carry which button — by place, by product, in both languages, on sale only', async () => {
  const cfg: any = { now: { ...CFG, room_open: true, buttons: { on: true, all: 'piece', place: 'before', room: { text: { ar: 'ابني أوضتك' }, look: 'gold' }, cats: { 4482: 'both', 4106: 'room' }, products: { 306: 'piece', 307: 'none' } } } };
  const s = store(cfg); const r = await s.get();
  assertEquals([r.status, r.cache], [200, 'public, max-age=600']);
  assertEquals(unpack(r.body.piece), [301, 306, 401]); // the word for every piece of the home, in both languages; 306 is outside it and was named
  assertEquals(unpack(r.body.both), [302, 308]); // 302's Arabic page is not published, 303 is sold out, 309 a draft; 308 is in Arabic only
  assertEquals(unpack(r.body.room), [304, 404]); // 305 stays off: its Arabic page sells another product
  assertEquals([r.body.look.place, r.body.look.room.text, r.body.look.room.look, r.body.look.piece.look], ['before', { ar: 'ابني أوضتك', en: 'Build a room around it' }, 'gold', 'green']);
  assert(!JSON.stringify(r.body).match(/vendor|price|raw/));
  // the same answer for a minute without a question; after it the kept list, not the products; after half an hour the products again
  const reads = () => s.db.calls.filter((c: any) => c.table === 'products').length; const n = reads(), all = s.db.calls.length;
  await s.get(); assertEquals(s.db.calls.length, all);
  s.later(61_000); assertEquals((await s.get()).body, r.body); assertEquals(reads(), n);
  s.later(31 * 60_000); await s.get(); assert(reads() > n);
  // this week's pictures are used up: «جرّبها» is on no page, the room's button stays
  cfg.now = { ...cfg.now, room_open: false }; s.later(61_000); const c = (await s.get()).body;
  assertEquals([unpack(c.both), unpack(c.piece), unpack(c.room)], [[], [], [302, 304, 308, 404]]);
});
Deno.test('imagine: a button for one place alone reads that place alone', async () => {
  const s = store({ now: { ...CFG, room_open: true, buttons: { on: true, all: 'none', cats: { 4482: 'room', 900: 'none' } } } });
  const r = await s.get(); assertEquals([unpack(r.body.room), r.body.both, r.body.piece], [[302, 308], '', '']);
  const read = s.db.calls.find((c: any) => c.table === 'products') as any; assertEquals(read.filters.find((f: any) => f[0] === 'overlaps')[2], [4482]);
  assert(!read.columns.includes('price') && !read.columns.includes('vendor'));
});
Deno.test('imagine: the page\'s config never carries the store\'s buttons', async () => {
  const db = fakeDb({}, { rpc: { imagine_rate_take: () => true, imagine_public: () => ({ ...CFG, buttons: { on: true, products: { 1: 'both' } } }) } });
  const r = await handler(new Request('https://x/imagine', { method: 'POST', body: JSON.stringify({ action: 'config' }) }), { env: ENV, db, now: () => NOW } as any);
  assertEquals((await r.json()).buttons, undefined);
});
Deno.test('imagine: items = an Arabic page\'s number answers with its piece (alias), and the places the pieces stand in when asked', async () => {
  const s = store({ now: CFG }); const db = s.db as any; const rpc = db.rpc; db.rpc = (n: string, a: any) => (n === 'imagine_rate_take' ? Promise.resolve({ data: true, error: null }) : rpc(n, a));
  const call = async (body: any) => { const r = await handler(new Request('https://x/imagine', { method: 'POST', body: JSON.stringify({ action: 'items', ...body }) }), { env: ENV, db, now: () => NOW, fetch: () => Promise.resolve(new Response('no', { status: 503 })) } as any); return await r.json(); };
  const a = await call({ ids: [401], over: true });
  assertEquals(a.alias, { 401: 301 }); assertEquals([a.products['301'].arId, a.products['301'].cat], [401, 4596]);
  assertEquals(Object.keys(a.tree).sort(), ['241', '4596']); assertEquals(a.tree['4596'].parent, 241);
  const k = await call({ ids: [308], over: true }); assertEquals(Object.keys(k.products), ['302', '308']); // … and what is on sale of its kind: 303 is sold out, 309 a draft
  const b = await call({ ids: [308, 302] }); assertEquals([b.alias, b.tree], [undefined, undefined]); assertEquals(Object.keys(b.products), ['302', '308']);
});

// «البائع الذكي» (docs/superpowers/plans/2026-12-26-smart-seller.md task 2): GET ?seller — off = on false; on = the settings' words, the
// piece's line (the team's while its fingerprint matches the data, else the system's own), made-to-order with the delivery words or ready;
// the Arabic page answers with its piece; a caller's limit; nothing written; the browser keeps it an hour.
import '../_shared/seller-line.js';
function sellerSetup(o: { on?: boolean; busy?: boolean; line?: any; stock?: number; say?: any; voices?: any[]; files?: string[] } = {}) {
  const SL = (globalThis as any).IBSellerLine;
  const arAttrs = { size: ['200x90x80 cm'], colors: ['بيج'], material: ['قطن'] };
  const factsAr = SL.factsOf({ name: 'كنبة', attrs: arAttrs, brand: ['Art Craft'], best: false });
  const line = o.line === undefined ? null : o.line === 'fresh' ? { product_id: 501, ar: 'كنبة قطن مريحة.', en: 'A soft cotton sofa.', basis: SL.basisOf(factsAr) } : { product_id: 501, ar: 'كلام قديم.', en: 'Old words.', basis: 'deadbeefdeadbeef' };
  const db = fakeDb({
    vendors: [{ ...vendorRow(7), lead_days: 10 }],
    settings: [{ section: 'seller', data: { on: o.on !== false, welcome: { ar: 'أهلاً' }, ...(o.say ?? {}) } }, { section: 'notif_eta', data: { ship: 3, span: 5 } }],
    products: [prod(501, { name: 'Sofa', translation_ids: { ar: 601 }, category_ids: [10], attrs: { size: ['200x90x80 cm'], colors: ['Beige'], material: ['Cotton'] }, brand_ids: [3], stock_quantity: o.stock ?? null }),
      prod(601, { name: 'كنبة', lang: 'ar', translation_ids: { en: 501 }, attrs: arAttrs })],
    woo_brands: [{ id: 3, name: 'Art Craft' }], woo_categories: [{ id: 10, name: 'Living', parent_id: 0 }],
    product_lead_days: [], product_seller_lines: line ? [line] : [], seller_voice: o.voices ?? [],
  }, { rpc: { imagine_rate_take: () => !o.busy, imagine_public: () => CFG }, storage: Object.fromEntries((o.files ?? (o.voices ?? []).map((v) => v.path)).map((f) => ['seller-voice/' + f, new Uint8Array([1])])) });
  const deps = { env: { ...ENV, IMAGINE_SALT: 'salt' }, db, now: () => NOW };
  const get = async (q: string) => { const res = await handler(new Request('https://x/imagine?' + q), deps as any); return { status: res.status, cache: res.headers.get('Cache-Control'), body: await res.json() }; };
  return { get, db };
}
Deno.test('imagine seller: off = on false', async () => {
  const r = await sellerSetup({ on: false }).get('seller=501');
  assertEquals([r.status, r.body], [200, { on: false }]);
});
Deno.test('imagine seller: the system\'s own line from the data, made-to-order with the delivery words; an hour in the browser', async () => {
  const { get, db } = sellerSetup();
  const r = await get('seller=501&lang=ar');
  assertEquals(r.status, 200); assertEquals(r.cache, 'public, max-age=3600');
  assertEquals(r.body.say.greetings[0].ar, 'أهلاً'); // 0326: the old single `welcome` is read as the first greeting
  assert(r.body.line.includes('٢٠٠ في ٩٠ في ٨٠ سم') && r.body.line.includes('قطن'), r.body.line); // the Arabic terms (the translation's)
  assertEquals(r.body.ready, false);
  assertEquals(r.body.eta, { ar: 'من 13 لـ 18 يوم عمل', en: '13 to 18 working days' }); // the maker's 10 days + 3 shipping
  assert(!db.calls.some((c: any) => c.op !== 'select' && c.op !== 'rpc'), 'nothing written');
  const e = await get('seller=501&lang=en');
  assert(e.body.line.startsWith('Sofa is 200 by 90 by 80 cm'), e.body.line);
});
Deno.test('imagine seller: the team\'s line while it is fresh, the data\'s when it is stale; the Arabic page = its piece', async () => {
  assertEquals((await sellerSetup({ line: 'fresh' }).get('seller=601&lang=ar')).body.line, 'كنبة قطن مريحة.');
  assertEquals((await sellerSetup({ line: 'fresh' }).get('seller=501&lang=en')).body.line, 'A soft cotton sofa.');
  const old = (await sellerSetup({ line: 'stale' }).get('seller=501')).body.line;
  assert(old !== 'كلام قديم.' && old.startsWith('القطعة دي'), old);
});
Deno.test('imagine seller: ready in stock; a bad id 400; over the limit 429', async () => {
  const r = await sellerSetup({ stock: 4 }).get('seller=501');
  assertEquals([r.body.ready, r.body.eta], [true, null]);
  assertEquals((await sellerSetup().get('seller=abc')).status, 400);
  assertEquals((await sellerSetup({ busy: true }).get('seller=501')).status, 429);
  assertEquals((await sellerSetup().get('seller=999')).body.line, null); // not a product of the store
});

Deno.test('imagine 21.4: two visitors are two counters — one running out does not shut the door on the other', async () => {
  const { call, spent } = setup({ perTag: true });
  // the first visitor spends the allowance the function keeps for one caller
  let allowed = 0;
  for (let i = 0; i < 500; i += 1) {
    const answer = await call({ action: 'config' }, '198.51.100.7');
    if (answer.status === 429) break;
    allowed += 1;
  }
  assert(allowed > 0, 'the first visitor was let in at least once');
  const refused = await call({ action: 'config' }, '198.51.100.7');
  assertEquals(refused.status, 429, 'and then the door closes on him');
  // a different address is a different counter: it is let in while the first is still shut out
  const other = await call({ action: 'config' }, '203.0.113.9');
  assertEquals(other.status, 200);
  assertEquals(spent.size, 2, 'two counters, one for each address, and the address itself is never the key');
  for (const key of spent.keys()) assert(!key.includes('198.51.100.7') && !key.includes('203.0.113.9'), 'the key is a salted hash');
});

// the line's own audio (task 5 — `seller-voice` makes the file, the store plays this link): only a file of the exact words this answer carries, in
// the exact voice — a line edited, a voice changed, the switch off or a file that is gone is null, and the browser's voice speaks instead
import '../_shared/seller-voice.js';
Deno.test('imagine seller: the voice — a signed link for the exact words in the exact voice, longer than the answer is kept; anything else is null', async () => {
  const V = (globalThis as any).IBSellerVoice; const AR = 'كنبة قطن مريحة.', EN = 'A soft cotton sofa.', SALMA = 'ar-EG-SalmaNeural', say = { azure: true, azureVoice: SALMA };
  const file = (lang: string, text: string, voice: string) => { const h = V.textHash(lang, text, voice); return { product_id: 501, lang, text_hash: h, voice, path: V.pathOf(lang, 501, h), chars: V.charsOf(text) }; };
  const link = (f: any) => `https://signed.test/seller-voice/${f.path}?token=t`; const ar = file('ar', AR, SALMA), en = file('en', EN, V.EN_VOICE);
  const s = sellerSetup({ line: 'fresh', say, voices: [ar, en] });
  for (const q of ['seller=501&lang=ar', 'seller=601&lang=ar']) { const r = await s.get(q); assertEquals([r.body.line, r.body.voice, r.cache], [AR, link(ar), 'public, max-age=3600']); } // the piece's page and its Arabic one
  assertEquals((await s.get('seller=501&lang=en')).body.voice, link(en));
  const signs = s.db.calls.filter((c: any) => c.op === 'sign'); assertEquals(signs.length, 3); assert(signs.every((c: any) => c.args.seconds > 3600)); // a kept answer never carries a dead link
  const none = async (o: any, q = 'seller=501&lang=ar') => assertEquals((await sellerSetup({ line: 'fresh', say, voices: [ar], ...o }).get(q)).body.voice, null);
  await none({ line: 'stale', voices: [file('ar', 'كلام قديم.', SALMA)] }); // the old words are not said, so neither is their file
  await none({ voices: [file('ar', 'كلام اتعدّل بعدها.', SALMA)] });
  await none({ say: { azure: true, azureVoice: 'ar-EG-ShakirNeural' } });
  await none({ say: { azure: false } }); await none({ files: [] }); await none({ voices: [] }); await none({}, 'seller=501&lang=en');
});
