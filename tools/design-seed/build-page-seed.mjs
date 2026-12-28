// Builds the seed of the customer's page from the customer's page itself — `page/products.js`, `page/range.js`, `page/designs.js` and
// `page/art.js` — not from `src/data.js`, which is the demo team page's data (REVIEW-P3: that was the root cause). The prototype's
// own tables are read here, once, and written as rows: the faces and their names in both languages, the cut shape, the first template
// of every face, the options, the ink, the tabs, the note, the product's name on the buttons, and its templates.
//   node tools/design-seed/build-page-seed.mjs <prototype folder>
// Nothing of the prototype's code ships: this runs at build time and writes JSON.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const proto = process.argv[2] || join(HERE, '../../prototype');
const PAGE = join(proto, 'page');
const win = {};
win.window = win;
const doc = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) };
// the page's own load order, cut where the tables are complete: logo → art → products → designs → range
// the page's own eight embroidery threads (page/any.js `THREAD`), read as data here so the seed carries them
const THREAD = (() => {
  const src = readFileSync(join(PAGE, 'any.js'), 'utf8');
  const m = /const THREAD = \[([^\]]+)\]/.exec(src);
  if (!m) throw new Error('the page’s thread list was not found in any.js');
  return m[1].split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
})();
for (const f of ['logo.js', 'art.js', 'products.js', 'designs.js', 'range.js']) {
  new Function('window', 'document', 'Path2D', 'with(window){' + readFileSync(join(PAGE, f), 'utf8') + '\n}')(win, doc, class { constructor() {} });
}
// The two products without a board ask questions instead of opening a board: their words are the page's own (page/book.js and
// page/choc.js, `FORMS.book`/`FORMS.choc`), written here as rows so the seed carries them and the page reads them like any other row.
const STEPS = {
  book: [
    { key: 'cover', ar: 'الغلاف', en: 'Cover', q: { ar: 'مين بطل القصة؟', en: 'Who is the hero?', kind: 'text', need: true, max: 12, miss_ar: 'اكتب اسم الطفل الأول', miss_en: 'Write the child’s name first' } },
    { key: 'city', ar: 'أول الحكاية', en: 'The story begins', q: { ar: 'ساكن فين؟', en: 'Where do they live?', kind: 'text', need: true, max: 16, miss_ar: 'اكتب المدينة الأول', miss_en: 'Write the city first' } },
    { key: 'friend', ar: 'الطلوع للقمر', en: 'Up to the moon', q: { ar: 'مين أعز أصحابه؟', en: 'Who is their best friend?', kind: 'text', need: true, max: 12, miss_ar: 'اكتب اسم الصاحب الأول', miss_en: 'Write the friend’s name first' } },
    { key: 'gift', ar: 'الإهداء', en: 'Dedication', q: { ar: 'إهداء منك', en: 'A few words from you', kind: 'text', need: false, max: 60 } },
    { key: 'photo', ar: 'صورة البطل', en: 'The hero', q: { ar: 'صورة البطل', en: 'The hero’s photo', kind: 'photo', need: false } },
  ],
  choc: [
    { key: 'lid', ar: 'العلبة وهي مقفولة', en: 'The closed box', q: { ar: 'أنهي شكل للعلبة؟', en: 'Which look for the box?', kind: 'choice', need: true, miss_ar: 'اختار شكل العلبة الأول', miss_en: 'Pick the box’s look first', choices: [
      { value: 'a', ar: 'زليج', en: 'Zellige' }, { value: 'b', ar: 'قلوب', en: 'Hearts' }, { value: 'c', ar: 'نجوم', en: 'Stars' }, { value: 'd', ar: 'شمس', en: 'Sunrays' }] } },
    { key: 'open', ar: 'العلبة من جوه', en: 'Inside the box', q: { ar: 'العلبة باسم مين؟', en: 'Whose name is on it?', kind: 'text', need: true, max: 10, miss_ar: 'اكتب الاسم الأول', miss_en: 'Write the name first' } },
    { key: 'card', ar: 'الكارت', en: 'The card', q: { ar: 'كلمة على الكارت', en: 'A few words on the card', kind: 'text', need: false, max: 60 } },
    { key: 'snap', ar: 'جوه الغطا', en: 'Inside the lid', q: { ar: 'صورة تفاجئه', en: 'A photo to surprise them', kind: 'photo', need: false } },
  ],
};

