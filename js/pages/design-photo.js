/* Reading a product's plain picture: what is the product, what is only its background, and which part of it takes the print.
   «اعمل تصميمك» › «المنتجات» uses it for a picture the team uploads, and for the store's own (a picture whose pixels the store does not
   let us read keeps its address and its size, and nothing else is guessed about it). */
(function () {
  'use strict';
  const board = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('picture')); i.src = src; });
  const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1], far = (d, p, c) => Math.max(Math.abs(d[p] - c[0]), Math.abs(d[p + 1] - c[1]), Math.abs(d[p + 2] - c[2]));
  const lum = (r, g, b) => r * .3 + g * .59 + b * .11;
  // from the starting points, over every neighbour that looks the same
  function spread(d, w, h, from, near, all, col, lim) {
    const seen = new Uint8Array(w * h), q = new Int32Array(w * h); let n = 0, m = 0; for (const p of from) if (!seen[p]) { seen[p] = 1; q[n++] = p; }
    const [x0, y0, x1, y1] = lim || [0, 0, w - 1, h - 1];
    while (m < n) { const p = q[m++], x = p % w, y = (p - x) / w, a = p * 4; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + i, v = y + j; if (u < x0 || v < y0 || u > x1 || v > y1) continue; const r = v * w + u, b = r * 4; if (seen[r] || (d[b + 3] < 200) !== (d[a + 3] < 200)) continue; if (Math.max(Math.abs(d[a] - d[b]), Math.abs(d[a + 1] - d[b + 1]), Math.abs(d[a + 2] - d[b + 2])) > near || far(d, b, col) > all) continue; seen[r] = 1; q[n++] = r; } }
    return { seen, n };
  }
  // the part that takes the print: one colour round the middle of the place it was given (box, in %)
  function surface(img, box, size) {
    const k = Math.min(1, size / Math.max(img.width, img.height)), c = board(img.width * k, img.height * k), w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
    const X0 = box[0] / 100 * w, Y0 = box[1] / 100 * h, W = box[2] / 100 * w, H = box[3] / 100 * h, pts = []; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) pts.push(Math.min(h - 1, Math.round(Y0 + H * j / 12)) * w + Math.min(w - 1, Math.round(X0 + W * i / 12)));
    const solid = pts.filter((p) => d[p * 4 + 3] > 200); if (!solid.length) return null; const col = [0, 1, 2].map((i) => mid(solid.map((p) => d[p * 4 + i])));
    return { d, w, h, col, light: lum(...col), ...spread(d, w, h, solid.filter((p) => far(d, p * 4, col) < 26), 15, 74, col, [Math.max(0, Math.floor(X0)), Math.max(0, Math.floor(Y0)), Math.min(w - 1, Math.ceil(X0 + W)), Math.min(h - 1, Math.ceil(Y0 + H))]), area: W * H };
  }
  const bounds = (w, h, hit) => { let a = w, b = h, c = -1, e = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (hit(y * w + x)) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } return c < 0 ? null : [a / w * 100, b / h * 100, (c - a + 1) / w * 100, (e - b + 1) / h * 100]; };
  // a plain background goes away by itself; a room, a table or a hand stays
  function wipe(d, w, h) {
    const rim = []; for (let x = 0; x < w; x += 3) rim.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += 3) rim.push(y * w, y * w + w - 1); const col = [0, 1, 2].map((i) => mid(rim.map((p) => d[p * 4 + i])));
    const like = rim.filter((p) => far(d, p * 4, col) < 24); if (like.length < rim.length * .82) return false; const { seen, n } = spread(d, w, h, like, 9, 34, col), share = n / (w * h);
    const core = () => { let t = 0, c = 0; for (let y = Math.round(h * .42); y < h * .58; y += 2) for (let x = Math.round(w * .42); x < w * .58; x += 2) { t++; c += seen[y * w + x]; } return c / t; }; if (share < .06 || share > .93 || core() > .3) return false; // it ran into the product: leave the picture alone
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; if (seen[p]) { d[p * 4 + 3] = 0; continue; } let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = x + i, v = y + j; if (u >= 0 && v >= 0 && u < w && v < h && seen[v * w + u]) s++; } if (s) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * (1 - s / 10)); }
    return true;
  }
  // a picture as the pages need it: { url, w, h, box: the product in it, face: its plain part }, both in %
  async function read(src, keep) {
    const i = await load(src), k = Math.min(1, 1200 / Math.max(i.width, i.height)), b = board(i.width * k, i.height * k), w = b.width, h = b.height, g = b.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, w, h); const out = { url: src, w, h, box: [0, 0, 100, 100], face: null, cut: false }; let m, c = b;
    try { m = g.getImageData(0, 0, w, h); } catch (e) { return out; } const d = m.data, bare = [0, w - 1, (h - 1) * w, h * w - 1].every((p) => d[p * 4 + 3] < 40);
    if (!bare && wipe(d, w, h)) { g.putImageData(m, 0, 0); out.cut = true; } if (bare || out.cut) out.box = bounds(w, h, (p) => d[p * 4 + 3] > 215) || out.box;
    if (out.cut) { // by itself now: it fills the picture, and gets back the soft shadow it lost with the background
      const [x, y, W, H] = out.box.map((v, n) => v / 100 * (n % 2 ? h : w)), big = Math.max(W, H), pad = big * .08, s = Math.min(1.6, 1100 / (big + pad * 2)), all = [W + pad * 2, H + pad * 2]; c = board(all[0] * s, all[1] * s); const t = c.getContext('2d', { willReadFrequently: true });
      Object.assign(t, { shadowColor: 'rgba(46,42,27,.36)', shadowBlur: big * .05 * s, shadowOffsetX: big * .012 * s, shadowOffsetY: big * .026 * s }); t.drawImage(b, x, y, W, H, pad * s, pad * s, W * s, H * s); Object.assign(out, { w: c.width, h: c.height, box: [pad / all[0] * 100, pad / all[1] * 100, W / all[0] * 100, H / all[1] * 100] });
    }
    if (!keep || out.cut) { out.url = c.toDataURL('image/webp', .9); if (!/^data:image\/webp/.test(out.url)) out.url = c.toDataURL('image/png'); }
    const [x, y, W, H] = out.box, s = surface(c, [x + W * .22, y + H * .28, W * .56, H * .5], 420), t = s && surface(c, out.box, 420); if (t) { const f = bounds(t.w, t.h, (p) => t.seen[p]); if (f && f[2] * f[3] > W * H * .12) out.face = f; } return out;
  }
  window.IBPhoto = { read, load };
})();
