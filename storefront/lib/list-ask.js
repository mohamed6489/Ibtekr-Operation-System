// SF-010 · the address of a list and the question `sf_list` is asked: one to the other, and back. Pure — no network,
// no DOM, no database — so the server and the browser both use this file and one address means one list
// (brief-SF-010-v1 §2, spec §3). The old site's names are kept exactly: filter_color, filter_brand, min_price,
// orderby, shop_view …
//   · a filter takes twelve values and a list five groups: more is cut in a fixed order, so a crawler cannot ask for
//     a million combinations (10.6)
//   · the price moves in fifties: the lowest down, the highest up, so 101 and 110 are one address (10.6)
//   · a filter's values are sorted and repeated once: the same filters in another order are one address (10.6)
const STEP = 50; // the price's step, in pounds
const MAX_VALUES = 12; // a filter takes twelve values
const MAX_GROUPS = 5; // a list takes five filters
const SORTS = { popularity: 'popular', date: 'new', price: 'cheap', 'price-desc': 'dear' }; // orderby → ask.sort
const VIEWS = ['grid', 'list'];
const str = (value) => (value == null ? '' : String(value)).trim();
const listOf = (value) => str(value).split(',').map((one) => one.trim()).filter(Boolean);
const uniq = (all) => [...new Set(all)];

/** A price as the step it falls in: down for the lowest, up for the highest. Nothing typed is no price. */
function step(value, dir) {
  const typed = str(value);
  const digits = typed.replace(/[^0-9.]/g, '');
  if (digits === '' || typed.includes('-')) return null;
  const number = Number(digits);
  if (!Number.isFinite(number)) return null;
  return dir === 'down' ? Math.floor(number / STEP) * STEP : Math.ceil(number / STEP) * STEP;
}

/** A filter's name → the taxonomy `sf_list` knows; `filter_product_brand` is the old sidebar's brand numbers. */
const taxOf = (name) => (/^filter_(.+)$/.exec(name) || [])[1] || null;

/** The order asked: popularity is the default, and so is anything unknown. */
function sortOf(params) {
  const asked = SORTS[str(params.get('orderby')).toLowerCase()];
  return asked && asked !== 'popular' ? asked : null;
}

/** The price asked, in steps: 101 and 110 are one address. */
function priceOf(params) {
  const min = step(params.get('min_price'), 'down');
  const max = step(params.get('max_price'), 'up');
  return { min: min === null ? null : String(min), max: max === null ? null : String(max) };
}

/** One group of a filter: its values, sorted, twelve at most. */
function groupOf(tax, values, opts) {
  let vals = uniq(values.map((one) => one.toLowerCase()));
  if (tax === 'product_brand') vals = vals.map((id) => str((opts.brandSlug || {})[id])).filter(Boolean);
  const cut = vals.length > MAX_VALUES;
  if (cut) vals = vals.sort().slice(0, MAX_VALUES);
  return { tax, vals: vals.sort(), cut };
}

/** Every filter of the address at once: five groups, twelve values each, and what was cut. */
function termsOf(params, opts) {
  const groups = new Map();
  for (const [name, value] of params.entries()) {
    const tax = taxOf(name);
    if (!tax) continue;
    groups.set(tax, (groups.get(tax) || []).concat(listOf(value)));
  }
  const names = [...groups.keys()].sort();
  const terms = {};
  const cut = [];
  for (const tax of names.slice(0, MAX_GROUPS)) {
    const group = groupOf(tax, groups.get(tax), opts);
    if (group.cut) cut.push(tax);
    if (group.vals.length) terms[tax] = group.vals;
  }
  cut.push(...names.slice(MAX_GROUPS));
  return { terms, cut };
}

/** The filters of the address: the terms, and the price in steps. Nothing asked is no filters at all. */
function filtersOf(params, opts) {
  const filters = { terms: termsOf(params, opts).terms };
  const price = priceOf(params);
  if (price.min !== null) filters.min = price.min;
  if (price.max !== null) filters.max = price.max;
  if (!Object.keys(filters.terms).length) delete filters.terms;
  if (!filters.terms && filters.min == null && filters.max == null) return null;
  return filters;
}

/** The view asked, when it is one the page draws; anything else is the default. */
function viewOf(params) {
  const asked = str(params.get('shop_view')).toLowerCase();
  return VIEWS.includes(asked) ? asked : null;
}

/**
 * An address's query → the question. `opts.brandSlug` maps a brand number to its slug (from the `sf_links` brand
 * rows); without it the number is left out rather than guessed.
 */
function askOf(search, opts = {}) {
  const params = new URLSearchParams(str(search).replace(/^\?/, ''));
  const ask = {};
  const sort = sortOf(params);
  const filters = filtersOf(params, opts);
  if (sort) ask.sort = sort;
  if (filters) ask.filters = filters;
  const addTo = str(params.get('add-to-cart'));
  return {
    ask,
    view: viewOf(params),
    add: /^[0-9]{1,18}$/.test(addTo) ? Number(addTo) : null,
    cut: termsOf(params, opts).cut,
  };
}

/** The page number of an address that ends in /page/<n>/, or 1. */
function pageOf(path) {
  const found = /\/page\/([0-9]+)\/?$/.exec(str(path));
  return found ? Math.max(1, Number(found[1])) : 1;
}

/** The address without its page: the list itself. */
const bareOf = (path) => str(path).replace(/\/page\/[0-9]+\/?$/, '/').replace(/\/{2,}/g, '/');

/** The address of page n of a list: page one is the list itself. */
const pagePath = (path, n) => (Number(n) > 1 ? `${bareOf(path)}page/${Number(n)}/` : bareOf(path));

/** The filters as the page's own names, in one order: the price first, then each filter by its name. */
function termsQuery(filters) {
  const parts = [];
  const push = (name, value) => parts.push(`${name}=${encodeURIComponent(value)}`);
  if (filters.min != null) push('min_price', String(step(filters.min, 'down')));
  if (filters.max != null) push('max_price', String(step(filters.max, 'up')));
  const terms = filters.terms || {};
  for (const tax of Object.keys(terms).sort()) {
    const values = (terms[tax] || []).map((one) => str(one).toLowerCase()).filter(Boolean);
    const vals = uniq(values).sort().slice(0, MAX_VALUES);
    if (vals.length) push(`filter_${tax}`, vals.join(','));
  }
  return parts;
}

/** The question → its query, written in one order, so two questions that are one question give one address. */
function queryOf(ask = {}, view = null) {
  const filters = ask.filters || {};
  const sort = Object.values(SORTS).includes(ask.sort) ? ask.sort : 'popular';
  const parts = [];
  if (sort !== 'popular') parts.push(`orderby=${Object.keys(SORTS).find((one) => SORTS[one] === sort)}`);
  parts.push(...termsQuery(filters));
  if (view && VIEWS.includes(view)) parts.push(`shop_view=${encodeURIComponent(view)}`);
  return parts.join('&');
}

/** A list's address and question → the address a visitor and a crawler both see. */
function hrefOf(path, ask = {}, view = null) {
  const query = queryOf(ask, view);
  return query ? `${bareOf(path)}?${query}` : bareOf(path);
}

/**
 * An address with the parts of it that belong to another screen and must survive every link on it: a search's word,
 * for one. Nothing to keep is the address itself.
 */
function withKeep(address, keep) {
  const extra = str(keep);
  if (!extra) return address;
  return address.includes('?') ? `${address}&${extra}` : `${address}?${extra}`;
}

export { askOf, bareOf, hrefOf, MAX_GROUPS, MAX_VALUES, pageOf, pagePath, queryOf, STEP, withKeep };
