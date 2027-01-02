#!/usr/bin/env node
/**
 * The pages the site is looked at with, as SQL. The fixture the reader writes is the shape; this turns every page in it
 * into one row of sf_pages, blocks and all, so a database can be filled from the file the tests already agree on. It is
 * a seed, not a migration: it runs where someone asks for it, and running it twice leaves the same rows.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const IN = 'tests/fixtures/pages-2026-12.json';
const OUT = 'supabase/seed/sf_pages.sql';

/** A word of the page as SQL says it: quoted, with its own quote doubled, or the empty word. */
const asSql = (value) => (value === null || value === undefined ? 'null' : `'${String(value).replace(/'/g, "''")}'`);

/** A structure of the page as SQL says it: the same, as jsonb. */
const asJson = (value) => (value === null || value === undefined ? 'null' : `${asSql(JSON.stringify(value))}::jsonb`);

/** One row per address: the old site answers the same one twice in a crawl, and the one that says more is the page. */
export function onePerPath(pages) {
  const by = new Map();
  for (const page of pages) {
    const had = by.get(page.path);
    if (!had || (page.blocks || []).length >= (had.blocks || []).length) by.set(page.path, page);
  }
  return [...by.values()];
}

/** The row of one page, in the order the columns are named below. */
const rowOf = (page) =>
  `  (${
    [
      asSql(page.path),
      asSql(page.kind),
      asSql(page.lang),
      asSql(page.name || page.heading || page.title),
      asSql(page.title),
      asSql(page.heading),
      asSql(page.description),
      asSql(page.date),
      asSql(page.modified || page.date),
      asJson(page.topic),
      asJson(page.blocks || []),
      'true',
    ].join(', ')
  })`;

/** Every page as one statement: it inserts the rows, and a row that is there already is brought up to date. */
export function seedSql(pages) {
  return [
    '-- صفحات الموقع زي ما القارئ طلّعها من الموقع القديم.',
    '-- اتولّد من tests/fixtures/pages-2026-12.json — ما يتعدلش بالإيد.',
    'begin;',
    'insert into public.sf_pages (path, kind, lang, name, title, heading, description, published, modified, topic,',
    '  blocks, open)',
    'values',
    onePerPath(pages).map(rowOf).join(',\n'),
    'on conflict (path) do update set kind = excluded.kind, lang = excluded.lang, name = excluded.name,',
    '  title = excluded.title, heading = excluded.heading, description = excluded.description,',
    '  published = excluded.published, modified = excluded.modified, topic = excluded.topic,',
    '  blocks = excluded.blocks, open = excluded.open, updated_at = now();',
    'commit;',
    '',
  ].join('\n');
}

if (process.argv[1] && process.argv[1].endsWith('pages-seed.mjs')) {
  const data = JSON.parse(readFileSync(IN, 'utf8'));
  const sql = seedSql(data.pages);
  writeFileSync(OUT, sql);
  console.log(
    JSON.stringify({ read: data.pages.length, pages: onePerPath(data.pages).length, bytes: sql.length, out: OUT }),
  );
}
