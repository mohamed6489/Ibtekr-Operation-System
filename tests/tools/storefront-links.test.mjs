// The link file of the live site (package storefront-0, output 1): the rules that read a sitemap and an answer, and
// the file itself — its count is pinned, every link has one class, and no link is dead or carries a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../tools/storefront/links-core.mjs';
import { linksOf } from '../../tools/storefront/links.mjs';
import { altsOf, pairsOf, readTwins, WANTED } from '../../tools/storefront/twins.mjs';
import { build as siteWords } from '../../tools/storefront/site-words.mjs';

const read = (f) => readFileSync(new URL('../fixtures/' + f, import.meta.url), 'utf8');

test('reading the sitemap: child maps, links with their languages, repeated rows kept', () => {
  assert.deepEqual(
    L.parseIndex(
      '<sitemapindex><sitemap><loc> https://x.test/a.xml </loc><lastmod>1</lastmod></sitemap><sitemap><loc>https://x.test/b.xml</loc></sitemap></sitemapindex>',
    ),
    ['https://x.test/a.xml', 'https://x.test/b.xml'],
  );
  const one =
    '<url><loc>https://ibtekr.club/shop/</loc><xhtml:link rel="alternate" hreflang="ar" href="https://ibtekr.club/ar/shop/" /></url>';
  assert.deepEqual(
    L.parseUrlset(`<urlset>${one}${one}</urlset>`),
    [1, 2].map(() => ({ loc: 'https://ibtekr.club/shop/', alts: { ar: 'https://ibtekr.club/ar/shop/' } })),
  );
});

test('what a link names', () => {
  const kinds = {
    '/': 'home',
    '/ar/': 'home',
    '/product/a/': 'product',
    '/ar/product/%d9%86/': 'product',
    '/product-category/x/y/': 'category',
    '/store/a/': 'store',
    '/shop/': 'shop',
    '/ar/shop/': 'shop',
    '/project-cat/a/': 'project',
    '/about-us/': 'page',
    '/blog/': 'page',
    '/arabic-lamps/': 'page',
    '/color/black/': 'attribute',
    '/ar/material/x/': 'attribute',
    '/ar/brand/x/': 'brand',
    '/category/x/': 'topic',
  };
  for (const [p, k] of Object.entries(kinds)) assert.equal(L.kindOf(p), k, p);
  assert.equal(L.kindOf('/how-to/', 'post-sitemap.xml'), 'post');
  assert.equal(L.kindOf('/blog/', 'post-sitemap.xml'), 'page');
  assert.equal(L.langOf('/ar/x/'), 'ar');
  assert.equal(L.langOf('/arabic-lamps/'), 'en');
  // a phone as an address: Latin, Arabic digits, encoded
  for (const p of ['/store/12345678/', '/store/٠١٢٣٤٥٦٧/', '/store/' + encodeURIComponent('٠١٢٣٤٥٦٧') + '/']) {
    assert.ok(L.looksPhone(p), p);
  }
  assert.ok(!L.looksPhone('/product/lamp-1234567/'));
  // a shop a bot opened: its name is a web address
  for (const p of ['/store/httpsexample-test/', '/ar/store/http-example/']) assert.ok(L.looksSpam(p), p);
  for (const p of ['/store/m/', '/store/http/', '/product/https-lamp/']) assert.ok(!L.looksSpam(p), p);
});

test('what the site says a page is: from the header, and from <body> when the page comes out of the cache', () => {
  assert.deepEqual(
    L.objectOfHeader(
      '<https://ibtekr.club/wp-json/>; rel="https://api.w.org/", <https://ibtekr.club/wp-json/wp/v2/product/12>; rel="alternate"; title="JSON"',
    ),
    { type: 'product', id: 12 },
  );
  assert.deepEqual(L.objectOfHeader('<https://ibtekr.club/wp-json/wp/v2/product_cat/9>; rel="alternate"'), {
    type: 'category',
    id: 9,
  });
  assert.equal(L.objectOfHeader(null), null);
  const body = (c) => L.objectOfBody(`<html lang="ar"><body class="${c}">`);
  assert.deepEqual(body('rtl single single-product postid-12 x'), { type: 'product', id: 12 });
  assert.deepEqual(body('archive tax-product_cat term-furniture term-7'), { type: 'category', id: 7 });
  assert.deepEqual(body('error404 rtl'), { type: '404', id: null });
  assert.deepEqual(body('page page-id-5'), { type: 'page', id: 5 });
  assert.deepEqual(
    [
      'archive tax-pa_color term-black term-24',
      'archive tax-product_brand term-a term-9',
      'archive category category-x category-16',
    ].map(body),
    [{ type: 'attribute', id: 24 }, { type: 'brand', id: 9 }, { type: 'topic', id: 16 }],
  );
  assert.equal(L.objectOfBody('nothing'), null);
});

