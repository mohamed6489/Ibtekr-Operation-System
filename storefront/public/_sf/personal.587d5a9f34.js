(function () {
  'use strict';
  const FIELDS = 'input, textarea, select';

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

  const leaving = () => {
    document.querySelectorAll('[data-sf-personal]').forEach(wipe);
  };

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