// The limits the team sets — how many photos, how many letters, the safe margin, the dpi, the file and the size in millimetres — come
// from `src/data.js`, which is where the page reads them from (page/any.js: `pics: c.photos, chars: c.letters, safe: c.margin`).
// The shape comes from the page's own tables; the numbers come from here. `gate` is the least a product needs and `photos` is the
// most it takes, so the two are never the same number out of one source.
const limitsWin = {};
// `P` is the raw table the team's file builds its products from (name, price, pieces, w, h, dpi, file, …): the two products without a
// board live in it and in no other list, and their pages are printed, so their dpi and their size come from here too
const rawData = readFileSync(join(proto, 'src/data.js'), 'utf8');
// several variants of one design are the team's own list, written in the team's file and nowhere in the page's tables: `multi:
// ['tee', 'hood'].includes(id)` (review of p3-fix1, point 11 — the pillow and the necklace are not made several times at once).
// Read here as data, so the seed carries the list instead of the page naming a product.
const MULTI = new Set((/multi:\s*\[([^\]]*)\]\.includes\(id\)/.exec(rawData)?.[1] ?? '').split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean));
if (!MULTI.size) throw new Error('the team\'s list of multi products was not found in src/data.js');
const dataSrc = rawData.replace('window.DASIGN =', 'window.__P = P; window.DASIGN =');
new Function('window', dataSrc)(limitsWin);
const LIMITS = new Map();
const take = (c) => ({ mm: (c.sides || []).map((x) => [x.w, x.h]), dpi: c.dpi, file: c.file, photos: c.photos, letters: c.letters, safe: c.safe });
for (const c of limitsWin.DASIGN?.products || []) LIMITS.set(c.id, take(c));
for (const c of limitsWin.DASIGN?.store || []) LIMITS.set(c.id, take(c));
for (const [id, row] of Object.entries(limitsWin.__P || {})) if (!LIMITS.has(id)) LIMITS.set(id, { mm: [[row[3], row[4]]], dpi: row[5], file: row[6], photos: undefined, letters: undefined, safe: undefined });

const P = win.PRODUCTS;
const SHAPES = win.SHAPES;
if (!P || !SHAPES) throw new Error('the page’s tables did not load');

