// The seed as SQL, for the local store (tools/design-store/store.sh) and for anyone with psql and no service key: the same files
// under tools/design-seed/, written as INSERT … ON CONFLICT so a second run changes nothing. The mug's own row is the one product
// P2 opens: its print area (205 × 90, the prototype's size) and the twelve templates drawn for it.
//   node tools/design-seed/seed-sql.mjs <store product id> [--open] [--board=<store product id>]  → the SQL on stdout
// `--board` comes with --open and is the local store's own: the second maker's board gets one rectangular print area, so an order
// that holds two makers' designs can be proved there (REVIEW item 11). products.json itself does not change.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(HERE, name), 'utf8'));
const q = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const arr = (list) => `array[${(list || []).map(q).join(', ')}]::text[]`;

/** The seed as one transaction: occasions, fonts, templates, then the product, its area and its templates.
 *  `openProduct` keeps the mug open in the local store even though the seed file has it closed until its real size is settled
 *  (REVIEW item 16): the store's own install is where proof runs, and a closed product fails every case at its first click. */
// the files the builder writes: the pair the seed reads is the page's own (`*.page.json`). The old `templates.json` and
// `products.json` were deleted when the seed changed hands, and a missing file meant the local store could not be seeded at all (his
// review of bdc1276a, the design group's point 4)
export const seedFiles = () => ({ templates: read('templates.page.json'), occasions: read('occasions.json'), fonts: read('fonts.json'), products: read('products.page.json') });

export function seedSql(storeProductId, seedData = seedFiles(), { openProduct = false, boardProductId = null } = {}) {
  const out = ['begin;'];
  for (const o of seedData.occasions) out.push(`insert into design_occasions (slug, name_ar, name_en, starts_on, ends_on, position, active) values (${q(o.id)}, ${q(o.ar)}, ${q(o.en)}, ${q(o.from)}, ${q(o.to)}, ${q(o.position)}, ${q(o.active !== false)}) on conflict (slug) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, starts_on = excluded.starts_on, ends_on = excluded.ends_on, position = excluded.position, active = excluded.active;`);
  for (const f of seedData.fonts) out.push(`insert into design_fonts (slug, name_ar, name_en, family, weight, file_path, position, active, is_default) values (${q(f.id)}, ${q(f.ar)}, ${q(f.en)}, ${q(f.family)}, ${q(f.weight)}, ${q(f.file)}, ${q(f.position)}, ${q(f.active !== false)}, false) on conflict (slug) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, family = excluded.family, weight = excluded.weight, file_path = excluded.file_path, position = excluded.position, active = excluded.active;`);
  const def = seedData.fonts.find((f) => f.def);
  if (def) out.push(`update design_fonts set is_default = false where slug <> ${q(def.id)};`, `update design_fonts set is_default = true where slug = ${q(def.id)};`);
  for (const [i, t] of seedData.templates.entries()) out.push(`insert into design_templates (id, name_ar, name_en, occasions, bg, artwork, artwork_over, elements, w_mm, h_mm, size_w, size_h, pinned, archived, used_count, position, page) values (${q(t.id)}, ${q(t.ar)}, ${q(t.en)}, ${arr(t.occ)}, ${q(t.bg)}, ${q(t.art)}, ${q(t.over)}, ${q(JSON.stringify(t.elements || []))}::jsonb, ${q(t.w)}, ${q(t.h)}, ${q(t.size?.w ?? null)}, ${q(t.size?.h ?? null)}, ${!!t.pinned}, false, ${Number(t.used) || 0}, ${i}, ${!!t.page}) on conflict (id) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, occasions = excluded.occasions, bg = excluded.bg, artwork = excluded.artwork, artwork_over = excluded.artwork_over, elements = excluded.elements, w_mm = excluded.w_mm, h_mm = excluded.h_mm, size_w = excluded.size_w, size_h = excluded.size_h, pinned = excluded.pinned, position = excluded.position, page = excluded.page;`);
  if (storeProductId != null) {
    const id = Number(storeProductId);
    const mug = seedData.products.find((p) => p.key === 'mug');
    const a = mug.areas[0];
    out.push(`insert into design_products (product_id, shape, active) values (${id}, ${q(mug.shape)}, ${openProduct ? true : !!mug.active}) on conflict (product_id) do update set shape = excluded.shape, active = excluded.active;`);
    out.push(`insert into design_areas (design_product_id, side, name_ar, name_en, w_mm, h_mm, clip, locked, extra_price, position) select id, ${q(a.side)}, ${q(a.ar)}, ${q(a.en)}, ${q(a.w)}, ${q(a.h)}, ${q(a.clip || 'rect')}, ${!!a.locked}, ${Number(a.extra) || 0}, 0 from design_products where product_id = ${id} on conflict (design_product_id, side) do update set w_mm = excluded.w_mm, h_mm = excluded.h_mm, name_ar = excluded.name_ar, name_en = excluded.name_en;`);
    for (const t of seedData.templates.filter((x) => (x.products || []).includes('mug'))) {
      out.push(`insert into design_product_templates (design_product_id, template_id, active) select id, ${q(t.id)}, true from design_products where product_id = ${id} on conflict (design_product_id, template_id) do update set active = true;`);
    }
  }
  // the second maker's board, in the local store only: one rectangular print area (areas.json's own wood, 300 × 188), so an order
  // that holds the mug from one maker and the board from another can be proved end to end (REVIEW item 11)
  if (openProduct && boardProductId != null) {
    const b = Number(boardProductId);
    const wood = read('areas.json').find((a) => a.product === 'wood') || { w: 300, h: 188 };
    out.push(`insert into design_products (product_id, shape, active) values (${b}, 'engrave', true) on conflict (product_id) do update set shape = excluded.shape, active = true;`);
    out.push(`insert into design_areas (design_product_id, side, name_ar, name_en, w_mm, h_mm, clip, locked, extra_price, position) select id, 'front', 'مكان الحفر', 'Engraved area', ${Number(wood.w)}, ${Number(wood.h)}, 'rect', false, 0, 0 from design_products where product_id = ${b} on conflict (design_product_id, side) do update set w_mm = excluded.w_mm, h_mm = excluded.h_mm, name_ar = excluded.name_ar, name_en = excluded.name_en;`);
  }
  out.push('commit;');
  return out.join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const first = argv[0] && !argv[0].startsWith('--') ? Number(argv[0]) : null;
  const open = argv.includes('--open');
  const board = (argv.find((a) => a.startsWith('--board=')) || '').split('=')[1];
  process.stdout.write(seedSql(first, undefined, { openProduct: open, boardProductId: board ? Number(board) : null }));
}
