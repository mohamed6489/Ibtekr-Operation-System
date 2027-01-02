// SF-010 · the sheet: one shape for the filter sheet here, and for the product, the cart and the checkout after it. A
// `<dialog>` with a title, a close, the body, and one fixed button at the foot that says what pressing it does
// (spec §2 row 13). With no script it is a block of the page: the browser opens it by its `#address` and `:target`
// shows it, so a visitor without script still reaches the filters.
import { esc } from './escape.js';

/**
 * One sheet. `footHtml` is the fixed button at the foot, drawn by the page that knows what the button says; the close
 * is here, because every sheet closes the same way.
 */
export function sheet({ id, title, insideHtml = '', footHtml = '', className = '' }) {
  return `<dialog class="sf-sheet${className ? ` ${esc(className)}` : ''}" id="${esc(id)}" aria-label="${esc(title)}">
<div class="sf-sheet-in"><header class="sf-sheet-head"><p class="sf-sheet-title">${esc(title)}</p>
<button class="sf-sheet-shut" type="button" data-sf-shut aria-label="${esc(title)}">×</button></header>
<div class="sf-sheet-body">${insideHtml}</div>${footHtml}</div></dialog>`;
}
