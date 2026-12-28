// pdf: the print file for paper, ceramic and wood (PLAN section 13) — one page, at the print area's own size, carrying the design
// drawn at the product's dpi.
//
// Written here rather than with a library, because a library is a question and this is small: one page, one image, FlateDecode. The
// image is the raster from raster.js, so the Arabic in it is the browser's own shaping and no font travels in the file — a PDF has no
// shaper of its own, only glyphs already placed, which is why a font embedded in it would not have solved the three fonts that fail.
//
// The deflate is the platform's own CompressionStream('deflate'), which is zlib, which is what FlateDecode reads. The node test hands
// in its own deflate instead, so the assembly can be checked without a browser.

const PT_PER_MM = 72 / 25.4;
const r3 = (v) => Math.round(v * 1000) / 1000;

const bytesOf = (s) => new TextEncoder().encode(s);
const concat = (parts) => {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/** The platform's zlib deflate, as a promise of bytes. */
export async function deflateZlib(bytes) {
  if (typeof CompressionStream !== 'function') throw new Error('no CompressionStream');
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * A PDF with a page for each face: the page is the print area, and its picture fills it.
 * @param {object} p  one face ({ wmm, hmm, width, height, rgb }) or `pages`, a list of them in the order they print
 * @param {(b: Uint8Array) => Promise<Uint8Array>} [p.deflate]  defaults to deflateZlib
 * @returns {Promise<Uint8Array>} the file
 */
export async function buildPdf({ pages = null, deflate = deflateZlib, ...one }) {
  const list = pages || [one];
  if (!list.length) throw new Error('no pages');
  const header = bytesOf('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  const objects = [bytesOf('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n'),
    bytesOf(`2 0 obj<</Type/Pages/Kids[${list.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]/Count ${list.length}>>endobj\n`)];
  for (let i = 0; i < list.length; i++) {
    const { wmm, hmm, width, height, rgb, z: ready = null } = list[i];
    const w = r3(Number(wmm) * PT_PER_MM), h = r3(Number(hmm) * PT_PER_MM), at = 3 + i * 3;
    if (!(w > 0 && h > 0)) throw new Error('page size');
    if (!(width > 0 && height > 0)) throw new Error('image size');
    if (!ready && (!rgb || rgb.length !== width * height * 3)) throw new Error('image samples');
    const z = ready || await deflate(rgb);
    const content = bytesOf(`q\n${w} 0 0 ${h} 0 0 cm\n/Im0 Do\nQ\n`);
    objects.push(
      bytesOf(`${at} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</Im0 ${at + 2} 0 R>>>>/Contents ${at + 1} 0 R>>endobj\n`),
      concat([bytesOf(`${at + 1} 0 obj<</Length ${content.length}>>stream\n`), content, bytesOf('endstream\nendobj\n')]),
      concat([bytesOf(`${at + 2} 0 obj<</Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/FlateDecode/Length ${z.length}>>stream\n`), z, bytesOf('\nendstream\nendobj\n')]));
  }
  const offsets = [];
  let at = header.length;
  for (const o of objects) { offsets.push(at); at += o.length; }
  const pad = (v) => String(v).padStart(10, '0');
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${pad(o)} 00000 n \n`).join('')}`;
  return concat([header, ...objects, bytesOf(xref), bytesOf(`trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${at}\n%%EOF\n`)]);
}

/** A PNG blob's samples as the PDF wants them: 3 bytes a pixel, top row first, on white. */
export async function pngToRgb(blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const rgb = new Uint8Array(c.width * c.height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    rgb[j] = data[i]; rgb[j + 1] = data[i + 1]; rgb[j + 2] = data[i + 2];
  }
  return { rgb, width: c.width, height: c.height };
}
