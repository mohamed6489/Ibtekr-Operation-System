// Builds the seed files from the closed prototype's own data (its `src/data.js` and the artwork extracted by
// extract-prototype-art.mjs). Data only: names, occasions, products, usage and the drawings themselves — no prototype code runs here
// at seed time. Run: node tools/design-seed/build-seed.mjs <prototype folder>
//
// The prototype draws a template in its own units (the mug's 1230 × 540), and the editor works in the print area's millimetres
// (205 × 90). Every element is converted here, once, so the database and the page hold millimetres and nothing has to guess:
//   x y w h z mw  ×  (area.w ÷ size.w)   — the area is the first product the template was drawn for
// The drawing itself keeps its own units: the template carries `size` (the viewBox it was drawn in) and the page renders it with
// that viewBox, scaled to the area, so the artwork is never stretched or cropped.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const proto = process.argv[2] || join(HERE, '../../prototype');
const win = {};
new Function('window', readFileSync(join(proto, 'src/data.js'), 'utf8'))(win);
const { T, OCC, FONTS, products } = win.DASIGN;
const raw = JSON.parse(readFileSync(join(HERE, 'templates.raw.json'), 'utf8'));
const byId = new Map(raw.map((r) => [r.id, r]));
// the order the prototype lists a product's templates in (its own MUG_TPL and the like), which is the order the customer sees:
// the raw file is extracted in that order, so its position is the position
const rawIndex = new Map(raw.map((r, i) => [r.id, i]));

// the fonts, as the page serves them (design/fonts), with the weights the prototype drew with. A font's name is its slug: lower
// case letters and dashes only (design_fonts.slug), so «Aref Ruqaa» is aref-ruqaa everywhere — the seed, the templates' words, the
// default font and the document the page saves.
const FILES = {
  Cairo: { family: 'Cairo', file: 'cairo-5.3.1', weight: 700, lic: 'cairo-OFL.txt' },
  Lalezar: { family: 'Lalezar', file: 'lalezar-400', weight: 400, lic: 'lalezar-OFL.txt' },
  'Aref Ruqaa': { family: 'Aref Ruqaa', file: 'aref-ruqaa-700', weight: 700, lic: 'arefruqaa-OFL.txt' },
  Amiri: { family: 'Amiri', file: 'amiri-700', weight: 700, lic: 'amiri-OFL.txt' },
  'Reem Kufi': { family: 'Reem Kufi', file: 'reem-kufi-600', weight: 600, lic: 'reemkufi-OFL.txt' },
  Marhey: { family: 'Marhey', file: 'marhey-600', weight: 600, lic: 'marhey-OFL.txt' },
};
export const slugOf = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const fonts = FONTS.map((f, i) => ({
  id: slugOf(f.id), name: f.id, ar: f.name, en: f.id, family: FILES[f.id].family, weight: FILES[f.id].weight,
  file: `design-lib/fonts/${FILES[f.id].file}.woff2`, licence: `design/fonts/${FILES[f.id].lic}`,
  position: i, active: true, def: !!f.def,
}));
const fontSlug = new Map(FONTS.map((f) => [f.id, slugOf(f.id)]));
const defaultFont = fonts.find((f) => f.def)?.id ?? fonts[0].id;
const occasions = OCC.map((o, i) => ({ id: o.id, ar: o.ar, en: o.en, from: o.from ?? null, to: o.to ?? null, position: i, active: true }));

// the print area a template was drawn for: the first of its products, in millimetres
const areas = products.filter((p) => p.on).map((p) => ({ product: p.id, w: p.sides[0].w, h: p.sides[0].h }));
const areaOf = (id) => areas.find((a) => a.product === id) || null;
const round = (v) => Math.round(v * 100) / 100;

const missing = [];
const templates = [...T].sort((x, y) => (rawIndex.get(x.id) ?? 1e6) - (rawIndex.get(y.id) ?? 1e6)).map((t) => {
  const one = byId.get(t.id);
  if (!one) missing.push(t.id);
  const made = one && !one.error ? one : null;
  const area = made ? areaOf((t.products || [])[0]) : null;
  const size = made ? { w: made.w, h: made.h } : null;
  // the prototype's units → the print area's millimetres. A product that is not open yet has no print area in the seed: its
  // template keeps its own proportions on a 100 mm wide base, and the page scales it to whatever area it is put on (the same
  // ratio, the same drawing), so nothing is left in prototype units.
  const k = size && size.w > 0 ? (area ? area.w : 100) / size.w : 1;
  const mm = (v) => round((Number(v) || 0) * k);
  return {
    id: t.id, ar: t.name, en: t.en, occ: t.occ, products: t.products, used: t.used, pinned: !!t.pin, active: !!t.on,
    size,
    // the millimetres its elements are drawn for (the area above), so another product of another size can scale them
    w: area ? area.w : round(size ? size.w * k : 0),
    h: area ? area.h : round(size ? size.h * k : 0),
    bg: made ? made.bg : null,
    art: made ? made.art || null : null,
    over: made ? made.over || null : null,
    elements: made ? (made.objs || []).map((o) => (o.k === 'text'
      ? { k: 'text', t: { ar: (o.tr || ['', ''])[0], en: (o.tr || ['', ''])[1] || (o.tr || ['', ''])[0] }, f: fontSlug.get(o.f) || defaultFont, c: o.c || '#2E2A1B', z: mm(o.z), x: mm(o.x), y: mm(o.y), al: o.al || 'center', mw: o.mw ? mm(o.mw) : undefined }
      : o.k === 'slot' ? { k: 'frame', sh: o.sh === 'rect' || o.sh === 'arch' ? o.sh : o.sh === 'circle' ? 'circle' : 'rect', x: mm(o.x), y: mm(o.y), w: mm(o.w), h: mm(o.h) }
        : null)).filter(Boolean) : [],
  };
});

writeFileSync(join(HERE, 'templates.json'), JSON.stringify(templates, null, 1) + '\n');
writeFileSync(join(HERE, 'occasions.json'), JSON.stringify(occasions, null, 1) + '\n');
writeFileSync(join(HERE, 'fonts.json'), JSON.stringify(fonts, null, 1) + '\n');
writeFileSync(join(HERE, 'areas.json'), JSON.stringify(areas, null, 1) + '\n');
console.log('templates', templates.length, 'with art', templates.filter((t) => t.art).length, 'over', templates.filter((t) => t.over).length, 'missing art', missing.length, missing.slice(0, 8).join(', '));
console.log('occasions', occasions.length, 'fonts', fonts.length, 'areas', areas.length, 'default font', defaultFont);