// what a template is called and the occasions it is for are the team's own list (src/data.js `T`), and the prototype's page takes both
// from it (page/lib.js `add`: `occs: x.occ`, `ar: x.name`). The two mugs share one list; a product's other faces are the same template at
// their own size. One that is not in the list (a whole photo, an empty board, the pages of a calendar) keeps the page's name and has no
// occasion: it is there under «الكل».
const TEAM = new Map((limitsWin.DASIGN?.T || []).map((t) => [t.id, t]));
if (TEAM.size < 100) throw new Error('the team’s list of templates was not found in src/data.js');
const plain = (v) => String(v || '').replace(/['’]/g, "'");
const namedAs = (id, t) => {
  const x = TEAM.get(id.replace(/^white-/, 'mug-'));
  if (!x) return { ar: t.ar, en: t.en, occ: [] };
  return { ar: x.name || t.ar, en: x.en && plain(x.en) !== plain(t.en) ? x.en : t.en, occ: [...x.occ] };
};

// the nine groups the page itself sorts its products into, in its own order
const SHAPE = ['full', 'pieces', 'engrave', 'options', 'name', 'steps', 'pages', 'photo', 'album'];
const groupOf = new Map();
SHAPES.forEach((g, i) => g.list.forEach((k) => groupOf.set(k, SHAPE[i])));
// the order the page itself puts them in: questions, then photos-first, then many pages, then a name only, then the options, then the
// one-ink engraving, then several pieces or sides, then a photo only — and everything else is the full page
const shapeOf = (key, p) => {
  const tools = p.tools || [];
  if (p.form) return 'steps';
  if (p.gate) return 'album';
  if (tools.length === 1 && tools[0] === 'photo') return 'photo'; // the puzzle, the teddy, the memory game: a photo and nothing else
  if (p.many) return 'pages';
  if (p.max && tools.every((t) => t === 'text')) return 'name';
  if (p.fields && p.fields.length && tools.includes('item')) return 'options';
  if (p.copy || (p.areas || []).length > 1) return 'pieces'; // several pieces or sides, whatever ink they take
  if (p.ink) return 'engrave';
  return groupOf.get(key) || 'full';
};
const TABS = { design: 'tpl', photo: 'photo', text: 'text', bg: 'bg', item: 'item' };
const tabsOf = (p) => (p.tools || []).map((t) => TABS[t]).filter(Boolean);
// the choices the customer makes, verbatim: 6 colours, who it is for, the sizes that follow, and the printed sides with their price
const choices = (list) => list.map(([value, ar, en, price]) => ({ value: String(value), ar, en, ...(price ? { price } : {}) }));
const fieldsOf = (p) => (p.fields || []).map((f) => {
  // a choice that depends on another choice (the sizes follow «لمين؟», the canvas' sizes follow its direction): the page's own
  // function is asked once per value of the field it depends on, so the rows carry every list
  let choicesBy = null, by = null;
  if (typeof f.seg === 'function') {
    const parent = (p.fields || []).find((x) => x.id !== f.id && Array.isArray(x.seg) && f.seg({ [x.id]: x.seg[0][0] }) !== undefined) || (p.fields || []).find((x) => x.id !== f.id && Array.isArray(x.seg));
    if (parent) {
      by = parent.id;
      choicesBy = {};
      for (const [v] of parent.seg) choicesBy[v] = choices(f.seg({ [parent.id]: v }));
    }
  }
  return {
    key: f.id,
    ar: f.t[0], en: f.t[1],
    ...(f.sw ? { choices: choices(f.sw) } : {}),
    ...(typeof f.seg === 'function' ? { by, choicesBy } : f.seg ? { choices: choices(f.seg) } : {}),
    ...(f.check ? { check: { ar: f.check[0], en: f.check[1] }, add: Number(f.add) || 0 } : {}),
  };
});

// the picture slots of the templates a product opens on (each face's first template): a design can never hold fewer photos than the
// slots it starts with, whatever the team's row says
function slotsIn(templates, areas) {
  const firsts = new Set((areas || []).map((a) => a.first).filter(Boolean));
  let most = 0;
  for (const t of templates || []) {
    const id = String(t.id).replace(/^[a-z0-9]+-/, '');
    if (!firsts.size || firsts.has(id) || firsts.has(t.id)) most = Math.max(most, (t.elements || []).filter((e) => e.k === 'frame').length);
  }
  return most;
}

// a template's elements in millimetres: the page draws in units (u a millimetre), the editor works in mm
const FONTSLUG = (name) => String(name || 'Cairo').toLowerCase().replace(/\s+/g, '-');
function elementsOf(objs, u) {
  const out = [];
  for (const o of objs || []) {
    if (o.k === 'text') {
      const [ar, en] = Array.isArray(o.tr) ? o.tr : [String(o.tr ?? ''), String(o.tr ?? '')];
      out.push({ k: 'text', t: { ar, en }, f: FONTSLUG(o.f), c: String(o.c || '#2E2A1B').toUpperCase(), z: Math.round((o.z / u) * 100) / 100, x: Math.round((o.x / u) * 100) / 100, y: Math.round((o.y / u) * 100) / 100, al: o.al || 'center', a: o.a || 0, mw: o.mw ? Math.round((o.mw / u) * 100) / 100 : undefined });
    } else if (o.k === 'slot') {
      out.push({ k: 'frame', sh: o.sh || 'rect', x: Math.round((o.x / u) * 100) / 100, y: Math.round((o.y / u) * 100) / 100, w: Math.round((o.w / u) * 100) / 100, h: Math.round((o.h / u) * 100) / 100, a: o.a || 0 });
    }
  }
  return out;
}

// The calendar's own page (REVIEW point 14): the month's name and the grid of its days are printed on the page, so every month gets a
// template of its own, built from the page's own table (page/products.js: MON, YEAR, DAYS and the `month` drawing). The geometry is
// the page's: seven columns, the week starting on Saturday, the days of the month in their weekday's column.
const prodSrc = readFileSync(join(PAGE, 'products.js'), 'utf8');
const grab = (re) => { const m = re.exec(prodSrc); return m ? new Function('return ' + m[1])() : null; };
const MON = grab(/const MON = (\[[\s\S]*?\]\]);/) || [];
const YEAR = Number(grab(/const YEAR = (\d+)/)) || new Date().getFullYear();
const DAYS = grab(/DAYS = (\[[\s\S]*?\]\]);/) || [];
const INKC = '#2E2A1B';

