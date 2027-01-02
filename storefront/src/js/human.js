// SF-018 · Turnstile, loaded only when the server asks for it: the widget goes where the button was, and the same press
// goes on with the same key once it answers. Brief: brief-SF-018-v1.md §2 (403 `human`), 18.9, 18.12.
(function () {
  'use strict';
  const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  let loading = null;

  /** The script, once: the second ask waits on the first. */
  const load = () => {
    if (loading) return loading;
    loading = new Promise((ok, no) => {
      const el = document.createElement('script');
      el.src = SCRIPT;
      el.async = true;
      el.defer = true;
      el.onload = () => ok(true);
      el.onerror = () => no(new Error('turnstile'));
      document.head.appendChild(el);
    });
    return loading;
  };

  /** Ask for a token in `box`, then hand it to `then`. Nothing is loaded until this is called, and a page that
   *  already carries the widget (a test, or a second widget on the page) uses it as it is. */
  const ask = async (box, then) => {
    if (!box) return null;
    if (!window.turnstile) await load().catch(() => null);
    const api = window.turnstile;
    if (!api || !api.render) return null;
    return api.render(box, { sitekey: box.getAttribute('data-sf-sitekey') || '', callback: (token) => then(token) });
  };

  if (typeof globalThis !== 'undefined') globalThis.IBHuman = { load, ask };
})();
