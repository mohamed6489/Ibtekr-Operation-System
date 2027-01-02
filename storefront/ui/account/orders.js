// SF-036 · the account's orders: the heading, the three states the list can be in, and the way to the older ones.
// the older ones. The rows themselves are the script's — this is the empty template the server draws. Brief: §3.
import { esc } from '../escape.js';

/** The orders section: its heading, the way to the tracking screen, and the list the script fills. */
export function ordersHtml(words) {
  return `<section class="sf-acc-orders" data-sf-acc-orders>
    <div class="sf-acc-head">
      <h2 class="sf-acc-h2">${esc(words.orders)}</h2>
      <a class="sf-acc-track" data-sf-acc-track>${esc(words.track)}</a>
    </div>
    <p class="sf-acc-wait" data-sf-acc-orders-wait aria-live="polite">${esc(words.waiting)}</p>
    <p class="sf-acc-empty" data-sf-acc-orders-empty hidden>${esc(words.ordersEmpty)}</p>
    <ul class="sf-acc-list" data-sf-acc-orders-list></ul>
    <button class="sf-acc-more" type="button" data-sf-acc-more hidden>${esc(words.ordersMore)}</button>
  </section>`;
}
