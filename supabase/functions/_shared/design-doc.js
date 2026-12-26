// design-doc: what a design's stored document may contain, and what it means. Plain ESM, no I/O, no clock — the function `design`
// cleans every document it stores with cleanDoc() (PLAN section 10), the customer's page builds the same shape (design/js/doc.js),
// and P7 draws the print file from it with design/js/render.js. Rules (PLAN sections 9 and 14):
//   * known element kinds only: text, photo, frame, artwork — anything else is dropped
//   * every number finite and inside its own bound (the print area's own size for x/y/w/h, the settings' ceiling for text)
//   * colours are #RRGGBB; fonts come from our list; a photo is one of THIS design's own uploaded assets
//   * a template's artwork is named by its id — the page never sends drawing code or SVG, so nothing to sanitise there
//   * the document is drawn in millimetres, the area's own units; text size is stored in millimetres and shown in pixels

export const DOC_VERSION = 1;
export const MAX_OBJS = 40;
export const MAX_PHOTOS = 8;
export const MAX_TEXT_OBJS = 20;
export const MAX_LINES = 6;
export const MAX_LINE_CHARS = 60;
export const MAX_TEXT_CHARS = 2000;
export const MAX_DOC_BYTES = 64_000;
export const MIN_FONT_MM = 1;
export const KINDS = ['text', 'photo', 'frame', 'art'];
export const ALIGN = ['right', 'center', 'left'];
const HEX = /^#[0-9a-f]{6}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TPL = /^[a-z0-9][a-z0-9-]{1,40}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);
const round = (n) => Math.round(n * 100) / 100;
const frac = (v, d) => (Number.isFinite(num(v)) ? num(v) : d);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const text = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, max) : '');

/** The area a document is drawn in: its own millimetres, and the ceiling a text may reach inside it. */
export function areaOf(area) {
  const w = num(area?.w), h = num(area?.h);
  return { w: Number.isFinite(w) && w > 0 ? w : 0, h: Number.isFinite(h) && h > 0 ? h : 0 };
}

/** One colour, or null. */
export const colourOf = (v) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toUpperCase() : null);

/** A text's lines, cut to what a place can hold: six lines of sixty characters. */
export function linesOf(t) {
  return text(t, MAX_TEXT_CHARS).split('\n').slice(0, MAX_LINES).map((l) => l.slice(0, MAX_LINE_CHARS));
}

/** A design's document, cleaned: unknown keys dropped, numbers bounded, kinds and colours and fonts checked, photos checked
 *  against this design's own assets. A document that cannot be read at all → null (the caller answers 400 'doc'). */
export function cleanDoc(input, ctx = {}) {
  if (!isObj(input)) return null;
  if (input.objs != null && !Array.isArray(input.objs)) return null; // a document with something other than a list of elements is not a document
  const area = areaOf(ctx.area || { w: input.w, h: input.h });
  if (!area.w || !area.h) return null;
  const fonts = Array.isArray(ctx.fonts) && ctx.fonts.length ? ctx.fonts : ['Cairo'];
  const templates = Array.isArray(ctx.templates) ? ctx.templates : [];
  const assets = ctx.assets instanceof Set ? ctx.assets : new Set(Array.isArray(ctx.assets) ? ctx.assets : []);
  const defaultFont = typeof ctx.defaultFont === 'string' && fonts.includes(ctx.defaultFont) ? ctx.defaultFont : fonts[0];
  const seen = new Set();
  const objs = [];
  const list = Array.isArray(input.objs) ? input.objs.slice(0, MAX_OBJS) : [];
  for (const raw of list) {
    if (!isObj(raw) || !KINDS.includes(raw.k)) continue;
    let id = typeof raw.id === 'string' && /^[a-z0-9-]{1,24}$/i.test(raw.id) ? raw.id : null;
    if (!id || seen.has(id)) id = 'o' + (seen.size + 1);
    seen.add(id);
    const x = num(raw.x), y = num(raw.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const one = { id, k: raw.k, x: round(clamp(x, 0, area.w)), y: round(clamp(y, 0, area.h)) };
    if (raw.k === 'text') {
      const t = linesOf(raw.t).join('\n');
      if (!t.trim()) continue;
      const z = num(raw.z);
      one.t = t;
      one.f = fonts.includes(raw.f) ? raw.f : defaultFont;
      one.c = colourOf(raw.c) || '#2E2A1B';
      one.al = ALIGN.includes(raw.al) ? raw.al : 'center';
      one.z = round(clamp(Number.isFinite(z) ? z : MIN_FONT_MM, MIN_FONT_MM, Math.max(MIN_FONT_MM, Math.min(area.w, area.h) * 0.9)));
      const mw = num(raw.mw);
      if (Number.isFinite(mw)) one.mw = round(clamp(mw, 1, area.w));
      one.a = round(clamp(num(raw.a) || 0, -180, 180));
    } else if (raw.k === 'photo') {
      if (!UUID.test(String(raw.p ?? '')) || !assets.has(raw.p)) continue;
      const w = num(raw.w), h = num(raw.h);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) continue;
      one.p = raw.p;
      one.w = round(clamp(w, 1, area.w));
      one.h = round(clamp(h, 1, area.h));
      one.a = round(clamp(num(raw.a) || 0, -180, 180));
      one.zm = round(clamp(num(raw.zm) || 1, 1, 4));
      one.px = round(clamp(frac(raw.px, 0.5), 0, 1));
      one.py = round(clamp(frac(raw.py, 0.5), 0, 1));
    } else if (raw.k === 'frame') {
      const w = num(raw.w), h = num(raw.h);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) continue;
      one.w = round(clamp(w, 1, area.w));
      one.h = round(clamp(h, 1, area.h));
      one.a = round(clamp(num(raw.a) || 0, -180, 180));
      one.sh = ['rect', 'circle', 'arch', 'heart'].includes(raw.sh) ? raw.sh : 'rect';
      if (UUID.test(String(raw.p ?? '')) && assets.has(raw.p)) { one.p = raw.p; one.zm = round(clamp(num(raw.zm) || 1, 1, 4)); one.px = round(clamp(frac(raw.px, 0.5), 0, 1)); one.py = round(clamp(frac(raw.py, 0.5), 0, 1)); }
    } else {
      if (!TPL.test(String(raw.tpl ?? '')) || !templates.includes(raw.tpl)) continue;
      const w = num(raw.w), h = num(raw.h);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) continue;
      one.tpl = raw.tpl;
      one.w = round(clamp(w, 1, area.w));
      one.h = round(clamp(h, 1, area.h));
      one.over = raw.over === true;
    }
    if (raw.off === true) one.off = true;
    objs.push(one);
  }
  const photos = objs.filter((o) => o.k === 'photo').length;
  if (photos > MAX_PHOTOS) return null;
  if (objs.filter((o) => o.k === 'text').length > MAX_TEXT_OBJS) return null;
  const bg = input.bg == null ? null : colourOf(input.bg);
  if (input.bg != null && bg === null) return null;
  const doc = { v: DOC_VERSION, w: round(area.w), h: round(area.h), bg, objs };
  if (JSON.stringify(doc).length > MAX_DOC_BYTES) return null;
  return doc;
}

