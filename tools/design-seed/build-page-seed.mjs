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
// The two products without a board ask questions instead of opening a board: their words, their pages and their drawings are the page's own
// (page/book.js and page/choc.js, `FORMS.book`/`FORMS.choc`, and the sizes of page/book.css), written here as rows (design/js/story.js reads
// them), so the page draws them like any other row and names no product. Sizes are in hundredths of the page's width.
const formWin = Object.assign({ PICS: { leaf: () => '' } }, { ART: win.ART });
new Function('window', readFileSync(join(PAGE, 'book.js'), 'utf8').replace('window.FORMS = {', 'window.BOOK = PIC; window.FORMS = {'))(formWin);
new Function('window', 'FORMS', readFileSync(join(PAGE, 'choc.js'), 'utf8').replace('FORMS.choc = {', 'window.CHOC = PIC; window.LOOK = LOOK; FORMS.choc = {'))(formWin, formWin.FORMS);
const GEO = (() => { const w = {}; new Function('window', readFileSync(join(PAGE, 'geo.js'), 'utf8'))(w); return w.GEO; })();
if (!formWin.BOOK || !formWin.CHOC || !GEO) throw new Error('the pages of the book and of the box were not found');
// a drawing is kept without its own <svg>, and a drawing inside it stays inside a group: render.js takes an outer <svg> off
const drawing = (s) => `<g>${s.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`;
const LOOKS = Object.entries(formWin.LOOK);
const PAGEART = [
  ...['m', 'f'].flatMap((g) => [[`book-cover-${g}`, formWin.BOOK.cover({ g })], [`book-friend-${g}`, formWin.BOOK.friend({ g })]]),
  ['book-city', formWin.BOOK.city({})], ['book-gift', formWin.BOOK.gift()], ['book-photo', formWin.BOOK.photo()],
  // the label that lies over the lid carries the name: it is drawn on the sheet too, so the file and the review read as the box does
  ...LOOKS.flatMap(([k]) => [[`choc-lid-${k}`, formWin.CHOC.lid({ k }), '<g><path d="M39 291H602V349H39Z" fill="#E3B04E"/><rect x="133" y="234" width="374" height="170" rx="85" fill="#F3EBDC"/><rect x="144" y="245" width="352" height="148" rx="74" fill="none" stroke="#E3B04E" stroke-width="3"/></g>'],
    [`choc-card-${k}`, formWin.CHOC.card({ k })],
    [`choc-snap-${k}`, formWin.CHOC.snap({ k }), '<g><rect x="133.12" y="94.72" width="373.76" height="373.76" rx="14" fill="none" stroke="#FFFDF9" stroke-width="10.24"/></g>']]),
].map(([id, art, over]) => ({ id, art: drawing(art), over: over ?? null }));
/** How a page looks on the product: its pictures (design/img/steps), and where the page is on them, in parts of the picture. */
const leafOf = (n, [x, y, w], more = {}) => { const g = GEO[n], p = (v) => Math.round(v * 1e5) / 1e5; const { flip, over = [], tile, wall, matt } = more;
  return { pic: n, w: g.w, h: g.h, x: p((x + g.ox) / g.w), y: p((y + g.oy) / g.h), bw: p(w / g.w), ...(flip ? { flip } : {}), ...(over.length ? { over: over.map((v) => ({ pic: v, x: p((g.ox - GEO[v].ox) / g.w), y: p((g.oy - GEO[v].oy) / g.h), w: p(GEO[v].w / g.w), h: p(GEO[v].h / g.h) })) } : {}), ...(tile ? { tile: { pic: tile, x: p(-GEO[tile].ox / 6.4), y: p(-GEO[tile].oy / 6.4), w: p(GEO[tile].w / 6.4), h: p(GEO[tile].h / 6.4), cw: 100 / 6.4, ch: 108 / 6.4 } } : {}), ...(wall ? { wall } : {}), ...(matt ? { matt } : {}) }; };
