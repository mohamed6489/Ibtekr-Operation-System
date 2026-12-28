// printfiles: the four files PLAN section 13 asks for, from one design.
//
//   print on paper, ceramic or wood → PDF, one page per face, at the face's own size
//   print on fabric                → PNG, one file per face, the size written inside it
//   engraving or stamping          → SVG in one colour, the words as outlines where the font can give them
//   embroidery                     → a PDF spec sheet: the name, the font, the colour and the size, no artwork
//
// The resolution is the product row's own number, never decided here: 300 for most, 200 for fabric, 150 for canvas, 600 for the
// engraving products (PLAN section 13's fallback, a black-and-white image a laser takes). The words are painted by raster.js, so the
// Arabic in every one of these is the browser's own shaping.
//
// Two honest limits, both written in QUESTIONS.md: an SVG carries outlines only for the fonts that give them (Cairo, Lalezar, Amiri)
// and carries the words as a high-resolution picture for the other three; and a PDF's text is a picture rather than an embedded font,
// because a PDF has no shaper and the fonts that fail here would fail inside it too.

import { inlineArt, loadFonts, paintPlan, pictureSizes, rasterBlob } from './raster.js';
import { buildPdf, deflateZlib, pngToRgb } from './pdf.js';
import { renderSvg } from './render.js';
export { sheetsOf } from './render.js';
import { composeLine } from './wordpaths.js';

/** The fonts this build can hand over as outlines (tools/design-print/README.md). Any other font prints as a picture. */
export const PATH_FONTS = new Set(['Cairo', 'Lalezar', 'Amiri']);

const extOf = (file) => {
  const f = String(file || '').toLowerCase();
  return ['pdf', 'png', 'svg'].includes(f) ? f : 'spec';
};

/** What a product's file is: its kind, the resolution it is drawn at, and whether it is artwork at all. */
export function filePlan(product) {
  // a row that does not say its file yet says how it is made, and that is enough (PLAN §13)
  const kind = extOf(product?.file || (product?.print === 'engrave' ? 'svg' : product?.print === 'embroider' ? 'spec' : 'pdf'));
  const dpi = Number(product?.dpi) > 0 ? Number(product.dpi) : 300;
  return { kind, dpi, ext: kind, engrave: String(product?.print) === 'engrave', artwork: kind !== 'spec' };
}

/** PLAN section 13's own name: the order, the design, the size — `IB-185231_D-1052_20.5x9cm.pdf`. */
export function printName({ order, design, wmm, hmm, ext }) {
  // the design's number arrives as «D-1052» from the page and as «1052» from the row: the name carries the D once
  const num = (v) => String(v ?? '').replace(/^D-?/i, '').replace(/[^0-9A-Za-z-]/g, '') || '0';
  const cm = (v) => String(Math.round((Number(v) / 10) * 100) / 100).replace(/\.0+$/, '');
  return `IB-${num(order)}_D-${num(design)}_${cm(wmm)}x${cm(hmm)}cm.${ext}`;
}

/**
 * Whether the page really has this font. Not document.fonts.check: that answers «is everything needed for this text loaded», and it
 * says yes for a family nothing ever loaded, because the system font can stand in. A file drawn in the wrong typeface is worse than no
 * file, so the answer here is whether a face with this family is registered and loaded.
 */
