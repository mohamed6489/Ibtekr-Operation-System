// The header leaves room going down and comes back going up; the keyboard comes to a line of it, the line is on screen.
import { openMega } from './mega.js';

const header = document.querySelector('.sf-hd');

if (header) {
  let last = scrollY;
  addEventListener('scroll', () => {
    const at = scrollY, by = at - last, room = header.offsetHeight - 60;
    last = at;
    if (at > 200 && by > 4 && room > 0 && !openMega()) {
      header.style.setProperty('--sf-lift', '-' + Math.round(room) + 'px');
      header.setAttribute('data-lift', '');
    } else if (by < -4 || at <= 200) header.removeAttribute('data-lift');
  }, { passive: true });
  header.addEventListener('focusin', () => header.removeAttribute('data-lift'));
}
