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
export const MAX_AREAS = 40;
/** Several variants of one design at the same time (a white M and a black L): six is more than the page offers. */
export const MAX_VARIANTS = 6;
/** More variants than the page offers: the save is refused with its own error, never quietly cut down to six — a variant the
 *  customer made must never disappear without anyone knowing. */
/** The cart's own lines (P5): one document per variant of a design that is made several times at once, so each one is a line of its
 *  own with its own choices, its own number and its own price. A design with one variant is one line and no split; anything that is
 *  not a v3 document is left to the caller's own single line. */
export function cartLines(doc) {
  const variants = isObj(doc) && Number(doc.v) === 3 && Array.isArray(doc.variants) ? doc.variants.filter(isObj) : [];
  if (variants.length < 2) return null;
  return variants.map((v) => ({ v: 3, active: v.id, variants: [v] }));
}
export const variantsOver = (input) => isObj(input) && Number(input.v) === 3 && Array.isArray(input.variants) && input.variants.length > MAX_VARIANTS;
export const MAX_PHOTOS = 8;
export const MAX_TEXT_OBJS = 20;
export const MAX_LINES = 6;
export const MAX_LINE_CHARS = 60;
export const MAX_TEXT_CHARS = 2000;
export const MAX_DOC_BYTES = 240_000; // a product with forty pages holds forty sheets: the mug's own document is a fraction of this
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
const setOf = (l) => (l instanceof Set ? l : new Set(Array.isArray(l) ? l : []));
const text = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, max) : '');

/** The area a document is drawn in: its own millimetres, and the ceiling a text may reach inside it. */
export function areaOf(area) {
  const w = num(area?.w), h = num(area?.h);
  return { w: Number.isFinite(w) && w > 0 ? w : 0, h: Number.isFinite(h) && h > 0 ? h : 0 };
}

/** One colour, or null. */
export const colourOf = (v) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toUpperCase() : null);

/** A text's lines, cut to what a place can hold: six lines, and each line to the product's own letter count (sixty where it says
 *  nothing) — «اسم بس» on a necklace is two letters, and the server keeps the same number the page shows. */
export function linesOf(t, max = MAX_LINE_CHARS) {
  const cap = Math.max(1, Math.min(MAX_LINE_CHARS, Math.trunc(Number(max)) || MAX_LINE_CHARS));
  return text(t, MAX_TEXT_CHARS).split('\n').slice(0, MAX_LINES).map((l) => l.slice(0, cap));
}

/** One print area's own sheet, cleaned: unknown keys dropped, numbers bounded, kinds and colours and fonts checked, photos checked
 *  against this design's own assets. A sheet that cannot be read at all → null (the caller answers 400 'doc'). */
function cleanSheet(input, area, ctx = {}) {
  if (!isObj(input)) return null;
  if (input.objs != null && !Array.isArray(input.objs)) return null; // a document with something other than a list of elements is not a document
  if (!area.w || !area.h) return null;
  const fonts = Array.isArray(ctx.fonts) && ctx.fonts.length ? ctx.fonts : ['Cairo'];
  const templates = Array.isArray(ctx.templates) ? ctx.templates : [];
  const assets = setOf(ctx.assets);
  const defaultFont = typeof ctx.defaultFont === 'string' && fonts.includes(ctx.defaultFont) ? ctx.defaultFont : fonts[0];
  const chars = Math.max(1, Math.min(MAX_LINE_CHARS, Math.trunc(Number(ctx.chars)) || MAX_LINE_CHARS));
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
      const t = linesOf(raw.t, chars).join('\n');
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
    // what the template keeps from the customer («العميل يقدر»): its place, or all of it — a picture is always his to put
    if (raw.hold === 'pos' && (one.k === 'text' || one.k === 'frame')) one.hold = 'pos';
    else if (raw.hold === 'all' && one.k === 'text') one.hold = 'all';
    objs.push(one);
  }
  const photos = objs.filter((o) => o.k === 'photo').length;
  if (photos > MAX_PHOTOS) return null;
  if (objs.filter((o) => o.k === 'text').length > MAX_TEXT_OBJS) return null;
  const bg = input.bg == null ? null : colourOf(input.bg);
  if (input.bg != null && bg === null) return null;
  // the template the sheet was made from: marked in the customer's list, and counted when the design is confirmed
  const tpl = TPL.test(String(input.tpl ?? '')) && (templates.includes(input.tpl) || STARTS.has(input.tpl)) ? input.tpl : null;
  return { bg, objs, ...(tpl ? { tpl } : {}) };
}

