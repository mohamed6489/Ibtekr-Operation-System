// SF-013 · the crawl, as the local server answers for it: the pages of the old site read into blocks, the blog and the
// articles from them. `serve.mjs` keeps the shop's own answers; what comes out of the crawl lives here.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (f) => readFileSync(root + f, 'utf8');

/** The blocks of the home, from the file the test uses: the database itself is wired in SF-014. */
export const HOMES = JSON.parse(read('tests/fixtures/home-2026-12.json')).blocks;
/** The pages of the old site, read into blocks: what the blog and the articles are drawn from. */
const PAGES = JSON.parse(read('tests/fixtures/pages-2026-12.json')).pages;
const POSTS = PAGES.filter((one) => one.kind === 'post');

/** The cards of a list the browser tests walk: twenty-four products, in the shape SF-014 answers with. */
export const CARDS = Array.from({ length: 24 }, (_, i) => ({
  id: 100 + i,
  path: '/product/lamp-' + (i + 1) + '/',
  name: 'Lamp ' + (i + 1),
  image: 'https://ibtekr.club/wp-content/uploads/lamp.webp',
  set: '1050x1200 190x217',
  price: 2650,
  was: i % 3 === 0 ? 3690 : null,
  off: i % 3 === 0 ? 28 : 0,
  choose: false,
  custom: false,
  stock: true,
  brand: 'Lamsa',
}));

/** The cards of one page of the list the browser tests walk: page two has other ids, so Back can be seen to work. */
const cardsOf = (page) =>
  CARDS.map((card, i) => ({
    ...card,
    id: card.id + (page - 1) * 24,
    path: card.path.replace('/product/', '/product/p' + page + '-'),
    name: card.name + (page > 1 ? ' (' + page + ')' : ''),
    choose: i === 1,
  }));

/** The shop's words as `sf_words` answers them: the names the panel and the search are looked at with. */
export const WORDS = {
  en: CARDS.map((card, i) => ({
    id: card.id,
    name: card.name,
    sku: 'SKU-' + card.id,
    tags: [],
    cats: ['Decor'],
    short: '',
  })),
  ar: CARDS.map((card, i) => ({
    id: card.id,
    name: 'أباجورة ' + (i + 1),
    sku: 'SKU-' + card.id,
    tags: [],
    cats: ['ديكور'],
    short: '',
  })),
};

/** The answer to a search: the ids the engine found, drawn as the list draws them, twenty-four to a page. */
export function searchOf(args = {}) {
  const ids = Array.isArray(args.ids) ? args.ids : [];
  const page = Number(args.page) || 1;
  const found = CARDS.filter((card) => ids.includes(card.id));
  const items = found.slice((page - 1) * 24, page * 24);
  const list = listOf(args);
  const head = { name: '', path: '/', image: null, set: null, other: null, up: [], title: '', description: '' };
  return {
    ...list,
    total: found.length,
    page,
    pages: Math.max(1, Math.ceil(found.length / 24)),
    items,
    children: [],
    head,
  };
}

/** The catalogue's answer to one list, for the browser tests: the parts the page is laid out with. */
export function listOf(args = {}) {
  const page = Number(args.page) || 1;
  const terms = (args.filters && args.filters.terms) || {};
  const chosen = Object.values(terms).flat();
  const narrowed = chosen.length > 0;
  const items = cardsOf(page);
  return {
    total: narrowed ? 9 : 31,
    page,
    pages: 3,
    sort: 'popular',
    index: true,
    head: {
      name: 'Decor',
      path: '/product-category/decor/',
      image: null,
      set: null,
      other: null,
      up: [{ label: 'Home', to: '/' }],
      title: 'Handmade decor | Ibtekr',
      description: 'Decor made by hand.',
    },
    children: [
      { label: 'Chairs', to: '/product-category/chairs/', count: 12 },
      { label: 'Tables', to: '/product-category/tables/', count: 7 },
      { label: 'Mirrors', to: '/product-category/mirrors/', count: 4 },
    ],
    items: narrowed ? items.slice(0, 4) : items,
    // the values the catalogue says are chosen, so the chips have something to take off
    chosen: Object.entries(terms).flatMap(([tax, slugs]) =>
      slugs.map((slug) => ({
        key: tax,
        slug,
        label: slug.charAt(0).toUpperCase() + slug.slice(1),
      }))
    ),
    price: { min: 100, max: 300, low: 120, high: 280 },
    groups: [
      {
        key: 'color',
        taxonomy: 'pa_color',
        label: 'Colour',
        values: [{ slug: 'red', label: 'Red', count: 4 }, { slug: 'beige', label: 'Beige', count: 2 }],
      },
      { key: 'size', taxonomy: 'pa_size', label: 'Size', values: [{ slug: 'large', label: 'Large', count: 3 }] },
    ],
    question: { kind: 'category', id: 42, lang: 'en' },
  };
}