test('the verdict of one link', () => {
  const v = (row, seen) => L.verdictOf({ kind: 'product', id: 12, ...row }, seen).verdict;
  assert.equal(v({}, { status: 200, object: { type: 'product', id: 12 } }), 'ok');
  assert.equal(v({}, { status: 200, object: { type: 'product', id: 13 } }), 'wrong', 'another product under this link');
  assert.equal(v({}, { status: 200, object: { type: 'category', id: 12 } }), 'wrong');
  assert.equal(v({}, { status: 200, object: { type: '404', id: null } }), 'dead', 'a 404 page that says 200');
  assert.equal(v({}, { status: 200 }), 'unsure');
  assert.equal(v({ kind: 'store' }, { status: 200 }), 'ok');
  assert.equal(v({}, { status: 404 }), 'dead');
  assert.equal(v({}, { status: 503 }), 'error');
  assert.deepEqual(L.verdictOf({ kind: 'page' }, { status: 301, to: 'https://ibtekr.club/new/?a=1' }), {
    verdict: 'moved',
    to: '/new/?a=1',
  });
});

test('why a link does not open as it should on another address', () => {
  const row = { status: 200, kind: 'product', lang: 'ar', path: '/ar/product/%d9%86/', name: 'نجفة 40 × 60 – "بوهو"' };
  const head = {
      lang: 'ar',
      canonical: 'https://ibtekr.club/ar/product/%D9%86/',
      title: 'Ibtekr',
      h1: ['نجفة 40x60 - “بوهو”'],
    },
    why = (r, seen, h, plan) => L.whyNot({ ...row, ...r }, { status: 200, ...seen }, { ...head, ...h }, plan);
  assert.equal(why({}), null, "the same page: the encoding's case and the typed marks do not matter");
  assert.match(why({}, { status: 404 }), /HTTP 404, expected 200/);
  assert.match(why({}, {}, { lang: 'en' }), /language en/);
  assert.match(why({}, {}, { canonical: null }), /canonical/);
  assert.match(why({}, {}, { canonical: 'https://ibtekr.club/shop/' }), /canonical \/shop\//);
  assert.match(why({}, {}, { h1: ['كرسي'] }), /called «كرسي», expected/);
  assert.equal(why({ kind: 'page' }, {}, { h1: ['كرسي'] }), null, 'a page of our own may be worded anew');
  const cart = { status: 302, kind: 'page', to: '/cart/' };
  assert.equal(why(cart, { status: 302, to: '/cart/' }), null);
  assert.match(why(cart, { status: 302, to: 'https://ibtekr.club/' }), /goes to \/, expected \/cart\//);
  assert.equal(why({}, { status: 301, to: '/shop/' }, {}, '/shop/'), null);
  assert.match(why({}, { status: 301, to: '/' }, {}, '/shop/'), /planned \/shop\//);
  assert.match(why({}, { status: 301, to: '/shop/' }), /HTTP 301, expected 200/, 'a redirect that nobody planned');
  assert.equal(L.plain(' Lamp &#8211; <b>40&#215;60</b> &amp; &quot;Boho&quot;&#x21; '), 'Lamp – 40×60 & "Boho"!');
});

test('the list to ask about: each link once, published products the sitemap leaves out, makers in both languages', () => {
  const rows = [['page-sitemap.xml', '/'], ['product-sitemap1.xml', '/product/a/'], [
    'product-sitemap2.xml',
    '/product/a/',
  ]].map(([map, p]) => ({ map, loc: L.HOST + p }));
  const got = linksOf({
    rows,
    ids: { 'product en': [{ id: 1, path: '/product/a/' }, { id: 2, path: '/product/b/' }] },
    stores: [{ id: 5, path: '/store/m/', products: 3 }, { id: 6, path: '/store/n/', products: 0 }],
  });
  assert.deepEqual(got.map((r) => [r.path, r.from, r.id]), [
    ['/', 's', null],
    ['/product/a/', 's', 1],
    ['/product/b/', 'p', 2],
    ['/store/m/', 'v', 5],
    ['/ar/store/m/', 'v', 5],
    ['/store/n/', 'e', 6],
    ['/ar/store/n/', 'e', 6],
  ], 'v = the maker has products, e = nothing published');
  const more = linksOf({
    rows: [],
    ids: {
      'product en': [{ id: 1, path: '/product/a/', name: 'A' }],
      'product ar': [{ id: 1, path: '/product/a/', name: 'A' }, { id: 2, path: '/ar/product/b/', name: 'ب' }, {
        id: 3,
        path: '/product/b/',
        name: 'B',
      }],
    },
    stores: [],
    archives: [{ id: 7, path: '/color/black/', name: 'Black' }],
  });
  assert.deepEqual(
    more.map((r) => [r.path, r.kind, r.from, r.id, r.name]),
    [
      ['/product/a/', 'product', 'p', 1, 'A'],
      ['/ar/product/b/', 'product', 'p', 2, 'ب'],
      ['/product/b/', 'product', 'p', 3, 'B'],
      ['/color/black/', 'attribute', 'i', 7, 'Black'],
      ['/ar/product/a/', 'product', 'i', 1, 'A'],
    ],
    'i = Google may index it and no sitemap has it: an archive, and the Arabic page of a product without a translation (never in place of another product that owns the address)',
  );
});

test('the links inside a page: other pages of the site only, and the address each old one should go to', () => {
  const html = [
    '/shop/',
    'https://ibtekr.club/product-category/macrame/mirror/',
    '/shop/?filter_color=red',
    '/shop/?add-to-cart=5',
    '/shop/page/2/',
    '/a.pdf',
    '/my-account/orders/',
    '/ar/tag/x/',
    '/store/m/reviews/',
    '/store/m/',
    '#top',
    'https://wa.me/1',
    '/cdn-cgi/l/email-protection',
  ].map((u) => `<a class="x" href="${u}">x</a>`).join('');
  assert.deepEqual([...L.linksIn(html, '/')], ['/shop/', '/product-category/macrame/mirror/', '/store/m/', '/']);
  const opens = new Set([
      '/shop/',
      '/ar/shop/',
      '/product-category/decor/mirror/',
      '/product-category/decor/',
      '/help-center/',
    ]),
    own = {
      'category 240 en': '/product-category/decor/mirror/',
      'category 20 en': '/product-category/decor/tableau/stringart/',
    };
  const of = (path, hops, object, on = 3) =>
      L.aliasOf({ path, on, hops, object }, (t, id, lang) => own[`${t} ${id} ${lang}`], opens),
    cat = (id) => ({ type: 'category', id });
  assert.deepEqual(of('/product-category/macrame/mirror/', [[200, null]], cat(240)), {
    from: '/product-category/macrame/mirror/',
    to: '/product-category/decor/mirror/',
    why: 'an old address the old site still opens, on 3 of its pages',
  });
  assert.equal(
    of('/product-category/stringart/', [[200, null]], cat(20)).to,
    '/product-category/decor/',
    'an empty category: the nearest one above it with products',
  );
  assert.deepEqual(of('/help-centre', [[301, '/help-center/'], [200, null]], null, 1), {
    from: '/help-centre/',
    to: '/help-center/',
    why: 'the old site sends it on, on 1 of its pages',
  });
  assert.equal(of('/portfolio/demo/', [[200, null]], null).to, '/shop/');
  for (
    const [p, h, o] of [
      ['/shop', [[301, '/shop/'], [200, null]], null],
      ['/product-category/decor/MIRROR/', [[200, null]], cat(240)],
      ['/gone/', [[404, null]], null],
      ['/somewhere/', [[200, null]], null],
    ]
  ) assert.equal(of(p, h, o), null, `${p}: a rule, a dead link or nothing we know`);
  const table = [{ from: '/a/', to: '/b/', why: 'x' }];
  assert.deepEqual(L.readRedirects(L.writeRedirects(table, ['note'])), table);
  assert.ok(L.PLANNED.every((r) => L.langOf(r.from) === L.langOf(r.to)));
});

test('the file goes out and comes back the same', () => {
  const rows = [{ status: 200, kind: 'product', lang: 'ar', id: 3, from: 's', path: '/ar/product/b/', name: 'نجفة' }, {
    status: 301,
    kind: 'page',
    lang: 'en',
    id: null,
    from: 's',
    path: '/old/',
    to: '/new/',
  }];
  const text = L.writeFile(rows, ['a note']), back = L.readFile(text);
  assert.match(text, /^# a note\n# count: 2\n/);
  assert.deepEqual(back.counts, { all: 2, 'product ar': 1, 'page en': 1 });
  assert.deepEqual(back.rows, rows);
});

test("the live site's links: the count is pinned, each link once with one class, and nothing dead", () => {
  const file = L.readFile(read('urls-2026-12.txt')),
    left = L.readFile(read('urls-2026-12-out.txt')),
    { all, ...by } = file.counts;
  assert.deepEqual([all, file.rows.length, left.counts.all, left.rows.length], [7178, 7178, 95, 95]);
  assert.deepEqual(by, L.countsOf(file.rows));
  const paths = [...file.rows, ...left.rows].map((r) => r.path);
  assert.equal(new Set(paths).size, paths.length, 'a link is in one file, once');
  for (const r of file.rows) {
    assert.ok(
      r.status === 200 ? !r.to : [301, 302].includes(r.status) && r.to?.startsWith('/'),
      `${r.path} opens, or goes to a page of the site`,
    );
    assert.ok(L.KINDS.includes(r.kind) && ['s', 'p', 'v', 'i'].includes(r.from) && r.lang === L.langOf(r.path), r.path);
    if (r.status === 200 && r.kind !== 'store') assert.ok(r.id, `${r.path}: the WordPress id it opened`);
    if (['product', 'brand', 'attribute', 'post', 'topic'].includes(r.kind)) assert.ok(r.name, `${r.path}: its name`);
  }
  assert.ok(left.rows.every((r) => r.to), 'each one left out says why');
  for (const p of paths) assert.ok(!L.looksPhone(p) && !L.looksSpam(p), "neither a phone nor a bot's shop is written");
});

test('the redirect table: each address goes once to a page that opens, in its own language', () => {
  const file = new Map(L.readFile(read('urls-2026-12.txt')).rows.map((r) => [r.path, r])),
    table = L.readRedirects(read('redirects-2026-12.txt')),
    from = new Set(table.map((r) => r.from));
  assert.equal(table.length, 86);
  assert.equal(from.size, table.length);
  assert.ok(L.PLANNED.every((r) => from.has(r.from)), 'what the owner decided is all here');
  for (const r of table) {
    assert.equal(
      file.has(r.from),
      L.PLANNED.some((p) => p.from === r.from),
      `${r.from}: a link that opens with its own content is sent on only when the owner decided it`,
    );
    assert.equal(file.get(r.to)?.status, 200, r.to);
    assert.ok(!from.has(r.to), `${r.to} is not sent on again`);
    assert.equal(L.langOf(r.from), L.langOf(r.to), r.from);
    assert.ok(r.why);
  }
});

test('the pages of both languages: each pair is two addresses that open, of one kind, and no address is in two', () => {
  const file = new Map(L.readFile(read('urls-2026-12.txt')).rows.map((r) => [r.path, r])),
    twins = readTwins(read('twins-2026-12.txt'));
  assert.equal(twins.length, 108);
  assert.equal(new Set(twins.flat()).size, 216);
  assert.deepEqual(twins, pairsOf(twins, [...file.values()]), 'the file as the tool writes it');
  for (
    const h of JSON.parse(read('shell-2026-12.json')).heads.filter((x) =>
      x.hreflang?.en && x.hreflang?.ar && WANTED.includes(file.get(x.path)?.kind)
    )
  ) assert.ok(twins.some((t) => t[0] === L.pathOf(h.hreflang.en) && t[1] === L.pathOf(h.hreflang.ar)), h.path);
  const rows = [{ path: '/a/', lang: 'en', kind: 'page' }, { path: '/ar/a/', lang: 'ar', kind: 'page' }, {
    path: '/ar/b/',
    lang: 'ar',
    kind: 'post',
  }];
  assert.deepEqual(
    pairsOf([['/a/', '/ar/gone/'], ['/a/', '/ar/b/'], ['/ar/a/', '/a/'], ['/a/', '/ar/a/'], ['/a/', '/ar/a/']], rows),
    [['/a/', '/ar/a/']],
  );
  assert.deepEqual(
    altsOf(
      '<head><link rel="alternate" hreflang="en" href="https://x/a/"><link rel="alternate" type="feed" href="/f"></head><link rel="alternate" hreflang="ar" href="/no">',
    ),
    { en: 'https://x/a/' },
  );
});

// The site's own lines and its pages are written by the tool, never by hand (SF-006): the migration on disk is exactly
// what the five inventory files say, so running the tool again changes no byte.
test('0383 is what the inventory files say', () => {
  const onDisk = readFileSync(new URL('../../supabase/migrations/0453_sf_site_words.sql', import.meta.url), 'utf8');
  assert.equal(onDisk, siteWords());
});
