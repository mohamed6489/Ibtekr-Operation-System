const bar = document.querySelector('[data-sf-note]');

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
