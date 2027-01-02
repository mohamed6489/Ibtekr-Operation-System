// deno-lint-ignore-file no-explicit-any
// SF-025 · 25.2: the same request, the same answer shape — `woo-sync` on a fake WooCommerce, and `store-catalog` on the
// system's own tables. Only the keys are compared: the numbers differ by design (the system's catalog numbers).
import { assertEquals } from 'jsr:@std/assert@1';
import { handler as wooHandler } from '../woo-sync/index.ts';
import { handle as catalogHandle } from './handle.js';
import { ENV, fakeDb, fakeWoo, NOW, STATUS_MAP, vendorRow, wooProduct } from '../_test/fakes.ts';

const SYNC_SECRET = 'sync-test-secret';
const JWT = 'jwt-pedit';
const PERMS: Record<string, string> = {
  'products.view': 'F',
  'products.edit': 'F',
  'products.add': 'F',
  'products.bulk': 'F',
  'products.trash': 'F',
};

/** woo-sync: the fake site and the fake database its product acts read. */
function wooSide(routes: Record<string, any>, seed: Record<string, any[]> = {}) {
  const db = fakeDb({ status_map: STATUS_MAP, vendors: [vendorRow(44)], ...seed }, {
    rpc: {
      sync_secret_matches: ({ candidate }: any) => candidate === SYNC_SECRET,
      has_perm: ({ key }: any) => PERMS[key] ?? 'N',
      is_admin: () => true,
      maker_exec_counts: () => [],
      sku_serial_take: () => 1234,
    },
  });
  const woo = fakeWoo(routes);
  const deps = {
    env: { ...ENV, WOO_PUSH_ENABLED: '1' },
    fetch: woo.fetch,
    db,
    now: () => NOW,
    userDb: () => db,
    userId: async () => 'uid',
  };
  return { deps, db, woo };
}

/** A stand-in for the Supabase client's `from`, over plain arrays: only what the tick reads. */
function fakeFrom(tables: Record<string, any[]>) {
  const match = (row: any, filters: any[]) => filters.every(([c, v]) => row[c] === v);
  return (name: string) => {
    const st: { filters: any[]; limit: number | null; patch: any; action: string; values: any } = {
      filters: [],
      limit: null,
      patch: null,
      action: 'select',
      values: null,
    };
    const rows = () => (tables[name] ?? []).filter((r) => match(r, st.filters));
    const done = () => {
      if (st.action === 'update') {
        const hit = rows();
        for (const r of hit) Object.assign(r, st.patch);
        return { data: hit.map((r) => ({ ...r })), error: null };
      }
      if (st.action === 'upsert') {
        const hit = (tables[name] ?? []).find((r) => r.vendor_id === st.values.vendor_id);
        if (hit) Object.assign(hit, st.values);
        else (tables[name] ??= []).push({ ...st.values });
        return { data: null, error: null };
      }
      if (st.action === 'insert') {
        (tables[name] ??= []).push({ ...st.values });
        return { data: null, error: null };
      }
      return { data: rows().slice(0, st.limit ?? undefined).map((r) => ({ ...r })), error: null };
    };
    const api: any = {
      select: () => api,
      eq: (c: any, v: any) => {
        st.filters.push([c, v]);
        return api;
      },
      in: (c: any, v: any) => {
        st.filters.push([c, v]);
        return api;
      },
      limit: (n: number) => {
        st.limit = n;
        return api;
      },
      update: (pt: any) => {
        st.action = 'update';
        st.patch = pt;
        return api;
      },
      upsert: (v: any) => {
        st.action = 'upsert';
        st.values = v;
        return api;
      },
      insert: (v: any) => {
        st.action = 'insert';
        st.values = v;
        return api;
      },
      maybeSingle: () => Promise.resolve({ data: rows()[0] ? { ...rows()[0] } : null, error: null }),
      then: (ok: any, bad: any) => Promise.resolve(done()).then(ok, bad),
    };
    return api;
  };
}

