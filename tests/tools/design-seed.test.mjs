// The seed of «اعمل تصميمك» (INSTRUCTIONS P2 item 6): the prototype's 110 templates, 8 occasions and 6 fonts in files under
// tools/design-seed/, and a script that runs twice without making a second copy of anything — and not inside a migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadSeed, seed } from '../../tools/design-seed/seed.mjs';
import { seedFiles as pageSeedFiles, seedSql } from '../../tools/design-seed/seed-sql.mjs';
import { configOf } from '../../supabase/functions/_shared/design-doc.js';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const seedFiles = loadSeed();

/** A store in memory: upsert by the row's own name, like the database does. */
function memoryStore() {
  const tables = {};
  const keys = (row, onConflict) => onConflict.split(',').map((c) => c.trim()).map((c) => String(row[c]));
  return {
    tables,
    async upsert(table, rows, onConflict) {
      const list = (tables[table] ??= []);
      for (const row of rows) {
        const want = keys(row, onConflict).join('|');
        const at = list.findIndex((r) => keys(r, onConflict).join('|') === want);
        if (at >= 0) list[at] = { ...list[at], ...row };
        else {
          // the database makes a row's own id and keeps it across runs; here it is made the same way, so the areas written
          // afterwards can be found by it — and a second run does not write a second row with a new id
          if (table === 'design_products' && row.id == null) row.id = 'dp-' + (list.length + 1);
          list.push({ ...row });
        }
      }
    },
    async update(table, patch, [col, op, value]) {
      for (const row of tables[table] ?? []) if (op === 'neq' ? String(row[col]) !== String(value) : String(row[col]) === String(value)) Object.assign(row, patch);
    },
    async select(table, cols, [col, , value]) {
      return (tables[table] ?? []).filter((r) => String(r[col]) === String(value)).map((r) => Object.fromEntries(cols.split(',').map((c) => [c.trim(), r[c.trim()]])));
    },
  };
}

// P3-fix1: the seed is built from the customer's page (page/products.js and page/range.js), not from src/data.js — so its numbers
// are the page's own: 203 templates, on 33 products (the calendar's months are the product's own sheet, drawn by the page, not
// templates — review of p3-fix1, point 2), and the mug's print area is the wrap the page draws (1230 × 540 at 6 units a
// millimetre = 205 × 90).
test('the page’s library is in the seed: 203 templates, 8 occasions, 6 fonts, and the mug’s own row', () => {
  // 203: the page's own 176, plus one copy of every canvas template for each of its three directions and of every hood template for
  // its back face — the faces are different papers, so each is drawn at its own size (his review of bdc1276a, design point 1) — and the
  // six the library keeps for a product twice as tall as it is wide, on no product yet. And 19 drawings of the storybook's and the
  // chocolate box's own pages, marked `page`: they are on the two products and never in the templates to pick from
  assert.equal(seedFiles.templates.filter((t) => !t.page).length, 203); assert.deepEqual([...new Set(seedFiles.templates.filter((t) => t.page).flatMap((t) => t.products))], ['book', 'choc']); assert.equal(seedFiles.templates.length, 222);
  assert.equal(seedFiles.occasions.length, 8);
  assert.equal(seedFiles.fonts.length, 6);
  const mug = seedFiles.products.find((p) => p.key === 'mug');
  assert.ok(mug, 'the mug is a row in the seed, not a line of code');
  assert.deepEqual(mug.areas.map((a) => [a.side, a.w, a.h]), [['wrap', 205, 90]], 'the page’s print size');
  assert.ok(seedFiles.templates.filter((t) => t.art).length > 80, 'the drawings came with them');
  for (const t of seedFiles.templates) {
    assert.match(t.id, /^[a-z0-9][a-z0-9-]{1,40}$/, t.id);
    assert.ok(t.ar && t.en, t.id + ' has both names');
    assert.ok(Array.isArray(t.occ), t.id + ' has its occasions');
    assert.ok(Array.isArray(t.elements), t.id + ' has its starting elements');
  }
  for (const f of seedFiles.fonts) assert.ok(f.family && f.file && f.weight >= 100, f.id);
  assert.equal(seedFiles.fonts.filter((f) => f.def).length, 1, 'one default font');
});

