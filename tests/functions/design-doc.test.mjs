// What the server keeps of a design's document (supabase/functions/_shared/design-doc.js, PLAN sections 9 and 10): known kinds, bounded
// numbers, hex colours, our fonts, and only this design's own photos. The function `design` calls the same file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_OBJS, MAX_PHOTOS, answersAt, cleanDoc, cleanNotes, colourOf, configOf, inkArt, linesOf, variantsOver } from '../../supabase/functions/_shared/design-doc.js';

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

// ---------------------------------------------------------------- what the other tabs of the page brought (decisions 45 to 56)
const FACE = (o) => ({ id: 'a1', side: 'front', name_ar: 'قدّام', name_en: 'Front', w_mm: 200, h_mm: 100, clip: 'rect', ...o });
const LIB = [{ slug: 'cairo', name_ar: 'القاهرة', name_en: 'Cairo', weight: 700, is_default: true }, { slug: 'aref-ruqaa', name_ar: 'رقعة', name_en: 'Ruqaa' }];
const page = (shape, areas = [FACE()], more = {}) => configOf({ product: { id: 1 }, areas, templates: [], fonts: LIB, occasions: [], limits: {}, shape, ...more });

test('the sheet keeps the template it was made from: one of the product’s, or one of the starts every product has — and nothing else', () => {
  const said = (tpl) => cleanDoc({ v: 1, ...AREA, tpl, objs: [text()] }, CTX).tpl;
  assert.equal(said('mug-party'), 'mug-party');
  for (const start of ['photo', 'name', 'words', 'full', 'blank', 'ph-arch', 'ph-round']) assert.equal(said(start), start);
  for (const other of ['mug-gone', '<script>', 'MUG-PARTY', 7, null, { id: 'mug-party' }]) assert.equal(said(other), undefined, String(other));
  // on every shape of document
  const areas = [{ id: 'a1', ...AREA }, { id: 'a2', ...AREA }], sheets = [{ id: 'a1', tpl: 'mug-party', objs: [] }, { id: 'a2', tpl: 'x-1', objs: [] }];
  assert.deepEqual(cleanDoc({ v: 2, areas: sheets }, { ...CTX, areas }).areas.map((a) => a.tpl ?? null), ['mug-party', null]);
  assert.deepEqual(cleanDoc({ v: 3, active: 'v1', variants: [{ id: 'v1', areas: sheets }] }, { ...CTX, areas }).variants[0].areas.map((a) => a.tpl ?? null), ['mug-party', null]);
});

test('what a template keeps from the customer: words their place or all of them, a photo its place, a drawing nothing', () => {
  const frame = { k: 'frame', x: 10, y: 10, w: 20, h: 20 }, art = { k: 'art', tpl: 'mug-party', x: 10, y: 10, w: 20, h: 20 };
  const out = cleanDoc({ v: 1, ...AREA, objs: [text({ hold: 'pos' }), text({ id: 't2', hold: 'all' }), text({ id: 't3', hold: 'none' }), { ...frame, id: 'f1', hold: 'pos' }, { ...frame, id: 'f2', hold: 'all' }, { ...art, id: 'x1', hold: 'pos' }] }, CTX);
  assert.deepEqual(out.objs.map((o) => o.hold ?? null), ['pos', 'all', null, 'pos', null, null]);
});

test('the answers of «أسئلة»: a photo is this design’s own, a choice is one of the question’s, and a size is a number', () => {
  const pages = [{ key: 'who', kind: 'text', max: 5 }, { key: 'pic', kind: 'photo' }, { key: 'food', kind: 'choice', choices: [{ value: 'k1' }, { value: 'k2' }] }], opts = (o) => cleanDoc({ v: 1, ...AREA, objs: [], opts: o }, { ...CTX, pages }).opts;
  assert.deepEqual(opts({ who: '  سارة ومنى ', 'who:z': '14.5', pic: ASSET, food: 'k2', other: 'x' }), { who: 'سارة ', 'who:z': '14.5', pic: ASSET, food: 'k2' });
  assert.equal(opts({ pic: ASSET.replace('1111', '2222'), food: 'k9', 'food:z': '10', 'pic:z': '9', 'who:z': '0.2' }), undefined, 'another design’s photo, a choice nobody offers, and sizes that are not a size');
  for (const z of ['1e3', '-4', '99999', 12, 'x']) assert.equal(opts({ 'who:z': z }), undefined, String(z));
});

