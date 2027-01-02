// A link from outside that fills the cart (SF-016, 16.11): `?add-to-cart=105` on any page adds one piece once, and the
// address is cleaned so a reload does not add it again. A product with choices is not added from a link: it opens its
// own page, because the shop cannot choose for the visitor.
const PARAM = 'add-to-cart';

/** The product a link asks for, or null when the address asks for none. */
export function wantedFrom(search) {
  const value = new URLSearchParams(search).get(PARAM);
  if (value == null) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** The same address without the word, so a reload is a plain visit. */
export function cleanedHref(href) {
  const url = new URL(href, 'http://shop.local');
  url.searchParams.delete(PARAM);
  return url.pathname + (url.search ? url.search : '') + url.hash;
}

/**
 * What to do with a link: `open` a product that has choices, `add` one that has none, or nothing at all. The answer is
 * decided once per page load, so a reload adds nothing.
 */
export function actionFor(wanted, product) {
  if (!wanted || !product || product.found === false) return { do: 'none' };
  if (product.choose) return { do: 'open', id: wanted };
  return { do: 'add', id: wanted, qty: 1 };
}