test('a template is under its own occasions — the team’s list, as the prototype’s page reads it — and only under ones that exist', () => {
  // every mug template once carried every occasion the product offers, with the page's «all» and «blank» chips among them: each chip showed
  // all of them, and the team could not save one of them again (design_template_save refuses an occasion that is not there)
  const real = new Set(seedFiles.occasions.map((o) => o.id)), by = new Map(seedFiles.templates.map((t) => [t.id, t]));
  for (const t of seedFiles.templates) for (const o of t.occ) assert.ok(real.has(o), t.id + ' · ' + o);
  assert.deepEqual(['mug-party', 'mug-coffee', 'white-weave', 'canvas-cv-arch-l', 'mug-full', 'mug-blank'].map((id) => by.get(id).occ), [['birthday'], ['love', 'work'], ['work', 'home'], ['love', 'photo'], [], []]);
  assert.deepEqual([by.get('tote-tt-bloom').ar, by.get('cap-cp-word').ar, by.get('white-weave').en], ['رايحة السوق', 'كابتن', 'Your name in kilim'], 'and its name in that list');
  for (const o of real) { const n = seedFiles.templates.filter((t) => t.occ.includes(o)).length; assert.ok(n > 0 && n < 80, o + ' ' + n); }
});

test('the seed runs twice and writes no second copy of anything', async () => {
  const store = memoryStore();
  const first = await seed(store, seedFiles, { storeProductId: 16 });
  const counts = Object.fromEntries(Object.keys(store.tables).map((t) => [t, store.tables[t].length]));
  const second = await seed(store, seedFiles, { storeProductId: 16 });
  assert.deepEqual(second, first, 'the same run, the same counts');
  assert.deepEqual(Object.fromEntries(Object.keys(store.tables).map((t) => [t, store.tables[t].length])), counts, 'and no row added');
  assert.deepEqual(counts, { design_occasions: 8, design_fonts: 6, design_templates: 222, design_products: 1, design_areas: 1, design_product_templates: seedFiles.templates.filter((t) => (t.products || []).includes('mug')).length });
  assert.equal(store.tables.design_fonts.filter((f) => f.is_default).length, 1, 'a second run does not meet the one-default index');
  const mug = store.tables.design_products[0];
  assert.equal(mug.product_id, 16);
  assert.equal(mug.shape, 'full');
});

test('without the store’s product id the library is seeded and the mug’s row waits for it', async () => {
  const store = memoryStore();
  const counts = await seed(store, seedFiles, {});
  assert.deepEqual([counts.templates, counts.occasions, counts.fonts, counts.products], [222, 8, 6, 0]);
  assert.equal(store.tables.design_products, undefined);
});

test('the seed is files, not a migration', () => {
  const files = readdirSync(new URL('../../tools/design-seed/', import.meta.url)).map(String);
  for (const f of ['templates.page.json', 'occasions.json', 'fonts.json', 'products.page.json', 'seed.mjs']) assert.ok(files.includes(f), f);
  assert.doesNotMatch(read('tools/design-seed/seed.mjs'), /insert into|create table/i, 'no SQL of its own');
  const migrations = readdirSync(new URL('../../supabase/migrations/', import.meta.url)).map(String);
  const editor = migrations.filter((m) => /^0331_/.test(m));
  assert.deepEqual(editor, ['0331_design_editor.sql']);
  assert.doesNotMatch(read('supabase/migrations/0331_design_editor.sql'), /mug-party|بلالين/, 'the templates are not in the migration');
});

// ---------------------------------------------------------------- P3: the six board-backed shapes, from rows alone
test('every product of the six shapes is in the seed with its own areas, tools and limits (P3)', () => {
  const six = ['pieces', 'engrave', 'options', 'pages', 'photo', 'album'];
  const rows = seedFiles.products.filter((p) => six.includes(p.shape));
  assert.deepEqual([...new Set(rows.map((p) => p.shape))].sort(), [...six].sort(), 'all six shapes have products');
  assert.ok(rows.length >= 17, 'the prototype’s own seventeen');
  for (const p of rows) {
    assert.ok(p.areas.length >= 1, p.key + ' has a print area');
    for (const a of p.areas) assert.ok(a.w > 0 && a.h > 0 && a.side, p.key + ' area ' + a.side);
    assert.ok(Array.isArray(p.tools) && p.tools.length >= 1, p.key + ' says which tabs the customer gets');
    assert.ok(p.photos >= 1 && p.letters >= 1, p.key + ' has its limits');
    assert.equal(p.active, false, 'a product waits, switched off, until the store has it');
  }
  // a piece each: four areas named piece by piece
  assert.deepEqual(seedFiles.products.find((p) => p.key === 'coast').areas.map((a) => a.side), ['1', '2', '3', '4']);
  // a page each, and the first page is the cover
  const cal = seedFiles.products.find((p) => p.key === 'cal');
  assert.equal(cal.areas.length, 13);
  // P3-fix1: the page names its own pages — the cover, then the months themselves
  assert.deepEqual([cal.areas[0].ar, cal.areas[1].ar], ['الغلاف', 'يناير']);
  // engraving is one ink and no photos
  const wood = seedFiles.products.find((p) => p.key === 'wood');
  assert.deepEqual([wood.print, wood.ink, wood.tools.includes('photo')], ['engrave', '#5A3416', false]);
  // the album waits for its photos before the pages open
  assert.equal(seedFiles.products.find((p) => p.key === 'album').gate, 20);
  // several variants at once, and the same design on every piece
  assert.equal(seedFiles.products.find((p) => p.key === 'tee').multi, true);
  assert.equal(seedFiles.products.find((p) => p.key === 'coast').copy, true);
});

