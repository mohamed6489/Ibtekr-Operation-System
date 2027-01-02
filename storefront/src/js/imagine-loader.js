/* «تخيّل» comes when a button is pressed (SF-021 21.8). The store's own build is 190 KB and most readers never ask
   for it, so nothing is fetched until a `[data-sf-imagine]` control is clicked. The build brings its own style sheet
   into the shadow root it draws in, so this adds one script and nothing else, once, however often the button is
   pressed. */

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

/** «تخيّل»'s own page is the page: there it comes after the page has settled, with no press to wait for. */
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
