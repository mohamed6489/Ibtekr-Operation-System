// turn: a product that turns, seen with the design going round it — the prototype's own way (page/turn.js). The picture stays, for a jar, a
// bottle or a can looks the same from every side, and the print goes round it. Our own mug is the exception: its handle goes round too, so it
// is photographed from every side (mug.js), and in the big preview it is the mug itself (mug3d.js). The rest is canvas 2D alone.
// T: { img, box: the product in the picture, face: its plain part (both in %), around: all the way round it in mm, w, h: the print in mm }, or mugOf(…)
import { angles, paintMug, spare } from './mug.js';
import { board, skin } from './skin.js';

export { angles, first, keptAt, mugOf } from './mug.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Turned by this much (in radians) from its front: what the page's «يمين» and «شمال» ask for. */
export const SIDES = [[0, 'front'], [-1.2, 'right'], [1.2, 'left']], MUG_SIDES = [[0, 'front'], [-0.95, 'right'], [0.95, 'left']];

/** Where the print stands on the picture, in %: as wide as the product, as high as its millimetres say. */
export function seat(T) {
  const [bx, by, bw, bh] = T.box, f = T.face || T.box, mm = bw / 100 * T.img.width * Math.PI / T.around, h = T.h * mm / T.img.height * 100, y = clamp(f[1] + f[3] / 2 - h / 2, by, Math.max(by, by + bh - h));
  return [bx, y, bw, Math.min(h, bh)];
}

/** One look at it: `tex` is the design laid flat (a canvas), `u` how far it has turned (0.5: the middle of the print is in front). */
export function paint(cv, T, tex, o = {}) {
  if (T.mug) { paintMug(cv, T, tex, o); return; }
  const { u = 0.5, z = 1 } = o, W = cv.width, H = cv.height, g = cv.getContext('2d'), I = T.img, [bx, by, bw, bh] = T.box.map((v, i) => v / 100 * (i % 2 ? I.height : I.width)), s = Math.min(W * 0.9 / bw, H * 0.86 / bh) * z, X = W / 2 - (bx + bw / 2) * s, Y = H / 2 - (by + bh / 2) * s, R = bw / 2 * s, cx = W / 2;
  g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(I, X, Y, I.width * s, I.height * s);
  if (tex) {
    const at = seat(T), y0 = Y + at[1] / 100 * I.height * s, h = at[3] / 100 * I.height * s, bend = R * 0.05, k = tex.width / T.w, turn = (u - 0.5) * T.around, [c, q] = spare('wrap', W, H);
    for (let j = Math.floor(-R); j < R; j++) { const sn = clamp((j + 0.5) / R, -1, 1), th = Math.asin(sn), co = Math.cos(th); let mm = th / TAU * T.around + turn; mm -= Math.round(mm / T.around) * T.around; const x = mm + T.w / 2; if (x < 0 || x >= T.w) continue; const sw = clamp(T.around / (TAU * R * Math.max(co, 0.1)) * k, 1, 14); q.drawImage(tex, Math.min(tex.width - sw, x * k), 0, sw, tex.height, cx + j, y0 + bend * (co - 1), 1.6, h); }
    if (T.skin === undefined) { try { T.skin = skin(I, at); } catch { T.skin = null; } T.sat = at.join(); } const m = T.sat === at.join() ? T.skin : null;
    q.globalCompositeOperation = 'destination-in'; q.drawImage((m && m.mask) || I, X, Y, I.width * s, I.height * s);
    q.globalCompositeOperation = 'source-atop'; if (m && m.shade) q.drawImage(m.shade, X, Y, I.width * s, I.height * s); const l = q.createLinearGradient(cx - R, 0, cx + R, 0); [[0, 0.42], [0.16, 0.12], [0.4, 0], [0.7, 0.04], [0.88, 0.18], [1, 0.5]].forEach(([p, a]) => l.addColorStop(p, `rgba(46,42,27,${a})`)); q.fillStyle = l; q.fillRect(0, 0, W, H); g.drawImage(c, 0, 0);
  }
}

/** On the screen: it turns by itself until a hand takes it. Our own mug is its photographs, turned by hand, until `solid` (the promise of
 *  mug3d.js) has brought the mug itself; `plain` is told where the browser cannot have it. → { turn(radians), map(tex, T), heat(0…1), stop() } */
export function show(box, T, tex, { u = T.mug ? 0.65 : 0.5, label = '', heat = 1, solid = null, plain = null } = {}) {
  const c = board(1100, 900); c.style.touchAction = 'pan-y'; if (label) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', label); } box.append(c);
  let d = null, to = null, held = false, dead = false, was = '', drawn = 0, real = null; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  c.onpointerdown = (e) => { d = [e.clientX, u]; held = true; to = null; c.setPointerCapture(e.pointerId); }; c.onpointermove = (e) => { if (d) u = d[1] - (e.clientX - d[0]) / 700; }; c.onpointerup = c.onpointercancel = () => { d = null; };
  const look = () => { const at = [u, heat, drawn].join(); if (at === was) return; was = at; paint(c, T, tex, { u, heat }); };
  const tick = () => { if (dead || real || !c.isConnected) return; if (!T.mug && !held && !calm) u += 0.0011; if (to !== null) { u += (to - u) * 0.12; if (Math.abs(to - u) < 0.001) { u = to; to = null; } } look(); requestAnimationFrame(tick); }; look(); requestAnimationFrame(tick);
  if (T.mug) angles().then(() => { drawn++; }, () => {}); // turned on one side before the rest had come: seen as it is now
  if (T.mug && solid) solid().then((m) => m.mug3d(box, T, tex, { label, u, spin: !held && !calm })).then((m) => { if (dead) { m.stop(); return; } real = m; m.heat(heat); c.remove(); }, () => { if (!dead && plain) plain(); });
  return {
    turn: (a) => { held = true; if (real) { real.turn(a); return; } u = ((u % 1) + 1) % 1; to = 0.5 - a / TAU; },
    map: (t, T1) => { tex = t; if (T1) T = T1; drawn++; if (real) real.map(tex, T); },
    heat: (v) => { heat = v; if (real) real.heat(v); },
    stop: () => { dead = true; c.remove(); if (real) real.stop(); },
  };
}
