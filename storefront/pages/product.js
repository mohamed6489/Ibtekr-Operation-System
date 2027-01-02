// SF-011 · the product page: the pictures, the buy column, the choices, the panels under them, and the three rows that
// follow. Server HTML first: with no script the page still reads, still chooses and still opens the files (§6).
import '../lib/media-path.js'; // the sizes rule (SF-026): `IBMediaPath.setOf` turns a picture's numbers into the page's set
import { bdi, esc, href } from '../ui/escape.js';
import { choiceOf, pickedOf } from '../lib/choose.js';
import { priceOf } from '../ui/price.js';
import { productWords } from '../words/product.js';
import { gallery } from '../ui/product/gallery.js';
import { stacked } from '../ui/product/layout-stacked.js';
import { made } from '../ui/product/layout-made.js';
import { options } from '../ui/product/options.js';
import { buy } from '../ui/product/buy.js';
import { kitHtml } from '../ui/product/bundle.js';
import { facts } from '../ui/product/facts.js';
import { ratingHtml, reviewsHtml } from '../ui/product/reviews.js';
import { tabs } from '../ui/product/tabs.js';
import { bannerHtml, slotsHtml, trustHtml } from '../ui/product/trust.js';
import { card } from '../ui/card.js';

/** How many products the recently seen row shows. */
const MOST_SEEN = 8;

/** The colours the shop gave a hex or a picture to: those groups are drawn as swatches, the rest as chips. */
function coloursOf(product) {
  const groups = (product.options || []).filter((group) =>
    ['pa_color', 'pa_colors'].includes(group.key) && (group.values || []).length
  );
  return new Set(groups.map((group) => group.key));
}

/** The first variation the data names, by the id the shop wrote in `first`. */
function firstOf(product) {
  const first = product.first || {};
  const id = Number(first.variation_id || first.id);
  return (product.variations || []).find((one) => Number(one.id) === id) || null;
}

/** The picks the address asked for, over the product's own first choice: the address wins, value by value. */
export function pickedIn(product, search = '') {
  const picked = pickedOf(firstOf(product));
  const params = new URLSearchParams(search);
  for (const [name, value] of params.entries()) {
    const found = /^attribute_(.+)$/.exec(name);
    if (found && value) picked[found[1]] = value;
  }
  return picked;
}

/** The breadcrumb: the home, the categories the product sits under, and its own name. */
function crumbsHtml(product, words, lang) {
  const home = lang === 'ar' ? '/ar/' : '/';
  const ones = [{ label: words.home, to: home }, ...(product.up || []), { label: product.name, to: product.path }];
  const inside = ones.map((one, i) => {
    const last = i === ones.length - 1;
    const labelHtml = last
      ? `<span aria-current="page">${bdi(one.label)}</span>`
      : `<a href="${href(one.to)}">${bdi(one.label)}</a>`;
    return `<li class="sf-crumb">${labelHtml}</li>`;
  }).join('');
  const crumbsHtml = inside;
  return `<nav class="sf-crumbs" data-sf-crumbs aria-label="${esc(words.crumbs)}"><ol>${crumbsHtml}</ol></nav>`;
}

/** The arrows to the product before and after this one, with the name as their own name. */
function arrowsHtml(product, words, lang) {
  const shop = lang === 'ar' ? '/ar/shop/' : '/shop/';
  const one = (
    neighbour,
    label,
    cls,
  ) => (neighbour
    ? `<a class="sf-arrow-one sf-${esc(cls)}" href="${href(neighbour.path)}" title="${esc(neighbour.name)}"
  aria-label="${esc(label + ': ' + neighbour.name)}">${esc(label)}</a>`
    : '');
  return `<nav class="sf-neighbours" data-sf-neighbours>${one(product.prev, words.prev, 'prev')}
<a class="sf-arrow-shop" href="${href(shop)}" aria-label="${esc(words.back)}">${esc(words.back)}</a>
${one(product.next, words.next, 'next')}</nav>`;
}

/** The brand's logo beside the title, or its name when the shop has no logo for it. */
function brandHtml(product, words) {
  const brand = product.brand;
  if (!brand) return '';
  if (!brand.image) return `<a class="sf-brand-chip" href="${href(brand.to)}">${esc(brand.name)}</a>`;
  return `<a class="sf-brand" href="${href(brand.to)}"><img src="${esc(brand.image)}" alt="${
    esc(brand.name)
  }" width="126" height="70" loading="lazy"></a>`;
}

