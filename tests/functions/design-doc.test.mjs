// What the server keeps of a design's document (supabase/functions/_shared/design-doc.js, PLAN sections 9 and 10): known kinds, bounded
// numbers, hex colours, our fonts, and only this design's own photos. The function `design` calls the same file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_OBJS, MAX_PHOTOS, cleanDoc, cleanNotes, colourOf, configOf, linesOf, variantsOver } from '../../supabase/functions/_shared/design-doc.js';

const AREA = { w: 205, h: 90 };
const CTX = { area: AREA, fonts: ['Cairo', 'Aref Ruqaa'], defaultFont: 'Aref Ruqaa', templates: ['mug-party'], assets: new Set(['11111111-1111-4111-8111-111111111111']) };
const ASSET = '11111111-1111-4111-8111-111111111111';
const text = (over = {}) => ({ id: 't1', k: 'text', t: 'سارة', f: 'Cairo', c: '#005642', z: 9, al: 'center', x: 100, y: 40, ...over });

test('a document we can read comes back as the same shape, and nothing else', () => {
  const out = cleanDoc({ v: 1, w: 205, h: 90, bg: '#fff7ef', objs: [text(), { id: 'p1', k: 'photo', p: ASSET, x: 10, y: 10, w: 20, h: 20 }], extra: 'x' }, CTX);
  assert.deepEqual(out, { v: 1, w: 205, h: 90, bg: '#FFF7EF', objs: [
    { id: 't1', k: 'text', x: 100, y: 40, t: 'سارة', f: 'Cairo', c: '#005642', al: 'center', z: 9, a: 0 },
    { id: 'p1', k: 'photo', x: 10, y: 10, p: ASSET, w: 20, h: 20, a: 0, zm: 1, px: 0.5, py: 0.5 },
  ] });
  assert.equal(out.extra, undefined, 'an unknown key of the document');
});

test('unknown kinds and drawings we do not have are dropped, not stored', () => {
  const out = cleanDoc({ v: 1, w: 205, h: 90, objs: [
    { id: 'x', k: 'script', x: 1, y: 1 }, { id: 'a1', k: 'art', tpl: 'not-ours', x: 10, y: 10, w: 10, h: 10 },
    { id: 'a2', k: 'art', tpl: 'mug-party', x: 10, y: 10, w: 10, h: 10 },
  ] }, CTX);
  assert.deepEqual(out.objs.map((o) => o.id), ['a2']);
  assert.equal(out.objs[0].tpl, 'mug-party');
});

test('numbers are bounded inside the area, and a text has a size it can be read at', () => {
  const out = cleanDoc({ v: 1, w: 999, h: 999, objs: [text({ x: 999, y: -40, z: 500, mw: 9000, a: 720 })] }, CTX);
  const t = out.objs[0];
  assert.deepEqual([out.w, out.h], [205, 90], 'the area is the area, whatever the page says');
  assert.deepEqual([t.x, t.y], [205, 0]);
  assert.ok(t.z <= 81, 'a letter never taller than the area');
  assert.equal(t.mw, 205);
  assert.equal(t.a, 180, 'a rotation is a rotation');
  for (const bad of [{ x: 'x' }, { x: null }, { y: Infinity }, { y: NaN }]) assert.equal(cleanDoc({ v: 1, w: 205, h: 90, objs: [text(bad)] }, CTX).objs.length, 0);
});

test('colours are colours, fonts are ours, alignment is one of three', () => {
  const out = cleanDoc({ v: 1, w: 205, h: 90, objs: [text({ c: 'red', f: 'Comic Sans', al: 'justify' })] }, CTX);
  assert.deepEqual([out.objs[0].c, out.objs[0].f, out.objs[0].al], ['#2E2A1B', 'Aref Ruqaa', 'center'], 'the default font, not the one we do not have');
  assert.equal(colourOf('#abc'), null, 'short hex is not a colour here');
  assert.equal(colourOf(' #A3273B '), '#A3273B');
  assert.equal(cleanDoc({ v: 1, w: 205, h: 90, bg: 'red', objs: [] }, CTX), null, 'a background that is not a colour is not a document');
});

