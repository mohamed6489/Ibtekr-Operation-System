// What was just done, said in a bar at the foot of the page: not a window, over nothing the visitor is pressing, and
// the focus stays where it was so the next card can be pressed at once.
const bar = document.querySelector('[data-sf-note]');

/** Says what was done, with the way to the cart beside it. */
export function tell(words) {
  if (!bar || !words) return;
  const line = document.createElement('span');
  line.textContent = words;
  const cart = document.createElement('a');
  cart.href = bar.getAttribute('data-sf-cart') || '/';
  cart.textContent = bar.getAttribute('data-sf-cart-word') || '';
  bar.replaceChildren(line, cart);
  bar.hidden = false;
}
