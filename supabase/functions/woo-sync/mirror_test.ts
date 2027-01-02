// deno-lint-ignore-file no-explicit-any
// SF-005 · test v5 · on 070725b0 · 2026-12-29 · its place in the repository: supabase/functions/woo-sync/mirror_test.ts
// The storefront's mirror held to the approved plan (request-SF-005-v2.md): the pulls and the deliveries as they run, against a site that
// answers as WooCommerce does and a database that refuses what Postgres refuses. A test says `mirror: true` when the migration is there.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { handler as sync } from './index.ts';
import { handler as hook } from '../woo-webhook/index.ts';
import { ENV, STATUS_MAP, fakeDb, fakeWoo, sign, vendorRow, wooProduct } from '../_test/fakes.ts';
import { siteItem, siteList } from '../_test/woo-site.ts';

type Row = Record<string, any>;
const SECRET = 'sync-test-secret', LIST = 'GET wc/v3/products', DAY = 24 * 60 * 60 * 1000, T0 = '2026-12-29T08:00:00.000Z';
const ms = (v: unknown) => (v ? Date.parse(String(v)) : null);
const variation = (id: number, parent: number, extra: Row = {}): Row => ({ id, parent_id: parent, type: 'variation', status: 'publish', lang: 'en', sku: `V-${id}`, price: '90', regular_price: '100', sale_price: '90', manage_stock: true, stock_quantity: 4, stock_status: 'instock',
  image: { id: 7, src: `https://woo.test/img/v${id}.webp` }, attributes: [{ id: 12, name: 'Color', slug: 'pa_color', option: 'Beige' }], date_modified_gmt: '2026-12-01T10:00:00', ...extra });
const product = (id: number, extra: Row = {}): Row => wooProduct(id, 44, { lang: 'en', date_modified_gmt: '2026-12-01T10:00:00', short_description: `<p>short ${id}</p>`, description: `<p>long ${id}</p>`, attributes: [], default_attributes: [], tags: [], meta_data: [], translations: {}, shipping_class: '', catalog_visibility: 'visible', sold_individually: false, ...extra });

/** A shop: `products` and `vars` (parent → its variations) are what the site holds; they may change between two runs. `pace`: how long the
 *  site takes over every question, in milliseconds — the clock moves with it. */