test('a photo is this design’s own, and never more than the product allows', () => {
  assert.equal(cleanDoc({ v: 1, w: 205, h: 90, objs: [{ id: 'p', k: 'photo', p: '22222222-2222-4222-8222-222222222222', x: 5, y: 5, w: 9, h: 9 }] }, CTX).objs.length, 0, 'another design’s picture');
  assert.equal(cleanDoc({ v: 1, w: 205, h: 90, objs: [{ id: 'p', k: 'photo', p: 'not-a-uuid', x: 5, y: 5, w: 9, h: 9 }] }, CTX).objs.length, 0);
  const many = Array.from({ length: MAX_PHOTOS + 1 }, (_, i) => ({ id: 'p' + i, k: 'photo', p: ASSET, x: 5, y: 5, w: 9, h: 9 }));
  assert.equal(cleanDoc({ v: 1, w: 205, h: 90, objs: many }, CTX), null, 'one photo too many');
  const frames = Array.from({ length: MAX_OBJS + 5 }, (_, i) => ({ id: 'f' + i, k: 'frame', x: 5, y: 5, w: 9, h: 9 }));
  assert.equal(cleanDoc({ v: 1, w: 205, h: 90, objs: frames }, CTX).objs.length, MAX_OBJS, 'the list is cut, not the save refused');
});

test('words are cut to six lines of sixty, and an empty line of words is no object at all', () => {
  assert.deepEqual(linesOf('a'.repeat(200) + '\n2\n3\n4\n5\n6\n7'), ['a'.repeat(60), '2', '3', '4', '5', '6']);
  assert.equal(cleanDoc({ v: 1, w: 205, h: 90, objs: [text({ t: '   ' })] }, CTX).objs.length, 0);
  const long = cleanDoc({ v: 1, w: 205, h: 90, objs: [text({ t: 'س'.repeat(400) })] }, CTX);
  assert.equal(long.objs[0].t.length, 60);
});

test('a document that is not a document is refused, not repaired', () => {
  for (const bad of [null, 'x', [], { w: 205, h: 90, objs: 'x' }, { v: 1, objs: { a: 1 } }]) {
    assert.equal(cleanDoc(bad, CTX), null, JSON.stringify(bad));
  }
  assert.equal(cleanDoc({ v: 1, objs: [] }, { ...CTX, area: null }), null, 'no area to draw in, and none in the document');
  assert.equal(cleanDoc({ v: 1, objs: [] }, CTX).objs.length, 0, 'the area comes from the server, not from the page');
  assert.equal(cleanDoc({ v: 1, w: 205, h: 90, objs: [] }, CTX).objs.length, 0, 'an empty design is a design');
});

test('the alerts the customer went past: only the kinds we know, and only what they saw', () => {
  assert.deepEqual(cleanNotes([{ k: 'weak', id: 'p1', seen: true }, { k: 'nonsense' }, { k: 'cut', id: 'x y' }, 'x']), [{ k: 'weak', id: 'p1', seen: true }, { k: 'cut', id: null, seen: true }]);
  assert.deepEqual(cleanNotes('x'), []);
});

test('the page’s configuration is a list of names: no token, no customer, no price of ours', () => {
  const out = configOf({
    product: { id: '16', name: 'المج السحري', price: '250', image_url: null },
    areas: [{ id: 'a1', name_ar: 'قدّام', name_en: 'Front', w_mm: '205', h_mm: '90', clip: 'rect' }],
    templates: [{ id: 'mug-party', name_ar: 'بلالين', name_en: 'Balloons', occasions: ['birthday'], bg: '#FFF7EF', artwork: '<rect/>', elements: [] }],
    fonts: [{ slug: 'Cairo', name_ar: 'القاهرة', name_en: 'Cairo', weight: '700', is_default: true }],
    occasions: [{ slug: 'birthday', name_ar: 'عيد ميلاد', name_en: 'Birthday' }],
    limits: { photos: 8, maxBytes: 20971520 },
  });
  // 0334: the page is also told which choice opens an area, and which template it starts on (P3)
  // 0335 (P4): the page is also told which question opens an area, and what that question is
  assert.deepEqual(out.areas[0], { id: 'a1', ar: 'قدّام', en: 'Front', w: 205, h: 90, lock: false, price: 0, shape: 'rect', opt: null, optValue: null, first: null, page: null, question: null, pic: null });
  assert.equal(out.fonts[0].def, true);
  assert.equal(out.templates[0].art, '<rect/>');
  assert.equal(JSON.stringify(out).includes('token'), false);
});

