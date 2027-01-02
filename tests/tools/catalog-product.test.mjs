// SF-025 §2/§3: the product request the store's screens send → what `shop_product_write` takes.
// The one difference from the WooCommerce request is `pictures`; the five extra fields are the system's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanProduct, slugOfName } from '../../supabase/functions/_shared/catalog-product.js';

const PICTURE = '11111111-1111-4111-8111-111111111111';

test('25.2 the request takes pictures as shop_media numbers and refuses images', () => {
  const good = cleanProduct({ fields: { name: 'Clutch', pictures: [PICTURE] } });
  assert.equal(good.error, null);
  assert.deepEqual(good.doc.fields.pictures, [PICTURE]);
  const bad = cleanProduct({ fields: { name: 'Clutch', images: [{ id: 5 }] } });
  assert.equal(bad.error, 'bad_field');
  assert.equal(bad.field, 'images');
});

test('25.2 the five fields the system adds are taken, and anything else is a bad field', () => {
  const good = cleanProduct({
    fields: {
      name: 'Clutch',
      slug: 'clutch-bag',
      tags: ['جلد', 'يد'],
      shipping_class: 'heavy',
      chosen_category: 11,
      attributes: [{ key: 'color', terms: [7, 8], variation: true }],
    },
  });
  assert.equal(good.error, null);
  assert.deepEqual(good.doc.fields.attributes, [{ key: 'color', terms: [7, 8], variation: true }]);
  assert.equal(good.doc.fields.slug, 'clutch-bag');
  assert.deepEqual(good.doc.fields.tags, ['جلد', 'يد']);
  assert.equal(cleanProduct({ fields: { name: 'x', price: 5 } }).field, 'price');
  assert.equal(cleanProduct({ fields: { name: 'x', pictures: ['not-a-number'] } }).field, 'pictures');
  assert.equal(cleanProduct({ fields: { name: 'x', slug: 'a b' } }).field, 'slug');
});

test('25.2 a sale price above the regular one is refused before anything is written', () => {
  assert.equal(
    cleanProduct({ fields: { name: 'x', regular_price: 500, sale_price: 600 } }).error,
    'sale_above_regular',
  );
  assert.equal(
    cleanProduct({ fields: { name: 'x', regular_price: 500, sale_price: 500 } }).error,
    'sale_above_regular',
  );
  assert.equal(cleanProduct({ fields: { name: 'x', regular_price: 500, sale_price: 400 } }).error, null);
});

test('25.8 the description is cleaned when it is saved, not when it is shown', () => {
  const out = cleanProduct({
    fields: { name: 'x', description: '<p onclick="steal()">hi</p><script>bad()</script><a href="http://x">l</a>' },
  });
  assert.equal(out.error, null);
  assert.ok(!/script|onclick/i.test(out.doc.fields.description), out.doc.fields.description);
  assert.equal(cleanProduct({ fields: { name: 'x', description: 'x'.repeat(60_000) } }).field, 'description');
});

test('25.2 the arabic name and slug travel with the product, and the slug is made from the name', () => {
  const out = cleanProduct({
    ar: { name: 'شنطة كلتش', slug: 'shanta-clutch', description: '<b>جلد</b>' },
    fields: { name: 'Clutch' },
  });
  assert.equal(out.error, null);
  assert.equal(out.doc.ar.slug, 'shanta-clutch');
  assert.equal(slugOfName('شنطة كلتش ٢'), 'شنطة-كلتش-٢');
  assert.equal(slugOfName('1 Bar Stool  '), '1-bar-stool');
  assert.equal(slugOfName('!!!'), 'product');
});

test('25.2 a variation carries its own price, stock and options, and the whole list is refused when one is wrong', () => {
  const out = cleanProduct({
    fields: { name: 'x' },
    variations: [{ regular_price: 300, options: { color: 'red' }, stock_quantity: 4 }],
  });
  assert.equal(out.error, null);
  assert.deepEqual(out.doc.variations, [{
    regular_price: 300,
    sale_price: '',
    manage_stock: false,
    stock_quantity: 4,
    stock_status: 'instock',
    options: { color: 'red' },
  }]);
  assert.equal(
    cleanProduct({ fields: { name: 'x' }, variations: [{ regular_price: 'abc', options: {} }] }).field,
    'variations',
  );
  assert.equal(cleanProduct({ fields: { name: 'x' }, variations: [{ regular_price: 5 }] }).field, 'variations');
});

