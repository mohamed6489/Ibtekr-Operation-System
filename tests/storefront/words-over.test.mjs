// SF-038 §4 · the owner's words over the code's: a key changed in the panel is what the page says, the rest of the page
// is untouched, and a key the code does not have changes nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { over } from '../../storefront/words/over.js';
import { cartWords } from '../../storefront/words/cart.js';

const withMap = (map, run) => {
  const was = globalThis.IBWordOver;
  globalThis.IBWordOver = map;
  try {
    return run();
  } finally {
    globalThis.IBWordOver = was;
  }
};

test('38.4 · a changed word is the page’s word, and the rest of the tree is the code’s', () => {
  const plain = cartWords('en');
  const changed = withMap({ en: { 'cart.title': 'Basket', 'cart.steps[1]': 'Pay' } }, () => cartWords('en'));
  assert.equal(changed.title, 'Basket');
  assert.equal(changed.steps[1], 'Pay');
  assert.equal(changed.steps[0], plain.steps[0]);
  assert.equal(changed.total, plain.total);
});

test('38.4 · a key the code does not have changes nothing, and a language keeps to its own map', () => {
  const plain = cartWords('ar');
  const out = withMap({ ar: { 'cart.nope': 'x' }, en: { 'cart.title': 'Basket' } }, () => cartWords('ar'));
  assert.equal(out.title, plain.title);
  assert.equal(out.nope, undefined);
});

test('38.4 · with no map at all the tree comes back as the same object — a test or a cold page is untouched', () => {
  const one = cartWords('en');
  const two = cartWords('en');
  assert.deepEqual(one, two);
  assert.equal(over('cart', { a: 'b' }, 'en').a, 'b');
});