const COVER = leafOf('book-cover', [80, 80, 640], { flip: true }), INNER = leafOf('book-page', [61, 80, 640], { flip: true });
const CREAM = '#FFF7EF', GOLD = '#E6BA65', INKS = '#2E2A1B', GREEN = '#005642', t2 = (ar, en) => ({ ar, en });
const FROM = (ar, en) => ({ key: 'from', kind: 'text', max: 20, px: 32, ar: 'من مين؟', en: 'From', hint: t2(ar, en), ph: t2('من مين', 'From') });
const STEPS = {
  book: [
    { key: 'cover', ar: 'الغلاف', en: 'Cover', q: { ar: 'مين بطل القصة؟', en: 'Who is the hero?', kind: 'text', need: true, max: 12, px: 96, miss_ar: 'اكتب اسم الطفل الأول', miss_en: 'Write the child’s name first',
      label: t2('اسم الطفل', 'Child’s name'), hint: t2('زي: سارة', 'e.g. Sara'), ph: t2('اسم الطفل', 'Name'), called: t2('قصة {cover}', '{cover}’s story'),
      more: [{ key: 'who', kind: 'choice', ar: 'ولد ولا بنت؟', en: 'Boy or girl?', choices: [{ value: 'm', ar: 'ولد', en: 'Boy' }, { value: 'f', ar: 'بنت', en: 'Girl' }] }],
      page: { art: 'book-cover-{who}', mark: GOLD, line: true, leaf: COVER, words: [{ box: [5, 6, 90, 42], gap: 1.4, parts: [{ t: '{cover}', key: 'cover', z: 15, lead: 1.15, f: 'lalezar', c: GOLD, small: 0.72 }, { t: t2('ومفتاح القمر', 'and the key to the moon'), z: 7, lead: 1.4, f: 'cairo', c: CREAM }] }] } } },
    { key: 'city', ar: 'أول الحكاية', en: 'The story begins', q: { ar: 'ساكن فين؟', en: 'Where do they live?', kind: 'text', need: true, max: 16, px: 35, miss_ar: 'اكتب المدينة الأول', miss_en: 'Write the city first',
      title: t2('{who=m:ساكن فين؟,f:ساكنة فين؟}', 'Where do they live?'), label: t2('المدينة', 'City'), hint: t2('زي: المنصورة', 'e.g. Cairo'), ph: t2('المدينة', 'City'),
      page: { art: 'book-city', mark: GOLD, line: true, leaf: INNER, words: [{ box: [8, 7, 84, 47], parts: [{ t: t2('في ليلة هادية، {cover} {who=m:لقى,f:لقت} مفتاح بيلمع تحت المخدة.', 'One quiet night, {cover} found a shining key under the pillow.'), key: 'city', z: 5.4, lead: 1.7, f: 'cairo', c: CREAM, hi: GOLD }] },
        { box: [28, 57, 44, 11.5], at: 'mid', parts: [{ t: '{city}', key: 'city', z: 6, lead: 1.2, f: 'cairo', c: '#FFFFFF' }] }] } } },
    { key: 'friend', ar: 'الطلوع للقمر', en: 'Up to the moon', q: { ar: 'مين أعز أصحابه؟', en: 'Who is their best friend?', kind: 'text', need: true, max: 12, px: 35, miss_ar: 'اكتب اسم الصاحب الأول', miss_en: 'Write the friend’s name first',
      title: t2('مين أعز أصحاب {cover|البطل}؟', 'Who is {cover|the hero}’s best friend?'), label: t2('اسم الصاحب', 'Friend’s name'), hint: t2('زي: يوسف', 'e.g. Omar'), ph: t2('اسم الصاحب', 'A friend'),
      page: { art: 'book-friend-{who}', mark: GOLD, line: true, leaf: INNER, words: [{ box: [8, 7, 84, 42], parts: [{ t: t2('{cover} و{friend} طلعوا السلم لحد السما.', '{cover} and {friend} climbed the ladder, all the way up to the sky.'), key: 'friend', z: 5.4, lead: 1.7, f: 'cairo', c: CREAM, hi: GOLD }] }] } } },
    { key: 'gift', ar: 'الإهداء', en: 'Dedication', q: { ar: 'إهداء منك', en: 'A few words from you', kind: 'text', need: false, max: 60, px: 45, label: t2('كلام الإهداء', 'Your words'), hint: t2('زي: خليك دايمًا بتحلم', 'e.g. Keep dreaming'), ph: t2('كلام الإهداء هنا', 'Your words here'), more: [FROM('زي: بابا وماما', 'e.g. Mum and Dad')],
      page: { art: 'book-gift', mark: '#8F887B', line: true, leaf: INNER, words: [{ box: [14, 32, 72, 54], at: 'mid', gap: 4, parts: [{ t: '{gift}', key: 'gift', z: 7, lead: 1.7, f: 'aref-ruqaa', c: INKS }, { t: '{from}', key: 'from', z: 5, lead: 1.6, f: 'cairo', c: GREEN }] }] } } },
    { key: 'photo', ar: 'صورة البطل', en: 'The hero', q: { ar: 'صورة البطل', en: 'The hero’s photo', kind: 'photo', need: false, title: t2('{who=m:صورة البطل,f:صورة البطلة}', 'The hero’s photo'), note: t2('لو حابب. من غيرها الكتاب بيتطبع من غير صفحة الصورة', 'Optional. Without it the book has no photo page'),
      page: { art: 'book-photo', mark: GOLD, line: true, leaf: INNER, face: { key: 'photo', sh: 'circle', x: 22.8, y: 13.1, w: 54.4, h: 54.4 }, words: [{ box: [4, 71, 92, 22], at: 'end', parts: [{ t: t2('{who=m:بطل,f:بطلة} الحكاية: {cover}', 'The hero of this story: {cover}'), key: 'cover', z: 6.4, lead: 1.7, f: 'cairo', c: CREAM, hi: GOLD }] }] } } },
  ],
  choc: [
    { key: 'lid', ar: 'العلبة وهي مقفولة', en: 'The closed box', q: { ar: 'أنهي شكل للعلبة؟', en: 'Which look for the box?', kind: 'choice', need: true, miss_ar: 'اختار شكل العلبة الأول', miss_en: 'Pick the box’s look first',
      choices: LOOKS.map(([value, x]) => ({ value, ar: x.n[0], en: x.n[1], look: { tpl: `choc-lid-${value}`, box: [48, 48, 544, 544] } })),
      page: { art: 'choc-lid-{lid}', over: true, mark: '#8F887B', leaf: leafOf('choc-lid', [0, 0, 640], { over: ['choc-over'] }), words: [{ box: [22, 38, 56, 24], at: 'mid', parts: [{ t: '{open}', key: 'open', z: 12.5, per: 82, one: true, lead: 1.2, f: 'lalezar', c: GREEN, small: 0.72 }] }] } } },
    { key: 'open', ar: 'العلبة من جوه', en: 'Inside the box', q: { ar: 'العلبة باسم مين؟', en: 'Whose name is on it?', kind: 'text', need: true, max: 10, px: 80, miss_ar: 'اكتب الاسم الأول', miss_en: 'Write the name first',
      label: t2('الاسم (كل حرف على قطعة)', 'Name (a letter on each piece)'), hint: t2('زي: منى', 'e.g. Mona'), ph: t2('الاسم', 'Name'), called: { ar: `باسم {open} · {lid=${LOOKS.map(([k, x]) => `${k}:${x.n[0]}`)}}`, en: `For {open} · {lid=${LOOKS.map(([k, x]) => `${k}:${x.n[1]}`)}}` },
      page: { bg: `{lid=${LOOKS.map(([k, x]) => `${k}:${x.bg}`)}}`, mark: '#8F887B', leaf: leafOf('choc-a', [0, 0, 640], { tile: 'choc-m', wall: true, matt: true }), cells: { key: 'open', cols: 5, x: 18.125, y: 22.344, dx: 15.9375, dy: 18.4375, z: 9.4, f: 'cairo', c: '#F3E2C0', ph: t2('اسم', 'NAME') } } } },
    { key: 'card', ar: 'الكارت', en: 'The card', q: { ar: 'كلمة على الكارت', en: 'A few words on the card', kind: 'text', need: false, max: 60, px: 47, label: t2('كلامك', 'Your words'), hint: t2('زي: كل سنة وانتي طيبة', 'e.g. Happy birthday'), ph: t2('كلامك هنا', 'Your words here'), more: [FROM('زي: كريم', 'e.g. Karim')],
      page: { art: 'choc-card-{lid}', mark: '#8F887B', leaf: leafOf('choc-card', [0, 0, 640]), words: [{ box: [16, 28, 68, 45], at: 'mid', gap: 2.6, parts: [{ t: '{card}', key: 'card', z: 7.4, lead: 1.6, f: 'aref-ruqaa', c: GREEN }, { t: '{from}', key: 'from', z: 5, lead: 1.5, f: 'cairo', c: GREEN }] }] } } },
    { key: 'snap', ar: 'جوه الغطا', en: 'Inside the lid', q: { ar: 'صورة تفاجئه', en: 'A photo to surprise them', kind: 'photo', need: false, title: t2('صورة تفاجئ {open|صاحب العلبة}', 'A photo to surprise {open|them}'), note: t2('لو حابب. بتتطبع جوه غطا العلبة', 'Optional. Printed inside the lid'),
      page: { art: 'choc-snap-{lid}', over: true, mark: '#8F887B', leaf: leafOf('choc-in', [0, 0, 640]), face: { key: 'snap', sh: 'rect', x: 20, y: 14, w: 60, h: 60 }, words: [{ box: [12, 75, 76, 12], at: 'end', parts: [{ t: t2('مخصوص لـ {open}', 'Made for {open}'), key: 'open', z: 6.2, lead: 1.7, f: 'cairo', c: CREAM, hi: '#FFE2A0' }] }] } } },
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
    // their pages are drawn square (the chocolate box is 20 × 20 cm: the owner, 28 December; the 20 × 14 in limits.json is the prototype's old figure)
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
      areas: steps.map((st, i) => ({ side: st.key, ar: st.ar, en: st.en, w: one.w, h: one.w, clip: 'rect', first: null, opt: null, optValue: null, kind: null, page: st.key, question: st.q, position: i })),
      templates: PAGEART.filter((t) => t.id.startsWith(key + '-')).map((t) => t.id),
    });
    // the pages' own drawings: the product's, and never a template to pick from (`page`)
    for (const t of PAGEART.filter((x) => x.id.startsWith(key + '-'))) templates.push({ id: t.id, ar: p.ar, en: p.en, occ: [], products: [key], size: { w: 640, h: 640 }, w: one.w, h: one.w, bg: null, art: t.art, over: t.over, elements: [], page: true });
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
    // a face with none of its own opens on the product's first template, whichever face it is: the four coasters of a set, the canvas'
    // three directions
    const own = a.first || p.first || null;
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
    print: p.ink ? 'engrave' : p.stitch ? 'embroider' : 'print', // what makes it: a name that is sewn is threads on the page, and its file is «اسم وخط»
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
    draw: key === 'glass' ? 'cup' : key === 'mug' ? 'magic' : null, // and of the two mugs one is the magic one: black until it is warm
    // where the month is printed on the sheet: under the picture, or beside it. The value names the place, not the product — the code
    // that draws the sheet must not name a product (P3 rule), so the two are «under» and «beside»
    look: p.look || null, layout: key === 'desk' ? 'beside' : key === 'cal' ? 'under' : null, lock: !!p.lock, stitch: !!p.stitch, auto: !!p.auto, frame: !!p.frame, scene: p.scene || null,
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
