// «اعمل تصميمك» › what its specs start from — not a test file itself: the tabs' rows from the repo's own seed (tools/design-seed, through its
// own seed()), the customer's page served from design/ at its own address, and a design in each of the review's lists.
import { readFileSync, existsSync } from 'node:fs';
import { extname } from 'node:path';
import { seed, loadSeed } from '../../tools/design-seed/seed.mjs';
import { DEFAULTS, DESIGN, PRODUCTS, SITE } from './design-setup-mock.mjs';

const ROOT = new URL('../../', import.meta.url), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png' };

/** Eight products of the seed on the page, two of them open, and two more that are only on the store. */
export async function seedSetup(mock) {
  const T = { design_occasions: [], design_fonts: [], design_templates: [], design_products: [], design_areas: [], design_product_templates: [] }, S = mock.design, ids = Object.fromEntries(PRODUCTS.map(([k], i) => [k, 9201 + i]));
  await seed({ upsert: async (t, rows) => { rows.forEach((r) => T[t].push({ ...(t === 'design_products' ? { id: 'c0000000-0000-4000-8000-0000000000' + (10 + T[t].length) } : t === 'design_areas' ? { id: 'a1000000-0000-4000-8000-0000000' + (10000 + T[t].length) } : {}), ...r })); }, update: async () => {}, select: async (t, c, [k, , v]) => T[t].filter((x) => x[k] === v) }, loadSeed(), { productIds: ids });
  const row = (id, name, nameAr, price, over) => { const like = mock.products.find((p) => p.id === 9001), pair = { en: id, ar: id + 1000 }; mock.products.push({ ...like, id, sku: 'IBTDS' + id, name, price, regular_price: price + 80, sale_price: price, image_url: SITE + id + '.webp', translation_ids: pair, lang: 'en', status: 'publish', type: 'simple', permalink: 'https://ibtekr.club/en/product/ds-' + id + '/', ...over }, { ...like, id: id + 1000, sku: 'IBTDS' + id, name: nameAr, price, image_url: SITE + id + '.webp', translation_ids: pair, lang: 'ar', permalink: 'https://ibtekr.club/product/ds-' + id + '/', ...over }); };
  PRODUCTS.forEach(([k, ar, en, price]) => row(ids[k], en, ar, price)); row(9301, 'Canvas bag', 'شنطة قماش', 280); row(9302, 'Kitchen apron', 'مريلة مطبخ', 260);
  T.design_products.forEach((p, i) => { p.active = i < 2; p.name_box = null; });
  const used = new Set(T.design_product_templates.map((l) => l.template_id)); T.design_templates = T.design_templates.filter((t) => used.has(t.id)); T.design_templates.forEach((t, i) => { t.updated_at = '2026-12-20T10:00:0' + (i % 10) + 'Z'; });
  S.setup = T; S.all = structuredClone(DEFAULTS); S.stats = { opened: 240, made: 96, seen: 60, cart: 31, ordered: 24, orders: 22, sales: 10240, fixes: 3, templates: {} }; S.lib = {};
}

/** design.ibtekr.club from the repo's own files, with this server's address among those that may frame it; and the products' pictures. */
export async function designSite(page, origin = 'http://localhost:4173', pic = null, csp = null) { // csp: the page's own policy (design/.htaccess), put on it when a test asks
  await page.context().route(DESIGN + '/**', (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname), f = new URL('design' + (p === '/' ? '/index.html' : p), ROOT); if (p.includes('..') || !existsSync(f)) return r.fulfill({ status: 404, body: '' });
    let body = readFileSync(f); if (p === '/js/config.js') body = String(body).replace('export const PARENTS = [', `export const PARENTS = ['${origin}', `); return r.fulfill({ contentType: TYPE[extname(p) || '.html'] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*', ...(csp && p === '/' ? { 'content-security-policy': csp } : {}) }, body });
  });
  await page.context().route(SITE + '**', (r) => { const id = Number(/(\d+)\.webp/.exec(r.request().url())?.[1]), key = PRODUCTS[id - 9201]?.[0]; const own = pic && pic(key || id); return r.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: own || readFileSync(new URL('app/img/design/s-' + ({ mug: 'full', tee: 'options', cush: 'name', book: 'form', cal: 'pages', puz: 'photo', coast: 'many', wood: 'engrave' }[key] || 'full') + '.webp', ROOT)) }); });
}

/** The page with something in every tab, for the specs that walk the whole system (teach-map, ui-rhythm, touch-targets): the tabs' own rows, and a design in each of the review's four lists. */
export async function seedDesign(page, mock) {
  await seedSetup(mock); await designSite(page); const S = mock.design, id = (n) => 'd0000000-0000-4000-8000-00000000000' + n, [MUG, A] = ['b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-0000000000a3'], at = (h) => new Date(Date.now() - h * 3600e3).toISOString(), o = mock.orders[0];
  S.products = [{ id: MUG, print: 'print', file: 'pdf', dpi: 300, mug: true, draw: 'magic' }]; S.areas = [{ id: A, design_product_id: MUG, side: 'wrap', name_ar: '', w_mm: 205, h_mm: 90, clip: 'rect', position: 0 }]; S.fonts = [{ slug: 'lalezar', family: 'Lalezar', weight: 400, name_ar: 'لاله زار' }];
  const row = (n, status, h, x) => ({ id: id(n), no: 1050 + n, status, wait: null, version: 1, lang: 'ar', product: MUG, status_at: at(h), confirmed_at: at(h + 1), approved_at: null, approved_by: null, got_at: null, printed_at: null, asked: null, sent: [], sent_at: null, opened_at: null, was: false, back: false, till: null, notes: [], preview: id(n) + '/preview.webp', files: [], faces: 1, opts: null, fields: [], name: 'المج السحري', image: null, maker: 'Art Craft', order_id: o.id, order: String(o.number || o.id), state: 'جاري التنفيذ', confirm: 'مؤكد بعربون', who: 'سلوى زيتوني', closed: false, paid: true, ...x });
  S.rows = [row(1, 'pending_review', 30, { notes: [{ k: 'onart', id: 't', level: 'warning', area: A }] }), row(2, 'pending_review', 2, { who: 'عمر', paid: false }), row(3, 'needs_changes', 3, { wait: 'edit', asked: 'كبّر الكلام شوية', sent: ['wa'], who: 'ياسمين' }), row(4, 'approved', 5, { files: [{ area: A, path: id(4) + '/IB-1_D-1054_20.5x9cm.pdf', w: 2421, h: 1063, kind: 'pdf' }], approved_by: 'صفوت', approved_at: at(5), who: 'هاني' }), row(5, 'printed', 9, { printed_at: at(9), who: 'منى' })];
  S.docs = Object.fromEntries(S.rows.map((r) => [r.id, { doc_version: 1, area_id: A, prev_doc: null, doc: { v: 1, w: 205, h: 90, bg: '#FFF7EF', objs: [{ id: 'a', k: 'art', tpl: 'mug-party', x: 102.5, y: 45, w: 205, h: 90 }, { id: 't', k: 'text', t: 'كل سنة وإنت طيب', f: 'lalezar', c: '#2E2A1B', z: 14, x: 102, y: 55, al: 'center', mw: 120 }] } }])); S.events = Object.fromEntries(S.rows.map((r) => [r.id, [{ at: r.status_at, what: 'ordered' }]]));
}
