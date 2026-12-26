// One name on many products (app/js/pages/product-find.js — docs/superpowers/plans/2026-12-23-same-name-products.md, Safwat 22 Dec): the
// sizes and the colours however the site wrote them, the products a member means by a name or by every word of what he typed, and what
// narrows them — the page's step and its confirmations read them from here.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const F = loadUmd(new URL('../../app/js/pages/product-find.js', import.meta.url));
const J = (x) => JSON.parse(JSON.stringify(x));
const see = (s) => String(s).replace(/[\u2066\u2068]/g, '[').replace(/\u2069/g, ']'); // the invisible isolates, seen

test('sizeOf: the site\'s ways of writing a size are one look — the numbers with ×, the unit once, the letters of a height kept', () => {
  const t = (v) => see(F.sizeOf(v).t);
  assert.deepEqual(['20*10 cm', '220*100 Cm', '55cm*50cm*80cm', '100 cm × 100 cm', '\u200e100 * 44 cm', '15*10 سم', '15* 15 cm', '45×15 cm', '٥٠×٥٠ سم'].map(t),
    ['[20×10] سم', '[220×100] سم', '[55×50×80] سم', '[100×100] سم', '[100×44] سم', '[15×10] سم', '[15×15] سم', '[45×15] سم', '[50×50] سم']);
  assert.deepEqual(['H 13 × W 33 × D 33 cm', 'D20 x H50 cm', 'H 120 × Ø 40 cm', 'Diameter 25 cm', '31xH44 cm'].map(t), ['[H13×W33×D33] سم', '[D20×H50] سم', '[H120×Ø40] سم', '[Ø25] سم', '[31×H44] سم']);
  assert.deepEqual(['12 in', '1.83*2.14 in', '50cm', '100*214', '45-60 Cm', '30*30 / 35*35 cm'].map(t), ['[12] بوصة', '[1.83×2.14] بوصة', '[50] سم', '[100×214]', '[45-60] سم', '[30×30 / 35×35] سم']);
  assert.deepEqual(['XL', '2XL', 'كبير', '20 cm set', '23 * 30 B08FSPJ15F'].map(t), ['[XL]', '[2XL]', '[كبير]', '[20 cm set]', '[23 * 30 B08FSPJ15F]']); // not a measure: as the site wrote it
  assert.equal(F.sizeOf('60*90 cm').k, F.sizeOf('60 × 90 سم').k); assert.notEqual(F.sizeOf('12 in').k, F.sizeOf('12 cm').k); assert.equal(F.sizeOf(' '), null);
});

test('dimsIn: every size said in a text, whatever stands between its numbers', () => {
  assert.deepEqual(J(['ستارة 200x100 بيج', '60*90', '٦٠ × ٩٠ سم', '60 في 90', 'Set 30*30 / 35*35', '55cm*50cm*80cm', 'IBT1001', 'كرسي'].map(F.dimsIn)), [[[200, 100]], [[60, 90]], [[60, 90]], [[60, 90]], [[30, 30], [35, 35]], [[55, 50, 80]], [], []]);
});

// the register's records (IBProducts.list()) — one name on eight products of two makers, and a few others
const NAME = 'Handmade Macrame Wall Hanging'; const AR = 'معلقة حائط مكرمية';
const rec = (id, o) => Object.assign({ id, nameEn: NAME, nameAr: AR, sku: 'IBTMA' + (1000 + id), img: '', type: 'Simple', wooStatus: 'publish', status: 'منشور', sale: 500, price: 500, vendorId: 'v1', vendor: 'Art Craft', attrs: {}, attrsOwn: {} }, o);
const look = (size, ar, en) => ({ attrs: { ...(size ? { size: [size] } : {}), ...(ar || en ? { colors: [ar || en] } : {}) }, attrsOwn: en ? { colors: [en] } : {} });
const REG = [rec(1, { ...look('60*90 سم', 'بيج', 'Beige'), sale: 850 }), rec(2, { ...look('100 * 200 سم', 'بيج', 'Beige'), sale: 2250 }), rec(3, { ...look('60 × 90 cm', '', 'Beige'), sale: 940 }), // no Arabic translation: «Beige» alone
  rec(4, { ...look('45*70 سم', 'خشب طبيعى', 'Natural Wood'), vendorId: 'v2', vendor: 'Antikiano' }), rec(5, { ...look('45cm*70cm', 'خشب طبيعى', 'Natural Wood'), vendorId: 'v2', vendor: 'Antikiano' }), rec(6, { ...look('45*70 سم', 'خشبي طبيعى', 'Natural Wood'), vendorId: 'v2', vendor: 'Antikiano', wooStatus: 'draft', status: 'مسودة' }),
  rec(7, { ...look('', 'ابيض', 'White'), sale: null, price: 700 }), rec(8, { ...look('60*90 سم', 'ابيض', 'White'), type: 'Variable', sale: 300 }),
  rec(20, { nameEn: 'Boho Cushion 40x40', nameAr: 'مخدة بوهو', sku: 'IBTCU4040', ...look('', 'ابيض', 'White') }), rec(21, { nameEn: 'Macrame Curtain', nameAr: 'ستارة', sku: 'IBTCT21', ...look('200*100 سم', 'اسود', 'Black') }),
  rec(30, { nameEn: 'Macrame Curtain - 100*150 Cm', type: 'variation', sku: 'IBTCT21-100' })];
