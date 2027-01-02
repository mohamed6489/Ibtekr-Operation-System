// SF-010 · the list page on the server: a shop, a category, a brand, an attribute and a maker's store are one screen.
// The address becomes the question, the catalogue answers it, and the page carries the count, the cards and the pages.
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
    return { status, kind, lang, id: Number(id) || null, path, to };
  });
const ASSETS = {
  async fetch(request) {
    const file = 'storefront/public' + new URL(request.url).pathname;
    return existsSync(at(file)) ? new Response(readFileSync(at(file))) : new Response('', { status: 404 });
  },
};

const CARD = {
  id: 7,
  path: '/product/a-lamp/',
  name: 'A lamp',
  image: 'https://ibtekr.club/wp-content/uploads/a.webp',
  set: '1050x1200 190x217',
  price: 2650,
  was: 3690,
  off: 28,
  choose: false,
  custom: false,
  stock: true,
  brand: 'Lamsa',
};

/** The catalogue's answer to one list, as SF-014 gives it, with what the test says instead. */
function listOf(lang, instead = {}) {
  return {
    total: 31,
    page: 1,
    pages: 3,
    sort: 'popular',
    index: true,
    head: {
      name: 'Decor',
      path: '/product-category/decor/',
      image: null,
      set: null,
      other: '/ar/product-category/decor-ar/',
      up: [{ label: 'Home', to: '/' }],
      title: 'Handmade decor | Ibtekr',
      description: 'Decor made by hand.',
    },
    children: [],
    items: [CARD],
    chosen: [],
    price: { min: 100, max: 300, low: 120, high: 280 },
    groups: [],
    ...instead,
  };
}

/** The Worker asked for one address, with the catalogue answering as the test says. */
async function ask(path, { list = null, site = {}, fail = [] } = {}) {
  const asked = [];
  const read = async (name, args = {}) => {
    asked.push([name, args]);
    if (fail.includes(name)) throw new Error('the data did not answer');
    if (name === 'sf_links') return { rows, redirects: [] };
    if (name === 'sf_site') return { ...shell.menus[args.lang], icon: shell.icon, ...site };
    if (name === 'sf_list') return typeof list === 'function' ? list(args) : list;
    return null;
  };
  const response = await worker.fetch(new Request(SITE + path), { SITE, ASSETS, read });
  return { status: response.status, html: await response.text(), asked };
}

const main = (html) => html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? '';
const cards = (html) => main(html).match(/class="sf-card"/g) || [];

test('a list is a page: its own words, how many it holds, its cards and the way to the rest', async () => {
  const page = await ask('/product-category/decor/', { list: listOf('en') });
  assert.equal(page.status, 200);
  assert.match(page.html, /<title>Handmade decor \| Ibtekr<\/title>/);
  assert.match(main(page.html), /31 products/);
  assert.equal(cards(page.html).length, 1);
  assert.match(main(page.html), /href="\/product\/a-lamp\/"/);
  assert.match(main(page.html), /class="sf-pager"/);
  assert.match(main(page.html), /data-sf-list data-sf-layout="side"\s+data-sf-total="31"/);
  assert.match(main(page.html), /class="sf-more" data-sf-more href="\/product-category\/decor\/page\/2\/"/);
  assert.match(main(page.html), /href="\/product-category\/decor\/page\/2\/"/);
});

test('the address is the question: kind, language, number, and what the query asked for', async () => {
  const asked = await ask('/product-category/decor/?orderby=price&min_price=101&filter_color=red,beige', {
    list: listOf('en'),
  });
  const question = asked.asked.find(([name]) => name === 'sf_list')[1];
  assert.equal(question.kind, 'category');
  assert.equal(question.id, rows.find((one) => one.path === '/product-category/decor/').id);
  assert.equal(question.lang, 'en');
  assert.equal(question.sort, 'cheap');
  assert.equal(question.filters.min, '100');
  assert.deepEqual(question.filters.terms, { color: ['beige', 'red'] });
});

