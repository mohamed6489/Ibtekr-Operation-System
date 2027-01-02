// SF-010 · the wishlist's script: the numbers the device keeps become this same page asked with `?ids=`, the cards
// are the cards of the lists, and taking one off leaves a way to put it back for six seconds (brief §3, 10.9).
import { swap } from './swap.js';
import { announce, idOf, keepWish, wishOf } from './store.js';

const UNDO_MS = 6000; // the way back stays this long

/** The address of a wishlist holding these numbers: the page itself, and nothing when it holds none. */
export function wishAddress(path, ids = []) {
  const numbers = ids.map(idOf).filter((one) => one !== null && one !== undefined && one !== '');
  return numbers.length ? `${path}?ids=${numbers.join(',')}` : path;
}

/** The words the page wrote on the region: the script never writes words of its own. */
const said = (region, name, fallback) => region.getAttribute(`data-sf-say-${name}`) || fallback;

/** The line that says one was taken off, with the way back inside it. */
function undoLine(region, id, words) {
  const line = document.createElement('p');
  line.className = 'sf-undo';
  line.setAttribute('role', 'status');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'sf-undo-back';
  back.textContent = words.back;
  back.addEventListener('click', () => {
    keepWish([...wishOf(), id]);
    announce();
    line.remove();
    swap(wishAddress(location.pathname, wishOf()), { name: 'cards', origin: location.origin });
  });
  line.append(`${words.removed} `, back);
  region.append(line);
  setTimeout(() => line.remove(), UNDO_MS);
}

/** The wishlist's page: ask for what the device holds, and take a card off when its heart is pressed. */
function boot() {
  const region = document.querySelector('[data-sf-cards]');
  if (!region) return;
  const kept = wishOf();
  if (kept.length) swap(wishAddress(location.pathname, kept), { name: 'cards', origin: location.origin });
  const words = { removed: said(region, 'removed', 'Removed'), back: said(region, 'back', 'Put it back') };
  region.addEventListener('click', (event) => {
    const heart = event.target.closest ? event.target.closest('[data-sf-wish]') : null;
    if (!heart) return;
    event.preventDefault();
    const id = idOf(heart.getAttribute('data-sf-wish'));
    keepWish(wishOf().filter((one) => one !== id));
    announce();
    const card = heart.closest('[data-sf-card]');
    if (card) card.remove();
    undoLine(region, id, words);
  });
}

if (typeof document !== 'undefined') boot();