/** A design's document, cleaned (PLAN sections 9 and 10): one print area's own sheet — the shape phase 2 stored, unchanged — or, for
 *  a product with several pieces, faces or pages, one sheet per area in the customer's own order, the first page being the cover.
 *  Which of the two a save is comes from the document itself (`areas`), so a design the customer made on the mug opens on the same
 *  mug. A document that cannot be read at all → null (the caller answers 400 'doc'). */
/** The choices the product is made in (colour, cut, size): only the product's own keys and only values it offers, six at most. */
function cleanOpts(input, fields, pages, assets) {
  if (!isObj(input)) return null;
  const list = Array.isArray(pages) ? pages : [];
  const out = {};
  // the answers of a shape without a board (P4): a page's own key, and what its question may hold — one of its choices, one of this
  // design's own photos, or a string as long as it allows, with the size the customer gave it (`<key>:z`, in millimetres)
  for (const p of list.slice(0, 60)) {
    const key = String(p?.key ?? '');
    if (!/^[a-z][a-z0-9_]{0,19}$/.test(key)) continue;
    const v = input[key], z = input[key + ':z'];
    if (p.kind !== 'photo' && p.kind !== 'choice' && typeof z === 'string' && /^\d{1,3}(\.\d{1,2})?$/.test(z) && Number(z) >= MIN_FONT_MM) out[key + ':z'] = z;
    if (typeof v !== 'string' || !v.trim()) continue;
    if (p.kind === 'photo') { if (UUID.test(v) && assets.has(v)) out[key] = v; continue; }
    if (p.kind === 'choice') { if ((Array.isArray(p.choices) ? p.choices : []).some((c) => String(c?.value) === v)) out[key] = v; continue; }
    out[key] = v.trim().slice(0, Math.max(1, Math.min(MAX_LINE_CHARS, Math.trunc(Number(p.max)) || MAX_LINE_CHARS)));
  }
  if (!Array.isArray(fields) || !fields.length) return Object.keys(out).length ? out : null;
  for (const f of fields.slice(0, 6)) {
    const key = String(f?.key ?? '');
    if (!/^[a-z][a-z0-9_]{0,19}$/.test(key)) continue;
    const v = input[key];
    if (typeof v !== 'string' || v.length > 40) continue;
    // a row's own list, the list that follows another choice («لمين؟» then the sizes), or a tick that is only ever '1'
    // (REVIEW-P3-fix1 point 1 of the second review: the size and «الضهر كمان» were thrown away on the way in)
    const own = Array.isArray(f.choices) ? f.choices : [];
    const after = f.choicesBy && f.by && isObj(f.choicesBy) ? f.choicesBy[String(input[String(f.by)] ?? '')] : null;
    const list = Array.isArray(after) && after.length ? after : own;
    if (list.some((c) => String(c?.value) === v)) { out[key] = v; continue; }
    if (f.check && v === '1') out[key] = '1';
  }
  return Object.keys(out).length ? out : null;
}

/** One variant's sheets, in the customer's order: every sheet is one of the product's own areas, the order is a list of their ids
 *  (the first is the cover), and a sheet that cannot be read refuses the save. */
