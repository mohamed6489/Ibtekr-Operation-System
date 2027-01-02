// SF-026 §26.2 · a picture's sizes as our own files name them: a width alone (`…-640.webp`), with the room kept by the
// original's own height — and a set still written the old way (`1200x900`) behaves exactly as it did.
import test from 'node:test';
import assert from 'node:assert/strict';
import { picture, sizesOf } from '../../storefront/ui/picture.js';
import { policyFor } from '../../storefront/server/respond.js';

const SRC = '/media/2027/09/bamboo-set-01-aaaaaaaa.webp';

test('26.2 · a width alone is a size, and the old shape still is one', () => {
  assert.deepEqual(sizesOf('1920 1280 960 640 320'), ['1920', '1280', '960', '640', '320']);
  assert.deepEqual(sizesOf('1200x900 800x600'), ['1200x900', '800x600']);
  assert.deepEqual(sizesOf('nonsense 640'), ['640']);
  assert.deepEqual(sizesOf(''), []);
});

test('26.2 · the page offers each width by its own number, and the room comes from the original', () => {
  // the set is written smallest first, as the shop writes it; the last one is the widest copy
  const html = picture({ src: SRC, set: '320 640 1280' }, { alt: 'طقم', sizes: '100vw' });
  assert.match(html, /srcset="[^"]*bamboo-set-01-aaaaaaaa\.webp 320w/);
  assert.match(html, /-1280\.webp 1280w/);
  assert.match(html, /-640\.webp 640w/);
  assert.match(html, /width="1280"/); // the widest copy that is not the original
  assert.match(html, /height="1280"/); // a width alone says nothing of the height, so the room is the width's own
});

test('26.2 · a set of one entry is one copy, and the old `WxH` shape keeps its numbers', () => {
  const html = picture({ src: SRC, set: '1920x1280' }, { alt: '', sizes: '50vw' });
  assert.match(html, /src="\/media\/2027\/09\/bamboo-set-01-aaaaaaaa-1920x1280\.webp"/);
  assert.match(html, /width="1920"/);
  assert.match(html, /height="1280"/);
});

test('26.7 · a page refuses a picture from anywhere else, and still loads the old site while it is there', () => {
  const plain = policyFor('home', {});
  assert.match(plain, /img-src 'self' data:/);
  assert.equal(/img-src[^;]*https:/.test(plain), false); // no «any host» any more
  const withOld = policyFor('home', { OLD_SITE: 'https://old.example' });
  assert.match(withOld, /img-src 'self' data: https:\/\/old\.example/);
  // the functions' origin is still added only for the kinds that call them
  assert.equal(/connect-src/.test(policyFor('home', { SUPABASE_URL: 'https://db.example' })), false);
  assert.match(
    policyFor('product', { SUPABASE_URL: 'https://db.example' }),
    /connect-src 'self' https:\/\/db\.example/,
  );
  // and a broken OLD_SITE is simply not there, not a broken policy
  assert.match(policyFor('home', { OLD_SITE: 'not a url' }), /img-src 'self' data:;/);
});
