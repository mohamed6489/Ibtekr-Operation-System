// The drawing of «اعمل تصميمك» (design/js/render.js, INSTRUCTIONS P2 item 5): the same document makes the same picture — here and in
// the reviewer's browser in P7 — the copy in app/js/design is the same file byte for byte, and nothing a document carries can run code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderSvg, safeArt, shapePath, docKey, pxOf } from '../../design/js/render.js';
import { renderSvg as renderFromApp } from '../../app/js/design/render.js';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url));
const AREA = { w: 205, h: 90, shape: 'rect' };
const FONTS = [{ id: 'Cairo', family: 'Cairo', weight: 700 }, { id: 'Aref Ruqaa', family: 'Aref Ruqaa', weight: 700 }];
const art = (tpl) => (tpl === 'mug-party' ? '<rect width="205" height="90" fill="#FFF7EF"/><circle cx="102" cy="45" r="30" fill="#D9683A"/>' : '');
const doc = () => ({
  v: 1, w: 205, h: 90, bg: '#FFF7EF',
  objs: [
    { id: 'a1', k: 'art', tpl: 'mug-party', x: 102.5, y: 45, w: 205, h: 90 },
    { id: 'f1', k: 'frame', sh: 'arch', x: 60, y: 45, w: 40, h: 50, a: 0 },
    { id: 'p1', k: 'photo', p: 'asset-1', x: 140, y: 45, w: 30, h: 40, zm: 1, px: 0.5, py: 0.5 },
    { id: 't1', k: 'text', t: 'كل سنة\nوانتي طيبة', f: 'Cairo', c: '#005642', z: 9, al: 'center', x: 102, y: 20, mw: 180 },
  ],
});
const opts = { art, photos: { 'asset-1': 'https://proj.supabase.co/storage/v1/object/sign/designs/x/y.jpg?token=t' }, fonts: FONTS, dir: 'rtl' };

test('the same document makes the same picture — twice, and from either copy of the file', () => {
  const a = renderSvg(doc(), AREA, opts), b = renderSvg(doc(), AREA, opts), c = renderFromApp(doc(), AREA, opts);
  assert.equal(a, b);
  assert.equal(a, c, 'app/js/design/render.js draws the same thing as design/js/render.js');
  assert.equal(docKey(doc()), docKey(doc()), 'and the fingerprint of a save is stable');
});

test('the two copies are the same file, byte for byte', () => {
  assert.equal(read('design/js/render.js').compare(read('app/js/design/render.js')), 0);
  // the raster the print file is made of is copied the same way: it is the same painter in the reviewer's browser
  assert.equal(read('design/js/raster.js').compare(read('app/js/design/raster.js')), 0, 'design/js/raster.js and app/js/design/raster.js are one file');
  // P9: the popup says the customer's notes in the customer's own sentences, so the page reads the same notes.js the customer's page did
  assert.equal(read('design/js/notes.js').compare(read('app/js/design/notes.js')), 0, 'design/js/notes.js and app/js/design/notes.js are one file');
  // the products and templates tabs draw a template and build a config on the screen before it is saved: the document and the config are made
  // by the same code that makes the customer's (the page's doc.js, the «design» function's design-doc.js)
  assert.equal(read('design/js/doc.js').compare(read('app/js/design/doc.js')), 0, 'design/js/doc.js and app/js/design/doc.js are one file');
  assert.equal(read('supabase/functions/_shared/design-doc.js').compare(read('app/js/design/design-doc.js')), 0, 'the server’s design-doc.js and app/js/design/design-doc.js are one file');
  assert.equal(read('design/js/printfiles.js').compare(read('app/js/design/printfiles.js')), 0, 'design/js/printfiles.js and app/js/design/printfiles.js are one file');
});