function cleanVariant(one, ctx, byId, variantId) {
  if (!isObj(one)) return null;
  const sheets = [];
  const seen = new Set();
  for (const raw of (Array.isArray(one.areas) ? one.areas : []).slice(0, MAX_AREAS)) {
    if (!isObj(raw)) continue;
    const id = String(raw.id ?? '');
    const area = byId.get(id);
    if (!area || seen.has(id)) continue;
    seen.add(id);
    const sheet = cleanSheet(raw, area, ctx);
    if (!sheet) return null;
    sheets.push({ id, w: round(area.w), h: round(area.h), ...sheet });
  }
  if (!sheets.length) return null;
  // the order the customer put the pages in: only the sheets this variant has, each once. A sheet it left out is a face that is closed
  // (the back, until «الضهر كمان» is ticked) and keeps its work here without being printed or priced
  const wanted = Array.isArray(one.order) ? one.order.map((x) => String(x)) : [];
  const order = [];
  for (const id of wanted) if (seen.has(id) && !order.includes(id)) order.push(id);
  if (!order.length) for (const sh of sheets) order.push(sh.id);
  const byOrder = order.map((id) => sheets.find((sh) => sh.id === id));
  const out = { id: variantId, areas: byOrder, order };
  const opts = cleanOpts(one.opts, ctx.fields, ctx.pages, setOf(ctx.assets));
  if (opts) out.opts = opts;
  return out;
}

/** The document as the customer's page keeps it (P3-fix1, settled once): one document holds every variant of the design, each with its
 *  own choices and its own sheets in its own page order, and the variant the customer is on. P5's preview and cart lines read it. */
function cleanV3(input, ctx, byId) {
  const list = Array.isArray(input.variants) ? input.variants : [];
  if (list.length > MAX_VARIANTS) return null; // refused, not cut down: the caller answers 'variants'
  const variants = [];
  for (const [i, one] of list.entries()) {
    const id = typeof one?.id === 'string' && /^[a-z0-9-]{1,12}$/i.test(one.id) ? one.id : 'v' + (i + 1);
    if (variants.some((v) => v.id === id)) continue;
    const made = cleanVariant(one, ctx, byId, id);
    if (!made) return null;
    variants.push(made);
  }
  if (!variants.length) return null;
  const active = variants.some((v) => v.id === input.active) ? input.active : variants[0].id;
  const doc = { v: 3, active, variants };
  // the album's pages opened once and stay open (P3-fix1, point 2): the fact rides with the document
  if (input.gate === true) doc.gate = true;
  return JSON.stringify(doc).length > MAX_DOC_BYTES ? null : doc;
}

export function cleanDoc(input, ctx = {}) {
  if (!isObj(input)) return null;
  const areas = Array.isArray(ctx.areas) && ctx.areas.length
    ? ctx.areas.map((a) => ({ id: String(a.id), w: num(a.w), h: num(a.h) })) : null;
  // the whole document (v3): every variant with its own choices and its own page order. A product with one area uses it too, because
  // the choices and the variants are the design's, not the area's
  if (Number(input.v) === 3 && areas) {
    return cleanV3(input, ctx, new Map(areas.map((a) => [a.id, a])));
  }
  // several: each sheet in its own area's millimetres, and the list is the order the customer put the pieces and pages in
  if (Array.isArray(input.areas) && areas && areas.length > 1) {
    const byId = new Map(areas.map((a) => [a.id, a]));
    const seen = new Set();
    const sheets = [];
    for (const one of input.areas.slice(0, Math.min(MAX_AREAS, areas.length))) {
      if (!isObj(one)) continue;
      const id = String(one.id ?? '');
      const area = byId.get(id);
      if (!area || seen.has(id)) continue; // an area of another product, or the same page twice
      seen.add(id);
      const sheet = cleanSheet(one, area, ctx);
      // a page that cannot be read is not quietly dropped: the save is refused and the page says so
      if (!sheet) return null;
      sheets.push({ id, w: round(area.w), h: round(area.h), ...sheet });
    }
    if (!sheets.length) return null;
    const doc = { v: 2, areas: sheets };
    const opts = cleanOpts(input.opts, ctx.fields, ctx.pages, setOf(ctx.assets));
    if (opts) doc.opts = opts;
    return JSON.stringify(doc).length > MAX_DOC_BYTES ? null : doc;
  }
  // one print area: the document is that area's own sheet
  const area = areaOf(areas ? areas[0] : (ctx.area || { w: input.w, h: input.h }));
  const one = cleanSheet(input, area, ctx);
  if (!one) return null;
  const doc = { v: DOC_VERSION, w: round(area.w), h: round(area.h), ...one };
  const opts = cleanOpts(input.opts, ctx.fields, ctx.pages, setOf(ctx.assets));
  if (opts) doc.opts = opts;
  return JSON.stringify(doc).length > MAX_DOC_BYTES ? null : doc;
}