const templates = [];
const products = [];
for (const [key, p] of Object.entries(P)) {
  const shape = shapeOf(key, p);
  const u = Number(p.u) || 3;
  const limits = LIMITS.get(key) || {};
  const steps = STEPS[key] || [];
  if (steps.length) {
    // the book and the chocolate box print a file as well: their page size, their dpi and their file come from the team's row
    const one = { w: limits.mm?.[0]?.[0] || 210, h: limits.mm?.[0]?.[1] || 210 };
    products.push({
      key, ar: p.ar, en: p.en, it: p.it || [p.ar, p.en], shape: 'steps', active: false, print: 'print', ink: null, inkNote: null,
      note: p.note ? { ar: p.note[0], en: p.note[1] } : null, tools: [], copy: false, multi: false, gate: null, pages: null,
      photos: Number(limits.photos) || 8, letters: Number(limits.letters) || 60,
      safe: Number.isFinite(Number(limits.safe)) ? Number(limits.safe) : 3,
      dpi: Number.isFinite(Number(limits.dpi)) ? Number(limits.dpi) : null, file: limits.file ?? null,
      mug: false, look: null, lock: false, stitch: false, auto: false, frame: false,
      fields: [], opts: {}, steps,
      areas: steps.map((st, i) => ({ side: st.key, ar: st.ar, en: st.en, w: one.w, h: one.h, clip: 'rect', first: null, opt: null, optValue: null, kind: null, page: st.key, question: st.q, position: i })),
      templates: [],
    });
    continue;
  }
  const areas = (p.areas || []).map((a, i) => {
    // a face that opens with an option (the back, the canvas' direction) is `opt`/`opt_value`
    let opt = null, optValue = null;
    if (typeof a.when === 'function') {
      const src = String(a.when).replace(/\s+/g, ' ');
      const back = /o\.back/.test(src);
      // the canvas writes `when: (o) => o.dir === id`, the side's own id, and the other products write the value in the source: both
      // are the page's own way of saying «this face is in the design while the choice says so» (review of 09f046c2, point 3)
      const dir = /o\.dir\s*===\s*'([plq])'/.exec(src) || (/o\.dir\s*===\s*id/.test(src) ? [null, String(a.id)] : null);
      if (back) { opt = 'back'; optValue = '1'; }
      else if (dir) { opt = 'dir'; optValue = dir[1]; }
    }
    // the size in millimetres is the team's (the shape and the templates stretch onto it); only a face it has no size for falls back
    // to the page's own units
    // the team's millimetres are one piece's print size; a product whose board holds many pieces (the memory game's twelve cards) is
    // drawn on the board the page itself computes them on, and the single piece's size is kept apart for P6 (review of 09f046c2,
    // second review, point 4)
    const mm = limits.mm?.[i];
    const boardMm = [Math.round((a.w / u) * 100) / 100, Math.round((a.h / u) * 100) / 100];
    const w = p.many ? boardMm[0] : (mm && mm[0] > 0 ? mm[0] : boardMm[0]);
    const h = p.many ? boardMm[1] : (mm && mm[1] > 0 ? mm[1] : boardMm[1]);
    // the page compares `first` to a template's own id, and the templates carry the product's prefix (REVIEW-P3-fix1 point 2):
    // `cal-m1`, `card-cd-msg`. A face with no `first` of its own opens on the product's first template, as the page does
    // a face that opens with a choice opens on the product's own first template when it has none of its own (the canvas' three
    // directions all open on `cv-full`), and the first face opens on it too
    const own = a.first || ((i === 0 || opt) ? (p.first || null) : null);
    return { side: String(a.id), ar: a.ar || '', en: a.en || a.ar || '', w, h, clip: a.clip || 'rect', first: own ? `${key}-${own}` : null, opt, optValue, kind: a.kind || null, position: i };
  });
  // the product's own templates, drawn in its own units; a layout template (`make`) is asked for each of its faces. The units the
  // drawing box is in, against the area's millimetres, is what turns its elements into millimetres (the memo's box is 896 units
  // wide for a 60 mm page, the mug's is 1230 for 205 mm)
  const uMm = (p.areas?.[0]?.w ?? 600) / ((areas[0] && areas[0].w) || (p.areas?.[0]?.w ?? 600) / u || 1);
  const mine = [];
  // a product whose faces are its own choices (the canvas' three directions) is drawn for each face at that face's size: one template
  // per direction, the prototype's `make(a)` asked with the direction's own units, and each face opens on its own copy (his review of
  // bdc1276a, design point 1). A product whose faces are the same size keeps the one drawing it had.
  // the faces a product is drawn for: its first face, and every face a choice opens (the canvas' three directions, the hood's back).
  // When those faces are not the same size, each gets its own copy of every template, drawn at its own size — the hood's back is a
  // different paper from its front, and one drawing stretched over both was the review's point.
  const faces = areas.filter((a, i) => i === 0 || a.opt);
  const perFace = faces.length > 1 && faces.some((f) => f.w !== faces[0].w || f.h !== faces[0].h);
  const first = faces[0];
  for (const t of p.tpl || []) {
    for (const face of (perFace ? faces : [null])) {
    const units = face ? { w: Math.round(face.w * uMm * 100) / 100, h: Math.round(face.h * uMm * 100) / 100 } : { w: (p.areas?.[0]?.w ?? 600), h: (p.areas?.[0]?.h ?? 600) };
    const made = typeof t.make === 'function' ? t.make(units) : { bg: t.bg ?? null, objs: t.objs || [], art: t.art ?? null, over: t.over ?? null };
    mine.push({
      id: face && face !== first ? `${key}-${t.id}-${face.side}` : `${key}-${t.id}`, ...namedAs(`${key}-${t.id}`, t), products: [key],
      // `size` is the box the artwork was drawn in (the product's own units, 1230 × 540 for the mug), and the elements are in
      // millimetres: the page renders the drawing with this viewBox and places the elements in the area's millimetres
      size: units,
      // the millimetres this template is drawn for, the same units as its elements (REVIEW-P3-fix1 point 1): the area's own
      // millimetres, and the elements divided by the same units-per-millimetre the drawing box uses
      w: face ? face.w : (areas[0]?.w ?? Math.round(((p.areas?.[0]?.w ?? 600) / u) * 100) / 100),
      h: face ? face.h : (areas[0]?.h ?? Math.round(((p.areas?.[0]?.h ?? 600) / u) * 100) / 100),
      bg: made.bg ?? null, art: made.art ?? null, over: made.over ?? null,
      elements: elementsOf(made.objs, uMm),
    });
    }
  }
  // a face that is not the first opens on its own copy of its template, not on the first face's drawing
  if (perFace) for (const a of faces.slice(1)) if (a.first && a.first.startsWith(key + '-')) a.first = `${a.first}-${a.side}`;
  // the calendar's months are NOT templates (review of p3-fix1, point 2): the month's name, the year and its days are a fixed part of
  // the product's own page, drawn by the page itself (page/pics.js `M.cal`/`M.desk`). The customer gets the image slot only, so every
  // page opens on the product's first template and nothing of the month enters the document, the layers or the template list.
  if (key === 'cal' || key === 'desk') {
    const first = p.first ? `${key}-${p.first}` : null;
    if (first) for (const a of areas) a.first = first;
    // which month the page is: 1…12, and 0 for the cover. The page draws that month's name, year and days itself
    for (const a of areas) a.page = String(Number(a.side));
  }
  templates.push(...mine);
  products.push({
    key, ar: p.ar, en: p.en, it: p.it || [p.ar, p.en], shape, active: false,
    print: p.ink ? 'engrave' : 'print',
    ink: p.ink && typeof p.ink === 'string' ? p.ink : null,
    inkNote: p.inkNote ? { ar: p.inkNote[0], en: p.inkNote[1] } : null,
    note: p.note ? { ar: p.note[0], en: p.note[1] } : null,
    tools: tabsOf(p),
    // several variants of one design are the team's own row (review of p3-fix1, point 11): the t-shirt and the hoodie, the two the
    // team's file marks `multi`, and only where the product's choices are a switch or a segment (page/any.js) — the pillow and the
    // necklace are not made several times at once
    copy: !!p.copy, multi: MULTI.has(key) && fieldsOf(p).some((f) => Array.isArray(f.choices) && f.choices.length), gate: p.gate ?? null,
    pages: p.many ? (p.areas || []).length : null,
    // the most photos the design takes: the team's number, never below the gate, and never below the picture slots the product opens
    // on (the memory game's page has twelve cards while the team's row says one)
    // a product the team's file does not list (the page-only ones) takes the standard eight, then never below the gate or the slots
    photos: Math.max(Number(limits.photos) || (shape === 'album' ? 40 : shape === 'pages' ? 26 : shape === 'photo' ? 1 : 8), Number(p.gate) || 0, slotsIn(mine, p.areas)),
    letters: Number(limits.letters) || p.max || 60,
    safe: Number.isFinite(Number(limits.safe)) ? Number(limits.safe) : 3,
    // the resolution the product's file is drawn at. The team's row leaves it empty for the engraving products because their file was
    // meant to be outlines; where a font cannot give outlines the file is a black-and-white image instead, and a laser keeps a small
    // line's edges at 600 rather than 300 (PLAN section 13's fallback). The number rides on the row, so the page reads it and never
    // decides a resolution itself.
    dpi: p.ink ? (Number(limits.dpi) > 0 ? Number(limits.dpi) : 600) : Number.isFinite(Number(limits.dpi)) ? Number(limits.dpi) : null,
    file: limits.file ?? null,
    mug: key === 'mug' || key === 'white',
    // what the page draws the design on, where a product shows a real object rather than a flat sheet: the two etched glasses are drawn
    // on a cup. The row says it, so the page's drawing code holds no product's name (P3 rule)
    draw: key === 'glass' ? 'cup' : null,
    // where the month is printed on the sheet: under the picture, or beside it. The value names the place, not the product — the code
    // that draws the sheet must not name a product (P3 rule), so the two are «under» and «beside»
    look: p.look || null, layout: key === 'desk' ? 'beside' : key === 'cal' ? 'under' : null, lock: !!p.lock, stitch: !!p.stitch, auto: !!p.auto, frame: !!p.frame,
    // the thread the name is sewn in: the product's own list where the page gives one, and the page's eight threads for a sewn product
    // (page/any.js `THREAD`) — the choice that sat under the name field and had no row (review of 09f046c2, second review, point 5)
    threads: p.stitch ? (Array.isArray(p.threads) && p.threads.length ? p.threads : THREAD) : null,
    // the single piece's print size, and only for the product that is a board of identical cards (the memory game): kept on the
    // product's own row for P6. The calendar, the desk and the album are `many` too, and their pieces are pages — a card size on them
    // was the review's point (his review of bdc1276a, the design group's point 4)
    card: key === 'memo' && limits.mm?.[0] ? { w: limits.mm[0][0], h: limits.mm[0][1] } : null,
    fields: fieldsOf(p), opts: p.opts || {}, steps: [],
    areas, templates: mine.map((t) => t.id),
  });
}
// The library's designs for a product twice as tall as it is wide (page/lib.js `TALL`): on no product yet, so they wait in the list for one
// of their size. Drawn at 8 units a millimetre, the size of a phone's back (75 × 158 mm).
win.DRAW = { photos: {}, load: async () => null };
new Function('window', 'document', 'Path2D', 'with(window){' + readFileSync(join(PAGE, 'lib.js'), 'utf8') + '\n}')(win, doc, class { constructor() {} });
for (const [id, x] of win.LIB?.all || []) {
  if (!id.startsWith('tall-')) continue;
  const made = typeof x.t.make === 'function' ? x.t.make({ w: x.w, h: x.h }) : x.t;
  templates.push({ id, ...namedAs(id, x.t), products: [], size: { w: x.w, h: x.h }, w: x.w / 8, h: x.h / 8, bg: made.bg ?? null, art: made.art ?? null, over: made.over ?? null, elements: elementsOf(made.objs, 8) });
}
// The files the seed will read once the switch is complete (products.json and templates.json are still the old pair until the
// questions of the two products without a board are ported here too — `products.page.json` carries no questions yet).
const outTemplates = templates.map((t) => ({ ...t, used: 0, pinned: false, active: true,
  products: t.products, elements: t.elements }));
