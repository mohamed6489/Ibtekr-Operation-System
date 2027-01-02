// Which page is which in the other language (package SF-006): the pages, the posts and the blog's topics. A product,
// a category, a brand and a value of an attribute have their twin in the mirror; these have it nowhere in the system,
// and the language button and Google's hreflang both need it.
//
//   node tools/storefront/twins.mjs       reads the live site and rewrites tests/fixtures/twins-2026-12.txt
//
// The two sitemaps name most of the pairs; a page they do not name is opened and its own hreflang read. A plain GET,
// four at a time, no script of the site runs. Only a pair whose two addresses both open is written.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HOST, parseUrlset, pathOf, readFile } from './links-core.mjs';

const at = (f) => fileURLToPath(new URL(`../../tests/fixtures/${f}`, import.meta.url));
const UA = 'Mozilla/5.0 (compatible; storefront-inventory/1.0; read-only)';
export const WANTED = ['home', 'shop', 'page', 'post', 'topic'];

/**
 * Pairs of paths → the ones to write: an English and an Arabic address of the same kind that both open, each once, in
 * the order of the English.
 */
export function pairsOf(found, rows) {
  const kind = new Map(rows.filter((r) => WANTED.includes(r.kind)).map((r) => [r.path, r])),
    out = new Map(),
    taken = new Set();
  for (const [en, ar] of found) {
    if (
      kind.get(en)?.lang === 'en' && kind.get(ar)?.lang === 'ar' && kind.get(en).kind === kind.get(ar).kind &&
      !out.has(en) && !taken.has(ar)
    ) {
      out.set(en, ar);
      taken.add(ar);
    }
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1));
}
/** The other languages a page itself names: { en, ar }. */
export const altsOf = (html) =>
  Object.fromEntries(
    [...String(html).split(/<\/head>/i)[0].matchAll(/<link\b[^>]*\brel="alternate"[^>]*>/g)].map((
      m,
    ) => [m[0].match(/hreflang="([^"]*)"/)?.[1], m[0].match(/href="([^"]*)"/)?.[1]]).filter(([k, v]) => k && v),
  );
export const readTwins = (text) =>
  String(text).split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'));

async function main() {
  const rows = readFile(readFileSync(at('urls-2026-12.txt'), 'utf8')).rows,
    want = rows.filter((r) => WANTED.includes(r.kind)),
    found = [];
  const ask = async (url) => {
    for (let t = 0; t < 3; t += 1) {
      const r = await fetch(url, {
        headers: { 'User-Agent': UA },
        redirect: 'manual',
        signal: AbortSignal.timeout(40000),
      }).catch(() => null);
      if (r && [403, 429].includes(r.status)) throw new Error(`the site said ${r.status}: stopping`);
      if (r) return r.status === 200 ? r.text() : '';
    }
    return '';
  };
  for (const map of ['page-sitemap.xml', 'post-sitemap.xml']) {
    for (const u of parseUrlset(await ask(`${HOST}/${map}`))) {
      if (u.alts?.en && u.alts?.ar) found.push([pathOf(u.alts.en), pathOf(u.alts.ar)]);
    }
  }
  const known = new Set(pairsOf(found, rows).flat()), left = want.filter((r) => !known.has(r.path) && !r.to);
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let r; (r = left.shift());) {
      const h = altsOf(await ask(HOST + r.path));
      if (h.en && h.ar) found.push([pathOf(h.en), pathOf(h.ar)]);
    }
  }));
  const pairs = pairsOf(found, rows), has = new Set(pairs.flat()), alone = want.filter((r) => !has.has(r.path));
  writeFileSync(
    at('twins-2026-12.txt'),
    [
      `# the same page in both languages, ${
        new Date().toISOString().slice(0, 10)
      }: ${pairs.length} pairs of the pages, the posts and the topics of ${HOST}`,
      `# in one language only: ${alone.filter((r) => r.lang === 'en').length} English and ${
        alone.filter((r) => r.lang === 'ar').length
      } Arabic`,
      '# English path\tArabic path',
      ...pairs.map((p) => p.join('\t')),
    ].join('\n') + '\n',
  );
  console.log(`${pairs.length} pairs; alone: ${alone.map((r) => `${r.lang} ${r.path}`).slice(0, 30).join(' · ')}`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
