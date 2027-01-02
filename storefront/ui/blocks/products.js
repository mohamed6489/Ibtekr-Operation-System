// The lists of products: a row that runs sideways, a name for each list, and the way to the whole list. A block of
// several lists is a row of tabs, each one a link to its list that opens it here when the script is there.
import { esc, href } from '../escape.js';
import { cardList } from '../card.js';
import { cardWords } from '../../words/card.js';
import { onAttr } from './on.js';

/** The two names of one list's tab and its panel, which point at one another: the block and the list it belongs to. */
const tabId = (at, i) => `sf-tab-${at}-${i}`;
const panelId = (at, i) => `sf-panel-${at}-${i}`;

/** One tab: a link to its list's page, marked as the one open when it is the first. */
const tab = (list, at, i) =>
  `<a class="sf-tab" role="tab" id="${tabId(at, i)}" aria-controls="${panelId(at, i)}"
  aria-selected="${i === 0 ? 'true' : 'false'}" href="${href(list.to)}">${esc(list.label || '')}</a>`;

/** One list's panel: its cards, and nothing of it is drawn before it is opened. */
const panel = (list, at, i, lang) =>
  `<div class="sf-panel" role="tabpanel" id="${panelId(at, i)}"
  aria-labelledby="${tabId(at, i)}"${i === 0 ? '' : ' hidden'}>${cardList(list, lang)}</div>`;

/** The tabs and the panels of a block of several lists. */
const tabsHtml = (lists, at, lang) =>
  `<div class="sf-lists" data-sf-tabs>
<div class="sf-tabs" role="tablist" aria-label="${esc(cardWords(lang).lists)}">${
    lists.map((list, i) => tab(list, at, i)).join('')
  }</div>${lists.map((list, i) => panel(list, at, i, lang)).join('')}</div>`;

/** The lists of products, each with its own row, and the way to the whole list. */
export const products = (block, lang, at) => {
  const lists = (block.lists || []).filter((list) => list && (list.items || []).length);
  if (!lists.length) return '';
  const many = lists.length > 1;
  const seeHtml = block.button && block.to ? `<a class="sf-see" href="${href(block.to)}">${esc(block.button)}</a>` : '';
  const listsHtml = many
    ? seeHtml + tabsHtml(lists, at, lang)
    : cardList(lists[0], lang, { to: block.to || lists[0].to, see: block.button });
  return `<section class="sf-products" data-sf-block="products"${onAttr(block)}><div class="sf-wrap">
${block.kicker ? `<p class="sf-kicker">${esc(block.kicker)}</p>` : ''}
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
${listsHtml}</div></section>`;
};
