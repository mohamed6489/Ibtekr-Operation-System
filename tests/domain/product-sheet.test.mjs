// «ارفع شيت» in «تعديل منتج» (app/js/pages/product-sheet.js — Safwat 29 Nov: «ارفع شيت و احدد ده بتاع اي يعني تعديل اسعار او تغيير صور او
// تغيير اي تحديدا و يتراجع مع القوالب»; docs/superpowers/plans/2026-11-29-assistants-products.md decision 3): the sheet against its kind's
// template (the owner's sheets' column names), each row matched by its SKU, the change from what the site holds — nothing written here.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const PS = loadUmd(new URL('../../app/js/pages/product-sheet.js', import.meta.url));
const J = (x) => JSON.parse(JSON.stringify(x));

const PRODUCTS = [
  { id: 501, sku: 'IBTKB0999-RE', nameEn: 'Vase', nameAr: 'فازة', img: 'https://shop.test/v.webp', type: 'Simple', regular: 1200, sale: 990, wooStatus: 'publish', cats: ['Home › Decor'], imageCount: 2 },
  { id: 502, sku: 'IBTKB1000', nameEn: 'Lamp', nameAr: '', img: '', type: 'Simple', regular: 800, sale: 700, wooStatus: 'draft', cats: [], imageCount: 0 },
  { id: 503, sku: 'IBTKB1001', nameEn: 'Sofa', nameAr: 'كنبة', img: '', type: 'Variable', regular: null, sale: null, wooStatus: 'publish', cats: [], imageCount: 1 },
];
const CATS = [{ id: 15, name: 'Home', path: 'Home' }, { id: 16, name: 'Decor', path: 'Home › Decor' }, { id: 17, name: 'Lighting', path: 'Home › Lighting' }];

test('the templates: SKU first, then the owner\'s sheets\' own column names for each kind', () => {
  assert.deepEqual(J(PS.KINDS.map((k) => k[1])), ['الأسعار', 'الصور', 'البيانات', 'الحالة والقسم']);
  assert.deepEqual(J(PS.TEMPLATES.prices), ['SKU', 'Regular Price', 'Sale Price']);
  assert.deepEqual(J(PS.TEMPLATES.images), ['SKU', 'image1', 'image2', 'image3', 'image4', 'image5', 'image6']);
  assert.deepEqual(J(PS.TEMPLATES.data), ['SKU', 'Product Name EN', 'Product Name AR', 'Short Description EN', 'Short Description AR']);
  assert.deepEqual(J(PS.TEMPLATES.state), ['SKU', 'Status', 'Product Category']);
});

// «قايمة منتجات» (Safwat 3 Dec — «امكانية اني ارفع اكتر من منتج او ارفع شيت … يرفع شيت او يضيف اكتر من sku»): a column of SKUs that only
// picks the products (the price scan, the delete, the edit's own pick) — not one of the sheets that change them
test('the list of products: SKU alone, any other column left (the site\'s own export goes as it is); its SKUs in order, each once', () => {
  assert.deepEqual(J(PS.LIST), ['list', 'قايمة منتجات', 'عمود SKU — المنتجات اللي فيه بتتحدد، وأي عمود تاني بيتساب']);
  assert.ok(!PS.KINDS.some((k) => k[0] === 'list')); assert.deepEqual(J(PS.TEMPLATES.list), ['SKU']);
  const c = PS.check('list', [['Name', 'sku', 'Regular Price'], ['Vase', 'IBTKB0999-RE', '1'], ['', '', ''], ['Lamp', 'ibtkb1000', ''], ['x', 'IBTKB0999-re', ''], ['y', '', '']]);
  assert.deepEqual(J(c.cols), { sku: 1 }); assert.equal(c.rows.length, 4);
  assert.deepEqual(J(PS.skus(c)), ['IBTKB0999-RE', 'ibtkb1000']); // the empty row and the cell out, the SKU said twice once (any case)
  assert.match(PS.check('list', [['Name'], ['Vase']]).error, /عمود SKU/); assert.match(PS.check('list', []).error, /فاضي/);
  assert.deepEqual(J(PS.skus(PS.check('list', [['SKU']]))), []); assert.deepEqual(J(PS.skus(null)), []);
});

