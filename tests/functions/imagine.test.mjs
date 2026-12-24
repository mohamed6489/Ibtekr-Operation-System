// «تخيّل مع ابتكر» — the pure rules of the public page's door (_shared/imagine.js; docs/superpowers/plans/2026-12-23-imagine.md phase 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetOf, cleanQuery, publicItem, publicLook, rankLooks, rateTag, scoreLook, trackInput } from '../../supabase/functions/_shared/imagine.js';

const CFG = {
  rooms: [{ v: 'living', ar: 'غرفة معيشة' }],
  styles: [{ v: 'boho', ar: 'بوهيمي' }, { v: 'modern', ar: 'حديث' }, { v: 'rustic', ar: 'ريفي' }],
  colors: [{ v: 'warm', ar: 'دافي' }, { v: 'light', ar: 'فاتح' }],
  budgets: [{ v: 'value', ar: 'اقتصادي', min: 0, max: 40000 }, { v: 'premium', ar: 'فاخر', min: 40000, max: null }],
};

test('cleanQuery keeps the lists in force only', () => {
  assert.deepEqual(cleanQuery({ room: 'living', styles: ['boho', 'boho', 'punk', 5], colors: ['warm', '<x>'], budget: 'value' }, CFG),
    { room: 'living', styles: ['boho'], colors: ['warm'], budget: 'value' });
  assert.deepEqual(cleanQuery({ room: 'garage', budget: 'cheap' }, CFG), { room: null, styles: [], colors: [], budget: null });
  assert.deepEqual(cleanQuery(null, CFG), { room: null, styles: [], colors: [], budget: null });
});

test('budgetOf: «فيما فوق» has no max', () => {
  assert.deepEqual(budgetOf(CFG, 'value'), { min: 0, max: 40000 });
  assert.deepEqual(budgetOf(CFG, 'premium'), { min: 40000, max: null });
  assert.equal(budgetOf(CFG, 'nope'), null);
});

test('scoreLook: only the answered questions count', () => {
  const look = { styles: ['boho', 'rustic'], colors: ['warm'] };
  const all = { styles: [], colors: [], budget: null };
  assert.equal(scoreLook(look, 30000, all, CFG).pct, 100);
  assert.equal(scoreLook(look, 30000, { ...all, styles: ['modern'] }, CFG).pct, 0);
  assert.equal(scoreLook(look, 30000, { styles: ['boho'], colors: ['warm'], budget: 'value' }, CFG).pct, 100);
  // one of two styles = half the style weight
  assert.equal(scoreLook(look, 30000, { ...all, styles: ['boho', 'modern'] }, CFG).pct, 50);
  // up to 15% over the budget = half of its weight; more = none
  const r = scoreLook(look, 44000, { ...all, budget: 'value' }, CFG);
  assert.equal(r.pct, 50); assert.equal(r.inBudget, false);
  assert.equal(scoreLook(look, 60000, { ...all, budget: 'value' }, CFG).pct, 0);
  assert.equal(scoreLook(look, 90000, { ...all, budget: 'premium' }, CFG).inBudget, true);
});

test('publicItem: the public fields only, and only a product on sale with an https link', () => {
  const p = { id: 7, name: 'Sofa', price: '12000.00', image_url: 'https://ibtekr.club/a.jpg', permalink: 'https://ibtekr.club/product/sofa/', status: 'publish',
    stock_status: 'instock', vendor_id: 'v', raw: { x: 1 }, commission_rate: 20 };
  const it = publicItem(p, 'كنبة', { id: 7, x: 40, y: 60 });
  assert.deepEqual(Object.keys(it).sort(), ['id', 'image', 'in_stock', 'name', 'name_en', 'price', 'url', 'x', 'y']);
  assert.equal(it.name, 'كنبة'); assert.equal(it.price, 12000); assert.equal(it.x, 40);
  assert.equal(publicItem({ ...p, status: 'draft' }), null);
  assert.equal(publicItem({ ...p, trashed_at: '2026-12-01' }), null);
  assert.equal(publicItem({ ...p, permalink: 'http://ibtekr.club/x' }), null);
  assert.equal(publicItem({ ...p, permalink: 'javascript:alert(1)' }), null);
  assert.equal(publicItem({ ...p, image_url: 'http://x/a.jpg' }, null, null).image, null);
  assert.equal(publicItem({ ...p, stock_status: 'outofstock' }).in_stock, false);
  assert.equal(publicItem({ ...p, name: '<script>x' }).name, 'scriptx');
});

