// SF-010 · the wishlist: the page is a page like any other — its words come from the catalogue — and what is in it
// lives on the device. The script reads the numbers it keeps and asks for this same page with `?ids=1,2,3`; the
// numbers only, forty at most, and the answer is never kept (brief §3, 10.9, 10.10).
import { esc } from '../ui/escape.js';
import { cardList } from '../ui/card.js';
import { wishWords } from '../words/wishlist.js';

/** The numbers of `?ids=`: whole numbers only, each once, in the order they were asked, forty at most. */
export function idsOf(search) {
  const text = String(search == null ? '' : search).replace(/^\?/, '');
  const asked = new URLSearchParams(text).get('ids');
  if (!asked) return [];
  const out = [];
  for (const one of String(asked).split(',')) {
    const text = one.trim();
    if (!/^[0-9]{1,15}$/.test(text)) continue; // digits only: 1e9 and -3 are not numbers of a product
    const id = Number(text);
    if (id <= 0) continue;
    if (!out.includes(id)) out.push(id);
    if (out.length === 40) break;
  }
  return out;
}

/** What is in the wishlist: the cards in the order the device keeps them, or the sentence of an empty one. */
export function draw({ cards = [], lang = 'en', saved = false }) {
  const words = wishWords(lang);
  const sayHtml = `data-sf-say-removed="${esc(words.removed)}" data-sf-say-back="${esc(words.back)}"`;
  if (!saved) {
    return `<div class="sf-wish" data-sf-cards ${sayHtml}><p class="sf-wish-empty">${esc(words.empty)}</p>
<p class="sf-wish-words">${esc(words.emptyWords)}</p>
<p class="sf-wish-noscript">${esc(words.noScript)}</p></div>`;
  }
  const insideHtml = cards.length ? cardList({ items: cards }, lang, { size: cards.length }) : '';
  return `<div class="sf-wish" data-sf-cards ${sayHtml}>${insideHtml}</div>`;
}
