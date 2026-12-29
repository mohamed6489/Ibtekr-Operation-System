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
 *  it was made for (its `w`/`h`), so on another area of the same proportions its elements are measured by the same factor and sit in
 *  the middle with the drawing, which keeps its own units and is given its own viewBox by the renderer.
 *  What the customer made comes along (the prototype's `carry`): his photos go into the template's places in their order, and the words
 *  he wrote (`own` says which they are) take the place of the template's. Words it has no place for stay where he put them; a photo it
 *  has no place for is off the design and still under «صوري».
 *  A start every product has (design-doc.js `startersOf`) is measured in parts of the area (`part`), so one of it is for every size. */
export function applyTemplate(doc, template, own = null) {
  const photos = doc.objs.filter((o) => o.p && (o.k === 'frame' || o.k === 'photo')), words = own ? doc.objs.filter((o) => o.k === 'text' && own(o)) : [];
  const k = template.w > 0 && template.h > 0 ? Math.min(doc.w / template.w, doc.h / template.h) : 1;
  const dx = template.w > 0 ? (doc.w - template.w * k) / 2 : 0, dy = template.h > 0 ? (doc.h - template.h * k) / 2 : 0;
  const part = template.part === true, kx = part ? doc.w : k, ky = part ? doc.h : k, short = Math.min(doc.w, doc.h);
  const at = (v, by) => round((Number(v) || 0) * by);
  const fresh = (template.objs || []).map((o) => {
    const { zw, square, ...rest } = o;
    const one = { ...rest, id: uid(o.k === 'text' ? 't' : 'a'), x: round((Number(o.x) || 0) * kx + dx), y: round((Number(o.y) || 0) * ky + dy) };
    if (Number.isFinite(o.w)) one.w = at(o.w, square ? short : kx);
    if (Number.isFinite(o.h)) one.h = at(o.h, square ? short : ky);
    if (Number.isFinite(o.z)) one.z = round(Math.min(o.z * ky, part && zw ? zw * doc.w : Infinity));
    if (Number.isFinite(o.mw)) one.mw = at(o.mw, kx);
    if (o.k === 'text') one.t = typeof o.t === 'string' ? o.t : (o.t?.ar ?? '');
    return one;
  });
  fresh.filter((o) => o.k === 'frame').forEach((o, i) => { if (photos[i]) Object.assign(o, { p: photos[i].p, zm: 1, px: 0.5, py: 0.5 }); });
  const lines = fresh.filter((o) => o.k === 'text' && o.hold !== 'all');
  words.forEach((o, i) => { if (lines[i]) lines[i].t = o.t; else { const { hold, ...more } = o; fresh.push(more); } });
  const art = template.art ? [{ id: uid('a'), k: 'art', tpl: template.id, x: round(doc.w / 2), y: round(doc.h / 2), w: round(doc.w), h: round(doc.h) }] : [];
  // the part of the drawing that sits over the customer's photo is its own layer, above the frames and under the words
  if (template.over) {
    const over = { id: uid('a'), k: 'art', tpl: template.id, over: true, x: round(doc.w / 2), y: round(doc.h / 2), w: round(doc.w), h: round(doc.h) };
    const firstText = fresh.findIndex((o) => o.k === 'text');
    fresh.splice(firstText < 0 ? fresh.length : firstText, 0, over);
  }
  doc.objs = [...art, ...fresh].slice(0, MAX_OBJS);
  doc.bg = template.bg || null;
  // the sheet says which template it was made from: many have no drawing of their own to say it for them
  if (template.id) doc.tpl = template.id; else delete doc.tpl;
  return doc;
}

export const clone = (doc) => JSON.parse(JSON.stringify(doc));
/** The same sheet on other proportions: everything keeps its part of the width and of the height, and the words their weight on it. */
export function scaled(doc, { w, h }) {
  const kx = w / doc.w, ky = h / doc.h, k = Math.min(kx, ky);
  return { ...clone(doc), w: round(w), h: round(h), objs: clone(doc).objs.map((o) => ({ ...o, x: round(o.x * kx), y: round(o.y * ky),
    ...(Number.isFinite(o.w) ? { w: round(o.w * kx) } : {}), ...(Number.isFinite(o.h) ? { h: round(o.h * ky) } : {}),
    ...(Number.isFinite(o.z) ? { z: round(o.z * k) } : {}), ...(Number.isFinite(o.mw) ? { mw: round(o.mw * kx) } : {}) })) };
}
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

/** A place for a photo — under the words, never over them. Empty, or with the customer's picture in it. */
export function addFrame(doc, assetId = null, { w = null, h = null, x = null, y = null, sh = 'rect' } = {}) {
  if (doc.objs.length >= MAX_OBJS) return null;
  const fw = w ?? doc.w * 0.42, fh = h ?? doc.h * 0.6;
  const o = { id: uid('f'), k: 'frame', sh, x: round(x ?? doc.w / 2), y: round(y ?? doc.h / 2), w: round(Math.min(fw, doc.w)), h: round(Math.min(fh, doc.h)), a: 0, zm: 1, px: 0.5, py: 0.5 };
  if (assetId) o.p = assetId;
  const text = doc.objs.findIndex((e) => e.k === 'text');
  doc.objs.splice(text < 0 ? doc.objs.length : text, 0, o);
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

/** Where a picture goes, the way the prototype places it: the place that is picked (`into`), else the first empty one, and only then a
 *  place of its own in the picture's own proportions (`size`). `fixed`: the places are the product's own — a jigsaw, a memory game —
 *  so none is added and the first one takes it. */
export function placePhoto(doc, assetId, { into = null, size = null, fixed = false } = {}) {
  const places = doc.objs.filter((o) => (o.k === 'frame' || o.k === 'photo') && o.off !== true);
  const o = places.find((x) => x.id === into) || places.find((x) => x.k === 'frame' && !x.p) || (fixed ? places[0] : null);
  if (o || fixed) return o ? setPhoto(doc, o.id, assetId) : null;
  if (!(size?.w > 0 && size?.h > 0)) return addFrame(doc, assetId);
  const s = Math.min((doc.w * 0.36) / size.w, (doc.h * 0.7) / size.h);
  return addFrame(doc, assetId, { w: size.w * s, h: size.h * s });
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
  // a size asked for is the size it is: the room the template gave the words would hold them small. `fit`: a name stays in its own place
  if (Number.isFinite(patch.z)) { o.z = round(clamp(patch.z, 1, Math.min(doc.w, doc.h) * 0.9)); if (patch.fit !== true) delete o.mw; }
  if (Number.isFinite(patch.mw)) o.mw = round(clamp(patch.mw, 1, doc.w));
  return o;
}

/** Show or hide one layer (the drawing keeps it; it is not deleted). */
export function toggleHidden(doc, id) {
  const o = doc.objs.find((e) => e.id === id);
  if (o) o.off = o.off === true ? undefined : true;
  return doc;
}

/** A copy of one element, a little off its own place so the customer sees there are two. The copy is the customer's own, whatever the
 *  template says of the first. */
export function duplicateObj(doc, id) {
  const o = doc.objs.find((e) => e.id === id);
  if (!o || doc.objs.length >= MAX_OBJS) return null;
  const { hold, ...free } = JSON.parse(JSON.stringify(o));
  const copy = { ...free, id: uid(o.k === 'text' ? 't' : 'a'), x: round(Math.min(doc.w, o.x + 4)), y: round(Math.min(doc.h, o.y + 4)) };
  doc.objs.push(copy);
  return copy;
}

/** A frame's own size, or a text's size, from a corner being pulled. `whole`: a picture that keeps its proportions, and may be bigger than
 *  the sheet that shows it. */
export function resizeObj(doc, id, w, h, whole = false) {
  const o = doc.objs.find((e) => e.id === id);
  if (!o) return doc;
  if (whole) { const r = o.h / o.w; o.w = round(clamp(Math.max(w, h / r), 2, Math.max(doc.w, doc.h) * 4)); o.h = round(o.w * r); return doc; }
  if (o.k === 'text') { if (Number.isFinite(w)) { o.z = round(clamp(w, 1, Math.min(doc.w, doc.h) * 0.9)); delete o.mw; } return doc; }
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

/** What a template keeps from the customer, as the team set it («العميل يقدر»): `pos` keeps its place, `all` is part of the drawing. */
export const HOLDS = { text: ['pos', 'all'], frame: ['pos'] };

export const setBg = (doc, colour) => { doc.bg = colour || null; return doc; };

/** What we send to the server: the document exactly as the shared rules keep it. */
export function toServer(doc) {
  return {
    v: DOC_VERSION, w: round(doc.w), h: round(doc.h), bg: doc.bg || null, ...(doc.tpl ? { tpl: doc.tpl } : {}),
    objs: doc.objs.map((o) => {
      const one = { id: o.id, k: o.k, x: round(o.x), y: round(o.y) };
      if (o.k === 'text') Object.assign(one, { t: o.t, f: o.f, c: o.c, z: round(o.z), al: o.al, a: round(o.a || 0), ...(Number.isFinite(o.mw) ? { mw: round(o.mw) } : {}) });
      else if (o.k === 'art') Object.assign(one, { tpl: o.tpl, w: round(o.w), h: round(o.h), ...(o.over ? { over: true } : {}) });
      else Object.assign(one, { w: round(o.w), h: round(o.h), a: round(o.a || 0), ...(o.p ? { p: o.p, zm: round(o.zm || 1), px: round(o.px ?? 0.5), py: round(o.py ?? 0.5) } : {}), ...(o.k === 'frame' ? { sh: o.sh || 'rect' } : {}) });
      if (o.off === true) one.off = true;
      if (HOLDS[o.k]?.includes(o.hold)) one.hold = o.hold;
      return one;
    }),
  };
}

/** The document a save returns (the server's cleaned copy), ready for the page. */
export function fromServer(doc, area) {
  if (!doc || !Array.isArray(doc.objs)) return null;
  return { v: DOC_VERSION, w: round(doc.w ?? area.w), h: round(doc.h ?? area.h), bg: doc.bg || null, ...(doc.tpl ? { tpl: doc.tpl } : {}), objs: doc.objs.map((o) => ({ ...o })) };
}
