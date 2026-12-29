// mug: our own mug in photographs — 24 angles of the real thing from the studio (tools/design-studio; decision 8: no product is drawn) — with
// the design wrapped round its wall, the prototype's own way and numbers (page/mug.js). A sheet is one angle, in cells: warm · cold · white ·
// where the print falls ‖ the light on the print (magic · white) · the shadow on the table. The magic mug is black until something hot is in it.
import { board } from './skin.js';

const TAU = Math.PI * 2, N = 24, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), spares = {};
/** A board to work on, kept between one drawing and the next: clean, and at this size. → [it, its context] */
export const spare = (k, w, h) => { const c = spares[k] = spares[k] || board(w, h); if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h }); const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, w, h); return [c, g]; };

// where the glazed wall stands in every photograph: half its width, its top and bottom edge at the side and in front, and the centimetres across it
export const WALL = { ar: 1.06, xt: 0.2551, xb: 0.25138, yt: [0.22431, 0.24892], yb: [0.73413, 0.78223], cm: 16.2 };
const CELL = { warm: [0, 0], cold: [1, 0], white: [2, 0], mask: [3, 0], light: [0, 1], lightWhite: [1, 1], shade: [2, 1, 0.5] };

// ---- the photographs: beside this file on the customer's page. The team's page is another address, so it says where they are
let home = new URL('../img/mug/', import.meta.url).href;
export const keptAt = (url) => { home = url; };
const im = {}, asked = {}, name = (i) => String(i).padStart(2, '0');
const one = (k) => (asked[k] = asked[k] || new Promise((ok, no) => { const i = new Image(); i.onload = () => { im[k] = i; ok(i); }; i.onerror = () => { delete asked[k]; no(new Error('mug: ' + k)); }; i.src = home + k + '.webp'; }));
export const want = (...l) => Promise.all(l.map(one)), photo = (k) => im[k] || null;
/** What it is seen with at once, its front and its side; and every angle, for when it is turned. */
export const first = () => want(name(0), name(3)), angles = () => want(...Array.from({ length: N }, (_, i) => name(i)));
const near = (u) => { const i = ((Math.round((u - 0.5) * N) % N) + N) % N; for (let d = 0; d <= N / 2; d++) for (const j of [i + d, i - d]) { const q = (j + N) % N; if (im[name(q)]) return q; } return -1; };

/** The mug, for a print of these millimetres. `kind`: 'magic' or 'white'. All the way round it is 258 mm, and its wall is 95 high. */
export const mugOf = ({ w, h }, kind) => ({ mug: kind === 'magic' ? 'magic' : 'white', around: Math.max(258, w), tall: Math.max(95, h), w, h });

const wraps = new WeakMap();
/** The whole way round it: white, with the print in the middle, and at both ends the gap its handle stands in. */
export function wrapOf(tex, T) {
  let c = wraps.get(tex); if (c) return c;
  c = board(1548, 570); const g = c.getContext('2d'), w = c.width * T.w / T.around, h = c.height * T.h / T.tall;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(tex, (c.width - w) / 2, (c.height - h) / 2, w, h);
  wraps.set(tex, c); return c;
}
/** Where a photograph stands on a board this size, so that the mug is as big as the board lets it be. */
export const place = (w, h, z) => { const S = 2 * Math.min(w * 0.27, h * 0.325) * z / (2 * WALL.xt); return { S, X: (w - S) / 2, Y: (h - S * WALL.ar) / 2 }; };
/** One cell of one angle. */
export const cell = (g, k, i, { S, X, Y }) => { const t = im[name(i)]; if (!t) return; const w = t.width / 4, h = t.height / 2, [a, b, z = 1] = CELL[k]; g.drawImage(t, a * w, b * h, w * z, h * z, X, Y, S, S * WALL.ar); };

/** One look at it: `u` is how far it has turned (0.5: the middle of the print is in front), `heat` from cold (0) to hot (1). */
export function paintMug(cv, T, tex, { u = 0.625, z = 1, heat = 1 } = {}) {
  const w = cv.width, h = cv.height, g = cv.getContext('2d'), white = T.mug === 'white', hot = white ? 1 : heat, i = near(u);
  g.clearRect(0, 0, w, h); if (i < 0) return; g.imageSmoothingQuality = 'high';
  const at = place(w, h, z), { S, Y } = at, cx = w / 2, Rt = S * WALL.xt, Rb = S * WALL.xb, H = S * WALL.ar;
  cell(g, 'shade', i, at); if (hot < 1) { cell(g, 'cold', i, at); if (hot <= 0.001) return; }
  const [b, r] = spare('hot', w, h); cell(r, white ? 'white' : 'warm', i, at);
  if (tex) { // the design goes round the wall a column at a time, under the photograph's own light
    const wrap = wrapOf(tex, T), W = wrap.width, [t, q] = spare('wrap', w, h), n = Math.ceil(Rt * 2);
    for (let j = 0; j < n; j++) {
      const s = clamp((j + 0.5) / Rt - 1, -1, 1), th = Math.asin(s), co = Math.cos(th), uu = (((u + th / TAU) % 1) + 1) % 1;
      const y0 = Y + H * (WALL.yt[0] + (WALL.yt[1] - WALL.yt[0]) * co), y1 = Y + H * (WALL.yb[0] + (WALL.yb[1] - WALL.yb[0]) * co), sw = clamp(W / (TAU * Rt * Math.max(co, 0.12)), 1, 9);
      // wider than its own pixel on both sides: a leaning column has soft edges, and two of them side by side would let the wall show through
      q.setTransform(1, 0, s * (Rb - Rt) / (y1 - y0), 1, cx + s * Rt - 0.5, y0); q.drawImage(wrap, clamp(uu * W - sw * 1.2, 0, W - sw * 2.4), 0, sw * 2.4, wrap.height, -0.7, 0, 2.4, y1 - y0);
    }
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-in'; cell(q, 'mask', i, at); q.globalCompositeOperation = 'source-over'; cell(q, white ? 'lightWhite' : 'light', i, at);
    r.drawImage(t, 0, 0);
  }
  if (hot < 1) { // the drink warms it from the bottom up
    const y0 = Y + H * 0.19, y1 = Y + H * WALL.yb[1], k = r.createLinearGradient(0, y1, 0, y0);
    for (let j = 0; j <= 16; j++) { const v = j / 16; k.addColorStop(v, `rgba(0,0,0,${clamp((hot * 1.3 - v) / 0.28, 0, 1)})`); }
    r.globalCompositeOperation = 'destination-in'; r.fillStyle = k; r.fillRect(0, 0, w, h);
  }
  g.drawImage(b, 0, 0);
}
