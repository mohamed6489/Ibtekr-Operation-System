// SF-040 · كلام شاشة الكلمات: كل مفتاح ليها جملتين، والشاشة ماتكتبش نص بنفسها.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sayTerm, TAX_WORDS, taxLabel, TERM_WORDS } from '../../app/js/pages/product-terms-words.js';

test('40.2 every word of the terms screen is a sentence in both languages', () => {
  for (const [key, one] of Object.entries(TERM_WORDS)) {
    assert.equal(typeof one.ar, 'string', `${key} has no Arabic`);
    assert.equal(typeof one.en, 'string', `${key} has no English`);
    assert.ok(one.ar.trim().length > 0 && one.en.trim().length > 0, `${key} is empty in one language`);
    assert.notEqual(one.ar, one.en, `${key} is the same in both`);
  }
});

test('40.2 an unknown key says itself rather than nothing', () => {
  assert.equal(sayTerm('nope', 'ar'), 'nope');
  assert.equal(sayTerm('merge', 'en'), 'Make them one');
  assert.equal(sayTerm('merge', 'ar'), 'خلّيهم واحدة');
});

test('40.2 a property says its own name, and one we do not know says itself', () => {
  assert.equal(taxLabel('pa_color', 'ar'), 'اللون');
  assert.equal(taxLabel('pa_size', 'ar'), 'المقاس');
  assert.equal(taxLabel('pa_style', 'en'), 'Style');
  assert.equal(taxLabel('pa_material', 'ar'), 'pa_material');
  assert.equal(taxLabel(null, 'ar'), '');
  for (const [key, one] of Object.entries(TAX_WORDS)) {
    assert.ok(one.ar.trim() && one.en.trim(), `${key} is empty in one language`);
    assert.notEqual(one.ar, one.en, `${key} is the same in both`);
  }
});