test('an answer is printed on the place its question names — another place, never a chain and never itself', () => {
  const a = { side: 'who', question: { on: 'front' } }, b = { side: 'front', question: {} }, c = { side: 'x', question: { on: 'who' } }, me = { side: 'me', question: { on: 'me' } }, areas = [a, b, c, me];
  assert.equal(answersAt(a, areas), b); assert.equal(answersAt(b, areas), null); assert.equal(answersAt(c, areas), null, 'that one sends its own away'); assert.equal(answersAt(me, areas), null); assert.equal(answersAt({ side: 'z', question: { on: 'gone' } }, areas), null);
  assert.deepEqual(page({ shape: 'steps' }, [FACE({ id: 'i1', side: 'front', page_key: 'who', question: { ar: 'مين؟' } }), FACE({ id: 'i2', side: 'more', page_key: 'say', question: { ar: 'تقوله إيه؟', on: 'front' } })]).areas.map((x) => x.question.on), [null, 'i1']);
});

test('where a product the team added starts: its own way of designing, in parts of the place — and one of the page’s library starts as it is named', () => {
  const at = (shape, areas, more) => { const c = page(shape, areas, more); return [c.templates.filter((t) => t.part).map((t) => t.id), c.areas.map((a) => a.first)]; };
  const many = (n, side = (i) => String(i + 1)) => Array.from({ length: n }, (_, i) => FACE({ id: 'a' + i, side: side(i) }));
  assert.deepEqual(at({ shape: 'photo' }), [['photo'], ['photo']]); assert.deepEqual(at({ shape: 'name', tools: ['text'] }), [['name'], ['name']]);
  assert.deepEqual(at({ shape: 'engrave', print: 'engrave', tools: ['tpl', 'text'] }), [['words'], ['words']]);
  assert.deepEqual(at({ shape: 'full', tools: ['tpl', 'photo', 'text', 'bg'] }), [['full', 'blank'], ['full']]); assert.deepEqual(at({ shape: 'full', tools: ['tpl', 'text'] }), [['blank'], ['blank']], 'no photos, no full photo');
  assert.deepEqual(at({ shape: 'pages', pages: 3, tools: ['photo'] }, many(3))[1], ['ph-arch', 'ph-full', 'ph-full']);
  assert.deepEqual(at({ shape: 'album', gate: 9, tools: ['photo'] }, many(9))[1], ['ph-arch', 'ph-full', 'ph-two', 'ph-grid', 'ph-full', 'ph-three', 'ph-round', 'ph-arch', 'ph-full'], 'the pages of an album are not all alike');
  assert.deepEqual(at({ shape: 'pieces', tools: ['photo'] }, many(3))[1], ['full', null, null], 'the rest of a set waits for «انسخه على الباقي»');
  assert.deepEqual(at({ shape: 'pieces', tools: ['photo'] }, many(2, (i) => ['front', 'inside'][i]))[1], ['full', 'blank'], 'faces with names of their own are not copies of each other');
  assert.deepEqual(at({ shape: 'options', tools: ['item', 'photo'] }, many(2, (i) => ['front', 'back'][i]))[1], ['full', 'blank']);
  // it opens on the first of them that has words: a bare place for a photo is a grey box over the whole product
  const bare = { id: 'coast-c-photo', elements: [{ k: 'frame', shape: 'rect', x: 1, y: 1, w: 1, h: 1 }] }, says = { id: 'cush-gift', elements: [{ k: 'text', t: { ar: 'هدية ليك' }, x: 1, y: 1 }] };
  const opens = (shape, areas, templates) => at(shape, areas, { templates })[1];
  assert.deepEqual(opens({ shape: 'full', tools: ['photo', 'text'] }, [FACE()], [bare, says]), ['cush-gift']);
  assert.deepEqual(opens({ shape: 'full', tools: ['photo'] }, [FACE()], [bare, says]), ['coast-c-photo'], 'no words on this product');
  assert.deepEqual(opens({ shape: 'full', tools: ['photo', 'text'] }, [FACE()], [bare]), ['coast-c-photo'], 'nothing better to open on');
  // the templates the team chose for it come first; one closed since is not a start; questions have none
  const chosen = { templates: [{ id: 'mug-gone', hid: true }, { id: 'mug-party' }] };
  assert.deepEqual(at({ shape: 'full', tools: ['photo'] }, [FACE()], chosen)[1], ['mug-party']); assert.deepEqual(at({ shape: 'steps' }), [[], [null]]);
  assert.deepEqual(at({ shape: 'full', tools: ['photo'] }, [FACE({ first_template: 'mug-party' })], chosen), [[], ['mug-party']]);
});

