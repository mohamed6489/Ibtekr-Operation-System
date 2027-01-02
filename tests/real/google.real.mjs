// What a search engine is told by the real shop (`npm run real`) on the day it is open: every page has a name of its
// own, says where it lives and which page is its twin, tells what it sells at the price a person reads, and is found
// from the maps. Rules S1–S10; what Google's own help says behind each line is in brief-SF-044-v1.md §2.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import { realShop } from '../../tools/storefront/real/shop.mjs';
import { visitor } from '../../tools/storefront/real/visitor.mjs';
import { openTagsOf } from '../storefront/read-html.mjs';
import { one, quiet } from './behind.mjs';
import { factsOf, headOf, mapOf } from './heads.mjs';

const OTHER = { en: 'ar', ar: 'en' };
const DIRECTION = { en: 'ltr', ar: 'rtl' };
/** How long a name may be, in letters: what a result shows, with a little to spare. */
const LENGTH = { title: [10, 70], description: [50, 170] };
/** What is nobody's to find: a person's own pages, and a search. */
const PRIVATE = ['/cart/', '/checkout/', '/my-account/', '/wishlist/', '/track/', '/?s=lamp'];
const DECOR = '/product-category/decor/';
const MOST_SAID = 40; // lines of one failure: the rest say the same

let shop, who, heads;
before(async () => {
  shop = await realShop({ live: true });
  who = visitor(shop);
  const { rows } = (await one(shop, 'select public.sf_links() as links')).links;
  heads = new Map();
  for (const { path, guest } of rows) {
    const page = guest ? { status: 0 } : await who.open(path);
    if (page.status === 200) heads.set(decodeURI(path), { ...headOf(page.html), html: page.html });
  }
});
after(() => shop?.close());

/** The part of an address after the shop's name, in letters a person reads; what is not an address stays as it is. */
function placeOf(address) {
  if (!URL.canParse(address ?? '')) return String(address);
  const { pathname, search } = new URL(address);
  return decodeURI(pathname + search);
}
const langOf = (at) => (at.startsWith('/ar/') ? 'ar' : 'en');
const isOpen = ({ robots }) => !robots.includes('noindex');
const found = () => [...heads].filter(([, head]) => isOpen(head));
/** The lines of a page that are wrong, out of rows of [is it wrong, what is said]. */
const told = (at, rows) => rows.filter(([isWrong]) => isWrong).map(([, words]) => `${at}: ${words}`);
/** Ends a test with everything that is wrong, or with nothing. */
const none = (wrong) => assert.equal(wrong.length, 0, `${wrong.length}:\n${wrong.slice(0, MOST_SAID).join('\n')}`);

test('S1 · what a page says is in the page that is sent: its name, its price, its products, its links', async () => {
  const SAID = {
    '/product/macrame/': ['Macrame', '750', '900', 'Maker Two'],
    '/ar/product/macrame-ar/': ['مكرمية', '750'],
    [DECOR]: ['Lamp', 'Vase', '450'],
  };
  const wrong = [];
  for (const [at, words] of Object.entries(SAID)) {
    const { main } = await who.open(at);
    wrong.push(...told(at, words.map((word) => [!main.includes(word), `sent without «${word}»`])));
  }
  const links = openTagsOf(heads.get(DECOR).html, 'a').map(({ href }) => placeOf(new URL(href ?? '', shop.url).href));
  const goes = ['lamp', 'vase', 'rug'].map((name) => `/product/${name}/`);
  none([...wrong, ...told(DECOR, goes.map((to) => [!links.includes(to), `no link goes to ${to}`]))]);
});

/** What is wrong with the names of one page. */
function namesWrong(at, { titles, descriptions, h1 }) {
  const said = { title: titles[0] ?? '', description: descriptions[0] ?? '' };
  const isLong = ([what, [least, most]]) => [
    said[what].length < least || said[what].length > most,
    `a ${what} of ${said[what].length} letters: ${said[what]}`,
  ];
  return told(at, [
    [titles.length !== 1, `${titles.length} titles`],
    [h1.length !== 1, `${h1.length} big headings`],
    [h1.join().includes('|'), `its heading is its title for Google: ${h1}`],
    ...Object.entries(LENGTH).map(isLong),
  ]);
}