function shop({ products = [], vars = {}, terms = {}, attributes = [], mirror = true, seed = {}, fail, pace = 0, maxRows }: { products?: Row[]; vars?: Record<number, Row[]>; terms?: Record<string, Row[]>; attributes?: Row[]; mirror?: boolean; seed?: Record<string, Row[]>; fail?: (c: any) => any; pace?: number; maxRows?: number } = {}) {
  let clock = T0, spent = 0; const site = { products, vars, terms, down: null as null | ((path: string, page: number) => boolean) };
  const paged = (rows: Row[], q: Row) => { const per = Number(q.per_page ?? 10), page = Number(q.page ?? 1); return { body: rows.slice((page - 1) * per, page * per), headers: { 'X-WP-Total': String(rows.length), 'X-WP-TotalPages': String(Math.max(1, Math.ceil(rows.length / per))) } }; };
  const list = siteList(() => site.products);
  // as the site answered on 29 December 2026: an Arabic product's variations to a question in Arabic only (none with no language), and in `all` with the choice named in the default language
  const heard = (id: number, lang?: string): Row[] => { const rows = site.vars[id] ?? [], own = site.products.find((p) => p.id === id)?.lang ?? 'en'; return (lang ?? 'en') === own ? rows : lang === 'all' ? rows.map((r) => ({ ...r, attributes: r.attributes.map((a: Row) => ({ ...a, option: 'in the default language' })) })) : []; };
  const routes: Record<string, any> = new Proxy({}, { get: (_t, k: string) => (c: any) => {
    const path = String(k).replace(/^GET /, '').split('?')[0], v = path.match(/^wc\/v3\/products\/(\d+)\/variations$/), one = path.match(/^wc\/v3\/products\/(\d+)$/), at = path.match(/^wc\/v3\/products\/attributes\/(\d+)\/terms$/);
    if (site.down?.(path, Number(c.query.page ?? 1))) return { status: 503, body: { message: 'down' } };
    if (path === 'wc/v3/products') return list(c); if (v) return paged(heard(Number(v[1]), c.query.lang), c.query); if (one) return siteItem(() => site.products, Number(one[1]))();
    if (path === 'wc/v3/products/attributes') return { body: attributes };
    const key = at ? attributes.find((a) => a.id === Number(at[1]))?.slug : ({ 'wc/v3/products/categories': 'product_cat', 'wc/v3/products/brands': 'product_brand', 'wc/v3/products/tags': 'product_tag' } as Row)[path];
    return key ? paged((site.terms[key] ?? []).filter((t) => !t.lang || !c.query.lang || t.lang === c.query.lang), c.query) : { body: [] };
  }, has: () => true, ownKeys: () => [], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  const db: any = fakeDb({ status_map: STATUS_MAP, vendors: [vendorRow(44)], ...seed }, { mirror, fail, maxRows, rpc: { sync_secret_matches: ({ candidate }: any) => candidate === SECRET,
    // the same words as 0450's function: a product here (not in the trash) with no row, or whose row is of another version; the oldest first
    ...(mirror ? { sf_mirror_due: ({ p_limit }: any) => db.rows('products').filter((p: Row) => !p.trashed_at).filter((p: Row) => { const m = db.row('sf_products', p.id, 'product_id'); return !m || ms(m.woo_modified_at) !== ms(p.woo_modified_at); }).map((p: Row) => p.id).sort((a: number, b: number) => a - b).slice(0, p_limit) } : {}) } });
  const woo = fakeWoo(routes), deps: any = { env: { ...ENV }, fetch: (...a: any[]) => { spent += pace; clock = new Date(Date.parse(clock) + pace).toISOString(); return (woo.fetch as any)(...a); }, db, now: () => clock }; let serial = 0;
  return {
    db, woo, site, spent: () => spent, later: (n: number) => { clock = new Date(Date.parse(clock) + n).toISOString(); },
    pull: async () => { const res = await sync(new Request('https://fn.test/woo-sync', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-secret': SECRET }, body: JSON.stringify({ action: 'products' }) }), deps); assertEquals(res.status, 200); await res.body?.cancel(); },
    deliver: async (p: Row) => { serial += 1; const body = JSON.stringify(p), res = await hook(new Request('https://fn.test/woo-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-wc-webhook-topic': 'product.updated', 'x-wc-webhook-delivery-id': `d-${serial}`, 'x-wc-webhook-signature': await sign(body, ENV.WOO_WEBHOOK_SECRET) }, body }), deps); assertEquals(res.status, 200); await res.body?.cancel(); },
    /** What a piece of work did: the writes to the mirror and to `products`, the requests to the site, the errors in the log. */
    did: async (work: () => Promise<unknown>) => { const c0 = db.calls.length, w0 = woo.calls.length, e0 = db.rows('woo_sync_log').filter((r: Row) => r.result === 'error').length; await work();
      const ops = db.calls.slice(c0).filter((c: any) => ['insert', 'upsert', 'update', 'delete'].includes(c.op)); const asked = woo.calls.slice(w0).map((c: any) => c.path);
      return { mirror: ops.filter((c: any) => String(c.table).startsWith('sf_')).map((c: any) => `${c.op} ${c.table} ${(c.rows ?? []).length}`), products: ops.filter((c: any) => c.table === 'products').length, variations: asked.filter((p: string) => p.endsWith('/variations')).length, asked, errors: db.rows('woo_sync_log').filter((r: Row) => r.result === 'error').length - e0 }; },
  };
}

Deno.test('a product as the site holds it → its row: both descriptions clean, the chosen categories in their order, the attributes and the first choice by slug', async () => {
  const full = product(1, { translations: { ar: 2 }, short_description: '<p style="x">Short <script>1</script></p>', description: '<h2>Long</h2>', categories: [{ id: 244, name: 'x', slug: 'x' }, { id: 4144, name: 'y', slug: 'y' }, { id: 4110, name: 'z', slug: 'z' }], tags: [{ id: 5, name: 'Boho', slug: 'boho' }], shipping_class: 'heavy', catalog_visibility: 'search', sold_individually: true,
    attributes: [{ id: 12, name: 'Color', slug: 'pa_color', options: ['Beige', 'Black'], variation: true }, { id: 3, name: 'Size', slug: 'pa_size', options: ['H 180'], variation: false }], default_attributes: [{ id: 12, name: 'Color', option: 'black' }],
    meta_data: [{ key: 'chosen_product_cat', value: [4144, 4110] }, { key: 'rank_math_title', value: 'A title' }, { key: 'rank_math_description', value: 'Words' }, { key: '_pewc_has_extra_fields', value: 'yes' }] });
  const s = shop({ products: [full, product(2, { lang: 'ar', translations: { en: 1 }, short_description: '<p>قصير</p>', description: '<p>طويل</p>', meta_data: [{ key: 'chosen_product_cat', value: [4145] }] }), product(3, { lang: 'ar', short_description: '<p>لوحده</p>' })] }); await s.pull();
  const { updated_at: _u, woo_modified_at, ...row } = s.db.row('sf_products', 1, 'product_id'); assertEquals(ms(woo_modified_at), ms('2026-12-01T10:00:00Z'));
  assertEquals(row, { product_id: 1, short_description: '<p>Short </p>', description: '<h2>Long</h2>', seo_title: 'A title', seo_description: 'Words', chosen_categories: [4144, 4110], tags: ['Boho'], shipping_class: 'heavy',
    attributes: [{ slug: 'pa_color', name: 'Color', values: ['Beige', 'Black'], variation: true }, { slug: 'pa_size', name: 'Size', values: ['H 180'], variation: false }], default_attributes: { pa_color: 'black' }, has_addons: true, catalog_visibility: 'search', sold_individually: true });
  // each language is a product of its own number, and one that was never translated has its row too
  assertEquals([2, 3].map((id) => { const r = s.db.row('sf_products', id, 'product_id'); return [r?.short_description, r?.chosen_categories]; }), [['<p>قصير</p>', [4145]], ['<p>لوحده</p>', []]]);
});

Deno.test('a variable product: every page of its variations, each with its picture and its choice by the attribute\'s slug — in both languages', async () => {
  const s = shop({ products: [product(10, { type: 'variable' }), product(11, { type: 'variable', lang: 'ar', translations: { en: 10 } })], vars: { 10: Array.from({ length: 120 }, (_, i) => variation(1000 + i, 10)), 11: [variation(2000, 11, { lang: 'ar', attributes: [{ id: 12, name: 'اللون', slug: 'pa_color', option: 'بيج' }] })] } }); await s.pull();
  assertEquals(s.db.rows('sf_variations').length, 121); const { updated_at: _u, woo_modified_at: _m, ...row } = s.db.row('sf_variations', 1000, 'variation_id');
  assertEquals(row, { variation_id: 1000, product_id: 10, sku: 'V-1000', regular_price: 100, sale_price: 90, price: 90, manage_stock: true, stock_quantity: 4, stock_status: 'instock', image_url: 'https://woo.test/img/v1000.webp', options: { pa_color: 'Beige' } });
  assertEquals(s.db.row('sf_variations', 2000, 'variation_id').options, { pa_color: 'بيج' });
  // a product that changed brings its variations with it, the Arabic one as the English; a second page that is refused deletes nothing
  s.site.vars[11] = [variation(2000, 11, { lang: 'ar', price: '75', date_modified_gmt: '2026-12-29T08:30:00' })]; await s.deliver({ ...s.site.products[1], date_modified_gmt: '2026-12-29T08:30:00' }); assertEquals(s.db.row('sf_variations', 2000, 'variation_id').price, 75);
  s.site.down = (path, page) => path.endsWith('/variations') && page > 1; await s.deliver({ ...s.site.products[0], date_modified_gmt: '2026-12-29T08:40:00' }); assertEquals(s.db.rows('sf_variations').length, 121);
});

Deno.test('an Arabic product keeps its choices: asked in its own language, in the pull and in the daily read; one the site names and does not list is not a product without any', async () => {
  const words = (id: number, option: string, extra: Row = {}) => variation(id, 11, { lang: 'ar', attributes: [{ id: 12, name: 'اللون', slug: 'pa_color', option }], ...extra });
  const s = shop({ products: [product(11, { type: 'variable', lang: 'ar', variations: [2000, 2001] })], vars: { 11: [words(2000, 'بيج'), words(2001, 'أسود')] } }), kept = () => s.db.rows('sf_variations').map((r: Row) => [r.variation_id, r.options.pa_color, r.price]).sort((a: any, b: any) => a[0] - b[0]);
  await s.pull(); assertEquals(kept(), [[2000, 'بيج', 90], [2001, 'أسود', 90]]); s.later(DAY + 60 * 1000); s.site.vars[11] = [words(2000, 'بيج', { price: '70' }), words(2001, 'أسود')]; await s.pull(); assertEquals(kept(), [[2000, 'بيج', 70], [2001, 'أسود', 90]], 'the daily read');
  s.site.vars[11] = []; const run = await s.did(() => s.deliver({ ...s.site.products[0], date_modified_gmt: '2026-12-31T08:30:00' })); assertEquals([kept().length, run.errors], [2, 1], 'nothing is deleted, and it is said'); assertEquals(ms(s.db.row('sf_products', 11, 'product_id').woo_modified_at), ms('2026-12-01T10:00:00Z'), 'the next run asks again');
  s.site.vars[11] = [words(2001, 'أسود')]; Object.assign(s.site.products[0], { variations: [2001], date_modified_gmt: '2026-12-31T08:30:00' }); s.later(16 * 60 * 1000); await s.pull(); assertEquals(kept(), [[2001, 'أسود', 90]]);
});

Deno.test('nothing changed: no write and no question for the variations — the next pull, the same delivery again, and the pull after a delivery', async () => {
  const v = product(10, { type: 'variable' }), s = shop({ products: [product(1), v], vars: { 10: [variation(1000, 10)] } }); await s.pull(); s.later(16 * 60 * 1000);
  const quiet = await s.did(s.pull); assertEquals([quiet.mirror, quiet.products, quiet.variations], [[], 0, 0], 'the next pull');
  const same = await s.did(() => s.deliver(v)); assertEquals([same.mirror, same.variations], [[], 0], 'the same delivery');
  Object.assign(s.site.products[0], { short_description: '<p>new words</p>', date_modified_gmt: '2026-12-29T08:20:00' }); await s.deliver(s.site.products[0]);
  assertEquals(s.db.row('sf_products', 1, 'product_id').short_description, '<p>new words</p>', 'written with the delivery'); s.later(16 * 60 * 1000);
  const after = await s.did(s.pull); assertEquals([after.mirror, after.variations], [[], 0], 'the pull after it');
});

Deno.test('a variation: its new price is its own row and no other; one gone from the site goes; one whose product is not here yet is left without a word', async () => {
  const s = shop({ products: [product(10, { type: 'variable' })], vars: { 10: [variation(1000, 10), variation(1001, 10)] } }); await s.pull();
  const price = await s.did(() => s.deliver(variation(1000, 10, { price: '80', sale_price: '80', date_modified_gmt: '2026-12-29T09:00:00' }))); assertEquals([price.mirror, price.products, price.errors], [['upsert sf_variations 1'], 0, 0]); assertEquals([s.db.row('sf_variations', 1000, 'variation_id').price, s.db.row('sf_variations', 1001, 'variation_id').price], [80, 90]);
  const early = await s.did(() => s.deliver(variation(5000, 500))); assertEquals([early.mirror, early.errors], [[], 0], 'its product is not in `products`');
  s.site.vars[10] = [variation(1001, 10)]; Object.assign(s.site.products[0], { date_modified_gmt: '2026-12-29T09:10:00' }); s.later(16 * 60 * 1000); await s.pull(); assertEquals(s.db.rows('sf_variations').map((r: Row) => r.variation_id), [1001]);
  // a site that does not answer for the variations is not a product without any
  Object.assign(s.site.products[0], { date_modified_gmt: '2026-12-29T09:30:00' }); s.site.down = (path) => path.endsWith('/variations'); await s.deliver(s.site.products[0]); assertEquals(s.db.rows('sf_variations').length, 1, 'nothing is deleted on a refusal');
  s.site.down = null; s.site.vars[10] = [variation(1001, 10, { price: '70', date_modified_gmt: '2026-12-29T09:30:00' })]; s.later(16 * 60 * 1000); await s.pull(); assertEquals(s.db.row('sf_variations', 1001, 'variation_id').price, 70, 'and the next run asks again');
});

Deno.test('the mirror refuses a row: the product is written, the site gets its 200, the log says it once, and the next run brings it', async () => {
  let shut = true; const s = shop({ products: [], fail: (c) => (shut && c.table === 'sf_products' && c.op === 'upsert' ? { code: '23514', message: 'refused' } : null) });
  const p = product(1), first = await s.did(() => s.deliver(p)); assertEquals([s.db.row('products', 1)?.id, s.db.rows('sf_products').length, first.errors], [1, 0, 1]);
  shut = false; s.site.products = [p]; s.later(16 * 60 * 1000); await s.pull(); assertEquals(s.db.row('sf_products', 1, 'product_id').short_description, '<p>short 1</p>');
});

Deno.test('before the migration: the pull and the delivery ask, write and log exactly what they do today', async () => {
  const s = shop({ products: [product(1), product(10, { type: 'variable' })], vars: { 10: [variation(1000, 10)] }, attributes: [{ id: 12, name: 'Color', slug: 'pa_color' }], mirror: false });
  const run = await s.did(s.pull); assertEquals([run.mirror, run.variations, run.errors, run.asked.filter((p: string) => p !== 'wc/v3/products')], [[], 0, 0, []]);
  const sent = await s.did(async () => { await s.deliver(product(2)); await s.deliver(variation(1000, 10)); }); assertEquals([sent.mirror, sent.asked, sent.errors, s.db.row('products', 2).id], [[], [], 0, 2]);
});

Deno.test('the products already here come in 300 a run, both languages, with no write to `products`; one the site no longer knows, or in the trash, is not asked for again', async () => {
  const site = Array.from({ length: 700 }, (_, i) => product(i + 1, { lang: i % 2 ? 'ar' : 'en', translations: i % 2 ? { en: i } : { ar: i + 2 } })), held = (p: Row, more: Row = {}) => ({ id: p.id, name: p.name, lang: p.lang, type: p.type, status: 'publish', woo_modified_at: `${p.date_modified_gmt}+00:00`, photos: [], attrs: {}, ...more });
  const s = shop({ products: site, seed: { products: [...site.map((p) => held(p)), held(product(900)), held(product(901), { status: 'trash', trashed_at: T0 })], sync_state: ['products', 'products_ar', 'products_trash'].map((key) => ({ key, value: { cursor: '2026-12-28T08:00:00Z', done: true } })) } });
  const counts: number[] = []; let writes = 0; for (let i = 0; i < 4; i += 1) { const run = await s.did(s.pull); writes += run.products; counts.push(s.db.rows('sf_products').filter((r: Row) => r.short_description).length); s.later(15 * 60 * 1000); }
  assertEquals([counts, writes], [[300, 600, 700, 700], 0]); const last = await s.did(s.pull); assertEquals([last.mirror, last.asked.filter((p: string) => p === 'wc/v3/products').length], [[], 3], 'nothing is due: the three lists of every pull and no more');
});

Deno.test('the words of the site, once a day: a brand has one number in both languages and a row in each, a new name is one row, and a word that left goes', async () => {
  const s = shop({ products: [product(1)], attributes: [{ id: 12, name: 'Color', slug: 'pa_color' }], terms: { product_brand: [{ id: 4353, name: 'Home', slug: 'home', parent: 0 }], product_cat: [{ id: 1, name: 'Lamps', slug: 'lamps', parent: 0, lang: 'en', translations: { en: 1, ar: 2 } }, { id: 2, name: 'إضاءة', slug: 'lamps-ar', parent: 0, lang: 'ar', translations: { en: 1, ar: 2 } }], pa_color: [{ id: 23, name: 'Beige', slug: 'beige', lang: 'en' }, { id: 24, name: 'Black', slug: 'black', lang: 'en' }] } }); await s.pull();
  const words = () => s.db.rows('sf_terms').map((t: Row) => `${t.taxonomy} ${t.term_id} ${t.lang} ${t.slug} ${t.twin_id ?? '-'}`).sort(); assertEquals(words(), ['pa_color 23 en beige -', 'pa_color 24 en black -', 'product_brand 4353 ar home -', 'product_brand 4353 en home -', 'product_cat 1 en lamps 2', 'product_cat 2 ar lamps-ar 1']);
  s.later(60 * 60 * 1000); const hour = await s.did(s.pull); assert(!hour.asked.some((p: string) => /categories|brands|tags|attributes/.test(p)), 'not every quarter of an hour');
  s.site.terms.pa_color = [{ id: 23, name: 'Beige', slug: 'beige-2', lang: 'en' }]; s.later(DAY); const day = await s.did(s.pull); assertEquals(words().filter((w: string) => w.startsWith('pa_color')), ['pa_color 23 en beige-2 -']); assertEquals(day.mirror.filter((w: string) => w.startsWith('upsert sf_terms')), ['upsert sf_terms 1'], 'the one that changed');
});

Deno.test('a name is kept by its letters, not by its code: the word, the value of a product, its first choice and its variation are one name', async () => {
  const coded = 'WOOD &amp; ROPE', plain = 'WOOD & ROPE', attributes = [{ id: 12, name: 'Color &amp; look', slug: 'pa_color', options: [coded, 'Grey &#8211; 2'], variation: true }];
  const s = shop({ products: [product(10, { type: 'variable', attributes, default_attributes: [{ id: 12, name: 'Color', option: coded }], tags: [{ id: 1, name: 'boho &amp; rustic', slug: 'x' }] })], vars: { 10: [variation(1000, 10, { attributes: [{ id: 12, name: 'Color', slug: 'pa_color', option: coded }] })] },
    attributes: [{ id: 12, name: 'Color', slug: 'pa_color' }], terms: { pa_color: [{ id: 23, name: coded, slug: 'wood-rope', lang: 'en' }], product_brand: [{ id: 5, name: 'A &amp;quot; B', slug: 'a-b', parent: 0 }] } }); await s.pull();
  const row = s.db.row('sf_products', 10, 'product_id'); assertEquals([row.attributes[0].name, row.attributes[0].values, row.default_attributes, row.tags], ['Color & look', [plain, 'Grey – 2'], { pa_color: plain }, ['boho & rustic']]);
  assertEquals([s.db.row('sf_variations', 1000, 'variation_id').options, s.db.rows('sf_terms').filter((t: Row) => t.lang === 'en').map((t: Row) => t.name).sort()], [{ pa_color: plain }, ['A &quot; B', plain]], 'read once: a code written as text stays as it was written');
  s.later(DAY); assertEquals((await s.did(s.pull)).mirror.filter((w: string) => w.includes('sf_terms')), [], 'and it is not a change every day');
});

const held = (p: Row, more: Row = {}): Row => ({ id: p.id, name: p.name, lang: p.lang, type: p.type, status: 'publish', woo_modified_at: p.date_modified_gmt ? `${p.date_modified_gmt}+00:00` : null, photos: [], attrs: {}, ...more });
const pulled = ['products', 'products_ar', 'products_trash'].map((key) => ({ key, value: { cursor: '2026-12-28T08:00:00Z', done: true } }));
const runs = async (s: ReturnType<typeof shop>, n: number, after?: (r: Row) => void) => { for (let i = 0; i < n; i += 1) { const at = s.spent(), r = await s.did(s.pull); after?.({ ...r, took: (s.spent() - at) / 1000 }); s.later(15 * 60 * 1000); } };

Deno.test('a product whose variations the site never gives holds back nothing but itself — in the fill, and in the daily read', async () => {
  // two of them, the first and the last of a page: whichever way it is read, one comes before the others
  const site = Array.from({ length: 420 }, (_, i) => product(i + 1, { type: i % 10 === 4 ? 'variable' : 'simple' })), vars = Object.fromEntries(site.filter((p) => p.type === 'variable').map((p) => [p.id, [variation(1000 + p.id, p.id)]]));
  const s = shop({ products: site, vars, seed: { products: site.map((p) => held(p)), sync_state: pulled } }); s.site.down = (path) => /\/(5|95)\/variations/.test(path); let errors = 0; await runs(s, 4, (r) => { errors = Math.max(errors, r.errors); });
  assertEquals([s.db.rows('sf_products').length, s.db.row('sf_products', 5, 'product_id')?.id ?? null, s.db.rows('sf_variations').length], [418, null, 40]); assert(errors <= 4, `${errors} lines in the log for two products`);
  s.site.vars[415] = [variation(1415, 415, { price: '70' })]; s.later(DAY); await runs(s, 3); assertEquals(s.db.row('sf_variations', 1415, 'variation_id').price, 70, 'the daily read goes past it');
  s.site.down = null; await runs(s, 1); assertEquals([s.db.rows('sf_products').length, s.db.rows('sf_variations').length], [420, 42], 'and they come in when the site gives them');
});

Deno.test('a run has an end: the site takes two seconds over every question, no run is near the 150 seconds of the gateway, and over the runs everything comes in — every variable product and every word, every day', async () => {
  const site = Array.from({ length: 260 }, (_, i) => product(i + 1, { type: i % 2 ? 'variable' : 'simple', lang: i % 4 < 2 ? 'en' : 'ar' })), many = site.filter((p) => p.type === 'variable'), vars = Object.fromEntries(many.map((p) => [p.id, [variation(1000 + p.id, p.id)]]));
  const attributes = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, name: `A${i}`, slug: `pa_a${i}` })), tags = Array.from({ length: 740 }, (_, i) => ({ id: i + 1, name: `tag ${i}`, slug: `tag-${i}`, lang: 'en' })), terms = { product_tag: tags, ...Object.fromEntries(attributes.map((a) => [a.slug, [{ id: 9000 + a.id, name: a.name, slug: `x${a.id}`, lang: 'en' }]])) };
  const s = shop({ products: site, vars, terms, attributes, pace: 2000 }); let longest = 0; await runs(s, 24, (r) => { longest = Math.max(longest, r.took); });
  assertEquals([s.db.rows('sf_products').length, s.db.rows('sf_variations').length, s.db.rows('sf_terms').length], [260, 130, 749]); assert(longest <= 100, `a run asked the site for ${longest} seconds`);
  s.later(DAY); const asked: Record<string, number> = {}; await runs(s, 24, (r) => { longest = Math.max(longest, r.took); for (const p of r.asked) if (p.endsWith('/variations')) asked[p] = (asked[p] ?? 0) + 1; });
  assertEquals([Object.keys(asked).length, Math.max(...Object.values(asked))], [130, 1], 'the day after: each of them once'); assert(longest <= 100, `a run asked the site for ${longest} seconds`);
});