test('publicLook: no pieces or no picture = not shown; the total is the pieces\' prices', () => {
  const items = [{ price: 1000 }, { price: 2500 }, { price: null }];
  const l = publicLook({ id: 'a', title: 'x', room: 'living', styles: ['boho'], image_path: 'looks/a.jpg', created_by: 'u' }, items, 'https://signed/a', { pct: 80, reasons: ['style'], inBudget: true });
  assert.equal(l.total, 3500); assert.equal(l.pct, 80);
  assert.ok(!('image_path' in l) && !('created_by' in l));
  assert.equal(publicLook({ id: 'a' }, [], 'https://s'), null);
  assert.equal(publicLook({ id: 'a' }, items, null), null);
});

test('rankLooks: best fit first, ties keep the team\'s order', () => {
  assert.deepEqual(rankLooks([{ id: 1, pct: 50 }, { id: 2, pct: 90 }, { id: 3, pct: 50 }]).map((x) => x.id), [2, 1, 3]);
});

test('trackInput: names from the system only, never free text', () => {
  assert.deepEqual(trackInput({ kind: 'open' }, CFG), { kind: 'open', key: '' });
  assert.deepEqual(trackInput({ kind: 'style', key: 'boho' }, CFG), { kind: 'style', key: 'boho' });
  assert.deepEqual(trackInput({ kind: 'product', key: 123 }, CFG), { kind: 'product', key: '123' });
  assert.deepEqual(trackInput({ kind: 'look', key: '00000000-0000-4000-8000-0000000000a1' }, CFG), { kind: 'look', key: '000000000000400080000000000000a1' });
  assert.equal(trackInput({ kind: 'style', key: 'punk' }, CFG), null);
  assert.equal(trackInput({ kind: 'product', key: '01012345678901' }, CFG), null);
  assert.equal(trackInput({ kind: 'email', key: 'a@b' }, CFG), null);
  // the popup's (decision 31): opened, a picture made, put in the cart — alone; «try» names the product's page it was opened on
  for (const kind of ['studio', 'made', 'cart_room', 'cart_piece']) assert.deepEqual(trackInput({ kind, key: 'anything typed' }, CFG), { kind, key: '' }, kind);
  assert.deepEqual(trackInput({ kind: 'try' }, CFG), { kind: 'try', key: '' });
  assert.deepEqual(trackInput({ kind: 'try', key: '179126' }, CFG), { kind: 'try', key: '179126' });
  assert.equal(trackInput({ kind: 'try', key: 'sofa' }, CFG), null);
});

test('rateTag: a hash that never carries the address, different per day and salt', async () => {
  const a = await rateTag('203.0.113.9', 's', '2026-12-23');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.ok(!a.includes('203'));
  assert.notEqual(a, await rateTag('203.0.113.9', 's', '2026-12-24'));
  assert.notEqual(a, await rateTag('203.0.113.9', 't', '2026-12-23'));
});