/** The alert notes the customer read and went past (PLAN section 4): a known kind and a known choice, nothing else. */
export const NOTE_KINDS = ['weak', 'empty', 'untouched', 'cut', 'unreadable', 'hole', 'edge', 'sample', 'blank', 'name', 'hidden', 'onart'];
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

/** An engraving is one colour, the product's own: a drawing made for another material takes it. A drawing of several colours is not an
 *  engraving's, and the wood that shows through one (#D3A067) stays the wood. */
export function inkArt(svg, ink) {
  if (!svg || !colourOf(ink)) return svg ?? null;
  const used = new Set((String(svg).match(/#[0-9a-f]{6}\b/gi) || []).map((c) => c.toUpperCase()).filter((c) => c !== '#D3A067'));
  return used.size === 1 && !used.has(colourOf(ink)) ? String(svg).replace(new RegExp([...used][0] + '\\b', 'gi'), colourOf(ink)) : svg;
}

// the six pages of photos, in parts of the page
const at = (sh, x, y, w, h, more) => ({ k: 'frame', sh, x, y, w, h, a: 0, ...more }), PAIR = [at('rect', 0.27, 0.5, 0.42, 0.82), at('rect', 0.73, 0.5, 0.42, 0.82)];
const PAGES = [
  ['ph-full', 'صورة كبيرة', 'One big photo', [at('rect', 0.5, 0.5, 1, 1)]], ['ph-arch', 'قوس', 'Arch', [at('arch', 0.5, 0.5, 0.68, 0.8)]], ['ph-two', 'صورتين', 'Two photos', PAIR],
  ['ph-three', '3 صور', 'Three photos', [at('rect', 0.5, 0.29, 0.88, 0.42), at('rect', 0.27, 0.74, 0.42, 0.4), at('rect', 0.73, 0.74, 0.42, 0.4)]],
  ['ph-grid', '4 صور', 'Four photos', [[0.27, 0.28], [0.73, 0.28], [0.27, 0.74], [0.73, 0.74]].map(([x, y]) => at('rect', x, y, 0.42, 0.42))], ['ph-round', 'دايرة', 'Circle', [at('circle', 0.5, 0.5, 0.78, 0.78, { square: true })]],
];
// a photo on a product that turns: the middle of each of its sides on the print laid flat (without a side: all the way round)
const FACES = { right: 0.8, front: 0.5, left: 0.2 };
// «اسم بس»: where the name starts, in hundredths of the area; on the drawn mug, away from its handle
const nameBoxOf = (s) => (Array.isArray(s?.name_box) && s.name_box.length === 4 && s.name_box.every((x) => Number.isFinite(Number(x))) ? s.name_box.map(Number) : s?.mug && !s?.turn ? [48, 24, 42, 46] : [3, 8, 94, 84]);
const PHOTOS_FIRST = ['ph-arch', 'ph-full', 'ph-two', 'ph-grid', 'ph-full', 'ph-three', 'ph-round'];
/** The names of the starts below: a sheet may say it was made from one of them, as it may of a template. */
const STARTS = new Set(['photo', 'name', 'words', 'full', 'blank', ...PAGES.map((x) => x[0])]);
/** Where a product the team added starts, after the templates it chose: the prototype's own starts for each way of designing (page/any.js),
 *  measured in parts of the area because one of them is for every size. A product of the page's library names the first template of its
 *  places itself, so it gets nothing here. → its templates, and the one each place opens on. */
function startersOf(shape, areas, chosen, fonts) {
  if (!shape || shape.shape === 'steps' || !areas.length || areas.some((a) => a.first_template)) return { list: [], first: () => null };
  const how = shape.shape, gate = Number(shape.gate) > 0, tools = Array.isArray(shape.tools) ? shape.tools : [], ink = colourOf(shape.ink), box = nameBoxOf(shape);
  const font = (fonts.find((f) => f.slug === 'aref-ruqaa' && !f.hid) || fonts.find((f) => f.is_default) || fonts[0] || {}).slug || 'cairo';
  const words = (ar, en, c, z, more) => ({ k: 'text', t: { ar, en }, f: font, c, z, x: 0.5, y: 0.5, al: 'center', a: 0, ...more }), one = (id, ar, en, bg, elements) => ({ id, ar, en, bg, elements });
  const open = () => chosen.map((t) => t.id).concat(list.map((t) => t.id));
  // it opens on the first one that says something: an empty place for a photo alone is a grey box over the whole product
  const says = (t) => (t.elements || []).some((e) => e && e.k === 'text'), lead = () => ((!tools.length || tools.includes('text')) && (chosen.find(says) || {}).id) || open()[0];
  let list = [];
  if (how === 'photo') list = [one('photo', 'صورة', 'Photo', '#FFFFFF', (shape.mug && Array.isArray(shape.faces) && shape.faces.length ? shape.faces : ['all']).map((k) => at('rect', FACES[k] ?? 0.5, 0.5, FACES[k] ? 0.3 : 1, FACES[k] ? 0.86 : 1)))];
  else if (how === 'name') list = [one('name', 'اسم', 'Name', null, [words('اسمك', 'Your name', ink || colourOf((shape.threads || [])[0]) || (areas[0].pic_dark ? '#FFF7EF' : '#005642'), box[3] / 100 * 0.74, { x: (box[0] + box[2] / 2) / 100, y: (box[1] + box[3] / 2) / 100, mw: box[2] / 100 })])];
  else if (how === 'pages' || gate) list = PAGES.map(([id, ar, en, l]) => one(id, ar, en, '#FFFDF9', l));
  else if (['engrave', 'cut'].includes(shape.print)) list = [one('words', 'كلام بس', 'Words only', null, [words('اكتب كلامك', 'Your words', ink || '#5A3416', 0.4, { zw: 0.16, mw: 0.86 })])];
  else list = [...(tools.includes('photo') ? [one('full', 'صورة كاملة', 'Full photo', '#FFFFFF', [at('rect', 0.5, 0.5, 1, 1)])] : []), one('blank', 'من الأول', 'From scratch', tools.includes('bg') ? '#FFFFFF' : null, [])];
  const sides = areas.some((a, i) => String(a.side ?? a.id) !== String(i + 1)); // faces with names of their own, not «قطعة 1»، «قطعة 2»
  return { list, first: (i) => (how === 'photo' || how === 'name' ? list[0].id : gate ? PHOTOS_FIRST[i % PHOTOS_FIRST.length] : how === 'pages' ? (i ? 'ph-full' : 'ph-arch')
    : how === 'options' && i ? 'blank' : how !== 'pieces' || !i ? lead() : sides ? open().find((id) => id !== lead()) || lead() : null) }; // the rest of a set waits for «انسخه على الباقي»
}

/** The place an answer is printed on when it is not its question's own: with the others, on the one place the product has. */
export const answersAt = (a, areas) => (a.question && a.question.on ? (areas || []).find((x) => x !== a && x.side === a.question.on && !(x.question && x.question.on)) || null : null);

/** Everything the questions ask, each with its own key: a question may have more than one box (a name, and «ولد ولا بنت؟» beside it). */
export const askedOf = (areas) => (areas || []).filter((a) => a.page_key).flatMap((a) => [{ ...a.question, key: a.page_key }, ...(Array.isArray(a.question?.more) ? a.question.more : [])]).map((q) => ({ key: q.key, max: Number(q.max) || undefined, kind: q.kind, choices: q.choices }));

/** What the page is told about a product it may design: its areas, its templates, its fonts, the settings that steer the page.
 *  A template carries the millimetres its elements are drawn for (w, h) and the units its drawing was made in (size), so the
 *  page can put it on any area of the same proportions without stretching the artwork or losing a word. */
/**
 * @param {{ rules?: any, product?: any, areas?: any[], templates?: any[], fonts?: any[], occasions?: any[], limits?: any, lang?: string, shape?: any }} parts
 */
export function configOf(parts) {
  const lineOf = (n) => (n && typeof n === 'object' ? { ar: String(n.ar ?? ''), en: String(n.en ?? '') } : null);
  const { product, areas, templates, fonts, occasions, limits, lang = 'ar', shape = null, rules = {} } = parts;
  const ink = ['engrave', 'cut'].includes(shape?.print) ? colourOf(shape?.ink) : null, start = startersOf(shape, areas ?? [], (templates ?? []).filter((t) => !t.hid && !t.page), fonts ?? []);
  // «المنتج بيلف»: the design is made on the print laid flat and seen going round the product's own picture — or round a drawn mug, when it has none
  const A0 = (areas ?? [])[0], T = shape?.mug && shape.turn && A0?.pic && Number(A0.pic_w) > 0 && Number(A0.pic_h) > 0 && Number(shape.turn.around) > 0 ? shape.turn : null;
  const wordsOf = (l) => elementsFor(l, lang).map((o) => (ink && o && o.k === 'text' ? { ...o, c: ink } : o));
  return {
    product: { id: Number(product?.id), name: product?.name ?? '', image: product?.image_url ?? null, price: Number(product?.price) || null },
    // how this product is designed (PLAN section 3): the shape itself, the tools the customer is given, one engraving ink, the same
    // design on every piece, several variants at once, how many photos before the pages open — all of it rows, none of it code
    shape: {
      name: shape?.shape || 'full',
      print: shape?.print || 'print',
      // the print file's own resolution: a photo is weak next to it, not next to a number written into the page (decision 53)
      dpi: Number(shape?.dpi) || null,
      ink: shape?.ink || null,
      tools: Array.isArray(shape?.tools) && shape.tools.length ? shape.tools : ['tpl', 'photo', 'text', 'bg'],
      // what the product calls itself on the buttons («عاين المج» / «عاين الكوسترات»), whether the hand beside the design is the mug's,
      // and the product's own line about its ink — rows on the product's own row, never a product's name in this file
      // the database row carries `name_buttons`; the seed's own row calls the same two names `it`, and the page reads one shape
      // the product's own page layout for its month, «under» or «beside» (review of p3-fix1, point 2)
      layout: typeof shape?.layout === 'string' ? shape.layout : null,
      // the threads a sewn name may be made in (the page's own list), and the print size of one piece where the board holds many
      threads: Array.isArray(shape?.threads) ? shape.threads.filter((x) => /^#[0-9a-f]{6}$/i.test(String(x))) : [],
      // the print size of one piece where the board holds many (the memory game's card), for the print file in P6
      card: shape?.card_mm && typeof shape.card_mm === 'object' ? { w: Number(shape.card_mm.w) || null, h: Number(shape.card_mm.h) || null } : null,
      // the choices the design starts on (REVIEW-P3-fix1 point 6): the product's own rows, so the size is never empty
      opts: shape?.opts && typeof shape.opts === 'object' && !Array.isArray(shape.opts) ? { ...shape.opts } : {},
      it: Array.isArray(shape?.name_buttons) && shape.name_buttons.length ? shape.name_buttons : (Array.isArray(shape?.it) ? shape.it : []),
      mug: !!shape?.mug && !T,
      turn: T ? { url: A0.pic, w: Number(A0.pic_w), h: Number(A0.pic_h), box: T.box.map(Number), face: Array.isArray(T.face) ? T.face.map(Number) : null, around: Number(T.around) } : null,
      // what the page draws for this product, where it has a picture of it: 'cup' is a glass with the design etched into it (P5, his
      // review of 11:10 PM — the cups' engraving has to read on the cup and not on a white sheet); null is the sheet as before
      draw: typeof shape?.draw === 'string' ? shape.draw : null,
      // the ground it stands on in the preview, and whether the end of its print is drawn on it: a product that is printed on its own colour
      // shows where the print stops, and one that is covered by it, or made of its photos, does not
      scene: ['gold', 'green'].includes(shape?.scene) ? shape.scene : null,
      frame: typeof shape?.frame === 'boolean' ? shape.frame : !(Array.isArray(shape?.tools) && shape.tools.length ? shape.tools : ['bg']).includes('bg') && !['photo', 'pages', 'steps'].includes(shape?.shape) && !(Number(shape?.gate) > 0),
      inkNote: lineOf(shape?.ink_note ?? shape?.inkNote),
      // its own line in the preview, over the agreement («المج هيوصلك أسود…»); without one the page says its general line
      note: lineOf(shape?.note),
      copy: !!shape?.copy,
      multi: !!shape?.multi,
      gate: Number(shape?.gate) || null,
      pages: Number(shape?.pages) || null,
      fields: Array.isArray(shape?.fields) ? shape.fields : [],
      // «اسم بس»: one field, and the product's own letter count (P4)
      single: shape?.shape === 'name',
      // «أسئلة» (P4): the product is designed by answering, not by drawing, and every area is a page with its own question
      steps: shape?.shape === 'steps',
      letters: Number(shape?.letters) || null,
      // «اسم بس»: where the name starts, in hundredths of the area — the settings' own box
      nameBox: shape?.shape === 'name' && (Array.isArray(shape.name_box) || !(areas ?? []).some((x) => x.first_template)) ? nameBoxOf(shape) : null,
    },
    areas: (areas ?? []).map((a, i) => ({ id: a.id, ar: a.name_ar ?? '', en: a.name_en ?? '', w: Number(a.w_mm), h: Number(a.h_mm), lock: !!a.locked, price: Number(a.extra_price) || 0, shape: a.clip || 'rect', opt: a.opt ?? null, optValue: a.opt_value ?? null, first: a.first_template ?? start.first(i), page: a.page_key ?? null, question: a.question ? { ...a.question, on: answersAt(a, areas)?.id ?? null } : null,
      // the product's own plain picture and where this place sits on it, in parts of the picture: the design is shown on it
      pic: !shape?.mug && a.pic && Number(a.pic_w) > 0 && Number(a.pic_h) > 0 && Number(a.img_w) > 0 && Number(a.img_h) > 0 ? { url: a.pic, w: Number(a.pic_w), h: Number(a.pic_h), x: Number(a.img_x) || 0, y: Number(a.img_y) || 0, bw: Number(a.img_w), bh: Number(a.img_h), dark: a.pic_dark === true } : null })),
    templates: (templates ?? []).map((t) => ({
      id: t.id, ar: t.name_ar ?? '', en: t.name_en ?? '', occ: t.occasions ?? [], bg: t.bg ?? null, art: ink ? inkArt(t.artwork, ink) : t.artwork ?? null,
      over: ink ? inkArt(t.artwork_over, ink) : t.artwork_over ?? null, w: Number(t.w_mm) || null, h: Number(t.h_mm) || null,
      size: t.size_w > 0 && t.size_h > 0 ? { w: Number(t.size_w), h: Number(t.size_h) } : null,
      objs: wordsOf(t.elements), ...(t.hid || t.page ? { hid: true } : {}),
    })).concat(start.list.map((t) => ({ id: t.id, ar: t.ar, en: t.en, occ: [], bg: t.bg, art: null, over: null, w: null, h: null, size: null, part: true, objs: wordsOf(t.elements) }))),
    fonts: (fonts ?? []).map((f) => ({ id: f.slug, ar: f.name_ar ?? f.slug, en: f.name_en ?? f.slug, family: f.family || f.slug, weight: Number(f.weight) || 400, file: f.file_path ?? null, def: !!f.is_default, url: f.url ?? null, ...(f.hid ? { hid: true } : {}) })),
    occasions: (occasions ?? []).map((o) => ({ id: o.slug, ar: o.name_ar ?? '', en: o.name_en ?? '', from: o.starts_on ?? null, to: o.ends_on ?? null })),
    limits: { photos: Number(limits?.photos) || MAX_PHOTOS, maxBytes: Number(limits?.maxBytes) || 20 * 1024 * 1024, chars: Number(limits?.chars) || MAX_LINE_CHARS, textPx: Number(limits?.textPx) || 200, safe: limits?.safe == null || !Number.isFinite(Number(limits.safe)) ? 3 : Number(limits.safe) },
    // the settings' own words and warnings (design_page_rules)
    rules: { en: rules?.en !== false, types: Array.isArray(rules?.types) && rules.types.length ? rules.types : ['JPG', 'PNG', 'WebP'], sharp: rules?.sharp || 'normal', warn: rules?.warn && typeof rules.warn === 'object' ? rules.warn : {}, sure: { ar: rules?.sure_ar || '', en: rules?.sure_en || '' } },
  };
}
