// SF-009 · test v1 · on e7f16421 · 2026-12-29 · its place in the repository: tests/storefront/home-page.test.mjs
// The home page, the acceptance test on the server: the page asked of storefront/worker.js whole, with the blocks of
// tests/fixtures/home-2026-12.json as `sf_page` gives them. What a finger does to it is the browser's test:
// tests/e2e/storefront-home.spec.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { brotliCompressSync, constants } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';
import { blocksOf, cardOf, elementsOf, flat, isSaid, openTagsOf, plain } from './read-html.mjs';

const inRepository = (path) => new URL('../../' + path, import.meta.url);
const textOf = (path) => readFileSync(inRepository(path), 'utf8');
const jsonOf = (path) => JSON.parse(textOf(path));
const linesOfTable = (path) => textOf(path).split('\n').filter((line) => line.trim() && !line.startsWith('#'));

const shell = jsonOf('tests/fixtures/shell-2026-12.json');
const SITE = shell.site;
const HOME = { en: '/', ar: '/ar/' };
const rows = linesOfTable('tests/fixtures/urls-2026-12.txt').map((line) => {
  const [status, kind, lang, id, , path, to, name] = line.split('\t');
  return { kind, lang, id: Number(id) || null, path, guest: status === '302' ? to : null, name: name || null };
});
const opens = new Set(rows.map((row) => row.path));

/** The blocks as the data gives them: nothing of how they were asked for, and nothing of what the old site said. */
function asGiven(value) {
  if (Array.isArray(value)) return value.map(asGiven);
  if (!value || typeof value !== 'object') return value;
  const kept = Object.entries(value).filter(([key, one]) => {
    if (key === 'was') return typeof one === 'number';
    return key !== 'ask';
  });
  return Object.fromEntries(kept.map(([key, one]) => [key, asGiven(one)]));
}

const fixtureBlocks = Object.entries(jsonOf('tests/fixtures/home-2026-12.json').blocks);
const HOMES = Object.fromEntries(fixtureBlocks.map(([lang, blocks]) => [lang, asGiven(blocks)]));

/** The Worker's own files, read from storefront/public. */
const ASSETS = {
  async fetch(request) {
    const file = 'storefront/public' + new URL(request.url).pathname;
    if (!existsSync(inRepository(file))) return new Response('', { status: 404 });
    return new Response(readFileSync(inRepository(file)));
  },
};

/** The home as `sf_page` answers it: its head from the old site, then whatever the test says instead. */
function homeData(lang, blocks, instead) {
  const head = shell.heads.find((one) => one.kind === 'home' && one.lang === lang);
  return {
    title: head.title,
    description: head.description,
    heading: 'Ibtekr, the handmade shop',
    html: '',
    image: null,
    other: null,
    index: true,
    blocks,
    ...instead,
  };
}

/** The home page of one language, asked of the Worker with these blocks: its status, its HTML and its `main`. */
async function ask(lang, blocks, instead = {}) {
  const read = async (name, args = {}) => {
    if (name === 'sf_links') return { rows, redirects: [] };
    if (name === 'sf_site') return { ...shell.menus[args.lang], icon: shell.icon };
    return homeData(lang, blocks, instead);
  };
  const response = await worker.fetch(new Request(SITE + HOME[lang]), { SITE, ASSETS, read });
  const html = await response.text();
  return { status: response.status, html, main: html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? '' };
}

const CARD = {
  id: 5,
  path: '/product/a/',
  name: 'A lamp',
  image: 'https://ibtekr.club/wp-content/uploads/2026/01/a.webp',
  set: '1050x1200 190x217 400x457 700x800',
  price: 2650,
  choose: false,
  custom: false,
  stock: true,
};

/** One block of products holding these cards, each the plain card with what is said instead, numbered from 1. */
function blockOfCards(...changes) {
  const items = changes.map((change, i) => ({ ...CARD, id: i + 1, ...change }));
  return [{ kind: 'products', title: 'Some', lists: [{ to: '/shop/', items }] }];
}

const SAID_KEYS = ['title', 'kicker', 'label', 'words', 'button', 'heading', 'quote', 'name', 'role', 'text'];
const LINK_KEYS = ['to', 'path'];

