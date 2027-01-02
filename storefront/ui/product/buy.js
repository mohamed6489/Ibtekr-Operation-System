// SF-011 · the buy column: the price the choice names, the seller, the short words, the size and material lines, the
// delivery date, the quantity and the button (§2 rows 11–14 and 24–28).
import { bdi, esc, href } from '../escape.js';
import { fields } from './fields.js';
import { fieldsWords } from '../../words/fields.js';
import { priceOf } from '../price.js';
import { I } from '../icons.js';
import { etaOf } from '../../lib/eta.js';

/** A price with its own name for a screen reader: the words of the struck price or the range come beside it. */
const nowHtml = (amount, said) => `<span class="sf-sr">${esc(said)}</span><span class="sf-now">${esc(amount)}</span>`;

/** The struck price, with the words that say what it is. */
const wasHtml = (amount, said) => `<del class="sf-was" title="${esc(said)}">${esc(amount)}</del>`;

/** The price of the variation the choice names. */
function variationPriceHtml(variation, words) {
  const amount = priceOf(variation.price, words.currency);
  const struck = priceOf(variation.was || 0, words.currency);
  const wasDrawnHtml = variation.was == null ? '' : wasHtml(struck, words.priceWas(struck));
  return `<p class="sf-pprice" data-sf-price>${nowHtml(amount, words.priceNow(amount))}${wasDrawnHtml}</p>`;
}

/** The price of the product itself: the range when the shop wrote one, and a single price when it did not. */
function productPriceHtml(product, words) {
  if (product.price == null) {
    return `<p class="sf-pprice" data-sf-price><span class="sf-now">${esc(words.priceNone)}</span></p>`;
  }
  const low = priceOf(product.price, words.currency);
  if (product.to != null && product.to !== product.price) {
    const high = priceOf(product.to, words.currency);
    return `<p class="sf-pprice" data-sf-price>${nowHtml(`${low} – ${high}`, words.priceRange(low, high))}</p>`;
  }
  const struck = priceOf(product.was || 0, words.currency);
  const wasDrawnHtml = product.was == null ? '' : wasHtml(struck, words.priceWas(struck));
  return `<p class="sf-pprice" data-sf-price>${nowHtml(low, words.priceNow(low))}${wasDrawnHtml}</p>`;
}

/** The price as the choice makes it: a variation's own, or the product's. */
export const priceHtml = (
  product,
  variation,
  words,
) => (variation && variation.price != null ? variationPriceHtml(variation, words) : productPriceHtml(product, words));

/** Whether the brand is another shop's: a brand of the same name as the store is the store itself. */
const brandDiffers = (store, brand) =>
  Boolean(brand) && (!store || String(brand.name).trim().toLowerCase() !== String(store.name).trim().toLowerCase());

/** One name of the seller line, as a link to its own page. */
const nameHtml = (one) => (one ? `<a href="${href(one.to)}">${bdi(one.name)}</a>` : '');

/** The seller line: the store, and the brand beside it only when the brand is another shop's. */
export function sellerHtml(product, words) {
  const store = product.store || null;
  const brand = product.brand || null;
  if (!store && !brand) return '';
  const storeDrawnHtml = nameHtml(store);
  const brandDrawnHtml = nameHtml(brand);
  // the names are isolated from each other and from the Arabic around them, but the line keeps the page's direction:
  // `dir` on the block would take its alignment with it, and the line would leave the right edge the price sits on
  if (!brandDiffers(store, brand)) {
    return `<p class="sf-seller"><bdi dir="auto">${storeDrawnHtml || brandDrawnHtml}</bdi></p>`;
  }
  return `<p class="sf-seller"><bdi dir="auto">${words.seller(storeDrawnHtml, brandDrawnHtml)}</bdi></p>`;
}

/** The labels of one group: the ones the choice picked, or every value the group has. */
function labelsOf(group, answer) {
  const chosen = (answer.options || []).find((one) => one.key === group.key);
  const on = chosen ? chosen.values.filter((value) => value.state === 'on').map((value) => value.slug) : [];
  const slugs = on.length ? on : (group.values || []).map((value) => value.slug);
  return slugs.map((slug) => {
    const found = (group.values || []).find((value) => value.slug === slug);
    return found ? found.label : slug;
  });
}

/** One line of size or material, or nothing when the product has no such group. */
function lineHtml(product, answer, key, label) {
  const group = (product.options || []).find((one) => one.key === key);
  if (!group) return '';
  const labels = labelsOf(group, answer);
  if (!labels.length) return '';
  return `<p class="sf-line"><span class="sf-line-n">${esc(label)}</span>${esc(labels.join('، '))}</p>`;
}

/** The size and material lines. */
export const linesHtml = (product, answer, words) =>
  `${lineHtml(product, answer, 'pa_size', words.size)}${lineHtml(product, answer, 'pa_material', words.material)}`;

/** The delivery line: the two dates the shop's own rule gives, and nothing on a product it has none of. */
export function deliveryHtml(product, site, today, words) {
  if (product.stock === 'out') return '';
  const dates = etaOf(product.days, site && site.eta, today);
  if (!dates) return '';
  // the label is the page's own direction, and only the two days are isolated: read right-to-left, "7 to 12" would
  // come out as "12 to 7", which is a range running backwards
  return `<p class="sf-eta" data-sf-eta>${I.bag}${esc(words.etaLabel)}<span dir="ltr">${esc(dates.from)} – ${
    esc(dates.to)
  }</span></p>`;
}