// ---- part two (0294): the prototype's shape
import { arabicOf, catsOf, dimsOf, isTwin, rootOf, protoProduct, protoLook } from '../../supabase/functions/_shared/imagine.js';
test('imagine part two: dimsOf reads the site\'s size forms', () => {
  assert.deepEqual(dimsOf(['60*50*50 cm']), { w: 60, d: 50, h: 50 });
  assert.deepEqual(dimsOf('120 x 60 x 75 سم'), { w: 120, d: 60, h: 75 });
  assert.deepEqual(dimsOf(['40×180']), { w: 40, d: null, h: 180 });
  assert.deepEqual(dimsOf(['٦٠*٤٠']), { w: 60, d: null, h: 40 });
  assert.equal(dimsOf(['Large']), null);
  assert.equal(dimsOf([]), null);
});
test('imagine part two: rootOf climbs to the tree\'s top, loops safe', () => {
  const cats = new Map([[1, { parent_id: 0 }], [2, { parent_id: 1 }], [3, { parent_id: 2 }], [8, { parent_id: 9 }], [9, { parent_id: 8 }]]);
  assert.equal(rootOf(3, cats), 1);
  assert.equal(rootOf(1, cats), 1);
  assert.equal(rootOf(99, cats), null);
  assert.ok([8, 9].includes(rootOf(8, cats)));
});
test('imagine part two: catsOf = where a piece really stands — never the store\'s «Best Seller» copy of the tree', () => {
  // the site's own numbers: Best Seller › Lighting › Chalinders, and LIGHTING › CHANDELIERS › Bambo Chandellers
  const cats = new Map([[4117, { parent_id: 0 }], [4143, { parent_id: 4117 }], [4147, { parent_id: 4143 }], [42, { parent_id: 0 }], [243, { parent_id: 42 }], [4106, { parent_id: 243 }],
    [241, { parent_id: 0 }], [3685, { parent_id: 241 }], [5018, { parent_id: 3685 }], [5022, { parent_id: 241 }], [4622, { parent_id: 5022 }], [3871, { parent_id: 0 }], [4056, { parent_id: 3871 }], [8, { parent_id: 9 }], [9, { parent_id: 8 }]]);
  assert.deepEqual(catsOf([4117, 4147, 243, 4143, 42, 4106], cats), [4106]); // the deepest under the home roots, the ones above it left out
  assert.deepEqual(catsOf([4117, 241, 5022, 5018, 3685], cats), [5018, 5022]); // two places: side tables, and living room
  assert.deepEqual(catsOf([4117, 3871, 4056], cats), [4056, 4117]); // outside the home roots: its own deepest first
  assert.deepEqual(catsOf([4117, 4056], cats, [3871]), [4056]); // the team's own roots
  assert.deepEqual(catsOf([777], cats), []); assert.deepEqual(catsOf(null, cats), []); assert.ok(catsOf([8], cats).length === 1); // unknown, none, a loop
  const base = { id: 5, name: 'Lamp', price: 100, status: 'publish', permalink: 'https://ibtekr.club/product/l/' };
  const p = protoProduct({ ...base, category_ids: [4117, 4147, 243, 4143, 42, 4106] }, '', '', cats); assert.equal(p.cat, 4106); assert.equal(p.group, 'lighting'); assert.ok(!('cats' in p));
  const two = protoProduct({ ...base, category_ids: [4117, 5022, 5018] }, '', '', cats); assert.equal(two.cat, 5018); assert.deepEqual(two.cats, [5018, 5022]);
});
test('imagine part two: protoProduct = public fields + the store name, nothing private', () => {
  const cats = new Map([[241, { parent_id: 0 }], [4596, { parent_id: 241 }]]);
  const p = protoProduct({ id: 5, name: 'Nightstand', price: 100, regular_price: 150, permalink: 'https://ibtekr.club/product/n/', status: 'publish',
    stock_status: 'instock', category_ids: [4596], attrs: { size: ['60*50*50 cm'], colors: ['natural wood'], material: ['wood'], style: ['Boho'] },
    image_url: 'https://ibtekr.club/wp-content/uploads/n.jpg', vendor_id: 'v', raw: { cost: 1 } }, 'كومودينو', 'Zana', cats);
  assert.equal(p.ar, 'كومودينو'); assert.equal(p.maker, 'Zana'); assert.equal(p.group, 'furniture'); assert.equal(p.regular, 150);
  assert.deepEqual(p.dims, { w: 60, d: 50, h: 50 }); assert.equal(p.oos, false);
  for (const k of ['vendor_id', 'raw', 'cost']) assert.ok(!(k in p));
  assert.equal(p.arId, null); assert.equal(p.opts, false); // no Arabic copy; sold as it is
  const v = protoProduct({ id: 8, name: 'Vase', type: 'variable', price: 100, status: 'publish', permalink: 'https://ibtekr.club/product/v/', translation_ids: { ar: '9', en: 8 } }, arabicOf({ id: 8 }, { id: 9, name: 'فازة', status: 'publish' }), '', cats);
  assert.equal(v.arId, 9); assert.equal(v.opts, true);
  assert.equal(protoProduct({ id: 6, name: 'x', status: 'draft', permalink: 'https://a/' }, '', '', cats), null);
  assert.equal(protoProduct({ id: 7, name: 'x', status: 'publish', permalink: 'javascript:alert(1)' }, '', '', cats), null);
});
test('imagine part two: arabicOf = what the Arabic store sells — its name, page and price; never another product\'s', () => {
  const p = { id: 166495, name: 'Bamboo Chandelier', price: 10, regular_price: 14, status: 'publish', permalink: 'https://ibtekr.club/product/c/', image_url: 'https://ibtekr.club/a.webp', translation_ids: { en: 166495, ar: 170000 } };
  const is = (row, want) => { const got = arabicOf(p, row); for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, k); return got; };
  const copy = { id: 170000, name: 'نجفة', status: 'publish', stock_status: 'instock', price: 10, image_url: p.image_url };
  assert.equal(protoProduct(p, is({ ...copy, id: 151263, name: 'صينية تقديم', image_url: 'https://ibtekr.club/tray.webp' }, { name: '', id: null, wrong: true }), '', new Map()), null); // off the page
  is({ ...copy, id: 151263 }, { name: 'نجفة', id: 151263, wrong: false, off: false }); // older, the same picture
  is({ ...copy, image_url: 'https://ibtekr.club/b.webp' }, { name: 'نجفة', id: 170000, wrong: false, off: false, price: null }); // newer, another picture
  // not published: its page is a 404 and the Arabic store's cart drops it — English visitors still buy it
  const x = protoProduct(p, is({ ...copy, status: 'draft' }, { name: 'نجفة', id: null, wrong: false, off: true }), '', new Map());
  assert.equal(x.arOff, true); assert.equal(x.arId, null); assert.equal(x.oos, false);
  is({ ...copy, stock_status: 'outofstock' }, { id: 170000, off: true });
  // dearer in Arabic = said; cheaper (or an old price of ours) = the English price stays
  const y = protoProduct(p, is({ ...copy, price: 16, regular_price: 20 }, { price: 16, regular: 20 }), '', new Map());
  assert.deepEqual([y.price, y.regular, y.arPrice, y.arRegular], [10, 14, 16, 20]); assert.equal('arOff' in y, false);
  const z = protoProduct(p, is({ ...copy, price: 7, regular_price: 9 }, { price: null, regular: null }), '', new Map()); assert.equal('arPrice' in z, false);
  is(undefined, { name: '', id: 170000, wrong: false, off: false }); // a copy this system does not hold is on sale there
  assert.equal(arabicOf({ id: 5, translation_ids: { ar: 5 } }, undefined).id, null); assert.equal(arabicOf({ id: 5 }, undefined).id, null);
  assert.equal(protoProduct(p, 'نجفة', '', new Map()).ar, 'نجفة'); // the name alone
});
test('imagine part two: isTwin = the Arabic copy of a product that has an English one', () => {
  assert.equal(isTwin({ lang: 'ar', translation_ids: { ar: 9, en: 8 } }), true);
  assert.equal(isTwin({ lang: 'ar', translation_ids: { ar: 9 } }), false);
  assert.equal(isTwin({ lang: 'en', translation_ids: { ar: 9, en: 8 } }), false);
  assert.equal(isTwin({ lang: 'ar' }), false);
  assert.equal(isTwin(null), false);
});
test('imagine part two: protoLook keeps the pieces on sale, the dots as hotspots, the hero', () => {
  const live = new Map([[1, {}], [2, {}]]);
  const l = protoLook({ id: 'a', room: 'living', title: 'صالة', items: [{ id: 1, qty: 2, x: 10, y: 20 }, { id: 2, x: null, y: null }, { id: 3 }], hero: 3 }, live, 'https://s/x.jpg');
  assert.deepEqual(l.items, [{ id: 1, qty: 2 }, { id: 2, qty: 1 }]);
  assert.deepEqual(l.hotspots, { 1: [10, 20] });
  assert.equal(l.hero, 1); // the hero left the site → the first piece
  assert.equal(protoLook({ id: 'b', items: [{ id: 3 }] }, live, 'https://s/x.jpg'), null);
  assert.equal(protoLook({ id: 'c', items: [{ id: 1 }] }, live, null), null);
});
import { stylesOf, matOf } from '../../supabase/functions/_shared/imagine.js';
test('imagine part two: the site\'s style / material names → the prototype\'s keys', () => {
  assert.deepEqual(stylesOf(['Bohemian'], 'rattan', 'Sofa'), ['boho', 'natural']);
  assert.deepEqual(stylesOf(['Rustic, Modern'], '', 'x'), ['modern', 'rustic']);
  assert.deepEqual(stylesOf(['Vintage'], 'metal', 'Tut bag'), ['classic', 'heritage']);
  assert.equal(matOf(['Steel and pure rattan']), 'mixed');
  assert.equal(matOf(['Premium fiber cord']), 'fiber');
  assert.equal(matOf(['Natural solid oak wood']), 'wood');
  assert.equal(matOf(['Bamboo']), 'rattan');
  assert.equal(matOf([]), '');
});
test('imagine part two: a sold-out piece = oos, and an in-stock alternative of its category = alt', () => {
  const live = new Map([[1, { cat: 5, oos: false }], [2, { cat: 7, oos: true }], [3, { cat: 7, oos: false }], [4, { cat: 7, oos: true }]]);
  const l = protoLook({ id: 'a', room: 'living', title: 'x', items: [{ id: 1 }, { id: 2 }] }, live, 'https://s/x.jpg');
  assert.equal(l.oos, 2); assert.equal(l.alt, 3);
  const none = protoLook({ id: 'b', room: 'living', title: 'x', items: [{ id: 1 }] }, live, 'https://s/x.jpg');
  assert.equal(none.oos, null); assert.equal(none.alt, null);
});

