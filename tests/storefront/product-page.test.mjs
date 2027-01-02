// SF-011 · the product page on the server: one H1, the crumbs, the price the choice names, the choices the variations
// allow, and what Google is told (spec §7 S1–S9). No script runs: this is the HTML the Worker answers with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';

const at = (path) => new URL('../../' + path, import.meta.url);
const json = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const shell = json('tests/fixtures/shell-2026-12.json');
const SITE = shell.site;
const rows = readFileSync(at('tests/fixtures/urls-2026-12.txt'), 'utf8').split('\n')
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => {
    const [status, kind, lang, id, , path, to] = line.split('\t');
    return { status, kind, lang, id: Number(id) || null, path, guest: status === '302' ? to : null };
  });
/** The address of a real product in the old site's tables: the route reads the id from there, not from the address. */
const PRODUCT = rows.find((one) => one.kind === 'product' && one.lang === 'en').path;
const ASSETS = {
  async fetch(request) {
    const file = 'storefront/public' + new URL(request.url).pathname;
    return existsSync(at(file)) ? new Response(readFileSync(at(file))) : new Response('', { status: 404 });
  },
};

/** One product as SF-014 answers with it: a colour and a size, a first choice, and pictures. */
function productOf(instead = {}) {
  const options = [
    {
      key: 'pa_color',
      label: 'Colour',
      choose: true,
      show: false,
      values: [
        { slug: 'beige', label: 'Beige', to: '/colour/beige/' },
        { slug: 'blue', label: 'Blue', to: '/colour/blue/' },
        { slug: 'soft-green', label: 'Soft green', to: '/colour/soft-green/' },
      ],
    },
    {
      key: 'pa_size',
      label: 'Size',
      choose: true,
      show: false,
      values: [
        { slug: 'small', label: 'Small', to: '/size/small/' },
        { slug: 'large', label: 'Large', to: '/size/large/' },
      ],
    },
    {
      key: 'pa_material',
      label: 'Material',
      choose: false,
      show: true,
      values: [
        { slug: 'wool', label: 'Wool', to: '/material/wool/' },
      ],
    },
  ];
  const variations = [
    { id: 501, price: 2650, was: 3690, stock: 'in', sku: 'LAMP-SM', options: { pa_color: 'beige', pa_size: 'small' } },
    { id: 502, price: 2900, was: null, stock: 'in', sku: 'LAMP-LG', options: { pa_color: 'beige', pa_size: 'large' } },
    { id: 503, price: 3100, was: null, stock: 'out', sku: 'BLUE-LG', options: { pa_color: 'blue', pa_size: 'large' } },
  ];
  return {
    id: 900,
    lang: 'en',
    path: PRODUCT,
    other: '/ar/product/لمبة/',
    name: 'A lamp',
    sku: 'LAMP',
    choose: true,
    custom: false,
    one: false,
    stock: 'in',
    price: 2650,
    to: null,
    was: 3690,
    off: 28,
    images: [{ src: 'https://ibtekr.club/uploads/lamp.webp', set: '1050x1200 190x217', alt: null }],
    short: '<p>A lamp made by hand.</p>',
    html: '<p>The long words.</p>',
    options,
    variations,
    first: { variation_id: 501 },
    brand: { name: 'Lamsa', to: '/brand/lamsa/', image: null, set: null },
    store: { name: 'Ibtekr store', to: '/store/ibtekr/' },
    days: 5,
    up: [{ label: 'Decor', to: '/product-category/decor/' }],
    prev: { name: 'Before', path: '/product/before/' },
    next: { name: 'After', path: '/product/after/' },
    reviews: { count: 3, average: 4.7, items: [{ rating: 5, words: 'Lovely', name: 'Mona', day: '2026-12-01' }] },
    fields: [],
    note: null,
    related: [],
    title: 'A lamp | Ibtekr club',
    description: 'A lamp made by hand.',
    index: true,
    ...instead,
  };
}

/** The Worker asked for one address, with the catalogue answering as the test says. */
async function ask(path, { product = productOf(), site = {} } = {}) {
  const asked = [];
  const read = async (name, args = {}) => {
    asked.push([name, args]);
    if (name === 'sf_links') return { rows, redirects: [] };
    if (name === 'sf_site') return { ...shell.menus[args.lang], icon: shell.icon, ...site };
    if (name === 'sf_product') return product;
    if (name === 'sf_cards') return [];
    return null;
  };
  const response = await worker.fetch(new Request(SITE + path), { SITE, ASSETS, read, TODAY: '2026-12-30' });
  return { status: response.status, html: await response.text(), asked };
}