test('an Arabic list asks in Arabic, and its cards are the Arabic ones', async () => {
  const row = rows.find((one) => one.kind === 'category' && one.lang === 'ar');
  const page = await ask(row.path, { list: listOf('ar', { total: 1 }) });
  assert.equal(page.status, 200);
  assert.equal(page.asked.find(([name]) => name === 'sf_list')[1].lang, 'ar');
  assert.match(main(page.html), /1 منتج/);
});

test('a list that brings nothing says so, and the page is still a page', async () => {
  const page = await ask('/shop/', { list: listOf('en', { total: 0, items: [], pages: 1, index: false }) });
  assert.equal(page.status, 200);
  assert.match(main(page.html), /Nothing here yet/);
  assert.equal(cards(page.html).length, 0);
});

test('no answer from the catalogue is a 404, and a broken door is a 503', async () => {
  const missing = await ask('/shop/', { list: null });
  assert.equal(missing.status, 404);
  const broken = await ask('/shop/', { list: listOf('en'), fail: ['sf_list'] });
  assert.equal(broken.status, 503);
});

const RICH = listOf('en', {
  total: 37,
  chosen: [{ key: 'color', slug: 'beige', label: 'Beige' }],
  price: { min: 100, max: 300, low: 120, high: 280 },
  groups: [
    {
      key: 'color',
      taxonomy: 'pa_color',
      label: 'Color',
      values: [
        { slug: 'beige', label: 'Beige', count: 12, on: true },
        { slug: 'red', label: 'Red', count: 3, on: false },
        { slug: 'grey', label: 'Grey', count: 0, on: false },
      ],
    },
    {
      key: 'product_brand',
      taxonomy: 'product_brand',
      label: 'Brand',
      values: [
        { slug: 'lamsa', label: 'Lamsa', count: 9, on: false },
      ],
    },
  ],
});

test('the filters are one form that works with no script, and the values carry their counts', async () => {
  const page = await ask('/product-category/decor/?filter_color=beige', { list: RICH });
  const form = page.html.match(/<form class="sf-filters"[\s\S]*?<\/form>/)?.[0] ?? '';
  assert.match(form, /id="sf-ask" method="get" data-sf-filters/);
  assert.deepEqual([...form.matchAll(/<legend>([^<]+)<\/legend>/g)].map((one) => one[1]), ['Price', 'Color', 'Brand']);
  assert.match(form, /name="filter_pa_color" value="beige" checked/);
  assert.match(form, /name="filter_pa_color" value="red">/);
  assert.match(form, /<span class="sf-value-count">12<\/span>/);
  assert.doesNotMatch(form, /value="grey"/, 'a value that brings nothing is not offered');
  // the boxes start empty and say the range in their placeholders: an empty box is not sent, so a colour chosen on
  // its own does not pin the price to the whole range
  assert.match(form, /name="min_price"[^>]*step="50"[^>]*placeholder="Min price"/);
  assert.doesNotMatch(form, /name="min_price"[^>]*value=/);
  assert.match(form, /name="max_price"[^>]*step="50"[^>]*placeholder="Max price"/);
  assert.match(form, /<button class="sf-filters-apply" type="submit">Filter<\/button>/);
});

