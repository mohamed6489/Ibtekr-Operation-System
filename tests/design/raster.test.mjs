// P7: the print file's pixels, and the size the plan says they must be (PLAN section 13: 15 × 20 cm at 300 dpi = 1772 × 2362).
//
// The raster is a canvas painting of the same document render.js draws as SVG, and its geometry comes from the same two calls
// (textPlan, shapePath) — so a word sits in the same place in the picture and in the print. This test reads the plan, which is pure,
// rather than a canvas, which a node test does not have.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paintPlan } from '../../design/js/raster.js';
import { renderSvg, pxOf, wordsLook, mixOf } from '../../design/js/render.js';

const FONTS = [
  { id: 'cairo', family: 'Cairo', weight: 700 },
  { id: 'lalezar', family: 'Lalezar', weight: 400 },
];
const area = { w: 150, h: 200 }; // millimetres: 15 × 20 cm
const doc = {
  v: 1, w: 150, h: 200, bg: '#FFFFFF',
  objs: [
    { id: 'a', k: 'text', t: 'كل سنة', f: 'cairo', c: '#2E2A1B', z: 20, x: 75, y: 90, al: 'center', mw: 120 },
    { id: 'b', k: 'text', t: 'بكرة\nوسلام', f: 'lalezar', c: '#000000', z: 12, x: 75, y: 140, al: 'right', a: 8 },
    { id: 'c', k: 'art', tpl: 'wheat', w: 40, h: 40, x: 40, y: 60 },
    { id: 'd', k: 'text', t: 'مخفي', f: 'cairo', z: 10, x: 10, y: 10, off: true },
  ],
};

test('the pixel size is the print size at the product’s dpi, exactly', () => {
  const p300 = paintPlan(doc, area, { dpi: 300, fonts: FONTS, art: () => '<path d="M0 0H10V10Z"/>' });
  assert.equal(p300.width, 1772);
  assert.equal(p300.height, 2362);
  const p600 = paintPlan(doc, area, { dpi: 600, fonts: FONTS, art: () => '<path d="M0 0H10V10Z"/>' });
  assert.equal(p600.width, 3543, '600 dpi is twice 300, to the pixel');
  assert.equal(p600.height, 4724);
  // and the same numbers the page has always used, so the two cannot drift apart
  assert.equal(p300.width, pxOf(150, 300));
  assert.equal(p600.height, pxOf(200, 600));
});

test('a word sits where the SVG puts it: same line positions, same anchor', () => {
  const opts = { dpi: 300, fonts: FONTS, art: () => '<path d="M0 0H10V10Z"/>' };
  const plan = paintPlan(doc, area, opts);
  const svg = renderSvg(doc, area, { ...opts, artBox: () => ({ w: 10, h: 10 }) });
  const text = plan.ops.filter((o) => o.k === 'text');
  assert.equal(text.length, 2, 'the hidden word is not drawn');
  for (const o of text) {
    // the SVG's own tspans for this object, in order
    const g = svg.split(`data-obj="${o.id}"`)[1].split('</g>')[0];
    const spans = [...g.matchAll(/<tspan x="([-\d.]+)" y="([-\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert.equal(spans.length, o.lines.length);
    assert.equal(spans[0][0], o.anchorX, 'the line starts where the canvas starts it');
    assert.equal(spans[0][1], o.y0, 'and sits on the same baseline');
    assert.match(g, new RegExp(`font-size="${o.size}"`));
    assert.match(g, new RegExp(`font-weight="${o.weight}"`));
  }
  // the second word is right-aligned: its anchor is the end of the line, not its middle
  const right = text.find((o) => o.id === 'b');
  assert.equal(right.anchor, 'end');
  assert.ok(right.anchorX > 0, 'an end anchor sits to the right of the object’s own centre');
});

test('what the picture cannot draw is not in the plan', () => {
  const bare = paintPlan({ ...doc, objs: [{ id: 'x', k: 'art', tpl: 'missing', w: 10, h: 10, x: 5, y: 5 }] }, area, { dpi: 300, fonts: FONTS, art: () => '' });
  assert.equal(bare.ops.length, 0, 'an art object whose drawing did not come is skipped, not drawn as a hole');
  const photo = paintPlan({ ...doc, objs: [{ id: 'p', k: 'photo', p: 'gone', w: 30, h: 30, x: 50, y: 50 }] }, area, { dpi: 300, fonts: FONTS });
  assert.equal(photo.ops[0].href, null, 'a photo that is not this design’s own is not fetched');
});

test('the plan’s shapes are the SVG’s own shapes', () => {
  const circle = paintPlan(doc, { w: 150, h: 150, shape: 'circle' }, { dpi: 300, fonts: FONTS });
  assert.equal(circle.shape, 'circle');
  assert.equal(circle.width, circle.height, 'a circle’s file is square');
  const svg = renderSvg(doc, { w: 150, h: 150, shape: 'circle' }, {});
  assert.match(svg, /clipPath id="area-r"/);
});

test('a picture of the product knows how its words look, and the print file knows nothing of it', () => {
  const opts = { dpi: 300, fonts: FONTS, art: () => '' };
  assert.equal(paintPlan(doc, area, opts).look, undefined, 'the file: the words alone');
  const cut = paintPlan(doc, area, { ...opts, look: wordsLook({ print: 'cut' }, '#D4AF37') });
  assert.equal(cut.look.u, 0.2, 'a thousandth of its long side');
  for (const o of cut.ops.filter((x) => x.k === 'text')) assert.equal(o.fill, mixOf('#D4AF37', 0, 0.66), 'every word is cut in the metal');
  const own = paintPlan(doc, area, { ...opts, look: wordsLook({ print: 'engrave', ink: '#5A3416' }) });
  assert.equal(own.ops[0].fill, '#2E2A1B', 'a product with an ink of its own: the document says it');
  assert.deepEqual(own.look.edge, ['#FFEED2', 0.6]);
  // and the look moves nothing: the words are where the file prints them
  const bare = paintPlan(doc, area, opts), sewn = paintPlan(doc, area, { ...opts, look: { stitch: true } });
  const at = (p) => p.ops.map(({ x, y, size, anchorX, y0 }) => [x, y, size, anchorX, y0]);
  assert.deepEqual(at(sewn), at(bare));
});
