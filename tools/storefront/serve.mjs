// The shell on this machine: the Worker, its three reads answered from the fixtures, and its files from
// storefront/public. The browser test starts it itself (serve(port)) so playwright.config needs no change.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../../storefront/worker.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (f) => readFileSync(root + f, 'utf8');
// what comes out of the crawl and the shop's own fixtures: the pages, the blog, the lists, the site
import { CARDS, CHOICES, WORDS, siteOf, listOf, searchOf, pageOf, postsOf, checkoutOf, areasOf } from './serve-pages.mjs';
const text = (f) => read(f).split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t'));

/** The product the browser tests open first: the one whose address the old site's tables carry. */
const FIRST_ID = 146906;

/** One product for the browser tests: two choices, three variations, one of them sold out, and a review. */
function productOf(args = {}) {
  const path = '/product/lamp-1/';
  // any product but the first answers with no choice made yet: that is what a missing choice looks like
  const noFirst = args.id != null && Number(args.id) !== FIRST_ID;
  return {
    id: 100, lang: 'en', path, other: '/ar/product/lamp-1/',
    name: 'Lamp 1', sku: 'LAMP-1', choose: true, custom: false, one: false, stock: 'in',
    price: 2650, to: null, was: 3690, off: 28,
    images: [
      { src: 'https://ibtekr.club/uploads/lamp.webp', set: '1050x1200 190x217', alt: null },
      { src: 'https://ibtekr.club/uploads/lamp2.webp', set: '1050x1200 190x217', alt: null },
      { src: 'https://ibtekr.club/uploads/lamp3.webp', set: '1050x1200 190x217', alt: null },
    ],
    short: '<p>A lamp made by hand.</p>', html: '<p>The long words of the lamp.</p>',
    options: CHOICES,
    variations: [
      { id: 501, price: 2650, was: 3690, stock: 'in', sku: 'LAMP-SM', image: null,
        options: { pa_color: 'beige', pa_size: 'small' } },
      { id: 502, price: 2900, was: null, stock: 'in', sku: 'LAMP-LG', image: null,
        options: { pa_color: 'beige', pa_size: 'large' } },
      { id: 503, price: 3100, was: null, stock: 'out', sku: 'BLUE-LG', image: null,
        options: { pa_color: 'blue', pa_size: 'large' } },
    ],
    first: noFirst ? {} : { variation_id: 501 },
    brand: { name: 'Lamsa', to: '/brand/lamsa/', image: null, set: null },
    store: { name: 'Ibtekr store', to: '/store/ibtekr/' },
    days: 5, up: [{ label: 'Decor', to: '/product-category/decor/' }],
    prev: null, next: null,
    reviews: { count: 1, average: 5, items: [{ rating: 5, words: 'Lovely', name: 'Mona', day: '2026-12-01' }] },
    fields: [], note: null, related: CARDS.slice(0, 4),
    title: 'Lamp 1 | Ibtekr club', description: 'A lamp made by hand.', index: true,
  };
}

/** The same data the acceptance test gives the Worker, from the same files. `over.product` replaces the one product the
 * browser tests open — SF-041's whole line serves the product the screen just wrote instead of the fixture's lamp. */