test('two products seed as two rows, each with its own areas — and nothing in the code names a product (P3)', async () => {
  const store = memoryStore();
  const counts = await seed(store, seedFiles, { productIds: { coast: 7001, album: 7002 } });
  assert.deepEqual([counts.products, counts.areas], [2, 4 + 11]);
  const rows = store.tables.design_products;
  assert.deepEqual(rows.map((r) => [r.product_id, r.shape]), [[7001, 'pieces'], [7002, 'album']]);
  // P3-fix1: the gate (the least, from the page) and the photo maximum (the most, from the team's file) are two numbers
  assert.deepEqual(rows.map((r) => [r.gate, r.photos, r.copy]), [[null, 8, true], [20, 40, false]]);
  const areas = store.tables.design_areas;
  assert.equal(areas.filter((a) => a.design_product_id === rows[0].id).length, 4);
  assert.equal(areas.filter((a) => a.design_product_id === rows[1].id).length, 11);
  // the rule the whole phase turns on: no product name decides anything in the code
  const code = ['supabase/functions/design/index.ts', 'supabase/functions/_shared/design-doc.js',
    'design/js/editor.js', 'design/js/main.js', 'design/js/doc.js'].map(read).join('\n');
  for (const key of ['mug', 'coast', 'tee', 'wood', 'album', 'puz', 'cal']) {
    assert.doesNotMatch(code, new RegExp(`['"\`]${key}['"\`]`), `no if on «${key}» anywhere in the page or the function`);
  }
});

test('a product that asks questions is seeded with them: a page per question the row knows (words, choices or a photo)', async () => {
  const store = memoryStore(); await seed(store, seedFiles, { productIds: { book: 7003, cal: 7004 } });
  const [book, cal] = store.tables.design_products, of = (p) => store.tables.design_areas.filter((a) => a.design_product_id === p.id);
  assert.deepEqual(of(book).map((a) => [a.side, a.page_key, a.question.kind]), [['cover', 'cover', 'text'], ['city', 'city', 'text'], ['friend', 'friend', 'text'], ['gift', 'gift', 'text'], ['photo', 'photo', 'photo']]);
  for (const a of of(book)) { assert.match(a.page_key, /^[a-z][a-z0-9_]{0,19}$/); assert.ok(['text', 'choice', 'photo'].includes(a.question.kind)); } // the row's own checks (0335, 0349)
  assert.ok(of(cal).every((a) => a.page_key === null && a.question === null), 'a calendar’s month is a page, not a question');
});

