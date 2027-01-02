// How the browsing pages look, in numbers (see measure.mjs for how a piece is written). Every line has its source: the
// words of a brief or a spec, the pictures of the old site in docs/storefront/old-site, or the target pictures of the
// home. What no source says is not here. An acceptance test: nothing in this file is changed to turn a page green.
const GREEN = 'rgb(0, 86, 66)';
const GOLD = 'rgb(195, 158, 87)';
const PALE_GOLD = 'rgb(230, 186, 101)';
const CREAM = 'rgb(255, 243, 230)';
const INK = 'rgb(46, 42, 27)';
const TARGET = 'target-SF-009-v1';
const OLD = 'the old site, measured 29 December';

/** True of every page. */
const EVERY = [
  { name: 'the main part', pick: 'main.sf-page', 'border-top-width': '0px', from: 'the old pictures' },
  { name: 'the style sheets', pick: 'link[rel="stylesheet"]', 'attr:rel': 'stylesheet', from: 'brief-SF-009' },
  { name: 'ticks and circles', pick: 'html', 'accent-color': GREEN, from: 'app.css, the kit' },
  { name: 'the one big title', pick: 'main h1', count: 1, from: 'rule D14' },
  {
    name: 'the field of the search in the header',
    pick: '.sf-hd .sf-search input[type="search"]',
    width: [null, null, { min: 800 }],
    from: 'the header as SF-008 was accepted: the field is the whole form',
  },
];

/** A card of a product: the same everywhere it is drawn. */
const CARD = [
  { name: 'the card', pick: '.sf-card', 'border-top-width': '0px', 'padding-left': '0px', from: TARGET },
  { name: 'the picture of a card', pick: '.sf-card-pic img', ratio: 0.875, near: 0.02, from: 'spec-SF-010 row 24' },
  {
    name: 'the link of the picture',
    pick: 'a.sf-card-pic',
    'attr:aria-hidden': 'true',
    'attr:tabindex': '-1',
    from: 'spec-SF-010 row 24',
  },
  {
    name: 'the discount',
    pick: '.sf-off',
    width: [40, 50, 50],
    height: [40, 50, 50],
    'border-top-left-radius': '50%',
    'background-color': GREEN,
    from: 'spec-SF-010 row 21',
  },
  { name: 'the heart', pick: '.sf-card-wish', width: 44, height: 44, from: 'spec-SF-010 row 23' },
  {
    name: 'the name of a product',
    pick: '.sf-card-name',
    'font-size': ['14px', '16px', '16px'],
    'font-weight': '400',
    from: 'the target and the old category page: 14 on a phone, not the 12 of spec-SF-010',
  },
  { name: 'the new price', pick: '.sf-price .sf-now', 'font-size': '16px', color: GREEN, from: 'spec-SF-010 row 27' },
  {
    name: 'the button of a card',
    pick: '.sf-card-go',
    height: 44,
    'font-size': '13px',
    'font-weight': '700',
    'background-color': 'rgb(245, 237, 220)',
    'border-top-width': '1px',
    from: 'target-SF-009-v1: cream with a gold line, seen at every width',
  },
];

/** The green band with the title of the page. */
const band = (from) => [
  { name: 'the band of the title', pick: '.sf-band', left: 0, 'background-color': GREEN, from },
  {
    name: 'the title',
    pick: '.sf-band-h',
    'font-size': ['32px', '36px', '60px'],
    color: CREAM,
    'text-align': 'center',
    from,
  },
];

const PAGER = [
  { name: 'the number of a page', pick: '.sf-pager-n', width: 44, height: 44, from: 'spec-SF-013 line 41' },
  { name: 'the numbers', pick: '.sf-pager', 'column-gap': '8px', from: 'spec-SF-013 line 41' },
];