export function data(over = {}) {
  const old = JSON.parse(read('tests/fixtures/shell-2026-12.json')), SITE = old.site;
  const rows = text('tests/fixtures/urls-2026-12.txt').map(([status, kind, lang, id, , path, to, name]) => ({
    kind,
    lang,
    id: Number(id) || null,
    path,
    guest: status === '302' ? to : null,
    name: name || null,
  }));
  const redirects = text('tests/fixtures/redirects-2026-12.txt').map(([from, to]) => ({ from, to }));
  const path = (u) => (u ? u.replace(SITE, '') : null);
  const answers = {
    sf_links: () => ({ rows, redirects }),
    sf_site: (args) => siteOf(old, args),
    sf_words: (args) => WORDS[args.lang === 'ar' ? 'ar' : 'en'],
    // SF-031: the list a test hands it, or the shop's own database answering `sf_list` — the same question the Worker
    // asks, so a page drawn from it is drawn from what the mirror really holds (the styles' filter, 31.1)
    sf_list: (args) => (over.list ? over.list(args) : (args.kind === 'search' ? searchOf(args) : listOf(args))),
    // SF-030: صفحة الفورم في تست الخط الكامل — نفس الصفحة اللي الكرول قراها، ببلوك الفورم اللي التست عايزه
    sf_page: (args) => (over.page && args.path === over.page.path
      ? { ...pageOf(old, args, path), ...over.page }
      : pageOf(old, args, path)),
    sf_posts: (args) => postsOf(args.ask || args),
    sf_product: (args) => (over.product ? { ...productOf(args), ...over.product } : productOf(args)),
    sf_cards: (args) => CARDS.filter((card) => (args.ids || []).includes(card.id)),
    // SF-018: the checkout's governorates, its words, and the areas of one governorate
    sf_checkout: (args) => checkoutOf(args),
    sf_areas: (args) => areasOf(args),
  };
  return async (name, args = {}) => {
    const answer = answers[name];
    if (!answer) throw new Error('nobody defined ' + name);
    return answer(args);
  };
}

/** What a file of the shop is, by its ending: the few kinds storefront/public holds. */
const TYPES = { css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', svg: 'image/svg+xml' };

const assets = {
  async fetch(req) {
    const f = root + 'storefront/public' + new URL(req.url).pathname;
    if (!existsSync(f)) return new Response('', { status: 404 });
    const type = TYPES[f.split('.').pop()] || 'application/octet-stream';
    return new Response(readFileSync(f), { headers: { 'content-type': type } });
  },
};

/**
 * The origin the store's own build calls, read off the build: the harness answers that origin (Playwright routes it), so
 * the page's policy has to name it too — the build and the policy cannot disagree about where the functions are.
 */
function buildConfig() {
  const one = /window\.IB_CONFIG = window\.IB_CONFIG \|\| (\{[^;]*\});/.exec(read('storefront/public/imagine/imagine.js'));
  return one ? JSON.parse(one[1]) : {};
}

/** The smart seller's answer on this machine: the shape the imagine function gives `?seller`, the same for everyone. */
export const SELLER = {
  on: true, ready: true, line: 'القطعة دي بتتعمل على قد طلبك', eta: { ar: 'خمسة أيام', en: 'five days' },
  say: { line: 'القطعة دي بتتعمل على قد طلبك', voice: null, rate: 1, pitch: 1, imagine: null },
};

/** Start the shell on `port` (0 = any free one) → { server, port, close }. `over` is `data`'s. */
export function serve(port = 0, over = {}) {
  const env = { SITE: JSON.parse(read('tests/fixtures/shell-2026-12.json')).site, read: data(over), ASSETS: assets,
    // SF-030: الفورم بيتسكّ في الرد، فالتست بياخد سرًا معروف (زي ما الدالة بتاخده في البيئة)
    STORE_DOOR_SECRET: over.secret || 'test-door-secret',
    SUPABASE_URL: buildConfig().supabaseUrl || 'http://the-seller.test',
    SUPABASE_ANON_KEY: buildConfig().supabaseAnonKey || 'the-seller-key',
    fetch: async () => new Response(JSON.stringify(SELLER), { headers: { 'content-type': 'application/json' } }) };
  const server = createServer(async (req, res) => {
    // the quote arrives as a POST: its body is read before the worker sees the request
    const sent = req.method === 'POST' ? await new Promise((ok) => {
      const parts = [];
      req.on('data', (part) => parts.push(part));
      req.on('end', () => ok(Buffer.concat(parts)));
    }) : undefined;
    const init = { method: req.method, headers: req.headers, body: sent };
    const r = await worker.fetch(new Request(env.SITE + req.url, init), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    const body = Buffer.from(await r.arrayBuffer());
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  return new Promise((resolve) =>
    server.listen(port, () => resolve({ server, port: server.address().port, close: () => server.close() }))
  );
}

if (process.argv[1] && process.argv[1].endsWith('serve.mjs')) {
  serve(Number(process.argv[2] || 8787)).then((s) => console.log('the shell is on http://localhost:' + s.port));
}
