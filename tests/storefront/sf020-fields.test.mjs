// SF-020 · the answers to a product's fields: the eight sizes of the old site priced and accepted, fifteen wrong
// answers refused with the word that says why, and a letter count that counts the way the eye does. The same file is
// supabase/functions/_shared/fields.js, so what the screen refuses the server refuses with the same word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const fieldsBox = {};
fieldsBox.globalThis = fieldsBox;
runInNewContext(readFileSync(new URL('../../storefront/lib/fields.js', import.meta.url), 'utf8'), fieldsBox);
const { check, whyOf, lengthOf } = fieldsBox.IBFields;
const fixture = JSON.parse(readFileSync(new URL('../fixtures/fields-2026-12.json', import.meta.url), 'utf8'));
const { size, name, photo } = fixture.fields;

test("20.2 · the eight sizes of the old site are accepted, and their price is the fixture's", () => {
  assert.equal(fixture.area.length, 8, 'the fixture carries eight sizes');
  for (const one of fixture.area) {
    const answer = { length: one.length, width: one.width };
    assert.equal(check(size, answer), null, JSON.stringify(answer) + ' is an answer the shop takes');
    assert.equal(whyOf(size, answer), null);
    assert.ok(one.unit >= 0, 'every size has a price of its own');
  }
  // the bounds are the field's own: 1..2000 by 1..300 centimetres
  for (const one of [{ length: 0, width: 100 }, { length: 2001, width: 100 }, { length: 100, width: 301 }]) {
    assert.equal(whyOf(size, one), 'answer.size', JSON.stringify(one) + " is out of the field's bounds");
  }
});

test('20.3 · fifteen wrong answers, each with the word that says why', () => {
  const number = { kind: 'number', required: true, least: 1, most: 10 };
  const choice = { kind: 'choice', required: true, options: ['a', 'b'] };
  const wrong = [
    [name, '', 'answer.required'],
    [name, '   ', 'answer.required'],
    [name, 'ابجد هوز حطي كلمن', 'answer.long'],
    [name, 12, 'answer'],
    [size, { length: 0, width: 100 }, 'answer.size'],
    [size, { length: 100, width: 400 }, 'answer.size'],
    [size, { length: 100, width: 100, extra: 1 }, 'answer.size'],
    [size, '١٠٠×١٥٠', 'answer.size'],
    [size, { length: '100', width: 150 }, 'answer.size'],
    [photo, [], 'answer.required'],
    [photo, ['a.b', 'c.d', 'e.f', 'g.h', 'i.j', 'k.l'], 'answer.count'],
    [photo, [''], 'answer'],
    [number, 0, 'answer.number'],
    [number, 99, 'answer.number'],
    [choice, 'nope', 'answer.choice'],
  ];
  assert.equal(wrong.length, 15);
  for (const [field, value, word] of wrong) {
    assert.equal(whyOf(field, value), word, JSON.stringify(value) + ' → ' + word);
    assert.equal(check(field, value), 'answer', 'the plain check refuses it too: ' + JSON.stringify(value));
  }
});

test('20.3 · the good answers are good, and an optional field left empty is not a refusal', () => {
  assert.equal(whyOf(name, 'سلمى'), null);
  assert.equal(whyOf(photo, ['a.b']), null);
  assert.equal(whyOf({ ...name, required: false }, ''), null);
  assert.equal(whyOf({ ...photo, required: false }, []), null);
  assert.equal(check({ ...name, required: false }, ''), null);
});

test('20.3 · the letters are counted the way the eye sees them: an emoji is one, a family is one', () => {
  assert.equal(lengthOf('سلمى'), 4);
  assert.equal(lengthOf('🙂'), 1);
  assert.equal(lengthOf('👨‍👩‍👧'), 1, 'a joined family emoji is one letter');
  assert.equal(lengthOf('سلمى 🙂'), 6, 'the space counts too');
  // the count is the field's own measure: ten letters of emoji fit a field whose most is ten
  assert.equal(whyOf({ kind: 'text', required: true, least: 1, most: 2 }, '🙂🙂'), null);
  assert.equal(whyOf({ kind: 'text', required: true, least: 1, most: 2 }, '🙂🙂🙂'), 'answer.long');
});

test('20.3 · the two copies of the file are one file', () => {
  const lib = readFileSync(new URL('../../storefront/lib/fields.js', import.meta.url), 'utf8');
  const shared = readFileSync(new URL('../../supabase/functions/_shared/fields.js', import.meta.url), 'utf8');
  assert.equal(lib, shared, 'lib/fields.js and _shared/fields.js are byte for byte');
});
