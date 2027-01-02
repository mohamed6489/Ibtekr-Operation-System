// The pages of the real shop (`npm run real`): every kind of page, in both languages, from the database behind it.
// The acceptance tests are red until the shop really sells, and nothing in tests/real is changed to turn one green.
// Found a journey wrong? Say so in the request, with the line of the contract it goes against.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import { realShop } from '../../tools/storefront/real/shop.mjs';
import { visitor } from '../../tools/storefront/real/visitor.mjs';
import { one, quiet } from './behind.mjs';

const LAMP_IN_ARABIC = '%D8%A3%D8%A8%D8%A7%D8%AC%D9%88%D8%B1%D8%A9';
const ALWAYS = ['/shop/', '/ar/shop/', '/?s=lamp', `/ar/?s=${LAMP_IN_ARABIC}`, '/cart/', '/checkout/', '/my-account/'];
const ALSO = ['/wishlist/', '/blog/', '/product/vase/', '/product/rug/', '/product/name-sign/', '/product/stool/'];
// the pages that are a screen of their own, by the kind the page says it is
const SCREENS = { '/': 'home', '/ar/': 'home', '/shop/': 'shop', '/ar/shop/': 'shop' };
const OF_EACH = 4; // pages opened of every kind in every language
const BROKEN =
  /(\S+ ){0,3}(undefined|\[object |NaN|\{\{|\{\w+[.}]|null)|This page is still being built|الصفحة دي لسه بتتبني/g;

let shop;
before(async () => {
  shop = await realShop();
});
after(() => shop?.close());

/** Some addresses of every kind and language the shop says it has. */
function someOf(rows) {
  const seen = {};
  const few = ({ kind, lang, guest }) => !guest && (seen[kind + lang] = (seen[kind + lang] || 0) + 1) <= OF_EACH;
  return rows.filter(few).map(({ path }) => path);
}

/** What a person would see broken on a page; an old address is followed once, to a page this small shop has. */
async function brokenOn(who, path, known) {
  let page = await who.open(path);
  if (page.status === 301) {
    const to = page.to.replace(shop.url, '');
    if (!known.has(to)) return [];
    page = await who.open(to);
  }
  if (page.status !== 200) return [String(page.status)];
  return [...new Set(page.words.match(BROKEN) ?? [])];
}

test('R1 · every kind of page opens, in both languages, and shows nothing broken (006 009–014)', async () => {
  const { rows } = (await one(shop, 'select public.sf_links() as links')).links;
  const known = new Set(rows.map(({ path }) => path));
  const who = visitor(shop);
  const wrong = {};
  for (const path of new Set([...ALWAYS, ...ALSO, ...someOf(rows)])) {
    for (const what of await brokenOn(who, path, known)) (wrong[what] ||= []).push(path);
  }
  for (const [path, kind] of Object.entries(SCREENS)) {
    const [, is] = /<body[^>]*\bsf-kind-([\w-]+)/.exec((await who.open(path)).html) ?? [];
    if (is !== kind) (wrong[`opens as ${is} and not as the ${kind}`] ||= []).push(path);
  }
  const said = Object.entries(wrong).map(([what, on]) => `«${what}» on ${on.length}: ${on.slice(0, 3).join(' ')}`);
  assert.deepEqual(said, []);
  assert.equal((await who.open('/product/nobody-made-this/')).status, 404);
});

test('R2 · a page says what the database says: price, list, filter, search, Arabic twin (006 010–012)', async () => {
  const who = visitor(shop);
  const main = async (path) => (await who.open(path)).main;
  assert.match(await main('/product/lamp/'), /\b450 EGP/);
  const shelf = await main('/shop/');
  assert.ok(shelf.includes('Lamp') && shelf.includes('Stool'), 'the shop page does not show the products');
  const decor = await main('/product-category/decor/');
  const missing = ['Lamp', 'Macrame', 'Vase', 'Rug'].filter((name) => !decor.includes(name));
  assert.deepEqual(missing, [], 'a category shows its own products and its children’s');
  const beige = await main('/product-category/decor/?filter_color=beige');
  assert.ok(beige.includes('Vase') && !beige.includes('Macrame'), 'the colour filter does not filter');
  const found = await main('/?s=lamp');
  assert.ok(found.includes('Lamp') && !found.includes('Vase'), 'the search does not find the lamp alone');
  const arabic = await who.open('/ar/product/lamp-ar/');
  assert.ok(arabic.main.includes('أباجورة'), 'the Arabic page has no Arabic name');
  assert.match(arabic.html, /hreflang="en"[^>]*\/product\/lamp\//, 'the Arabic page does not point at its twin');
});

test('R14 · nothing leaves, nothing personal is in a log, nothing is asked that is not there', () => quiet(shop));
