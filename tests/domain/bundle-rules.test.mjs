import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Safwat 27 Dec — a bundle's money (docs/superpowers/plans/2026-12-27-bundles-third-party-brief.md, «المراحل اللي تبدأ دلوقتي» ١;
// the review's decisions 1 · 3 · 4 · 6 · 7): one file for the page and the server, the prototype's own example, the ceiling, and the
// edge cases the brief names (one piece · a 0% rate · a discount above the ceiling).
// Claude's review of bundles-1 (28 Dec) found four things; each one has a test of its own below, with the number that proves it.
const page = new URL('../../app/js/pages/bundle-rules.js', import.meta.url);
const server = new URL('../../supabase/functions/_shared/bundle-rules.js', import.meta.url);
const G = {}; G.globalThis = G; runInNewContext(readFileSync(page, 'utf8'), G); const B = G.IBBundleRules;
const J = (x) => JSON.parse(JSON.stringify(x)); // the context's objects are another realm's
const STORE = 49; // the site's own store (settings «store» › ownVendor) — passed in, never written in the file

test('the page and the server run the same file, byte for byte', () => {
  assert.equal(readFileSync(page, 'utf8'), readFileSync(server, 'utf8'));
});

// the prototype's own three pieces (admin-add.html): 14,500 at 18% · 6,500 at 20% · 550 at 20% — three different makers
// their original prices (listPrice) add up to the prototype's 32,547 — the per-piece split is the fixture's, the total is its own
const CHANDELIER = { productId: 101, makerId: 2376, name: 'شاندلير مكرمية بطبقات', sale: 14500, listPrice: 21899, qty: 1, rate: 18, fee: 0, stock: 4 };
const WALL = { productId: 102, makerId: 1851, name: 'حيطة مكرمية هندسية', sale: 6500, listPrice: 9817, qty: 1, rate: 20, fee: 0, stock: 2 };
const PLANT = { productId: 103, makerId: 3021, name: 'حاملة نبات مكرمية', sale: 550, listPrice: 831, qty: 1, rate: 20, fee: 0, stock: 7 };
const THREE = [CHANDELIER, WALL, PLANT];

test('the prototype\'s example: 21,550 · 4,020 · 17,530 · 12% → 18,970 · 1,440', () => {
  assert.deepEqual(J(B.priceOf(THREE, 12)), { total: 21550, makers: 17530, ibtekr: 4020, discount: 2580, price: 18970, ibtekrAfter: 1440, overCap: false, unknown: false });
});

test('decision 1: the maker\'s price never moves — the discount comes off Ibtekr\'s share only', () => {
  const zero = B.priceOf(THREE, 0); const twelve = B.priceOf(THREE, 12);
  assert.equal(zero.makers, 17530); assert.equal(twelve.makers, 17530, 'the makers are paid the same in and out of the bundle');
  assert.equal(zero.total - zero.makers, zero.ibtekr); assert.equal(zero.ibtekr - twelve.discount, twelve.ibtekrAfter);
  assert.equal(twelve.makers + twelve.ibtekrAfter, twelve.price, 'what the makers get + what Ibtekr keeps = the price');
  assert.equal(zero.price, 21550); assert.equal(zero.discount, 0, 'no discount leaves the price the pieces\' own');
});