/** The site's own settings: the menus, the theme and the list settings the pages are laid out with. */
export function siteOf(old, args) {
  return {
    ...old.menus[args.lang],
    verify: old.verify,
    theme: old.theme,
    icon: old.icon,
    ld: old.ld,
    logo: old.icon,
    list: { variant: 'side', columns: 3, phone: 2, per: 24 },
  };
}

/** The blocks a page carries: the home's own, and nothing for the pages that are only a head. */
const homeBlocks = (path) => {
  if (path !== '/' && path !== '/ar/') return null;
  return HOMES[path.startsWith('/ar/') ? 'ar' : 'en'];
};

/** One page of the shop: the home carries its blocks, and every other page its own head. */
export function pageOf(old, args, path) {
  const head = old.heads.find((one) => one.path === args.path);
  // a page the crawl read carries its own blocks, its picture and, for a post, its day and its topic
  const crawled = PAGES.find((one) => one.path === args.path);
  if (!head && !crawled) return null;
  if (crawled) return crawlPageOf(crawled, path);
  // the door is asked for the page's address alone: its language is the address's own
  const twin = head.hreflang?.[head.lang === 'ar' ? 'en' : 'ar'];
  return {
    blocks: homeBlocks(args.path),
    title: head.title,
    description: head.description,
    heading: head.h1[0] ?? head.title,
    html: '<p>the words of the page</p>',
    image: null,
    other: path(twin),
    index: !/noindex/.test(h.robots),
  };
}

/** A page the crawl read, as the door gives it: its blocks, its picture, and for a post its day and its topic. */
export function crawlPageOf(read, path) {
  const home = read.path === '/' || read.path === '/ar/';
  const lang = read.path.startsWith('/ar/') ? 'ar' : 'en';
  return {
    blocks: home ? HOMES[lang] : read.blocks,
    title: read.title,
    description: read.description,
    heading: read.heading,
    html: '',
    image: null,
    picture: picOf(read.picture),
    post: read.post || postOf(read),
    other: path(read.other),
    index: true,
  };
}

/** What a post of the crawl says about itself, in the shape sf_page gives: day, topic, and the ways beside it. */
function postOf(read) {
  const same = POSTS.filter((one) => one.lang === read.lang && one.path !== read.path);
  const way = (one) => (one ? { label: one.heading, to: one.path } : null);
  const day = (one) => String(one.date || '');
  const newer = same.filter((one) => read.date && day(one) > day(read)).sort((a, b) => day(a).localeCompare(day(b)))[0];
  const older = same.filter((one) => read.date && day(one) < day(read)).sort((a, b) => day(b).localeCompare(day(a)))[0];
  const related = same.filter((one) => topicPathOf(read) && topicPathOf(one) === topicPathOf(read)).slice(0, 2);
  return {
    date: read.date,
    modified: read.modified || read.date,
    topic: topicOf(read),
    newer: way(newer),
    older: way(older),
    related: related.map(cardOf),
  };
}

/** One of the articles beside a post, as the list's own card asks for it. */
const PICTURE = { src: 'https://ibtekr.club/uploads/lamp.webp', set: '1050x1200 190x217', alt: null };

/** A picture of the import as the site draws it: the file it points at, the sizes it was made in, and its words. */
function picOf(one) {
  if (!one || !one.src) return PICTURE;
  const size = one.width && one.height ? `${one.width}x${one.height}` : '';
  return { src: one.src, set: one.set || size, alt: one.alt || null };
}
const cardOf = (one) => ({
  id: 0,
  path: one.path,
  name: one.heading,
  pic: picOf(one.picture),
  date: one.date,
  topic: topicOf(one),
});

