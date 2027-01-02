// The cart's drawer (SF-016): on a wide screen the cart's icon opens the lines beside the page instead of leaving it;
// on a phone the same icon is a plain link to the cart's page, and nothing here takes the press. The drawer draws the
// same lines as the page - one drawing, two places - and asks the same question of the server.
import { cartOf, codesOf } from './store.js';
import { askOf, askQuote } from './quote.js';
import { drawCart } from './cart-page.js';

const WIDE = 1024;
const dlg = document.querySelector('[data-sf-cart-drawer]');
const opener = document.querySelector('[data-sf-cart-open]');

/** Opens the drawer with the lines the device holds, and asks for their prices. */
export function openDrawer() {
  if (!dlg || dlg.open) return;
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
  const host = dlg.querySelector('[data-sf-cart]');
  drawCart(host, cartOf(), null);
  askQuote(askOf(cartOf(), codesOf()));
}

if (dlg && opener) {
  opener.addEventListener('click', (event) => {
    if (window.innerWidth < WIDE) return; // a phone goes to the page, the way the brief says
    event.preventDefault();
    openDrawer();
  });
  const shut = dlg.querySelector('[data-sf-close]');
  if (shut) shut.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (event) => {
    if (event.target === dlg) dlg.close();
  });
}
