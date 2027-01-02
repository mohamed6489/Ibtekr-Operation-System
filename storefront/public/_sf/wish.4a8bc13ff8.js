import { announce, idOf, keepWish, wishOf } from './store.bf69c89f0b.js';
import { tell } from './note.dfc7a8567e.js';

const hearts = [...document.querySelectorAll('[data-sf-wish]')];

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