const main = (html) => html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? '';
const h1s = (html) => (main(html).match(/<h1\b/g) || []).length;
const ld = (html) => {
  const found = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  return found ? JSON.parse(found[1]) : null;
};
const productLd = (html) => (ld(html)['@graph'] || []).find((one) => one['@type'] === 'Product');

test('S1 · one H1, equal to the name, and the description draws inside the page, not over it', async () => {
  // a description reaches the page already cleaned: the cleaner takes its h1 out before it is stored
  const page = await ask(PRODUCT, { product: productOf({ html: '<h2>A heading inside</h2><p>x</p>' }) });
  assert.equal(page.status, 200);
  assert.equal(h1s(page.html), 1);
  assert.match(main(page.html), /<h1 class="sf-pname" dir="auto">A lamp<\/h1>/);
});

test('S2 · the breadcrumb is the home, the categories and the name, and it is the list Google reads', async () => {
  const page = await ask(PRODUCT);
  const crumbs = main(page.html).match(/<li class="sf-crumb">[\s\S]*?<\/li>/g) || [];
  assert.equal(crumbs.length, 3);
  assert.match(crumbs[0], /href="\/"/);
  assert.match(crumbs[1], /href="\/product-category\/decor\/"/);
  assert.match(crumbs[2], /aria-current="page"><bdi dir="auto">A lamp<\/bdi>/);
  const breadcrumbs = ld(page.html)['@graph'].find((one) => one['@type'] === 'BreadcrumbList');
  assert.deepEqual(breadcrumbs.itemListElement.map((one) => one.name), ['Home', 'Decor', 'A lamp']);
});

test('S3 · every value a variation uses is an option of its group, and one it does not use is not drawn', async () => {
  const page = await ask(PRODUCT);
  const body = main(page.html);
  for (const value of ['beige', 'blue', 'small', 'large']) assert.match(body, new RegExp(`value="${value}"`));
  // soft green has no variation: it is not offered at all
  assert.doesNotMatch(body, /value="soft-green"/);
});

test('S4 · the first choice is selected, and its own price and SKU are what the page prints', async () => {
  const page = await ask(PRODUCT);
  const body = main(page.html);
  assert.match(body, /value="beige" checked/);
  assert.match(body, /value="small" checked/);
  assert.match(body, /2,650 EGP/);
  assert.match(body, /3,690 EGP/);
  assert.match(body, /SKU: LAMP-SM/);
});

test('S5 · a product with a range and no first choice prints the range, with nothing struck through', async () => {
  const page = await ask(PRODUCT, {
    product: productOf({ first: {}, price: 2650, to: 3100, was: null }),
  });
  const body = main(page.html);
  assert.match(body, /2,650 EGP – 3,100 EGP/);
  assert.doesNotMatch(body, /<del/);
});

test('S6 · a value in the address is the one selected, and the canonical stays clean', async () => {
  const page = await ask(PRODUCT + '?attribute_pa_color=blue&attribute_pa_size=large');
  const body = main(page.html);
  assert.match(body, /value="blue" checked/);
  assert.match(body, /value="large" checked/);
  assert.match(body, /3,100 EGP/);
  const canonical = page.html.match(/<link rel="canonical" href="([^"]+)">/);
  assert.ok(canonical, 'a canonical is written');
  assert.equal(canonical[1].endsWith(PRODUCT), true, `the canonical is the product's own address: ${canonical[1]}`);
});

test('S7 · a product the shop has none of: no quantity, no button, no delivery', async () => {
  const page = await ask(PRODUCT, { product: productOf({ stock: 'out', first: {} }) });
  const body = main(page.html);
  assert.equal(/data-sf-qty/.test(body), false, 'no quantity');
  assert.equal(/data-sf-add/.test(body), false, 'no button');
  assert.equal(/data-sf-eta/.test(body), false, 'no delivery line');
  assert.match(body, /غير متوفر في المخزون|Out of stock/);
  assert.equal(productLd(page.html).offers.availability, 'https://schema.org/OutOfStock');
});

