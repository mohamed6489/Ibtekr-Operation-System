// The alerts before the cart (P5, and decision 53: the prototype's own): each one fires on its own fact, and each one stays quiet when its
// fact is not there — an empty face is not a cut, and a cup nobody touched is not a weak photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boxOf, fixNote, isCut, notesFor, notesForSheet, noteText, NOTE_KINDS, NOTE_TEXT, safeOf } from '../../design/js/notes.js';
import { NOTE_KINDS as SERVER_KINDS } from '../../supabase/functions/_shared/design-doc.js';

const AREA = { id: 'a1', w: 205, h: 90 };
const sheet = (objs, extra = {}) => ({ id: 'a1', w: 205, h: 90, bg: '#FFF7EF', objs, ...extra });
const photo = (over = {}) => ({ id: 'p1', k: 'photo', x: 100, y: 45, w: 60, h: 40, p: '00000000-0000-4000-8000-000000000001', ...over });
const text = (over = {}) => ({ id: 't1', k: 'text', x: 100, y: 45, z: 12, t: 'كل سنة', f: 'cairo', ...over });
const kinds = (notes) => notes.map((x) => x.k).sort();

test('empty: a face with nothing on it stops the order, whatever the settings say — as in the prototype (decision 53)', () => {
  const notes = notesForSheet({ doc: sheet([]), area: AREA });
  assert.deepEqual(kinds(notes), ['empty']);
  assert.equal(notes[0].level, 'error');
  assert.equal(notes[0].fix, 'templates');
  assert.equal(notesForSheet({ doc: sheet([]), area: AREA, rules: { warn: { weak: 'off', hole: 'off', same: 'off', out: 'off', over: 'off' } } })[0].level, 'error');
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

test('cut: a photo that hangs over the paper is said, as the plan’s table has it, and «صلّحها» puts it back inside', () => {
  const out = photo({ x: 5, w: 80 });
  const notes = notesForSheet({ doc: sheet([out]), area: AREA });
  assert.deepEqual(kinds(notes), ['cut']);
  assert.equal(notes[0].level, 'warning');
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

test('unreadable: words under two millimetres are said, and «صلّحها» asks for bigger words', () => {
  const notes = notesForSheet({ doc: sheet([text({ z: 1.2 })]), area: AREA });
  assert.deepEqual(kinds(notes), ['unreadable']);
  assert.equal(notes[0].level, 'warning');
  assert.equal(notes[0].fix, 'bigger');
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([text({ z: 12 })]), area: AREA })), []);
});

test('unreadable: a font the product does not have is said, and a font it has is not', () => {
  const missing = notesForSheet({ doc: sheet([text({ f: 'nope' })]), area: AREA, shape: { fonts: ['cairo', 'aref'] } });
  assert.deepEqual(kinds(missing), ['unreadable']);
  assert.equal(missing[0].fix, 'font');
  assert.deepEqual(kinds(notesForSheet({ doc: sheet([text({ f: 'cairo' })]), area: AREA, shape: { fonts: ['cairo', 'aref'] } })), []);
});

test('the kinds are the server’s own, each has a sentence in both languages, and every note is one of them', () => {
  assert.deepEqual(NOTE_KINDS, SERVER_KINDS);
  for (const k of NOTE_KINDS) {
    assert.equal(typeof NOTE_TEXT.ar[k], 'string');
    assert.equal(typeof NOTE_TEXT.en[k], 'string');
  }
  const all = notesFor({ doc: { v: 3, active: 'v1', variants: [{ id: 'v1', areas: [sheet([]), sheet([photo({ x: 2, w: 90 })])] }] }, areas: [AREA], shape: {} });
  assert.deepEqual(all.map((x) => x.k).sort(), ['cut', 'empty']);
  assert.deepEqual(all.map((x) => x.area), ['a1', 'a1']);
  assert.equal(boxOf({ k: 'photo', x: 10, y: 10, w: 4, h: 4 }).l, 8);
});