test('the toolbar says how many are chosen, and the chips take one off at a time', async () => {
  const page = await ask('/product-category/decor/?filter_color=beige&min_price=100', { list: RICH });
  assert.match(main(page.html), /class="sf-tool-filters"[^>]*>Filters \(2\)/, 'the colour and the price end');
  assert.match(main(page.html), /class="sf-sort" data-sf-sort/);
  const chipsHtml = page.html.match(/<div class="sf-chips"[\s\S]*?<\/div>/)?.[0] ?? '';
  assert.match(chipsHtml, /Clear filters/);
  assert.match(chipsHtml, /Beige/);
  assert.match(chipsHtml, /\?min_price=100"/, 'the colour chip drops the colour and keeps the price');
  assert.match(chipsHtml, /\?filter_color=beige"/, 'the price chip drops only the price');
});

const WITH_KIDS = listOf('en', {
  total: 12,
  children: [
    {
      label: 'Wall Macrame',
      to: '/product-category/decor/wall-hanger/',
      count: 7,
      image: 'https://ibtekr.club/wp-content/uploads/w.webp',
      set: '400x457 190x217',
    },
    { label: 'Mirror', to: '/product-category/decor/mirror/', image: null, set: null, count: 5 },
  ],
});

test("10.1-S the categories under a list are circles: their pictures with sizes, in the shop's order", async () => {
  const page = await ask('/product-category/decor/', { list: WITH_KIDS });
  const row = main(page.html).match(/<ul class="sf-circles"[\s\S]*?<\/ul>/)?.[0] ?? '';
  assert.match(row, /data-sf-circles/);
  const names = [...row.matchAll(/class="sf-circle-name">([^<]+)</g)].map((one) => one[1]);
  assert.deepEqual(names, ['Wall Macrame', 'Mirror']);
  assert.match(row, /href="\/product-category\/decor\/wall-hanger\/"/);
  assert.match(row, /srcset="[^"]*w-190x217\.webp 190w/);
  assert.match(row, /sf-circle-none/, 'a category with no picture still has its circle');
});

test('10.1-S a list with nothing under it has no circles at all', async () => {
  const page = await ask('/shop/', { list: listOf('en') });
  assert.doesNotMatch(main(page.html), /sf-circles/);
});

test('the filters live in one sheet, whose fixed button says how many products the choice brings', async () => {
  const page = await ask('/product-category/decor/', { list: RICH });
  const sheetHtml = page.html.match(/<dialog class="sf-sheet"[\s\S]*?<\/dialog>/)?.[0] ?? '';
  assert.match(sheetHtml, /id="sf-filters"/);
  assert.match(sheetHtml, /data-sf-shut/);
  assert.match(sheetHtml, /<form class="sf-filters"/, "the form is the sheet's body");
  assert.match(sheetHtml, /class="sf-sheet-apply" type="submit" form="sf-ask" data-sf-apply>Show/);
  assert.match(sheetHtml, /data-sf-count-live>37</, 'the count the script keeps up to date');
  assert.match(sheetHtml, /37<\/span> products/);
});

test('10.1-S the way to more is on the pages that have more, and gone on the last one', async () => {
  const last = await ask('/product-category/decor/page/3/', { list: listOf('en', { page: 3, pages: 3 }) });
  assert.doesNotMatch(main(last.html), /data-sf-more/);
  const only = await ask('/shop/', { list: listOf('en', { page: 1, pages: 1 }) });
  assert.doesNotMatch(main(only.html), /data-sf-more/);
});

const GROUPS = [
  {
    key: 'color',
    taxonomy: 'pa_color',
    label: 'Colour',
    values: [{ slug: 'red', label: 'Red', count: 4, on: true }, { slug: 'beige', label: 'Beige', count: 2 }],
  },
  { key: 'size', taxonomy: 'pa_size', label: 'Size', values: [{ slug: 'large', label: 'Large', count: 3 }] },
];

test('the side layout is the one a shop gets when it names none: the sheet and no dropdowns', async () => {
  const page = await ask('/product-category/decor/', { list: listOf('en', { groups: GROUPS }) });
  assert.match(main(page.html), /<main class="sf-page" id="sf-main" data-sf-layout="side">/);
  assert.match(main(page.html), /<dialog class="sf-sheet" id="sf-filters"/);
  assert.doesNotMatch(main(page.html), /data-sf-drops/);
});

test('the top layout puts one dropdown per group above the grid and drops the sidebar', async () => {
  const page = await ask('/product-category/decor/', {
    list: listOf('en', { groups: GROUPS }),
    site: { list: { variant: 'top' } },
  });
  const body = main(page.html);
  assert.match(body, /<main class="sf-page" id="sf-main" data-sf-layout="top">/);
  assert.doesNotMatch(body, /<dialog class="sf-sheet"/);
  assert.match(body, /<form class="sf-drops" id="sf-ask" method="get" data-sf-filters data-sf-drops>/);
  assert.equal((body.match(/<details class="sf-drop/g) || []).length, 3);
  assert.match(body, /<summary class="sf-drop-head">Colour <span class="sf-drop-n">1<\/span><\/summary>/);
  assert.match(body, /name="filter_pa_color" value="red" checked/);
  const dropsAt = body.indexOf('data-sf-drops');
  const chipsAt = body.indexOf('class="sf-chips"');
  const gridAt = body.indexOf('class="sf-grid"');
  assert.ok(dropsAt > 0 && dropsAt < gridAt, 'the dropdowns stand above the grid');
  assert.ok(chipsAt === -1 || (dropsAt < chipsAt && chipsAt < gridAt), 'the chips come between them');
});

test('the tiles layout draws the children as square tiles with their count, not as circles', async () => {
  const children = [
    { label: 'Chairs', to: '/product-category/chairs/', count: 12, image: 'https://ibtekr.club/uploads/chairs.webp' },
    { label: 'Tables', to: '/product-category/tables/', image: null, count: 1 },
  ];
  const page = await ask('/product-category/decor/', {
    list: listOf('en', { children }),
    site: { list: { variant: 'tiles' } },
  });
  const body = main(page.html);
  assert.match(body, /data-sf-layout="tiles"/);
  assert.doesNotMatch(body, /class="sf-circles"/);
  assert.match(body, /<ul class="sf-children" data-sf-children>/);
  assert.equal((body.match(/class="sf-child"/g) || []).length, 2);
  assert.match(body, /<span class="sf-child-name">Chairs<\/span>/);
  assert.match(body, /<span class="sf-child-n">12 products<\/span>/);
  assert.match(body, /<span class="sf-child-n">1 product<\/span>/);
  assert.match(body, /class="sf-child-pic sf-child-none"/);
  assert.match(body, /<dialog class="sf-sheet" id="sf-filters"/);
});

test('the tiles layout carries the category picture over the tiles', async () => {
  const head = { ...listOf('en').head, image: 'https://ibtekr.club/uploads/decor.webp' };
  const page = await ask('/product-category/decor/', {
    list: listOf('en', { head, children: [{ label: 'Chairs', to: '/product-category/chairs/', count: 2 }] }),
    site: { list: { variant: 'tiles' } },
  });
  assert.match(main(page.html), /class="sf-list-banner-pic" src="https:\/\/ibtekr.club\/uploads\/decor.webp"/);
});

test('a variant the shop does not know is the side layout, never a broken page', async () => {
  const page = await ask('/product-category/decor/', {
    list: listOf('en', { groups: GROUPS }),
    site: { list: { variant: 'wide' } },
  });
  assert.match(main(page.html), /data-sf-layout="side"/);
  assert.match(main(page.html), /<dialog class="sf-sheet"/);
});

test('page two asks the catalogue for page two, and shows what it answered with', async () => {
  const second = listOf('en', {
    page: 2,
    pages: 3,
    total: 31,
    items: [{ ...CARD, id: 124, path: '/product/lamp-25/', name: 'Lamp 25' }],
  });
  const page = await ask('/product-category/decor/page/2/', { list: second });
  const question = page.asked.find(([name]) => name === 'sf_list')[1];
  assert.equal(question.page, 2, 'the page number is in the address and must reach the catalogue');
  assert.match(main(page.html), /data-sf-card="124"/);
  assert.match(main(page.html), /href="\/product\/lamp-25\/"/);
});

test('page one is asked with no page number at all, which is what the catalogue reads as page one', async () => {
  const page = await ask('/product-category/decor/', { list: listOf('en') });
  const question = page.asked.find(([name]) => name === 'sf_list')[1];
  assert.equal('page' in question, false);
});
