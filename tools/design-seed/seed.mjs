// seed: the templates, occasions, fonts and the mug's own row, from the closed prototype's data into the database — a script, not a
// migration (INSTRUCTIONS P2 item 6), and it runs twice without making a second copy of anything: every row has a name of its own
// (a template's id, an occasion's and a font's slug, a product's side) and is written by it.
//   node tools/design-seed/seed.mjs --product <store product id>   (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
// The mug's store product id is the owner's to give (PLAN question 1): without it the templates, the occasions and the fonts are
// seeded and the mug's own row is left for the run that has the id.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(HERE, name), 'utf8'));

/** The seed files, as they are on disk. */
export function loadSeed() {
  return { templates: read('templates.json'), occasions: read('occasions.json'), fonts: read('fonts.json'), products: read('products.json'), areas: read('areas.json') };
}

const chunk = (list, n = 200) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };

/**
 * Write the seed through a store: `{ upsert(table, rows, onConflict), select(table, cols, filter) }` — a supabase-js client wrapped by
 * supabaseStore() below, or a plain object in a test. Returns what it wrote, counted.
 */
export async function seed(store, seedData = loadSeed(), { storeProductId = null, now = () => new Date().toISOString() } = {}) {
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
      artwork_over: t.over ?? null, pinned: !!t.pinned, archived: false, used_count: t.used ?? 0, position: pos.get(t.id) ?? 0,
    })), 'id');
    counts.templates += part.length;
  }
  // the mug: its own row on the store's product, its print area, and the templates that fit it
  if (storeProductId != null) {
    const mug = seedData.products.find((p) => p.key === 'mug');
    await store.upsert('design_products', [{ product_id: Number(storeProductId), shape: mug.shape, active: !!mug.active, updated_at: at }], 'product_id');
    const rows = await store.select('design_products', 'id, product_id', ['product_id', 'eq', Number(storeProductId)]);
    const dp = rows[0];
    if (!dp) throw new Error('seed: the mug’s design product row did not come back');
    await store.upsert('design_areas', mug.areas.map((a, i) => ({
      design_product_id: dp.id, side: a.side, name_ar: a.ar, name_en: a.en, w_mm: a.w, h_mm: a.h, clip: a.clip || 'rect',
      locked: !!a.locked, extra_price: a.extra || 0, position: i, updated_at: at,
    })), 'design_product_id,side');
    counts.products += 1;
    counts.areas += mug.areas.length;
    const mine = seedData.templates.filter((t) => (t.products || []).includes('mug'));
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
  const arg = process.argv.indexOf('--product');
  const storeProductId = arg > 0 ? Number(process.argv[arg + 1]) : null;
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.error('seed: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed'); process.exit(2); }
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const counts = await seed(supabaseStore(client), loadSeed(), { storeProductId });
  console.log('seed:', JSON.stringify(counts));
  if (storeProductId == null) console.log('seed: the mug’s own row waits for --product <store product id> (PLAN question 1)');
}