/** The quantity: a minus, a number and a plus, or one hidden when the shop sells one. */
function qtyHtml(product, words) {
  if (product.one) return '<input type="hidden" name="qty" value="1" data-sf-qty>';
  return `<div class="sf-qty" data-sf-qty><button class="sf-qty-b" type="button" data-sf-dec aria-label="${
    esc(words.qtyDec)
  }">−</button><input class="sf-qty-in" type="number" name="qty" value="1" min="1" step="1"
inputmode="numeric" aria-label="${esc(words.qtyLabel)}"><button class="sf-qty-b" type="button" data-sf-inc
aria-label="${esc(words.qtyInc)}">+</button></div>`;
}

/**
 * The address a question about this product opens on WhatsApp: the number and the service's own base both come from
 * the settings, and with neither there is no link at all — the words stand without one, which is what the brief asks
 * for until package 022 puts them in the settings.
 */
export function whatsappOf(product, site, words) {
  const contact = (site && site.contact) || {};
  const number = contact.whatsapp;
  const base = contact.wa;
  if (!number || !base) return null;
  const text = [words.waMessage, product.name, ((site && site.site) || '') + product.path].join('\n');
  const digits = String(number).replace(/[^0-9]/g, '');
  return `${String(base).replace(/\/+$/, '')}/${encodeURIComponent(digits)}?text=${encodeURIComponent(text)}`;
}

/**
 * The address the design page opens on for this product (SF-037 §2): the page's own address from the shop's settings, the product,
 * the variation the customer picked and the language — and `site=new`, so the design knows which site it came from and where to send
 * the customer back. No address in the settings means no design button: a button that goes nowhere is not a button, and the product
 * is still bought the ordinary way.
 */
export function designHref(product, variation, site, lang) {
  const base = String((site && (site.design_page || site.designPage)) || '').trim();
  if (!base) return null;
  let out;
  try {
    out = new URL(base);
  } catch {
    return null;
  }
  out.searchParams.set('product', String(product.id));
  if (variation && variation.id != null) out.searchParams.set('variation', String(variation.id));
  out.searchParams.set('lang', lang === 'ar' ? 'ar' : 'en');
  out.searchParams.set('site', 'new');
  return out.toString();
}

/** The button, in the four shapes the data allows: add, ask for the price, order on WhatsApp, or nothing left. */
function buttonHtml(product, variation, words, site, lang) {
  if (product.stock === 'out') return `<p class="sf-oos" data-sf-oos>${esc(words.oos)}</p>`;
  // a product the shop prints a design on opens the design page instead of the cart (SF-037 §2)
  if (product.design) {
    const to = designHref(product, variation, site, lang);
    if (to) return `<a class="sf-buy-go sf-buy-design" href="${href(to)}" data-sf-design>${esc(words.design)}</a>`;
  }
  const ask = product.price == null || (product.custom && !(product.fields || []).length);
  if (ask) {
    const said = product.price == null ? words.priceAsk : words.orderWa;
    const wa = whatsappOf(product, site, words);
    if (!wa) return `<span class="sf-buy-go sf-buy-ask" data-sf-wa>${esc(said)}</span>`;
    return `<a class="sf-buy-go sf-buy-ask" href="${href(wa)}" data-sf-wa>${esc(said)}</a>`;
  }
  return `<button class="sf-buy-go" type="button" data-sf-add="${esc(product.id)}" data-sf-say="${esc(words.added)}">${
    esc(words.add)
  }</button>`;
}

/** The row under the delivery line: the quantity and the button, or the one line that says there is nothing left. */
function rowHtml(product, variation, words, site, lang) {
  if (product.stock === 'out') return buttonHtml(product, variation, words, site, lang);
  return `${qtyHtml(product, words)}${buttonHtml(product, variation, words, site, lang)}`;
}

/** The buy column: price, seller, short words, size and material, delivery, quantity and the button. */
export function buy({ product, answer, site, today, words, lang = 'ar' }) {
  const variation = answer.variation;
  // the short text is cleaned before it is stored, so it is drawn as it is: it holds no tag that runs
  const shortWordsHtml = String(product.short || '');
  // the short words carry their own direction: a shop's English sentence on an Arabic page keeps its full stop at the end
  const shortDrawnHtml = shortWordsHtml ? `<div class="sf-short" dir="auto">${shortWordsHtml}</div>` : '';
  const fieldsDrawnHtml = fields({ product, words: fieldsWords(lang), lang, currency: words.currency });
  const sku = (variation && variation.sku) || product.sku;
  const skuHtml = sku ? `<p class="sf-sku" data-sf-sku>${esc(words.sku(sku))}</p>` : '';
  return `<div class="sf-buy" data-sf-buy>
${priceHtml(product, variation, words)}${sellerHtml(product, words)}${shortDrawnHtml}
${linesHtml(product, answer, words)}
<div class="sf-slot" data-sf-slot="fields">${fieldsDrawnHtml}</div>
${deliveryHtml(product, site, today, words)}
<div class="sf-buy-row">${rowHtml(product, variation, words, site, lang)}</div>
<p class="sf-buy-msg" data-sf-buy-msg role="status" data-sf-say-unready="${esc(words.fieldsUnready || '')}"${
    words.designAdded ? ` data-sf-design-added="${esc(words.designAdded)}"` : ''
  }></p>
${skuHtml}
</div>`;
}
