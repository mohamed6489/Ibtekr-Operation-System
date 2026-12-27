// The seed of «اعمل تصميمك» (INSTRUCTIONS P2 item 6): the prototype's 110 templates, 8 occasions and 6 fonts in files under
// tools/design-seed/, and a script that runs twice without making a second copy of anything — and not inside a migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadSeed, seed } from '../../tools/design-seed/seed.mjs';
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

test('the prototype’s library is in the seed: 110 templates, 8 occasions, 6 fonts, and the mug’s own row', () => {
  assert.equal(seedFiles.templates.length, 110);
  assert.equal(seedFiles.occasions.length, 8);
  assert.equal(seedFiles.fonts.length, 6);
  const mug = seedFiles.products.find((p) => p.key === 'mug');
  assert.ok(mug, 'the mug is a row in the seed, not a line of code');
  assert.deepEqual(mug.areas.map((a) => [a.side, a.w, a.h]), [['front', 205, 90]], 'the prototype’s print size');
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

test('the seed runs twice and writes no second copy of anything', async () => {
  const store = memoryStore();
  const first = await seed(store, seedFiles, { storeProductId: 16 });
  const counts = Object.fromEntries(Object.keys(store.tables).map((t) => [t, store.tables[t].length]));
  const second = await seed(store, seedFiles, { storeProductId: 16 });
  assert.deepEqual(second, first, 'the same run, the same counts');
  assert.deepEqual(Object.fromEntries(Object.keys(store.tables).map((t) => [t, store.tables[t].length])), counts, 'and no row added');
  assert.deepEqual(counts, { design_occasions: 8, design_fonts: 6, design_templates: 110, design_products: 1, design_areas: 1, design_product_templates: seedFiles.templates.filter((t) => (t.products || []).includes('mug')).length });
  assert.equal(store.tables.design_fonts.filter((f) => f.is_default).length, 1, 'a second run does not meet the one-default index');
  const mug = store.tables.design_products[0];
  assert.equal(mug.product_id, 16);
  assert.equal(mug.shape, 'full');
});

test('without the store’s product id the library is seeded and the mug’s row waits for it', async () => {
  const store = memoryStore();
  const counts = await seed(store, seedFiles, {});
  assert.deepEqual([counts.templates, counts.occasions, counts.fonts, counts.products], [110, 8, 6, 0]);
  assert.equal(store.tables.design_products, undefined);
});

test('the seed is files, not a migration', () => {
  const files = readdirSync(new URL('../../tools/design-seed/', import.meta.url)).map(String);
  for (const f of ['templates.json', 'occasions.json', 'fonts.json', 'products.json', 'seed.mjs']) assert.ok(files.includes(f), f);
  assert.doesNotMatch(read('tools/design-seed/seed.mjs'), /insert into|create table/i, 'no SQL of its own');
  const migrations = readdirSync(new URL('../../supabase/migrations/', import.meta.url)).map(String);
  const editor = migrations.filter((m) => /^0900_/.test(m));
  assert.deepEqual(editor, ['0900_design_editor.sql']);
  assert.doesNotMatch(read('supabase/migrations/0900_design_editor.sql'), /mug-party|بلالين/, 'the templates are not in the migration');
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
  assert.deepEqual([cal.areas[0].ar, cal.areas[1].ar], ['الغلاف', 'صفحة 1']);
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

// P3, «اختيارات المنتج»: the choices a product is made in are its own rows, so a new product in these shapes is data only
test('P3: the products made in choices carry them as rows — colour, cut, size — and no other product carries any', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.json', import.meta.url), 'utf8'));
  const withFields = products.filter((p) => p.fields.length);
  assert.deepEqual(withFields.map((p) => p.key).sort(), ['hood', 'tee']);
  for (const p of withFields) {
    assert.equal(p.multi, true, p.key + ' is made more than once at a time');
    assert.deepEqual(p.fields.map((f) => f.key), ['color', 'cut', 'size']);
    for (const f of p.fields) {
      assert.ok(f.ar && f.en, p.key + ' ' + f.key + ' is named in both languages');
      assert.ok(f.choices.length >= 2);
      const values = f.choices.map((c) => c.value);
      assert.equal(new Set(values).size, values.length, p.key + ' ' + f.key + ' offers each value once');
      for (const c of f.choices) assert.ok(c.ar && c.en, p.key + ' ' + f.key + ' names every choice in both languages');
    }
    for (const c of p.fields[0].choices) assert.match(c.value, /^#[0-9A-F]{6}$/, 'a colour is a hex the page can paint');
  }
  assert.equal(products.filter((p) => p.multi && !p.fields.length).length, 0, 'every product made more than once says in what');
});

// P4, «أسئلة»: the two products without a board are questions, one per page, and a page appears when its answer is there
test('P4: the shape without a board is questions on rows — a page per question, in both languages, and the answer that opens it', () => {
  const products = JSON.parse(readFileSync(new URL('../../tools/design-seed/products.json', import.meta.url), 'utf8'));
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
