// doc: the design the customer is making, and the steps they can undo. Everything is in millimetres of the print area (PLAN
// section 9), text size included; the page shows centimetres and pixels. This is the browser's own copy of the shape the server
// keeps (supabase/functions/_shared/design-doc.js cleans what it receives), and design/js/render.js draws it.

export const DOC_VERSION = 1;
export const MAX_OBJS = 40;
export const MAX_LINE_CHARS = 60;
export const MAX_LINES = 6;
const MM_PER_INCH = 25.4;
const round = (v) => Math.round(v * 100) / 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** A text's size in CSS pixels at its real size on the screen (96 dpi), and back. */
export const pxOfMm = (mm) => Math.max(1, Math.round((mm / MM_PER_INCH) * 96));
export const mmOfPx = (px) => round((px / 96) * MM_PER_INCH);

let seq = 0;
export const uid = (k = 'o') => `${k}${Date.now().toString(36).slice(-4)}${(seq++).toString(36)}`.slice(0, 24);

/** A new, empty document for one print area — or one started from a template. */
export function newDoc({ area, template = null, bg = null } = {}) {
  const doc = { v: DOC_VERSION, w: round(area.w), h: round(area.h), bg: bg ?? ((template && template.bg) || null), objs: [] };
  if (template) applyTemplate(doc, template);
  return doc;
}

/** A template's drawing and words, on the area the document is for. A template is drawn once, in the millimetres of the product
 *  it was made for (its `w`/`h`), so on another area of the same proportions its elements are measured by the same factor; its
 *  drawing keeps its own units and the renderer gives it its own viewBox. Words are copied, so the customer's own words never
 *  change the template, and the photos the customer already put on the design come with them. */
export function applyTemplate(doc, template) {
  const keep = doc.objs.filter((o) => o.k === 'photo' || (o.k === 'frame' && o.p));
  const k = template.w > 0 && template.h > 0 ? Math.min(doc.w / template.w, doc.h / template.h) : 1;
  const at = (v) => round((Number(v) || 0) * k);
  const fresh = (template.objs || []).map((o) => {
    const one = { ...o, id: uid(o.k === 'text' ? 't' : 'a'), x: at(o.x), y: at(o.y) };
    if (Number.isFinite(o.w)) one.w = at(o.w);
    if (Number.isFinite(o.h)) one.h = at(o.h);
    if (Number.isFinite(o.z)) one.z = at(o.z);
    if (Number.isFinite(o.mw)) one.mw = at(o.mw);
    if (o.k === 'text') one.t = typeof o.t === 'string' ? o.t : (o.t?.ar ?? '');
    return one;
  });
  const art = template.art ? [{ id: uid('a'), k: 'art', tpl: template.id, x: round(doc.w / 2), y: round(doc.h / 2), w: round(doc.w), h: round(doc.h) }] : [];
  // the part of the drawing that sits over the customer's photo is its own layer, above the frames and under the words
  if (template.over) {
    const over = { id: uid('a'), k: 'art', tpl: template.id, over: true, x: round(doc.w / 2), y: round(doc.h / 2), w: round(doc.w), h: round(doc.h) };
    const firstText = fresh.findIndex((o) => o.k === 'text');
    fresh.splice(firstText < 0 ? fresh.length : firstText, 0, over);
  }
  doc.objs = [...art, ...fresh, ...keep].slice(-MAX_OBJS);
  if (template.bg) doc.bg = template.bg;
  return doc;
}

export const clone = (doc) => JSON.parse(JSON.stringify(doc));
export const isText = (o) => o && o.k === 'text';
export const isPicture = (o) => o && (o.k === 'photo' || (o.k === 'frame' && o.p));