// P3, «اختيارات المنتج»: the design keeps the choices it was made in — the product's own keys, the values it offers, nothing else
test('P3: the choices a design was made in are kept, cleaned against the product\'s own rows', () => {
  const fields = [
    { key: 'color', choices: [{ value: '#FFFFFF' }, { value: '#1E1E20' }] },
    { key: 'size', choices: [{ value: 'M' }, { value: 'L' }] },
  ];
  const out = cleanDoc({ v: 1, w: 205, h: 90, objs: [], opts: { color: '#1E1E20', size: 'M' } }, { ...CTX, fields });
  assert.deepEqual(out.opts, { color: '#1E1E20', size: 'M' });
  const bad = cleanDoc({ v: 1, w: 205, h: 90, objs: [], opts: { color: '#123456', size: 5, print: 'back' } }, { ...CTX, fields });
  assert.equal(bad.opts, undefined, 'nothing the product offers was chosen');
  assert.equal(cleanDoc({ v: 1, w: 205, h: 90, objs: [], opts: { color: '#FFFFFF' } }, CTX).opts, undefined);
  const two = cleanDoc({ v: 2, areas: [{ id: 'a1', bg: null, objs: [] }, { id: 'a2', bg: null, objs: [] }], opts: { color: '#FFFFFF' } },
    { ...CTX, fields, areas: [{ id: 'a1', w: 205, h: 90 }, { id: 'a2', w: 205, h: 90 }] });
  assert.deepEqual(two.opts, { color: '#FFFFFF' });
  assert.equal(two.v, 2);
});

// P4, «اسم بس»: the product's own letter count is the cap — two letters on a necklace, and the server keeps the same number
test('P4: a text is cut to the product\'s letter count, and «اسم بس» is one field', () => {
  assert.deepEqual(linesOf('سارة', 2), ['سا']);
  assert.deepEqual(linesOf('سارة'), ['سارة'], 'a product that says nothing keeps the sixty');
  assert.deepEqual(linesOf('x'.repeat(80), 999), ['x'.repeat(60)], 'never past sixty');
  assert.deepEqual(linesOf('سارة', 0), ['سارة'], 'a number that is not a number changes nothing');
  const out = cleanDoc({ v: 1, w: 300, h: 127, objs: [{ ...text({ t: 'سارة ومحمد' }) }] }, { ...CTX, chars: 2 });
  assert.equal(out.objs[0].t, 'سا', 'the saved document carries what the product allows');
  // and the page is told the two things it needs: one field, and how many letters
  const name = configOf({ product: { id: 30 }, areas: [], templates: [], fonts: [], occasions: [], limits: {}, shape: { shape: 'name', letters: 2, tools: ['text'] } });
  assert.equal(name.shape.single, true);
  assert.equal(name.shape.letters, 2);
  const full = configOf({ product: { id: 16 }, areas: [], templates: [], fonts: [], occasions: [], limits: {}, shape: { shape: 'full', letters: 60 } });
  assert.equal(full.shape.single, false);
});

// P3-fix1: the document shape, settled once (points 3, 4, 5, and P5 reads it): every variant of a design, its choices and its own
// page order in one document — and a document saved in the old shape still opens.
test('P3-fix1: one document holds every variant, each with its choices and its page order — and the old shapes still read', () => {
  const fields = [{ key: 'color', choices: [{ value: '#FFFFFF' }, { value: '#1C1B1A' }] }];
  const two = { areas: [{ id: 'a1', w: 205, h: 90 }, { id: 'a2', w: 205, h: 90 }], fonts: ['Cairo'], defaultFont: 'Cairo', templates: [], assets: new Set(), fields };
  const sheet = (id, word) => ({ id, bg: null, objs: [{ id: 't-' + id, k: 'text', t: word, f: 'Cairo', c: '#005642', z: 9, al: 'center', x: 100, y: 40 }] });
  const out = cleanDoc({ v: 3, active: 'v2', variants: [
    { id: 'v1', opts: { color: '#FFFFFF' }, order: ['a1'], areas: [sheet('a1', 'أبيض')] },
    { id: 'v2', opts: { color: '#1C1B1A' }, order: ['a2', 'a1'], areas: [sheet('a1', 'أسود'), sheet('a2', 'ضهر')] },
  ] }, two);
  assert.equal(out.v, 3);
  assert.equal(out.active, 'v2');
  assert.equal(out.variants.length, 2);
  // every variant keeps its own choices, and its sheets in its own order — the first page is the cover
  assert.deepEqual(out.variants[0].opts, { color: '#FFFFFF' });
  assert.deepEqual(out.variants[1].opts, { color: '#1C1B1A' });
  assert.deepEqual(out.variants[1].order, ['a2', 'a1']);
  assert.deepEqual(out.variants[1].areas.map((x) => x.id), ['a2', 'a1']);
  assert.equal(out.variants[1].areas[0].objs[0].t, 'ضهر');
  // an area of another product, or the same page twice, is dropped; an order that names something else is not obeyed
  const odd = cleanDoc({ v: 3, variants: [{ id: 'v1', order: ['nope', 'a1', 'a1'], areas: [sheet('a1', 'س'), sheet('zz', 'x'), sheet('a1', 'مكرر')] }] }, two);
  assert.deepEqual(odd.variants[0].areas.map((x) => x.id), ['a1']);
  assert.deepEqual(odd.variants[0].order, ['a1']);
  // a variant with no sheet at all refuses the save, and so does a document with no variant
  assert.equal(cleanDoc({ v: 3, variants: [{ id: 'v1', areas: [] }] }, two), null);
  assert.equal(cleanDoc({ v: 3, variants: [] }, two), null);
  // the old shapes still open: v1 (one sheet) and v2 (a sheet per area)
  const one = cleanDoc({ v: 1, w: 205, h: 90, objs: [{ ...text() }] }, { ...CTX });
  assert.equal(one.v, 1);
  const old2 = cleanDoc({ v: 2, areas: [{ id: 'a1', bg: null, objs: [] }, { id: 'a2', bg: null, objs: [] }] }, two);
  assert.equal(old2.v, 2);
  assert.deepEqual(old2.areas.map((x) => x.id), ['a1', 'a2']);
});

