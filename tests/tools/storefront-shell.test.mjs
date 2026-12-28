// What stands around every page (package SF-008): each link of the menus leads to a page of the new site by its own address and in
// its own language, and the heads are the old site's own. The file is written by tools/storefront/shell.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { langOf, readFile, readRedirects } from '../../tools/storefront/links-core.mjs';
import { PAGES, SPELL, cased, menuOf, nodesOf, offerOf, opener, textOf, tidy } from '../../tools/storefront/shell.mjs';

const read = (f) => readFileSync(new URL('../../tests/fixtures/' + f, import.meta.url), 'utf8'), SITE = 'https://ibtekr.club';
const text = read('shell-2026-12.json'), d = JSON.parse(text), { rows } = readFile(read('urls-2026-12.txt')), redirects = readRedirects(read('redirects-2026-12.txt'));
const PLACES = ['top', 'nav', 'member', 'drawer', 'bottom', 'posts'], linksOf = (m) => [...PLACES.flatMap((k) => m[k]), ...m.lists.flatMap((l) => l.links)];

test('every link of the menus is a page of the link file, by its own address, in the language of the menu', () => {
  const open = new Map(rows.map((r) => [r.path, r])), sent = new Set(redirects.map((r) => r.from));
  assert.equal(text, textOf(d) + '\n');
  for (const [lang, m] of Object.entries(d.menus)) {
    const all = linksOf(m); assert.ok(all.length > 85, `${lang}: ${all.length} links`);
    for (const x of all) {
      const turn = x.to === (lang === 'ar' ? '/' : '/ar/') && /^(English|العربية)$/.test(x.label);
      assert.equal(open.get(x.to)?.status, 200, `${lang}: ${x.label} → ${x.to}`); assert.ok(!sent.has(x.to), x.to); assert.ok(turn || langOf(x.to) === lang, `${lang}: ${x.label} → ${x.to}`);
      assert.ok(x.label && x.label === (SPELL[x.label] ?? x.label) && !/^\d|\s{2}/.test(x.label), x.label);
    }
    assert.ok(m.social.length === 5 && m.social.every((x) => /^https:\/\/www\.[a-z]+\.com\/\S+$/.test(x.to) && !/utm|is_from|sender/.test(x.to)));
    assert.deepEqual(m.nav.filter((x) => x.d === 1).length, 4); assert.ok(m.nav.every((x, i) => i === 0 ? x.d === 0 : x.d <= m.nav[i - 1].d + 1), 'nothing hangs under nothing');
  }
  const { en, ar } = d.menus; assert.deepEqual([en.offer, ar.offer], [{ text: 'Extra 10% off on your first order', code: 'Ibtekr10' }, { text: 'خصم إضافي 10% على أول طلب', code: 'Ibtekr10' }]); assert.equal(offerOf('no code here'), null);
  for (const k of ['top', 'member', 'drawer', 'bottom', 'posts']) assert.equal(en[k].length, ar[k].length, k);
  assert.deepEqual([en.lists, ar.lists].map((l) => l.map((x) => x.links.length)), [[4, 7], [4, 7]]); assert.equal(new Set(ar.drawer.map((x) => x.label)).size, ar.drawer.length, 'no two lines of the drawer say the same');
});

test('the heads: a page of every kind in both languages, each naming itself and its other language', () => {
  assert.deepEqual(d.heads.map((h) => `${h.kind} ${h.lang}`), PAGES.flatMap(([k]) => [`${k} en`, `${k} ar`]));
  const at = (kind, lang) => d.heads.find((h) => h.kind === kind && h.lang === lang), base = (p) => p.replace(/\?.*|page\/\d+\/$/g, '');
  for (const h of d.heads.filter((x) => x.canonical && x.kind !== 'brand')) assert.equal(h.canonical, SITE + (/filtered/.test(h.kind) ? base(h.path) : h.path), `${h.kind} ${h.lang}`);
  for (const [kind, en, ar] of PAGES.filter(([k]) => ['home', 'shop', 'category', 'product variable', 'page', 'blog', 'topic', 'cart'].includes(k))) for (const lang of ['en', 'ar']) assert.deepEqual(at(kind, lang).hreflang, { ar: SITE + ar, en: SITE + en, 'x-default': SITE + en }, `${kind} ${lang}`);
  assert.deepEqual(d.heads.filter((h) => /noindex/.test(h.robots ?? '')).map((h) => h.kind), ['search', 'search', 'cart', 'cart', 'account', 'account', 'missing', 'missing']);
  assert.deepEqual(d.heads.filter((h) => h.status !== 200).map((h) => [h.kind, h.status]), [['checkout', 302], ['checkout', 302], ['missing', 404], ['missing', 404]]);
  assert.ok(d.ld.some((n) => n['@type'] === 'Product' && n.offers)); assert.doesNotMatch(text, /"author"|\/author\/|"Person",? *"@id"|telephone/);
});

