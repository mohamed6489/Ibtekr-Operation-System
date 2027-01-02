// The lists over the page: one rail at a time, a press beside it closes it, and Escape closes it.
const megas = [...document.querySelectorAll('[data-sf-mega]')];

for (const mega of megas) {
  const top = mega.querySelector('summary');
  const rails = [...mega.querySelectorAll('.sf-rail')];
  const said = (open) => {
    if (top) top.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  said(mega.open);
  mega.addEventListener('toggle', () => said(mega.open));
  for (const rail of rails) {
    const head = rail.querySelector('summary');
    const pick = (event) => {
      if (event) event.preventDefault();
      for (const other of rails) if (other !== rail) other.open = false;
      rail.open = true;
    };
    if (!head) continue;
    head.addEventListener('click', pick);
    head.addEventListener('pointerenter', () => pick());
  }
}

/** The list that is open, or null. */
export const openMega = () => megas.find((mega) => mega.open) || null;

function shutMega(mega) {
  if (!mega) return;
  mega.open = false;
  const top = mega.querySelector('summary');
  if (top) top.focus();
}

// a press beside it closes it, and is still a press: a visitor who asks for the cart goes to the cart
document.addEventListener('click', (event) => {
  const mega = openMega();
  if (mega && !event.target.closest('[data-sf-mega]')) mega.open = false;
}, true);

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const mega = openMega();
  if (!mega) return;
  event.preventDefault();
  shutMega(mega);
});
