// Builds products.json — the design side of every product in the closed prototype's own table (its `src/data.js`), so the customer's
// page opens a product from rows and nothing else. Data only, like build-seed.mjs: the prototype's code never runs here.
//   node tools/design-seed/build-products.mjs <prototype folder>
// What each row says (migration 0904): how the product is designed, which tabs the customer gets, one engraving ink, the same design
// on every piece, several variants at once, how many photos before the pages open, and the limits the page shows. None of it names a
// product: the prototype's own `shape` is the only thing that decides, and a new product is a new row.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const proto = process.argv[2] || join(HERE, '../../prototype');
const win = {};
new Function('window', readFileSync(join(proto, 'src/data.js'), 'utf8'))(win);
const { products } = win.DASIGN;

// the prototype's own names for the nine shapes → the names the database knows (0310)
const SHAPE = { full: 'full', many: 'pieces', engrave: 'engrave', options: 'options', name: 'name', form: 'steps', pages: 'pages', photo: 'photo', album: 'album' };
// engraving is one burnt colour on every engraving, whatever the product: a rule of the print method, not of a product
/** The choices the product is made in (PLAN section 3, «اختيارات المنتج»): colour, cut, size. They are the product's own rows, so a
 *  new product in these shapes is data too — the page reads them and never a product's name. A product without them gets none. */
const COLOURS = [
  { value: '#FFFFFF', ar: 'أبيض', en: 'White' },
  { value: '#1E1E20', ar: 'أسود', en: 'Black' },
  { value: '#0B5A46', ar: 'أخضر', en: 'Green' },
  { value: '#B8332A', ar: 'أحمر', en: 'Red' },
];
const CUTS = [{ value: 'w', ar: 'حريمي', en: 'Women' }, { value: 'm', ar: 'رجالي', en: 'Men' }];
const SIZES = [{ value: 'S', ar: 'S', en: 'S' }, { value: 'M', ar: 'M', en: 'M' }, { value: 'L', ar: 'L', en: 'L' }, { value: 'XL', ar: 'XL', en: 'XL' }];
function fieldsOf(p) {
  if (!p.multi) return [];
  return [
    { key: 'color', ar: 'اللون', en: 'Colour', choices: COLOURS },
    { key: 'cut', ar: 'القَصّة', en: 'Cut', choices: CUTS },
    { key: 'size', ar: 'المقاس', en: 'Size', choices: SIZES },
  ];
}

/** The questions of the shape without a board (P4): one per page, in the prototype's own words (page/book.js, page/choc.js), and
 *  the page appears when its answer is there. Data rows, so a third product with questions is rows too. */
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

const BURN = '#5A3416';
// the album opens its pages once the customer has twenty photos (the prototype's own number, `gate: 20` in its product page)
const ALBUM_GATE = 20;

// A product that is several pieces of one print area («طقم 4 كوسترات») is four areas of the same size, named piece by piece — the
// prototype draws them the same way — so every piece is its own sheet with its own design, and «طبّق على الكل» copies between them.
const areasOf = (p, steps = []) => {
  // أسئلة (P4): صفحة لكل سؤال، بترتيب الأسئلة، وأول صفحة هي الغلاف
  if (steps.length) {
    const one = (p.sides || [])[0] || { w: 210, h: 210 };
    return steps.map((st, i) => ({ side: st.key, ar: st.ar, en: st.en, w: one.w, h: one.h, clip: 'rect', first: null, page: st.key, question: st.q, position: i }));
  }
  // a side with no size of its own (the hood's back, which opens with the choice) is not a print area yet: P6 gives it its size and
  // the choice that opens it (design_areas.opt / opt_value)
  const sides = (p.sides || []).filter((s) => Number(s.w) > 0 && Number(s.h) > 0)
    .map((s, i) => ({ side: s.id || `a${i + 1}`, ar: s.ar || '', en: s.en || s.ar || '', w: s.w, h: s.h, clip: s.clip || 'rect', first: s.first || null }));
  const n = Number(p.pieces) || 1;
  if (n > 1 && sides.length === 1) {
    const one = sides[0];
    return Array.from({ length: n }, (_, i) => ({ ...one, side: String(i + 1), ar: `قطعة ${i + 1}`, en: `Piece ${i + 1}` }));
  }
  // pages (the calendar, the album): the same print area as many times as the product has pages, and the first one is the cover
  const pages = Number(p.pages) || 0;
  if (pages > 1 && sides.length === 1) {
    const one = sides[0];
    return Array.from({ length: pages }, (_, i) => ({ ...one, side: String(i), ar: i ? `صفحة ${i}` : 'الغلاف', en: i ? `Page ${i}` : 'Cover' }));
  }
  return sides;
};

const rows = products.map((p) => {
  const shape = SHAPE[p.shape] || 'full';
  const tools = Object.entries(p.tools || {}).filter(([, on]) => on).map(([k]) => k);
  return {
    key: p.id, ar: p.name, en: p.en || p.name, shape,
    // a product is switched on when the store has it and its maker and size are known (PLAN question 1): the row waits, switched off
    active: false,
    print: shape === 'engrave' ? 'engrave' : 'print',
    ink: shape === 'engrave' ? BURN : null,
    tools,
    // several pieces of one size: the same design can go on all of them
    copy: Number(p.pieces) > 1 && (p.sides || []).length === 1,
    multi: !!p.multi,
    gate: shape === 'album' ? ALBUM_GATE : null,
    pages: Number(p.pages) > 1 ? Number(p.pages) : null,
    photos: Number(p.photos) || 8,
    letters: Number(p.letters) || 60,
    safe: Number(p.safe) || 3,
    dpi: Number.isFinite(Number(p.dpi)) ? Number(p.dpi) : null,
    fields: fieldsOf(p),
    steps: STEPS[p.id] || [],
    areas: areasOf(p, STEPS[p.id] || []),
  };
});

writeFileSync(join(HERE, 'products.json'), JSON.stringify(rows, null, 1) + '\n');
const byShape = rows.reduce((m, r) => ({ ...m, [r.shape]: (m[r.shape] || 0) + 1 }), {});
console.log('products', rows.length, JSON.stringify(byShape));
console.log('areas', rows.reduce((n, r) => n + r.areas.length, 0), 'with several areas', rows.filter((r) => r.areas.length > 1).map((r) => r.key).join(', '));
