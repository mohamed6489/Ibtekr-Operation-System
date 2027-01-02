#!/usr/bin/env node
// The site's own lines, the words of its pages and its redirects (package SF-006), written as migration 0453.
//   node tools/storefront/site-words.mjs            writes supabase/migrations/0453_sf_site_words.sql
//   node tools/storefront/site-words.mjs --check    says whether the file on disk is what this would write
// Nothing here is typed by hand: the five inventory files are the only source, so a page's title on the new site is
// the one Google has today, and running it twice writes the same bytes.
import { readFileSync, writeFileSync } from 'node:fs';

const FIXTURES = new URL('../../tests/fixtures/', import.meta.url);
const MIGRATION = new URL('../../supabase/migrations/0453_sf_site_words.sql', import.meta.url);
const PAGE_KINDS = ['home', 'shop', 'page', 'post', 'topic', 'project'];
const LIST_KINDS = ['category', 'brand', 'attribute'];
/** The groups of the filter and the attribute behind each, as the shop's settings name them. */
export const FACETS = [['color', 'pa_color'], ['style', 'pa_style'], ['brand', 'pa_brand']];
/** Every attribute's name in both languages: WordPress answers in the reading language, so it is not a source. */
export const LABELS = {
  en: {
    pa_brand: 'Brand',
    pa_color: 'Color',
    pa_colors: 'Colors',
    pa_dimensions: 'Dimensions',
    pa_material: 'Material',
    pa_size: 'Size',
    pa_style: 'Style',
    pa_typee: 'Type',
    pa_weight: 'Weight',
  },
  ar: {
    pa_brand: 'العلامة التجارية',
    pa_color: 'اللون',
    pa_colors: 'الألوان',
    pa_dimensions: 'الأبعاد',
    pa_material: 'الخامات',
    pa_size: 'المقاس',
    pa_style: 'الستايل',
    pa_typee: 'النوع',
    pa_weight: 'الوزن',
  },
};
const TEMPLATE = { en: ' - Ibtekr club', ar: ' - ابتكر كلوب' };
const read = (name) => readFileSync(new URL(name, FIXTURES), 'utf8');

/** A tab-separated inventory file → its rows, without the lines that begin with a comment. */
export function rowsOf(text) {
  return String(text).split('\n').filter((line) => line && !line.startsWith('#')).map((line) => line.split('\t'));
}

/** The site's own lines without what the old site said before it was put right: only what it says now. */
export function bare(value) {
  if (Array.isArray(value)) return value.map(bare);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== 'was' && key !== 'gone').map(([key, one]) => [key, bare(one)]),
  );
}

/** What `sf_site(lang)` gives: the menu of that language, the mark, the theme, the icon, and the filter's names. */
export function siteOf(shell) {
  return Object.fromEntries(['en', 'ar'].map((lang) => [lang, {
    ...bare(shell.menus[lang]),
    verify: shell.verify,
    theme: shell.theme,
    icon: shell.icon,
    facets: FACETS.map(([key, taxonomy]) => ({ key, taxonomy, label: LABELS[lang][taxonomy] })),
    labels: LABELS[lang],
  }]));
}

/** The words Google reads of a path: its title, its description, and whether it is open to Google. */
export function wordsOf(text) {
  const out = new Map();
  for (const row of rowsOf(text)) {
    const [path, index, , title, description] = row;
    out.set(path, {
      title: title === '-' ? null : title,
      description: description === '-' ? null : description,
      open: index === 'index',
    });
  }
  return out;
}

/** The two addresses of one page: { en → ar } and { ar → en }. */
export function twinsOf(text) {
  const out = new Map();
  for (const [en, ar] of rowsOf(text)) {
    out.set(en, ar);
    out.set(ar, en);
  }
  return out;
}

/** A page's row: its address, its kind, the WordPress number behind it, and the words Google has of it today. */
function pageRow(row, words, twins) {
  const [status, kind, lang, id, , path, target, name] = row;
  const known = words.get(path) ?? { title: null, description: null, open: true };
  const called = name && name !== '-' ? name : 'x';
  return {
    path,
    kind,
    lang,
    ref: id === '-' ? null : Number(id),
    name: called,
    guest: status === '302' ? target : null,
    title: known.title ?? called + TEMPLATE[lang],
    description: known.description,
    heading: called,
    other: twins.get(path) ?? null,
    open: known.open,
  };
}