// P3-fix1: six variants, two full faces each, still fit in one document — and the cap is the page's own number
test('P3-fix1: six variants with two full faces each fit the document, and a seventh is not what the page offers', () => {
  const two = { areas: [{ id: 'a1', w: 205, h: 90 }, { id: 'a2', w: 205, h: 90 }], fonts: ['Cairo', 'Aref Ruqaa'], defaultFont: 'Cairo', templates: ['mug-party'], assets: new Set([ASSET]), fields: [{ key: 'color', choices: [{ value: '#FFFFFF' }, { value: '#1C1B1A' }] }] };
  const full = (word) => ({ id: 'a1', bg: '#FFF7EF', objs: [
    { id: 'art', k: 'art', tpl: 'mug-party', w: 205, h: 90 },
    ...Array.from({ length: 18 }, (_, i) => ({ id: 't' + i, k: 'text', t: word + ' ' + i, f: i % 2 ? 'Cairo' : 'Aref Ruqaa', c: '#005642', z: 9, al: 'center', x: 20 + i, y: 10 + i, a: 0 })),
    { id: 'ph', k: 'frame', sh: 'circle', x: 100, y: 45, w: 50, h: 50, p: ASSET, zm: 1, px: 0.5, py: 0.5 },
  ] });
  const variants = Array.from({ length: 6 }, (_, i) => ({ id: 'v' + (i + 1), opts: { color: i % 2 ? '#FFFFFF' : '#1C1B1A' },
    order: ['a1', 'a2'], areas: [full('وش' + i), { ...full('ضهر' + i), id: 'a2' }] }));
  const out = cleanDoc({ v: 3, active: 'v3', variants }, two);
  assert.ok(out, 'six variants of two full faces are one document');
  assert.equal(out.variants.length, 6);
  assert.equal(out.active, 'v3');
  for (const v of out.variants) { assert.equal(v.areas.length, 2); assert.equal(v.areas[0].objs.length, 19, 'the artwork, eighteen lines and the picture'); }
  assert.ok(JSON.stringify(out).length <= 240_000, 'and it is inside the document size limit');
  // a seventh is refused with its own error, never cut down to six: nothing the customer made disappears quietly
  const seven = [...variants, { id: 'v7', order: ['a1'], areas: [full('سابع')] }];
  assert.equal(variantsOver({ v: 3, variants: seven }), true);
  assert.equal(cleanDoc({ v: 3, variants: seven }, two), null, 'the save is refused, not trimmed');
  assert.equal(variantsOver({ v: 3, variants }), false);
});

// P5: every variant of a design made several times at once is its own line of the cart — its own choices, its own document
test('P5: the cart’s lines are one document per variant, and a single variant is not split', async () => {
  const { cartLines } = await import('../../supabase/functions/_shared/design-doc.js');
  const variant = (id, colour) => ({ id, opts: { color: colour }, order: ['front'], areas: [{ id: 'front', w: 205, h: 90, objs: [] }] });
  const doc = { v: 3, active: 'v1', variants: [variant('v1', '#FFFFFF'), variant('v2', '#1C1B1A')] };
  const lines = cartLines(doc);
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map((l) => l.active), ['v1', 'v2']);
  assert.deepEqual(lines.map((l) => l.variants.length), [1, 1]);
  assert.deepEqual(lines.map((l) => l.variants[0].opts.color), ['#FFFFFF', '#1C1B1A']);
  assert.equal(lines[0].variants[0].areas.length, 1);
  // one variant, an old shape, or nothing at all: the design is one line and the caller keeps it
  assert.equal(cartLines({ v: 3, active: 'v1', variants: [variant('v1', '#FFFFFF')] }), null);
  assert.equal(cartLines({ areas: [] }), null);
  assert.equal(cartLines(null), null);
});