/** Puts in `found` the words, the links and the pictures that a value of the data holds. */
function collect(value, key, found) {
  if (Array.isArray(value)) {
    value.forEach((one) => collect(one, key, found));
    return;
  }
  if (value && typeof value === 'object') {
    if (value.src) found.pictures.push(value.src);
    for (const [inner, one] of Object.entries(value)) collect(one, inner, found);
    return;
  }
  if (SAID_KEYS.includes(key) && value) found.said.push(value);
  else if (LINK_KEYS.includes(key) && typeof value === 'string') found.links.push(value);
}

/** What of a block has to show: several lists of products each keep their own "see all", one list uses the block's. */
function shownPartOf(block) {
  if (block.kind !== 'products') return block;
  const lists = block.lists.map((list) => ({
    label: list.label,
    to: block.lists.length > 1 ? list.to : block.to,
    items: list.items.map((card) => ({ name: card.name, path: card.path })),
  }));
  return { ...block, lists };
}

/** Whether the HTML shows this picture, by its address without the ending, as written or encoded. */
function showsPicture(html, address) {
  const encoded = encodeURI(decodeURI(address)).replace(/\.\w+$/, '');
  return html.includes(encoded) || html.includes(address.replace(/\.\w+$/, ''));
}

/** Everything one block of the data holds is in the HTML drawn for it. */
function assertDrawn(block, html, lang) {
  const found = { said: [], links: [], pictures: [] };
  collect(shownPartOf(block), '', found);
  const where = `${lang} ${block.kind}`;
  const hrefs = elementsOf(html, 'a').map((link) => link.a.href);
  for (const words of found.said) assert.ok(isSaid(html, words), `${where}: ${words}`);
  for (const to of new Set(found.links)) assert.ok(hrefs.includes(to), `${where}: a link to ${to}`);
  for (const picture of found.pictures) assert.ok(showsPicture(html, picture), `${where}: ${picture}`);
}