export function fontReady(font) {
  if (typeof document === 'undefined' || !document.fonts) return false;
  const family = String(font?.family || '').replace(/["']/g, '').toLowerCase();
  if (!family) return false;
  for (const face of document.fonts) {
    if (String(face.family || '').replace(/["']/g, '').toLowerCase() !== family) continue;
    if (face.status === 'loaded') return true;
  }
  return false;
}

const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(new Error('read'));
  r.readAsDataURL(blob);
});

const deflated = async (blob, face) => { const { rgb, width, height } = await pngToRgb(blob); return { wmm: face.w, hmm: face.h, width, height, z: await deflateZlib(rgb) }; };
/** A picture as part of the file: an engraving file that points at a link is a file with a hole in it the day the link dies. */
async function inlined(photos) {
  const out = {};
  for (const [id, href] of Object.entries(photos || {})) {
    if (/^data:image\//.test(href)) { out[id] = href; continue; }
    const r = await fetch(href).catch(() => null);
    if (!r || !r.ok) continue;
    const blob = await r.blob();
    out[id] = `data:${/^image\/(png|jpeg|webp)$/.test(blob.type) ? blob.type : 'image/jpeg'};base64,${await blobToBase64(blob)}`;
  }
  return out;
}

/**
 * One design's files, ready to upload — and for each face, which of them holds it.
 * @param {object} p
 * @param {Array}  p.sheets  [{ id, w, h, shape, doc }] — the open faces in their own order, each with its own drawing
 * @param {object} p.product the design_products row: print, file, dpi
 * @param {Array}  p.fonts   the fonts the page knows ({ id, family, weight }); only the ones the design uses have to be loaded
 * @param {string|number} p.order, p.design  the numbers the file's name is made of
 * @param {object} [p.spec]  for the embroidery sheet: { name, font, colour, size }
 * @param {object} [p.pathData]  { family: the font's outlines } for an engraving file
 * @param {object} [p.photos], [p.art], [p.artBox], [p.dir]  what render.js takes
 * @returns {Promise<Array<{ kind, ext, name, blob, width, height, dpi, areas: Array<{ id, w, h }>, vector? }>>}
 */
export async function buildFiles({ sheets, product, fonts = [], order, design, spec = null, pathData = null, ...opts }) {
  const plan = filePlan(product);
  const faces = (Array.isArray(sheets) ? sheets : []).filter((s) => s && s.doc && s.w > 0 && s.h > 0);
  if (!faces.length) { const err = new Error('design'); err.code = 'design'; throw err; }
  const used = new Set(faces.flatMap((s) => (s.doc.objs || []).filter((o) => o && o.k === 'text' && o.off !== true).map((o) => o.f)));
  const mine = fonts.filter((f) => used.has(f.id));
  const plans = faces.map((face) => paintPlan(face.doc, face, { ...opts, dpi: plan.dpi, fonts }));
  await Promise.all(plans.map(loadFonts));
  // a font that did not load stops the file: a file in the wrong typeface is worse than no file
  const lost = [...used].filter((id) => !fonts.some((f) => f.id === id)).concat(mine.filter((f) => !fontReady(f)).map((f) => f.family));
  if (lost.length) { const err = new Error('font'); err.code = 'font'; err.fonts = lost; throw err; }
  const name = (face, ext, i) => printName({ order, design, wmm: face.w, hmm: face.h, ext }).replace(/(\.[a-z]+)$/, (faces.length > 1 && ext !== 'pdf' ? `_${i + 1}` : '') + '$1');
  if (plan.kind === 'spec') {
    const sheet = { w: 210, h: 297 };
    const f0 = mine[0] || fonts[0];
    const lines = [['الاسم', spec?.name], ['الخط', spec?.font], ['لون الخيط', spec?.colour], ['المقاس', spec?.size]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
    const sp = paintPlan({ v: 1, w: sheet.w, h: sheet.h, bg: '#FFFFFF', objs: lines.map((t, i) => ({ id: 's' + i, k: 'text', t, f: f0?.id, c: '#000000', z: 8, x: 105, y: 40 + i * 18, al: 'right', mw: 170 })) }, sheet, { dpi: plan.dpi, fonts, dir: 'rtl' });
    const { blob, width, height } = await rasterBlob(sp);
    const pdf = await buildPdf({ pages: [await deflated(blob, sheet)] });
    return [{ kind: 'spec', ext: 'pdf', name: name(faces[0], 'pdf', 0), blob: new Blob([pdf], { type: 'application/pdf' }), width, height, dpi: plan.dpi, areas: faces.map((s) => ({ id: s.id, w: width, h: height })) }];
  }
  if (plan.kind === 'pdf') {
    // one file, a page for each face, each at its own size
    const pages = [], areas = [];
    for (let i = 0; i < faces.length; i++) {
      const { blob, width, height, canvas } = await rasterBlob({ ...plans[i], bg: plans[i].bg || '#FFFFFF' }, null, 'image/png', { strict: true });
      pages.push(await deflated(blob, faces[i])); areas.push({ id: faces[i].id, w: width, h: height });
      if (canvas) { canvas.width = 1; canvas.height = 1; } // thirteen pages of a calendar at 300 dpi: each one's memory goes back before the next
    }
    const pdf = await buildPdf({ pages });
    return [{ kind: 'pdf', ext: 'pdf', name: name(faces[0], 'pdf', 0), blob: new Blob([pdf], { type: 'application/pdf' }), width: areas[0].w, height: areas[0].h, dpi: plan.dpi, areas }];
  }
  const out = [];
  for (let i = 0; i < faces.length; i++) {
    const face = faces[i], p = plans[i], area = [{ id: face.id, w: p.width, h: p.height }];
    if (plan.kind === 'png') {
      // fabric: a transparent PNG, so the cloth's own colour is what shows through
      const { blob } = await rasterBlob({ ...p, bg: null }, null, 'image/png', { strict: true });
      out.push({ kind: 'png', ext: 'png', name: name(face, 'png', i), blob, width: p.width, height: p.height, dpi: plan.dpi, areas: area });
      continue;
    }
    // engraving: outlines where every font gives them for these very words, and PLAN §13's high-resolution picture where one does not
    const words = (face.doc.objs || []).filter((o) => o && o.k === 'text' && o.off !== true);
    const dataOf = pathData || {};
    const fontOf = (id) => fonts.find((f) => f.id === id);
    const here = words.map((o) => fontOf(o.f));
    if (here.every((f) => PATH_FONTS.has(f.family)) && here.some((f) => !dataOf[f.family])) {
      const err = new Error('paths'); err.code = 'paths'; err.fonts = here.filter((f) => !dataOf[f.family]).map((f) => f.family); throw err;
    }
    const line = (t, id) => { const data = dataOf[fontOf(id)?.family]; return data ? { ...composeLine(t, data), upem: data.upem } : null; };
    const vector = words.every((o) => String(o.t ?? '').split('\n').every((t) => { if (!t.trim()) return true; const c = line(t, o.f); return !!c && c.glyphs.length > 0 && !c.missing.length; }));
    const wmm = `width="${face.w}mm" height="${face.h}mm"`;
    if (vector) {
      const photos = await inlined(opts.photos);
      const gone = (face.doc.objs || []).filter((o) => o && o.off !== true && o.p && !photos[o.p]);
      if (gone.length) { const err = new Error('picture'); err.code = 'picture'; err.ids = gone.map((o) => o.id); throw err; }
      // a template drawn on a picture: the picture goes inside the file too, never the link it came from
      const arts = new Map(), artKey = (tpl, over) => `${tpl}|${over === true}`;
      for (const o of face.doc.objs || []) {
        if (!o || o.k !== 'art' || o.off === true || arts.has(artKey(o.tpl, o.over)) || typeof opts.art !== 'function') continue;
        const own = await inlineArt(String(opts.art(o.tpl, o.over === true) || ''));
        if (own === null) { const err = new Error('picture'); err.code = 'picture'; err.ids = [o.id]; throw err; }
        arts.set(artKey(o.tpl, o.over), own);
      }
      const art = (tpl, over) => arts.get(artKey(tpl, over)) || '';
      const svg = renderSvg({ ...face.doc, bg: null }, face, { ...opts, art, photos, sizes: await pictureSizes(photos), fonts, pathsOf: line }).replace(' role="img"', ` ${wmm}`);
      out.push({ kind: 'svg', ext: 'svg', vector: true, name: name(face, 'svg', i), blob: new Blob([svg], { type: 'image/svg+xml' }), width: p.width, height: p.height, dpi: plan.dpi, areas: area });
    } else {
      const { blob } = await rasterBlob({ ...p, bg: '#FFFFFF' }, null, 'image/png', { strict: true });
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${face.w} ${face.h}" ${wmm}><image x="0" y="0" width="${face.w}" height="${face.h}" xlink:href="data:image/png;base64,${await blobToBase64(blob)}"/></svg>`;
      out.push({ kind: 'svg', ext: 'svg', vector: false, name: name(face, 'svg', i), blob: new Blob([svg], { type: 'image/svg+xml' }), width: p.width, height: p.height, dpi: plan.dpi, areas: area });
    }
  }
  return out;
}
