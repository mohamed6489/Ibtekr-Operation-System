/* «تخيّل مع ابتكر» — the public page's door: the Edge Function `imagine` (docs/superpowers/plans/2026-12-23-imagine.md, phase 2).
   No sign-in and no token: the publishable key only (the function is deployed with verify_jwt false). Every answer is
   { ok, status, error?, ...body }; a network failure is { ok: false, error: 'network' }. */
(function () {
  'use strict';
  const cfg = window.IB_CONFIG || {};
  async function call(action, args) {
    if (!cfg.supabaseUrl) return { ok: false, status: 0, error: 'not_configured' };
    try {
      const res = await fetch(String(cfg.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/imagine', {
        method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.supabaseAnonKey || '' },
        body: JSON.stringify(Object.assign({ action }, args || {})),
      });
      let body = null; try { body = await res.json(); } catch (e) { body = null; }
      if (!res.ok) return { ok: false, status: res.status, error: (body && body.error) || 'failed' };
      return Object.assign({ ok: true, status: res.status }, body || {});
    } catch (e) { return { ok: false, status: 0, error: 'network' }; }
  }
  window.IBImagineAPI = {
    config: () => call('config'),
    looks: (q) => call('looks', q),
    catalog: () => call('catalog'),
    shelf: () => call('shelf'),
    items: (ids) => call('items', { ids }),
    // counts never block the page and never carry anything typed: a list value, a look id or a product id
    track: (kind, key) => { call('track', key === undefined ? { kind } : { kind, key: String(key) }); },
  };
})();
