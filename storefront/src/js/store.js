// What the device keeps between one page and the next: the cart's lines and the products with a heart, the count the
// top of the page draws, the codes the visitor typed, and when the cart was last touched. A device that keeps nothing
// is still a shop: nothing here throws. The list's own rules are lib/cart.js's work, not this file's.
import { add, clean, pieces as countOf, setQty, take } from '../../lib/cart.js';

const CART = 'sf:cart';
const WISH = 'sf:wish';
const CODES = 'sf:codes';
const AT = 'sf:cart:at';
const MOST_CODES = 5;
const KEEP_DAYS = 30;

/** A product's id as the data wrote it: a number when it is only digits, and the same words when it is not. */
export const idOf = (raw) => (/^\d+$/.test(String(raw)) ? Number(raw) : String(raw));

// what this page holds while it is open: a window that keeps nothing is still a shop, and still counts what was pressed
const inHand = new Map();

/** What is kept under one name: this page's own copy first, then the device's, and nothing when it will not say. */
function keptOf(name) {
  if (inHand.has(name)) return inHand.get(name);
  let value = [];
  try {
    const read = JSON.parse(localStorage.getItem(name));
    value = Array.isArray(read) ? read : [];
  } catch (error) {
    value = []; // a private window, or a full device: nothing is kept, and nothing is lost either
  }
  inHand.set(name, value);
  return value;
}

/** Writes one list back, and answers with it: a device that refuses it still counts what was pressed. */
export function keep(name, list) {
  inHand.set(name, list);
  try {
    localStorage.setItem(name, JSON.stringify(list));
  } catch (error) {
    return list;
  }
  return list;
}

/** The cart's lines, cleaned of whatever the device kept that is not a line. */
export const cartOf = () => clean(keptOf(CART));

/** The codes the visitor typed: five at most, the way the contract keeps them. */
export const codesOf = () => keptOf(CODES).filter((one) => typeof one === 'string').slice(0, MOST_CODES);

/** The codes written back, and the cart's day stamped: a cart older than thirty days is not a cart. */
export function keepCodes(codes) {
  const list = [...new Set(codes.map((one) => String(one).trim().toUpperCase()).filter(Boolean))].slice(0, MOST_CODES);
  stamp();
  return keep(CODES, list);
}

/** The day the cart was last touched, so a cart left for a month does not come back to a different shop. */
function stamp() {
  try {
    localStorage.setItem(AT, String(Date.now()));
  } catch (error) { /* a device that keeps nothing */ }
}

/** A cart older than thirty days is emptied, and says so, before anything is read from it. */
export function forgetOld(now = Date.now()) {
  let at = 0;
  try {
    at = Number(localStorage.getItem(AT)) || 0;
  } catch (error) {
    at = 0;
  }
  if (at && now - at > KEEP_DAYS * 24 * 60 * 60 * 1000) {
    keep(CART, []);
    keep(CODES, []);
    return true;
  }
  return false;
}

/** The hearts: the id of every product kept. */
export const wishOf = () => keptOf(WISH);

/**
 * One more of a product in the cart: a line that is there keeps its place and its shape, and a product bought in two
 * different variations is two lines, each with its own number.
 */
export function addToCart(id, line = {}) {
  stamp();
  return keep(CART, add(cartOf(), { ...line, id }, line.qty || 1));
}

/** A line's number changed, by its place in the cart. */
export function setLineQty(at, qty) {
  stamp();
  return keep(CART, setQty(cartOf(), at, qty));
}

/** A line taken out, and the line itself back so the drawer can offer it again for six seconds. */
export function takeLine(at) {
  const answer = take(cartOf(), at);
  keep(CART, answer.lines);
  return answer.gone;
}

/** A line that was taken out and comes back, in its own place. */
export function putBack(gone) {
  if (!gone) return cartOf();
  const cart = cartOf();
  const next = [...cart.slice(0, gone.at), gone, ...cart.slice(gone.at)].map(({ at, ...one }) => one);
  return keep(CART, clean(next));
}

/** The hearts written back. */
export const keepWish = (ids) => keep(WISH, ids);

/** Says what is kept: the pieces in the cart, and how many products have a heart. */
export function announce() {
  const pieces = countOf(cartOf());
  document.dispatchEvent(new CustomEvent('sf:count', { detail: { cart: pieces, wishlist: wishOf().length } }));
}