test('the levels are the plan’s table until the settings say otherwise: an empty place stops, the rest is said', () => {
  const frame = { id: 'f1', k: 'frame', x: 50, y: 50, w: 40, h: 40, a: 0, sh: 'rect' };
  const one = (rules) => notesFor({ doc: { v: 3, active: 'v1', variants: [{ id: 'v1', areas: [sheet([frame, photo({ x: 2, w: 90 })])] }] }, areas: [AREA], shape: {}, rules }).map((x) => [x.k, x.level]);
  assert.deepEqual(one(null).sort(), [['cut', 'warning'], ['hole', 'error']]);
  assert.deepEqual(one({ warn: { hole: 'tell', out: 'stop' } }).sort(), [['cut', 'error'], ['hole', 'warning']]);
  assert.deepEqual(one({ warn: { hole: 'off', out: 'off' } }), []);
});

// ---------------------------------------------------------------- decision 53: the prototype's own alerts
const PX = (w, h) => ({ '00000000-0000-4000-8000-000000000001': { w, h } });
const at = (objs, more = {}) => notesForSheet({ doc: sheet(objs), area: AREA, ...more });

test('weak: half of the print file’s resolution, less when the settings are easy, all of it when strict — and nearer is weaker', () => {
  const o = photo({ w: 100, h: 60 }), px = PX(1181, 709); // 300 dpi exactly, at this size
  const weak = (sharp, over = {}, dpi = 300, p = px) => kinds(at([{ ...o, ...over }], { px: p, shape: { dpi }, rules: { sharp } })).includes('weak');
  assert.equal(weak('strict', {}, 299), false); assert.equal(weak('strict', {}, 320), true);
  assert.equal(weak('normal', { zm: 1.9 }), false); assert.equal(weak('normal', { zm: 2.1 }), true); // brought twice as near, half the pixels are left
  assert.equal(weak('easy', { zm: 2.1 }), false); assert.equal(weak('easy', { zm: 3.5 }), true);
  assert.equal(weak('normal', {}, 590), false); assert.equal(weak('normal', {}, 620), true); // the file's own number, not one written into the page
});

test('sample: words left as the template brought them are quoted, whatever else was changed — and the customer’s own are not', () => {
  const samples = ['كل سنة\nوانت طيب', 'اسمك'];
  const left = at([text({ t: 'اسمك' }), text({ id: 't2', t: 'سارة', y: 70 })], { samples });
  assert.deepEqual(left.map((x) => [x.k, x.id, x.level, x.fix]), [['sample', 't1', 'warning', 'words']]);
  assert.equal(noteText(left[0], 'ar'), 'لسه مكتوب الكلام الجاهز: «اسمك»'); assert.equal(noteText(left[0], 'en'), 'Still the sample text: “اسمك”');
  assert.deepEqual(kinds(at([text({ t: 'كل سنة وانت  طيب' })], { samples })), ['sample']); // the same words, laid out in another way
  assert.deepEqual(kinds(at([text({ t: 'اسمك' })], { samples, rules: { warn: { same: 'off' } } })), []); assert.equal(at([text({ t: 'اسمك' })], { samples, rules: { warn: { same: 'stop' } } })[0].level, 'error');
  assert.deepEqual(kinds(at([text({ t: ' ' })])), ['blank']); assert.deepEqual(kinds(at([text({ t: 'اسمك', off: true }), text({ id: 't2' })], { samples })), []);
});

test('name: a product made of a name is never sold with the sample’s name, or with none — whatever the settings say', () => {
  const shape = { single: true, letters: 12 }, samples = ['اسمك'], rules = { warn: { weak: 'off', hole: 'off', same: 'off', out: 'off', over: 'off' } };
  for (const objs of [[text({ t: 'اسمك' })], [text({ t: '' })], [{ id: 'a', k: 'art', x: 100, y: 45, w: 200, h: 88, tpl: 'n' }], []]) {
    const got = at(objs, { shape, samples, rules }); assert.deepEqual(got.map((x) => [x.k, x.level, x.fix]), [['name', 'error', 'words']]); assert.equal(noteText(got[0], 'ar', 12), 'اكتب الاسم الأول'); assert.equal(noteText(got[0], 'ar', 2), 'اكتب الحرف الأول');
  }
  assert.deepEqual(kinds(at([text({ t: 'سارة' })], { shape, samples })), []);
});