test('25.2 the maker and the product number come as they are, and a bad one is refused', () => {
  const out = cleanProduct({
    id: '100000042',
    vendor_id: '00000000-0000-4000-8000-000000000001',
    fields: { name: 'x' },
  });
  assert.equal(out.doc.id, 100000042);
  assert.equal(out.doc.vendor_id, '00000000-0000-4000-8000-000000000001');
  assert.equal(cleanProduct({ id: 'abc' }).field, 'id');
  assert.equal(cleanProduct({ vendor_id: 'nope' }).field, 'vendor_id');
  assert.equal(cleanProduct({ fields: { name: 'x' } }).doc.id, null);
});

test('25.2 the product and the variation the system answers with carry the same keys as WooCommerce does', async () => {
  const { editView, variationView } = await import('../../supabase/functions/_shared/woo-products.js');
  const { editViewOf, variationViewOf } = await import('../../supabase/functions/_shared/catalog-product.js');
  // منتج ووكومرس زي ما بيوصل، ومنتج السيستم زي ما `shop_product_doc` بترجّعه — نفس الحقول
  const woo = editView({
    id: 125640,
    name: 'Clutch',
    sku: 'IBT-1',
    status: 'publish',
    type: 'simple',
    lang: 'en',
    translations: { en: 125640, ar: 125641 },
    permalink: 'https://ibtekr.club/product/clutch/',
    regular_price: '500',
    sale_price: '400',
    price: '400',
    manage_stock: true,
    stock_quantity: 3,
    stock_status: 'instock',
    backorders: 'no',
    low_stock_amount: 2,
    total_sales: 7,
    weight: '1',
    featured: false,
    categories: [{ id: 11, name: 'شنط' }],
    brands: [{ id: 4, name: 'ابتكر' }],
    images: [{ id: 9, src: 'https://x/y.webp', name: 'y' }],
    short_description: '<p>s</p>',
    description: '<p>d</p>',
    date_modified_gmt: '2027-01-01T00:00:00',
    store: { id: 3, shop_name: 'متجر' },
    attributes: [{ slug: 'pa_size', name: 'Size', options: ['M'] }],
  });
  const mine = editViewOf({
    id: 100000000,
    ar_id: 100000001,
    ids: { en: 100000000, ar: 100000001 },
    type: 'simple',
    permalink: '/product/clutch/',
    modified: '2027-01-01T00:00:00',
    total_sales: 7,
    photos: [{ id: '9', src: 'https://x/y.webp', name: 'y' }],
    sizes: ['M'],
    fields: {
      name: 'Clutch',
      sku: 'IBT-1',
      status: 'publish',
      regular_price: 500,
      sale_price: 400,
      manage_stock: true,
      stock_quantity: 3,
      stock_status: 'instock',
      backorders: 'no',
      low_stock_amount: 2,
      weight: '1',
      featured: false,
      categories: [11],
      brands: [4],
      short_description: '<p>s</p>',
      description: '<p>d</p>',
      seo_title: '',
      seo_description: '',
    },
  });
  assert.deepEqual(Object.keys(mine).sort(), Object.keys(woo).sort());
  const wooVar = variationView({
    id: 5,
    sku: 'IBT-1-M',
    attributes: [{ name: 'Size', option: 'M' }],
    regular_price: '500',
    sale_price: '',
    price: '500',
    manage_stock: false,
    stock_quantity: null,
    stock_status: 'instock',
    backorders: 'no',
    image: { src: 'https://x/y.webp' },
  });
  const mineVar = variationViewOf({
    id: 100000010,
    sku: 'IBT-1-M',
    regular_price: 500,
    sale_price: '',
    manage_stock: false,
    stock_quantity: null,
    stock_status: 'instock',
    options: { Size: 'M' },
  });
  assert.deepEqual(Object.keys(mineVar).sort(), Object.keys(wooVar).sort());
  assert.deepEqual(mineVar.attributes, [{ name: 'Size', option: 'M' }]);
});
