// P7: which of the four files a product gets, at which resolution, and what it is called — read from the seed's own rows.
//
// PLAN section 13 fixes the four: PDF for paper, ceramic and wood; a transparent PNG for fabric; an SVG in one colour for engraving;
// a PDF spec sheet for embroidery. The resolution is the row's number and nothing here decides one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PATH_FONTS, filePlan, printName } from '../../design/js/printfiles.js';

const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
const row = (key) => products.find((p) => p.key === key);

test('every product gets the file PLAN section 13 names for what it is', () => {
  assert.equal(filePlan(row('mug')).kind, 'pdf', 'paper, ceramic and wood print a PDF');
  assert.equal(filePlan(row('tee')).kind, 'png', 'fabric takes a PNG');
  assert.equal(filePlan(row('glass')).kind, 'svg', 'an etched glass takes an SVG');
  assert.equal(filePlan(row('cush')).kind, 'spec', 'embroidery takes the spec sheet');
  // and the resolution is the row's own: 300 for a mug, 200 for a t-shirt, 150 for a canvas, 600 for the engraving products
  assert.deepEqual([filePlan(row('mug')).dpi, filePlan(row('tee')).dpi, filePlan(row('canvas')).dpi, filePlan(row('glass')).dpi], [300, 200, 150, 600]);
  for (const p of products) {
    const plan = filePlan(p);
    assert.ok(plan.dpi >= 150, p.key + ' has a resolution to draw at');
    assert.equal(plan.engrave, p.print === 'engrave');
    assert.equal(plan.artwork, p.file !== 'اسم وخط', p.key + ' prints artwork unless it is the embroidery sheet');
  }
});

test('the file is named the way the plan names it', () => {
  // PLAN section 13's own example: IB-185231_D-1052_20.5x9cm.pdf
  assert.equal(printName({ order: 185231, design: 1052, wmm: 205, hmm: 90, ext: 'pdf' }), 'IB-185231_D-1052_20.5x9cm.pdf');
  assert.equal(printName({ order: '185231', design: 'D-1052', wmm: 150, hmm: 200, ext: 'png' }), 'IB-185231_D-1052_15x20cm.png');
  // nothing that could break a file name gets through
  assert.equal(printName({ order: '18/52 31', design: '../x', wmm: 30, hmm: 20.5, ext: 'svg' }), 'IB-185231_D-x_3x2.05cm.svg');
});

test('the fonts that give outlines are the three the trial passed', () => {
  assert.deepEqual([...PATH_FONTS].sort(), ['Amiri', 'Cairo', 'Lalezar']);
  // and the other three of the seed are not among them, so their engraving file is the picture
  const seedFonts = JSON.parse(readFileSync(new URL('../../tools/design-seed/fonts.json', import.meta.url), 'utf8'));
  const failing = seedFonts.filter((f) => !PATH_FONTS.has(f.family)).map((f) => f.family).sort();
  assert.deepEqual(failing, ['Aref Ruqaa', 'Marhey', 'Reem Kufi']);
});