test('«اسم بس» on a new product: in the box the settings gave it, in what it is made with, and in what can be read on a dark one', () => {
  const one = (shape, area = {}) => { const c = page({ shape: 'name', tools: ['text'], ...shape }, [FACE(area)]); return { box: c.shape.nameBox, ...c.templates[0].objs[0] }; };
  const mine = one({ name_box: [10, 20, 50, 30] }); assert.deepEqual([mine.x, mine.y, mine.mw, Math.round(mine.z * 1000), mine.f, mine.c, mine.t], [0.35, 0.35, 0.5, 222, 'aref-ruqaa', '#005642', 'اسمك']); assert.deepEqual(mine.box, [10, 20, 50, 30]);
  assert.deepEqual(one({}).box, [3, 8, 94, 84]); assert.deepEqual(one({ mug: true }).box, [48, 24, 42, 46], 'away from the drawn mug’s handle');
  assert.equal(one({ ink: '#5a3416' }).c, '#5A3416'); assert.equal(one({ threads: ['#C39E57', '#FFFFFF'] }).c, '#C39E57'); assert.equal(one({}, { pic_dark: true }).c, '#FFF7EF');
});

test('a photo on a product that turns stands on the sides the team chose; on a flat one it is the whole place', () => {
  const at = (shape) => page({ shape: 'photo', tools: ['photo'], ...shape }).templates[0].objs.map((o) => [o.x, o.w, o.h]);
  assert.deepEqual(at({ mug: true, faces: ['right', 'left'] }), [[0.8, 0.3, 0.86], [0.2, 0.3, 0.86]]); assert.deepEqual(at({ mug: true }), [[0.5, 1, 1]]); assert.deepEqual(at({ faces: ['right'] }), [[0.5, 1, 1]]);
});

test('an engraving is one colour: a drawing and words made for another material take its ink, a drawing of several colours and the wood that shows do not', () => {
  assert.equal(inkArt('<path fill="#005642"/><g stroke="#005642"/>', '#5A3416'), '<path fill="#5A3416"/><g stroke="#5A3416"/>'); assert.equal(inkArt('<path fill="#D3A067"/><path fill="#005642"/>', '#5A3416'), '<path fill="#D3A067"/><path fill="#5A3416"/>');
  const two = '<path fill="#005642"/><path fill="#C39E57"/>'; assert.equal(inkArt(two, '#5A3416'), two); assert.equal(inkArt(two, null), two); assert.equal(inkArt(null, '#5A3416'), null);
  const t = [{ id: 'mug-party', artwork: '<path fill="#005642"/>', artwork_over: '<path fill="#005642"/>', elements: [{ k: 'text', t: 'منى', c: '#A3273B' }] }], c = (print) => page({ shape: 'engrave', print, ink: '#5A3416' }, [FACE()], { templates: t }).templates[0];
  assert.deepEqual([c('engrave').art, c('cut').over, c('engrave').objs[0].c], ['<path fill="#5A3416"/>', '<path fill="#5A3416"/>', '#5A3416']); assert.deepEqual([c('print').art, c('print').objs[0].c], ['<path fill="#005642"/>', '#A3273B']);
});

