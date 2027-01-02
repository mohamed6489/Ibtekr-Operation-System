// SF-018 · the page that holds a person's own data empties itself when it is left: the fields and the DOM, so the next
// person on the same device sees nothing. Coming back through the cache (`persisted`) asks the server again.
// Brief: brief-SF-018-v1.md §4 (18.8, 18.13). The same file serves «حسابي» in SF-036.
(function () {
  'use strict';
  const FIELDS = 'input, textarea, select';

  /** Every field of the region back to what it was drawn with, and the region itself emptied of what was typed. */
  const wipe = (root) => {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll(FIELDS).forEach((el) => {
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked === true;
      else el.value = el.defaultValue || '';
      el.removeAttribute('aria-invalid');
    });
    root.querySelectorAll('[data-sf-say-for]').forEach((el) => {
      el.textContent = '';
    });
  };

  /** The page leaves: nothing of it stays behind. */
  const leaving = () => {
    document.querySelectorAll('[data-sf-personal]').forEach(wipe);
  };

  /** The page comes back from the cache with the old DOM: the fields go, and the page asks again. */
  const back = (event) => {
    if (!event || event.persisted !== true) return;
    leaving();
    try {
      location.reload();
    } catch (e) { /* a browser that will not reload keeps the wiped page */ }
  };

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pagehide', leaving);
    window.addEventListener('pageshow', back);
  }
  if (typeof globalThis !== 'undefined') globalThis.IBPersonal = { wipe, leaving, back };
})();
