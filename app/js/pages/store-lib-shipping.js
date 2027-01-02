// Shipping — which zone a governorate is in, and what a cart costs to it (storefront-3 / B2;
// docs/superpowers/plans/2026-12-28-storefront-0.md and the site's own numbers in
// tests/fixtures/shipping-2026-12.json, read from WooCommerce on 28 Dec). The cart shows it and the server charges
// it, so this file is also supabase/functions/_shared/shipping.js — the same bytes
// (tests/storefront/shipping.test.mjs compares them, the way tests/domain/bundle-rules.test.mjs compares the bundle's
// two copies).
//
// The rule is the shop's, not ours: a zone's «التكلفة» is a base, its «plain» is the plain goods and each kind (heavy
// · furniture) has its own number; a number written is added to the base when there is one, a blank is skipped (it is
// not zero), and the zone either takes the highest of the kinds in the cart or adds them all up (`sum`). No price is
// written in this code — the zone carries it.
(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const num = (v) => {
    const n = Number(v);
    return v == null || v === '' || !Number.isFinite(n) ? null : n;
  };
  // The kinds are data, not a list in the code: a cart carries whatever names the zone's classes have (a new kind
  // numbered 500 in the zone is a kind). «plain» is the only name the code knows — it reads the zone's `plain` slot;
  // every other name reads `zone.classes`.
  const KINDS = ['plain']; // the one name the code knows; the rest come from the zone itself (kindsIn)
  // the kinds a cart carries: «plain» first (the one name the code knows), then whatever else the cart names — a kind
  // numbered 500 in the zone is a kind like any other, and nothing in this file has to learn its name
  const kindsIn = (zone, cart) => {
    const c = isObj(cart) ? cart : {};
    const out = [];
    if (Number(c.plain) > 0) out.push('plain');
    for (const k of Object.keys(c)) if (k !== 'plain' && Number(c[k]) > 0) out.push(k);
    return out;
  };

  /**
   * The zone of a governorate: its WooCommerce state code (EG-01 …). An unknown one is not the first zone — it is no
   * zone.
   */
  function zoneOf(state, zones) {
    const code = String(state == null ? '' : state).trim().toUpperCase();
    if (!code) return null;
    return (Array.isArray(zones) ? zones : []).find((z) =>
      isObj(z) && Array.isArray(z.states) && z.states.map((s) => String(s).toUpperCase()).includes(code)
    ) || null;
  }
  /**
   * The kind's own number in a zone (a blank is no number) — the base is counted once for the cart, not once per kind.
   */
  function ownOf(zone, kind) {
    if (!isObj(zone)) return null;
    return kind === 'plain' ? num(zone.plain) : num(isObj(zone.classes) ? zone.classes[kind] : null);
  }
  /** What one kind costs on its own in a zone: the base plus the kind's own number when it has one. */
  function kindPrice(zone, kind) {
    if (!isObj(zone)) return null;
    return shippingOf(zone, { [kind]: 1 }); // one rule, one place: a kind alone is a cart of one
  }
  /** What the cart costs to this zone: the zone's base once, then the highest of the cart's kinds or all of them added (`sum`).
   * Nothing written for any kind of the cart and no base is `null` — «مفيش شحن للمنطقة», never «مجاني». The quantities
   * do not change
   *  it: the shop charges once per cart. */
  function shippingOf(zone, cart) {
    if (!isObj(zone)) return null;
    const c = isObj(cart) ? cart : {};
    const base = num(zone.cost);
    const inCart = kindsIn(zone, c);
    if (!inCart.length) return null; // an empty cart has no shipping at all
    const owns = inCart.map((k) => ownOf(zone, k)).filter((p) => p != null);
    if (!owns.length && base == null) return null;
    const sum = zone.sum === true ? owns.reduce((s, p) => s + p, 0) : (owns.length ? Math.max(...owns) : 0);
    return (base == null ? 0 : base) + sum;
  }
  /**
   * The whole answer for a cart and a governorate: the zone, what it costs, and why it is nothing (no zone · nothing
   * written).
   */
  function quoteOf(state, cart, zones) {
    const zone = zoneOf(state, zones);
    if (!zone) return { zone: null, price: null, reason: 'no_zone' };
    const price = shippingOf(zone, cart);
    const empty = kindsIn(zone, cart).length === 0;
    return {
      zone: { key: zone.key, name: zone.name },
      price,
      reason: price != null ? 'ok' : empty ? 'empty' : 'none_written',
    };
  }

  const api = { KINDS, kindsIn, zoneOf, ownOf, kindPrice, shippingOf, quoteOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  // not «IBShipping»: that name is the shipping-companies adapter (app/js/adapter/shipping.js:94)
  root.IBShipPrice = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