// P3, «اختيارات المنتج»: the choices a product is made in are its own rows, taken from the page itself (P3-fix1)
test('P3: the products made in choices carry them as rows — the page\'s own colours, who it is for, sizes and printed sides', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  const withFields = products.filter((p) => p.fields.length);
  assert.deepEqual(withFields.map((p) => p.key).sort(), ['baby', 'brace', 'canvas', 'cap', 'cush', 'hood', 'neck', 'pack', 'tee', 'tote']);
  const tee = products.find((p) => p.key === 'tee');
  assert.deepEqual(tee.fields.map((f) => f.key), ['color', 'who', 'size', 'back']);
  assert.equal(tee.fields[0].choices.length, 6, 'six shirt colours, as the page draws them');
  assert.deepEqual(tee.fields[0].choices.map((c) => c.value), ['#FFFFFF', '#EADFC8', '#1C1B1A', '#1F2A44', '#005642', '#6E1526']);
  assert.deepEqual(tee.fields[1].choices.map((c) => c.value), ['m', 'w', 'k']);
  // the sizes follow «لمين؟», and the canvas' sizes follow its direction, each with its price
  assert.equal(tee.fields[2].by, 'who');
  assert.deepEqual(Object.keys(tee.fields[2].choicesBy), ['m', 'w', 'k']);
  const canvas = products.find((p) => p.key === 'canvas');
  assert.equal(canvas.fields[1].by, 'dir');
  assert.equal(canvas.fields[1].choicesBy.p.find((c) => c.value === 'b').price, 420);
  for (const p of withFields) for (const f of p.fields) {
    assert.ok(f.ar && f.en, p.key + ' ' + f.key + ' is named in both languages');
    for (const c of f.choices || []) assert.ok(c.ar && c.en, p.key + ' ' + f.key + ' names every choice in both languages');
  }
});


// P4, «أسئلة»: the two products without a board are questions, one per page, and a page appears when its answer is there
test('P4: the shape without a board is questions on rows — a page per question, in both languages, and the answer that opens it', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  const withSteps = products.filter((p) => p.steps.length);
  assert.deepEqual(withSteps.map((p) => p.key).sort(), ['book', 'choc']);
  for (const p of withSteps) {
    assert.equal(p.shape, 'steps');
    assert.equal(p.areas.length, p.steps.length, p.key + ': a page per question');
    assert.deepEqual(p.areas.map((a) => a.page), p.steps.map((s) => s.key), 'the pages are in the questions\' order, the cover first');
    for (const [i, st] of p.steps.entries()) {
      assert.ok(st.ar && st.en, p.key + ' ' + st.key + ' is named in both languages');
      assert.equal(typeof st.q.ar, 'string');
      assert.equal(typeof st.q.en, 'string');
      assert.ok(['text', 'choice', 'photo'].includes(st.q.kind), p.key + ' ' + st.key + ' has a known kind');
      assert.equal(typeof st.q.need, 'boolean');
      if (st.q.kind === 'choice') {
        assert.ok(st.q.choices.length >= 2, 'a choice offers its options');
        for (const c of st.q.choices) assert.ok(c.value && c.ar && c.en);
      }
      if (st.q.need) assert.ok(st.q.miss_ar && st.q.miss_en, p.key + ' ' + st.key + ' says what is missing');
      assert.deepEqual(p.areas[i].question, st.q, 'the page carries its own question');
    }
  }
  // and the page is told the shape asks questions, without a product name anywhere
  const cfg = configOf({ product: { id: 41 }, areas: [{ id: 'p1', name_ar: 'الغلاف', name_en: 'Cover', w_mm: 210, h_mm: 210, page_key: 'cover', question: { ar: 'مين بطل القصة؟', en: 'Who is the hero?', kind: 'text', need: true, max: 12 } }], templates: [], fonts: [], occasions: [], limits: {}, shape: { shape: 'steps', tools: [] } });
  assert.equal(cfg.shape.steps, true);
  assert.equal(cfg.areas[0].page, 'cover');
  assert.equal(cfg.areas[0].question.en, 'Who is the hero?');
});

// P3-fix1: the gate is the least a product needs and photos the most it takes — never one number out of one source, and never fewer
// photos than the picture slots the product opens on
test('P3-fix1: the photo maximum is never below the gate, and never below the picture slots the templates it opens on carry', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  const templates = JSON.parse(readFileSync(new URL('../../tools/design-seed/templates.page.json', import.meta.url), 'utf8'));
  const byId = new Map(templates.map((t) => [t.id, t]));
  for (const p of products) {
    if (p.shape === 'steps') continue;
    if (p.gate != null) assert.ok(p.photos >= p.gate, `${p.key}: photos ${p.photos} is not below the gate ${p.gate}`);
    for (const a of p.areas) {
      const t = a.first ? byId.get(`${p.key}-${a.first}`) || byId.get(a.first) : null;
      if (!t) continue;
      const slots = (t.elements || []).filter((e) => e.k === 'frame').length;
      assert.ok(p.photos >= slots, `${p.key} ${a.side}: photos ${p.photos} is not below its ${slots} picture slots`);
    }
  }
  // the two numbers the review names, from two sources
  const album = products.find((p) => p.key === 'album');
  assert.deepEqual([album.gate, album.photos], [20, 40]);
  assert.equal(products.find((p) => p.key === 'cal').photos, 26);
  assert.equal(products.find((p) => p.key === 'desk').photos, 26);
  assert.equal(products.find((p) => p.key === 'puz').photos, 1);
  // the memory game's page has twelve cards although the team's row says one
  assert.equal(products.find((p) => p.key === 'memo').photos, 12);
});

