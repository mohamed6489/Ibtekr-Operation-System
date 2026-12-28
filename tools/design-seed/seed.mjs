// seed: the templates, occasions, fonts and every product's own row, from the closed prototype's data into the database — a script,
// not a migration (INSTRUCTIONS P2 item 6), and it runs twice without making a second copy of anything: every row has a name of its
// own (a template's id, an occasion's and a font's slug, a product's side) and is written by it.
//   node tools/design-seed/seed.mjs --product mug:1234 --product coast:5678   (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
// A product's store id is the owner's to give (PLAN question 1): without one the templates, occasions and fonts are seeded and that
// product's row waits for the run that has the id. products.json covers every product in the prototype's table (build-products.mjs).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(HERE, name), 'utf8'));

/** The seed files, as they are on disk. */
// what the maker is given (PLAN §13), in the row's own words → design_products.file
const FILES = { PDF: 'pdf', PNG: 'png', SVG: 'svg', 'اسم وخط': 'spec' };
export function loadSeed() {
  // the customer's page is the reference (REVIEW-P3): its own tables, built by build-page-seed.mjs from page/products.js and
  // page/range.js — the faces, their names in both languages, the cut, the first template of each face, the options, the ink, the
  // tabs, the note, the product's name on the buttons and the templates. `src/data.js` is the demo team page and is not used here.
  return { templates: read('templates.page.json'), occasions: read('occasions.json'), fonts: read('fonts.json'), products: read('products.page.json'), areas: read('areas.json') };
}

const chunk = (list, n = 200) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };

/**
 * Write the seed through a store: `{ upsert(table, rows, onConflict), select(table, cols, filter) }` — a supabase-js client wrapped by
 * supabaseStore() below, or a plain object in a test. Returns what it wrote, counted.
 */
export async function seed(store, seedData = loadSeed(), { storeProductId = null, productIds = {}, now = () => new Date().toISOString() } = {}) {
  const at = now();
  const counts = { templates: 0, occasions: 0, fonts: 0, products: 0, areas: 0, links: 0 };
  for (const part of chunk(seedData.occasions)) {
    await store.upsert('design_occasions', part.map((o) => ({
      slug: o.id, name_ar: o.ar, name_en: o.en, starts_on: o.from, ends_on: o.to, position: o.position, active: o.active !== false,
    })), 'slug');
    counts.occasions += part.length;
  }
  for (const part of chunk(seedData.fonts)) {
    await store.upsert('design_fonts', part.map((f) => ({
      slug: f.id, name_ar: f.ar, name_en: f.en, family: f.family, weight: f.weight, file_path: f.file, position: f.position,
      active: f.active !== false, is_default: !!f.def,
    })), 'slug');
    counts.fonts += part.length;
  }
  // the default font is one: clear the flag everywhere before setting it, so a second run does not meet the unique index
  const def = seedData.fonts.find((f) => f.def);
  if (def) await store.update('design_fonts', { is_default: false }, ['slug', 'neq', def.id]);
  // the file's own order is the prototype's order, and it is kept in the row: «the first template» is the same one on every call
  const pos = new Map(seedData.templates.map((t, i) => [t.id, i]));
  for (const part of chunk(seedData.templates, 50)) {
    await store.upsert('design_templates', part.map((t) => ({
      id: t.id, name_ar: t.ar, name_en: t.en, occasions: t.occ ?? [], bg: t.bg ?? null, artwork: t.art ?? null,
      elements: t.elements ?? [], w_mm: t.w ?? null, h_mm: t.h ?? null, size_w: t.size?.w ?? null, size_h: t.size?.h ?? null,
      artwork_over: t.over ?? null, pinned: !!t.pinned, archived: false, used_count: t.used ?? 0, position: pos.get(t.id) ?? 0, page: !!t.page,
    })), 'id');
    counts.templates += part.length;
  }
  // every product the run was given: its own row, its print areas (a piece, a face or a page each), and the templates that fit it.
  // The row carries how the product is designed (0334), so a product is opened by these rows alone — no code names one.
  const given = new Map(Object.entries(productIds).map(([k, v]) => [k, Number(v)]).filter(([, v]) => Number.isFinite(v) && v > 0));
  if (storeProductId != null && !given.has('mug')) given.set('mug', Number(storeProductId));
  for (const [key, storeId] of given) {
    const row = seedData.products.find((p) => p.key === key);
    if (!row) throw new Error('seed: products.json has no ' + key);
    await store.upsert('design_products', [{
      product_id: storeId, shape: row.shape, active: !!row.active, print: row.print || 'print', ink: row.ink ?? null,
      tools: row.tools ?? [], copy: !!row.copy, multi: !!row.multi, gate: row.gate ?? null, pages: row.pages ?? null,
      photos: row.photos ?? null, letters: row.letters ?? null, safe: row.safe ?? null, dpi: row.dpi ?? null, file: FILES[row.file] ?? null,
      fields: row.fields ?? [], name_buttons: row.it ?? [], mug: !!row.mug, draw: row.draw ?? null, ink_note: row.inkNote ?? null, note: row.note ?? null, scene: row.scene ?? null, frame: row.frame ?? null,
      opts: row.opts ?? {}, layout: row.layout ?? null, card_mm: row.card ?? null, threads: row.threads ?? null, updated_at: at,
    }], 'product_id');
    const found = await store.select('design_products', 'id, product_id', ['product_id', 'eq', storeId]);
    const dp = found[0];
    if (!dp) throw new Error('seed: ' + key + '’s design product row did not come back');
    // a page that asks a question carries it (0335, and a photo as an answer: 0349)
    const areas = row.areas.filter((a) => !a.question || ['text', 'choice', 'photo'].includes(a.question.kind));
    await store.upsert('design_areas', areas.map((a, i) => ({
      design_product_id: dp.id, side: a.side, name_ar: a.ar, name_en: a.en, w_mm: a.w, h_mm: a.h, clip: a.clip || 'rect',
      locked: false, extra_price: 0, position: i, opt: a.opt ?? null, opt_value: a.optValue ?? null, first_template: a.first ?? null,
      page_key: a.question ? a.page : null, question: a.question ?? null, updated_at: at,
    })), 'design_product_id,side');
    counts.products += 1;
    counts.areas += areas.length;
    const mine = seedData.templates.filter((t) => (t.products || []).includes(key));
    await store.upsert('design_product_templates', mine.map((t) => ({ design_product_id: dp.id, template_id: t.id, active: true })), 'design_product_id,template_id');
    counts.links += mine.length;
  }
  return counts;
}

