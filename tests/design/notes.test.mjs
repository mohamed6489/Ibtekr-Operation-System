// The five alerts before the cart (P5): each one fires on its own fact, and each one stays quiet when its fact is not there — an empty
// face is not a cut, and a cup nobody touched is not a weak photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boxOf, fixNote, isCut, notesFor, notesForSheet, NOTE_KINDS, NOTE_TEXT } from '../../design/js/notes.js';

const AREA = { id: 'a1', w: 205, h: 90 };
const sheet = (objs, extra = {}) => ({ id: 'a1', w: 205, h: 90, bg: '#FFF7EF', objs, ...extra });
const photo = (over = {}) => ({ id: 'p1', k: 'photo', x: 100, y: 45, w: 60, h: 40, p: '00000000-0000-4000-8000-000000000001', ...over });
const text = (over = {}) => ({ id: 't1', k: 'text', x: 100, y: 45, z: 12, t: 'كل سنة', f: 'cairo', ...over });
const kinds = (notes) => notes.map((x) => x.k).sort();

test('empty: a face with nothing on it says so, and it is a warning, not a stop', () => {
  const notes = notesForSheet({ doc: sheet([]), area: AREA });
  assert.deepEqual(kinds(notes), ['empty']);
  assert.equal(notes[0].level, 'warning');
  assert.equal(notes[0].fix, 'templates');
});

test('empty: a face with one thing on it is not empty', () => {
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([text()]), area: AREA })), []);
});

test('untouched: the product’s own first template, alone and as it came, is «untouched»', () => {
  const art = { id: 'a1x', k: 'art', x: 102.5, y: 45, w: 200, h: 88, tpl: 'mug-party' };
  const notes = notesForSheet({ doc: sheet([art]), area: AREA, shape: { first: 'mug-party' } });
  assert.deepEqual(kinds(notes), ['untouched']);
  assert.equal(notes[0].level, 'warning');
});

test('untouched: the template moved or resized is still the template — a word of the customer’s is what makes it theirs', () => {
  const art = { id: 'a1x', k: 'art', x: 130, y: 45, w: 60, h: 40, tpl: 'mug-party' };
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([art]), area: AREA, shape: { first: 'mug-party' } })), ['untouched']);
  const withWord = { ...art, x: 102.5 };
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([withWord, text()]), area: AREA, shape: { first: 'mug-party' } })), []);
  // a picture of their own, too
  const withPhoto = { ...art, x: 102.5 };
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([withPhoto, photo()]), area: AREA })), []);
});

test('untouched: a design with a different template is not untouched, and one moved away from the template is not either', () => {
  const art = { id: 'a1x', k: 'art', x: 102.5, y: 45, w: 200, h: 88, tpl: 'mug-arches' };
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([art]), area: AREA, shape: { first: 'mug-party' } })), []);
  // a template's own over-layer rides with it (a fresh design is the drawing and its over-drawing)
  const over = { ...art, tpl: 'mug-party', over: true };
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([over]), area: AREA, shape: { first: 'mug-party' } })), ['untouched']);
  // with the template's own objects handed in, one of them moved is the customer's work
  const tplObjs = [{ id: 'x', k: 'art', tpl: 'mug-party', x: 102.5, y: 45, w: 200, h: 88 }];
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([tplObjs[0]]), area: AREA, shape: { first: 'mug-party' }, pristine: tplObjs })), ['untouched']);
  const moved = [{ ...tplObjs[0], x: 130, y: 45, w: 60, h: 40 }];
  assert.deepEqual(kinds(notesForSheet({ doc: sheet(moved), area: AREA, shape: { first: 'mug-party' }, pristine: tplObjs })), []);
});

test('cut: an object whose box hangs over the paper is an error, and «صلّحها» puts it back inside', () => {
  const out = photo({ x: 5, w: 80 });
  const notes = notesForSheet({ doc: sheet([out]), area: AREA });
  assert.deepEqual(kinds(notes), ['cut']);
  assert.equal(notes[0].level, 'error');
  assert.equal(notes[0].fix, 'clamp');
  const fixed = fixNote(notes[0], sheet([out]), AREA);
  assert.equal(isCut(fixed.objs[0], AREA), false);
  assert.equal(fixed.objs[0].w, 80, 'the picture is moved, not shrunk');
});

