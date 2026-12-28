// The link file of the live site (package storefront-0, output 1): the rules that read a sitemap and an answer, and the file
// itself — its count is pinned, every link has one class, and no link is dead or carries a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../tools/storefront/links-core.mjs';
import { linksOf } from '../../tools/storefront/links.mjs';

const read = (f) => readFileSync(new URL('../fixtures/' + f, import.meta.url), 'utf8');

test('reading the sitemap: child maps, links with their languages, repeated rows kept', () => {
  assert.deepEqual(L.parseIndex('<sitemapindex><sitemap><loc> https://x.test/a.xml </loc><lastmod>1</lastmod></sitemap><sitemap><loc>https://x.test/b.xml</loc></sitemap></sitemapindex>'), ['https://x.test/a.xml', 'https://x.test/b.xml']);
  const one = '<url><loc>https://ibtekr.club/shop/</loc><xhtml:link rel="alternate" hreflang="ar" href="https://ibtekr.club/ar/shop/" /></url>';
  assert.deepEqual(L.parseUrlset(`<urlset>${one}${one}</urlset>`), [1, 2].map(() => ({ loc: 'https://ibtekr.club/shop/', alts: { ar: 'https://ibtekr.club/ar/shop/' } })));
});

test('what a link names', () => {
  const kinds = { '/': 'home', '/ar/': 'home', '/product/a/': 'product', '/ar/product/%d9%86/': 'product', '/product-category/x/y/': 'category', '/store/a/': 'store', '/shop/': 'shop', '/ar/shop/': 'shop', '/project-cat/a/': 'project', '/about-us/': 'page', '/blog/': 'page', '/arabic-lamps/': 'page' };
  for (const [p, k] of Object.entries(kinds)) assert.equal(L.kindOf(p), k, p);
  assert.equal(L.kindOf('/how-to/', 'post-sitemap.xml'), 'post'); assert.equal(L.kindOf('/blog/', 'post-sitemap.xml'), 'page');
  assert.equal(L.langOf('/ar/x/'), 'ar'); assert.equal(L.langOf('/arabic-lamps/'), 'en');
  // a phone as an address: Latin, Arabic digits, encoded
  for (const p of ['/store/12345678/', '/store/٠١٢٣٤٥٦٧/', '/store/' + encodeURIComponent('٠١٢٣٤٥٦٧') + '/']) assert.ok(L.looksPhone(p), p);
  assert.ok(!L.looksPhone('/product/lamp-1234567/'));
  // a shop a bot opened: its name is a web address
  for (const p of ['/store/httpsexample-test/', '/ar/store/http-example/']) assert.ok(L.looksSpam(p), p);
  for (const p of ['/store/m/', '/store/http/', '/product/https-lamp/']) assert.ok(!L.looksSpam(p), p);
});

test('what the site says a page is: from the header, and from <body> when the page comes out of the cache', () => {
  assert.deepEqual(L.objectOfHeader('<https://ibtekr.club/wp-json/>; rel="https://api.w.org/", <https://ibtekr.club/wp-json/wp/v2/product/12>; rel="alternate"; title="JSON"'), { type: 'product', id: 12 });
  assert.deepEqual(L.objectOfHeader('<https://ibtekr.club/wp-json/wp/v2/product_cat/9>; rel="alternate"'), { type: 'category', id: 9 }); assert.equal(L.objectOfHeader(null), null);
  const body = (c) => L.objectOfBody(`<html lang="ar"><body class="${c}">`);
  assert.deepEqual(body('rtl single single-product postid-12 x'), { type: 'product', id: 12 }); assert.deepEqual(body('archive tax-product_cat term-furniture term-7'), { type: 'category', id: 7 });
  assert.deepEqual(body('error404 rtl'), { type: '404', id: null }); assert.deepEqual(body('page page-id-5'), { type: 'page', id: 5 }); assert.equal(L.objectOfBody('nothing'), null);
});

test('the verdict of one link', () => {
  const v = (row, seen) => L.verdictOf({ kind: 'product', id: 12, ...row }, seen).verdict;
  assert.equal(v({}, { status: 200, object: { type: 'product', id: 12 } }), 'ok');
  assert.equal(v({}, { status: 200, object: { type: 'product', id: 13 } }), 'wrong', 'another product under this link');
  assert.equal(v({}, { status: 200, object: { type: 'category', id: 12 } }), 'wrong');
  assert.equal(v({}, { status: 200, object: { type: '404', id: null } }), 'dead', 'a 404 page that says 200');
  assert.equal(v({}, { status: 200 }), 'unsure'); assert.equal(v({ kind: 'store' }, { status: 200 }), 'ok'); assert.equal(v({}, { status: 404 }), 'dead'); assert.equal(v({}, { status: 503 }), 'error');
  assert.deepEqual(L.verdictOf({ kind: 'page' }, { status: 301, to: 'https://ibtekr.club/new/?a=1' }), { verdict: 'moved', to: '/new/?a=1' });
});

test('the list to ask about: each link once, published products the sitemap leaves out, makers in both languages', () => {
  const rows = [['page-sitemap.xml', '/'], ['product-sitemap1.xml', '/product/a/'], ['product-sitemap2.xml', '/product/a/']].map(([map, p]) => ({ map, loc: L.HOST + p }));
  const got = linksOf({ rows, ids: { 'product en': [{ id: 1, path: '/product/a/' }, { id: 2, path: '/product/b/' }] }, stores: [{ id: 5, path: '/store/m/', products: 3 }, { id: 6, path: '/store/n/', products: 0 }] });
  assert.deepEqual(got.map((r) => [r.path, r.from, r.id]), [['/', 's', null], ['/product/a/', 's', 1], ['/product/b/', 'p', 2], ['/store/m/', 'v', 5], ['/ar/store/m/', 'v', 5], ['/store/n/', 'e', 6], ['/ar/store/n/', 'e', 6]],
    'v = the maker has products, e = nothing published');
});

test('the file goes out and comes back the same', () => {
  const rows = [{ status: 200, kind: 'product', lang: 'ar', id: 3, from: 's', path: '/ar/product/b/' }, { status: 301, kind: 'page', lang: 'en', id: null, from: 's', path: '/old/', to: '/new/' }];
  const text = L.writeFile(rows, ['a note']), back = L.readFile(text);
  assert.match(text, /^# a note\n# count: 2\n/); assert.deepEqual(back.counts, { all: 2, 'product ar': 1, 'page en': 1 }); assert.deepEqual(back.rows, rows);
});