/** The alert notes the customer read and went past (PLAN section 4): a known kind and a known choice, nothing else. */
export const NOTE_KINDS = ['weak', 'empty', 'untouched', 'cut', 'unreadable'];
export function cleanNotes(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 20).flatMap((n) => {
    if (!isObj(n) || !NOTE_KINDS.includes(n.k)) return [];
    const id = typeof n.id === 'string' && /^[a-z0-9-]{1,24}$/i.test(n.id) ? n.id : null;
    return [{ k: n.k, id, seen: n.seen !== false }];
  });
}

/** A template's starting elements in the page's own language: the seed keeps both (a template is drawn once, in Arabic and in
 *  English), and the document the customer saves carries one. */
export function elementsFor(elements, lang) {
  return (Array.isArray(elements) ? elements : []).map((o) => (o && o.k === 'text' && o.t && typeof o.t === 'object'
    ? { ...o, t: String((lang === 'en' ? o.t.en : o.t.ar) || o.t.ar || o.t.en || '') }
    : o));
}

/** What the page is told about a product it may design: its areas, its templates, its fonts, the settings that steer the page.
 *  A template carries the millimetres its elements are drawn for (w, h) and the units its drawing was made in (size), so the
 *  page can put it on any area of the same proportions without stretching the artwork or losing a word. */
export function configOf({ product, areas, templates, fonts, occasions, limits, lang = 'ar' }) {
  return {
    product: { id: Number(product?.id), name: product?.name ?? '', image: product?.image_url ?? null, price: Number(product?.price) || null },
    areas: (areas ?? []).map((a) => ({ id: a.id, ar: a.name_ar ?? '', en: a.name_en ?? '', w: Number(a.w_mm), h: Number(a.h_mm), lock: !!a.locked, price: Number(a.extra_price) || 0, shape: a.clip || 'rect' })),
    templates: (templates ?? []).map((t) => ({
      id: t.id, ar: t.name_ar ?? '', en: t.name_en ?? '', occ: t.occasions ?? [], bg: t.bg ?? null, art: t.artwork ?? null,
      over: t.artwork_over ?? null, w: Number(t.w_mm) || null, h: Number(t.h_mm) || null,
      size: t.size_w > 0 && t.size_h > 0 ? { w: Number(t.size_w), h: Number(t.size_h) } : null,
      objs: elementsFor(t.elements, lang),
    })),
    fonts: (fonts ?? []).map((f) => ({ id: f.slug, ar: f.name_ar ?? f.slug, en: f.name_en ?? f.slug, family: f.family || f.slug, weight: Number(f.weight) || 400, file: f.file_path ?? null, def: !!f.is_default })),
    occasions: (occasions ?? []).map((o) => ({ id: o.slug, ar: o.name_ar ?? '', en: o.name_en ?? '', from: o.starts_on ?? null, to: o.ends_on ?? null })),
    limits: { photos: Number(limits?.photos) || MAX_PHOTOS, maxBytes: Number(limits?.maxBytes) || 20 * 1024 * 1024, chars: Number(limits?.chars) || MAX_LINE_CHARS, textPx: Number(limits?.textPx) || 200 },
  };
}
