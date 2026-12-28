// skin: reading a product's plain picture — which part of it takes the print, how light it is, and the shade that falls on it. The team's
// page reads a new picture with it (app/js/pages/design-photo.js), and the customer's cuts the design to that part and shades it. The
// prototype's own numbers (page/photo.js). Browser only: a picture whose pixels may not be read throws, and the caller goes without.
export const board = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1], far = (d, p, c) => Math.max(Math.abs(d[p] - c[0]), Math.abs(d[p + 1] - c[1]), Math.abs(d[p + 2] - c[2]));
const lum = (r, g, b) => r * .3 + g * .59 + b * .11;
/** Under this a product is dark: words on it start in cream. */
export const DARK = 130;
// from the starting points, over every neighbour that looks the same
export function spread(d, w, h, from, near, all, col, lim) {
  const seen = new Uint8Array(w * h), q = new Int32Array(w * h); let n = 0, m = 0; for (const p of from) if (!seen[p]) { seen[p] = 1; q[n++] = p; }
  const [x0, y0, x1, y1] = lim || [0, 0, w - 1, h - 1];
  while (m < n) { const p = q[m++], x = p % w, y = (p - x) / w, a = p * 4; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + i, v = y + j; if (u < x0 || v < y0 || u > x1 || v > y1) continue; const r = v * w + u, b = r * 4; if (seen[r] || (d[b + 3] < 200) !== (d[a + 3] < 200)) continue; if (Math.max(Math.abs(d[a] - d[b]), Math.abs(d[a + 1] - d[b + 1]), Math.abs(d[a + 2] - d[b + 2])) > near || far(d, b, col) > all) continue; seen[r] = 1; q[n++] = r; } }
  return { seen, n };
}
// the part that takes the print: one colour round the middle of the place it was given (box, in %)
export function surface(img, box, size) {
  const k = Math.min(1, size / Math.max(img.width, img.height)), c = board(img.width * k, img.height * k), w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
  const X0 = box[0] / 100 * w, Y0 = box[1] / 100 * h, W = box[2] / 100 * w, H = box[3] / 100 * h, pts = []; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) pts.push(Math.min(h - 1, Math.round(Y0 + H * j / 12)) * w + Math.min(w - 1, Math.round(X0 + W * i / 12)));
  const solid = pts.filter((p) => d[p * 4 + 3] > 200); if (!solid.length) return null; const col = [0, 1, 2].map((i) => mid(solid.map((p) => d[p * 4 + i])));
  return { d, w, h, col, light: lum(...col), ...spread(d, w, h, solid.filter((p) => far(d, p * 4, col) < 26), 15, 74, col, [Math.max(0, Math.floor(X0)), Math.max(0, Math.floor(Y0)), Math.min(w - 1, Math.ceil(X0 + W)), Math.min(h - 1, Math.ceil(Y0 + H))]), area: W * H };
}
/** The box round every point that is hit, in % of the picture. */
export const bounds = (w, h, hit) => { let a = w, b = h, c = -1, e = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (hit(y * w + x)) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } return c < 0 ? null : [a / w * 100, b / h * 100, (c - a + 1) / w * 100, (e - b + 1) / h * 100]; };
// the design's outline on this picture, and the shade that falls on it: null when the place is one plain surface already
export function skin(img, box) {
  let s; try { s = surface(img, box, 700); } catch (e) { return {}; } if (!s) return {}; const { w, h, seen, d } = s, share = s.n / s.area, out = { light: s.light, col: '#' + s.col.map((v) => v.toString(16).padStart(2, '0')).join('') };
  const fits = share > .5 && share < .985; let on = seen;
  if (fits) { const sum = new Uint32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += seen[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + r; } } const c = board(w, h), g = c.getContext('2d'), m = g.createImageData(w, h), q = 2; on = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - q), b = Math.max(0, y - q), e = Math.min(w, x + q + 1), f = Math.min(h, y + q + 1), v = (sum[f * (w + 1) + e] - sum[b * (w + 1) + e] - sum[f * (w + 1) + a] + sum[b * (w + 1) + a]) / ((e - a) * (f - b)), p = y * w + x; on[p] = v > .5 ? 1 : 0; m.data[p * 4 + 3] = Math.max(0, Math.min(255, (v - .34) * 255 / .32)); } g.putImageData(m, 0, 0); out.mask = c; }
  if (s.light > 118) { const l = []; for (let p = 0; p < w * h; p += 7) if (on[p]) l.push(lum(d[p * 4], d[p * 4 + 1], d[p * 4 + 2])); l.sort((a, b) => a - b); const top = l[Math.floor(l.length * .9)] || 255, c = board(w, h), g = c.getContext('2d'), m = g.createImageData(w, h); for (let p = 0; p < w * h; p++) if (on[p]) m.data[p * 4 + 3] = Math.max(0, Math.min(190, (1 - lum(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) / top) * 255)); g.putImageData(m, 0, 0); out.shade = c; }
  return out;
}
