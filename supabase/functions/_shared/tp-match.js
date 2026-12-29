// «الطرف التالت» — the matching of a shop's products to ours (T2, 28 Dec: docs/superpowers/plans/2026-12-28-third-party.md §T2). The rule
// itself is IBThirdPartyRules.matchOf / bestMatch (the same file the page runs): SKU first, then the barcode, and a name alone is never a
// match — it is «محتاجة مراجعة», the admin confirms it. This file only plans a pull: it takes the rows the shop returned and our
// products, and says what to write for each row — nothing here talks to a shop, and nothing is written.
//   planMatch(rows, products) → [{ row, product, method, state }]  — one line per shop row, in the shop's order
//   matchRow(row, products)    → { product, method, state } | null  — the best of ours for one row (null = nothing agrees)
// the rules file is the page's own copy: an IIFE that hands its one object to globalThis (the page loads it as a script). Importing it
// runs it, and the object is then read off globalThis — never a second copy of the rule
import './thirdparty-rules.js';
const RULES = globalThis.IBThirdPartyRules;

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const rowsOf = (v) => (Array.isArray(v) ? v.filter((r) => r && typeof r === 'object') : []);
const productsOf = (v) => (Array.isArray(v) ? v.filter((p) => p && p.id != null) : []);
// a row the shop returned, read as the rules read it: its own sku, barcode and name (jumia's SellerSku / Name / ShopSku)
export function shopRow(r) {
  const x = obj(r);
  return { sku: x.sku ?? x.SellerSku ?? x.sellerSku ?? null, barcode: x.barcode ?? x.Ean ?? x.ean ?? null, name: x.name ?? x.Name ?? x.name ?? null, ref: x };
}
export function matchRow(row, products) {
  const best = RULES.bestMatch(shopRow(row), productsOf(products));
  return best ? { product: best.product, method: best.method, state: best.state } : null;
}
/**
 * The same candidates, indexed once: a Map by the SKU, the barcode and the name, so a page of a thousand rows does not walk four thousand
 * products a row (review T2-v1, item 6). The keys are only a way in — the rules decide (matchOf), and a row the index does not know falls
 * back to the whole list, so a name the index cannot fold is still found.
 */
// the index's keys are the rule's own (review T2-v2 H6): a SKU is compared after `matchKey` (space, dash and underscore are one), a name
// after `matchName` (the Arabic letters fold). An index built on another key answered «nothing» for a SKU the rule would have matched.
const keyOf = (v) => RULES.matchKey(v);
export function indexOf(candidates) {
  const list = Array.isArray(candidates) ? candidates : [];
  const bySku = new Map(), byBarcode = new Map(), byName = new Map();
  for (const c of list) {
    if (!c || c.id == null) continue;
    const s = keyOf(c.sku), b = keyOf(c.barcode), n = RULES.matchName(c.name);
    if (s && !bySku.has(s)) bySku.set(s, c);
    if (b && !byBarcode.has(b)) byBarcode.set(b, c);
    if (n && !byName.has(n)) byName.set(n, c);
  }
  return { list, bySku, byBarcode, byName };
}
/** One shop row against the index: the SKU, else the barcode, else the name — and null when the index has nothing to say. */
export function matchIndexed(row, index) {
  const r = shopRow(row);
  const one = (c) => { if (!c) return null; const m = RULES.matchOf(r, c); return m.method === 'none' ? null : { product: c, method: m.method, state: m.state }; };
  return one(index.bySku.get(keyOf(r.sku))) || one(index.byBarcode.get(keyOf(r.barcode))) || one(index.byName.get(RULES.matchName(r.name)));
}
export function planMatch(rows, products, index) {
  const ps = productsOf(products);
  return rowsOf(rows).map((r) => {
    // an index built on the rule's own keys answers what the rule answers — a row it does not know is «مش لاقيينه», not a reason to
    // walk the whole list again (review T2-v2 H6: every unmatched row of Jumia walked 4,000 products)
    const m = index ? matchIndexed(r, index) : matchRow(r, ps);
    return { row: r, product: m ? m.product : null, method: m ? m.method : 'none', state: m ? m.state : 'unmatched' };
  });
}
/**
 * The products a shop row may be matched to: the register's own rows — not in the trash, not a variation row of the mirror (a variation
 * is its product's), and the Arabic copy only when its English one is not in the mirror. The two copies carry one SKU (WPML's — 3,879
 * SKUs sat on two rows on 28 Dec), so without this a row matched whichever copy came first; the record is the English, IBProducts'
 * isRecord rule (review T2-v1). products = [{ id, sku, name, image_url, lang, translation_ids, type, status, trashed_at }]
 */
export function recordsOf(products) {
  const list = productsOf(products);
  const ids = new Set(list.map((p) => String(p.id)));
  const enOf = (p) => { const t = p.translation_ids && typeof p.translation_ids === 'object' ? Number(p.translation_ids.en) : NaN; return Number.isInteger(t) && t !== Number(p.id) ? t : null; };
  return list.filter((p) => p.status !== 'trash' && !p.trashed_at && p.type !== 'variation' && (p.lang !== 'ar' || !enOf(p) || !ids.has(String(enOf(p)))));
}
/**
 * The candidates the pull matches against: every product of ours, and — for a product that has variations — every variation SKU as a
 * candidate of its own ({ id: the product's id, sku: the variation's, variation_id }). A variation SKU is that variation, never the parent
 * product (CLAUDE.md, and §2.6 of the brief): the row the pull writes says which variation it is.
 *   products = [{ id, sku, name, image_url }] · stock = [{ sku, product_id, variation_id }] (product_stock)
 */
export function candidatesOf(products, stock) {
  const out = recordsOf(products).map((p) => ({ id: p.id, sku: p.sku ?? null, name: p.name ?? null, image_url: p.image_url ?? null, variation_id: null }));
  const byId = new Map(out.map((c) => [String(c.id), c]));
  for (const s of Array.isArray(stock) ? stock : []) {
    const r = obj(s);
    if (r.sku == null || r.variation_id == null || r.product_id == null) continue;
    const parent = byId.get(String(r.product_id));
    if (!parent) continue; // a variation whose parent is not a record of ours is nobody's candidate (review T2-v2 H5)
    out.push({ id: Number(r.product_id), sku: String(r.sku), name: parent ? parent.name : null, image_url: parent ? parent.image_url : null,
      variation_id: r.variation_id == null ? null : String(r.variation_id) });
  }
  return out;
}
// what the pull writes for a matched row: the shop's own sku and name, our product (and the variation, when the SKU was a variation's),
// how it was matched — the state the page shows — and the shop's own row and image for the «قارن» popup
export function writeOf(line) {
  const l = obj(line); const r = shopRow(l.row || {});
  const p = obj(l.product);
  return { channel_sku: r.sku == null ? null : String(r.sku).slice(0, 80), channel_name: r.name == null ? null : String(r.name).slice(0, 300),
    product_id: p.id == null ? null : Number(p.id), variation_id: p.variation_id == null ? null : String(p.variation_id).slice(0, 80),
    channel_ref: r.ref && r.ref.ref != null ? String(r.ref.ref).slice(0, 80) : null,
    channel_image: r.ref && /^https:\/\//i.test(String(r.ref.image || '')) ? String(r.ref.image).slice(0, 500) : null, // https or nothing: the page shows it
    method: l.method || 'none', state: l.state || 'unmatched' };
}
