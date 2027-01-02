// SF-023 §2 · the page's blocks: every block is an object with a known `type` and the rest against that type's own shape,
// so a new block is a shape here and a drawing beside it — not a new screen. And the page's own shape: an address, a
// title in each language, and blocks that follow the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE, extraSql, later, sql } from '../../tools/storefront/shapes.mjs';

const S = (() => {
  const src = readFileSync(new URL('../../storefront/lib/doc-shapes.js', import.meta.url), 'utf8');
  return new Function(src + '\nreturn globalThis.IBDocShapes;')();
})();

const pageOf = (over = {}) => ({
  both: { path: '/about-us' },
  en: { title: 'About us', blocks: [{ kind: 'prose', title: 'Who we are', rich: 'we make things' }] },
  ar: { title: 'من نحن', blocks: [{ kind: 'prose', title: 'مين احنا', rich: 'بنعمل حاجات' }] },
  ...over,
});

test('23.2 · the page shape: an address, a title in each language, and blocks', () => {
  assert.equal(S.ok('page', pageOf()), null);
  assert.equal(S.ok('page', pageOf({ both: {} })).path, 'both.path'); // no address
  assert.equal(S.ok('page', pageOf({ en: { blocks: [] } })).path, 'en.title'); // no title
  assert.equal(S.ok('page', pageOf({ both: { path: '/about-us', nope: 1 } })).path, 'both.nope');
});

test('23.2 · every block type has a shape, and an unknown one is refused by name', () => {
  assert.ok(S.BLOCK_TYPES.length >= 19, S.BLOCK_TYPES.join(','));
  for (
    const kind of [
      'banner',
      'tiles',
      'products',
      'brands',
      'story',
      'club',
      'posts',
      'photos',
      'prose',
      'feature',
      'points',
      'team',
      'look',
      'video',
      'quotes',
      'faq',
      'form',
      'coupons',
      'imagine',
    ]
  ) {
    assert.ok(S.BLOCK_TYPES.includes(kind), kind);
  }
  const bad = (blocks) => S.ok('page', pageOf({ en: { title: 'x', blocks } })).path;
  assert.equal(bad([{ kind: 'nope' }]), 'en.blocks[0].kind');
  assert.equal(bad([{ kind: 'prose', nope: 1 }]), 'en.blocks[0].nope'); // a field the block does not have
  assert.equal(bad([{ kind: 'video' }]), 'en.blocks[0].id'); // a required field
  assert.equal(
    S.ok('page', pageOf({ en: { title: 'x', blocks: [{ kind: 'faq', groups: [{ items: [{ q: 'why' }] }] }] } })),
    null,
  ); // nested blocks are fine
  assert.equal(bad([{ kind: 'look', pic: 'https://elsewhere.example/x.jpg' }]), 'en.blocks[0].pic'); // a picture of ours
  assert.equal(bad('nope'), 'en.blocks');
});

test('23.7 · a coupon block holds a count and words, not codes', () => {
  assert.equal(S.ok('page', pageOf({ en: { title: 'x', blocks: [{ kind: 'coupons', most: 6 }] } })), null);
  assert.equal(
    S.ok('page', pageOf({ en: { title: 'x', blocks: [{ kind: 'coupons', codes: ['TEN'] }] } })).path,
    'en.blocks[0].codes',
  );
});

test('0478 is never rewritten, and every kind the rule knows reaches a migration', () => {
  assert.deepEqual(BASE, ['contact', 'look', 'menus', 'texts']);
  const extra = later();
  assert.ok(extra.includes('page'));
  // what the tool writes for the later kinds is exactly the file in the repo
  assert.equal(
    readFileSync(new URL('../../supabase/migrations/0483_shop_page_shapes.sql', import.meta.url), 'utf8'),
    extraSql(extra, '0483'),
  );
  // and every kind is in one of the two files
  const one = readFileSync(new URL('../../supabase/migrations/0478_shop_shapes.sql', import.meta.url), 'utf8');
  const two = readFileSync(new URL('../../supabase/migrations/0483_shop_page_shapes.sql', import.meta.url), 'utf8');
  for (const kind of Object.keys(S.SHAPES)) {
    assert.ok(one.includes("('" + kind + "'") || two.includes("('" + kind + "'"), kind);
  }
  assert.equal(one, sql()); // and 0478 still matches its own tool run
});
