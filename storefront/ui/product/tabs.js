// SF-011 · what is under the pictures: the description, the information table, the reviews and the shipping words, as
// disclosure panels that work with no script at all; the first one is open in both languages (§2 rows 36–40).
import { esc } from '../escape.js';

/** One panel: its name, its own id so the rating line can open it, and what stands inside it. */
const panelHtml = (id, title, insideHtml, open) =>
  `<details class="sf-panel" id="${esc(id)}" data-sf-panel${open ? ' open' : ''}><summary class="sf-panel-name">${
    esc(title)
  }</summary><div class="sf-panel-in">${insideHtml}</div></details>`;

/** The shipping words: the heading, two paragraphs, and four boxes the shop's copy fills. */
function shippingHtml(words) {
  const box = (said) => `<li class="sf-ship-box">${esc(said)}</li>`;
  const boxesHtml = [words.box1, words.box2, words.box3, words.box4].map(box).join('');
  return `<h2 class="sf-ship-h">${esc(words.shipH2)}</h2><p>${esc(words.shipP1a)}</p><p>${esc(words.shipP1b)}</p>
<p>${esc(words.shipP2a)}</p><p>${esc(words.shipP2b)}</p><ul class="sf-ship-boxes">${boxesHtml}</ul>`;
}

/** The panels, in the order the shop's own pages put them, and only the ones with something inside. */
export function tabs({ product, words, factsHtml = '', reviewsHtml = '' }) {
  // the description is cleaned before it is stored, so it is drawn as it is: it holds no tag that runs
  const descWordsHtml = String(product.html || '');
  const descriptionHtml = descWordsHtml ? `<div class="sf-desc" dir="auto">${descWordsHtml}</div>` : '';
  const count = Number((product.reviews || {}).count) || 0;
  const panels = [
    ['sf-description', words.tabDesc, descriptionHtml],
    ['sf-info', words.tabInfo, factsHtml],
    ['sf-reviews', words.tabReviews(count), reviewsHtml],
    ['sf-shipping', words.tabShip, shippingHtml(words)],
  ].filter(([, , inside]) => inside);
  if (!panels.length) return '';
  const panelsHtml = panels.map(([id, title, inside], i) => panelHtml(id, title, inside, i === 0)).join('');
  const allHtml = panelsHtml;
  return `<div class="sf-panels" data-sf-panels>${allHtml}</div>`;
}
