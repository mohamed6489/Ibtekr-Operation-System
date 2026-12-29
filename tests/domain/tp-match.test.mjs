// The matching of a shop's products to ours (T2, 28 Dec): the rule is IBThirdPartyRules.matchOf / bestMatch, and tp-match.js only plans a
// pull. What this holds: SKU first, then the barcode, and a name alone is «محتاجة مراجعة» — never a match; a row nothing agrees with is
// «unmatched»; and what the pull writes keeps the shop's own sku and name and our product id.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planMatch, matchRow, shopRow, writeOf, candidatesOf, recordsOf, indexOf, matchIndexed } from '../../supabase/functions/_shared/tp-match.js';

const OURS = [
  { id: 9001, sku: 'IBT-100', barcode: '6221000000011', name: 'كيس مخمل' },
  { id: 9002, sku: 'IBT-200', barcode: null, name: 'ستارة كتان' },
  { id: 9003, sku: 'IBT-300', barcode: null, name: 'مكرمية حائط' },
];

test('a SKU that agrees is a match — the strongest thing there is', () => {
  const m = matchRow({ sku: 'IBT-100', name: 'أي اسم تاني' }, OURS);
  assert.equal(m.product.id, 9001); assert.equal(m.method, 'sku'); assert.equal(m.state, 'matched');
});

test('no SKU, the barcode agrees: a match — and it beats a name that agrees too', () => {
  const m = matchRow({ sku: 'AMZ-1', barcode: '6221000000011', name: 'كيس مخمل' }, OURS);
  assert.equal(m.product.id, 9001); assert.equal(m.method, 'barcode'); assert.equal(m.state, 'matched');
});

test('a name alone is «محتاجة مراجعة» — never a match (the shop\'s folded name, hamza and ta marbuta the same)', () => {
  const m = matchRow({ sku: 'JUM-9', name: 'ستاره كتان' }, OURS);
  assert.equal(m.product.id, 9002); assert.equal(m.method, 'name'); assert.equal(m.state, 'review');
});

test('nothing agrees: unmatched, and no product is invented', () => {
  assert.equal(matchRow({ sku: 'JUM-0', name: 'حاجة مالهاش علاقة' }, OURS), null);
  const p = planMatch([{ sku: 'JUM-0', name: 'حاجة مالهاش علاقة' }], OURS)[0];
  assert.equal(p.product, null); assert.equal(p.state, 'unmatched'); assert.equal(p.method, 'none');
});

test('jumia\'s own field names are read: SellerSku · Ean · Name', () => {
  const r = shopRow({ SellerSku: 'IBT-300', Ean: null, Name: 'مكرمية حائط' });
  assert.deepEqual([r.sku, r.name], ['IBT-300', 'مكرمية حائط']);
  assert.equal(matchRow({ SellerSku: 'IBT-300', Name: 'مكرمية حائط' }, OURS).product.id, 9003);
});

test('the plan keeps the shop\'s order, one line per row', () => {
  const rows = [{ SellerSku: 'IBT-100', Name: 'كيس' }, { SellerSku: 'X', Name: 'ستارة كتان' }, { SellerSku: 'Y', Name: 'لا شيء' }];
  const plan = planMatch(rows, OURS);
  assert.equal(plan.length, 3);
  assert.deepEqual(plan.map((x) => x.state), ['matched', 'review', 'unmatched']);
  assert.deepEqual(plan.map((x) => (x.product ? x.product.id : null)), [9001, 9002, null]);
});

test('what the pull writes: the shop\'s own sku and name, our product, and how it matched', () => {
  const w = writeOf(planMatch([{ SellerSku: 'IBT-100', Name: 'كيس مخمل على جوميا' }], OURS)[0]);
  assert.deepEqual(w, { channel_sku: 'IBT-100', channel_name: 'كيس مخمل على جوميا', product_id: 9001, variation_id: null,
    channel_ref: null, channel_image: null, method: 'sku', state: 'matched' });
  const none = writeOf(planMatch([{ SellerSku: 'Z', Name: 'مالوش' }], OURS)[0]);
  assert.equal(none.product_id, null); assert.equal(none.state, 'unmatched');
});

test('a variation’s SKU is that variation: the row says which one, and never counts as the parent product', () => {
  const stock = [{ sku: 'IBT-100-RED', product_id: 9001, variation_id: 771 }, { sku: 'IBT-100', product_id: 9001, variation_id: null }];
  const cands = candidatesOf(OURS, stock);
  const m = matchRow({ sku: 'IBT-100-RED', name: 'أي اسم' }, cands);
  assert.equal(m.product.id, 9001);
  assert.equal(m.method, 'sku');
  const w = writeOf({ row: { SellerSku: 'IBT-100-RED', Name: 'كيس على جوميا' }, product: m.product, method: m.method, state: m.state });
  assert.deepEqual([w.product_id, w.variation_id], [9001, '771']);
});

test('what the pull keeps for the «قارن» popup: the shop’s own row id and image', () => {
  const w = writeOf({ row: { sku: 'IBT-100', name: 'كيس', ref: 'v-9', image: 'https://jumia/img.jpg' }, product: { id: 9001 }, method: 'sku', state: 'matched' });
  assert.deepEqual([w.channel_ref, w.channel_image], ['v-9', 'https://jumia/img.jpg']);
});

