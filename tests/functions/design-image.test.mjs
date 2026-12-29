// A picture is what its bytes say, never what its name says (PLAN section 14, INSTRUCTIONS P2 item 3): the function reads the first
// bytes of an upload and takes a JPEG, a PNG or a WebP — an SVG named .png is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extOf, sniffImage } from '../../supabase/functions/_shared/design-image.js';

const png = (w = 40, h = 40) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 0);
  const v = new DataView(b.buffer); v.setUint32(16, w); v.setUint32(20, h);
  b.set([8, 6, 0, 0, 0], 24);
  return b;
};
// a JPEG: SOI, an APP0 block, then a start-of-frame carrying the size
const jpeg = (w = 800, h = 600) => {
  const b = new Uint8Array(20 + 19);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00], 0);
  b.set([0xff, 0xc0, 0x00, 0x11, 0x08], 8);
  const v = new DataView(b.buffer); v.setUint16(13, h); v.setUint16(15, w);
  return b;
};
const webp = (w = 300, h = 200) => {
  const b = new Uint8Array(40);
  b.set([...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...new TextEncoder().encode('WEBP'), ...new TextEncoder().encode('VP8X')], 0);
  b[24] = (w - 1) & 0xff; b[25] = ((w - 1) >> 8) & 0xff; b[26] = ((w - 1) >> 16) & 0xff;
  b[27] = (h - 1) & 0xff; b[28] = ((h - 1) >> 8) & 0xff; b[29] = ((h - 1) >> 16) & 0xff;
  return b;
};
const text = (s) => new TextEncoder().encode(s);

test('each picture is read from its own header, with its size', () => {
  assert.deepEqual(sniffImage(png(1200, 900)), { mime: 'image/png', w: 1200, h: 900 });
  assert.deepEqual(sniffImage(jpeg(1772, 2362)), { mime: 'image/jpeg', w: 1772, h: 2362 });
  assert.deepEqual(sniffImage(webp(300, 200)), { mime: 'image/webp', w: 300, h: 200 });
});

test('an SVG is refused however it is named, and so is anything else that is not a picture', () => {
  assert.equal(sniffImage(text('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>')), null);
  assert.equal(sniffImage(text('<?xml version="1.0"?><svg/>')), null);
  assert.equal(sniffImage(text('not an image at all, just words')), null);
  assert.equal(sniffImage(new Uint8Array(0)), null);
  assert.equal(sniffImage(new Uint8Array(4)), null);
  assert.equal(sniffImage(null), null);
  // a PNG signature with no IHDR is not a PNG
  const broken = png(); broken[12] = 0x58;
  assert.equal(sniffImage(broken), null);
});

test('a picture too big to be real is refused, and the extension follows the bytes', () => {
  assert.equal(sniffImage(png(50000, 10)), null);
  assert.equal(sniffImage(png(10, 0)), null);
  assert.deepEqual([extOf('image/jpeg'), extOf('image/png'), extOf('image/webp'), extOf('image/svg+xml'), extOf('image/heic')], ['jpg', 'png', 'webp', null, null]);
});