// P3-fix1: the numbers are the team's own, for every one of the 33 products — the size in millimetres, the dpi, the photos and the
// letters — read straight out of src/data.js, with one exception that is written down: the memory game.
test('P3-fix1: every product’s size, dpi, photos and letters are the team’s own numbers, and the memory game is the one exception', () => {
  // the team's numbers as the builder read them from src/data.js (limits.json), so the check runs without the prototype folder
  const team = new Map(JSON.parse(readFileSync(new URL('../../tools/design-seed/limits.json', import.meta.url), 'utf8')).map((x) => [x.key, x]));
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  assert.equal(products.length, 33);
  for (const p of products) {
    const t = team.get(p.key);
    assert.ok(t, p.key + ' is a product the team’s file knows');
    // the engraving products are the second exception, written here and in QUESTIONS.md: the team's row leaves the resolution empty
    // because the file was meant to be outlines, and the row now carries 600 for the black-and-white fallback a laser takes when a
    // font cannot give outlines (PLAN section 13)
    if (p.print === 'engrave' && !(t.dpi > 0)) assert.equal(p.dpi, 600, p.key + ' engraves at 600');
    else assert.equal(p.dpi, t.dpi, p.key + ' dpi');
    if (p.key === 'memo') {
      // the one exception, written here and in QUESTIONS.md: the team's row says one photo and one card's size (60×60), the page has
      // twelve cards on a board of its own (1120×840 at five units to the millimetre) — and that one card's size is kept on the row
      assert.deepEqual([t.photos, p.photos], [1, 12]);
      assert.deepEqual(p.card, { w: t.mm[0][0], h: t.mm[0][1] }, 'one card is the team’s size');
      assert.deepEqual([p.areas[0].w, p.areas[0].h], [224, 168], 'the board is the page’s own');
      continue;
    }
    // one card's size is the memory game's alone (the review's design point 4): the calendar, the desk and the album are made of
    // pages, and a card size on them was wrong
    assert.ok(p.card == null, p.key + ' carries no card size');
    // the box's pages are drawn square, and the team's file says 20 × 14 cm: it stays closed until the owner says which it is
    if (p.key === 'choc') { assert.deepEqual([p.active, p.areas[0].w, p.areas[0].h, ...t.mm[0]], [false, 200, 200, 200, 140]); continue; }
    if (t.mm.length && p.areas.length) assert.deepEqual([p.areas[0].w, p.areas[0].h], t.mm[0], p.key + ' size in millimetres');
    if (t.photos != null) assert.ok(p.photos >= t.photos, p.key + ' takes at least the team’s photos');
    if (t.letters != null) assert.ok(p.letters <= Math.max(t.letters, 60) || p.letters === t.letters, p.key + ' letters');
  }
});

// P3-fix1, point 15: every engraved product carries its own ink and its own sentence about it — not one wood colour for all of them —
// and the etched cups are made of templates and words only, with no colour to pick.
test('P3-fix1 (point 15): each engraved product has its own ink and its own ink note, and the cups are templates and words only', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  const engraved = products.filter((p) => p.print === 'engrave');
  assert.ok(engraved.length >= 4, 'the engraved products are in the seed');
  const inks = new Set();
  for (const p of engraved) {
    // the necklace is engraved in the metal the customer picks, so it has no single ink: it is the one engraver without a colour row
    if (p.ink == null) { assert.equal(p.key, 'neck', p.key + ' has an ink of its own'); continue; }
    assert.match(String(p.ink), /^#[0-9A-F]{6}$/i, p.key + ' has an ink of its own');
    inks.add(String(p.ink).toUpperCase());
    // the bracelet is the one engraver the page gives an ink and no sentence about it; its row is left as the page has it
    if (p.key !== 'brace') assert.ok(p.inkNote && p.inkNote.ar && p.inkNote.en, p.key + ' has its sentence about the ink in both languages');
    assert.ok(!p.tools.includes('bg'), p.key + ' is not painted: there is no background colour to pick');
  }
  // the wood's burnt brown is not the notepad's gold, nor the pen's sand, nor the glass's frosted white, nor the bracelet's black
  for (const hex of ['#5A3416', '#EBC674', '#F4DDA4', '#FBF4EC', '#37332B']) assert.ok(inks.has(hex), 'the seed carries ' + hex);
  assert.ok(inks.size >= 5, 'the engraved products do not all share one ink: ' + [...inks].join(' '));
  const glass = products.find((p) => p.key === 'glass');
  assert.deepEqual(glass.tools.slice().sort(), ['text', 'tpl'], 'the etched glass is templates and words only');
});