const ix = F.index(REG); const ids = (L) => L.map((p) => p.id);

test('find: the words as said in the name (either language) or the SKU first — every match, not the first eight; a variation\'s row is no product', () => {
  assert.deepEqual(ids(F.find(ix, 'macrame wall')).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]); assert.equal(F.find(ix, 'macrame wall').by, 'phrase');
  assert.deepEqual(ids(F.find(ix, 'معلقه حائط')).length, 8); assert.deepEqual(ids(F.find(ix, 'ibtcu40')), [20]);
  assert.deepEqual(ids(F.find(ix, 'curtain')), [21]); assert.equal(F.bySku(ix, 'IBTCT21-100'), null); assert.equal(F.bySku(ix, ' ibtct21 ').id, 21);
  assert.deepEqual(J([F.find(ix, ''), F.find(ix, ' . '), F.find(ix, 'مش موجود')]), [[], [], []]); assert.equal(F.find(ix, 'مش موجود').by, '');
});
test('find: when no name holds them as said, every word anywhere — the size in any order and sign, the colour as it is spoken, the maker, the SKU', () => {
  assert.deepEqual(ids(F.find(ix, 'macrame 90x60 بيج')).sort(), [1, 3]); assert.equal(F.find(ix, 'macrame 90x60 بيج').by, 'words'); // «Beige» without its Arabic is «بيج» too
  assert.deepEqual(ids(F.find(ix, 'مكرميه مقاس ٦٠*٩٠ لون بيضا')), [8]); assert.deepEqual(ids(F.find(ix, 'wall hanging beige 100*200')), [2]);
  assert.deepEqual(ids(F.find(ix, 'macrame antikiano 45*70')).sort(), [4, 5, 6]); assert.deepEqual(ids(F.find(ix, 'cushion 40*40')), [20]); // the size in its own name
  assert.deepEqual(ids(F.find(ix, 'المعلقه بتاعه Art Craft بيج')).sort(), [1, 2, 3]); // «ال» and the filler words are not asked for
  assert.deepEqual(ids(F.find(ix, 'macrame 90x60 بيج', { phrase: true })), []); // names pasted together: as they were said alone
});
test('find: the order — the SKU said, a name that starts with the words, then the same name: published before a draft, by size, then price, the newest first', () => {
  assert.deepEqual(ids(F.find(ix, NAME)), [5, 4, 8, 1, 3, 2, 7, 6]);
  assert.equal(F.find(ix, 'IBTMA1003')[0].id, 3); assert.deepEqual(ids(F.find(ix, 'macrame')).slice(0, 2), [21, 5]);
});

