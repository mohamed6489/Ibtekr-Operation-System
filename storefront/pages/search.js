// SF-012 · the results page: the word's own band, the word itself (editable below the wide screen), and under both
// the SF-010 list drawn as a search — same cards, same pages, same filters (spec §1–§2, elements 10, 11, 25–28).
import { esc, href } from '../ui/escape.js';
import { countLine, h1Of, searchWords } from '../words/search.js';
import { draw as drawList } from './list.js';
import { circles } from '../ui/list/circles.js';

/** The band over the results: the word, and the page when it is not the first. */
export function bandHtml({ word = '', page = 1, words = searchWords('en') }) {
  return `<div class="sf-band"><h1 class="sf-band-h">${esc(h1Of(words, { word, page }))}</h1></div>`;
}

/**
 * The word in a field of its own, below the wide screen: the same form the header has, so the panel under it behaves
 * the same, and the same word in it — never a second engine (element 11).
 */
export function fieldHtml({ word = '', lang = 'en', words = searchWords(lang) }) {
  const home = lang === 'ar' ? '/ar/' : '/';
  const clearHtml = word
    ? `<button class="sf-field-x" type="button" data-sf-find-clear
 aria-label="${esc(words.fieldClear)}">&#215;</button>`
    : '';
  return `<form class="sf-field sf-field-page" role="search" action="${href(home)}" method="get"
 data-sf-find-form><input class="sf-field-in" type="search" name="s" value="${esc(word)}"
 placeholder="${esc(words.fieldPlaceholder)}" aria-label="${esc(words.fieldLabel)}" autocomplete="off"
 enterkeyhint="search" data-sf-find-input><input type="hidden" name="post_type" value="product">${clearHtml}
 <button class="sf-field-go" type="submit">${esc(words.fieldSubmit)}</button></form>`;
}

/** The strip of the shop's top categories: the list screen's own circles, under the band (element 12). */
export function stripHtml({ children = [], words = searchWords('en') }) {
  const rowHtml = circles({ children });
  if (!rowHtml) return '';
  return `<nav class="sf-strip" aria-label="${esc(words.stripLabel)}" data-sf-strip>${rowHtml}</nav>`;
}

/** The popular categories below the wide screen: eight tiles, a picture with the name inside it (element 29). */
export function popularHtml({ popular = [], words = searchWords('en') }) {
  const ones = (popular || []).filter((one) => one && one.label && one.to).slice(0, 8);
  if (!ones.length) return '';
  const tilesHtml = ones.map((one) => {
    const picHtml = one.pic ? `<img class="sf-pop-pic" src="${esc(one.pic)}" alt="" loading="lazy">` : '';
    return `<li class="sf-pop-tile"><a class="sf-pop-a" href="${href(one.to)}">${picHtml}<span class="sf-pop-n">${
      esc(one.label)
    }</span></a></li>`;
  }).join('');
  return `<h2 class="sf-none-h">${esc(words.popularTitle)}</h2><ul class="sf-pop" data-sf-pop>${tilesHtml}</ul>`;
}

/** The line above the cards when the word was repaired: what the page actually searched for (element 25). */
export function showingHtml({ how = '', meant = '', words = searchWords('en') }) {
  if (how !== 'repaired' || !meant) return '';
  return `<p class="sf-showing" data-sf-showing>${esc(words.noneShowing(meant))}</p>`;
}

/** "Did you mean …?" over the word that found nothing: one link per near word, each the search of that word. */
function meantHtml({ meant = [], lang = 'en', words }) {
  const near = (Array.isArray(meant) ? meant : []).filter(Boolean).slice(0, 2);
  if (!near.length) return '';
  const home = lang === 'ar' ? '/ar/' : '/';
  const linksHtml = near.map((one) =>
    `<a class="sf-meant-a" href="${href(`${home}?s=${encodeURIComponent(one)}&post_type=product`)}">${
      esc(words.noneMeant(one))
    }</a>`
  ).join(' ');
  return `<p class="sf-meant">${linksHtml}</p>`;
}

/** The categories under a word that found nothing: the same circles the strip draws, or nothing. */
function noneCatsHtml({ children = [], words }) {
  const shown = (children || []).filter((one) => one && one.label && one.to).slice(0, 3);
  if (!shown.length) return '';
  const circlesHtml = shown.map((one) => {
    const picHtml = one.image ? `<img class="sf-none-pic" src="${esc(one.image)}" alt="" width="64" height="64">` : '';
    return `<li class="sf-none-item"><a class="sf-none-a" href="${href(one.to)}">${picHtml}<span class="sf-none-n">${
      esc(one.label)
    }</span></a></li>`;
  }).join('');
  return `<h2 class="sf-none-h">${esc(words.noneCategories)}</h2><ul class="sf-none-cats">${circlesHtml}</ul>`;
}

/**
 * Nothing found: the word it found nothing for, the near words, the field to try again, the categories, and the
 * shop's best sellers — no filter column and no toolbar (element 26).
 */
export function noneHtml({ word = '', meant = [], children = [], lang = 'en', bestHtml = '', popular = [] }) {
  const words = searchWords(lang);
  return `<div class="sf-none" data-sf-none>
<p class="sf-none-word">${esc(words.noneWord(word))}</p>
${meantHtml({ meant, lang, words })}
${fieldHtml({ word, lang, words })}
${noneCatsHtml({ children, words })}
${bestHtml ? `<h2 class="sf-none-h">${esc(words.noneBest)}</h2>${bestHtml}` : ''}
${popularHtml({ popular, words })}</div>`;
}

/** The start state: no word yet — the field, what the device remembers, the categories, and the best sellers. */
export function startHtml({ lang = 'en', children = [], bestHtml = '', popular = [] }) {
  const words = searchWords(lang);
  return `<div class="sf-start" data-sf-start>
${fieldHtml({ word: '', lang, words })}
<div class="sf-recent" data-sf-recent hidden></div>
${noneCatsHtml({ children, words })}
${bestHtml ? `<h2 class="sf-none-h">${esc(words.noneBest)}</h2>${bestHtml}` : ''}
${popularHtml({ popular, words })}</div>`;
}

/** The count line over the cards, in this screen's words: one result, all of them, or the stretch of this page. */
export function countHtml({ list, words }) {
  return `<p class="sf-count" data-sf-count>${
    esc(countLine(words, {
      total: list.total ?? (list.items || []).length,
      page: list.page || 1,
    }))
  }</p>`;
}

/**
 * The results, drawn: the band, the field, the repair line, and the list — the same list screen, so a filter, an
 * order or a page is the same link and the same swap (elements 10–25).
 */
export function draw(
  {
    list,
    lang = 'en',
    path = '',
    query = '',
    shop = '/',
    layout = null,
    settings = null,
    word = '',
    how = '',
    meant = [],
    keep = '',
    children = [],
    popular = [],
  },
) {
  const words = searchWords(lang);
  const page = list.page || 1;
  const countText = countLine(words, { total: list.total ?? (list.items || []).length, page });
  const listHtml = drawList({ list, lang, path, query, shop, layout, settings, keep, countText });
  return `<div class="sf-search" data-sf-search>
${bandHtml({ word, page, words })}
${fieldHtml({ word, lang, words })}
${stripHtml({ children, words })}
${showingHtml({ how, meant: meant[0] || '', words })}
${listHtml}
${popularHtml({ popular, words })}</div>`;
}