test('S8 · a product made to order keeps its button, and Google is told it is a back order', async () => {
  const page = await ask(PRODUCT, { product: productOf({ stock: 'order' }) });
  assert.match(main(page.html), /data-sf-add="900"/);
  assert.equal(productLd(page.html).offers.availability, 'https://schema.org/BackOrder');
});

test('S9 · Google is told the product: name, SKU, brand, category, and the range when there is one', async () => {
  const plain = productLd((await ask(PRODUCT)).html);
  assert.equal(plain.name, 'A lamp');
  assert.equal(plain.sku, 'LAMP');
  assert.equal(plain.brand.name, 'Lamsa');
  assert.equal(plain.category, 'Decor');
  assert.equal(plain.offers['@type'], 'Offer');
  assert.equal(plain.offers.price, 2650);
  const ranged = productLd(
    (await ask(PRODUCT, {
      product: productOf({ first: {}, price: 2650, to: 3100 }),
    })).html,
  );
  assert.equal(ranged.offers['@type'], 'AggregateOffer');
  assert.deepEqual([ranged.offers.lowPrice, ranged.offers.highPrice], [2650, 3100]);
  assert.equal(ranged.offers.offerCount, 3);
});

test('a product the catalogue does not answer with is the page that is not there', async () => {
  const page = await ask(PRODUCT, { product: null });
  assert.equal(page.status, 404);
});