const HOME = [
  {
    name: 'the title of a block',
    pick: '.sf-h2',
    'font-size': ['24px', '24px', '32px'],
    'line-height': ['24px', '24px', '32px'],
    'font-weight': '900',
    'text-align': 'center',
    'text-transform': 'uppercase',
    color: GREEN,
    from: 'brief-SF-009 line 94',
  },
  {
    name: 'the line over a title',
    pick: '.sf-kicker',
    'font-size': ['12px', '17px', '14px'],
    'font-weight': '700',
    'text-transform': 'none',
    from: OLD,
  },
  { name: 'a tile of a category', pick: '.sf-tile', width: [132, null, null], height: [122, null, null], from: OLD },
  {
    name: 'the title over a photo',
    pick: '.sf-make-h',
    'font-size': ['24px', '40px', '40px'],
    'text-align': 'center',
    from: OLD,
  },
  { name: 'the words over a photo', pick: '.sf-make-w', 'font-size': ['16px', null, '18px'], from: TARGET },
  {
    name: 'the gold button',
    pick: '.sf-btn-gold',
    'background-color': GOLD,
    color: INK,
    'font-size': '14px',
    'font-weight': '700',
    from: TARGET,
  },
  { name: 'a tab of products', pick: '.sf-tab', 'font-size': ['13px', null, '16px'], from: 'the old home' },
  { name: 'the tabs', pick: '.sf-tabs', 'justify-content': 'center', from: TARGET },
  { name: 'a card in a row', pick: '.sf-run .sf-card', width: [225, null, 304], near: 8, from: TARGET },
  { name: 'the logo of a brand', pick: '.sf-brand', 'background-color': 'rgba(0, 0, 0, 0)', from: TARGET },
  { name: 'the story', pick: '.sf-story .sf-wrap', columns: [1, null, 2], from: TARGET },
  {
    name: 'the face of the one who speaks',
    pick: '.sf-club-face',
    width: 51,
    height: 51,
    'border-top-left-radius': '50%',
    from: TARGET,
  },
  { name: 'the day on an article', pick: '.sf-news-day', width: 53, height: 53, from: TARGET },
  { name: 'the title of an article', pick: '.sf-news-h', 'font-size': ['18px', null, '30px'], from: TARGET },
];

const LIST = [
  ...band('spec-SF-010 line 32'),
  { name: 'the height of the band', pick: '.sf-band', height: [76, 66, 180], from: 'spec-SF-010 line 32' },
  { name: 'the circle of a category', pick: '.sf-circle-pic', width: 100, height: 100, from: 'spec-SF-010 line 34' },
  {
    name: 'the name under a circle',
    pick: '.sf-circle-name',
    'font-size': ['16px', '20px', '20px'],
    from: 'spec-SF-010 row 6',
  },
  { name: 'the bar over the list', pick: '.sf-toolbar', height: [52, 52, 44], from: 'spec-SF-010 line 35' },
  {
    name: 'the products',
    pick: '.sf-grid',
    columns: [2, 3, 3],
    'column-gap': ['10px', '20px', '20px'],
    from: 'spec-SF-010 line 38',
  },
  {
    name: 'a card of the list',
    pick: '.sf-grid .sf-card',
    width: [175, 249, 279],
    near: 5,
    from: 'spec-SF-010 line 38',
  },
  { name: 'the filters', pick: '.sf-filters', width: [null, null, 285], from: 'spec-SF-010 line 37' },
  { name: 'how many were found', pick: '.sf-found', position: 'static', from: 'spec-SF-010 rows 10 and 34' },
  ...PAGER,
];

const SEARCH = [
  ...band('spec-SF-012 line 34'),
  { name: 'the height of the band', pick: '.sf-band', height: [76, 76, 180], from: 'spec-SF-012 line 34' },
  {
    name: 'the word of the search',
    pick: '.sf-field-page input',
    height: [44, 44, null],
    'font-size': ['16px', '16px', null],
    from: 'spec-SF-012 line 35',
  },
];

