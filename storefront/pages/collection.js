// SF-039 §2 · a collection's own page: its name, its words, and the products its rule picked — the same cards the shop
// draws, because they come from the same reader (`sf_collection` answers with `sf_cards`). An empty collection is not in
// the menus and is `noindex`; the router and `shownOf` take that from the read's own `index`.
import { esc } from '../ui/escape.js';
import { cardList } from '../ui/card.js';
import { marksHtml } from '../ui/blocks/marks.js';

/** The collection whole: one h1, its words, and its cards. */
export function draw({ data, lang = 'en' }) {
  const one = data || {};
  const words = marksHtml(one.words || '', one.pictures, '(max-width:1023px) 90vw, 720px');
  const items = Array.isArray(one.items) ? one.items : [];
  return `<article class="sf-page-body sf-collection">
${words ? `<div class="sf-rich">${words}</div>` : ''}
${items.length ? cardList({ items }, lang) : ''}</article>`;
}

/** The words a collection page has of its own: its name is the page's heading, and the shell writes the h1. */
export const heading = (data) => String((data && data.name) || '');
