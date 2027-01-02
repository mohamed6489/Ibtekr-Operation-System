// SF-014 §1: the mirror keeps the product's pictures with their sizes, and the mirror is skipped — not broken — on a
// database that has not had 0454 yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mirrorRowsOf } from '../../supabase/functions/_shared/woo-write.js';

const U = 'https://shop.test/wp-content/uploads/2026/12/';
const ctx = { now: () => '2026-12-30T00:00:00Z' };
const one = (p) =>
  mirrorRowsOf(ctx, [{ id: 7, status: 'publish', date_modified_gmt: '2026-12-01T10:00:00', ...p }]).get(7);

test("a product's pictures: src, alt and the sizes when the payload has them", () => {
  const row = one({
    images: [
      {
        src: U + 'a.webp',
        alt: 'A &amp; B',
        sizes: { full: { width: 1051, height: 1199 }, thumb: { width: 190, height: 217 } },
      },
      { src: U + 'b.webp', alt: null },
      { src: ' ' },
    ],
  });
  assert.deepEqual(row.pictures, [
    { src: U + 'a.webp', set: '1051x1199 190x217', alt: 'A & B' },
    { src: U + 'b.webp', set: null, alt: null },
  ]);
});

test('no sizes in the payload: the picture is kept with no set rather than an invented one', () => {
  assert.deepEqual(one({ images: [{ src: U + 'c.webp' }] }).pictures, [{ src: U + 'c.webp', set: null, alt: null }]);
  assert.deepEqual(one({ images: [] }).pictures, []);
  assert.deepEqual(one({}).pictures, []);
});

test('a srcset that already is sizes is kept; one that is not is dropped', () => {
  assert.equal(one({ images: [{ src: U + 'd.webp', srcset: '400x457 190x217' }] }).pictures[0].set, '400x457 190x217');
  assert.equal(one({ images: [{ src: U + 'd.webp', srcset: `${U}d-400x457.webp 400w` }] }).pictures[0].set, null);
});

test('the mirror is skipped, not broken, on a database without 0454: a read that fails on the pictures column', async () => {
  const { mirrorReady } = await import('../../supabase/functions/_shared/woo-write.js');
  const asked = [];
  const db = (answer) => ({
    from: (t) => ({
      select: (cols) => {
        asked.push([t, cols]);
        return { limit: async () => answer };
      },
    }),
  });
  assert.equal(
    await mirrorReady({ db: db({ error: { message: 'column sf_products.pictures does not exist' } }) }),
    false,
  );
  assert.match(asked[0][1], /pictures/);
  assert.equal(await mirrorReady({ db: db({ error: null }) }), true);
  const once = {
    sfMirror: true,
    db: {
      from: () => {
        throw new Error('read again');
      },
    },
  };
  assert.equal(await mirrorReady(once), true);
  const throwing = {
    db: {
      from: () => {
        throw new Error('no table');
      },
    },
  };
  assert.equal(await mirrorReady(throwing), false);
});