const PRODUCT = [
  { name: 'the two columns', pick: '.sf-product-top', columns: [1, 2, 2], from: 'spec-SF-011 line 35' },
  {
    name: 'the gap between them',
    pick: '.sf-product-top',
    'column-gap': [null, '24px', '48px'],
    from: 'spec-SF-011 line 35',
  },
  {
    name: 'the big picture',
    pick: '.sf-slide img',
    width: [358, 382, 495],
    height: [409, null, 566],
    near: 6,
    from: 'spec-SF-011 line 37',
  },
  {
    name: 'a colour to choose',
    pick: '.sf-swatch',
    width: { min: 44 },
    height: { min: 44 },
    from: 'spec-SF-011 row 15',
  },
  { name: 'how many', pick: '.sf-qty', width: 117, near: 4, from: 'spec-SF-011 line 40' },
  {
    name: 'the button that buys',
    pick: '.sf-buy-go',
    'background-color': GOLD,
    color: INK,
    from: 'spec-SF-011 line 32',
  },
  { name: 'the ways to share', pick: '[data-sf-share] a', count: 4, from: 'spec-SF-011 row 33' },
  { name: 'the button that enlarges', pick: '[data-sf-zoom]', width: 44, height: 44, from: 'spec-SF-011 row 6' },
  { name: 'the table of facts', pick: '.sf-facts', columns: [1, 2, 2], from: 'spec-SF-011 line 43' },
];

const BLOG = [
  {
    name: 'the title of the blog',
    pick: '.sf-band-posts .sf-band-h',
    'font-size': ['36px', '36px', '60px'],
    color: PALE_GOLD,
    'text-align': 'center',
    from: 'spec-SF-013 line 38',
  },
  { name: 'the picture of an article', pick: '.sf-post-frame', width: [null, 320, 320], from: 'spec-SF-013 line 39' },
  {
    name: 'the title of an article',
    pick: '.sf-post-name',
    'font-size': ['20px', '32px', '32px'],
    'font-weight': '500',
    from: 'spec-SF-013 line 39',
  },
  { name: 'the way into an article', pick: '.sf-post-more', height: 44, from: 'spec-SF-013 line 39' },
  {
    name: 'the button that shares',
    pick: '.sf-post-card [data-sf-share]',
    width: 44,
    height: 44,
    from: 'spec-SF-013 row 7',
  },
  { name: 'the articles', pick: '.sf-posts', 'row-gap': ['40px', '40px', '50px'], from: 'spec-SF-013 line 40' },
  ...PAGER,
];

const ARTICLE = [
  { name: 'the column', pick: '.sf-post-page', width: [358, 790, 820], near: 4, from: 'spec-SF-013 line 42' },
  { name: 'the title', pick: '.sf-post-title', 'font-size': ['22px', '40px', '40px'], from: 'spec-SF-013 line 43' },
  { name: 'the words', pick: '.sf-post-body', 'font-size': '16px', from: 'spec-SF-013 line 43' },
  {
    name: 'a title in the words',
    pick: '.sf-post-body h2',
    'font-size': ['20px', '28px', '28px'],
    from: 'spec-SF-013 line 43',
  },
  { name: 'the articles after it', pick: '.sf-related .sf-posts', columns: [1, 2, 2], from: 'spec-SF-013 line 45' },
];

const LOST = [{ name: 'the title', pick: 'main h1', text: 'You got lost', from: 'spec-SF-013 row 37' }];

/** The pages, in the order a person meets them: both addresses, the package that draws them, and their pieces. */
export const BROWSING = [
  { paths: ['/', '/ar/'], of: 'SF-009', pieces: [...EVERY, ...HOME, ...CARD] },
  { paths: ['/shop/', '/ar/shop/'], of: 'SF-010', pieces: [...EVERY, ...LIST, ...CARD] },
  { paths: ['/?s=lamp&post_type=product'], of: 'SF-012', pieces: [...EVERY, ...SEARCH, ...CARD] },
  { paths: ['/product/1-bar-stool-2/'], of: 'SF-011', pieces: [...EVERY, ...PRODUCT] },
  { paths: ['/blog/', '/ar/blog/'], of: 'SF-013', pieces: [...EVERY, ...BLOG] },
  {
    paths: ['/how-to-style-your-living-room-with-macrame-wall-decor/'],
    of: 'SF-013',
    pieces: [...EVERY, ...ARTICLE],
  },
  { paths: ['/no-such-page/'], of: 'SF-013', pieces: LOST },
  {
    paths: ['/ar/no-such-page/'],
    of: 'SF-013',
    pieces: [{ name: 'the title', pick: 'main h1', text: 'تُهت مننا؟', from: 'spec-SF-013 row 37' }],
  },
];