/** The pages of one language that have the same words for a name. */
function sharedBy(name) {
  const pages = {};
  for (const [at, head] of found()) if (head[name][0]) (pages[head.lang + head[name][0]] ||= []).push(at);
  return Object.values(pages).filter((all) => all.length > 1).map((all) => `one of ${name} on ${all.join(' and ')}`);
}

test('S2 · a page has one title, one description and one big heading, and they are nobody else’s', () =>
  none([...found().flatMap(([at, head]) => namesWrong(at, head)), ...sharedBy('titles'), ...sharedBy('descriptions')]));

/** What is wrong with the way one page names itself and its twin. */
function twinWrong(at, { lang, dir, canonical, twins }) {
  const to = twins[OTHER[lang]];
  const back = heads.get(placeOf(to))?.twins[lang];
  const alone = told(at, [
    [lang !== langOf(at) || dir !== DIRECTION[lang], `its language is ${lang} ${dir}`],
    [canonical.length !== 1 || placeOf(canonical[0]) !== at, `says it lives at ${canonical}`],
  ]);
  if (!to) return alone;
  return alone.concat(told(at, [
    [placeOf(twins[lang]) !== at, `names ${twins[lang]} where it should name itself`],
    [twins['x-default'] !== twins.en, `x-default is ${twins['x-default']}`],
    [placeOf(back) !== at, `its twin ${placeOf(to)} names ${back} back`],
  ]));
}

test('S3 · a page names itself and its twin in the other language, and the twin names it back', () => {
  const inBoth = found().filter(([, { twins }]) => twins.ar && twins.en);
  assert.ok(inBoth.length > 10, 'the pages in two languages say so');
  none(found().flatMap(([at, head]) => twinWrong(at, head)));
});

const of = (at) => factsOf(heads.get(at).html);
const missing = (fact, keys) => keys.map((key) => [!fact?.[key], `does not tell its ${key}`]);

test('S4 · a product tells what the page shows: its name, pictures, maker, price, and whether it can be had', () => {
  const lamp = of('/product/lamp/').Product;
  const { Product, ProductGroup } = of('/product/vase/');
  const choices = ProductGroup?.hasVariant ?? [];
  const all = JSON.stringify([lamp, Product, ProductGroup]);
  none([
    ...told('the lamp', [
      ...missing(lamp, ['name', 'image', 'description', 'sku', 'brand']),
      ...missing(lamp?.offers, ['url', 'availability']),
      [Number(lamp?.offers?.price) !== 450 || lamp?.offers?.priceCurrency !== 'EGP', 'another price than the page'],
      [!String(lamp?.offers?.availability).endsWith('InStock'), 'there are five, and it says there are none'],
    ]),
    ...told('the stool', [[
      !JSON.stringify(of('/product/stool/').Product).includes('OutOfStock'),
      'sold out, and not said',
    ]]),
    ...told('the vase', [
      [choices.length !== 4, `has four choices and tells ${choices.length}`],
      [!choices.every(({ offers }) => offers?.['@type'] === 'Offer' && offers.price), 'a choice without its own price'],
      [all.includes('AggregateOffer'), 'tells a range where every choice has a price'],
    ]),
    ...told('all', [[all.includes('aggregateRating'), 'a rating, and nobody rated anything']]),
  ]);
});

test('S4b · the shop tells who it is, how it delivers and what comes back, once; and every trail has its names', () => {
  const home = of('/');
  const us = home.OnlineStore ?? home.Organization;
  const trails = found().map(([at]) => [at, of(at).BreadcrumbList?.itemListElement]).filter(([, steps]) => steps);
  const nameless = (steps) => steps.length < 2 || steps.some(({ name, item }) => !name || !item);
  none([
    ...told(
      'the shop',
      missing(us, ['name', 'url', 'logo', 'sameAs', 'hasMerchantReturnPolicy', 'hasShippingService']),
    ),
    ...told('/product/lamp/', [[
      of('/product/lamp/').BreadcrumbList?.itemListElement.length !== 4,
      'its trail is not four steps',
    ]]),
    ...trails.flatMap(([at, steps]) => told(at, [[nameless(steps), 'a step of its trail has no name or no address']])),
  ]);
});

