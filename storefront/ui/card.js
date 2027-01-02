// A product's card: the picture, the name as a link to the product, the price as the shop writes it, a heart that says
// whose it is, and the button — to the cart when it can go from here, to the product when it cannot.
import { esc, href } from './escape.js';
import { picture } from './picture.js';
import { priceOf } from './price.js';
import { I } from './icons.js';
import { cardWords } from '../words/card.js';

/** Whether the card can go to the cart from the list, or has to open the product first. */
const direct = (item) => item.price != null && !item.choose && !item.custom && item.stock !== false;

/** What the card's one button says: to the cart, the choices to make, the making, or nothing left. */
function buttonWords(item, words) {
  if (item.choose) return words.choose;
  if (item.custom) return words.custom;
  return item.stock === false ? words.out : words.add;
}

/** The price line: the price, and the old one struck through beside it. */
function priceLine(item, words) {
  if (item.price == null) return '';
  const fromHtml = item.to != null ? `<span class="sf-from">${esc(words.from)} </span>` : '';
  const wasHtml = item.was != null ? `<del>${priceOf(item.was, words.currency)}</del>` : '';
  return `<p class="sf-price">${fromHtml}<span class="sf-now">${
    priceOf(item.price, words.currency)
  }</span>${wasHtml}</p>`;
}

/** The discount's patch in the corner the language starts from: its own colour, so the eye finds it on the picture. */
const offHtml = (
  item,
) => (item.was != null && item.off != null ? `<span class="sf-off">-${esc(Number(item.off))}%</span>` : '');

/** The heart that keeps the product, in the corner the language ends at. */
const wishHtml = (item, words) =>
  `<button class="sf-card-wish" type="button" data-sf-wish="${esc(item.id)}"
  data-sf-say="${esc(words.kept)}" aria-pressed="false" aria-label="${
    esc(`${words.wish}: ${item.name}`)
  }">${I.heart}</button>`;

/** The button of a card: a press that adds it here, or a link that opens it to choose. */
function buttonHtml(item, label, words) {
  const nameHtml = esc(`${label}: ${item.name}`);
  if (!direct(item)) {
    // a product with choices opens in a sheet over the list, and walks to its page with no script at all
    return `<a class="sf-card-go" href="${href(item.path)}" data-sf-pick aria-label="${nameHtml}">${esc(label)}</a>`;
  }
  return `<button class="sf-card-go" type="button" data-sf-add="${esc(item.id)}" data-sf-say="${
    esc(words.added)
  }" aria-label="${nameHtml}">${esc(label)}</button>`;
}

/** One card of a list. */
export function card(item, lang) {
  const words = cardWords(lang);
  const label = buttonWords(item, words);
  const pictureHtml = item.image
    ? picture({ src: item.image, set: item.set }, { alt: item.name, sizes: '(max-width:1023px) 62vw, 300px' })
    : '';
  return `<article class="sf-card" data-sf-card="${esc(item.id)}">
<div class="sf-card-top">${offHtml(item)}${wishHtml(item, words)}</div>
<a class="sf-card-pic" href="${href(item.path)}">${pictureHtml}</a>
<h3 class="sf-card-name"><a href="${href(item.path)}">${esc(item.name)}</a></h3>
${priceLine(item, words)}
<div class="sf-card-acts">${buttonHtml(item, label, words)}</div>
</article>`;
}

/** The arrows a mouse gets at the two ends of a row: they are not there without a script, and not there on a phone. */
const arrowsHtml = (words) =>
  `<button class="sf-arrow sf-arrow-back" type="button" data-sf-back hidden
  aria-label="${esc(words.back)}">${I.chev}</button><button class="sf-arrow sf-arrow-next" type="button" data-sf-next
  hidden aria-label="${esc(words.next)}">${I.chev}</button>`;

/** A list of cards: its frame, the row that runs sideways, and the way to the whole list. */
export function cardList(list, lang, { title = '', to = '', size = 24, see = '' } = {}) {
  const words = cardWords(lang);
  const items = (list.items || []).slice(0, size);
  const link = to || list.to;
  const cardsHtml = items.map((item) => card(item, lang)).join('');
  const seeHtml = link ? `<a class="sf-see" href="${href(link)}">${esc(see || words.seeAll)}</a>` : '';
  return `<div class="sf-list">${title ? `<h3 class="sf-list-h">${esc(title)}</h3>` : ''}
<div class="sf-run" data-sf-run><div class="sf-run-track" data-sf-track>${cardsHtml}</div>${arrowsHtml(words)}</div>
${seeHtml}</div>`;
}
