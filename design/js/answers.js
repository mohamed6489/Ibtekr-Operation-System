// answers: «أسئلة» — what the customer answered, on the sheet it is printed on, the way the prototype lays it (page/any.js `form`): one
// under the other in the middle, the first name big, a photo in a circle, and all of them smaller together when they are many, so the
// last one is never cut. Millimetres of the print area, like every other object. Plain ESM, no DOM: the page lays the sheet again with
// it after every answer, so what is printed is always what is in the boxes.
import { MAX_LINE_CHARS } from './doc.js';

const CHAR_W = 0.52, GAP = 3; // render.js measures a line with the same number; the space between two answers, in % of the height
const KIND = { big: { share: 32.5, lead: 1.25, lines: 3, wide: 0.94 }, line: { share: 15, lead: 1.35, lines: 2, wide: 0.9 }, long: { share: 30, lead: 1.35, lines: 5, wide: 0.9 }, photo: { share: 40 } };
const r2 = (v) => Math.round(v * 100) / 100;
/** A sentence, not a word: the longer answers have more lines and never the big letters. */
export const isLong = (q) => q.kind === 'text' && (Number(q.max) || MAX_LINE_CHARS) > 20;
/** The name an answer's object has on the sheet, from its question's own key. */
export const objOf = (key) => ('q-' + String(key).replace(/_/g, '-')).slice(0, 24);

/** Words in `n` lines, as even as they go. */
function wrap(t, n) {
  const all = t.split(/\s+/).filter(Boolean), most = Math.max(...all.map((x) => x.length));
  for (let cap = Math.max(most, Math.ceil(t.length / n)); ; cap += 1) {
    const out = [''];
    for (const x of all) { const at = out.length - 1, one = out[at] ? out[at] + ' ' + x : x; if (one.length <= cap) out[at] = one; else out.push(x); }
    if (out.length <= n) return out;
  }
}

/**
 * The objects of one place's answers.
 * @param {Array<{ key, kind: 'text'|'choice'|'photo', max?, t?, p?, z? }>} rows  the answers in their questions' order; z is the customer's
 *        own size for one of them, in millimetres
 * @param {{ w: number, h: number, shape?: string }} area
 * @param {{ name?: string, font?: string, colour?: string, safe?: number }} style  the first name's font, the rest's, and their colour
 */
export function layAnswers(rows, area, { name = 'cairo', font = 'cairo', colour = '#2E2A1B', safe = 0 } = {}) {
  if (!rows.length) return [];
  // a round place has less room than its box
  const cut = area.shape && area.shape !== 'rect' ? 0.72 : 1, W = area.w * cut, H = area.h * cut, side = Math.max(0, area.w - W) / 2, top = Math.max(0, area.h - H) / 2;
  const main = rows.find((q) => q.kind === 'text' && !isLong(q)), kind = (q) => KIND[q === main ? 'big' : q.kind === 'photo' ? 'photo' : isLong(q) ? 'long' : 'line'];
  const gap = (H * GAP) / 100, tall = Math.min(H * 0.94, H - safe * 2) - gap * (rows.length - 1), asked = rows.reduce((s, q) => s + kind(q).share, 0);
  const made = rows.map((q) => {
    const as = kind(q), room = (tall * as.share) / asked;
    if (q.kind === 'photo') { const s = rows.length > 1 ? Math.min(W * 0.46, H * 0.4, room) : Math.min(W, H) * 0.6; return { q, high: s, s }; }
    const wide = Math.min(W * as.wide, W - safe * 2), start = Number(q.z) > 0 ? Number(q.z) : q === main ? Math.min(W * 0.24, H * 0.26) : Math.min(W * 0.09, H * 0.11);
    let best = null;
    for (let n = 1; n <= as.lines; n += 1) {
      const l = wrap(String(q.t).trim() || ' ', n), z = Math.min(start, wide / (Math.max(...l.map((x) => x.length)) * CHAR_W), room / (l.length * as.lead));
      if (!best || z > best.z * 1.15) best = { l, z }; // one more line only where the letters gain from it
    }
    return { q, high: best.z * best.l.length * as.lead, z: best.z, t: best.l.join('\n'), wide };
  });
  let y = top + (H - made.reduce((s, m) => s + m.high, gap * (made.length - 1))) / 2;
  return made.map((m) => {
    const at = { id: objOf(m.q.key), x: r2(side + W / 2), y: r2(y + m.high / 2), a: 0 };
    y += m.high + gap;
    return m.s ? { ...at, k: 'frame', sh: 'circle', w: r2(m.s), h: r2(m.s), ...(m.q.p ? { p: m.q.p, zm: 1, px: 0.5, py: 0.5 } : {}) }
      : { ...at, k: 'text', t: m.t, f: m.q === main ? name : font, c: colour, z: r2(m.z), al: 'center', mw: r2(m.wide) };
  });
}
