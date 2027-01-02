const STEP = 50; // the price's step, in pounds
const MAX_VALUES = 12; // a filter takes twelve values
const MAX_GROUPS = 5; // a list takes five filters
const SORTS = { popularity: 'popular', date: 'new', price: 'cheap', 'price-desc': 'dear' }; // orderby → ask.sort
const VIEWS = ['grid', 'list'];
const str = (value) => (value == null ? '' : String(value)).trim();
const listOf = (value) => str(value).split(',').map((one) => one.trim()).filter(Boolean);
const uniq = (all) => [...new Set(all)];

function step(value, dir) {
  const typed = str(value);
  const digits = typed.replace(/[^0-9.]/g, '');
  if (digits === '' || typed.includes('-')) return null;
  const number = Number(digits);
  if (!Number.isFinite(number)) return null;
  return dir === 'down' ? Math.floor(number / STEP) * STEP : Math.ceil(number / STEP) * STEP;
}

const taxOf = (name) => (/^filter_(.+)$/.exec(name) || [])[1] || null;

function sortOf(params) {
  const asked = SORTS[str(params.get('orderby')).toLowerCase()];
  return asked && asked !== 'popular' ? asked : null;
}

function priceOf(params) {
  const min = step(params.get('min_price'), 'down');
  const max = step(params.get('max_price'), 'up');
  return { min: min === null ? null : String(min), max: max === null ? null : String(max) };
}

function groupOf(tax, values, opts) {
  let vals = uniq(values.map((one) => one.toLowerCase()));
  if (tax === 'product_brand') vals = vals.map((id) => str((opts.brandSlug || {})[id])).filter(Boolean);
  const cut = vals.length > MAX_VALUES;
  if (cut) vals = vals.sort().slice(0, MAX_VALUES);
  return { tax, vals: vals.sort(), cut };
}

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

function filtersOf(params, opts) {
  const filters = { terms: termsOf(params, opts).terms };
  const price = priceOf(params);
  if (price.min !== null) filters.min = price.min;
  if (price.max !== null) filters.max = price.max;
  if (!Object.keys(filters.terms).length) delete filters.terms;
  if (!filters.terms && filters.min == null && filters.max == null) return null;
  return filters;
}

function viewOf(params) {
  const asked = str(params.get('shop_view')).toLowerCase();
  return VIEWS.includes(asked) ? asked : null;
}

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

function pageOf(path) {
  const found = /\/page\/([0-9]+)\/?$/.exec(str(path));
  return found ? Math.max(1, Number(found[1])) : 1;
}

const bareOf = (path) => str(path).replace(/\/page\/[0-9]+\/?$/, '/').replace(/\/{2,}/g, '/');

const pagePath = (path, n) => (Number(n) > 1 ? `${bareOf(path)}page/${Number(n)}/` : bareOf(path));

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

function queryOf(ask = {}, view = null) {
  const filters = ask.filters || {};
  const sort = Object.values(SORTS).includes(ask.sort) ? ask.sort : 'popular';
  const parts = [];
  if (sort !== 'popular') parts.push(`orderby=${Object.keys(SORTS).find((one) => SORTS[one] === sort)}`);
  parts.push(...termsQuery(filters));
  if (view && VIEWS.includes(view)) parts.push(`shop_view=${encodeURIComponent(view)}`);
  return parts.join('&');
}

function hrefOf(path, ask = {}, view = null) {
  const query = queryOf(ask, view);
  return query ? `${bareOf(path)}?${query}` : bareOf(path);
}

function withKeep(address, keep) {
  const extra = str(keep);
  if (!extra) return address;
  return address.includes('?') ? `${address}&${extra}` : `${address}?${extra}`;
}

export { askOf, bareOf, hrefOf, MAX_GROUPS, MAX_VALUES, pageOf, pagePath, queryOf, STEP, withKeep };