test('decision 3 and 4: one maker owns the bundle, more than one is the site\'s own store — and the sub-orders are the makers', () => {
  assert.equal(B.ownerOf(THREE, STORE), STORE, 'three makers → the site\'s store, its number passed in from settings');
  assert.equal(B.subCount(THREE, STORE), 3, 'three makers, three sub-orders');
  assert.equal(B.ownerOf(THREE), null, 'without the store\'s number the owner is not guessed');
  const sameMaker = [CHANDELIER, Object.assign({}, CHANDELIER, { productId: 104, sale: 900 })];
  assert.equal(B.ownerOf(sameMaker, STORE), 2376, 'one maker\'s bundle is his'); assert.equal(B.subCount(sameMaker, STORE), 1, 'no split at all');
  assert.equal(B.ownerOf([{ productId: 9, sale: 100, rate: 20 }], STORE), STORE, 'a piece Ibtekr sells itself is the store\'s');
  assert.equal(B.ownerOf([{ productId: 9, sale: 100, rate: 20 }]), null);
  assert.equal(B.ownerOf([], STORE), null); assert.equal(B.subCount([], STORE), 0);
  assert.equal(/IBTEKR|49/.test(readFileSync(page, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), false, 'no store number is written in the file');
});

test('decision 6: the ceiling is the rates averaged by the pieces\' prices — 18.6% on the site, 3.6% on Amazon', () => {
  assert.deepEqual(J(B.capOf(THREE)), { cap: 18.6, unknown: false }, '402,000 ÷ 21,550 = 18.65% — a ceiling rounds down');
  assert.equal(B.capOf(THREE, 15).cap, 3.6, 'Amazon 15%: 18.6 − 15 = 3.6 (the brief\'s example)');
  assert.equal(B.capOf(THREE, 25).cap, 0, 'a platform that takes more than the average leaves no ceiling, never a negative one');
  // the brief\'s decision-7 example: 600 + 600 + 600 at 40 / 25 / 35 — Ibtekr takes 600 of 1,800
  const EVEN = [{ sale: 600, qty: 1, rate: 40 }, { sale: 600, qty: 1, rate: 25 }, { sale: 600, qty: 1, rate: 35 }];
  assert.equal(B.capOf(EVEN).cap, 33.3);
  assert.equal(B.priceOf(EVEN, 0).ibtekr, 600);
});

test('fix 1: the discount rounds down — a 425 bundle at 20% leaves Ibtekr 5, not −5', () => {
  const small = [{ productId: 21, makerId: 2376, sale: 425, qty: 1, rate: 20, fee: 0 }];
  assert.equal(B.capOf(small).cap, 20, 'the ceiling is 20% = 85');
  const p = B.priceOf(small, 20);
  assert.equal(p.discount, 80, '85 rounds DOWN to 80, not up to 90');
  assert.equal(p.price, 345); assert.equal(p.ibtekrAfter, 5, 'Ibtekr keeps 5 — never a negative share');
  assert.equal(p.overCap, false);
  assert.equal(B.priceOf(small, 21).overCap, true, 'past the ceiling\'s percentage');
});

test('fix 1: overCap also catches a discount in pounds past what the ceiling — or Ibtekr\'s own share — allows', () => {
  // a piece whose fee eats into Ibtekr's share: the percentage is exactly the ceiling, the pounds are not
  const fee = [{ productId: 22, makerId: 2376, sale: 1000, qty: 1, rate: 20, fee: -100 }];
  assert.equal(B.priceOf(fee, 0).ibtekr, 100);
  const p = B.priceOf(fee, 20);
  assert.equal(p.discount, 200); assert.equal(p.overCap, true, 'the percentage is inside, the pounds are not');
  assert.equal(p.ibtekrAfter, -100);
  assert.equal(B.priceOf(THREE, 12).overCap, false, 'a fee that adds to Ibtekr\'s share does not trip it');
});

test('fix 2: the platform\'s commission narrows the ceiling in priceOf too — Amazon at 12% is over it', () => {
  const site = B.priceOf(THREE, 12); const amazon = B.priceOf(THREE, 12, 15);
  assert.equal(amazon.overCap, true, '3.6% ceiling, a 12% discount');
  assert.equal(site.overCap, false);
  assert.equal(amazon.price, site.price, 'the customer pays the same on any platform');
  assert.equal(amazon.ibtekrAfter, site.ibtekrAfter);
  assert.equal(B.priceOf(THREE, 3, 15).overCap, false, '3% fits inside 3.6%');
});

test('fix 3: an Ibtekr rate that is not visible makes the numbers unknown — never 0', () => {
  const blind = B.pieceOf({ id: 5, vendorId: 9, sale: 700 }, 1, null);
  assert.equal(blind.rate, null, 'no commissionParams = the rate is not visible');
  assert.deepEqual(J(B.capOf([blind])), { cap: null, unknown: true });
  assert.deepEqual(J(B.priceOf([blind], 10)), { total: null, makers: null, ibtekr: null, discount: null, price: null, ibtekrAfter: null, overCap: null, unknown: true });
  assert.equal(B.ibtekrOf(blind), null); assert.equal(B.makerPriceOf(blind), null);
  // a commission the adapter did know, without a percentage (a flat one) is a 0% piece and the fee carries its share
  const flat = B.pieceOf({ id: 6, vendorId: 9, sale: 500 }, 1, { rate: null, fee: 10 });
  assert.equal(flat.rate, 0); assert.equal(flat.fee, 10);
  const p = B.priceOf([flat], 0);
  assert.equal(p.unknown, false); assert.equal(p.ibtekr, 10); assert.equal(p.makers, 490);
  assert.equal(B.capOf([flat]).cap, 0);
});

test('fix 4: the store\'s number comes from the caller — ownerOf and subCount take it', () => {
  assert.equal(B.ownerOf(THREE, '49'), 49, 'a settings value as text is the same store');
  assert.equal(B.subCount(THREE, 49), 3);
  assert.equal(B.ownerOf([{ sale: 100, rate: 20 }, { sale: 200, rate: 20 }], 49), 49, 'two of the site\'s own pieces = the store');
  assert.equal(B.subCount([{ sale: 100, rate: 20 }, { sale: 200, rate: 20 }], 49), 1);
});

test('the customer\'s side: 32,547 struck through → 18,970 → he saves 13,577 (41.7%)', () => {
  assert.deepEqual(J(B.customerOf(THREE, 12)), { listTotal: 32547, price: 18970, customerSaving: 13577, customerPct: 41.7, unknown: false });
  const none = B.customerOf(THREE, 0);
  assert.equal(none.price, 21550); assert.equal(none.customerSaving, 10997, 'the pieces\' own discounts are a saving even with no bundle discount');
  assert.equal(none.customerPct, 33.7);
});

test('the customer\'s side: a piece with no original price — or one below its selling price — counts at its selling price', () => {
  const none = [{ sale: 1000, qty: 1, rate: 20 }];
  assert.deepEqual(J(B.customerOf(none, 0)), { listTotal: 1000, price: 1000, customerSaving: 0, customerPct: 0, unknown: false });
  const low = [{ sale: 1000, listPrice: 900, qty: 1, rate: 20 }];
  assert.equal(B.customerOf(low, 0).listTotal, 1000, 'never shown as more expensive than it is');
  assert.equal(B.customerOf([{ sale: 1000, listPrice: 0, qty: 1, rate: 20 }], 0).listTotal, 1000);
  assert.equal(B.customerOf([{ sale: 1000, listPrice: 1000, qty: 1, rate: 20 }], 0).listTotal, 1000, 'equal is equal');
  assert.equal(B.customerOf([{ sale: 1000, listPrice: 1400, qty: 2, rate: 20 }], 10).listTotal, 2800, 'and the quantity counts');
});

test('the customer\'s side is unknown when the Ibtekr share is unknown — nothing is guessed', () => {
  const blind = B.pieceOf({ id: 5, vendorId: 9, sale: 700, regular: 900 }, 1, null);
  assert.deepEqual(J(B.customerOf([blind], 10)), { listTotal: null, price: null, customerSaving: null, customerPct: null, unknown: true });
});

test('the brief\'s edge case — one piece: its own maker, its own rate, one sub-order', () => {
  const one = [CHANDELIER];
  assert.equal(B.ownerOf(one, STORE), 2376); assert.equal(B.subCount(one, STORE), 1); assert.equal(B.capOf(one).cap, 18);
  assert.deepEqual(J(B.priceOf(one, 10)), { total: 14500, makers: 11890, ibtekr: 2610, discount: 1450, price: 13050, ibtekrAfter: 1160, overCap: false, unknown: false });
});

test('the brief\'s edge case — a 0% rate: no ceiling, so any discount is over it', () => {
  const free = [{ productId: 5, makerId: 2376, sale: 500, qty: 1, rate: 0, fee: 0 }];
  assert.equal(B.capOf(free).cap, 0);
  assert.deepEqual(J(B.priceOf(free, 0)), { total: 500, makers: 500, ibtekr: 0, discount: 0, price: 500, ibtekrAfter: 0, overCap: false, unknown: false });
  const over = B.priceOf(free, 10);
  assert.equal(over.overCap, true); assert.equal(over.discount, 50); assert.equal(over.price, 450); assert.equal(over.ibtekrAfter, -50);
});

test('the brief\'s edge case — a discount above the ceiling is priced and flagged, never clamped', () => {
  const p = B.priceOf(THREE, 20);
  assert.equal(p.overCap, true); assert.equal(p.discount, 4310); assert.equal(p.price, 17240); assert.equal(p.ibtekrAfter, -290);
  assert.equal(B.priceOf(THREE, 18.6).overCap, false, 'exactly the ceiling is inside it');
  assert.equal(B.priceOf(THREE, 18.6).discount, 4000, 'and its pounds round down with it');
  assert.equal(B.priceOf(THREE, 18.7).overCap, true);
  assert.equal(B.priceOf(THREE, -5).discount, 0, 'a negative discount is no discount');
});

test('the maker\'s price is read from IBProducts.commissionParams — the rate is never written in this file', () => {
  const rec = { id: 7, vendorId: 12, name: 'حاملة نبات', sale: 1000, stock: 9 };
  const a = B.pieceOf(rec, 2, { rate: 25, fee: 10 });
  assert.deepEqual(J(a), { productId: 7, makerId: 12, name: 'حاملة نبات', sale: 1000, listPrice: null, qty: 2, rate: 25, fee: 10, stock: 9 });
  assert.equal(B.pieceOf({ id: 7, vendorId: 12, sale: 800, regular: 1200 }, 1, { rate: 25, fee: 0 }).listPrice, 1200, 'the record\'s regular price is the piece\'s original');
  assert.equal(B.makerPriceOf(a), 740, '1,000 − (25% + 10)');
  assert.equal(B.makerPriceOf(B.pieceOf(rec, 1, { rate: 40, fee: 0 })), 600, 'another maker\'s 40% moves the maker\'s price, not a number here');
  assert.equal(B.pieceOf({ id: 8, vendorId: 12, price: 300 }, 1, null).sale, 300, 'a product without a sale sells at its price');
});

test('missingOf: what a bundle still misses, as keys — the pages say the words (B5, 29 Dec)', () => {
  const two = [{ productId: 11, sale: 1000, qty: 1 }, { productId: 12, sale: 500, qty: 1 }];
  assert.deepEqual(J(B.missingOf({}, two)), ['nameAr', 'nameEn', 'category', 'discount'], 'no names, no category, no discount');
  assert.deepEqual(J(B.missingOf({ nameAr: 'طقم', nameEn: 'Set', categoryId: 15, discountPct: 12 }, two)), [], 'all four there = ready');
  assert.deepEqual(J(B.missingOf({ nameAr: 'طقم', nameEn: 'Set', categoryId: 15, discountPct: 12 }, [{ productId: 11 }])), ['pieces'], 'one piece is not a bundle');
  assert.deepEqual(J(B.missingOf({ nameAr: '  ', nameEn: '', categoryId: null, discountPct: 0 }, [])), ['nameAr', 'nameEn', 'pieces', 'category', 'discount'], 'blank is missing');
  assert.deepEqual(J(B.missingOf(null, two)), ['nameAr', 'nameEn', 'category', 'discount'], 'no bundle object = nothing written yet');
});

test('quantity and fees count, and the stock is the least (available ÷ quantity)', () => {
  const two = [{ productId: 11, makerId: 2376, sale: 1000, qty: 2, rate: 20, fee: 5, stock: 9 }, { productId: 12, makerId: 1851, sale: 500, qty: 1, rate: 10, fee: 0, stock: 4 }];
  const p = B.priceOf(two, 10);
  assert.equal(p.total, 2500); assert.equal(p.ibtekr, 460, '2 × (200 + 5) + 50'); assert.equal(p.makers, 2040);
  assert.equal(p.discount, 250); assert.equal(p.price, 2250); assert.equal(p.ibtekrAfter, 210);
  assert.equal(B.stockOf(two), 4, '9 ÷ 2 = 4 for the first piece, 4 for the second');
  assert.equal(B.stockOf([{ sale: 100, qty: 1, stock: 3 }, { sale: 100, qty: 2, stock: 3 }]), 1);
  assert.equal(B.stockOf([{ sale: 100, qty: 1, stock: 0 }, { sale: 100, qty: 1, stock: 5 }]), 0, 'a piece that is out empties the bundle');
  assert.equal(B.stockOf([{ sale: 100, qty: 1, stock: 5 }, { sale: 100, qty: 1 }]), 5, 'an unknown stock does not hold the bundle back');
  assert.equal(B.stockOf([{ sale: 100, qty: 1 }]), null, 'nothing known = nothing claimed');
});
