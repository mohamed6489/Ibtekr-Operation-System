// SF-012 · the panel under the field: up to three categories, up to six products with their pictures and prices, the
// way to every result, and what to say when the word finds nothing (spec §2, elements 6–9). The server draws it, the
// browser only puts it in place — the same address with part=suggest.
import { esc, href } from './escape.js';
import { priceOf } from './price.js';
import { searchWords } from '../words/search.js';
import { cardWords } from '../words/card.js';

/** How many lines the panel holds: three categories and six products, as the owner decided. */
export const MOST = { categories: 3, products: 6 };

/**
 * A name with the typed part marked: the word the visitor typed, wherever it sits in the name, and the rest of the
 * name around it. Nothing typed, or a word the name does not hold, is the whole name.
 */
export function markedHtml(name, word) {
  const whole = String(name ?? '');
  const typed = String(word ?? '').trim();
  if (!typed) return esc(whole);
  const at = whole.toLowerCase().indexOf(typed.toLowerCase());
  if (at < 0) return esc(whole);
  return `${esc(whole.slice(0, at))}<mark>${esc(whole.slice(at, at + typed.length))}</mark>${
    esc(whole.slice(at + typed.length))
  }`;
}

/** One category of the panel: its picture, its name with the typed part marked, and the category it sits in. */
function catLineHtml({ cat, word, words }) {
  const picHtml = cat.image
    ? `<img class="sf-sug-pic" src="${esc(cat.image)}" alt="" width="64" height="64" loading="lazy">`
    : '<span class="sf-sug-pic sf-sug-pic-none" aria-hidden="true"></span>';
  const parent = cat.parent || (cat.up && cat.up.length ? cat.up[cat.up.length - 1].label : '');
  const inHtml = parent ? `<span class="sf-sug-in">${esc(words.sugIn(parent))}</span>` : '';
  return `<li class="sf-sug-line" role="option" aria-selected="false"><a class="sf-sug-a" href="${href(cat.path)}"
 >${picHtml}<span class="sf-sug-text"><span class="sf-sug-name">${markedHtml(cat.name, word)}</span>${inHtml}</span>
 </a></li>`;
}

/** One product of the panel: its picture, its name with the typed part marked, and its price, old one struck. */
function productLineHtml({ item, word, words, currency }) {
  const picHtml = item.image
    ? `<img class="sf-sug-pic" src="${esc(item.image)}" alt="" width="64" height="73" loading="lazy">`
    : '<span class="sf-sug-pic sf-sug-pic-none" aria-hidden="true"></span>';
  const wasHtml = item.was != null ? `<del class="sf-sug-was">${priceOf(item.was, currency)}</del>` : '';
  const priceHtml = item.price != null
    ? `<span class="sf-sug-price"><span class="sf-sug-now">${priceOf(item.price, currency)}</span>${wasHtml}</span>`
    : '';
  return `<li class="sf-sug-line" role="option" aria-selected="false"><a class="sf-sug-a" href="${href(item.path)}"
 >${picHtml}<span class="sf-sug-text"><span class="sf-sug-name">${
    markedHtml(item.name, word)
  }</span>${priceHtml}</span></a></li>`;
}

/** A heading over a block of lines: nothing when there are no lines, and no heading at all when there is no title. */
function blockHtml({ title, linesHtml }) {
  if (!linesHtml) return '';
  const headHtml = title ? `<h3 class="sf-sug-h">${esc(title)}</h3>` : '';
  return `${headHtml}<ul class="sf-sug-list">${linesHtml}</ul>`;
}

/** "See all products (N)", only when the shop holds more than the panel shows: it submits the search. */
function allHtml({ total, shown, word, lang, words }) {
  if (!(total > shown)) return '';
  const home = lang === 'ar' ? '/ar/' : '/';
  const at = `${home}?s=${encodeURIComponent(word)}&post_type=product`;
  return `<a class="sf-sug-all" href="${href(at)}" data-sf-sug-all>${esc(words.sugAll(total))}</a>`;
}

/** Nothing found: the word, the near words as their own searches, and the top categories under them. */
function noneHtml({ word, meant = [], top = [], lang, words }) {
  const home = lang === 'ar' ? '/ar/' : '/';
  const near = (Array.isArray(meant) ? meant : []).filter(Boolean).slice(0, 2);
  const nearHtml = near.map((one) =>
    `<a class="sf-sug-meant" href="${href(`${home}?s=${encodeURIComponent(one)}&post_type=product`)}">${
      esc(words.noneMeant(one))
    }</a>`
  ).join(' ');
  const catsHtml = (top || []).filter((one) => one && one.label && one.to).slice(0, MOST.categories).map((one) =>
    `<li class="sf-sug-line"><a class="sf-sug-a" href="${href(one.to)}"><span class="sf-sug-text"><span
 class="sf-sug-name">${esc(one.label)}</span></span></a></li>`
  ).join('');
  return `<div class="sf-sug-none"><p class="sf-sug-word">${esc(words.noneWord(word))}</p>${
    nearHtml ? `<p class="sf-sug-meant-row">${nearHtml}</p>` : ''
  }${catsHtml ? blockHtml({ title: words.sugCategories, linesHtml: catsHtml }) : ''}</div>`;
}

/**
 * The whole panel: the categories, then the products, then the way to all of them — or, when the word finds nothing,
 * the word itself, the near words and the top categories. Every value goes through esc() here.
 */
export function suggestHtml(
  { word = '', lang = 'en', categories = [], products = [], total = 0, meant = [], top = [] },
) {
  const words = searchWords(lang);
  const currency = cardWords(lang).currency;
  const cats = (categories || []).filter((one) => one && one.path).slice(0, MOST.categories);
  const items = (products || []).filter((one) => one && one.path).slice(0, MOST.products);
  const shown = cats.length + items.length;
  const status = words.sugStatus(shown);
  if (!shown && !total) {
    return `<div class="sf-sug sf-sug-host" id="sf-sug" data-sf-suggest data-sf-sug-host role="listbox"
 aria-label="${esc(status)}">${noneHtml({ word, meant, top, lang, words })}</div>`;
  }
  const catsHtml = cats.map((cat) => catLineHtml({ cat, word, words })).join('');
  const itemsHtml = items.map((item) => productLineHtml({ item, word, words, currency })).join('');
  return `<div class="sf-sug sf-sug-host" id="sf-sug" data-sf-suggest data-sf-sug-host role="listbox"
 aria-label="${esc(status)}">${blockHtml({ title: words.sugCategories, linesHtml: catsHtml })}
${blockHtml({ title: cats.length ? words.sugProducts : '', linesHtml: itemsHtml })}
${allHtml({ total, shown, word, lang, words })}</div>`;
}
