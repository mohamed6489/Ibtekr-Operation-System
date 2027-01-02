const STORE_JS = '/imagine/imagine.js';
let started = false;

function addScript() {
  if (document.querySelector('script[data-sf-imagine-script]')) return;
  const script = document.createElement('script');
  script.src = STORE_JS;
  script.defer = true;
  script.setAttribute('data-sf-imagine-script', '');
  document.head.append(script);
}

function start() {
  if (!started) {
    started = true;
    addScript();
  }
  return started;
}

function pageMode() {
  const mine = document.querySelector('[data-sf-imagine-page]');
  if (!mine) return;
  if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 4000 });
  else setTimeout(start, 1200);
}

function wire() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sf-imagine]');
    if (!button) return;
    event.preventDefault();
    start();
  });
  pageMode();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
else wire();

export { start };
