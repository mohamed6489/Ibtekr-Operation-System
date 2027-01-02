// The answers an order carries, drawn on the page the customer reads back: the field's label in the page's language,
// and the value as it was given — a word, a size, and a photo answer as how many there are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { labelOf, valueOf } from '../../storefront/src/js/answers.js';

test("the label is the field's own, in the page's language, and its name when the shop has none", () => {
  const answer = { field: 'size', label: { ar: 'مقاسك', en: 'Your size' }, value: {} };
  assert.equal(labelOf(answer, 'ar'), 'مقاسك');
  assert.equal(labelOf(answer, 'en'), 'Your size');
  assert.equal(labelOf({ field: 'note', value: 'x' }, 'ar'), 'note', 'a field with no label says its name');
  assert.equal(
    labelOf({ field: 'note', label: { en: 'Note' }, value: 'x' }, 'ar'),
    'Note',
    'and falls back to the other language',
  );
});

test('the value is a word as it is, a size as its parts, and a photo answer as its count', () => {
  assert.equal(valueOf('سلمى'), 'سلمى');
  const ar = (key) => ({ length: 'الطول', width: 'العرض' }[key] || '');
  assert.equal(valueOf({ length: 1200, width: 200 }), 'length 1200 · width 200', 'a key with no words stays a key');
  assert.equal(valueOf({ length: 1200, width: 200 }, ar), 'الطول 1200 · العرض 200', "the page's own words");
  assert.equal(valueOf({ width: 200, length: 1200 }, ar), 'الطول 1200 · العرض 200', 'and always length first');
  assert.equal(valueOf(['a', 'b', 'c']), '3');
  assert.equal(valueOf(null), '');
  assert.equal(valueOf(''), '');
});
