// story: a question whose answer lands on a page of the product's own — a storybook's sentence with the child's name in it, a box of
// chocolates with a letter on every piece. The page is a row (`question.page`): its drawing, its words with the answers' places in them, and
// how it looks on the product. Everything is measured in hundredths of the page's width, and laid here into ordinary objects of the design,
// so the picture beside the question, the preview and the print file are one drawing. Plain ESM, no DOM: `measure` is handed in.
import { objOf } from './answers.js';

const r2 = (v) => Math.round(v * 100) / 100;
const TOKEN = /\{([a-z][a-z0-9_]*)(?:\|([^}]*)|=([^}]*))?\}/g;

/** A line of the row in its pieces. `{key}` is an answer, `{key|words}` has words of its own while there is none, and `{key=a:one,b:two}`
 *  says what goes with the choice that was made. → [{ s, key?, ph? }], `key` on what the customer wrote. */
export function pieces(text, val) {
  const out = []; let at = 0;
  for (const m of String(text ?? '').matchAll(TOKEN)) {
    if (m.index > at) out.push({ s: text.slice(at, m.index) });
    at = m.index + m[0].length;
    const { v = '', ph = '' } = val(m[1]) || {};
    if (m[3] != null) { const l = m[3].split(',').map((x) => [x.slice(0, x.indexOf(':')), x.slice(x.indexOf(':') + 1)]); out.push({ s: (l.find(([k]) => k === v) || l[0])[1] }); }
    else if (v || m[2] == null) out.push({ s: v || ph, key: m[1], ph: !v });
    else out.push({ s: m[2] });
  }
  if (at < String(text ?? '').length) out.push({ s: text.slice(at) });
  return out.filter((x) => x.s);
}
export const filled = (text, val) => pieces(text, val).map((x) => x.s).join('');

/** The words of a line, each in the pieces it is made of: a name may have a letter of the sentence stuck to it. */
function wordsOf(l) {
  const out = []; let open = false;
  for (const p of l) for (const part of p.s.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s/.test(part)) { open = false; continue; }
    if (open) out[out.length - 1].push({ ...p, s: part }); else out.push([{ ...p, s: part }]);
    open = true;
  }
  return out;
}
/** The words that sit next to each other in one colour are one object: letters keep their shapes and the space between them. */
function runsOf(words) {
  const out = [];
  words.forEach((w, i) => w.forEach((p, j) => {
    const last = out[out.length - 1], space = i > 0 && j === 0;
    if (last && last.key === p.key) last.s += (space ? ' ' : '') + p.s; else out.push({ ...p, space });
  }));
  return out;
}

/** render.js draws a text with its baseline this far under its middle, whatever the font. */
const MID = 0.36;

/**
 * @param {any} page  the row's page
 * @param {{ w: number, h: number }} area  millimetres
 * @param {{ lang: string, val: (key: string) => { v: string, ph: string }, scale: (key: string) => number, measure: (s: string, font: string) => number, fontOf: (id: string) => string, sit?: (font: string) => number, waiting?: boolean }} by
 *        `measure`: how wide the words are at the size of one; `sit`: how far under the middle of its line a font's
 *        baseline is, at the size of one (each font has its own: a line sits where the prototype's sits); `waiting`: with the places of the answers still to come
 * @returns {{ objs: any[], bg: string|null, marks: any[] }}  `marks`: where every answer is, and which of them is only a place
 */