/** Every change the customer makes goes through here, so undo and redo walk them back one at a time (PLAN section 4). */
export class History {
  constructor(doc, limit = 60) { this.limit = limit; this.stack = [JSON.stringify(doc)]; this.at = 0; }
  get doc() { return JSON.parse(this.stack[this.at]); }
  /** Keep a change: everything after the current step is dropped, as in every editor. */
  push(doc) {
    const s = JSON.stringify(doc);
    if (s === this.stack[this.at]) return false;
    this.stack = this.stack.slice(0, this.at + 1);
    this.stack.push(s);
    if (this.stack.length > this.limit) this.stack.shift();
    this.at = this.stack.length - 1;
    return true;
  }
  /** A change made by dragging or typing, before it is worth a step of its own: the same step is overwritten. */
  replace(doc) {
    this.stack[this.at] = JSON.stringify(doc);
    return this.doc;
  }
  /** The first change of one edit: it becomes a step of its own, so «تراجع» comes back to what was there before it. Every
   *  change after it in the same edit overwrites that step instead of adding another (typing a word is one undo, not twenty). */
  edit(doc) {
    if (this.open) { this.stack[this.at] = JSON.stringify(doc); return this.doc; }
    this.open = true;
    this.push(doc);
    return this.doc;
  }
  /** The edit is over: the next one starts a new step. */
  end() { this.open = false; return this.doc; }
  get canUndo() { return this.at > 0; }
  get canRedo() { return this.at < this.stack.length - 1; }
  undo() { if (this.canUndo) this.at -= 1; return this.doc; }
  redo() { if (this.canRedo) this.at += 1; return this.doc; }
}

const fit = (doc, o) => { o.x = round(clamp(o.x, 0, doc.w)); o.y = round(clamp(o.y, 0, doc.h)); return o; };

/** Move an element, staying inside the print area. */
export function moveObj(doc, id, x, y) {
  const o = doc.objs.find((e) => e.id === id);
  if (o) fit(doc, Object.assign(o, { x, y }));
  return doc;
}

/** A new line of words in the middle of the area, in the product's default font and ink. */
export function addText(doc, { font, colour = '#2E2A1B', text = '', size = null } = {}) {
  if (doc.objs.length >= MAX_OBJS) return null;
  const z = size ?? round(Math.min(doc.w, doc.h) * 0.16);
  const o = { id: uid('t'), k: 'text', t: text, f: font, c: colour, z, al: 'center', x: round(doc.w / 2), y: round(doc.h / 2), a: 0, mw: round(doc.w * 0.86) };
  doc.objs.push(o);
  return o;
}

/** A photo on the area: an empty frame first, then the customer's picture inside it. */
export function addFrame(doc, assetId = null, { w = null, h = null } = {}) {
  if (doc.objs.length >= MAX_OBJS) return null;
  const fw = w ?? round(doc.w * 0.42), fh = h ?? round(doc.h * 0.6);
  const o = { id: uid('f'), k: 'frame', sh: 'rect', x: round(doc.w / 2), y: round(doc.h / 2), w: round(Math.min(fw, doc.w)), h: round(Math.min(fh, doc.h)), a: 0, zm: 1, px: 0.5, py: 0.5 };
  if (assetId) o.p = assetId;
  doc.objs.push(o);
  return o;
}

/** Put a picture into a frame (the customer's own, or the frame already on the page). */
export function setPhoto(doc, id, assetId) {
  const o = doc.objs.find((e) => e.id === id);
  if (!o || (o.k !== 'photo' && o.k !== 'frame')) return null;
  o.p = assetId;
  o.zm = 1; o.px = 0.5; o.py = 0.5;
  return o;
}

/** Which part of the picture a frame shows: how near it is (zm, 1 = whole), and where its centre sits (px, py, 0..1) — the
 *  prototype's «قرّب الصورة» and its two moves (REVIEW item 11). */
export function setPhotoView(doc, id, { zm, px, py } = {}) {
  const o = doc.objs.find((e) => e.id === id && (e.k === 'frame' || e.k === 'photo'));
  if (!o) return null;
  if (Number.isFinite(zm)) o.zm = round(clamp(zm, 1, 4));
  if (Number.isFinite(px)) o.px = round(clamp(px, 0, 1));
  if (Number.isFinite(py)) o.py = round(clamp(py, 0, 1));
  return o;
}

/** The shape a frame cuts its picture in: the prototype's four — rectangle, circle, arch, heart (REVIEW item 11). */
export const SHAPES = ['rect', 'circle', 'arch', 'heart'];
export function setFrameShape(doc, id, sh) {
  const o = doc.objs.find((e) => e.id === id && e.k === 'frame');
  if (!o) return null;
  o.sh = SHAPES.includes(sh) ? sh : 'rect';
  return o;
}