test('one menu, from the page to the new site', () => {
  const opens = opener([{ path: '/product-category/decor/wall-hanger/', status: 200 }, { path: '/ar/help-centre/', status: 200 }, { path: '/help-center/', status: 200 }, { path: '/product-category/kitchen-ware/', status: 200 }, { path: '/brand/tbs/', status: 200 }, { path: '/ar/', status: 200 }, { path: '/', status: 200 }],
    [{ from: '/help-centre/', to: '/help-center/' }, { from: '/product-category/tissue-holder/', to: '/product-category/kitchen-ware/' }, { from: '/product-category/macrame/wall-hanger/', to: '/product-category/decor/wall-hanger/' }]);
  assert.deepEqual(['/help-centre', '/product-category/macrame/Wall-Hanger/', '/shop/?filter_brand=tbs', '/nowhere/', 'https://www.tiktok.com/@a?is_from_webapp=1', 'https://www.facebook.com/profile.php?id=7&x=1'].map((h) => opens(h.startsWith('/') ? SITE + h : h)), ['/help-center/', '/product-category/decor/wall-hanger/', '/brand/tbs/', null, 'https://www.tiktok.com/@a', 'https://www.facebook.com/profile.php?id=7']);
  const x = (label, href, more) => ({ d: 0, label, href: SITE + href, ...more });
  assert.deepEqual(menuOf([x('WALL MACRAME', '/product-category/macrame/Wall-Hanger/'), x('Tissue holder', '/product-category/tissue-holder/'), x('', '/shop/?filter_brand=tbs'), x('', '/shop/?filter_brand=none')], opens, 'en', {}, { '/brand/tbs/': 'TBS' }),
    { links: [{ d: 0, label: 'Wall macrame', to: '/product-category/decor/wall-hanger/', was: { label: 'WALL MACRAME', href: '/product-category/macrame/Wall-Hanger/' } }, { d: 0, label: 'TBS', to: '/brand/tbs/', was: { href: '/shop/?filter_brand=tbs' } }], gone: ['Tissue holder: /product-category/tissue-holder/', 'none: /shop/?filter_brand=none'] });
  // an Arabic menu that opens an English page goes to the Arabic one; the switch to the other language is meant
  assert.deepEqual(menuOf([x('مركز المساعدة', '/help-centre/'), x('English', '/', { turn: true })], opens, 'ar', { 'مركز المساعدة': '/ar/help-centre/' }).links, [{ d: 0, label: 'مركز المساعدة', to: '/ar/help-centre/', was: { href: '/help-centre/' } }, { d: 0, label: 'English', to: '/' }]);
  assert.deepEqual(['CONTaCT US', 'sell on ibtekr', 'TBS', 'Blog', 'المدونة'].map(cased), ['Contact us', 'Sell on Ibtekr', 'Tbs', 'Blog', 'المدونة']); // a brand's name is never cased: it comes from the file
  assert.deepEqual(nodesOf(['{"@graph":[{"@type":"A"},{"@type":"B"}]}', '[{"@type":"C"}]', '{oops']).map((n) => n['@type']), ['A', 'B', 'C', 'broken']); assert.deepEqual(tidy({ name: 'x', author: { name: 'y' }, telephone: '1', list: [1, 2, 3] }), { name: 'x', list: [1, 2] });
});
