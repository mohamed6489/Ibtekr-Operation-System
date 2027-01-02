// The hearts: a press keeps the product on this device, says so, and the count at the top of the page follows.
import { announce, idOf, keepWish, wishOf } from './store.js';
import { tell } from './note.js';

const hearts = [...document.querySelectorAll('[data-sf-wish]')];

/** Paints every heart of the page from what the device keeps, so a page opened again is the page it was. */
function paint() {
  const kept = wishOf();
  for (const heart of hearts) {
    const on = kept.includes(idOf(heart.getAttribute('data-sf-wish')));
    heart.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

for (const heart of hearts) {
  heart.addEventListener('click', () => {
    const id = idOf(heart.getAttribute('data-sf-wish'));
    const kept = wishOf();
    const on = !kept.includes(id);
    keepWish(on ? [...kept, id] : kept.filter((one) => one !== id));
    paint();
    announce();
    if (on) tell(heart.getAttribute('data-sf-say'));
  });
}

paint();
