/* Reading a product's plain picture: what is the product, what is only its background, and which part of it takes the print.
   «اعمل تصميمك» › «المنتجات» uses it for a picture the team uploads, and for the store's own (a picture whose pixels the store does not
   let us read keeps its address and its size, and nothing else is guessed about it). */
(function () {
  'use strict';
  // the reading itself is the customer page's own file (design/js/skin.js = app/js/design/skin.js): app.js loads it when a picture is read
  let K = null; const tools = async () => { K = K || await import('../design/skin.js'); return K; };
  // one of our own files comes with leave to read its pixels, when it is asked for with it
  const load = (src) => new Promise((ok, no) => { const i = new Image(); if (/\/storage\/v1\/object\/public\//.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('picture')); i.src = src; });
  // a plain background goes away by itself; a room, a table or a hand stays
  function wipe(d, w, h) {
    const rim = []; for (let x = 0; x < w; x += 3) rim.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += 3) rim.push(y * w, y * w + w - 1); const col = [0, 1, 2].map((i) => K.mid(rim.map((p) => d[p * 4 + i])));
    const like = rim.filter((p) => K.far(d, p * 4, col) < 24); if (like.length < rim.length * .82) return false; const { seen, n } = K.spread(d, w, h, like, 9, 34, col), share = n / (w * h);
    const core = () => { let t = 0, c = 0; for (let y = Math.round(h * .42); y < h * .58; y += 2) for (let x = Math.round(w * .42); x < w * .58; x += 2) { t++; c += seen[y * w + x]; } return c / t; }; if (share < .06 || share > .93 || core() > .3) return false; // it ran into the product: leave the picture alone
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; if (seen[p]) { d[p * 4 + 3] = 0; continue; } let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = x + i, v = y + j; if (u >= 0 && v >= 0 && u < w && v < h && seen[v * w + u]) s++; } if (s) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * (1 - s / 10)); }
    return true;
  }
  const bareIn = (d, w, h) => [0, w - 1, (h - 1) * w, h * w - 1].every((p) => d[p * 4 + 3] < 40), solidIn = (d, w, h) => K.bounds(w, h, (p) => d[p * 4 + 3] > 215);
  // the plain part of the product, which the print goes on: one colour round its middle
  const faceIn = (c, [x, y, W, H]) => { const s = K.surface(c, [x + W * .22, y + H * .28, W * .56, H * .5], 420), t = s && K.surface(c, [x, y, W, H], 420), f = t && K.bounds(t.w, t.h, (p) => t.seen[p]); return f && f[2] * f[3] > W * H * .12 ? f : null; };
  // a picture as the pages need it: { url, w, h, box: the product in it, face: its plain part }, both in % — `blind` when its pixels may not be read
  async function read(src, keep) {
    const { board } = await tools(), i = await load(src), k = Math.min(1, 1200 / Math.max(i.width, i.height)), b = board(i.width * k, i.height * k), w = b.width, h = b.height, g = b.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, w, h); const out = { url: src, w, h, box: [0, 0, 100, 100], face: null, cut: false }; let m, c = b;
    try { m = g.getImageData(0, 0, w, h); } catch (e) { return { ...out, blind: true }; } const d = m.data, bare = bareIn(d, w, h);
    if (!bare && wipe(d, w, h)) { g.putImageData(m, 0, 0); out.cut = true; } if (bare || out.cut) out.box = solidIn(d, w, h) || out.box;
    if (out.cut) { // by itself now: it fills the picture, and gets back the soft shadow it lost with the background
      const [x, y, W, H] = out.box.map((v, n) => v / 100 * (n % 2 ? h : w)), big = Math.max(W, H), pad = big * .08, s = Math.min(1.6, 1100 / (big + pad * 2)), all = [W + pad * 2, H + pad * 2]; c = board(all[0] * s, all[1] * s); const t = c.getContext('2d', { willReadFrequently: true });
      Object.assign(t, { shadowColor: 'rgba(46,42,27,.36)', shadowBlur: big * .05 * s, shadowOffsetX: big * .012 * s, shadowOffsetY: big * .026 * s }); t.drawImage(b, x, y, W, H, pad * s, pad * s, W * s, H * s); Object.assign(out, { w: c.width, h: c.height, box: [pad / all[0] * 100, pad / all[1] * 100, W / all[0] * 100, H / all[1] * 100] });
    }
    if (!keep || out.cut) { out.url = c.toDataURL('image/webp', .9); if (!/^data:image\/webp/.test(out.url)) out.url = c.toDataURL('image/png'); }
    out.face = faceIn(c, out.box); return out;
  }
  // where the product is in a picture that stays as it is, and its plain part (both in %)
  async function look(src) {
    const { board } = await tools(), i = await load(src), k = Math.min(1, 700 / Math.max(i.width, i.height)), c = board(i.width * k, i.height * k), w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, w, h); const m = g.getImageData(0, 0, w, h), d = m.data, bare = bareIn(d, w, h), alone = bare || wipe(d, w, h);
    if (alone && !bare) g.putImageData(m, 0, 0); const box = (alone && solidIn(d, w, h)) || [0, 0, 100, 100]; return { box, face: faceIn(c, box) };
  }
  // is it dark where the print sits (box, in %)
  async function dark(src, box) { const { skin, DARK } = await tools(), v = skin(await load(src), box).light; return v == null ? null : v < DARK; }
  window.IBPhoto = { read, look, dark, load };
})();
