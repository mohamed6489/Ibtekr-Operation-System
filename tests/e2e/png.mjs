// png: a picture made up for a test, by its pixels — pngOf(w, h, (x, y) => [r, g, b]) → its bytes.
import zlib from 'node:zlib';

export function pngOf(w, h, at) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(at(x, y), y * (w * 3 + 1) + 1 + x * 3);
  const part = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(b.length + 8); out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE(zlib.crc32(b), b.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}

/** What is on the screen inside a locator, at these points of it (parts of its width and height) → a [r, g, b] each. */
export async function shown(loc, ...points) {
  // the page may draw it again under the camera: another look, up to three. Playwright has two words for that one miss — the node went before
  // the camera reached it («not attached»), or between its place and its picture («not visible or not an HTMLElement»: CI 29 Dec)
  const take = (left) => loc.screenshot({ animations: 'disabled', timeout: 8000 }).catch((e) => { if (left > 0 && /not attached|not visible or not an HTMLElement/.test(String(e))) return take(left - 1); throw e; });
  const b64 = (await take(3)).toString('base64');
  return loc.page().evaluate(async ([b, l]) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
    return l.map(([x, y]) => [...g.getImageData(Math.min(c.width - 1, Math.floor(x * c.width)), Math.min(c.height - 1, Math.floor(y * c.height)), 1, 1).data].slice(0, 3)); }, [b64, points]);
}
/** Two colours a person would call the same. */
export const near = (a, b, by = 24) => a.every((v, i) => Math.abs(v - b[i]) <= by);
