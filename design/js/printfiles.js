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

import { paintPlan, rasterBlob, draw } from './raster.js';
import { buildPdf, pngToRgb } from './pdf.js';
import { renderSvg } from './render.js';
import { composeLine } from './wordpaths.js';

/** The fonts this build can hand over as outlines (tools/design-print/README.md). Any other font prints as a picture. */
export const PATH_FONTS = new Set(['Cairo', 'Lalezar', 'Amiri']);

const extOf = (file) => {
  const f = String(file || '').toUpperCase();
  if (f === 'PDF') return 'pdf';
  if (f === 'PNG') return 'png';
  if (f === 'SVG') return 'svg';
  return 'spec';
};

/** What a product's file is: its kind, the resolution it is drawn at, and whether it is artwork at all. */
export function filePlan(product) {
  const kind = extOf(product?.file);
  const dpi = Number(product?.dpi) > 0 ? Number(product.dpi) : kind === 'spec' ? 300 : 300;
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

/**
 * One design's files, ready to upload.
 * @param {object} p
 * @param {object} p.doc     the document (render.js's shape)
 * @param {Array}  p.areas   [{ w, h, shape, name }] — one file per face for PNG and SVG, one page per face for PDF
 * @param {object} p.product the design_products row: print, file, dpi
 * @param {Array}  p.fonts   the fonts the document uses, with family and weight
 * @param {object} p.order, p.design  the numbers the file's name is made of
 * @param {object} [p.spec]  for the embroidery sheet: { name, font, colour, size }
 * @param {function} [p.wordPaths]  (text object) → path data, for the fonts that can give outlines
 */
export async function buildFiles({ doc, areas, product, fonts = [], order, design, spec = null, wordPaths = null, ...opts }) {
  const plan = filePlan(product);
  const faces = Array.isArray(areas) && areas.length ? areas : [{ w: doc?.w, h: doc?.h }];
  // a font that did not load stops the file: the server refuses an approval with no file, and a file in the wrong typeface is worse
  const missing = fonts.filter((f) => !fontReady(f));
  if (missing.length) {
    const err = new Error('font');
    err.code = 'font';
    err.fonts = missing.map((f) => f.family);
    throw err;
  }
  if (plan.kind === 'spec') {
    const sheet = { w: 210, h: 297 };
    const lines = [
      spec?.name ? `الاسم: ${spec.name}` : '',
      spec?.font ? `الخط: ${spec.font}` : '',
      spec?.colour ? `اللون: ${spec.colour}` : '',
      spec?.size ? `المقاس: ${spec.size}` : '',
    ].filter(Boolean);
    const sheetDoc = {
      v: 1, w: sheet.w, h: sheet.h, bg: '#FFFFFF',
      objs: lines.map((t, i) => ({ id: 's' + i, k: 'text', t, f: fonts[0]?.id, c: '#000000', z: 7, x: 20, y: 30 + i * 14, al: 'right', mw: 170 })),
    };
    const sp = paintPlan(sheetDoc, sheet, { dpi: plan.dpi, fonts });
    const { blob, width, height } = await rasterBlob(sp);
    const { rgb } = await pngToRgb(blob);
    const pdf = await buildPdf({ wmm: sheet.w, hmm: sheet.h, width, height, rgb });
    return [{ kind: 'spec', ext: 'pdf', name: printName({ order, design, wmm: sheet.w, hmm: sheet.h, ext: 'pdf' }), blob: new Blob([pdf], { type: 'application/pdf' }), width, height, dpi: plan.dpi }];
  }
  const out = [];
  for (let i = 0; i < faces.length; i++) {
    const face = faces[i];
    const p = paintPlan(doc, face, { dpi: plan.dpi, fonts, ...opts });
    if (plan.kind === 'png') {
      // fabric: a transparent PNG, so the cloth's own colour is what shows through
      const canvas = document.createElement('canvas');
      draw(canvas, { ...p, bg: null }, new Map());
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      out.push({ kind: 'png', ext: 'png', face: i, name: printName({ order, design, wmm: face.w, hmm: face.h, ext: 'png' }), blob, width: p.width, height: p.height, dpi: plan.dpi });
      continue;
    }
    if (plan.kind === 'svg') {
      // outlines for a design whose fonts all give outlines — and then the data has to be here: an engraving file for Cairo drawn as a
      // picture would be a spec violation, not a shortcut, so a missing data file stops the file instead of falling back
      const vector = fonts.length > 0 && fonts.every((f) => PATH_FONTS.has(f.family));
      if (vector) {
        const dataOf = opts.pathData || {};
        const lacking = fonts.filter((f) => !dataOf[f.family]);
        if (lacking.length) {
          const err = new Error('paths');
          err.code = 'paths';
          err.fonts = lacking.map((f) => f.family);
          throw err;
        }
        const svg = renderSvg(doc, face, { ...opts, fonts, pathsOf: (line, fontId) => {
          const font = fonts.find((f) => f.id === fontId) || fonts[0];
          const data = dataOf[font.family];
          const c = composeLine(line, data);
          return { ...c, upem: data.upem };
        } });
        out.push({ kind: 'svg', ext: 'svg', face: i, vector: true, name: printName({ order, design, wmm: face.w, hmm: face.h, ext: 'svg' }), blob: new Blob([svg], { type: 'image/svg+xml' }), width: p.width, height: p.height, dpi: plan.dpi });
      } else {
        // the fallback PLAN section 13 names: a high-resolution black-and-white image, in an SVG the machine opens
        const { blob, width, height } = await rasterBlob({ ...p, bg: '#FFFFFF' });
        const b64 = await blobToBase64(blob);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${face.w} ${face.h}" width="${face.w}mm" height="${face.h}mm"><image x="0" y="0" width="${face.w}" height="${face.h}" xlink:href="data:image/png;base64,${b64}"/></svg>`;
        out.push({ kind: 'svg', ext: 'svg', face: i, vector: false, name: printName({ order, design, wmm: face.w, hmm: face.h, ext: 'svg' }), blob: new Blob([svg], { type: 'image/svg+xml' }), width, height, dpi: plan.dpi });
      }
      continue;
    }
    // paper, ceramic, wood: one page per face
    const { blob, width, height } = await rasterBlob(p);
    const { rgb } = await pngToRgb(blob);
    const pdf = await buildPdf({ wmm: face.w, hmm: face.h, width, height, rgb });
    out.push({ kind: 'pdf', ext: 'pdf', face: i, name: printName({ order, design, wmm: face.w, hmm: face.h, ext: 'pdf' }), blob: new Blob([pdf], { type: 'application/pdf' }), width, height, dpi: plan.dpi });
  }
  return out;
}