/** The word a post's head gave its section, whether the crawl kept it as a word or already found the section's page. */
const topicLabelOf = (read) => {
  const topic = read.topic;
  if (topic && typeof topic === 'object') return topic.label || '';
  return String(topic || '');
};

/** The address of a post's topic in its own language: what the old site calls a category, the new one calls a topic. */
const topicPathOf = (read) => {
  const topic = read.topic;
  if (topic && typeof topic === 'object' && topic.to) return topic.to;
  const slug = topicLabelOf(read).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${read.lang === 'ar' ? '/ar' : ''}/category/${slug}/`;
};

/** A post's topic as the site gives it: the word and the address, or nothing when its head named no section. */
const topicOf = (read) => (topicLabelOf(read) ? { label: topicLabelOf(read), to: topicPathOf(read) } : null);

/** The blog, as sf_posts answers it: the articles of one language and one topic, ten a page, newest first. */
export function postsOf(ask = {}) {
  const lang = ask.lang === 'ar' ? 'ar' : 'en';
  const mine = POSTS.filter((one) => one.lang === lang && (!ask.topic || topicPathOf(one) === ask.topic))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.path.localeCompare(b.path));
  const page = Math.max(1, Number(ask.page) || 1);
  const head = PAGES.find((one) => one.path === (lang === 'ar' ? '/ar/blog/' : '/blog/'));
  return {
    total: mine.length,
    page,
    pages: Math.max(1, Math.ceil(mine.length / 10)),
    head: {
      name: head ? head.heading : 'Blog',
      path: lang === 'ar' ? '/ar/blog/' : '/blog/',
      other: lang === 'ar' ? '/blog/' : '/ar/blog/',
      title: head ? head.title : 'Blog',
      description: head ? head.description : '',
    },
    items: mine.slice((page - 1) * 10, page * 10).map(cardOf),
  };
}

/** The choices the product of the browser tests is made in: two, one of them a list. */
export const CHOICES = [
  {
    key: 'pa_color',
    label: 'Colour',
    choose: true,
    show: false,
    values: [
      { slug: 'beige', label: 'Beige', to: '/colour/beige/' },
      { slug: 'blue', label: 'Blue', to: '/colour/blue/' },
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

/**
 * SF-018 · the checkout's own data, in the exact shape `sf_checkout(lang)` of 0457 answers with: the governorates in
 * the page's language, the fields of the address, the ways to pay, the deposit, and the words. A fixture invented from
 * the brief would hide a missing key; this one is read off the function itself.
 */
export function checkoutOf(args = {}) {
  const ar = args.lang === 'ar';
  const states = [
    { code: 'EG-01', en: 'Cairo', ar: 'القاهرة' },
    { code: 'EG-02', en: 'Alexandria', ar: 'الإسكندرية' },
    { code: 'EG-21', en: 'Giza', ar: 'الجيزة' },
  ];
  return {
    states: states.map((one) => ({ code: one.code, label: ar ? one.ar : one.en })),
    fields: [
      { id: 'name', required: true },
      { id: 'phone', required: true },
      { id: 'state', required: true },
      { id: 'area', required: false },
      { id: 'street', required: true },
      { id: 'mark', required: false },
    ],
    pays: ['cod'],
    deposit: { usual: 30, custom: 50 },
    words: {
      cod: ar
        ? 'بتدفع لما الطلب يوصلك. العربون 30% والضمان والمعاينة، وهنكلّمك خلال 24 ساعة.'
        : 'You pay when the order arrives. 30% deposit, the guarantee, the inspection, and we call within 24 hours.',
      steps: ar ? ['سلة التسوق', 'الدفع', 'الطلب مكتمل'] : ['Cart', 'Checkout', 'Order complete'],
    },
  };
}

/** The areas of one governorate, in the shape `sf_areas(state, lang)` answers with: a Bosta id and a name. */
export function areasOf(args = {}) {
  const ar = args.lang === 'ar';
  const areas = {
    'EG-01': [{ id: '12', en: 'Nasr City', ar: 'مدينة نصر' }, { id: '13', en: 'Maadi', ar: 'المعادي' }],
    'EG-02': [{ id: '21', en: 'Sidi Gaber', ar: 'سيدي جابر' }],
    'EG-21': [],
  };
  return (areas[args.state] || []).map((one) => ({ id: one.id, label: ar ? one.ar : one.en }));
}
