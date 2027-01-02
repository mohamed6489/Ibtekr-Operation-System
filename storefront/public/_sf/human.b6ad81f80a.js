(function () {
  'use strict';
  const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  let loading = null;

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

  const ask = async (box, then) => {
    if (!box) return null;
    if (!window.turnstile) await load().catch(() => null);
    const api = window.turnstile;
    if (!api || !api.render) return null;
    return api.render(box, { sitekey: box.getAttribute('data-sf-sitekey') || '', callback: (token) => then(token) });
  };

  if (typeof globalThis !== 'undefined') globalThis.IBHuman = { load, ask };
})();
