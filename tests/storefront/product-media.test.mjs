// SF-026 §26.2 · the product page keeps the room a picture needs, from `shop_media`'s own numbers: one extra read, kept a
// minute by the door, and a picture with no row (or a set the shop already wrote) is left exactly as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../storefront/pages/product.js';

const IMAGE = '/media/2027/01/bamboo-set-0123abcd.webp';

const productOf = (images) => ({ id: 101, name: 'طقم البامبو', images });

function readerOf({ images, rows, seen }) {
  return async (name, args) => {
    seen.push({ name, args });
    if (name === 'sf_product') return productOf(images);
    if (name === 'sf_media') return rows;
    return null;
  };
}

test('26.2 · the room comes from the row, and a picture with no row is left alone', async () => {
  const seen = [];
  const rows = { [IMAGE]: { w: 1280, h: 853, alt_ar: 'طقم', alt_en: 'set' } };
  const images = [{ src: IMAGE, set: '' }, { src: '/media/2027/01/other-0123abcd.webp', set: '900x600' }];
  const out = await load({ read: readerOf({ images, rows, seen }), id: 101, lang: 'ar' });
  assert.equal(out.images[0].set, '1280x853');
  assert.equal(out.images[1].set, '900x600'); // a set the shop wrote is not touched
  const asked = seen.find((one) => one.name === 'sf_media');
  assert.deepEqual(asked.args.paths, [IMAGE, '/media/2027/01/other-0123abcd.webp']);
  // the address is what the page carries; the read is asked by the path
  const withDomain = await load({
    read: readerOf({ images: [{ src: 'https://ibtekr.club' + IMAGE }], rows, seen: [] }),
    id: 101,
    lang: 'ar',
  });
  assert.equal(withDomain.images[0].set, '1280x853');
});

test('26.2 · no pictures of ours, no read at all', async () => {
  const seen = [];
  const out = await load({
    read: readerOf({ images: [{ src: 'https://elsewhere.example/a.jpg', set: '' }], rows: {}, seen }),
    id: 101,
    lang: 'ar',
  });
  assert.equal(seen.filter((one) => one.name === 'sf_media').length, 0);
  assert.equal(out.images[0].set, '');
});

test('26.2 · a read that fails leaves the page as it was, not broken', async () => {
  const read = async (name) => {
    if (name === 'sf_product') return productOf([{ src: IMAGE, set: '640x427' }]);
    throw new Error('the data is down');
  };
  const out = await load({ read, id: 101, lang: 'ar' });
  assert.equal(out.images[0].set, '640x427');
});

test('26.2 · a row with no numbers is not turned into a square', async () => {
  const seen = [];
  const rows = { [IMAGE]: { w: null, h: null } };
  const out = await load({ read: readerOf({ images: [{ src: IMAGE, set: '' }], rows, seen }), id: 101, lang: 'ar' });
  assert.equal(out.images[0].set, '');
});
