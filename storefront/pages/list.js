// SF-010 · a list of products: the shop, a category, a brand, an attribute, or a maker's store — one screen and one
// code for all five (brief §2, spec §1–§2). The address becomes the question here, the catalogue answers it, and the
// cards are the same cards the home draws.
import { esc, href } from '../ui/escape.js';
import { card } from '../ui/card.js';
import { askOf, hrefOf, pagePath, withKeep } from '../lib/list-ask.js';
import { listWords } from '../words/list.js';
import { toolbar } from '../ui/list/toolbar.js';
import { chips } from '../ui/list/toolbar.js';
import { filters } from '../ui/list/filters.js';
import { circles } from '../ui/list/circles.js';
import { childTiles } from '../ui/list/tiles.js';
import { drops } from '../ui/list/drops.js';
import { sheet } from '../ui/sheet.js';

/** The brand numbers the old sidebar links used → their slugs, from the links' own brand rows. */
export function brandSlugs(links) {
  const out = {};
  for (const row of (links && links.rows) || []) {
    if (row.kind === 'brand' && row.id != null && row.slug) out[String(row.id)] = row.slug;
  }
  return out;
}

/** The question of one address: its kind, its language, its number, and whatever the query asked for. */
export function questionOf({ kind, id, lang, search, links, page = 1 }) {
  const asked = askOf(search, { brandSlug: brandSlugs(links) });
  const question = { kind, lang, ...asked.ask };
  // the page number is in the address, not in the query: it goes to the catalogue the same way
  if (Number(page) > 1) question.page = Number(page);
  if (id != null) question.id = id;
  if (asked.view) question.view = asked.view;
  return question;
}

/** The list asked of the catalogue; null when the address is not a list that opens. */
export async function load({ read, kind, id, lang, search, links, page = 1 }) {
  const question = questionOf({ kind, id, lang, search, links, page });
  const list = await read('sf_list', question);
  return list ? { ...list, question } : null;
}

/** The way on to the rest: a link to the next page with the same query, which the script appends instead of opening. */
function moreOf({ list, lang, path, query }) {
  const words = listWords(lang);
  if (!(list.pages > 1) || list.page >= list.pages) return '';
  const at = pagePath(path, list.page + 1) + (query ? `?${query}` : '');
  return `<a class="sf-more" data-sf-more href="${href(at)}" rel="nofollow">${esc(words.more)}</a>`;
}

/** The way to the next page, and the number of every page: links, so they work with no script at all. */
function pagerOf({ list, lang, path, query }) {
  const words = listWords(lang);
  if (!(list.pages > 1)) return '';
  const links = [];
  for (let n = 1; n <= list.pages; n += 1) {
    const at = pagePath(path, n) + (query ? `?${query}` : '');
    const here = n === list.page;
    const current = here ? ' aria-current="page"' : '';
    const on = here ? ' sf-page-on' : '';
    links.push(`<a class="sf-page${esc(on)}" href="${href(at)}"${esc(current)}>${esc(n)}</a>`);
  }
  return `<nav class="sf-pager" aria-label="${esc(words.page(list.page))}">${links.join('')}</nav>`;
}

/** The list's cards, or what an empty list says instead: a sentence and the shop's own way in. */
function cardsOf({ list, lang, shop }) {
  const words = listWords(lang);
  if (!list.items || !list.items.length) {
    return `<div class="sf-empty"><p class="sf-empty-name">${esc(words.empty)}</p>
<p class="sf-empty-words">${esc(words.emptyWords)}</p>
<a class="sf-empty-shop" href="${href(shop)}">${esc(words.more)}</a></div>`;
  }
  const itemsHtml = list.items.map((item) => `<li class="sf-grid-item">${card(item, lang)}</li>`).join('');
  return `<ul class="sf-grid" data-sf-grid>${itemsHtml}</ul>`;
}

/** The same question without one value of a filter: the address a chip takes the visitor to. */
function withoutValue(ask, drop) {
  const next = JSON.parse(JSON.stringify(ask || {}));
  const terms = (next.filters && next.filters.terms) || {};
  const vals = (terms[drop.tax] || []).filter((one) => one !== drop.slug);
  if (vals.length) terms[drop.tax] = vals;
  else delete terms[drop.tax];
  return tidyAsk(next);
}

/** The same question without one end of the price. */
function withoutPrice(ask, end) {
  const next = JSON.parse(JSON.stringify(ask || {}));
  if (next.filters) delete next.filters[end];
  return tidyAsk(next);
}

/** A question with the parts that are now empty taken out, so the address stays the address of the same list. */
function tidyAsk(ask) {
  const next = ask || {};
  if (next.filters) {
    if (!Object.keys(next.filters.terms || {}).length) delete next.filters.terms;
    if (!Object.keys(next.filters).length) delete next.filters;
  }
  return next;
}

