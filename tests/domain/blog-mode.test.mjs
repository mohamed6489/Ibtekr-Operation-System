// SF-023 §4 · the blog's mode: absent means `woo` (nothing changes today), `system` is a setting someone sets on purpose,
// and on `system` the article becomes a page document of ours — one prose block per language, the address from the slug.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isSystem, modeOf, pageDocOf, pathOf } from '../../supabase/functions/_shared/blog-mode.js';
import { readFileSync } from 'node:fs';

const S = (() => {
  const src = readFileSync(new URL('../../storefront/lib/doc-shapes.js', import.meta.url), 'utf8');
  return new Function(src + '\nreturn globalThis.IBDocShapes;')();
})();

test('23.3 · absent is woo, and only an explicit system is system', () => {
  assert.equal(modeOf(null), 'woo');
  assert.equal(modeOf({}), 'woo');
  assert.equal(modeOf({ data: {} }), 'woo');
  assert.equal(modeOf({ data: { site_mode: '' } }), 'woo');
  assert.equal(modeOf({ data: { site_mode: 'woo' } }), 'woo');
  assert.equal(modeOf({ data: { site_mode: ' System ' } }), 'system');
  assert.equal(modeOf({ site_mode: 'system' }), 'system');
  assert.equal(isSystem('system'), true);
  assert.equal(isSystem('woo'), false);
});

test('23.3 · an article becomes a page document the shape accepts', () => {
  const piece = {
    id: 'p1',
    kind: 'مقال',
    langs: {
      en: {
        title: 'How we pack a lamp',
        slug: 'how-we-pack-a-lamp',
        description: 'packing',
        cover: { path: 'a/b.jpg', src: '/media/2027/01/lamp-0123abcd.webp', set: '1280x853' },
        rich: [{ p: ['we wrap it twice'] }],
      },
      ar: { title: 'إزاي بنزم القنديل', slug: 'how-we-pack', rich: [{ p: ['بنلفه مرتين'] }] },
    },
  };
  const doc = pageDocOf(piece, { no: 1001, day: '2027-01-01', topic: 'تغليف' });
  assert.equal(doc.both.path, '/blog/how-we-pack-a-lamp/');
  assert.equal(doc.both.image, '/media/2027/01/lamp-0123abcd.webp'); // an address; its sizes come from shop_media at read time
  assert.equal(doc.en.blocks[0].kind, 'prose');
  assert.equal(doc.ar.title, 'إزاي بنزم القنديل');
  // the page's own shape accepts it — the same rule the panel and the database use
  assert.equal(
    S.ok('page', { both: doc.both, en: doc.en, ar: doc.ar }),
    null,
    JSON.stringify(S.ok('page', { both: doc.both, en: doc.en, ar: doc.ar })),
  );
  assert.equal(pathOf('ar', 'how-we-pack'), '/ar/blog/how-we-pack/');
});

test('23.3 · a language with no title is left out rather than invented', () => {
  const doc = pageDocOf({ langs: { en: { title: 'Only English', slug: 'only-en' } } }, { no: 1002 });
  assert.equal(doc.en.title, 'Only English');
  assert.deepEqual(doc.ar, {});
  assert.equal(S.ok('page', { both: doc.both, en: doc.en }), null);
});
