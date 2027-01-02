// The search on a phone: the field comes down under the header, and Escape puts it away.
const find = document.querySelector('[data-sf-find]');
const header = document.querySelector('.sf-hd');

function search(on) {
  if (on) header.setAttribute('data-search', '');
  else header.removeAttribute('data-search');
  find.setAttribute('aria-expanded', on ? 'true' : 'false');
  const field = header.querySelector('input[name=s]');
  if (on && field) field.focus();
  else if (!on) find.focus();
}

if (find && header) {
  find.addEventListener('click', () => {
    search(!header.hasAttribute('data-search'));
  });
  header.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && header.hasAttribute('data-search')) search(false);
  });
}