test('S5 · a person’s own pages and a search stay out of Google, a cut list is its full list, the rest is in', async () => {
  const wrong = [];
  for (const at of PRIVATE) {
    const page = await who.open(at);
    wrong.push(...told(at, [[page.status === 200 && isOpen(headOf(page.html)), 'is open to Google']]));
  }
  for (const cut of ['?filter_color=beige', 'page/1/?filter_color=beige', '?orderby=price', '?utm_source=x']) {
    const page = await who.open(DECOR + cut);
    const { robots, canonical } = headOf(page.html);
    const isBare = page.status === 301 || robots.includes('noindex') || placeOf(canonical[0]) === DECOR;
    wrong.push(...told(DECOR + cut, [[!isBare, 'is one more page for Google']]));
  }
  for (const at of ['/', '/ar/', '/shop/', DECOR, '/product/lamp/', '/product/stool/']) {
    wrong.push(...told(at, [[!heads.get(at)?.robots.startsWith('index'), `is closed: ${heads.get(at)?.robots}`]]));
  }
  none(wrong);
});

test('S6 · the maps lead to every page that is open, and to nothing else', async () => {
  const robots = await who.open('/robots.txt');
  assert.equal(robots.status, 200, 'robots.txt does not open');
  assert.doesNotMatch(robots.html, /^Disallow: \/\s*$/m, 'an open shop closes itself');
  assert.doesNotMatch(
    robots.html,
    /^Disallow: \/(_sf|media|cart|checkout|wishlist)/m,
    'a closed page cannot say noindex',
  );
  const index = await who.open(placeOf(/^Sitemap: (.+)$/m.exec(robots.html)?.[1]));
  const listed = [];
  for (const file of mapOf(index.html)) listed.push(...mapOf((await who.open(placeOf(file))).html).map(placeOf));
  const open = new Set(found().map(([at]) => at));
  none([
    ...told('no map leads to', [...open].map((at) => [!listed.includes(at), at])),
    ...told('a map leads to', listed.map((at) => [!open.has(at), at])),
    ...told('twice in the maps', listed.map((at, i) => [listed.indexOf(at) !== i, at])),
  ]);
});

test('S7 · what moved is one step away, what never was is a 404, and no page says it is somewhere else', async () => {
  const moved = await one(shop, 'select path_from as from from public.sf_redirects order by 1 limit 1');
  const answer = await who.open(moved.from);
  const next = await who.open(placeOf(new URL(answer.to ?? '', shop.url).href));
  const doubled = await who.open('//shop//');
  none(told('an address', [
    [![301, 308].includes(answer.status), `that moved answers ${answer.status}`],
    [[301, 302, 308].includes(next.status), 'that moved moves again'],
    [(await who.open('/product/nobody-made-this/')).status !== 404, 'that never was opens'],
    [(await who.open('/shop/page/999/')).status !== 404, 'past the last page opens'],
    [(await who.open('/eror-404/')).status === 200, 'of an error opens as a page'],
    [
      doubled.status === 301 && placeOf(new URL(doubled.to, shop.url).href) !== '/shop/',
      'of two slashes loses its page',
    ],
  ]));
});

const IS_FILE = /\.(jpe?g|png|webp|svg)$|^IMG/i; // the name of a file, and not what is in the picture
/** What is wrong with the pictures of one page. */
function picturesWrong(at, { lang, html }) {
  const pictures = openTagsOf(/<main[\s\S]*<\/main>/.exec(html)?.[0] ?? '', 'img');
  const latin = ({ alt = '' }) => lang === 'ar' && /^[\x20-\x7e]*[a-z]{3}[\x20-\x7e]*$/i.test(alt);
  return told(at, [
    [pictures.some(({ alt }) => alt === undefined || IS_FILE.test(alt)), 'a picture that does not say what is in it'],
    [
      pictures.filter(latin).length === pictures.length && pictures.length,
      'no picture speaks Arabic on an Arabic page',
    ],
    [pictures.some(({ width, height }) => !Number(width) || !Number(height)), 'a picture without its size'],
    [pictures.some(({ src }) => !src), 'a picture of nothing'],
    [pictures[0]?.loading === 'lazy', 'its first picture waits to be seen'],
  ]);
}

test('S8 · a picture says what is in it in the page’s language and has its size, and the first one does not wait', () =>
  none(found().flatMap(([at, head]) => picturesWrong(at, head))));

test('S9 · nothing leaves, nothing personal is in a log, nothing is asked that is not there', () => quiet(shop));