// NOTE.md — what moved when the seed changed hands: every product's limits before (src/data.js) and after (the merge), and the sizes
const rows = [];
for (const row of products) {
  const was = LIMITS.get(row.key) || {};
  const wasMm = (was.mm || [])[0] || [];
  const nowMm = row.areas[0] ? [Math.round(row.areas[0].w), Math.round(row.areas[0].h)] : [];
  const diffs = [];
  if (Number(was.photos) !== row.photos) diffs.push(`photos ${was.photos ?? '—'} → ${row.photos}`);
  if (Number(was.letters) !== row.letters) diffs.push(`letters ${was.letters ?? '—'} → ${row.letters}`);
  if (Number(was.safe ?? 3) !== row.safe) diffs.push(`safe ${was.safe ?? '—'} → ${row.safe}`);
  if (Number(was.dpi) !== Number(row.dpi)) diffs.push(`dpi ${was.dpi ?? '—'} → ${row.dpi ?? '—'}`);
  if (wasMm.length && nowMm.length && (Math.abs(wasMm[0] - nowMm[0]) > 1 || Math.abs(wasMm[1] - nowMm[1]) > 1)) diffs.push(`size ${wasMm.join('×')} → ${nowMm.join('×')} mm`);
  if (diffs.length) rows.push(`- **${row.key}**: ${diffs.join(' · ')}`);
}
writeFileSync(join(HERE, 'NOTE.md'), `# NOTE — what changed when the seed moved to the customer's page

The shape (faces, their names, the cut, the first template of every face, the options, the ink, the tabs, the note, the gate and the
templates) comes from \`page/products.js\` and \`page/range.js\`. The limits the team sets (photos, letters, safe margin, dpi, file,
size in millimetres) come from \`src/data.js\`, which is where the page reads them (\`page/any.js\`: \`pics: c.photos, chars:
c.letters, safe: c.margin\`). \`gate\` is the least a product needs and \`photos\` the most it takes.

## Differences, product by product
${rows.length ? rows.join('\n') : '- none'}

## The cups' white engraving (review of p3-fix1, second review, point 5)

The prototype puts the product's own picture under the design (\`page/app.js\`, the layers), so the etched glass reads white against
the glass and not against the page's cream. The page here has no product picture under the design yet; it belongs to P5 (the preview
and the cart), so it is written here and not done now.
`);
// the team's own numbers, kept beside the seed so the check on them runs without the prototype folder: `limits.json`
writeFileSync(join(HERE, 'limits.json'), JSON.stringify([...LIMITS].map(([key, v]) => ({ key, ...v })), null, 1) + '\n');
writeFileSync(join(HERE, 'products.page.json'), JSON.stringify(products, null, 1) + '\n');
writeFileSync(join(HERE, 'templates.page.json'), JSON.stringify(outTemplates, null, 1) + '\n');
const byShape = products.reduce((m, r) => ({ ...m, [r.shape]: (m[r.shape] || 0) + 1 }), {});
console.log('products', products.length, JSON.stringify(byShape));
console.log('templates', templates.length, 'areas', products.reduce((n, p) => n + p.areas.length, 0));
console.log('no template products', products.filter((p) => !p.templates.length && p.shape !== 'steps').map((p) => p.key).join(', '));