/** Every link of the page leads to a page the shop has, or to its Instagram. */
function assertLinksOpen(main, lang) {
  for (const link of elementsOf(main, 'a')) {
    const instagram = /^https:\/\/www\.instagram\.com\//.test(link.a.href);
    assert.ok(instagram || opens.has(link.a.href.split(/[?#]/)[0]), `${lang}: ${link.a.href} opens nothing`);
  }
}

test('every block, in its order, with its own words, its links and its pictures', async () => {
  for (const lang of ['en', 'ar']) {
    const { status, main } = await ask(lang, HOMES[lang]);
    const drawn = blocksOf(main);
    assert.equal(status, 200);
    assert.deepEqual(drawn.map((block) => block.kind), HOMES[lang].map((block) => block.kind), lang);
    for (const [i, block] of HOMES[lang].entries()) assertDrawn(block, drawn[i].html, lang);
    assertLinksOpen(main, lang);
  }
});

/** The headings of a page, in order, each as its level and its words. */
function headingsOf(main) {
  const found = [...main.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
  return found.map((heading) => [Number(heading[1]), flat(plain(heading[2]))]);
}

const HEADINGS_TITLE = "the headings: the page's own name once, a title for a block, " +
  'a name for a product or an article under it';

test(HEADINGS_TITLE, async () => {
  for (const lang of ['en', 'ar']) {
    const { main } = await ask(lang, HOMES[lang]);
    const headings = headingsOf(main);
    assert.deepEqual(headings.filter(([level]) => level === 1), [[1, 'Ibtekr, the handmade shop']]);
    assert.equal(headings[0][0], 1, 'the first of them');
    for (const [i, [level]] of headings.entries()) {
      assert.ok(i === 0 || level <= headings[i - 1][0] + 1, `a level is skipped before «${headings[i][1]}»`);
    }
    const seconds = headings.filter(([level]) => level === 2).map(([, words]) => words);
    assert.deepEqual(
      seconds.filter((words) => HOMES[lang].some((block) => flat(block.title ?? '') === words)),
      HOMES[lang].filter((block) => block.title).map((block) => flat(block.title)),
      lang,
    );
    for (const block of HOMES[lang].filter((one) => one.lists)) {
      for (const card of block.lists[0].items) {
        assert.ok(headings.some(([level, words]) => level === 3 && words === flat(card.name)), card.name);
      }
    }
  }
});

const sameAddress = (address) => encodeURI(decodeURI(address));

/** The sizes the data says exist for each picture, by its address: the original's first. */
function sizesOfPictures(value, sizes = new Map()) {
  if (!value || typeof value !== 'object') return sizes;
  if (value.set) sizes.set(sameAddress(value.src ?? value.image), value.set.split(' '));
  for (const one of Object.values(value)) sizesOfPictures(one, sizes);
  return sizes;
}

/** Checks each file a `srcset` offers, and gives how many it offered. */
function checkOffered(tag, sizes) {
  const offered = (tag.srcset ?? '').split(/,\s+/).filter(Boolean).map((entry) => entry.trim().split(/\s+/));
  for (const [url, width] of offered) {
    const file = url.match(/^(.*?)(?:-(\d+x\d+))?(\.\w+)$/);
    const original = sizes.get(sameAddress(url));
    const scaledFrom = sizes.get(sameAddress(file[1] + file[3]));
    assert.ok(original || scaledFrom?.includes(file[2]), `${url}: no such file`);
    const real = original ? original[0] : file[2];
    assert.equal(Number(real.split('x')[0]), parseInt(width, 10), url);
    assert.match(tag.sizes ?? '', /px|vw/, 'a list of widths says nothing without the room');
  }
  return offered.length;
}

/** Whether a picture's plain `src` is an original that has smaller files and is wider than a screen needs. */
function isBigOriginal(picture, sizes) {
  const own = sizes.get(sameAddress(picture.src));
  return Boolean(own) && own.length > 2 && Number(own[0].split('x')[0]) > 1000;
}

/** Every picture keeps its room and has words, and only the first one is not made to wait. */
function assertRoomAndTurns(pictures, hero) {
  for (const picture of pictures) {
    assert.ok(Number(picture.width) > 0 && Number(picture.height) > 0, `no room kept for ${picture.src}`);
    assert.ok('alt' in picture, `no alt: ${picture.src}`);
    assert.match(picture.src, /^(https:\/\/ibtekr\.club\/wp-content\/uploads\/|\/_sf\/)/);
  }
  const [first, ...others] = pictures;
  assert.equal(first.fetchpriority, 'high');
  assert.notEqual(first.loading, 'lazy');
  assert.equal(first.alt, hero.label);
  const hasty = others.filter((picture) => picture.loading !== 'lazy' || picture.fetchpriority === 'high');
  assert.deepEqual(hasty.map((picture) => picture.src), [], 'the others wait their turn');
}

const PICTURES_TITLE = 'a picture is asked for at the size it is shown: its room is kept, ' +
  'the smaller files are offered, the first one is not made to wait';

test(PICTURES_TITLE, async () => {
  for (const lang of ['en', 'ar']) {
    const { main } = await ask(lang, HOMES[lang]);
    const pictures = openTagsOf(main, 'img');
    const sources = openTagsOf(main, 'source');
    const hero = HOMES[lang][0].slides[0];
    assert.ok(pictures.length > 60);
    assertRoomAndTurns(pictures, hero);
    const phone = sources.find((source) => (source.srcset ?? '').includes(hero.phone.src));
    const forPhones = /max-width:\s*1023(\.\d+)?px|width\s*<\s*1024px/;
    assert.match(phone?.media ?? '', forPhones, 'the phone has a picture of its own');
    assert.ok(pictures[0].srcset.includes(hero.wide.src));
    const sizes = sizesOfPictures(HOMES[lang]);
    let offered = 0;
    for (const tag of [...pictures, ...sources]) offered += checkOffered(tag, sizes);
    assert.ok(offered > 200, `${offered} sizes offered`);
    const originals = pictures.filter((picture) => isBigOriginal(picture, sizes)).map((picture) => picture.src);
    assert.deepEqual(originals, [], 'the original, a megabyte sometimes, is never the plain `src`');
  }
});

// one card for each shape; the checks below name them by these numbers, from 1
const SHAPES = [
  {},
  { was: 3690, off: 28 },
  { price: 1350, to: 1880, choose: true },
  { custom: true },
  { stock: false },
  { price: null },
  { image: null, set: null },
  { price: 1234567.5 },
  { set: undefined },
];

/** Ways to look into the card with a given number. */
function cardReader(main) {
  const html = (number) => cardOf(main, number);
  const button = (number, mark) => elementsOf(html(number), 'button').find((one) => one.a[mark] === String(number));
  return {
    html,
    words: (number) => flat(plain(html(number))),
    links: (number) => elementsOf(html(number), 'a'),
    add: (number) => button(number, 'data-sf-add'),
    wish: (number) => button(number, 'data-sf-wish'),
  };
}

/** Every card is named by a link to its product and has a heart that says whose it is. */
function assertNameAndHeart(card, number) {
  const named = card.links(number).some((link) => link.a.href === '/product/a/' && link.text === 'A lamp');
  assert.ok(named, `${number}: its name leads to it`);
  assert.equal(card.wish(number)?.a['aria-pressed'], 'false');
  assert.match(card.wish(number).a['aria-label'], /A lamp/, 'whose heart it is');
}

/** The prices: the plain one, the old one with its discount, and the lowest of several. */
function assertPrices(card, isArabic) {
  assert.match(card.words(1), /2,650 EGP/);
  assert.match(card.add(1).a['aria-label'] ?? card.add(1).text, isArabic ? /أضف إلى السلة/ : /Add to cart/i);
  assert.doesNotMatch(card.html(1), /<del\b/);
  assert.match(plain(card.html(2).match(/<del\b[\s\S]*?<\/del>/)[0]), /3,690 EGP/);
  assert.match(card.words(2), /-28%/);
  assert.match(card.words(3), isArabic ? /من 1,350 EGP/ : /From 1,350 EGP/i);
}

/** The cards that cannot go to the cart from here, and the ones with no price or no picture. */
function assertOtherShapes(card, isArabic) {
  for (const number of [3, 4, 5]) {
    assert.equal(card.add(number), undefined, `${number}: it cannot go to the cart from here`);
    const ways = card.links(number).filter((link) => link.a.href === '/product/a/');
    assert.ok(ways.length >= 2, `${number}: its button leads to it`);
  }
  assert.match(card.words(3), isArabic ? /حدد الاختيارات/ : /Select options/i);
  assert.match(card.words(4), isArabic ? /خصّصها/ : /Customize/i);
  assert.match(card.words(5), isArabic ? /خلص/ : /Out of stock/i);
  assert.doesNotMatch(card.words(6), /EGP|null|NaN|undefined/);
  assert.equal(card.add(6), undefined, 'no price, no cart');
  assert.equal(openTagsOf(card.html(7), 'img').length, 0);
  assert.match(card.words(8), /1,234,567\.5 EGP/);
  assert.equal(openTagsOf(card.html(9), 'img')[0].src, CARD.image);
}

test("a product's card: every shape it comes in, in both languages", async () => {
  for (const lang of ['en', 'ar']) {
    const { main } = await ask(lang, blockOfCards(...SHAPES));
    const card = cardReader(main);
    for (let number = 1; number <= SHAPES.length; number += 1) assertNameAndHeart(card, number);
    assertPrices(card, lang === 'ar');
    assertOtherShapes(card, lang === 'ar');
  }
});

const EVIL = '"><script>alert(1)</script><img src=x onerror=alert(2)>\'&';
const BAD_ADDRESSES = {
  to: 'javascript:alert(1)',
  path: 'javascript:alert(1)',
  src: 'javascript:alert(1)',
  image: '"onerror=alert(1) x="',
};

/** The data with every text replaced by an attack, but for the two that say what a block is and where it shows. */
function poisoned(value, key) {
  if (Array.isArray(value)) return value.map((one) => poisoned(one, key));
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([inner, one]) => [inner, poisoned(one, inner)]);
    return Object.fromEntries(entries);
  }
  if (typeof value !== 'string' || ['kind', 'on'].includes(key)) return value;
  return BAD_ADDRESSES[key] ?? EVIL;
}

test('words are words and an address is an address, whatever was typed in the dashboard', async () => {
  const { status, main } = await ask('en', poisoned(HOMES.en));
  assert.equal(status, 200);
  assert.doesNotMatch(main, /<script|onerror=alert\(\d\)>|<img src=x/i);
  assert.deepEqual(blocksOf(main).map((block) => block.kind).filter((kind) => kind !== 'photos').length > 3, true);
  const pictures = [...openTagsOf(main, 'img'), ...openTagsOf(main, 'source')];
  const attributes = [...elementsOf(main, 'a').map((link) => link.a), ...pictures];
  for (const written of attributes) {
    assert.doesNotMatch([written.href, written.src, written.srcset].join(' '), /javascript:/i);
    assert.ok(!Object.keys(written).some((name) => name.startsWith('on')), JSON.stringify(written).slice(0, 200));
  }
});

// blocks with nothing in them, and ones nobody knows
const EMPTY_BLOCKS = [
  { kind: 'banner', slides: [] },
  { kind: 'tiles', title: 'No tiles', tiles: [] },
  { kind: 'make', cards: [] },
  { kind: 'products', title: 'Sold out', lists: [{ label: 'x', to: '/shop/', items: [] }] },
  { kind: 'brands', title: 'No brands', logos: [] },
  { kind: 'posts', title: 'No posts', items: [] },
  { kind: 'photos', title: 'No photos', pics: [] },
  { kind: 'constructor' },
  { kind: 'a-new-one', title: 'From tomorrow' },
  null,
  {},
];
const HALF_EMPTY = {
  kind: 'products',
  title: 'Best',
  lists: [{ label: 'Empty one', to: '/shop/', items: [] }, { label: 'Full one', to: '/new-in/', items: [CARD] }],
};
const OPTIONAL_KEYS = ['title', 'kicker', 'button', 'to', 'pic', 'face'];

test('a block that has nothing, or that nobody knows, is not drawn and does not break the page', async () => {
  const { status, main } = await ask('en', [...EMPTY_BLOCKS, HOMES.en[1]]);
  assert.equal(status, 200);
  assert.deepEqual(blocksOf(main).map((block) => block.kind), ['tiles']);
  assert.doesNotMatch(plain(main), /No tiles|Sold out|No brands|No posts|No photos|From tomorrow|undefined|null/);
  const some = await ask('en', [HALF_EMPTY]);
  assert.doesNotMatch(plain(some.main), /Empty one/);
  assert.ok(cardOf(some.main, 5));
  const words = await ask('en', [], { html: '<p>only words</p>' });
  assert.match(words.main, /<p>only words<\/p>/, 'a page with no blocks is the page it was');
  for (const block of HOMES.en) {
    const bare = Object.fromEntries(Object.entries(block).filter(([key]) => !OPTIONAL_KEYS.includes(key)));
    assert.equal((await ask('en', [bare])).status, 200, `${block.kind} with no title, no button and no picture`);
  }
});

test("an article's day is a date, in the words of the page's language", async () => {
  for (const [lang, month] of [['en', /Apr/], ['ar', /أبريل/]]) {
    const { main } = await ask(lang, HOMES[lang]);
    const times = elementsOf(main, 'time');
    const articles = HOMES[lang].find((block) => block.kind === 'posts').items;
    assert.deepEqual(times.map((time) => time.a.datetime), articles.map((article) => article.date));
    for (const [i, time] of times.entries()) {
      assert.match(time.text, month);
      assert.match(time.text, new RegExp(`\\b${Number(articles[i].date.slice(8))}\\b`));
    }
  }
});

// one of each kind of card a visitor's words could differ on
const SPEAKING = [{}, { choose: true, to: 9 }, { custom: true }, { stock: false }, { was: 3000, off: 12 }];

test('a page speaks one language: nothing of the interface in the other', async () => {
  const english = await ask('en', blockOfCards(...SPEAKING));
  const arabic = await ask('ar', blockOfCards(...SPEAKING));
  // the link to the other language is written in that language
  const en = plain(english.html.replace(/hreflang="ar"[^>]*>[^<]*/g, ''));
  const ar = plain(arabic.html);
  assert.doesNotMatch(en.replace(/العربية/g, ''), /[\u0600-\u06ff]/);
  assert.doesNotMatch(ar, /Add to|Select|Customize|Out of|From|Discount|Show|Next|Back/i);
});

/** How many KB these bytes are on the wire, compressed the way the edge compresses them. */
function onTheWire(bytes) {
  const params = { [constants.BROTLI_PARAM_QUALITY]: 5 };
  return brotliCompressSync(bytes, { params }).length / 1024;
}

/** The KB of the shop's own files a page names with this pattern, each counted once. */
function ownFiles(html, pattern) {
  const named = new Set([...html.matchAll(pattern)].map((found) => found[1]));
  return [...named].reduce((sum, file) => sum + onTheWire(readFileSync(inRepository('storefront/public' + file))), 0);
}

const LIGHT_TITLE = 'light: the whole page under 20 KB on the wire, its styles under 14 and its scripts under 10; ' +
  'no style or script written in it';

test(LIGHT_TITLE, async () => {
  for (const lang of ['en', 'ar']) {
    const { html } = await ask(lang, HOMES[lang]);
    const page = onTheWire(Buffer.from(html));
    assert.ok(page < 20, `${page.toFixed(1)} KB`);
    assert.ok(ownFiles(html, /href="(\/_sf\/[^"]+\.css)"/g) < 14);
    assert.ok(ownFiles(html, /src="(\/_sf\/[^"]+\.js)"/g) < 10);
    assert.doesNotMatch(html, /\sstyle=|\son\w+=|<style/i);
  }
});
