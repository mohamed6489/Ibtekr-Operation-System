import { add, clean, pieces as countOf, setQty, take } from './cart.d614c8f82a.js';

const CART = 'sf:cart';
const WISH = 'sf:wish';
const CODES = 'sf:codes';
const AT = 'sf:cart:at';
const MOST_CODES = 5;
const KEEP_DAYS = 30;

export const idOf = (raw) => (/^\d+$/.test(String(raw)) ? Number(raw) : String(raw));

const inHand = new Map();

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

export function keep(name, list) {
  inHand.set(name, list);
  try {
    localStorage.setItem(name, JSON.stringify(list));
  } catch (error) {
    return list;
  }
  return list;
}

export const cartOf = () => clean(keptOf(CART));

export const codesOf = () => keptOf(CODES).filter((one) => typeof one === 'string').slice(0, MOST_CODES);

export function keepCodes(codes) {
  const list = [...new Set(codes.map((one) => String(one).trim().toUpperCase()).filter(Boolean))].slice(0, MOST_CODES);
  stamp();
  return keep(CODES, list);
}

function stamp() {
  try {
    localStorage.setItem(AT, String(Date.now()));
  } catch (error) { /* a device that keeps nothing */ }
}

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

export const wishOf = () => keptOf(WISH);

export function addToCart(id, line = {}) {
  stamp();
  return keep(CART, add(cartOf(), { ...line, id }, line.qty || 1));
}

export function setLineQty(at, qty) {
  stamp();
  return keep(CART, setQty(cartOf(), at, qty));
}

export function takeLine(at) {
  const answer = take(cartOf(), at);
  keep(CART, answer.lines);
  return answer.gone;
}

export function putBack(gone) {
  if (!gone) return cartOf();
  const cart = cartOf();
  const next = [...cart.slice(0, gone.at), gone, ...cart.slice(gone.at)].map(({ at, ...one }) => one);
  return keep(CART, clean(next));
}

export const keepWish = (ids) => keep(WISH, ids);

export function announce() {
  const pieces = countOf(cartOf());
  document.dispatchEvent(new CustomEvent('sf:count', { detail: { cart: pieces, wishlist: wishOf().length } }));
}