test('edge: words are measured by their ink, not by the room they were given, and kept inside the safe line of the face’s own shape', () => {
  // a short word given a wide room and moved to the side of the mug: its room hangs over the edge, the word does not
  const o = text({ t: 'سارة', z: 10, mw: 180, x: 170 }); assert.deepEqual(kinds(at([o])), []);
  assert.deepEqual(kinds(at([text({ t: 'سارة', z: 10, x: 194 })])), ['edge']);
  // the page hands in what it measured: the same word, wider in its own font
  const wide = () => ({ l: -40, r: 40, t: -5, b: 5 }); assert.deepEqual(kinds(at([o], { ink: wide })), ['edge']);
  const fixed = fixNote(at([o], { ink: wide })[0], sheet([o]), AREA, wide); assert.equal(fixed.objs[0].x, 162); assert.equal(fixed.objs[0].z, 10, 'moved, not made smaller');
  const long = text({ t: 'سارة', z: 10, x: 100 }), big = (x) => ({ l: -12 * x.z, r: 12 * x.z, t: -5, b: 5 }), small = fixNote(at([long], { ink: big })[0], sheet([long]), AREA, big); assert.ok(small.objs[0].z < 9 && small.objs[0].z > 8, 'wider than the room: smaller until it fits'); assert.equal(isCut(small.objs[0], AREA, big(small.objs[0])), false);
  // a round coaster: the corner of the box is outside the circle
  const round = { id: 'c', w: 90, h: 90, shape: 'circle' }, corner = text({ t: 'سارة', z: 10, x: 25, y: 15 }); assert.equal(isCut(corner, { ...round, shape: 'rect' }), false); assert.equal(isCut(corner, round), true);
  assert.equal(isCut(fixNote({ k: 'edge', id: 't1', fix: 'clamp' }, { ...sheet([corner]), w: 90, h: 90 }, round).objs[0], round), false);
  assert.equal(safeOf({ w: 205, h: 90 }), 3); assert.equal(safeOf({ w: 44, h: 10 }), 1); assert.equal(safeOf({ w: 205, h: 90, safe: 8 }), 8); assert.equal(safeOf({ w: 44, h: 10, safe: 8 }), 2.5); assert.equal(isCut(text({ t: 'سارة', z: 10, x: 186 }), { ...AREA, safe: 15 }), true);
});

test('cut: a photo that fills the paper from side to side is not «هيتقص», and a sliver over the edge is not worth a word', () => {
  assert.equal(isCut(photo({ x: 102.5, y: 45, w: 240, h: 120 }), AREA), false); assert.equal(isCut(photo({ x: 102.5, y: 20, w: 205, h: 60 }), AREA), false);
  assert.equal(isCut(photo({ x: 28, w: 60 }), AREA), false); assert.equal(isCut(photo({ x: 20, w: 60 }), AREA), true);
});

test('unreadable by where it is: words behind a photo above them, or lying on the drawing — one line for a text, and «كلام راكب على رسمة» rules both', () => {
  const p = photo({ w: 90, h: 60 });
  assert.deepEqual(kinds(at([text(), p])), ['hidden']); assert.deepEqual(kinds(at([p, text()])), []); assert.deepEqual(kinds(at([text(), { ...p, k: 'frame', p: undefined }], { rules: { warn: { hole: 'off' } } })), []);
  assert.deepEqual(kinds(at([text()], { onart: new Set(['t1']) })), ['onart']); assert.deepEqual(kinds(at([text(), p], { onart: new Set(['t1']) })), ['hidden']);
  assert.deepEqual(at([text()], { onart: new Set(['t1']), rules: { warn: { over: 'stop' } } }).map((x) => x.level), ['error']); assert.deepEqual(at([text()], { onart: new Set(['t1']), rules: { warn: { over: 'off' } } }), []);
});

test('untouched says it all by itself, and only what stops the order is said beside it', () => {
  const objs = [{ id: 'a', k: 'art', tpl: 'm', x: 102.5, y: 45, w: 205, h: 90 }, { id: 'f', k: 'frame', sh: 'rect', x: 50, y: 45, w: 40, h: 40, a: 0 }, text({ t: 'اسمك' })], pristine = objs.map((o) => ({ ...o, id: 'x' + o.id }));
  assert.deepEqual(kinds(at(objs, { pristine, samples: ['اسمك'], shape: { first: 'm' } })), ['hole', 'untouched']);
  assert.deepEqual(kinds(at(objs, { pristine, samples: ['اسمك'], shape: { first: 'm' }, rules: { warn: { hole: 'tell' } } })), ['untouched']);
  assert.deepEqual(kinds(at(objs, { pristine, samples: ['اسمك'], shape: { first: 'm' }, rules: { warn: { same: 'off', hole: 'tell' } } })), ['hole']);
});
