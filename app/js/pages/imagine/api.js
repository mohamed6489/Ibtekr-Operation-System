/* «تخيّل مع ابتكر» — the public page's door: the Edge Function `imagine` (docs/superpowers/plans/2026-12-23-imagine.md, phase 2).
   No sign-in and no token: the publishable key only (the function is deployed with verify_jwt false). Every answer is
   { ok, status, error?, ...body }; a network failure is { ok: false, error: 'network' }. */
(function () {
  'use strict';
  const cfg = window.IB_CONFIG || {};
  async function call(action, args, fn) {
    if (!cfg.supabaseUrl) return { ok: false, status: 0, error: 'not_configured' };
    try {
      const res = await fetch(String(cfg.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/' + (fn || 'imagine'), {
        method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.supabaseAnonKey || '' },
        body: JSON.stringify(Object.assign({ action }, args || {})), keepalive: action === 'track', // a count rides along when the page leaves (the checkout link)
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
    // the shopper's room picture (decision 15 — phase 8): ai-images, no sign-in, the team's weekly limit
    real: (body) => call('imagine_shop', body, 'ai-images'),
    realFetch: (runId, key) => call('imagine_shop_fetch', { run_id: runId, key }, 'ai-images'),
    // «صمّم أوضتك»: a one-use coupon for the room's own pieces (decision 16) — made on the site at «كمّل الشراء»
    roomCoupon: (area, items) => call('room_coupon', { area, items }),
    // counts never block the page and never carry anything typed: a list value, a look id or a product id
    track: (kind, key) => { call('track', key === undefined ? { kind } : { kind, key: String(key) }); },
  };
})();