test('what the product stands on, and whether the end of its print is drawn on it', () => {
  const s = (shape) => page(shape).shape;
  assert.deepEqual([s({ scene: 'gold' }).scene, s({ scene: 'green' }).scene, s({ scene: 'url(x)' }).scene, s({}).scene], ['gold', 'green', null, null]);
  // a product printed on its own colour shows where the print stops; one that is covered by it, or made of its photos, does not
  assert.deepEqual(['full', 'photo', 'pages', 'steps'].map((shape) => s({ shape, tools: ['tpl', 'photo'] }).frame), [true, false, false, false]);
  assert.equal(s({ shape: 'full', tools: ['tpl', 'bg'] }).frame, false); assert.equal(s({ shape: 'album', gate: 20, tools: ['photo'] }).frame, false); assert.equal(s({ shape: 'photo', tools: ['photo'], frame: true }).frame, true, 'its own row says so'); assert.equal(s({ shape: 'full', tools: ['tpl'], frame: false }).frame, false);
});

test('«المنتج بيلف»: its own picture turns with the print on it; without a picture it is the drawn mug, and a flat picture is where the design is made', () => {
  const pic = { pic: 'https://x/jar.png', pic_w: 300, pic_h: 400, img_x: 0.1, img_y: 0.2, img_w: 0.5, img_h: 0.4, pic_dark: true }, turn = { box: [20, 10, 60, 80], face: null, around: 240 };
  const jar = page({ mug: true, turn }, [FACE(pic)]); assert.deepEqual(jar.shape.turn, { url: 'https://x/jar.png', w: 300, h: 400, box: [20, 10, 60, 80], face: null, around: 240 }); assert.equal(jar.shape.mug, false); assert.equal(jar.areas[0].pic, null, 'its print is laid flat');
  const mug = page({ mug: true, turn }, [FACE()]); assert.equal(mug.shape.mug, true); assert.equal(mug.shape.turn, null);
  assert.deepEqual(page({}, [FACE(pic)]).areas[0].pic, { url: 'https://x/jar.png', w: 300, h: 400, x: 0.1, y: 0.2, bw: 0.5, bh: 0.4, dark: true }); assert.equal(page({}, [FACE({ ...pic, img_w: 0 })]).areas[0].pic, null, 'nobody marked the place on it');
});

test('the settings’ own words and rules, and what was closed since this design was made', () => {
  const c = page({ dpi: '200', note: { ar: 'هيوصلك أسود', en: 'Comes black' } }, [FACE()], { templates: [{ id: 'mug-party', hid: true }, { id: 'mug-name' }], fonts: [{ slug: 'cairo', hid: true, url: 'https://x/a.woff2' }], limits: { safe: 0 }, rules: { sharp: 'strict', warn: { hole: 'stop' }, sure_ar: 'راجعت', types: ['PNG'], en: false } });
  assert.deepEqual([c.shape.dpi, c.shape.note], [200, { ar: 'هيوصلك أسود', en: 'Comes black' }]); assert.deepEqual(c.templates.filter((t) => !t.part).map((t) => !!t.hid), [true, false]); assert.deepEqual([c.fonts[0].hid, c.fonts[0].url], [true, 'https://x/a.woff2']);
  assert.deepEqual(c.rules, { en: false, types: ['PNG'], sharp: 'strict', warn: { hole: 'stop' }, sure: { ar: 'راجعت', en: '' } }); assert.equal(c.limits.safe, 0, 'a margin of nothing is a margin the settings gave'); assert.equal(page({}).limits.safe, 3);
});