test('it imports nothing: the print file in P7 needs the drawing and nothing of the screen', () => {
  const src = read('design/js/render.js').toString();
  assert.doesNotMatch(src, /^\s*import\s/m, 'no imports at all');
  assert.doesNotMatch(src, /require\(/);
  assert.doesNotMatch(src, /document\.|window\.|localStorage|fetch\(/, 'no DOM and no network');
});

test('the area is the picture: its own millimetres, and the print size in pixels at the product’s dpi', () => {
  const svg = renderSvg(doc(), AREA, opts);
  assert.match(svg, /viewBox="0 0 205 90"/);
  const sized = renderSvg(doc(), AREA, { ...opts, pxPerMm: 300 / 25.4 });
  assert.match(sized, /width="2421" height="1063"/, '20.5 × 9 cm at 300 dpi');
  assert.equal(pxOf(200, 300), 2362, 'PLAN section 13: 20 cm at 300 dpi');
  assert.equal(pxOf(150, 300), 1772, 'and 15 cm');
  for (const shape of ['circle', 'arch', 'heart']) assert.match(renderSvg(doc(), { ...AREA, shape }, opts), new RegExp(`clip-path="url\\(#area`));
  assert.match(shapePath('rect', 10, 10), /^M0 0H10V10H0Z$/);
});

test('words are words: escaped, both languages, and a line too long for its place is made smaller', () => {
  const d = doc();
  d.objs[3].t = '<script>alert(1)</script> & "quotes"';
  const svg = renderSvg(d, AREA, opts);
  assert.doesNotMatch(svg, /<script/);
  assert.match(svg, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;quotes&quot;/);
  const wide = doc(); wide.objs[3].mw = 10;
  const small = /font-size="([\d.]+)"/.exec(renderSvg(wide, AREA, opts))[1];
  assert.ok(Number(small) < 9, 'a long line shrinks to its own place');
  const en = renderSvg({ ...doc(), objs: [{ id: 't', k: 'text', t: 'Happy birthday', f: 'Cairo', c: '#005642', z: 9, al: 'left', x: 100, y: 40 }] }, AREA, { ...opts, dir: 'ltr' });
  assert.match(en, /direction="ltr"/);
  assert.match(en, /text-anchor="start"/);
});

test('a drawing handed in cannot act: scripts, handlers and foreign objects are gone', () => {
  const dirty = '<svg onload="alert(1)"><script>alert(2)</script><rect width="10" height="10" onclick="x()" fill="#000"/><foreignObject><body xmlns="http://www.w3.org/1999/xhtml">hi</body></foreignObject><a xlink:href="javascript:alert(3)"><text>t</text></a></svg>';
  const clean = safeArt(dirty);
  assert.doesNotMatch(clean, /<script|onload|onclick|foreignObject|javascript:/i);
  assert.match(clean, /<rect/);
  const svg = renderSvg({ ...doc(), objs: [{ id: 'a', k: 'art', tpl: 'mug-party', x: 100, y: 45, w: 205, h: 90 }] }, AREA, { ...opts, art: () => dirty });
  assert.doesNotMatch(svg, /<script|onload|onclick/i);
});

test('what is hidden is not drawn, and a picture we have no link for is a place, not a broken image', () => {
  const d = doc();
  d.objs[2].off = true;
  assert.doesNotMatch(renderSvg(d, AREA, opts), /<image /, 'the hidden photo');
  const noLink = renderSvg(doc(), AREA, { ...opts, photos: {} });
  assert.doesNotMatch(noLink, /<image /);
  assert.match(noLink, /fill="#DDD5C6"/, 'an empty place, drawn');
  const js = renderSvg(doc(), AREA, { ...opts, photos: { 'asset-1': 'javascript:alert(1)' } });
  assert.doesNotMatch(js, /javascript:/, 'a link that is not a picture is not followed');
});

test('a document’s fingerprint moves when the design moves, and not when only its ids do', () => {
  const a = doc(), b = doc();
  b.objs = b.objs.map((o) => ({ ...o, id: o.id + 'x' }));
  assert.equal(docKey(a), docKey(b), 'ids are not part of what the picture is');
  b.objs[3].t = 'حاجة تانية';
  assert.notEqual(docKey(a), docKey(b));
  b.objs[3].t = a.objs[3].t; b.objs[0].x = 10;
  assert.notEqual(docKey(a), docKey(b), 'a move is a change');
});