Deno.test('the day after, with nothing changed: the site is asked, and nothing is written or deleted; the same variation delivered twice is written once', async () => {
  const s = shop({ products: [product(10, { type: 'variable' })], vars: { 10: [variation(1000, 10), variation(1001, 10, { sku: '', sale_price: '', stock_quantity: null, manage_stock: false, image: null })] }, attributes: [{ id: 12, name: 'Color', slug: 'pa_color' }], terms: { pa_color: [{ id: 23, name: 'Beige', slug: 'beige', lang: 'en' }] } }); await s.pull(); s.later(DAY + 60 * 1000);
  const day = await s.did(s.pull); assertEquals([day.mirror, day.variations], [[], 1]); const again = await s.did(() => s.deliver(variation(1000, 10))); assertEquals(again.mirror, []);
});

Deno.test('a product the site gives no date for has its row, and is not asked for again', async () => {
  const p = product(1, { date_modified_gmt: null }), s = shop({ products: [p], seed: { products: [held(p)], sync_state: pulled } }); await s.pull(); assertEquals(s.db.row('sf_products', 1, 'product_id')?.short_description, '<p>short 1</p>');
  s.later(15 * 60 * 1000); const next = await s.did(s.pull); assertEquals([next.mirror, next.asked.length], [[], 3]);
});