// SF-039 §3 · 39.5 (the server half): three layouts, the same pieces. `stacked` and `made` are arrangements of the page the
// shop already draws — nothing is dropped, and the phone is one page in all three.
test('39.5 · the three product layouts draw the same pieces, arranged', async () => {
  const base = productOf();
  const out = {};
  for (const layout of ['side', 'stacked', 'made']) {
    const { status, html } = await ask(PRODUCT, { product: { ...base, layout } });
    assert.equal(status, 200, layout);
    out[layout] = main(html);
    assert.equal(h1s(html), 1, layout + ': one h1');
    assert.match(out[layout], new RegExp('data-sf-layout="' + layout + '"'), layout + ': the layout is on the page');
  }
  // the arrangement itself: stacked and made put the pictures and the column in one column
  assert.match(out.side, /class="sf-product-top"/);
  assert.doesNotMatch(
    out.side,
    /class="sf-product-top" data-sf-layout/,
    'side is the page as it was: no layout attribute',
  );
  assert.match(out.stacked, /class="sf-product-top" data-sf-layout="stacked"/);
  assert.match(out.made, /class="sf-product-top" data-sf-layout="made"/);
  // the option is named in the member's words, never the attribute key — the page used to print `pa_color`
  // the key still lives where the form needs it (`name="attribute_pa_color"`), but the words the visitor reads are names
  assert.match(out.side, /class="sf-opt-name">Colour</, 'the legend is the name, not the key');
  assert.doesNotMatch(out.side, /sf-opt-name">pa_color</);
  assert.match(out.side, /sf-swatch-name">Beige</, 'the swatch carries its own name');
  // the pieces are all there in every layout
  for (const layout of ['side', 'stacked', 'made']) {
    assert.match(out[layout], /sf-gallery/, layout + ': the gallery');
    assert.match(out[layout], /sf-buy/, layout + ': the buy column');
    assert.match(out[layout], /class="sf-panel"/, layout + ': the panels');
  }
  // the three layouts are the same HTML with one attribute on top: the arrangement is CSS (`order`), so the phone is one
  // page whichever layout a section chose — the brief's «الموبايل واحد في التلاتة»
  const strip = (html) =>
    html.replace(/ data-sf-layout="(side|stacked|made)"/g, '').replace(
      /class="sf-product-top"/,
      'class="sf-product-top"',
    );
  assert.equal(strip(out.stacked), strip(out.side), 'stacked: the HTML is the side page, only the wrapper differs');
  assert.equal(strip(out.made), strip(out.side), 'made: the HTML is the side page, only the wrapper differs');
});

test('39.5a · a product with no picture draws the placeholder, and nothing invites a click on nothing', async () => {
  const page = await ask(PRODUCT, { product: productOf({ images: [] }) });
  assert.equal(page.status, 200);
  const gallery = (main(page.html).match(/<div class="sf-gallery"[\s\S]*?<\/div>\s*<\/div>/) || [''])[0];
  assert.match(main(page.html), /class="sf-shot sf-shot-none"/, "the box is the product's own shape");
  assert.match(main(page.html), /sf-none">No picture yet</, 'and it says so in words');
  assert.doesNotMatch(main(page.html), /data-sf-zoom/, 'no enlarge link when there is nothing to enlarge');
  assert.doesNotMatch(main(page.html), /class="sf-slide"/, 'no slide');
  assert.doesNotMatch(main(page.html), /data-sf-viewer-img/, 'and no viewer over an empty gallery');
  assert.equal(gallery.includes('<img'), false, 'not one broken image in the box');
});

test('39.5b · the price element prints an amount, or the words — never a currency on its own', async () => {
  const withPrice = main((await ask(PRODUCT)).html).match(/<p class="sf-pprice"[\s\S]*?<\/p>/)[0];
  assert.match(withPrice, /\d/, 'an amount, with a digit in it');
  assert.match(withPrice, /2,650/, 'the number the product carries');
  const none = main(
    (await ask(PRODUCT, {
      product: productOf({ price: null, was: null, off: null, to: null, variations: [], first: null }),
    })).html,
  )
    .match(/<p class="sf-pprice"[\s\S]*?<\/p>/)[0];
  assert.match(none, /Price on request/, 'the words the shop wrote for no price');
  assert.doesNotMatch(none, /^<p class="sf-pprice" data-sf-price><span class="sf-now">EGP/, 'never a bare currency');
});

test('39.5c · the seller line joins its names once, and a missing name leaves no bullet behind', async () => {
  const sellerOf = async (instead) => {
    const html = main((await ask(PRODUCT, { product: productOf(instead) })).html);
    return (html.match(/<p class="sf-seller">[\s\S]*?<\/p>/) || [''])[0];
  };
  const both = await sellerOf({});
  assert.match(both, /Ibtekr store/, 'the store');
  assert.match(both, /Lamsa/, "and the brand, another shop's");
  assert.equal((both.match(/ · /g) || []).length, 1, 'one separator, once');
  const storeOnly = await sellerOf({ brand: null });
  assert.doesNotMatch(storeOnly, /·/, 'no bullet with nothing on its right');
  const brandOnly = await sellerOf({ store: null });
  assert.doesNotMatch(brandOnly, /·/, 'no bullet with nothing on its left');
  assert.match(brandOnly, /Lamsa/, 'and the brand still named');
  const same = await sellerOf({ brand: { name: 'Ibtekr store', to: '/brand/ibtekr/' } });
  assert.equal((same.match(/Ibtekr store/g) || []).length, 1, 'the shop is named once, not twice');
  assert.doesNotMatch(same, /·/);
});

test('39.5d · a Latin run inside an Arabic page carries its own direction, in both languages', async () => {
  const arPath = rows.find((one) => one.kind === 'product' && one.lang === 'ar').path;
  for (const [path, lang] of [[PRODUCT, 'en'], [arPath, 'ar']]) {
    const page = await ask(path, { product: productOf({ lang }) });
    assert.equal(page.status, 200, lang);
    const html = main(page.html);
    // the discount badge: «-28%» must not become «28%-» because the paragraph runs right to left
    const badge = html.match(/<span class="sf-pbadge sf-pbadge-off">[\s\S]*?<\/span>/) || [''];
    assert.match(badge[0], /<bdi dir="auto">/, lang + ': the badge carries its own direction');
    assert.match(badge[0], /-28%/, lang + ': and the sign stays on the number');
    // the description: a sentence ending in a full stop must keep it at the end
    assert.match(html, /<div class="sf-desc" dir="auto">/, lang + ': the description carries its own direction');
    assert.match(html, /<div class="sf-short" dir="auto">/, lang + ': and so does the short text under the price');
    assert.match(
      html,
      /<p class="sf-seller"><bdi dir="auto">/,
      lang + ": the seller line isolates its names and keeps the page's alignment",
    );
    // the name and the crumbs too: a Latin product name on an Arabic page is the same case
    assert.match(html, /<h1 class="sf-pname" dir="auto">/, lang + ': the name carries its own direction');
    assert.match(html, /<li class="sf-crumb"><span aria-current="page"><bdi dir="auto">/, lang + ': and the crumb');
  }
});
