// The brand in both places (the owner 15 Nov — docs/superpowers/plans/2026-11-15-comments.md decision 81): the pure helpers woo-sync
// uses to write a product's WooCommerce brand into its «Product Brand» attribute (pa_brand) too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { attrOptions, brandNamesOf, otherAttrs, sameAttributes, sameOtherAttrs, styleUpdates, withBrandAttr, withTermAttr } from '../../supabase/functions/_shared/woo-products.js';

const color = { id: 12, name: 'Color', slug: 'pa_color', position: 0, visible: true, variation: true, options: ['Red', 'Blue'] };
const custom = { id: 0, name: 'Care', position: 1, visible: false, variation: false, options: ['Dry clean'] };
const brand = (options, extra = {}) => ({ id: 13, name: 'Product Brand', slug: 'pa_brand', position: 2, visible: true, variation: false, options, ...extra });

test('brandNamesOf: the names as plain text (the REST answer escapes «&»), no duplicates, nothing with a tag', () => {
  assert.deepEqual(brandNamesOf({ brands: [{ id: 3, name: 'Sugar &amp; Crafts' }, { id: 4, name: ' sugar & crafts ' }, { id: 5, name: 'Lusso' }, { id: 6, name: '' }, { id: 7, name: '<b>x</b>' }, null] }), ['Sugar & Crafts', 'Lusso']);
  assert.deepEqual(brandNamesOf({}), []);
  assert.deepEqual(brandNamesOf(null), []);
});

test('withBrandAttr: the brand attribute takes the names; every other attribute goes back as it was (a global one by id, a custom one by name)', () => {
  assert.deepEqual(withBrandAttr([color, custom, brand(['Old'])], 13, ['Lusso']), [
    { id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] },
    { name: 'Care', position: 1, visible: false, variation: false, options: ['Dry clean'] },
    { id: 13, position: 2, visible: true, variation: false, options: ['Lusso'] },
  ]);
  // a product with no brand attribute yet: it goes last
  assert.deepEqual(withBrandAttr([color], 13, ['Lusso']), [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }, { id: 13, position: 1, visible: true, variation: false, options: ['Lusso'] }]);
  assert.deepEqual(withBrandAttr([], 13, ['Lusso']), [{ id: 13, position: 0, visible: true, variation: false, options: ['Lusso'] }]);
  assert.deepEqual(withBrandAttr(undefined, 13, ['Lusso']), [{ id: 13, position: 0, visible: true, variation: false, options: ['Lusso'] }]);
  // a hidden brand attribute stays hidden; one wrongly used for variations stops being one
  assert.deepEqual(withBrandAttr([brand(['Old'], { visible: false, variation: true })], 13, ['Lusso']), [{ id: 13, position: 2, visible: false, variation: false, options: ['Lusso'] }]);
});

test('withBrandAttr: already right → null (case, spaces and the escaped «&» set aside); no brand → the attribute is taken off; a bad attribute id → null', () => {
  assert.equal(withBrandAttr([color, brand(['lusso'])], 13, ['Lusso']), null);
  assert.equal(withBrandAttr([brand(['Sugar &amp; Crafts'])], 13, ['Sugar & Crafts ']), null);
  assert.equal(withBrandAttr([color], 13, []), null, 'no brand and no attribute: nothing to write');
  assert.deepEqual(withBrandAttr([color, brand(['Lusso'])], 13, []), [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }]);
  assert.deepEqual(withBrandAttr([brand(['Lusso', 'Old'])], 13, ['Lusso']), [{ id: 13, position: 2, visible: true, variation: false, options: ['Lusso'] }], 'an extra old name goes');
  assert.equal(withBrandAttr([color], null, ['Lusso']), null);
  assert.equal(withBrandAttr([color], 0, ['Lusso']), null);
  // names twice or empty are one
  assert.deepEqual(withBrandAttr([], 13, ['Lusso', ' lusso ', '']), [{ id: 13, position: 0, visible: true, variation: false, options: ['Lusso'] }]);
});

// the «الصور» sheet of «تعديل منتج» (Safwat 29 Nov — docs/superpowers/plans/2026-11-29-assistants-products.md): a product's images are media
// ids, or links to the site's own uploads (woo-sync checks the host); anything else refuses the field
test('images: ids (a repeated one once) or links to /wp-content/uploads/ images in their order; any other link refuses the field', async () => {
  const { cleanFields, EDIT_FIELDS, imageSrcs } = await import('../../supabase/functions/_shared/woo-products.js');
  const ok = cleanFields({ images: [{ id: 5 }, { id: 5 }, { src: 'https://ibtekr.club/wp-content/uploads/2026/11/vase-IBTKB0999-01.webp' }, 7] }, EDIT_FIELDS);
  assert.equal(ok.error, null);
  assert.deepEqual(ok.payload.images, [{ id: 5 }, { src: 'https://ibtekr.club/wp-content/uploads/2026/11/vase-IBTKB0999-01.webp' }, { id: 7 }]);
  assert.deepEqual(imageSrcs(ok.payload.images), ['https://ibtekr.club/wp-content/uploads/2026/11/vase-IBTKB0999-01.webp']);
  for (const bad of ['http://ibtekr.club/wp-content/uploads/a.webp', 'https://ibtekr.club/wp-content/plugins/a.webp', 'https://ibtekr.club/wp-content/uploads/../x.png',
    'https://ibtekr.club/wp-content/uploads/a.svg', 'https://ibtekr.club/wp-content/uploads/a.webp?x=1', 'javascript:alert(1)']) {
    assert.equal(cleanFields({ images: [{ src: bad }] }, EDIT_FIELDS).field, 'images', bad);
  }
  assert.equal(cleanFields({ images: Array.from({ length: 31 }, (_, i) => ({ id: i + 1 })) }, EDIT_FIELDS).field, 'images');
});