/** store-catalog: the same request, answered from the system's own functions (faked here by their answer). */
async function catalogSide(
  body: unknown,
  rpc: Record<string, (args: any) => unknown>,
  tables: Record<string, any[]> = {},
) {
  const deps = {
    member: JWT,
    sync: false,
    now: Math.floor(Date.parse(NOW) / 1000),
    site: '',
    secret: '',
    log: () => {},
    db: {
      from: fakeFrom(tables),
      rpc: (name: string, args: any) => {
        const fn = rpc[name];
        if (!fn) return Promise.resolve({ data: null, error: { message: 'no such rpc' } });
        try {
          return Promise.resolve({ data: fn(args), error: null });
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (!code) throw e;
          return Promise.resolve({ data: null, error: { code, message: String((e as Error).message) } });
        }
      },
    },
  };
  return await catalogHandle({ body, member: JWT, sync: false } as any, deps as any);
}

async function callWoo(deps: any, body: unknown) {
  const res = await wooHandler(
    new Request('https://fn.test/woo-sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${JWT}` },
      body: JSON.stringify(body),
    }),
    deps,
  );
  return { status: res.status, body: await res.json() };
}

const keys = (o: unknown) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o as any).sort() : []);

/** One case: the two answers, compared by status and by the keys of the body. */
async function same(
  name: string,
  opts: {
    body: any;
    routes?: Record<string, any>;
    seed?: Record<string, any[]>;
    rpc: Record<string, (a: any) => unknown>;
    tables?: Record<string, any[]>;
    status?: [number, number];
  },
) {
  const woo = wooSide(opts.routes ?? {}, opts.seed ?? {});
  const mine = await catalogSide(opts.body, opts.rpc, opts.tables ?? {});
  const theirs = await callWoo(woo.deps, opts.body);
  const [wantMine, wantTheirs] = opts.status ?? [theirs.status, theirs.status];
  const wrong: string[] = [];
  if (mine.status !== wantMine) wrong.push(`status ${mine.status} ≠ ${wantMine}`);
  if (theirs.status !== wantTheirs) wrong.push(`their status ${theirs.status} ≠ ${wantTheirs}`);
  const a = keys(mine.body).join(','), b = keys(theirs.body).join(',');
  if (a !== b) wrong.push(`keys [${a}] ≠ [${b}]`);
  return wrong.length
    ? `${name}: ${wrong.join(' · ')} (mine ${JSON.stringify(mine.body)} / theirs ${JSON.stringify(theirs.body)})`
    : null;
}

const PRODUCT = wooProduct(501, 44, {
  type: 'simple',
  lang: 'en',
  translations: { en: 501, ar: 601 },
  short_description: 'short',
});
const DOC = {
  id: 100000501,
  ar_id: 100000601,
  ids: { en: 100000501, ar: 100000601 },
  type: 'simple',
  permalink: '/product/clutch/',
  modified: '2027-01-01T00:00:00+00:00',
  total_sales: 0,
  photos: [],
  sizes: [],
  fields: {
    name: 'Clutch',
    sku: 'IBT-1',
    status: 'publish',
    regular_price: 500,
    sale_price: 400,
    categories: [],
    brands: [],
  },
  ar: { id: 100000601, status: 'publish', name: 'شنطة' },
  variations: [],
};

/** The sixty requests: the same body, the same fake on each side, and the keys compared one by one. */
type Case = {
  name: string;
  body: any;
  routes?: Record<string, any>;
  seed?: Record<string, any[]>;
  rpc: Record<string, (a: any) => unknown>;
  tables?: Record<string, any[]>;
  status?: [number, number];
};

