// maker-book.js — SF-007 · v1 · the writer of the makers' book: from an order of the site, and the rates as the system
// keeps them, to what `mk_order` (0452) is told. Brief: brief-SF-007-v1.md §4.
//
// The rule is SF-001's and lives in one place: `IBMakerLedger` (rateOf · lineShare · categoryOf).
// Nothing here is a second calculation. What this file decides is which rate reaches that rule:
//   * the rate of the order's DAY — `effectiveRates(ctx, vendors, order.day)`, never today's (an order of
//     last month keeps the rate it was made with); the site's rate is the last `site_rates` row not after that day;
//   * by category, the number written on the category or the nearest parent's (spread down the tree here, once),
//     and never a figure left over from before the maker went back to one rate (`commission_type = 'fixed'`
//     says the categories say nothing);
//   * the line's own category: the first chosen one, else the product's by name, an Arabic one by its English twin;
//   * the product's own commission before the maker's, and a `flat` commission is an amount, not a percent.
// A line whose rate nobody knows (`from: 'default'`) is said in `unknown` and not written — never written as zero.
//
// Reads: one for the settings, two for the rates of the day, one for the site's rate, and four for the products of
// the whole order (its commission, its categories, its chosen ones, the category tree) — then one call to
// `mk_order`, whatever the number of lines. A read that fails throws: a rate that could not be read is not a
// rate that is not there.
import { effectiveRates } from './woo-write.js';
import { selectIn } from './db.js';
import './maker-ledger.js';

const ledger = globalThis.IBMakerLedger;
const written = (value) => value != null && value !== '';
const asNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const asList = (value) => (Array.isArray(value) ? value : []);
const byId = (rows) => new Map(asList(rows).map((row) => [String(row.id), row]));
const byProduct = (rows) => new Map(asList(rows).map((row) => [String(row.product_id), row]));

/** A read that did not answer: the caller hears it, and nothing is written on a rate that was never read. */
function failed(table, error) {
  const fault = new Error(`maker-book: ${table}: ${error?.message ?? 'did not answer'}`);
  fault.code = error?.code;
  return fault;
}

/** The shop's own settings for the book: every key, or none at all (nothing is written on half of them). */
async function settingsOf(ctx) {
  const answer = await ctx.db.from('settings').select('data').eq('section', 'maker_book').maybeSingle();
  if (answer.error) throw failed('settings', answer.error);
  const rules = answer.data?.data;
  if (!rules) return null;
  const keys = ['wait_days', 'least', 'due', 'cod_excluded', 'shipping_to'];
  if (keys.some((key) => rules[key] == null) || !Array.isArray(rules.due)) return null;
  return rules;
}

/** The site's own rate on a day: the last row not after it, or null when the shop has set none by then. */
async function siteRateOn(ctx, day) {
  const query = ctx.db.from('site_rates').select('since, rate, flat');
  const answer = await query.lte('since', day).order('since', { ascending: false }).limit(1);
  if (answer.error) throw failed('site_rates', answer.error);
  const row = answer.data?.[0];
  // a row with neither a percent nor a fee written is not a rate: nobody set one yet
  if (!row || (row.rate == null && row.flat == null)) return null;
  return { percent: row.rate == null ? null : asNumber(row.rate), fee: row.flat == null ? null : asNumber(row.flat) };
}

/** The categories of the shop once: their parents, their names, and the Arabic twin of each. */
async function categoriesOf(ctx) {
  const answer = await ctx.db.from('woo_categories').select('id, parent_id, name, ar_id').range(0, 9999);
  if (answer.error) throw failed('woo_categories', answer.error);
  const rows = asList(answer.data);
  const parents = {};
  const names = {};
  const twinOf = {};
  for (const row of rows) {
    if (row.parent_id != null) parents[row.id] = row.parent_id;
    if (row.name != null) names[row.id] = String(row.name);
    if (row.ar_id != null) twinOf[row.ar_id] = row.id;
  }
  return { rows, parents, names, twinOf };
}

/** A maker's rate as the ledger takes it: a percent and a fee, or one figure per category of the shop. */
function makerRate(entry) {
  if (!entry) return {};
  const rate = entry.rate ?? {};
  if (String(rate.type ?? 'fixed') !== 'category_based') return { percent: rate.rate, fee: rate.flat };
  const figure = {};
  for (const one of asList(entry.category_rates)) {
    if (one && one.woo_category_id != null) figure[one.woo_category_id] = { percent: one.rate, fee: one.flat };
  }
  return { percent: rate.rate, fee: rate.flat, figure };
}