// P3-fix1, point 13: the calendar, the jigsaw, the memory game and the album open on their own templates with picture places in them,
// not on an empty board.
test('P3-fix1 (point 13): the calendar, the jigsaw, the memory game and the album all have templates with picture places', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  const templates = JSON.parse(readFileSync(new URL('../../tools/design-seed/templates.page.json', import.meta.url), 'utf8'));
  const mine = (key) => templates.filter((t) => (t.products || []).includes(key));
  for (const key of ['cal', 'desk', 'puz', 'memo', 'album']) {
    const list = mine(key);
    assert.ok(list.length > 0, key + ' has templates of its own');
    for (const t of list) assert.ok((t.elements || []).some((e) => e.k === 'frame'), key + ' ' + t.id + ' has a picture place');
    // every page opens on a template it owns, and that template has a picture place
    for (const a of products.find((p) => p.key === key).areas) {
      if (!a.first) continue;
      const t = list.find((x) => x.id === `${key}-${a.first}` || x.id === a.first);
      assert.ok(t, `${key} ${a.side}: its first template ${a.first} is in the seed`);
      assert.ok((t.elements || []).some((e) => e.k === 'frame'), `${key} ${a.side}: ${a.first} has a picture place`);
    }
  }
  // the memory game's page is twelve cards
  const memo = mine('memo')[0];
  assert.equal((memo.elements || []).filter((e) => e.k === 'frame').length, 12, 'the memory game has twelve cards');
});

// P3-fix1, point 22: every product with more than one area names each area in both languages, and the English name holds no Arabic
// letter. A product with a single area has no name in the page at all, so it has none here either.
test('P3-fix1 (point 22): every face of a multi-area product has an Arabic and an English name, and the English has no Arabic in it', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  const arabic = /[\u0600-\u06FF]/;
  for (const p of products) {
    if (p.areas.length <= 1) {
      for (const a of p.areas) assert.ok(!a.en || !arabic.test(a.en), p.key + ': a single area carries no Arabic English name');
      continue;
    }
    for (const a of p.areas) {
      assert.ok(a.ar && a.ar.trim(), `${p.key} ${a.side}: has an Arabic name`);
      assert.ok(a.en && a.en.trim(), `${p.key} ${a.side}: has an English name`);
      assert.ok(!arabic.test(a.en), `${p.key} ${a.side}: its English name «${a.en}» holds no Arabic letters`);
    }
  }
  // the names the review gave by hand, from the page's own areas
  const areas = (k) => Object.fromEntries(products.find((p) => p.key === k).areas.map((a) => [a.side, [a.ar, a.en]]));
  assert.deepEqual(areas('card'), { front: ['الوش', 'Front'], right: ['جوه يمين', 'Inside right'], left: ['جوه شمال', 'Inside left'], back: ['الضهر', 'Back'] });
  assert.deepEqual(areas('coast')['1'], ['كوستر 1', 'Coaster 1']);
  assert.deepEqual(areas('glass')['1'], ['كوباية 1', 'Glass 1']);
  assert.deepEqual(areas('box'), { lid: ['برّه', 'Outside'], in: ['جوه', 'Inside'] });
  assert.deepEqual(areas('album')['1'], ['صفحة 1', 'Page 1']);
  assert.deepEqual(areas('cal')['1'], ['يناير', 'January']);
  assert.deepEqual(areas('tee'), { front: ['الصدر', 'Front'], back: ['الضهر', 'Back'] });
});