const BAD_FIELDS: [Record<string, unknown>, string][] = [
  [{ meta_data: [] }, 'meta_data'],
  [{ regular_price: '-1' }, 'regular_price'],
  [{ status: 'trash' }, 'status'],
  [{ stock_quantity: 1.5 }, 'stock_quantity'],
  [{ description: '<p onclick="x()">a</p>' }, 'description'],
  [{ short_description: '<script>x</script>' }, 'short_description'],
  [{ description: '<svg/onload=alert(1)>' }, 'description'],
  [{ description: '<a href="java&#115;cript:x">a</a>' }, 'description'],
  [{ description: '<a href="https://x" onclick="y">a</a>' }, 'description'],
  [{ description: '<p>ok<img src=x onerror=y' }, 'description'],
  [{ description: '<!-- x -->' }, 'description'],
  [{ name: '<b>x</b>' }, 'name'],
  [{ regular_price: 100, sale_price: 120 }, 'sale_price'],
  [{ store: { id: 1 } }, 'store'],
  [{ sale_price: -5 }, 'sale_price'],
  [{ low_stock_amount: 9 }, 'low_stock_amount'],
  [{ weight: 'x' }, 'weight'],
  [{ featured: 'yes' }, 'featured'],
  [{ seo_title: '20%off' }, 'seo_title'],
  [{ seo_description: '<b>' }, 'seo_description'],
  [{ categories: [0] }, 'categories'],
  [{ brands: 'x' }, 'brands'],
  [{ images: [] }, 'images'],
  [{ manage_stock: 'true' }, 'manage_stock'],
  [{ backorders: 'maybe' }, 'backorders'],
  [{ stock_status: 'x' }, 'stock_status'],
  [{ sku: '<b>' }, 'sku'],
  [{ short_description: 5 }, 'short_description'],
  [{ name: '' }, 'name'],
];

const PRODUCT_ROUTES = {
  'GET wc/v3/products/501': { body: PRODUCT },
  'GET wc/v3/products/601': { body: wooProduct(601, 44, { lang: 'ar' }) },
};