// review T2-v1: the register's own rows, and an image the page can show
test('the candidates are the register: the English copy of a twin pair, never the Arabic one, the trash or a variation row of the mirror', () => {
  const rows = [
    { id: 10, sku: 'S-1', lang: 'ar', translation_ids: { en: 11 } }, { id: 11, sku: 'S-1', lang: 'en', translation_ids: { ar: 10 } },
    { id: 12, sku: 'S-2', lang: 'ar', translation_ids: { en: 99 } },                  // Arabic only: its English is not in the mirror — a record
    { id: 13, sku: 'S-3', status: 'trash' }, { id: 14, sku: 'S-4', trashed_at: '2026-12-01T00:00:00Z' }, { id: 15, sku: 'S-5', type: 'variation' },
    { id: 16, sku: 'S-6' },                                                            // no language at all (85 such on 28 Dec) — a record
  ];
  assert.deepEqual(recordsOf(rows).map((p) => p.id), [11, 12, 16]);
  assert.deepEqual(candidatesOf(rows, []).map((c) => c.id), [11, 12, 16]);
  assert.equal(matchRow({ sku: 'S-1' }, candidatesOf(rows, [])).product.id, 11);
});

test('the image the «قارن» popup shows is an https link or nothing', () => {
  const of = (image) => writeOf({ row: { sku: 'X', name: 'x', ref: 'v-1', image }, product: null, method: 'none', state: 'unmatched' }).channel_image;
  assert.equal(of('https://jumia/1.jpg'), 'https://jumia/1.jpg');
  assert.equal(of('http://jumia/1.jpg'), null);
  assert.equal(of('javascript:alert(1)'), null);
  assert.equal(of(null), null);
});

test('the index answers the same as walking the list — its keys are the rule\'s own', () => {
  const cands = candidatesOf(OURS, [{ sku: 'IBT-100-RED', product_id: 9001, variation_id: 771 }]);
  const ix = indexOf(cands);
  const bySku = matchIndexed({ sku: 'IBT-100', name: 'أي اسم' }, ix);
  assert.deepEqual([bySku.product.id, bySku.method], [9001, 'sku']);
  const byVar = matchIndexed({ sku: 'IBT-100-RED', name: 'x' }, ix);
  assert.deepEqual([byVar.product.id, byVar.product.variation_id], [9001, '771']);
  // a name with a diacritic, a SKU in another case with a space instead of the dash: the index knows them because the rule does
  // (review T2-v2 H6 — before this the index said «nothing» and every unmatched row walked the whole list again)
  const rows = [{ sku: 'NOPE', name: 'كيس مَخمل' }, { sku: 'ibt 100', name: 'x' }, { sku: 'IBT_300', name: 'x' }];
  const plan = planMatch(rows, cands, ix);
  assert.deepEqual(plan.map((l) => l.state), ['review', 'matched', 'matched']);
  assert.deepEqual(plan.map((l) => l.product && l.product.id), [9001, 9001, 9003]);
  // and the index and the list agree on every row — the same rule, one answer
  const walk = planMatch(rows, cands);
  assert.deepEqual(plan.map((l) => [l.method, l.state, l.product && l.product.id]), walk.map((l) => [l.method, l.state, l.product && l.product.id]));
});

test('a row the index does not know is «مش لاقيينه» — the pull does not walk the list again (review T2-v2 H6)', () => {
  const cands = candidatesOf(OURS, []);
  const ix = indexOf(cands);
  const plan = planMatch([{ sku: 'NOT-OURS-1', barcode: '000', name: 'اسم مالهوش' }], cands, ix);
  assert.deepEqual([plan[0].method, plan[0].state, plan[0].product], ['none', 'unmatched', null]);
});

test('a variation that is trashed, Arabic, or whose parent is not ours is never a candidate (review T2-v2 H5)', () => {
  const products = [
    { id: 9001, sku: 'IBT-100', name: 'كيس مخمل', status: 'publish', lang: 'en' },
    { id: 9101, sku: 'IBT-100', name: 'كيس مخمل', status: 'publish', lang: 'ar', translation_ids: { en: 9001, ar: 9101 } },
  ];
  const stock = [
    { sku: 'IBT-100-RED', product_id: 9001, variation_id: 771 },
    { sku: 'IBT-100-BLUE', product_id: 9001, variation_id: 772 },
    { sku: 'IBT-100-GONE', product_id: 9001, variation_id: 773 },
    { sku: 'IBT-100-AR', product_id: 9101, variation_id: 774 },
    { sku: 'IBT-999-ORPHAN', product_id: 999999, variation_id: 775 },
  ];
  const cands = candidatesOf(products, stock);
  const skus = cands.map((c) => c.sku);
  assert.equal(skus.includes('IBT-999-ORPHAN'), false); // a variation whose parent is not a record of ours
  // the Arabic copy is not a record, so its variation is nobody's candidate either
  assert.equal(cands.some((c) => String(c.variation_id) === '774'), false);
  // the pull's own read drops the trashed ones before they get here (index.ts), and here the two real ones are candidates
  assert.deepEqual(cands.filter((c) => c.variation_id).map((c) => [String(c.variation_id), c.id]), [['771', 9001], ['772', 9001], ['773', 9001]]);
  // a variation of the English copy never loses its parent's SKU to the Arabic row's
  const ix = indexOf(cands);
  const m = matchIndexed({ sku: 'IBT-100-RED', name: 'x' }, ix);
  assert.deepEqual([m.product.id, String(m.product.variation_id)], [9001, '771']);
});