/** The chips of one list: every chosen value and each price end, with the address that leaves it out. */
export function chipsOf({ list, path, view, keep = '' }) {
  const ask = { ...(list.question || {}) };
  delete ask.view;
  const out = [];
  for (const one of list.chosen || []) {
    const to = hrefOf(path, withoutValue(ask, { tax: one.key, slug: one.slug }), view);
    out.push({ label: one.label, to: withKeep(to, keep) });
  }
  const filters = ask.filters || {};
  if (filters.min != null) {
    out.push({ label: `≥ ${filters.min}`, to: withKeep(hrefOf(path, withoutPrice(ask, 'min'), view), keep) });
  }
  if (filters.max != null) {
    out.push({ label: `≤ ${filters.max}`, to: withKeep(hrefOf(path, withoutPrice(ask, 'max'), view), keep) });
  }
  return out;
}

const VIEWS = ['list', 'grid'];

/** The fixed button at the sheet's foot: it says how many products the choice brings, and it submits the form. */
function footOf(list, words) {
  const total = list.total ?? (list.items || []).length;
  return `<div class="sf-sheet-foot"><button class="sf-sheet-apply" type="submit" form="sf-ask" data-sf-apply>${
    esc(words.show)
  } <span data-sf-count-live>${esc(total)}</span> ${esc(total === 1 ? words.product : words.products)}</button></div>`;
}

/** The three ways the list can be laid out on a wide screen; the shop picks one, and `side` is the one it gets. */
export const LAYOUTS = ['side', 'top', 'tiles'];

/** How many products a list holds: the catalogue's own count, or the cards it brought when it gave none. */
const totalOf = (list) => list.total ?? (list.items || []).length;

/** The columns the shop asked for on a wide screen and on a phone, written on the list for the stylesheet. */
function colsAttr(settings) {
  if (!settings) return '';
  const wide = Number(settings.columns);
  const phone = Number(settings.phone);
  let out = '';
  if (wide === 3 || wide === 4) out += ` data-sf-cols="${wide}"`;
  if (phone === 1 || phone === 2) out += ` data-sf-phone="${phone}"`;
  return out;
}

/** The one layout a shop's setting names, and `side` for a setting it did not name or one this page does not know. */
const layoutOf = (named) => (LAYOUTS.includes(named) ? named : 'side');

/** The children over the grid: square tiles in `tiles`, circles in the other two, and nothing when there are none. */
function childrenOf({ list, lang, variant, words }) {
  if (variant !== 'tiles') return circles({ children: list.children });
  return childTiles({ children: list.children, words });
}

/** The category's own picture over its children, when the `tiles` layout has one to show. */
function bannerOf({ list, variant }) {
  const image = list.head && list.head.image;
  if (variant !== 'tiles' || !image) return '';
  return `<div class="sf-list-banner"><img class="sf-list-banner-pic" src="${esc(image)}" alt=""></div>`;
}

/** The filters: a row of dropdowns in `top`, and the sheet that becomes a sidebar in the other two. */
function filtersOf({ list, words, bare, variant }) {
  if (variant === 'top') return drops({ list, words, bare });
  return sheet({
    id: 'sf-filters',
    title: words.filters,
    insideHtml: filters({ list, words, bare }),
    footHtml: footOf(list, words),
  });
}

/** The list, drawn: the toolbar, the chips, the filter form, the cards, and the way on to the rest of them. */
export function draw(
  {
    list,
    lang,
    path = '',
    query = '',
    shop = '/',
    view = null,
    layout = 'side',
    settings = null,
    keep = '',
    countText = '',
  },
) {
  const variant = layoutOf(layout);
  const words = listWords(lang);
  // the question is the ask itself, with the view beside it: the ask is what the catalogue was told
  const ask = { ...(list.question || {}) };
  const asked = ask.view || null; // the view is written in a link only when it was asked for
  delete ask.view;
  const shown = view || asked || 'grid';
  const at = (sort) => withKeep(hrefOf(path, { ...ask, sort }, asked), keep);
  const to = (one) => withKeep(hrefOf(path, ask, one), keep);
  const bare = withKeep(hrefOf(path, {}), keep);
  const childrenHtml = childrenOf({ list, lang, variant, words });
  const bannerHtml = bannerOf({ list, variant });
  const filtersHtml = filtersOf({ list, words, bare, variant });
  // the dropdowns stand over the chips; the sheet is opened from the toolbar and sits at the foot of the markup
  // the count is a line of its own below 1024 and the toolbar's first cell above it, so it is drawn in the toolbar
  // for the wide screen and read once, from the line, by a screen reader
  // the count says what this screen counts: the list's own words, or the search's when it gave its own
  const said = countText || words.count(totalOf(list));
  const countHtml = `<span class="sf-tool-count" aria-hidden="true">${esc(said)}</span>`;
  const overHtml = variant === 'top' ? filtersHtml : '';
  const underHtml = variant === 'top' ? '' : filtersHtml;
  const total = totalOf(list);
  return `<div class="sf-list" data-sf-list data-sf-layout="${esc(variant)}"
  data-sf-total="${esc(total)}"${colsAttr(settings)}>
${bannerHtml}${childrenHtml}
${toolbar({ ask, words, view: shown, at: (one) => (VIEWS.includes(one) ? to(one) : at(one)), countHtml })}
${overHtml}
${chips({ chosen: chipsOf({ list, path, view: asked, keep }), words, bare })}
${underHtml}
<p class="sf-count" data-sf-total>${esc(said)}</p>
${cardsOf({ list, lang, shop })}
${moreOf({ list, lang, path, query })}
${pagerOf({ list, lang, path, query })}
</div>`;
}
