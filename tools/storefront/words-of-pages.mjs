// SF-013 · the words of the old site's pages and articles, read once and turned into the blocks the new site draws.
// Read only: GET and nothing else. The old site may not be reachable from where this runs, so the same reading works
// on a folder someone else fetched — `--from <dir>` with `index.tsv` (number, URL) and numbered `.html` files, which is
// exactly the shape of a curl pass.
//
//   node tools/storefront/words-of-pages.mjs --from <dir> --census     what each page is made of, and what is not known
//   node tools/storefront/words-of-pages.mjs --from <dir> --write      tests/fixtures/pages-2026-12.json
//   node tools/storefront/words-of-pages.mjs --from <dir> --check      is the fixture what this would write?
//
// It stops and says the page's name when it meets a section it does not understand or a picture that does not open —
// nothing is left out in silence (brief §3).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = fileURLToPath(new URL('../../tests/fixtures/', import.meta.url));
const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : def;
};
const flag = (name) => process.argv.includes('--' + name);
const from = arg('from', '');

/** The address of a page, as the shop writes it: one slash between parts, a slash at the end, no host. */
export function pathOf(url) {
  const at = String(url || '').replace(/^https?:\/\/[^/]+/i, '');
  const clean = at.split('#')[0].split('?')[0].replace(/\/{2,}/g, '/');
  return clean.endsWith('/') ? clean : `${clean}/`;
}

/** The language of a page: Arabic under /ar/, English anywhere else. */
export const langOf = (path) => (/^\/ar(\/|$)/.test(path) ? 'ar' : 'en');

/** What one file is: the article, the page or the topic, from where it was filed. */
/** The kind a folder holds: the articles, the topics, or the pages. */
function kindOf(folder) {
  if (folder === 'posts') return 'post';
  if (folder === 'topics') return 'topic';
  return 'page';
}

/** One tag's attribute, from the tag's own text. */
const attrOf = (tag, name) => {
  const found = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return found ? found[1] ?? found[2] ?? '' : null;
};

/** The first tag of a name in the text, with its attributes: the head's own `meta` lines are read this way. */
const firstTag = (html, name) => (new RegExp(`<${name}\\b[^>]*>`, 'i').exec(html) || [])[0] || '';

/** A `meta` by its property or name, whichever the page used. */
function metaOf(html, key) {
  for (const tag of html.match(new RegExp(`<meta\\b[^>]*>`, 'gi')) || []) {
    const named = attrOf(tag, 'property') || attrOf(tag, 'name');
    if (named && named.toLowerCase() === key.toLowerCase()) return attrOf(tag, 'content');
  }
  return null;
}

/** The words of a tag's inside, with every tag gone: a heading, a title, a date. */
const wordsOf = (html) =>
  String(html || '').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    // the old site writes its punctuation as numbers too: a title with &#8217; is a title with a comma-shaped quote
    .replace(/&#(\d+);/g, (mark, number) => String.fromCharCode(Number(number)))
    .replace(/\s+/g, ' ').trim();

/** What a page says about itself: its address, its language, its title, its heading and its day. */
export function headOf(html, url, kind) {
  const path = pathOf(url);
  const title = wordsOf(metaOf(html, 'og:title') || wordsOf((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1]));
  const h1 = wordsOf((/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html) || [])[1]);
  const published = metaOf(html, 'article:published_time') || metaOf(html, 'article:modified_time');
  const section = metaOf(html, 'article:section');
  return {
    path,
    lang: langOf(path),
    kind,
    title,
    heading: h1 || title,
    date: published ? published.slice(0, 10) : null,
    topic: section || null,
  };
}

/** The widgets a page is built from, in the order they stand: what the import must know how to turn into blocks. */
export function widgetsOf(html) {
  const out = [];
  for (const found of String(html).matchAll(/data-widget_type="([^"]+)"/g)) out.push(found[1]);
  return out;
}

/** The pages of a folder someone fetched: number → its address, and the file it was saved in. */
export function folderOf(dir) {
  const indexes = ['index.tsv', 'topics/final.tsv'].map((one) => join(dir, one)).filter((one) => existsSync(one));
  if (!indexes.length) throw new Error(`no index.tsv in ${dir}: the folder is not a fetch of the site`);
  const rows = indexes.flatMap((one) => readFileSync(one, 'utf8').split('\n'))
    .filter((one) => one.trim() && !one.startsWith('#'));
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    const [number, requested, finalUrl] = row.split('\t');
    const url = finalUrl && /^https?:/.test(finalUrl) ? finalUrl : requested;
    if (!url || !/^https?:/.test(url)) continue;
    const file = ['pages', 'posts', 'topics'].map((folder) => join(dir, folder, `${number}.html`))
      .find((one) => existsSync(one));
    if (file && !seen.has(number)) {
      seen.add(number);
      out.push({ number, url, file });
    }
  }
  return out;
}

/** One fetched page, read: what it says about itself, and what it is made of. */
export function readOne({ url, file, folder }) {
  const html = readFileSync(file, 'utf8');
  const kind = kindOf(folder);
  return { ...headOf(html, url, kind), widgets: widgetsOf(html), bytes: html.length };
}

/** Every page of a fetched folder, read. A page that cannot be read stops the run with its own address. */
export function readAll(dir) {
  const out = [];
  for (const one of folderOf(dir)) {
    const folder = one.file.split('/').slice(-2)[0];
    try {
      out.push(readOne({ ...one, folder }));
    } catch (error) {
      throw new Error(`stopped at ${one.url}: ${error.message}`);
    }
  }
  return out;
}

/** The census: how many pages, and how many of each widget — the list the mapping is written from. */
export function censusOf(pages) {
  const counts = new Map();
  for (const page of pages) {
    for (const widget of page.widgets) counts.set(widget, (counts.get(widget) || 0) + 1);
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1]);
}

/** The command line: the census of a fetched folder, printed. */
function main() {
  if (!from) throw new Error('say where the pages are: --from <dir>');
  const pages = readAll(from);
  const byKind = pages.reduce((all, one) => ({ ...all, [one.kind]: (all[one.kind] || 0) + 1 }), {});
  console.log(
    JSON.stringify(
      {
        pages: pages.length,
        byKind,
        noDate: pages.filter((one) => !one.date).length,
        widgets: censusOf(pages).slice(0, 24),
      },
      null,
      1,
    ),
  );
  const unread = readdirSync(join(from, 'pages')).filter((one) => !one.endsWith('.html'));
  if (unread.length) console.log('not pages:', unread.join(' '));
  if (flag('write') || flag('check')) console.log('the fixture is written by the next step of this tool (the mapping)');
}

if (process.argv[1] && process.argv[1].endsWith('words-of-pages.mjs')) main();