// review of p3-fix1, point 2: the calendar's month is NOT a template — the page draws it on the product's own sheet, and every page
// opens on the product's first template.
test('review point 2: no month template, and every calendar page opens on the product\'s first template', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  const templates = JSON.parse(readFileSync(new URL('../../tools/design-seed/templates.page.json', import.meta.url), 'utf8'));
  const ids = new Set(templates.map((t) => t.id));
  // the layout names the place the month is printed in, not the product: «under» the picture or «beside» it (the code must not name
  // a product, P3 rule)
  for (const [key, layout] of [['cal', 'under'], ['desk', 'beside']]) {
    const p = products.find((x) => x.key === key);
    assert.equal(p.layout, layout, key + ' carries its own page layout');
    assert.ok(!templates.some((t) => new RegExp('^' + key + '-m\\d+$').test(t.id)), key + ' has no month template');
    const first = p.areas[0].first;
    assert.ok(ids.has(first), key + ': its first template is in the seed');
    for (const a of p.areas) {
      assert.equal(a.first, first, `${key} ${a.side}: opens on the product's first template`);
      assert.ok(Number(a.page) >= 0, `${key} ${a.side}: says which month it is`);
    }
  }
});

// P3-fix2 (review of p3-fix1, point 1): every product's own choices go into the server's cleanDoc and come out unchanged — the size
// that follows «لمين؟» (choicesBy) and the ticks (check) included. They used to be thrown away, so a saved t-shirt lost its size and
// its «الضهر كمان».
test('P3-fix2 (point 1): every product\'s choices survive cleanDoc — choicesBy after its own value, and a tick as «1»', async () => {
  const { cleanDoc } = await import('../../supabase/functions/_shared/design-doc.js');
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  let checked = 0;
  for (const p of products) {
    const fields = (p.fields || []).filter((f) => f && f.key);
    if (!fields.length) continue;
    // the choices this product really starts on, and one value for each row it offers
    const opts = { ...(p.opts || {}) };
    for (const f of fields) {
      if (f.choices && f.choices.length) { opts[f.key] = String(f.choices[0].value); continue; }
      if (f.choicesBy && f.by) {
        const by = String(opts[f.by] ?? Object.keys(f.choicesBy)[0]);
        const list = f.choicesBy[by] || [];
        if (list.length) opts[f.key] = String(list[list.length - 1].value);
        continue;
      }
      if (f.check) opts[f.key] = '1';
    }
    const area = p.areas[0];
    const doc = { v: 3, active: 'v1', variants: [{ id: 'v1', order: [String(area.side)], opts, areas: [{ id: String(area.side), bg: '#FFFFFF', objs: [] }] }] };
    const ctx = {
      areas: p.areas.map((a) => ({ id: String(a.side), w: a.w, h: a.h })),
      fields, pages: [], fonts: [], templates: [], photos: {},
    };
    const clean = cleanDoc(doc, ctx);
    assert.ok(clean, p.key + ': the document is accepted');
    const back = clean.variants[0].opts || {};
    for (const [k, v] of Object.entries(opts)) {
      if (v === '' || v === false) continue;
      assert.equal(back[k], String(v), `${p.key}: the choice «${k}» comes back as it went in`);
      checked += 1;
    }
  }
  assert.ok(checked > 10, 'the products that are made in choices were checked: ' + checked + ' choices');
});

// review of p3-fix1, point 11: several variants of one design are the team's own list — the t-shirt and the hoodie, the two
// products the team's file marks `multi` — and not every product that has a colour
test('multi: the t-shirt and the hoodie only, whatever other products have choices', () => {
  const products = JSON.parse(read('tools/design-seed/products.page.json'));
  assert.deepEqual(products.filter((p) => p.multi).map((p) => p.key), ['tee', 'hood']);
  // the choices themselves are still every product's own rows
  assert.ok(products.find((p) => p.key === 'cush').fields.length > 0);
  assert.ok(products.find((p) => p.key === 'neck').fields.length > 0);
});

// review of 09f046c2 (second), point 4: the memory game is designed on the board its twelve cards are laid out on, and the size of one
// card is kept on its own row for the print file
test('review point 4: the memory game\'s board is the whole board, and one card\'s size is kept apart', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.page.json', import.meta.url), 'utf8'));
  const memo = products.find((p) => p.key === 'memo');
  // 1120 × 840 in the page's own units, five units to the millimetre
  assert.deepEqual([memo.areas[0].w, memo.areas[0].h], [224, 168]);
  assert.deepEqual(memo.card, { w: 60, h: 60 });
  const templates = JSON.parse(readFileSync(new URL('../../tools/design-seed/templates.page.json', import.meta.url), 'utf8'));
  const tpl = templates.find((t) => t.id === 'memo-photo');
  const frames = tpl.elements.filter((e) => e.k === 'frame');
  assert.equal(frames.length, 12, 'twelve cards');
  // every card is inside the board, none past either side
  for (const f of frames) {
    assert.ok(f.x - f.w / 2 >= -1 && f.x + f.w / 2 <= memo.areas[0].w + 1, 'card inside the board');
    assert.ok(f.y - f.h / 2 >= -1 && f.y + f.h / 2 <= memo.areas[0].h + 1, 'card inside the board');
  }
});

