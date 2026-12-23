// Made-up product photos for the search by a photo (0290 — 2026-12-23-product-photo-search.md): never the site's own (a public repository).
// picture(seed) draws the same picture from the same number — a wall and a few things on it, their shapes, colours and patterns by the
// number — as plain RGB; bmp() is its file. No module of Node's: the stand-in backend runs inside the page too (tools/demo).
const rnd = (seed) => { let a = (seed * 2654435761) | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const INK = [[196, 62, 48], [38, 84, 124], [32, 110, 72], [226, 170, 60], [120, 72, 140], [236, 226, 206], [44, 40, 36], [214, 122, 86], [92, 160, 172], [160, 112, 66], [240, 196, 200], [84, 96, 44]];
const mix = (a, b, k) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * k));
/** w × h pixels, RGB one after the other */
export function picture(seed, w = 126, h = 144) {
  const r = rnd(seed + 11); const pick = () => INK[Math.floor(r() * INK.length)]; const wall = mix(pick(), [250, 246, 238], 0.72); const floor = mix(pick(), [120, 90, 60], 0.5); const line = 0.62 + r() * 0.2;
  const things = Array.from({ length: 4 + Math.floor(r() * 4) }, () => ({ k: Math.floor(r() * 3), x: 0.15 + r() * 0.7, y: 0.15 + r() * 0.7, a: 0.1 + r() * 0.26, b: 0.1 + r() * 0.26, one: pick(), two: pick(), step: 0.03 + r() * 0.07, way: Math.floor(r() * 4) }));
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = x / w; const v = y / h; let c = v < line ? mix(wall, [255, 255, 255], 0.25 * (1 - v)) : mix(floor, [0, 0, 0], 0.3 * v);
    for (const t of things) {
      const dx = (u - t.x) / t.a; const dy = (v - t.y) / t.b; const into = t.k === 0 ? dx * dx + dy * dy < 1 : t.k === 1 ? Math.abs(dx) < 0.9 && Math.abs(dy) < 0.9 : dy > -0.9 && dy < 0.9 && Math.abs(dx) < (dy + 0.9) / 1.8;
      if (!into) continue; const s = t.way === 0 ? u : t.way === 1 ? v : t.way === 2 ? u + v : 0; const odd = t.way === 3 ? (Math.floor(u / t.step) + Math.floor(v / t.step)) % 2 : Math.floor(s / t.step) % 2; c = mix(odd ? t.one : t.two, [0, 0, 0], Math.min(0.25, 0.12 * (dx + 1)));
    }
    out.set(c, (y * w + x) * 3);
  }
  return out;
}
/** the picture as a BMP file's bytes */
export function bmp(rgb, w = 126, h = 144) {
  const row = Math.ceil((w * 3) / 4) * 4; const size = 54 + row * h; const b = new Uint8Array(size); const d = new DataView(b.buffer);
  b[0] = 66; b[1] = 77; d.setUint32(2, size, true); d.setUint32(10, 54, true); d.setUint32(14, 40, true); d.setInt32(18, w, true); d.setInt32(22, h, true); d.setUint16(26, 1, true); d.setUint16(28, 24, true); d.setUint32(34, row * h, true);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const from = (y * w + x) * 3; const to = 54 + (h - 1 - y) * row + x * 3; b[to] = rgb[from + 2]; b[to + 1] = rgb[from + 1]; b[to + 2] = rgb[from]; }
  return b;
}
export const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
/** the made-up photo a site address names («…/photo-12.webp»), as woo-sync's thumbs answers it — null when it names none */
export function photoAt(url) { const m = /\/photo-(\d+)\.(?:webp|jpe?g|png)$/.exec(String(url || '')); return m ? { type: 'image/bmp', data: b64(bmp(picture(Number(m[1])))) } : null; }
