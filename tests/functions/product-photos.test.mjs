import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photosOf, PHOTO_MAX } from '../../supabase/functions/_shared/woo-write.js';
import { THUMBS_MAX, WHOLE_MAX, thumbUrls, wholeCandidates } from '../../supabase/functions/_shared/site-image.js';

// the product a photo is of (0290 — docs/superpowers/plans/2026-12-23-product-photo-search.md): what the mirror keeps of a product's photos, and
// which copy of a photo is read to know what is in it
const U = 'https://shop.test/wp-content/uploads/2026/12/';

test('a product\'s photos: https only, each once, in the site\'s order; none read = []; a variation has none of its own; no list in the answer = not read (null)', () => {
  assert.deepEqual(photosOf({ type: 'simple', images: [{ src: U + 'b.webp' }, { src: ' ' + U + 'a.webp ' }, { src: U + 'b.webp' }, { src: 'http://shop.test/x.webp' }, {}, null, { src: U + 'x'.repeat(500) }] }), [U + 'b.webp', U + 'a.webp']);
  assert.deepEqual(photosOf({ type: 'simple', images: [] }), []); assert.deepEqual(photosOf({ type: 'variation', image: { src: U + 'v.webp' } }), []);
  assert.equal(photosOf({ type: 'simple' }), null); assert.equal(photosOf(null), null);
  assert.equal(photosOf({ images: Array.from({ length: 50 }, (_, i) => ({ src: U + i + '.webp' })) }).length, PHOTO_MAX);
});

test('the copy read is the whole photo: «medium» by its shape (7:8 first), the original next, the one cut square last; a sized name as it is', () => {
  const at = (n) => wholeCandidates(new URL(U + n)).map((x) => x.slice(U.length));
  assert.equal(at('rug.webp')[0], 'rug-263x300.webp'); assert.ok(at('rug.webp').includes('rug-300x263.webp')); assert.deepEqual(at('rug.webp').slice(-2), ['rug.webp', 'rug-300x300.webp']);
  assert.ok(!at('rug.webp').some((x) => /150x150/.test(x))); assert.deepEqual(at('rug-430x491.webp'), ['rug-430x491.webp']);
});

test('24 of the whole photos in a request, 12 of the small ones', () => {
  const L = (n) => Array.from({ length: n }, (_, i) => U + i + '.webp');
  assert.equal(thumbUrls(L(THUMBS_MAX)).length, 12); assert.equal(thumbUrls(L(THUMBS_MAX + 1)), null); assert.equal(thumbUrls(L(WHOLE_MAX), WHOLE_MAX).length, 24); assert.equal(thumbUrls(L(WHOLE_MAX + 1), WHOLE_MAX), null);
});