test('cut: an object that sits inside the paper is not cut — and an empty face is never cut', () => {
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([photo()]), area: AREA })), []);
  assert.equal(notesForSheet({ doc: sheet([]), area: AREA }).some((x) => x.k === 'cut'), false);
  // a turned object is measured by its turned corners, not by its own box
  const turned = text({ a: 45, mw: 60, z: 10, x: 100, y: 45 });
  assert.equal(isCut(turned, AREA), false);
  const corner = text({ a: 45, mw: 60, z: 10, x: 3, y: 3 });
  assert.equal(isCut(corner, AREA), true);
});

test('weak: a picture with fewer pixels than its place needs is a warning, and a sharp one is not', () => {
  const small = { '00000000-0000-4000-8000-000000000001': { w: 120, h: 80 } };
  const big = { '00000000-0000-4000-8000-000000000001': { w: 2400, h: 1600 } };
  const notes = notesForSheet({ doc: sheet([photo()]), area: AREA, px: small, shape: { dpi: 300 } });
  assert.deepEqual(kinds(notes), ['weak']);
  assert.equal(notes[0].level, 'warning');
  assert.equal(notes[0].fix, 'photos');
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([photo()]), area: AREA, px: big, shape: { dpi: 300 } })), []);
  // an unknown pixel size is not a blur: nothing is said about it
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([photo()]), area: AREA, px: {}, shape: { dpi: 300 } })), []);
});

test('weak: a cup nobody touched raises «untouched», never «weak»', () => {
  const art = { id: 'a1x', k: 'art', x: 102.5, y: 45, w: 200, h: 88, tpl: 'mug-party' };
  const notes = notesForSheet({ doc: sheet([art]), area: AREA, shape: { first: 'mug-party', dpi: 300 } });
  assert.deepEqual(kinds(notes), ['untouched']);
});

test('unreadable: words under two millimetres are an error, and «صلّحها» asks for bigger words', () => {
  const notes = notesForSheet({ doc: sheet([text({ z: 1.2 })]), area: AREA });
  assert.deepEqual(kinds(notes), ['unreadable']);
  assert.equal(notes[0].level, 'error');
  assert.equal(notes[0].fix, 'bigger');
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([text({ z: 12 })]), area: AREA })), []);
});

test('unreadable: a font the product does not have is an error, and a font it has is not', () => {
  const missing = notesForSheet({ doc: sheet([text({ f: 'nope' })]), area: AREA, shape: { fonts: ['cairo', 'aref'] } });
  assert.deepEqual(kinds(missing), ['unreadable']);
  assert.equal(missing[0].fix, 'font');
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([text({ f: 'cairo' })]), area: AREA, shape: { fonts: ['cairo', 'aref'] } })), []);
});

test('the six kinds are the server’s own, each has a sentence in both languages, and every note is one of them', () => {
  assert.deepEqual(NOTE_KINDS, ['weak', 'empty', 'untouched', 'cut', 'unreadable', 'hole']);
  for (const k of NOTE_KINDS) {
    assert.equal(typeof NOTE_TEXT.ar[k], 'string');
    assert.equal(typeof NOTE_TEXT.en[k], 'string');
  }
  const all = notesFor({ doc: { v: 3, active: 'v1', variants: [{ id: 'v1', areas: [sheet([]), sheet([photo({ x: 2, w: 90 })])] }] }, areas: [AREA], shape: {} });
  assert.deepEqual(all.map((x) => x.k).sort(), ['cut', 'empty']);
  assert.deepEqual(all.map((x) => x.area), ['a1', 'a1']);
  assert.equal(boxOf({ k: 'photo', x: 10, y: 10, w: 4, h: 4 }).l, 8);
});

test('a photo place with no photo is said, and the settings make any note a stop, a word or nothing', () => {
  const frame = { id: 'f1', k: 'frame', x: 50, y: 50, w: 40, h: 40, a: 0, sh: 'rect' };
  const one = (rules) => notesFor({ doc: { v: 3, active: 'v1', variants: [{ id: 'v1', areas: [sheet([frame, photo({ x: 2, w: 90 })])] }] }, areas: [AREA], shape: {}, rules }).map((x) => [x.k, x.level]);
  assert.deepEqual(one(null).sort(), [['cut', 'error'], ['hole', 'warning']]);
  assert.deepEqual(one({ warn: { hole: 'stop', out: 'tell' } }).sort(), [['cut', 'warning'], ['hole', 'error']]);
  assert.deepEqual(one({ warn: { hole: 'off', out: 'off' } }), []);
});
