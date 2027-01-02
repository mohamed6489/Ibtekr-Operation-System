import { swap } from './swap.047698d919.js';
import { announce, idOf, keepWish, wishOf } from './store.bf69c89f0b.js';

const UNDO_MS = 6000; // the way back stays this long

export function wishAddress(path, ids = []) {
  const numbers = ids.map(idOf).filter((one) => one !== null && one !== undefined && one !== '');
  return numbers.length ? `${path}?ids=${numbers.join(',')}` : path;
}

const said = (region, name, fallback) => region.getAttribute(`data-sf-say-${name}`) || fallback;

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