export function layPage(page, area, { lang, val, scale, measure, fontOf, sit = () => MID, waiting = false }) {
  const u = area.w / 100, objs = [], marks = [], full = { x: r2(area.w / 2), y: r2(area.h / 2), w: r2(area.w), h: r2(area.h) }, rtl = lang !== 'en', of = (t) => (t && typeof t === 'object' ? t[lang] || t.ar : t) || '';
  let n = 0;
  const word = (s, key, x, y, z, font, c) => objs.push({ id: key ? `a${++n}-${objOf(key)}`.slice(0, 24).replace(/-+$/, '') : 'w' + (++n), k: 'text', t: s, f: fontOf(font), c, z: r2(z), al: 'center', x: r2(x), y: r2(y), a: 0 });
  if (page.art) objs.push({ id: 'page', k: 'art', tpl: filled(page.art, val), over: false, ...full });
  const face = page.face, pic = face && val(face.key).v;
  if (pic) objs.push({ id: objOf(face.key), k: 'frame', sh: face.sh || 'rect', x: r2((face.x + face.w / 2) * u), y: r2((face.y + face.h / 2) * u), w: r2(face.w * u), h: r2(face.h * u), a: 0, p: pic, zm: 1, px: 0.5, py: 0.5 });
  if (page.over && (!face || pic)) objs.push({ id: 'over', k: 'art', tpl: filled(page.art, val), over: true, ...full });

  for (const b of page.words || []) {
    const [bx, by, bw, bh] = b.box.map((v) => v * u), gap = (b.gap || 0) * u;
    const parts = b.parts.map((p) => {
      const l = pieces(of(p.t), val); if (!waiting && l.some((x) => x.ph)) return null;
      const say = l.map((x) => x.s).join(''), font = fontOf(p.f), words = wordsOf(l), wide = (s) => measure(s, font), sp = wide(' '), small = (r) => (r.ph && p.small) || 1, runW = (r) => wide(r.s) * small(r), lineW = (w) => runsOf(w).reduce((s, r) => s + runW(r) + (r.space ? sp : 0), 0);
      let z = (p.per ? Math.min(p.z, p.per / Math.max(1, [...say].length)) : p.z) * scale(p.key) * u;
      const wrap = () => { const lines = [[]]; for (const w of words) { const now = lines[lines.length - 1]; if (p.one || !now.length || lineW([...now, w]) * z <= bw) now.push(w); else lines.push([w]); } return lines; };
      const one = { p, small, runW, sp, get z() { return z; }, lines: wrap(), less() { z *= 0.94; one.lines = wrap(); }, wide: () => one.lines.some((w) => lineW(w) * z > bw * 1.001), high: () => one.lines.length * z * p.lead };
      return one;
    }).filter(Boolean);
    const tall = () => parts.reduce((s, x) => s + x.high(), gap * (parts.length - 1));
    // words too big for their place go down to the biggest that fits
    for (const x of parts) for (let i = 0; i < 24 && (x.wide() || tall() > bh * 1.001); i += 1) x.less();
    let y = by + Math.max(0, bh - tall()) * ({ mid: 0.5, end: 1 }[b.at] || 0);
    for (const x of parts) {
      for (const l of x.lines) {
        const runs = runsOf(l), all = runs.reduce((s, r) => s + (x.runW(r) + (r.space ? x.sp : 0)) * x.z, 0), cy = y + (x.z * x.p.lead) / 2, low = sit(fontOf(x.p.f));
        let at = bx + bw / 2 + (rtl ? all / 2 : -all / 2);
        for (const r of runs) {
          const z = x.z * x.small(r), w = x.runW(r) * x.z, go = rtl ? -1 : 1; if (r.space) at += go * x.sp * x.z;
          word(r.s, r.key, at + (go * w) / 2, cy + low * x.z - MID * z, z, x.p.f, (r.key && x.p.hi) || x.p.c);
          if (r.key) marks.push({ key: r.key, ph: !!r.ph, x: r2(Math.min(at, at + go * w)), y: r2(cy + low * (x.z - z) - z * 0.62), w: r2(w), h: r2(z * 1.24) });
          at += go * w;
        }
        y += x.z * x.p.lead;
      }
      y += gap;
    }
  }

  const c = page.cells;
  if (c) { // a letter on each piece, in the middle rows, from the side the name is read from
    const { v, ph } = val(c.key), l = [...(v.trim() || (waiting ? of(c.ph) || ph : ''))].filter((x) => x.trim() && !/[\u064B-\u065F]/.test(x)).slice(0, c.cols * 2), back = /[\u0600-\u06FF]/.test(l.join('')), half = Math.ceil(l.length / 2);
    (l.length > c.cols ? [l.slice(0, half), l.slice(half)] : [l]).forEach((row, j) => { const off = Math.floor((c.cols - row.length) / 2); row.forEach((x, i) => word(x.toUpperCase(), c.key, (c.x + (back ? c.cols - 1 - off - i : off + i) * c.dx) * u, (c.y + (j + 1) * c.dy - c.z * 0.1) * u, c.z * scale(c.key) * u, c.f, c.c)); });
  }
  return { objs, bg: page.bg ? filled(page.bg, val) : null, marks };
}
