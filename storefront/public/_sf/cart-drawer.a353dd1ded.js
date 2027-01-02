import { cartOf, codesOf } from './store.bf69c89f0b.js';
import { askOf, askQuote } from './quote.18e07cad72.js';
import { drawCart } from './cart-page.b6fb24d0a2.js';

const WIDE = 1024;
const dlg = document.querySelector('[data-sf-cart-drawer]');
const opener = document.querySelector('[data-sf-cart-open]');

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
