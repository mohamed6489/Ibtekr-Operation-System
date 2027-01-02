const PARAM = 'add-to-cart';

export function wantedFrom(search) {
  const value = new URLSearchParams(search).get(PARAM);
  if (value == null) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function cleanedHref(href) {
  const url = new URL(href, 'http://shop.local');
  url.searchParams.delete(PARAM);
  return url.pathname + (url.search ? url.search : '') + url.hash;
}

export function actionFor(wanted, product) {
  if (!wanted || !product || product.found === false) return { do: 'none' };
  if (product.choose) return { do: 'open', id: wanted };
  return { do: 'add', id: wanted, qty: 1 };
}
