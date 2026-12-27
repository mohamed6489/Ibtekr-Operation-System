// P7: the print file for paper, ceramic and wood — a PDF whose page is the print area's own size, carrying the design's pixels.
//
// Checked here rather than only by eye: the page size in points against the millimetres it came from, every object's offset in the
// cross-reference table against where the object really starts, and the image samples after inflating them back. A PDF that opens in a
// viewer but whose xref is wrong is a file a printer's machine will refuse, and it looks fine on a screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, inflateSync } from 'node:zlib';
import { buildPdf } from '../../design/js/pdf.js';

const deflate = async (bytes) => new Uint8Array(deflateSync(Buffer.from(bytes)));
const text = (u8) => Buffer.from(u8).toString('latin1');

// a 4 × 3 picture: red, green, blue, white / black, grey, red, green / blue, white, black, grey
const W = 4, H = 3;
const rgb = new Uint8Array([
  255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255,
  0, 0, 0, 128, 128, 128, 255, 0, 0, 0, 255, 0,
  0, 0, 255, 255, 255, 255, 0, 0, 0, 128, 128, 128,
]);

test('the page is the print area, in points, and the picture fills it', async () => {
  const pdf = await buildPdf({ wmm: 150, hmm: 200, width: W, height: H, rgb, deflate });
  const s = text(pdf);
  assert.match(s, /^%PDF-1\.4\n/);
  // 150 mm = 425.197 pt, 200 mm = 566.929 pt (72 pt to the inch, 25.4 mm to the inch)
  assert.match(s, /\/MediaBox\[0 0 425\.197 566\.929\]/);
  assert.match(s, /q\n425\.197 0 0 566\.929 0 0 cm\n\/Im0 Do\nQ\n/, 'the image is placed over the whole page');
  // the other way round: a 205 × 90 mm mug face
  const mug = text(await buildPdf({ wmm: 205, hmm: 90, width: W, height: H, rgb, deflate }));
  assert.match(mug, /\/MediaBox\[0 0 581\.102 255\.118\]/);
  assert.ok(s.endsWith('%%EOF\n'));
});

test('every object is where the cross-reference table says it is', async () => {
  const pdf = await buildPdf({ wmm: 150, hmm: 200, width: W, height: H, rgb, deflate });
  const s = text(pdf);
  const xrefAt = Number(/startxref\n(\d+)\n%%EOF/.exec(s)[1]);
  assert.equal(s.slice(xrefAt, xrefAt + 4), 'xref');
  const rows = [...s.slice(xrefAt).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  assert.equal(rows.length, 5, 'five objects: catalog, pages, page, contents, image');
  rows.forEach((offset, i) => {
    assert.equal(s.slice(offset, offset + 2), `${i + 1} `, `object ${i + 1} starts where the table says`);
  });
  // and the trailer names the catalog as the root, with a size one past the last object
  assert.ok(s.includes('trailer<</Size 6/Root 1 0 R>>'), 'the trailer names the catalog and a size one past the last object');
});

test('the image samples survive the trip: inflate them and the picture is the one handed in', async () => {
  const pdf = await buildPdf({ wmm: 150, hmm: 200, width: W, height: H, rgb, deflate });
  const buf = Buffer.from(pdf);
  const s = buf.toString('latin1');
  const at = s.indexOf('/Subtype/Image');
  const start = s.indexOf('stream\n', at) + 'stream\n'.length;
  const len = Number(/\/Length (\d+)>>stream\n/.exec(s.slice(at))[1]);
  const back = inflateSync(buf.subarray(start, start + len));
  assert.deepEqual([...back], [...rgb], 'every byte of the picture is in the file');
  assert.match(s.slice(at), /\/ColorSpace\/DeviceRGB\/BitsPerComponent 8\/Filter\/FlateDecode/, '8 bits a channel, RGB, deflated');
});

test('a file that would print the wrong size is refused, not written', async () => {
  await assert.rejects(() => buildPdf({ wmm: 0, hmm: 200, width: W, height: H, rgb, deflate }), /page size/);
  await assert.rejects(() => buildPdf({ wmm: 150, hmm: 200, width: 0, height: H, rgb, deflate }), /image size/);
  await assert.rejects(() => buildPdf({ wmm: 150, hmm: 200, width: W, height: H, rgb: rgb.subarray(0, 10), deflate }), /image samples/);
});