/** The rate of one category: what is written on it, else the nearest parent's (a number on a main one). */
function spread(made, cats) {
  const figure = made.figure ?? {};
  if (!Object.keys(figure).length) return { percent: made.percent, fee: made.fee, by_category: {} };
  const by = {};
  for (const category of asList(cats.rows)) {
    let at = category.id;
    for (let guard = 0; at != null && guard < 64; guard += 1) {
      if (figure[at]) {
        by[category.id] = figure[at];
        break;
      }
      at = cats.parents[at] ?? null;
    }
  }
  return { percent: made.percent, fee: made.fee, by_category: by };
}

/** A product's own commission: `flat` is an amount, anything else a percent; a rate nobody wrote is no rate. */
function ownRate(row) {
  if (!row) return null;
  if (String(row.type ?? '') === 'flat') return row.rate == null ? null : { percent: 0, fee: asNumber(row.rate) };
  if (row.rate == null && row.fee == null) return null;
  return { percent: row.rate == null ? null : asNumber(row.rate), fee: row.fee == null ? null : asNumber(row.fee) };
}

/** Everything the order needs read, once: the rates of its day, the site's, and the products of all its lines. */
async function readsOf(ctx, order, day) {
  const orders = asList(order.orders);
  const vendors = [...new Set(orders.map((one) => one.vendor).filter(written))];
  const lines = orders.flatMap((one) => asList(one.lines));
  const ids = [...new Set(lines.map((line) => line.product).filter((id) => id != null))];
  const rates = await effectiveRates(ctx, vendors, day);
  const site = await siteRateOn(ctx, day);
  const commissions = await selectIn(ctx.db, 'product_commissions', 'product_id, rate, type, fee', 'product_id', ids);
  const products = await selectIn(ctx.db, 'products', 'id, category_ids', 'id', ids);
  const chosen = await selectIn(ctx.db, 'sf_products', 'product_id, chosen_categories', 'product_id', ids);
  const cats = await categoriesOf(ctx);
  return {
    rates,
    site,
    cats,
    products: byId(products),
    commissions: byProduct(commissions),
    chosen: byProduct(chosen),
  };
}

/** The rate of the one maker of this order, as the ledger takes it. */
function givenOf(vendor, data, settings) {
  return {
    makers: { [vendor]: spread(makerRate(data.rates.get(vendor)), data.cats) },
    site: data.site ?? undefined,
    categories: data.cats.parents,
    category_names: data.cats.names,
    shipping_to: settings.shipping_to,
  };
}

/** One line of an order as the ledger takes it: its price and discount, and the categories it takes its rate by. */
function lineOf(line, data) {
  const twin = (id) => (data.cats.twinOf[id] != null ? data.cats.twinOf[id] : id);
  const product = data.products.get(String(line.product));
  const chosen = data.chosen.get(String(line.product));
  return {
    id: line.id,
    product: line.product,
    price: line.price,
    qty: line.qty,
    discount: line.discount,
    discount_from: line.discount_from,
    shared: line.shared,
    shared_type: line.shared_type,
    categories: asList(product?.category_ids).map(twin),
    chosen: asList(chosen?.chosen_categories).map(twin),
    own: ownRate(data.commissions.get(String(line.product))),
  };
}

/** The parts of one maker's order: a part each for the lines whose rate is known, and the ones that are not. */
function partsOf(one, data, settings) {
  const given = givenOf(one.vendor, data, settings);
  const parts = [];
  const unknown = [];
  for (const line of asList(one.lines)) {
    const made = lineOf(line, data);
    const share = ledger.lineShare(made, given);
    if (share.from === 'default') {
      unknown.push({ order: one.id, line: line.id, product: line.product, vendor: one.vendor });
      continue;
    }
    const category = ledger.categoryOf(made, given);
    parts.push({
      part: String(line.id),
      total: share.total,
      ibtekr: share.ibtekr,
      maker: share.maker,
      rate: share.percent,
      flat: share.fee,
      from: share.from,
      category: category ?? null,
    });
  }
  return { parts, unknown };
}