export function setText(doc, id, patch) {
  const o = doc.objs.find((e) => e.id === id && e.k === 'text');
  if (!o) return null;
  if (typeof patch.t === 'string') {
    const cap = Math.max(1, Math.min(MAX_LINE_CHARS, Math.trunc(Number(patch.max)) || MAX_LINE_CHARS));
    o.t = patch.t.split('\n').slice(0, MAX_LINES).map((l) => l.slice(0, cap)).join('\n');
  }
  if (typeof patch.f === 'string') o.f = patch.f;
  if (typeof patch.c === 'string') o.c = patch.c;
  if (typeof patch.al === 'string') o.al = patch.al;
  if (Number.isFinite(patch.z)) o.z = round(clamp(patch.z, 1, Math.min(doc.w, doc.h) * 0.9));
  if (Number.isFinite(patch.mw)) o.mw = round(clamp(patch.mw, 1, doc.w));
  return o;
}

/** Show or hide one layer (the drawing keeps it; it is not deleted). */
export function toggleHidden(doc, id) {
  const o = doc.objs.find((e) => e.id === id);
  if (o) o.off = o.off === true ? undefined : true;
  return doc;
}

/** A copy of one element, a little off its own place so the customer sees there are two. */
export function duplicateObj(doc, id) {
  const o = doc.objs.find((e) => e.id === id);
  if (!o || doc.objs.length >= MAX_OBJS) return null;
  const copy = { ...JSON.parse(JSON.stringify(o)), id: uid(o.k === 'text' ? 't' : 'a'), x: round(Math.min(doc.w, o.x + 4)), y: round(Math.min(doc.h, o.y + 4)) };
  doc.objs.push(copy);
  return copy;
}

/** A frame's own size, or a text's size, from a corner being pulled. */
export function resizeObj(doc, id, w, h) {
  const o = doc.objs.find((e) => e.id === id);
  if (!o) return doc;
  if (o.k === 'text') { if (Number.isFinite(w)) o.z = round(clamp(w, 1, Math.min(doc.w, doc.h) * 0.9)); return doc; }
  if (Number.isFinite(w)) o.w = round(clamp(w, 2, doc.w));
  if (Number.isFinite(h)) o.h = round(clamp(h, 2, doc.h));
  return doc;
}

/** Turn an element, in degrees, kept to the circle. */
export function rotateObj(doc, id, a) {
  const o = doc.objs.find((e) => e.id === id);
  if (o) o.a = round(((a % 360) + 540) % 360 - 180);
  return doc;
}

export function removeObj(doc, id) {
  const i = doc.objs.findIndex((e) => e.id === id);
  if (i >= 0) doc.objs.splice(i, 1);
  return doc;
}

/** Layers, bottom first in the document and top first on the screen: «فوق» moves one step up the drawing. */
export function raise(doc, id, dir = 1) {
  const i = doc.objs.findIndex((e) => e.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= doc.objs.length) return doc;
  [doc.objs[i], doc.objs[j]] = [doc.objs[j], doc.objs[i]];
  return doc;
}

export const setBg = (doc, colour) => { doc.bg = colour || null; return doc; };

/** What we send to the server: the document exactly as the shared rules keep it. */
export function toServer(doc) {
  return {
    v: DOC_VERSION, w: round(doc.w), h: round(doc.h), bg: doc.bg || null,
    objs: doc.objs.map((o) => {
      const one = { id: o.id, k: o.k, x: round(o.x), y: round(o.y) };
      if (o.k === 'text') Object.assign(one, { t: o.t, f: o.f, c: o.c, z: round(o.z), al: o.al, a: round(o.a || 0), ...(Number.isFinite(o.mw) ? { mw: round(o.mw) } : {}) });
      else if (o.k === 'art') Object.assign(one, { tpl: o.tpl, w: round(o.w), h: round(o.h), ...(o.over ? { over: true } : {}) });
      else Object.assign(one, { w: round(o.w), h: round(o.h), a: round(o.a || 0), ...(o.p ? { p: o.p, zm: round(o.zm || 1), px: round(o.px ?? 0.5), py: round(o.py ?? 0.5) } : {}), ...(o.k === 'frame' ? { sh: o.sh || 'rect' } : {}) });
      if (o.off === true) one.off = true;
      return one;
    }),
  };
}

/** The document a save returns (the server's cleaned copy), ready for the page. */
export function fromServer(doc, area) {
  if (!doc || !Array.isArray(doc.objs)) return null;
  return { v: DOC_VERSION, w: round(doc.w ?? area.w), h: round(doc.h ?? area.h), bg: doc.bg || null, objs: doc.objs.map((o) => ({ ...o })) };
}
