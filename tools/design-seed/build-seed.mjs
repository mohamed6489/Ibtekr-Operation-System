// Builds the seed files from the closed prototype's own data (its `src/data.js` and the artwork extracted by
// extract-prototype-art.mjs). Data only: names, occasions, products, usage and the drawings themselves — no prototype code runs here
// at seed time. Run: node tools/design-seed/build-seed.mjs <prototype folder>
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

// the fonts, as the page serves them (design/fonts), with the weights the prototype drew with
const FILES = {
  Cairo: { family: 'Cairo', file: 'cairo-5.3.1', weight: 700, lic: 'cairo-OFL.txt' },
  Lalezar: { family: 'Lalezar', file: 'lalezar-400', weight: 400, lic: 'lalezar-OFL.txt' },
  'Aref Ruqaa': { family: 'Aref Ruqaa', file: 'aref-ruqaa-700', weight: 700, lic: 'arefruqaa-OFL.txt' },
  Amiri: { family: 'Amiri', file: 'amiri-700', weight: 700, lic: 'amiri-OFL.txt' },
  'Reem Kufi': { family: 'Reem Kufi', file: 'reem-kufi-600', weight: 600, lic: 'reemkufi-OFL.txt' },
  Marhey: { family: 'Marhey', file: 'marhey-600', weight: 600, lic: 'marhey-OFL.txt' },
};
const fonts = FONTS.map((f, i) => ({
  id: f.id, ar: f.name, en: f.id, family: FILES[f.id].family, weight: FILES[f.id].weight,
  file: `design-lib/fonts/${FILES[f.id].file}.woff2`, licence: `design/fonts/${FILES[f.id].lic}`,
  position: i, active: true, def: !!f.def,
}));
const occasions = OCC.map((o, i) => ({ id: o.id, ar: o.ar, en: o.en, from: o.from ?? null, to: o.to ?? null, position: i, active: true }));

const missing = [];
const templates = T.map((t) => {
  const one = byId.get(t.id);
  if (!one) missing.push(t.id);
  const made = one && !one.error ? one : null;
  return {
    id: t.id, ar: t.name, en: t.en, occ: t.occ, products: t.products, used: t.used, pinned: !!t.pin, active: !!t.on,
    size: made ? { w: made.w, h: made.h } : null,
    bg: made ? made.bg : null,
    art: made ? made.art || null : null,
    over: made ? made.over || null : null,
    elements: made ? (made.objs || []).map((o) => (o.k === 'text'
      ? { k: 'text', t: (o.tr || ['', ''])[0], f: o.f || 'Aref Ruqaa', c: o.c || '#2E2A1B', z: Math.round(o.z * 100) / 100, x: Math.round(o.x * 100) / 100, y: Math.round(o.y * 100) / 100, al: o.al || 'center', mw: o.mw ? Math.round(o.mw * 100) / 100 : undefined }
      : o.k === 'slot' ? { k: 'frame', sh: o.sh === 'rect' || o.sh === 'arch' ? o.sh : o.sh === 'circle' ? 'circle' : 'rect', x: Math.round(o.x * 100) / 100, y: Math.round(o.y * 100) / 100, w: Math.round(o.w * 100) / 100, h: Math.round(o.h * 100) / 100 }
        : null)).filter(Boolean) : [],
  };
});
// the product each template is made for, with its print size (mm), so a seed can size a design's area
const areas = products.filter((p) => p.on).map((p) => ({ product: p.id, w: p.sides[0].w, h: p.sides[0].h }));

writeFileSync(join(HERE, 'templates.json'), JSON.stringify(templates, null, 1) + '\n');
writeFileSync(join(HERE, 'occasions.json'), JSON.stringify(occasions, null, 1) + '\n');
writeFileSync(join(HERE, 'fonts.json'), JSON.stringify(fonts, null, 1) + '\n');
writeFileSync(join(HERE, 'areas.json'), JSON.stringify(areas, null, 1) + '\n');
console.log('templates', templates.length, 'with art', templates.filter((t) => t.art).length, 'missing art', missing.length, missing.slice(0, 8).join(', '));
console.log('occasions', occasions.length, 'fonts', fonts.length, 'areas', areas.length);
