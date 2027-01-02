// Writes 0478_shop_shapes.sql from storefront/lib/doc-shapes.js — the one place a document's shape is written down.
// Every package that adds a kind reruns this (`node tools/storefront/shapes.mjs`) and the test that compares the file
// to a fresh run goes red when someone edits the SQL by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const src = readFileSync(join(repo, 'storefront/lib/doc-shapes.js'), 'utf8');
const fn = new Function(src + '\nreturn globalThis.IBDocShapes;');
const { SHAPES, BLOCKS } = fn();

const q = (v) => "'" + String(v).replace(/'/g, "''") + "'";

/** The kinds 0478 shipped with. A migration that is already delivered is never rewritten, so a kind added later goes to
 *  the package's own shapes file (`extraSql`) and 0478 keeps exactly what it had. */
export const BASE = ['contact', 'look', 'menus', 'texts'];

export function sql(kinds = BASE) {
  const rows = kinds.slice().sort().map((kind) => {
    const s = SHAPES[kind];
    return `  (${q(kind)}, ${q(JSON.stringify(s.shape))}::jsonb, ${!!s.money}, ${s.site !== false}, ${!!s.tell})`;
  });
  return `-- 0478_shop_shapes: the shape of every document kind, written by tools/storefront/shapes.mjs from
-- storefront/lib/doc-shapes.js. Generated file: edit the shape there and rerun the tool; tests/domain/doc-shapes.test.mjs
-- fails when this file and a fresh run disagree.

insert into public.shop_shapes (kind, shape, money, site, tell) values
${rows.join(',\n')}
on conflict (kind) do update
  set shape = excluded.shape, money = excluded.money, site = excluded.site, tell = excluded.tell;
`;
}

/** The kinds 0478 does not have, as the package's own migration (SF-023's `page` is the first). */
export function extraSql(kinds, number) {
  const rows = kinds.slice().sort().map((kind) => {
    const s = SHAPES[kind];
    return `  (${q(kind)}, ${q(JSON.stringify(s.shape))}::jsonb, ${!!s.money}, ${s.site !== false}, ${!!s.tell})`;
  });
  // the blocks a page is made of: one row per block kind, its fields the shape of its form (SF-023 §2). The SQL that
  // checks a page's blocks reads this table, so a block's fields are written down once — in doc-shapes.js.
  const blockRows = Object.keys(BLOCKS).sort().map((kind) =>
    `  (${q(kind)}, ${q(JSON.stringify(BLOCKS[kind]))}::jsonb)`
  );
  const blocksSql = `-- the blocks of a page: one row per kind, written by the same tool from the same file
create table if not exists public.shop_blocks (kind text primary key, fields jsonb not null);
alter table public.shop_blocks enable row level security;

insert into public.shop_blocks (kind, fields) values
${blockRows.join(',\n')}
on conflict (kind) do update set fields = excluded.fields;
`;
  return blocksSql +
    `-- ${number}_shop_page_shapes: the kinds added after 0478, written by tools/storefront/shapes.mjs from
-- storefront/lib/doc-shapes.js. Generated file: edit the shape there and rerun the tool; tests/domain/doc-shapes.test.mjs
-- fails when this file and a fresh run disagree. 0478 itself is never rewritten: it is delivered.

insert into public.shop_shapes (kind, shape, money, site, tell) values
${rows.join(',\n')}
on conflict (kind) do update
  set shape = excluded.shape, money = excluded.money, site = excluded.site, tell = excluded.tell;
`;
}

/** The kinds that are in the rule but not in 0478. */
export const later = () => Object.keys(SHAPES).filter((kind) => !BASE.includes(kind));

if (process.argv[1] && process.argv[1].endsWith('shapes.mjs')) {
  const out = join(repo, 'supabase/migrations/0478_shop_shapes.sql');
  writeFileSync(out, sql());
  const extra = later();
  if (extra.length) {
    const second = join(repo, 'supabase/migrations/0483_shop_page_shapes.sql');
    writeFileSync(second, extraSql(extra, '0483'));
    console.log('wrote', out, sql().length, 'bytes ·', second, extraSql(extra, '0483').length, 'bytes');
  } else console.log('wrote', out, sql().length, 'bytes');
}