/** The shipping and the fee of the order: on one maker's order only, and the settings say whose the shipping is. */
function extrasOf(order, parts, settings) {
  const ship = asNumber(order.shipping);
  const fee = asNumber(order.fee);
  const toMaker = settings.shipping_to === 'seller';
  if (ship) parts.push({ part: 'shipping', total: ship, ibtekr: toMaker ? 0 : ship, maker: toMaker ? ship : 0 });
  if (fee) parts.push({ part: 'fee', total: fee, ibtekr: fee, maker: 0 });
}

/**
 * What `mk_order` is told for an order of the site: `{ main, day, cash, orders, unknown }`, or `{ error: 'settings' }`.
 * order = { main, day, cash, shipping, fee, orders: [{ id, vendor, lines: [{ id, product, price, qty, discount,
 * discount_from, shared, shared_type }] }] }
 */
/** The parts of every maker of an order: one loop, whatever the order's rows were read from. */
function coreOf(order, data, settings) {
  const orders = [];
  const unknown = [];
  const alone = asList(order.orders).length === 1;
  for (const one of asList(order.orders)) {
    const { parts, unknown: missed } = partsOf(one, data, settings);
    unknown.push(...missed);
    if (!parts.length) continue;
    if (alone) extrasOf(order, parts, settings);
    orders.push({ id: one.id, vendor: one.vendor, parts });
  }
  return { main: order.main, day: String(order.day).slice(0, 10), cash: order.cash === true, orders, unknown };
}

/** The shares of an order as the site writes them: the settings, the reads, then the same core. */
export async function sharesOf(ctx, order) {
  if (!written(order?.day)) throw new Error('maker-book: an order with no day');
  const day = String(order.day).slice(0, 10);
  const settings = await settingsOf(ctx);
  if (!settings) return { error: 'settings' };
  const data = await readsOf(ctx, order, day);
  return coreOf(order, data, settings);
}

/** The same rows `readsOf` reads, in the shape the rules take, from one `shop_book_facts` answer. */
function dataOfFacts(facts) {
  const cats = facts.categories ?? {};
  const entries = Object.entries(facts.vendors ?? {});
  const products = Object.entries(facts.products ?? {});
  return {
    rates: new Map(entries.map(([id, one]) => [id, one])),
    site: facts.site ?? undefined,
    cats: {
      rows: Object.keys(cats.names ?? {}).map((id) => ({ id: Number(id) })),
      parents: cats.parents ?? {},
      names: cats.names ?? {},
      twinOf: cats.twin ?? {},
    },
    products: new Map(products.map(([id, one]) => [id, { id: Number(id), category_ids: one.category_ids }])),
    commissions: new Map(products.map(([id, one]) => [id, one.commission])),
    chosen: new Map(products.map(([id, one]) => [id, { chosen_categories: one.chosen }])),
  };
}

/**
 * The shares of an order from `shop_book_facts` alone: the customer's door cannot read the tables, so the rows come
 * from the one function and the equation stays here. `facts` is that function's answer; `order` is `sharesOf`'s.
 */
export function sharesFrom(facts, order) {
  if (!written(order?.day)) throw new Error('maker-book: an order with no day');
  const settings = facts?.settings;
  if (!settings) return { error: 'settings' };
  return coreOf(order, dataOfFacts(facts), settings);
}

/**
 * The order written into the book: `{ ok, written, kept, unknown, error? }`. One question for the whole order,
 * and nothing written when the shop has no settings, or when no line of it is known.
 */
export async function bookOrder(ctx, order) {
  const shares = await sharesOf(ctx, order);
  if (shares.error) return { ok: false, error: shares.error, written: 0, kept: 0, unknown: [] };
  const unknown = shares.unknown ?? [];
  if (!shares.orders.length) return { ok: true, written: 0, kept: 0, unknown };
  const asked = { main: shares.main, day: shares.day, cash: shares.cash, orders: shares.orders };
  const answer = await ctx.db.rpc('mk_order', { p: asked });
  if (answer.error) throw failed('mk_order', answer.error);
  if (answer.data?.error) return { ok: false, error: answer.data.error, written: 0, kept: 0, unknown };
  return { ok: true, written: asNumber(answer.data?.written), kept: asNumber(answer.data?.kept), unknown };
}