// ST33 (Safwat 30 Dec — the styles on 1,154 products; Claude's answer of 2 Jan 2027): the style goes through the brand's own write,
// one function for any global attribute, and the sheet's rows are matched to the site's own styles before anything is written.
const style = (options, extra = {}) => ({ id: 21, name: 'Style', slug: 'pa_style', position: 2, visible: true, variation: false, options, ...extra });

test('withTermAttr: the style attribute takes the names, the brand and the colour go back as the site returned them', () => {
  assert.deepEqual(withTermAttr([color, brand(['Lusso']), style(['Bohemian'])], 21, ['Rustic', 'Modern']), [
    { id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] },
    { id: 13, position: 2, visible: true, variation: false, options: ['Lusso'] },
    { id: 21, position: 2, visible: true, variation: false, options: ['Rustic', 'Modern'] },
  ]);
});

test('withTermAttr: already right → null (a different order is still right); an empty list takes the attribute off; a bad id → null', () => {
  assert.equal(withTermAttr([style(['Bohemian', 'Rustic'])], 21, ['Rustic', 'Bohemian']), null);
  assert.deepEqual(withTermAttr([color, style(['Bohemian'])], 21, []), [{ id: 12, position: 0, visible: true, variation: true, options: ['Red', 'Blue'] }]);
  assert.equal(withTermAttr([style(['Bohemian'])], 0, ['Rustic']), null);
});

test('withTermAttr: a custom attribute (no id) keeps its name, and a new style attribute goes last', () => {
  assert.deepEqual(withTermAttr([custom], 21, ['Vintage']), [
    { name: 'Care', position: 1, visible: false, variation: false, options: ['Dry clean'] },
    { id: 21, position: 1, visible: true, variation: false, options: ['Vintage'] },
  ]);
});

test('withBrandAttr is withTermAttr — one function, two names, the same answer', () => {
  const attrs = [color, brand(['Old'])];
  assert.deepEqual(withBrandAttr(attrs, 13, ['Lusso']), withTermAttr(attrs, 13, ['Lusso']));
});

test('styleUpdates: one update per product whose style changes; a product already right, a row without an id or a bad id is left out', () => {
  const rows = [
    { id: 1, attributes: [color, style(['Bohemian'])], styles: ['Bohemian'] }, // already right → left out
    { id: 2, attributes: [color, style(['Bohemian'])], styles: ['Rustic', 'Modern'] }, // changes
    { id: null, attributes: [color], styles: ['Rustic'] }, // no id → left out
    { id: -3, attributes: [color], styles: ['Rustic'] }, // bad id → left out
  ];
  assert.deepEqual(styleUpdates(rows, 21), [{ id: 2, attributes: withTermAttr(rows[1].attributes, 21, ['Rustic', 'Modern']) }]);
  assert.deepEqual(styleUpdates([], 21), []);
  assert.deepEqual(styleUpdates(rows, 0), []); // a bad attribute id → nothing to write
});

test('attrOptions: the attribute\'s options as the site has them, plain text; [] when the product has it not', () => {
  assert.deepEqual(attrOptions([color, style(['Rustic', 'Bohemian'])], 21), ['Rustic', 'Bohemian']);
  assert.deepEqual(attrOptions([color], 21), []);
  assert.deepEqual(attrOptions(undefined, 21), []);
  assert.deepEqual(attrOptions([color], 0), []);
});

// Claude's answer of 2 Jan 2027, point 9: a write whose answer was lost is checked on the site — and an attribute's id alone says
// nothing about its options (a style changed from «Bohemian» to «Rustic» keeps the id), so the options are what answers it
test('sameAttributes: the options answer an attribute write, not the id; order and letter forms aside; a custom one by its name', () => {
  const site = [color, style(['Rustic', 'Modern'])];
  assert.equal(sameAttributes(site, [{ id: 21, options: ['Modern', 'Rustic'] }]), true);
  assert.equal(sameAttributes(site, [{ id: 21, options: ['Bohemian'] }]), false, 'the same id, another style: not written');
  assert.equal(sameAttributes(site, [{ id: 21, options: ['Rustic', 'Modern', 'Vintage'] }]), false);
  assert.equal(sameAttributes([color], [{ id: 21, options: [] }]), true, 'taken off: no attribute = no options');
  assert.equal(sameAttributes([{ name: 'Care', options: ['Dry clean'] }], [{ id: null, name: 'care', options: ['dry  clean'] }]), true);
  assert.equal(sameAttributes([], []), true);
});

test('sameOtherAttrs: every attribute but the style, as a set — «nothing else changed» after the write', () => {
  const before = [color, brand(['Lusso']), style(['Bohemian'])];
  const after = [style(['Rustic']), { ...color, options: ['Blue', 'Red'] }, brand(['Lusso'])];
  assert.equal(sameOtherAttrs(before, after, 21), true, 'the style changed, the rest is the same (order aside)');
  assert.equal(sameOtherAttrs(before, [{ ...color, options: ['Red'] }, brand(['Lusso']), style(['Rustic'])], 21), false, 'the colour lost a name');
  assert.equal(sameOtherAttrs(before, [color, style(['Rustic'])], 21), false, 'the brand went');
  assert.deepEqual(otherAttrs([color, brand(['Lusso']), style(['Bohemian'])], 21), [{ id: 12, name: '', options: ['blue', 'red'] }, { id: 13, name: '', options: ['lusso'] }]);
});