Deno.test('a list of words the site refuses holds back nothing but itself, and is not asked for every quarter of an hour', async () => {
  const attributes = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, name: `A${i}`, slug: `pa_a${i}` })), one = (id: number, slug: string) => [{ id, name: slug, slug, lang: 'en' }];
  const terms = { product_cat: one(1, 'decor'), product_brand: one(2, 'lamsa'), product_tag: one(3, 'boho'), ...Object.fromEntries(attributes.map((a) => [a.slug, one(9000 + a.id, `x${a.id}`)])) };
  for (const path of [/attributes\/3\/terms/, /products\/brands/]) {
    const s = shop({ terms, attributes, seed: { sync_state: pulled } }); s.site.down = (p) => path.test(p); const asked: number[] = [];
    await runs(s, 4, (r) => { asked.push(r.asked.filter((p: string) => /categories|brands|tags|attributes/.test(p)).length); }); assertEquals([s.db.rows('sf_terms').length, asked.slice(1)], [11, [0, 0, 0]], String(path));
    s.site.down = null; s.later(DAY); await s.pull(); assertEquals(s.db.rows('sf_terms').length, 12, 'the day after it answers');
  }
});

Deno.test('more than a thousand words in one list: the API gives a thousand rows at a time, and every one of them is known', async () => {
  const product_tag = Array.from({ length: 2300 }, (_, i) => ({ id: i + 1, name: `tag ${i}`, slug: `tag-${i}`, lang: 'en' })), s = shop({ terms: { product_tag }, seed: { sync_state: pulled }, maxRows: 1000 }); await s.pull(); assertEquals(s.db.calls.filter((c: any) => c.table === 'sf_terms' && c.op === 'upsert').reduce((n: number, c: any) => n + c.rows.length, 0), 2300);
  s.later(DAY); assertEquals((await s.did(s.pull)).mirror, [], 'nothing changed, nothing is written'); s.site.terms.product_tag = product_tag.filter((t) => t.id !== 2250); s.later(DAY); assertEquals((await s.did(s.pull)).mirror, ['delete sf_terms 0'], 'the one that left goes, wherever it stood');
});
