// design-image: what a picture really is, from its own bytes — never from its name (PLAN section 14). The function `design` reads the
// first bytes of an upload and decides: a JPEG, a PNG or a WebP with its size, or nothing. An SVG is refused however it is named.

const u16 = (b, i) => (b[i] << 8) | b[i + 1];
const u16le = (b, i) => b[i] | (b[i + 1] << 8);
const u24le = (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

/** A JPEG's size from its start-of-frame marker. */
function jpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i += 1; continue; }
    const m = b[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = u16(b, i + 2);
    if (len < 2) return null;
    if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
      const h = u16(b, i + 5), w = u16(b, i + 7);
      return w > 0 && h > 0 ? { mime: 'image/jpeg', w, h } : null;
    }
    i += 2 + len;
  }
  return null;
}

/** A PNG's size from IHDR. */
function png(b) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || sig.some((v, i) => b[i] !== v)) return null;
  if (String.fromCharCode(b[12], b[13], b[14], b[15]) !== 'IHDR') return null;
  const w = u32(b, 16), h = u32(b, 20);
  return w > 0 && h > 0 ? { mime: 'image/png', w, h } : null;
}

/** A WebP's size from VP8X, VP8 or VP8L. */
function webp(b) {
  if (b.length < 30) return null;
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'RIFF' || String.fromCharCode(b[8], b[9], b[10], b[11]) !== 'WEBP') return null;
  const kind = String.fromCharCode(b[12], b[13], b[14], b[15]);
  if (kind === 'VP8X') return { mime: 'image/webp', w: u24le(b, 24) + 1, h: u24le(b, 27) + 1 };
  if (kind === 'VP8 ') return { mime: 'image/webp', w: u16le(b, 26) & 0x3fff, h: u16le(b, 28) & 0x3fff };
  if (kind === 'VP8L') { const bits = u32le(b, 21); return { mime: 'image/webp', w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 }; }
  return null;
}

/** { mime, w, h } for a real picture, or null for anything else — an SVG, a text file, a renamed something. */
export function sniffImage(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (b.length < 12) return null;
  const got = jpeg(b) || png(b) || webp(b);
  return got && got.w > 0 && got.h > 0 && got.w <= 40000 && got.h <= 40000 ? got : null;
}

/** The extension a stored file gets, from what it really is. */
export const extOf = (mime) => (mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : null);
