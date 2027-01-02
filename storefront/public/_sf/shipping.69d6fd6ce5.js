(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const num = (v) => {
    const n = Number(v);
    return v == null || v === '' || !Number.isFinite(n) ? null : n;
  };

  const KINDS = ['plain']; // the one name the code knows; the rest come from the zone itself (kindsIn)

  const kindsIn = (zone, cart) => {
    const c = isObj(cart) ? cart : {};
    const out = [];
    if (Number(c.plain) > 0) out.push('plain');
    for (const k of Object.keys(c)) if (k !== 'plain' && Number(c[k]) > 0) out.push(k);
    return out;
  };

  function zoneOf(state, zones) {
    const code = String(state == null ? '' : state).trim().toUpperCase();
    if (!code) return null;
    return (Array.isArray(zones) ? zones : []).find((z) =>
      isObj(z) && Array.isArray(z.states) && z.states.map((s) => String(s).toUpperCase()).includes(code)
    ) || null;
  }

  function ownOf(zone, kind) {
    if (!isObj(zone)) return null;
    return kind === 'plain' ? num(zone.plain) : num(isObj(zone.classes) ? zone.classes[kind] : null);
  }

  function kindPrice(zone, kind) {
    if (!isObj(zone)) return null;
    return shippingOf(zone, { [kind]: 1 }); // one rule, one place: a kind alone is a cart of one
  }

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

  root.IBShipPrice = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