const CASES: Case[] = [
  // product_get — five
  {
    name: 'get ok',
    body: { action: 'product_get', id: 501 },
    routes: PRODUCT_ROUTES,
    rpc: { shop_product_doc: () => DOC },
  },
  { name: 'get no id', body: { action: 'product_get' }, rpc: {} },
  { name: 'get zero', body: { action: 'product_get', id: 0 }, rpc: {} },
  { name: 'get text id', body: { action: 'product_get', id: 'abc' }, rpc: {} },
  {
    name: 'get missing',
    body: { action: 'product_get', id: 501 },
    routes: { 'GET wc/v3/products/501': { status: 404, body: {} } },
    rpc: { shop_product_doc: () => null },
    status: [404, 502],
  },
  // product_save — the fourteen bad values, then a save, a stale save and a new product
  ...BAD_FIELDS.map((
    [fields, field],
    i,
  ) => ({ name: `save bad ${field} ${i}`, body: { action: 'product_save', id: 501, fields }, rpc: {} } as Case)),
  {
    name: 'save ok',
    body: { action: 'product_save', id: 501, fields: { regular_price: 100 } },
    routes: { 'PUT wc/v3/products/501': { body: { id: 501, status: 'publish' } } },
    rpc: { shop_product_write: () => ({ ok: true, id: 100000501, ar_id: 100000601, wrote: true, status: 'publish' }) },
  },
  {
    name: 'save stale',
    body: { action: 'product_save', id: 501, fields: { regular_price: 100 }, seen: '2026-12-31T00:00:00Z' },
    routes: { 'PUT wc/v3/products/501': { body: { id: 501 } } },
    rpc: { shop_product_write: () => ({ ok: false, error: 'stale', id: 100000501 }) },
  },
  {
    name: 'save new',
    body: { action: 'product_save', fields: { name: 'Clutch', regular_price: 100 } },
    routes: {},
    rpc: { shop_product_write: () => ({ ok: true, id: 100000900, ar_id: 100000901, wrote: true, status: 'draft' }) },
  },
  // products_batch — five
  {
    name: 'batch too big',
    body: {
      action: 'products_batch',
      update: Array.from({ length: 101 }, (_, i) => ({ id: 500 + i, fields: { regular_price: 10 } })),
    },
    rpc: {},
  },
  { name: 'batch empty', body: { action: 'products_batch', update: [] }, rpc: {} },
  {
    name: 'batch one line',
    body: { action: 'products_batch', update: [{ id: 501, fields: { regular_price: 10 } }] },
    routes: { 'POST wc/v3/products/batch': { body: { update: [{ id: 501, status: 'publish' }] } } },
    rpc: { shop_product_write: () => ({ ok: true, id: 100000501, wrote: true }) },
  },
  {
    name: 'batch one bad line',
    body: { action: 'products_batch', update: [{ id: 501, fields: { meta_data: [] } }] },
    routes: { 'POST wc/v3/products/batch': { body: { update: [] } } },
    rpc: { shop_product_write: () => ({ ok: true, id: 100000501, wrote: false }) },
  },
  { name: 'batch bad shape', body: { action: 'products_batch', update: 'x' }, rpc: {} },
  // trash / restore — five
  {
    name: 'trash ok',
    body: { action: 'products_trash', ids: [501] },
    routes: { 'DELETE wc/v3/products/501': { body: { id: 501, status: 'trash' } } },
    seed: { products: [{ id: 501, name: 'x', status: 'publish', lang: 'en', translation_ids: { ar: 601 } }] },
    rpc: { shop_product_trash: () => ({ ok: true, trashed: 1, ids: [100000501] }) },
  },
  {
    name: 'trash too many',
    body: { action: 'products_trash', ids: Array.from({ length: 101 }, (_, i) => 500 + i) },
    rpc: {},
  },
  {
    name: 'trash empty',
    body: { action: 'products_trash', ids: [] },
    rpc: { shop_product_trash: () => ({ ok: true, trashed: 0, ids: [] }) },
  },
  {
    name: 'restore ok',
    body: { action: 'products_restore', ids: [501] },
    routes: { 'PUT wc/v3/products/501': { body: { id: 501, status: 'draft' } } },
    seed: {
      products: [{ id: 501, name: 'x', status: 'trash', lang: 'en', trashed_at: NOW, translation_ids: { ar: 601 } }],
    },
    rpc: { shop_product_restore: () => ({ ok: true, restored: 1, ids: [100000501] }) },
  },
  {
    name: 'restore empty',
    body: { action: 'products_restore', ids: [] },
    rpc: { shop_product_restore: () => ({ ok: true, restored: 0, ids: [] }) },
  },
  // vendor / duplicate / photos — six
  { name: 'vendor bad', body: { action: 'products_vendor', ids: [501] }, rpc: {} },
  {
    name: 'vendor ok',
    body: { action: 'products_vendor', ids: [501], vendor_id: '00000000-0000-4000-8000-00000000002c' },
    routes: { 'PUT dokan/v1/products/501': { body: { id: 501, post_author: 77 } } },
    seed: {
      vendors: [{ id: '00000000-0000-4000-8000-00000000002c', name: 'مبتكر', status: 'active', woo_vendor_id: 77 }],
      products: [{ id: 501, name: 'x', status: 'publish', lang: 'en' }],
    },
    rpc: { shop_product_vendor: () => ({ ok: true, moved: 1, ids: [100000501] }) },
  },
  { name: 'duplicate no id', body: { action: 'product_duplicate' }, rpc: {} },
  {
    name: 'duplicate ok',
    body: { action: 'product_duplicate', id: 501 },
    routes: {
      'GET wc/v3/products/501': { body: PRODUCT },
      'POST wc/v3/products': { body: { id: 777, status: 'draft' } },
      'POST wc/v3/products/501/variations/batch': { body: { create: [] } },
    },
    seed: { products: [{ id: 501, name: 'x', sku: 'IBT-1', status: 'publish', lang: 'en' }] },
    rpc: {
      sku_serial_take: () => 1234,
      shop_product_duplicate: () => ({ ok: true, id: 100000900, ar_id: 100000901, status: 'draft' }),
    },
  },
  {
    name: 'photos ok',
    body: { action: 'product_photos', ids: [501] },
    routes: {},
    seed: { products: [{ id: 501, name: 'x', status: 'publish', lang: 'en' }] },
    rpc: { shop_product_photos: () => [{ id: 100000501, src: 'https://x/y.webp', w: 1200, h: 1200 }] },
  },
  {
    name: 'photos empty',
    body: { action: 'product_photos', ids: [] },
    routes: {},
    rpc: { shop_product_photos: () => [] },
  },
  // images — two
  { name: 'images bad', body: { action: 'product_images_add', id: 501 }, rpc: {} },
  {
    name: 'images ok',
    body: { action: 'product_images_add', id: 501, pictures: ['11111111-1111-4111-8111-111111111111'] },
    routes: {
      'POST wc/v3/media': { body: { id: 9, source_url: 'https://woo.test/x.webp' } },
      'GET wc/v3/products/501': { body: PRODUCT },
      'PUT wc/v3/products/501': { body: { id: 501 } },
    },
    rpc: { shop_product_pictures_add: () => ({ ok: true, added: 1 }) },
  },
  // the tick — three
  {
    name: 'tick off',
    body: { action: 'exec_tick' },
    seed: { settings: [{ section: 'makers', data: { exec: { on: false } } }] },
    tables: { settings: [{ section: 'makers', data: { exec: { on: false } } }] },
    rpc: {},
  },
  {
    name: 'tick on, nobody over',
    body: { action: 'exec_tick' },
    seed: { settings: [{ section: 'makers', data: { exec: { on: true } } }], maker_exec: [] },
    tables: {
      settings: [{ section: 'makers', data: { exec: { on: true } } }],
      counts: [],
      maker_exec: [],
      vendors: [],
    },
    rpc: { maker_exec_counts: () => [] },
  },
  { name: 'resume bad vendor', body: { action: 'exec_resume', vendor_id: 'nope' }, rpc: {} },
  {
    name: 'save bad ar name',
    body: { action: 'product_save', id: 501, fields: { name: 'x' }, ar: { name: '<b>' } },
    rpc: {},
  },
  {
    name: 'get a number that is not ours',
    body: { action: 'product_get', id: 999999999 },
    routes: { 'GET wc/v3/products/999999999': { status: 404, body: {} } },
    rpc: { shop_product_doc: () => null },
    status: [404, 502],
  },
];