/** A supabase-js client as the small store the seed needs. Errors are thrown, never swallowed: a half seed is a bug. */
export function supabaseStore(client) {
  const fail = (what, error) => { throw new Error('seed ' + what + ': ' + ((error && error.message) || 'db')); };
  return {
    async upsert(table, rows, onConflict) {
      if (!rows.length) return;
      const { error } = await client.from(table).upsert(rows, { onConflict });
      if (error) fail(table, error);
    },
    async update(table, patch, filter) {
      const [col, op, value] = filter;
      const q = client.from(table).update(patch);
      const { error } = op === 'neq' ? await q.neq(col, value) : await q.eq(col, value);
      if (error) fail(table, error);
    },
    async select(table, cols, filter) {
      const [col, op, value] = filter;
      const { data, error } = await client.from(table).select(cols).eq(col, value);
      if (error) fail(table, error);
      return data ?? [];
    },
  };
}

if (import.meta.main || process.argv[1] === fileURLToPath(import.meta.url)) {
  // --product <key>:<store product id>, once per product: --product mug:1234 --product coast:5678
  const productIds = {};
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] !== '--product') continue;
    const [key, id] = String(process.argv[i + 1] ?? '').split(':');
    if (!key || !/^[1-9]\d{0,14}$/.test(id ?? '')) { console.error('seed: --product takes <key>:<store product id>, like --product mug:1234'); process.exit(2); }
    productIds[key] = Number(id);
  }
  const storeProductId = null;
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.error('seed: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed'); process.exit(2); }
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const counts = await seed(supabaseStore(client), loadSeed(), { productIds });
  console.log('seed:', JSON.stringify(counts));
  if (!Object.keys(productIds).length) console.log('seed: no product rows — pass --product <key>:<store product id> (PLAN question 1)');
}
