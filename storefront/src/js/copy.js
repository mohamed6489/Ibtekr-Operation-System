// The offer's code: one press copies it, and the button says so for two seconds.
const copy = document.querySelector('[data-sf-copy]');
const said = document.querySelector('[data-sf-said]');
let saidAt = 0;

if (copy) {
  copy.addEventListener('click', () => {
    const code = copy.getAttribute('data-sf-copy') || '';
    try {
      if (navigator.clipboard) navigator.clipboard.writeText(code);
    } catch (e) { /* a browser that will not: the code is still on the screen */ }
    if (!said) return;
    said.textContent = said.getAttribute('data-sf-word') || '';
    clearTimeout(saidAt);
    saidAt = setTimeout(() => {
      said.textContent = '';
    }, 2000);
  });
}
