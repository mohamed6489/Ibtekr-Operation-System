// What can only be known by looking (decision 53): how wide the words really are in their own font, and whether they lie on something
// drawn. The prototype's own way, on the page's own renderer: the drawing alone and the words alone are painted small, and the share of
// the letters that is off the colour most of them stand on is measured — next to how the template itself puts its words, so a template
// that writes over its own drawing on purpose is not called unreadable. Browser only: notes.js, which decides, stays pure.

import { applyTemplate, newDoc } from './doc.js';
import { draw, loadFonts, loadPictures, paintPlan } from './raster.js';
import { textPlan } from './render.js';

const LOOK = 260; // the sheet is looked at this small, on its longer side
const MORE = 0.06; // more than the template's own words by this much of the letters
const paper = () => document.createElement('canvas');
let pen = null;

/** The ink of a text, from the middle of its object, in the sheet's millimetres — or null where the browser cannot say. */
export function inkBox(o, fonts, dir = 'rtl') {
  pen = pen || paper().getContext('2d');
  if (!pen || !o) return null;
  const p = textPlan(o), f = (fonts || []).find((x) => x.id === o.f) || {}, k = p.size / 100;
  pen.font = `${f.weight || 400} 100px "${f.family || o.f || 'Cairo'}"`;
  pen.textRendering = 'geometricPrecision'; // as the sheet and the file draw it (raster.js)
  pen.direction = dir; pen.textBaseline = 'alphabetic'; pen.textAlign = p.anchor === 'start' ? 'left' : p.anchor === 'end' ? 'right' : 'center';
  const box = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity };
  p.lines.forEach((line, i) => {
    if (!line.trim()) return;
    const m = pen.measureText(line), y = p.y0 + i * p.lead;
    box.l = Math.min(box.l, p.anchorX - m.actualBoundingBoxLeft * k); box.r = Math.max(box.r, p.anchorX + m.actualBoundingBoxRight * k);
    box.t = Math.min(box.t, y - m.actualBoundingBoxAscent * k); box.b = Math.max(box.b, y + m.actualBoundingBoxDescent * k);
  });
  return box.r > box.l && box.b > box.t ? box : null;
}

const pictures = {}; // the drawings already loaded, small
async function look(doc, area, opts) {
  const plan = paintPlan(doc, { w: area.w, h: area.h }, { ...opts, photos: {}, dpi: (LOOK / Math.max(area.w, area.h)) * 25.4 });
  await loadFonts(plan);
  const got = await loadPictures(plan, pictures);
  for (const [k, v] of got) pictures[k] = v;
  const c = paper(); draw(c, plan, got);
  return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
}
/** Of the letters: the part that is not on the colour most of them are on. */
export function lies(art, ink) {
  const seen = new Map(), at = [];
  for (let i = 0; i < ink.length; i += 4) if (ink[i + 3] > 90) { const q = art[i + 3] < 40 ? 'none' : (art[i] >> 4) + ',' + (art[i + 1] >> 4) + ',' + (art[i + 2] >> 4); seen.set(q, (seen.get(q) || 0) + 1); at.push(i); }
  if (!at.length) return 0;
  const top = [...seen].sort((x, y) => y[1] - x[1])[0][0], c = top === 'none' ? null : top.split(',').map((v) => Number(v) * 16 + 8);
  let off = 0;
  for (const i of at) { const none = art[i + 3] < 40; if (!c ? !none : none || Math.abs(art[i] - c[0]) + Math.abs(art[i + 1] - c[1]) + Math.abs(art[i + 2] - c[2]) > 90) off += 1; }
  return off / at.length;
}
const drawnOnly = (doc) => ({ ...doc, objs: (doc.objs || []).filter((o) => o && o.off !== true && o.k === 'art') }), alone = (doc, o) => ({ ...doc, bg: null, objs: [o] });
const own = new Map(); // how a template puts its own words on its own drawing

/** The words of a sheet that lie on its drawing: their ids. `opts` is what the page draws with (art, artBox, fonts, dir). */
export async function onDrawing(doc, area, tplOf, opts) {
  const out = new Set(), said = (doc.objs || []).filter((o) => o && o.k === 'text' && o.off !== true && String(o.t || '').trim()), art = drawnOnly(doc);
  if (!said.length || !art.objs.length) return out;
  const tpl = tplOf(art.objs[0].tpl), key = tpl ? [tpl.id, area.w, area.h].join('|') : '';
  if (tpl && !own.has(key)) {
    const t = applyTemplate(newDoc({ area }), tpl), mine = t.objs.filter((o) => o.k === 'text'), under = mine.length ? await look(drawnOnly(t), area, opts) : null;
    let most = 0; for (const o of mine) most = Math.max(most, lies(under, await look(alone(t, o), area, opts)));
    own.set(key, most);
  }
  const under = await look(art, area, opts);
  for (const o of said) if (lies(under, await look(alone(doc, o), area, opts)) > (own.get(key) || 0) + MORE) out.add(o.id);
  return out;
}