// the local store's own seed (his review of bdc1276a, the design group's point 4): it read `templates.json` and `products.json`, the
// pair that was deleted, so the store could not be seeded at all. It reads the page's files now, and the SQL it writes is the seed.
test('seed-sql: the store is seeded from the page’s own files, in one transaction that can run twice', () => {
  const files = pageSeedFiles();
  assert.equal(files.products.length, 33, 'every product the page has');
  assert.ok(files.templates.length > 100, 'and its templates');
  const sql = seedSql(9001, files, { openProduct: true });
  const lines = sql.trim().split('\n');
  assert.equal(lines[0], 'begin;');
  assert.equal(lines[lines.length - 1], 'commit;');
  assert.match(sql, /insert into design_products \(product_id, shape, active\) values \(9001, 'full', true\)/);
  assert.match(sql, /insert into design_areas/);
  assert.match(sql, /on conflict \(design_product_id, side\) do update/, 'a second run changes nothing');
  assert.match(sql, /insert into design_templates/, 'and the templates come with it');
});

test('how a product looks comes from its row: sewn, engraved or printed, the mug that hides its design, the cups, what it stands on and its own sentence', async () => {
  const store = memoryStore(), ids = Object.fromEntries(seedFiles.products.map((p, i) => [p.key, 7100 + i]));
  const counts = await seed(store, seedFiles, { productIds: ids });
  assert.equal(counts.products, 33);
  const by = (key) => store.tables.design_products.find((r) => r.product_id === ids[key]), all = (f) => Object.keys(ids).filter((k) => f(by(k))).sort();
  assert.deepEqual(all((r) => r.print === 'embroider'), ['cush', 'pack'], 'the two the page sews');
  assert.ok(all((r) => r.print === 'embroider').every((k) => by(k).threads.length >= 6 && by(k).file === 'spec'), 'in threads he picks, with a sheet for the one who sews');
  assert.deepEqual(all((r) => r.print === 'engrave'), ['brace', 'glass', 'nb', 'neck', 'pen', 'wood']);
  assert.deepEqual(Object.fromEntries(all((r) => r.draw).map((k) => [k, by(k).draw])), { glass: 'cup', mug: 'magic' }, 'the black mug, and the glasses');
  assert.deepEqual(all((r) => r.scene === 'green'), ['coast']);
  assert.deepEqual(all((r) => r.scene === 'gold'), ['cap', 'hood', 'mug', 'tee', 'tote', 'white']);
  // the end of the print is drawn on the products whose picture says nothing of it
  assert.deepEqual(all((r) => r.frame), ['apron', 'baby', 'cap', 'cush', 'glass', 'hood', 'nb', 'pen', 'tee', 'tote', 'wood']);
  for (const k of Object.keys(ids)) assert.ok(by(k).note?.ar && by(k).note?.en && !/[\u0600-\u06FF]/.test(by(k).note.en), k + ' says its own sentence before the last step, in both languages');
});

test('every face opens on a template of its own product — never on an empty sheet where the page has one', async () => {
  const have = new Map(seedFiles.templates.map((t) => [t.id, t]));
  for (const p of seedFiles.products) for (const a of p.areas) {
    if (a.question) { assert.ok(!a.first, `${p.key} ${a.side}: a question is answered, not drawn`); continue; }
    const t = have.get(a.first) || have.get(`${p.key}-${a.first}`);
    assert.ok(t, `${p.key} ${a.side} begins with a template: ${a.first}`);
    assert.ok((t.products || []).includes(p.key), `${p.key} ${a.side}: ${t.id} is one of its own`);
  }
  // the page opens a set of coasters on one design; a card's four faces and a box's two are different sheets, each with its own
  assert.deepEqual(seedFiles.products.find((p) => p.key === 'coast').areas.map((a) => a.first), Array(4).fill('coast-c-band'));
  for (const key of ['card', 'box']) { const l = seedFiles.products.find((p) => p.key === key).areas.map((a) => a.first); assert.ok(new Set(l).size > 1, key + ': ' + l.join(' ')); }
});