test('check: the header against the kind\'s template — case and spaces aside; no SKU, a column of another kind, or nothing of this one refuse it', () => {
  const ok = PS.check('prices', [['sku', 'regular price', 'SALE PRICE'], ['IBTKB1000', '900', '750']]);
  assert.deepEqual(J(ok.cols), { sku: 0, regular: 1, sale: 2 }); assert.equal(ok.rows.length, 1);
  assert.deepEqual(J(PS.check('images', [['SKU', 'Image 5'], ['x', 'y']]).cols), { sku: 0, img5: 1 }); // the variable sheet's «Image 5»
  assert.match(PS.check('prices', [['Regular Price'], ['1']]).error, /SKU/);
  assert.match(PS.check('prices', [['SKU', 'Regular Price', 'image1'], ['x', '1', 'y']]).error, /مش في قالب «الأسعار»: image1/); // «يتراجع مع القوالب»
  assert.match(PS.check('data', [['SKU'], ['x']]).error, /مافيهوش ولا عمود/);
  assert.match(PS.check('prices', []).error, /فاضي/); assert.match(PS.check('nope', [['SKU']]).error, /بتاع إيه/);
});

test('plan · prices: the SKU\'s product, what changes from the site; an unknown SKU is missing; a bad number, a sale above regular, a Variable are refused', () => {
  const c = PS.check('prices', [['SKU', 'Regular Price', 'Sale Price'], ['ibtkb0999-re', '1500', ''], ['IBTKB1000', '800', '700'], ['NOPE', '1', '1'],
    ['IBTKB1001', '100', '90'], ['IBTKB1000', '1', '1']]);
  const p = PS.plan('prices', c, PRODUCTS, CATS);
  assert.deepEqual(J(p.items.map((x) => [x.id, x.change])), [[501, { regular_price: '1500' }]]); // the SKU any case; 1000's prices are the same
  assert.deepEqual(J(p.missing), ['NOPE']);
  assert.deepEqual(J(p.bad.map((b) => b.sku)), ['IBTKB1001', 'IBTKB1000']); // the Variable, and the SKU said twice
  const sale = PS.plan('prices', PS.check('prices', [['SKU', 'Sale Price'], ['IBTKB1000', '900']]), PRODUCTS, CATS);
  assert.match(sale.bad[0].why, /أكبر من السعر قبل الخصم/);
  assert.match(PS.plan('prices', PS.check('prices', [['SKU', 'Sale Price'], ['IBTKB1000', 'abc']]), PRODUCTS, CATS).bad[0].why, /مش رقم/);
});

test('plan · images: the links in their order, the site\'s uploads only (the server checks the host again)', () => {
  const up = (n) => 'https://shop.test/wp-content/uploads/2026/11/vase-' + n + '.webp';
  const p = PS.plan('images', PS.check('images', [['SKU', 'image1', 'image2', 'image3'], ['IBTKB0999-RE', up(1), '', up(3)], ['IBTKB1000', 'https://evil.test/x.php', '', ''], ['IBTKB1001', '', '', '']]), PRODUCTS, CATS);
  assert.deepEqual(J(p.items[0].change), { images: [{ src: up(1) }, { src: up(3) }] }); assert.equal(p.items.length, 1); // a row with no link changes nothing
  assert.match(p.bad[0].why, /مش من رفع الموقع/);
});

test('plan · data: the English and Arabic name and short description; no < >; a name the same is not a change', () => {
  const p = PS.plan('data', PS.check('data', [['SKU', 'Product Name EN', 'Product Name AR', 'Short Description AR'], ['IBTKB0999-RE', 'Vase', 'فازة فخار', 'وصف'], ['IBTKB1000', '<b>x</b>', '', '']]), PRODUCTS, CATS);
  assert.deepEqual(J(p.items.map((x) => [x.id, x.change, x.ar])), [[501, {}, { name: 'فازة فخار', short_description: 'وصف' }]]);
  assert.match(p.bad[0].why, /< أو >/);
  assert.match(PS.changeText(p.items[0], CATS), /الاسم بالعربي: فازة ← فازة فخار/);
});

test('plan · the status and the categories: the Arabic or the site\'s word; a category by its path, its name or its last part; an unknown one refused', () => {
  const p = PS.plan('state', PS.check('state', [['SKU', 'Status', 'Product Category'], ['IBTKB0999-RE', 'مسودة', 'Home › Decor | Lighting'], ['IBTKB1000', 'draft', ''], ['IBTKB1001', 'مقفول', ''], ['IBTKB1000', '', 'Garden']]), PRODUCTS, CATS);
  assert.deepEqual(J(p.items.map((x) => [x.id, x.change])), [[501, { status: 'draft', categories: [16, 17] }]]); // 1000 is a draft already
  assert.deepEqual(J(p.bad.map((b) => b.sku)), ['IBTKB1001', 'IBTKB1000']);
  assert.match(PS.changeText(p.items[0], CATS), /الحالة: منشور ← مسودة · الأقسام: Home › Decor ← Home › Decor، Home › Lighting/);
});