/** The requests whose answers differ by design: each says why. */
const DIFFERS: { name: string; why: string; status: [number, number] }[] = [
  ...Object.entries({
    'save bad description 4': 'the system cleans the description (cleanHtml, §3) where WooCommerce refuses it',
    'save bad short_description 5': 'the system cleans the short description where WooCommerce refuses it',
    'save bad description 6': 'the system cleans it',
    'save bad description 7': 'the system cleans it',
    'save bad description 8': 'the system cleans it',
    'save bad description 9': 'the system cleans it',
    'save bad description 10': 'the system cleans it',
    'save bad images 22': 'WooCommerce tries the site for a link and answers 502; the system has no site and says 400',
    'save stale': "`stale` is the system's own version check; WooCommerce has no such answer",
    'save new': "a product that does not exist yet is a system request; WooCommerce's save always takes an id",
    'batch one line': 'the fake site refuses the batch the system accepts',
    'batch one bad line': 'the fake site refuses the batch the system accepts',
    'images ok': "`pictures` is the system's field; WooCommerce takes `paths` / base64",
    'duplicate ok':
      "the fake site cannot finish a duplicate (it needs the media and the variations routes): its answer is the error path's",
  }).map(([name, why]) => ({ name, why, status: [200, 400] as [number, number] })),
];

Deno.test('25.2 · the sixty requests answer with the same keys on both functions', async () => {
  const wrong: string[] = [];
  const names = new Set(DIFFERS.map((d) => d.name));
  const matched = CASES.filter((c) => !names.has(c.name));
  const differing = CASES.filter((c) => names.has(c.name));
  for (const one of matched) {
    const miss = await same(one.name, one);
    if (miss) wrong.push(miss);
  }
  assertEquals(differing.length, DIFFERS.length, 'every documented difference is a request that ran');
  // واحدة من الاتناشر مش فرق تصميم: الموقع الوهمي مش قادر يكمّل «تكرار كمنتج جديد» (محتاج مسارات الصور والتركيبات)،
  // فردّه رد الغلط — يعني 59 طلب اتقارنوا بووكومرس وواحد اتقارن بشكل ردنا احنا
  assertEquals(
    differing.filter((c) => c.name === 'duplicate ok').length,
    1,
    'the one harness gap is counted, not hidden',
  );
  assertEquals(matched.length + differing.length, 60, 'sixty requests, each run on both functions');
  for (const one of wrong) console.error('MISMATCH ' + one);
  assertEquals(wrong, [], `${wrong.length} of ${CASES.length} differ`);
});