/** The heart under the buy column: a button the script fills, and nothing without it. */
const wishHtml = (product, words) =>
  `<button class="sf-pwish" type="button" data-sf-wish="${esc(product.id)}" data-sf-say="${
    esc(words.wishSaved)
  }" aria-pressed="false" aria-label="${esc(words.wishAdd)}">${esc(words.wishAdd)}</button>`;

/** The share links: plain addresses, a new tab each, and no script. */
function shareHtml(product, site, words) {
  const page = ((site && site.site) || '') + product.path;
  const links = [
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(page)}`],
    ['X', `https://twitter.com/intent/tweet?url=${encodeURIComponent(page)}`],
    ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(page)}`],
    ['WhatsApp', ((site && site.contact && site.contact.wa) || '') + `?text=${encodeURIComponent(page)}`],
  ].filter(([, to]) => to.startsWith('http'));
  const onesHtml = links.map(([name, to]) =>
    `<a class="sf-share-one" href="${href(to)}" target="_blank"
rel="noopener" aria-label="${esc(words.shareOn(name))}">${esc(name)}</a>`
  ).join('');
  return `<div class="sf-share" data-sf-share><span class="sf-share-n">${esc(words.share)}</span>${onesHtml}</div>`;
}

/** A row of cards: the related products, and the place the recently seen ones come into. */
function cardsRowHtml(items, lang, title, attributes) {
  const onesHtml = (items || []).slice(0, 8)
    .map((item) => `<li class="sf-card-one">${card(item, lang)}</li>`).join('');
  if (!onesHtml) return '';
  const markHtml = attributes ? ' data-sf-related' : '';
  return `<section class="sf-row"${markHtml}><h2 class="sf-h2">${esc(title)}</h2>
<ul class="sf-row-cards">${onesHtml}</ul></section>`;
}

/** The bar at the foot of a phone: the price the choice names, and the same button, out of the way until needed. */
function barHtml(product, answer, words) {
  if (product.stock === 'out') return '';
  const amount = (answer.variation && answer.variation.price != null) ? answer.variation.price : product.price;
  const priceHtml = amount == null
    ? `<span class="sf-bar-price">${esc(words.priceNone)}</span>`
    : `<span class="sf-bar-price">${esc(priceOf(amount, words.currency))}</span>`;
  const addHtml = product.price == null || (product.custom && !(product.fields || []).length)
    ? ''
    : `<button class="sf-bar-add" type="button" data-sf-buy-bar-add>${esc(words.add)}</button>`;
  return `<div class="sf-buy-bar" data-sf-buy-bar hidden>${priceHtml}${addHtml}</div>`;
}

/** The products seen before: empty and hidden in the first answer, filled when the address names them. */
function seenHtml(seen, lang, words) {
  const items = (seen && seen.items) || [];
  if (!items.length) return '<section class="sf-row sf-seen" data-sf-seen hidden></section>';
  const onesHtml = items.slice(0, MOST_SEEN).map((item) => `<li class="sf-card-one">${card(item, lang)}</li>`).join('');
  return `<section class="sf-row sf-seen" data-sf-seen><h2 class="sf-h2">${esc(words.recent)}</h2>
<ul class="sf-row-cards">${onesHtml}</ul></section>`;
}

/** The popular categories: eight pictures the shop drew for this language, on the phone and the tablet only. */
function popularHtml(site, words) {
  const ones = (site && site.popular) || [];
  if (!ones.length) return '';
  const itemsHtml = ones.map((one) =>
    `<li class="sf-pop-one"><a class="sf-pop-link" href="${href(one.to)}">${
      one.pic && one.pic.src
        ? `<img class="sf-pop-pic" src="${esc(one.pic.src)}" alt="" width="174" height="161"
loading="lazy">`
        : ''
    }<span class="sf-pop-n">${esc(one.label)}</span></a></li>`
  ).join('');
  return `<section class="sf-popular" data-sf-popular><h2 class="sf-h2">${esc(words.popular)}</h2>
