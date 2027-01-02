// SF-010 · the toolbar and the chips above the cards: the filter button that says how many are chosen, the order as
// links inside <details> so it works with no script, the two ways to draw the cards, and one chip per chosen value
// (spec §2 rows 7–11).
import { esc, href } from '../escape.js';

/** How many values are chosen: every value, and a price end counts once. */
export function chosenCount(ask = {}) {
  const filters = ask.filters || {};
  const terms = Object.values(filters.terms || {}).reduce((all, vals) => all + vals.length, 0);
  return terms + (filters.min != null ? 1 : 0) + (filters.max != null ? 1 : 0);
}

/** The order asked, and the four it may be: each a link to this list with that order and page one. */
const sortsOf = (
  words,
) => [['popular', words.popular], ['new', words.new], ['cheap', words.cheap], ['dear', words.dear]];

/** The order as a list of links inside <details>: a select that needs no script. */
function sortHtml(ask, words, at) {
  const now = ask.sort || 'popular';
  const rows = sortsOf(words).map(([key, label]) => {
    const here = key === now;
    return `<a class="sf-sort-one${here ? ' sf-sort-on' : ''}" href="${href(at(key))}"${
      here ? ' aria-current="true"' : ''
    }>${esc(label)}</a>`;
  });
  const rowsHtml = rows.join('');
  return `<details class="sf-sort" data-sf-sort><summary>${
    esc(words.sort)
  }</summary><div class="sf-sort-list">${rowsHtml}</div></details>`;
}

/** The two ways to draw the cards: list and grid, the one in use marked. */
function viewsHtml(view, at, words) {
  const viewsHtml = ['list', 'grid'].map((one) =>
    `<a class="sf-view sf-view-${esc(one)}${one === view ? ' sf-view-on' : ''}" href="${href(at(one))}"${
      one === view ? ' aria-current="true"' : ''
    }
  aria-label="${esc(one === 'list' ? words.list : words.grid)}"></a>`
  );
  return viewsHtml.join('');
}

/** The toolbar: the count on a wide screen, the filter button, the order and the two views. */
export function toolbar({ ask = {}, words, view = 'grid', at, countHtml = '' }) {
  const chosen = chosenCount(ask);
  const labelHtml = chosen ? `${esc(words.filters)} (${esc(chosen)})` : esc(words.filters);
  const sortPartHtml = sortHtml(ask, words, at);
  const viewsPartHtml = viewsHtml(view, at, words);
  return `<div class="sf-toolbar">
${countHtml}
<a class="sf-tool-filters" href="#sf-filters" rel="nofollow">${labelHtml}</a>
${sortPartHtml}
${viewsPartHtml}</div>`;
}

/** One chip: the value's name and the × that takes only it off. */
function chipHtml(chip, words) {
  return `<a class="sf-chip" href="${href(chip.to)}" rel="nofollow">${esc(chip.label)}<span aria-hidden="true">×</span>
<span class="sf-sr">${esc(words.remove)}</span></a>`;
}

/** The chips: the way to clear everything, then one per chosen value and per price end. */
export function chips({ chosen = [], words, bare = '/' }) {
  if (!chosen.length) return '';
  const listHtml = chosen.map((one) => chipHtml(one, words)).join('');
  return `<div class="sf-chips" data-sf-chips><a class="sf-chip sf-chip-clear" href="${href(bare)}" rel="nofollow">${
    esc(words.clear)
  }</a>${listHtml}</div>`;
}
