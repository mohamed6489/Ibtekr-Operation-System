// a trial of SF-007's writer, to try the acceptance test on: not delivered
import './maker-ledger.js';
import { DbError, selectIn } from './db.js';
import { canonicalCategories } from './woo-core.js';
import { effectiveRates, loadTree } from './woo-write.js';
const L = globalThis.IBMakerLedger, num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const ok = ({ data, error }, table) => { if (error) throw new DbError(table, error); return data; };
export async function sharesOf(ctx, order) {
  const day = String(order?.day ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('maker-book: an order has no day');
  const lines = order.orders.flatMap((o) => o.lines.map((l) => ({ ...l, order: o.id, vendor: o.vendor }))), products = [...new Set(lines.map((l) => l.product).filter((x) => x != null))], vendors = [...new Set(order.orders.map((o) => o.vendor))];
  const set = (ok(await ctx.db.from('settings').select('data').eq('section', 'maker_book').maybeSingle(), 'settings') ?? {}).data; if (!set) return { error: 'settings' };
  const rates = await effectiveRates(ctx, vendors, day), tree = await loadTree(ctx), cats = ok(await ctx.db.from('woo_categories').select('id, name, parent_id, ar_id').range(0, 9999), 'woo_categories') ?? [];
  const site = (ok(await ctx.db.from('site_rates').select('since, rate, flat').lte('since', day).order('since', { ascending: false }).limit(1), 'site_rates') ?? [])[0];
  const own = new Map((await selectIn(ctx.db, 'product_commissions', 'product_id, rate, type, fee', 'product_id', products)).map((r) => [Number(r.product_id), r])), held = new Map((await selectIn(ctx.db, 'products', 'id, category_ids', 'id', products)).map((r) => [Number(r.id), r]));
  const mirror = new Map((await selectIn(ctx.db, 'sf_products', 'product_id, chosen_categories', 'product_id', products)).map((r) => [Number(r.product_id), r])), known = new Set(cats.map((c) => Number(c.id))), byAr = new Map(cats.filter((c) => c.ar_id != null).map((c) => [Number(c.ar_id), Number(c.id)])), en = (id) => (known.has(Number(id)) ? Number(id) : byAr.get(Number(id)) ?? Number(id));
  const makers = Object.fromEntries(vendors.map((v) => { const r = rates.get(v), all = { percent: num(r?.rate.rate), fee: num(r?.rate.flat) }; return [v, r?.rate.type === 'category_based' ? { by_category: { all, ...Object.fromEntries(canonicalCategories(r.rate, r.category_rates, tree).map((c) => [c.woo_category_id, { percent: c.rate, fee: c.flat }])) } } : all]; }));
  const given = { makers, site: site ? { percent: num(site.rate), fee: num(site.flat) } : null, categories: Object.fromEntries(cats.map((c) => [c.id, c.parent_id])), category_names: Object.fromEntries(cats.map((c) => [c.id, c.name])), shipping_to: set.shipping_to }, unknown = [];
  const orders = order.orders.map((o) => ({ id: o.id, vendor: o.vendor, parts: o.lines.flatMap((l) => {
    const c = own.get(Number(l.product)), line = { maker: o.vendor, price: l.price, qty: l.qty, discount: l.discount, discount_from: l.discount_from, shared: l.shared, shared_type: l.shared_type, chosen: (mirror.get(Number(l.product))?.chosen_categories ?? []).map(en), categories: (held.get(Number(l.product))?.category_ids ?? []).map(en), own: c && num(c.rate) !== null ? (c.type === 'flat' ? { fee: num(c.rate) } : { percent: num(c.rate), fee: num(c.fee) }) : null };
    if (L.rateOf(line, given).from === 'default') { unknown.push({ order: o.id, line: l.id, product: l.product, vendor: o.vendor }); return []; }
    const s = L.lineShare(line, given); return [{ part: String(l.id), total: s.total, ibtekr: s.ibtekr, maker: s.maker, rate: s.percent, flat: s.fee, from: s.from, category: L.categoryOf(line, given) }]; }) }));
  if (orders.length === 1) { const to = set.shipping_to === 'seller', ship = Number(order.shipping ?? 0), fee = Number(order.fee ?? 0); if (ship) orders[0].parts.push({ part: 'shipping', total: ship, ibtekr: to ? 0 : ship, maker: to ? ship : 0 }); if (fee) orders[0].parts.push({ part: 'fee', total: fee, ibtekr: fee, maker: 0 }); }
  return { main: order.main, day, cash: order.cash === true, orders: orders.filter((o) => o.parts.length), unknown };
}
export async function bookOrder(ctx, order) {
  const s = await sharesOf(ctx, order); if (s.error) return { ok: false, error: s.error, written: 0, kept: 0, unknown: [] };
  const { unknown, ...p } = s; if (!p.orders.length) return { ok: true, written: 0, kept: 0, unknown };
  const r = ok(await ctx.db.rpc('mk_order', { p }), 'mk_order'); return r?.error ? { ok: false, error: r.error, written: 0, kept: 0, unknown } : { ok: true, written: r.written, kept: r.kept, unknown };
}