/** Whether Google has words of this list's own, and they are not just the template of its name. */
function hasOwnWords(row, known, lang) {
  if (!known) return false;
  const called = row[7] && row[7] !== '-' ? row[7] : 'x';
  return known.description !== null || (known.title !== null && known.title !== called + TEMPLATE[lang]);
}

/** The rows of `sf_pages`: every page, and only the lists that have words of their own written for Google. */
export function pagesOf(rows, words, twins) {
  return rows.flatMap((row) => {
    const kind = row[1];
    if (PAGE_KINDS.includes(kind)) return [pageRow(row, words, twins)];
    if (!LIST_KINDS.includes(kind) || !hasOwnWords(row, words.get(row[5]), row[2])) return [];
    const page = pageRow(row, words, twins);
    return [{ ...page, guest: null }];
  });
}

const quote = (value) => (value === null || value === undefined ? 'null' : `'${String(value).replace(/'/g, "''")}'`);
const json = (value) => `${quote(JSON.stringify(value))}::jsonb`;

/** One insert of many rows, an upsert on the key: the same file may be run twice. */
function insertOf(table, columns, rows, key) {
  const out = [`insert into public.${table} (${columns.join(', ')}) values`];
  rows.forEach((row, at) => out.push(`  (${row.join(', ')})${at === rows.length - 1 ? '' : ','}`));
  const fresh = columns.filter((one) => one !== key).map((one) => `${one} = excluded.${one}`);
  if (table !== 'sf_redirects') fresh.push('updated_at = now()');
  out.push(`on conflict (${key}) do update set ${fresh.join(', ')};`);
  return out.join('\n');
}

/** The migration itself: what the five inventory files say, and nothing else. */
export function sqlOf(site, pages, redirects) {
  const siteRows = ['en', 'ar'].map((lang) => [quote(lang), json(site[lang])]);
  const pageRows = pages.map((
    one,
  ) => [
    quote(one.path),
    quote(one.kind),
    quote(one.lang),
    String(one.ref ?? 'null'),
    quote(one.name),
    quote(one.guest),
    quote(one.title),
    quote(one.description),
    quote(one.heading),
    quote(one.other),
    String(one.open),
  ]);
  return [
    '-- written by tools/storefront/site-words.mjs — never by hand. 0453 · SF-006 · v1 · 3c62fdc94e49 · 29 ديسمبر 2026',
    "-- The site's own lines (shell-2026-12.json), the words of its pages (titles-2026-12.txt), the twin of each page",
    '-- (twins-2026-12.txt) and the redirect table (redirects-2026-12.txt). Re-runnable: every row is an upsert.',
    '',
    insertOf('sf_site', ['lang', 'data'], siteRows, 'lang'),
    '',
    insertOf(
      'sf_pages',
      ['path', 'kind', 'lang', 'ref', 'name', 'guest', 'title', 'description', 'heading', 'other', 'open'],
      pageRows,
      'path',
    ),
    '',
    insertOf(
      'sf_redirects',
      ['path_from', 'path_to'],
      redirects.map(([from, to]) => [quote(from), quote(to)]),
      'path_from',
    ),
    '',
  ].join('\n');
}

/** The migration the five inventory files ask for, as one string. */
export function build() {
  const site = siteOf(JSON.parse(read('shell-2026-12.json')));
  const pages = pagesOf(
    rowsOf(read('urls-2026-12.txt')),
    wordsOf(read('titles-2026-12.txt')),
    twinsOf(read('twins-2026-12.txt')),
  );
  const redirects = rowsOf(read('redirects-2026-12.txt')).map((row) => [row[0], row[1]]);
  return sqlOf(site, pages, redirects);
}

if (process.argv[1]?.endsWith('site-words.mjs')) {
  const sql = build();
  if (process.argv.includes('--check')) {
    const onDisk = readFileSync(MIGRATION, 'utf8');
    if (onDisk !== sql) {
      process.stderr.write('0453 is not what the inventory files say: run node tools/storefront/site-words.mjs\n');
      process.exitCode = 1;
    } else process.stdout.write('0453 is what the inventory files say\n');
  } else {
    writeFileSync(MIGRATION, sql);
    process.stdout.write(`0453 written: ${sql.split('\n').length} lines\n`);
  }
}
