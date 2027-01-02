// Store facts — what `shop_facts` answers, turned into what the money rules take (SF-017; contract §4 and §5.1).
// The database gathers the rows once for the whole cart; this file adds the things a JSON answer cannot carry: how a
// line's answers are checked and how the shipping of a governorate is priced. Nothing here sums money:
// `IBMoney.quoteOf` does that, and it is the same file the screen uses.
// the money rules and the shipping price live beside this file in the function, and in storefront/lib for the screen:
// the same bytes in both places
import './money-rules.js';
import './shipping.js';
// SF-037: a kit's price and stock are the bundle rules' own, the same file the dashboard runs
import './bundle-rules.js';

/** A list of the answer, or an empty one. */
const listOf = (value) => (Array.isArray(value) ? value : []);

/** A part of the answer that is an object, or the fallback when it is not there. */
const objOf = (value, fallback) => (value && typeof value === 'object' && !Array.isArray(value) ? value : fallback);

/** The facts of one cart, in the shape `IBMoney.quoteOf` reads. `deps` holds the calls the answer cannot carry. */
export function factsOf(shop = {}, deps = {}) {
  const one = shop || {};
  return {
    lines: listOf(one.lines),
    coupons: objOf(one.coupons, {}),
    tiers: listOf(one.tiers),
    free: objOf(one.free, { open: false }),
    deposit: objOf(one.deposit, { usual: null, custom: null }),
    usedBy: one.usedBy || null,
    check: (fact, line) => (typeof deps.check === 'function' ? deps.check(fact, line) : null),
    ship: (
      state,
      kinds,
    ) => (typeof deps.ship === 'function' ? deps.ship(state, kinds) : { price: null, reason: 'no_state' }),
  };
}

/** The sum of a cart from a `shop_facts` answer: the one call the whole cart is answered with. */
export const quoteOf = (shop, ask, deps) => globalThis.IBMoney.quoteOf(factsOf(shop, deps), ask);

/**
 * The shipping of a governorate: the shop's own shipping document priced by `IBShipPrice.quoteOf`, the file the
 * shop's screens use. A governorate the shop does not deliver to answers `none`, and one that was not chosen
 * answers `no_state`.
 */
export function shipOf(shipDoc) {
  return (state, kinds) => {
    if (!state) return { price: null, reason: 'no_state' };
    const price = globalThis.IBShipPrice;
    if (!price || typeof price.quoteOf !== 'function') return { price: null, reason: 'none' };
    const zones = (shipDoc && shipDoc.zones) || [];
    // the cart goes in as the kinds it carries: { plain: 2, fragile: 1 }, the way the shop's own file reads it
    const answer = price.quoteOf(state, kinds || {}, zones);
    if (!answer || answer.price == null) return { price: null, reason: 'none' };
    return { price: answer.price, reason: 'ok' };
  };
}

/** Whether a line's answers are complete and in the shop's limits, by the one checker the fields file carries. */
export function checkOf(fieldsOf) {
  return (fact, line) => {
    const fields = globalThis.IBFields;
    if (!fields || typeof fields.check !== 'function') return null;
    return fields.check(fact, line, fieldsOf);
  };
}