test('a product\'s facts: its size, its colour under one name, its price (a Variable «من …»), its maker, and its state when it is not on the shop', () => {
  const p = (id) => F.find(ix, 'IBTMA' + (1000 + id))[0];
  assert.deepEqual([F.sizeLine(p(3)), F.colorLine(p(3)), F.priceText(p(3)), p(3).makerName, p(3).state].map(see), ['[60×90] سم', 'بيج', '940 ج.م', 'Art Craft', '']);
  assert.equal(F.colorLine(p(6)), 'خشب طبيعى'); assert.equal(F.colorLine(p(4)), 'خشب طبيعى'); assert.equal(p(6).state, 'مسودة'); // one English colour, one name — the one most products give it
  assert.equal(F.priceText(p(8)), 'من 300 ج.م'); assert.equal(F.priceText(p(7)), '700 ج.م'); assert.equal(see(F.line(p(7))), 'ابيض');
  assert.equal(see(F.sizeLine({ sizes: ['30*30 cm', '40*40 cm', '50*50 cm'].map(F.sizeOf) })), '[30×30] سم / [40×40] سم +1');
  assert.deepEqual(J([p(1).live, p(1).priced, p(8).priced, p(1).maker]), [true, true, false, 'v1']); // what the edits of the page need, as before
  // 2026-12-26-dashboard-roles-tiles.md decision 1: a product whose Arabic copy is published is on the shop though its English one is a draft
  const two = F.index([rec(40, { wooStatus: 'draft', status: 'مسودة', siteStatus: 'publish', liveIn: 'ar' }), rec(41, { wooStatus: 'draft', status: 'مسودة', siteStatus: 'pending' })]);
  assert.deepEqual(J(['IBTMA1040', 'IBTMA1041'].map((k) => { const x = F.bySku(two, k); return [x.live, x.state]; })), [[true, ''], [false, 'في انتظار المراجعة']]);
  assert.equal(see(F.facts(REG[0]).line), '[60×90] سم · بيج'); // one record read alone (the page's confirmation)
});

test('facets: what tells them apart alone, each one\'s counts after the other picks; «من غير مقاس» for the ones with none', () => {
  const all = F.find(ix, NAME); const f = F.facets(all, {}); const show = (x) => x.options.map((o) => see(o.label) + ' ' + o.n);
  assert.deepEqual(J(f.map((x) => [x.key, x.label, x.all])), [['maker', 'المبتكر', 8], ['size', 'المقاس', 8], ['color', 'اللون', 8]]);
  assert.deepEqual(show(f[0]), ['[Art Craft] 5', '[Antikiano] 3']); assert.deepEqual(show(f[1]), ['[45×70] سم 3', '[60×90] سم 3', '[100×200] سم 1', 'من غير مقاس 1']); assert.deepEqual(show(f[2]), ['بيج 3', 'خشب طبيعى 3', 'ابيض 2']);
  const art = F.facets(all, { maker: 'v1' }); assert.deepEqual(show(art.find((x) => x.key === 'size')), ['[60×90] سم 3', '[100×200] سم 1', 'من غير مقاس 1']); assert.equal(art.find((x) => x.key === 'maker').all, 8); // its own list stays whole
  assert.deepEqual(ids(F.narrow(all, { maker: 'v1', size: F.sizeOf('60*90').k })), [8, 1, 3]); assert.deepEqual(ids(F.narrow(all, { size: F.NONE })), [7]);
  assert.deepEqual(J(F.facets(all, { maker: 'v2' }).map((x) => x.key)), ['maker']); // Antikiano's three are of one size and one colour: nothing more to pick
  assert.deepEqual(J(F.valid(all, { maker: 'v1', size: 'x', color: 'white' })), { maker: 'v1', color: 'white' }); // a pick that is not among them any more is dropped
  assert.deepEqual(J(F.facets(F.find(F.index(REG, { single: true }), NAME), {}).map((x) => x.key)), ['size', 'color']); // one seller: no makers
  assert.deepEqual(J(F.facets([], {})), []);
});

test('names and count: a name once with what tells its products apart — their sizes, their SKUs when two share a size', () => {
  const p = (id) => F.find(ix, 'IBTMA' + (1000 + id))[0]; const c = F.bySku(ix, 'IBTCU4040');
  assert.equal(see(F.names([p(1), p(2), c], 3)), NAME + ' ([60×90] سم، [100×200] سم)، Boho Cushion 40x40');
  assert.equal(F.names([p(1), p(3)], 3), NAME + ' (IBTMA1001، IBTMA1003)'); assert.equal(F.names([p(1)], 3), NAME); assert.equal(F.names([c, F.bySku(ix, 'IBTCT21')], 1), 'Boho Cushion 40x40…');
  assert.deepEqual([1, 2, 3, 10, 11, 46, 100, 103].map(F.count), ['منتج واحد', 'منتجين', '3 منتجات', '10 منتجات', '11 منتج', '46 منتج', '100 منتج', '103 منتجات']);
});