<ul class="sf-popular-in">${itemsHtml}</ul></section>`;
}

/** The page as the shell wants it: the pictures and the buy column side by side, then the panels and the rows. */
export function draw({ product, lang = 'en', site = {}, today = '', search = '', seen = null }) {
  const words = productWords(lang);
  const picked = pickedIn(product, search);
  const answer = choiceOf({ options: product.options, variations: product.variations }, picked);
  const factsHtml = facts({ product, words });
  const reviewsDrawnHtml = reviewsHtml(product, words);
  const nameHtml = `<h1 class="sf-pname" dir="auto">${esc(product.name)}</h1>`;
  const titleRowHtml = `<div class="sf-title-row">${nameHtml}${brandHtml(product, words)}</div>`;
  // SF-039 §3: the three product layouts are arrangements of the same pieces. `side` is the page as it has always been;
  // `stacked` and `made` move the column, and `made` puts the steps and the customisation above the buy button — what a
  // made-to-order buyer needs first. The phone is the same page in all three, so nothing is dropped for a width.
  const layout = ['stacked', 'made'].includes(product.layout) ? product.layout : 'side';
  const galleryHtml = gallery({ product, words });
  const buyHtml = buy({ product, answer, site, today, words, lang });
  const kit = kitHtml(product, words);
  const custom = options({ product, answer, words, colors: coloursOf(product), path: product.path, query: '' });
  const rest = `${bannerHtml(site)}${trustHtml(words)}${wishHtml(product, words)}${slotsHtml()}`;
  // the same pieces in the same order in all three layouts, and **the choice comes before the add button**: a shopper who
  // presses «أضف للسلة» before seeing the colour gets the default, and that is the page telling them the choice does not
  // matter. The layouts move these pieces with CSS (`order`), never in the HTML, so the phone is one page in all three.
  const sideHtml = `${titleRowHtml}${ratingHtml(product, words)}${custom}${buyHtml}${kit}${rest}`;
  const top = layout === 'stacked'
    ? stacked({ galleryHtml, sideHtml })
    : layout === 'made'
    ? made({ galleryHtml, sideHtml })
    : `<div class="sf-product-top">${galleryHtml}<div class="sf-product-side">${sideHtml}</div></div>`;
  return `<div class="sf-product" data-sf-product-page data-sf-layout="${layout}">
${crumbsHtml(product, words, lang)}${arrowsHtml(product, words, lang)}
${top}
${barHtml(product, answer, words)}
${tabs({ product, words, factsHtml, reviewsHtml: reviewsDrawnHtml })}
${cardsRowHtml(product.related, lang, words.related, true)}
${seenHtml(seen, lang, words)}
${popularHtml(site, words)}</div>`;
}

/** The product the catalogue answered with, or null when it has none. */
/** The path of one of our pictures, from the address the page carries: `/media/…`, whoever's domain is in front. */
function mediaPathOf(src) {
  const M = globalThis.IBMediaPath;
  if (!M) return null;
  let path = String(src == null ? '' : src);
  try {
    path = new URL(path, 'https://shop.invalid').pathname;
  } catch (e) {
    return null;
  }
  return M.shapeOf(path) === 'media' ? path : null;
}

export async function load({ read, id, lang }) {
  if (id == null) return null;
  const product = await read('sf_product', { id, lang });
  if (!product) return null;
  // SF-026 §26.2: the pictures' own numbers come from `shop_media`, so the page keeps the room the picture needs before
  // it lands. One extra read, kept a minute by the door; a set the shop already wrote wins, and a picture with no row
  // (or no numbers) is left exactly as it was.
  const paths = Array.from(new Set((product.images || []).map((one) => mediaPathOf(one && one.src)).filter(Boolean)));
  if (!paths.length) return product;
  const rows = await read('sf_media', { paths }).catch(() => null);
  if (!rows || typeof rows !== 'object') return product;
  const setOf = (row) => (globalThis.IBMediaPath ? globalThis.IBMediaPath.setOf([row]) : '');
  product.images = (product.images || []).map((one) => {
    if (!one || !one.src) return one;
    const row = rows[mediaPathOf(one.src)];
    if (!row) return one;
    const set = setOf(row);
    return set ? { ...one, set } : one;
  });
  return product;
}
