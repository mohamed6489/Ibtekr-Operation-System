// The title and the description Google has of every page that is not a product, and how many products a list shows
// (packages SF-006 and SF-008): the categories, the pages and the posts have words of their own, written in Rank
// Math, and nothing in the system holds them. A product has the site's template: its name, then the site's.
//
//   node tools/storefront/titles.mjs       reads the live site and rewrites tests/fixtures/titles-2026-12.txt
//
// A plain GET of each address of the link file but the products and the projects, four at a time (about twelve
// minutes); an address that did not answer is asked again at the end. No script of the site runs. Reads only.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HOST, plain, readFile } from './links-core.mjs';

const at = (f) => fileURLToPath(new URL(`../../tests/fixtures/${f}`, import.meta.url));
const UA = 'Mozilla/5.0 (compatible; storefront-inventory/1.0; read-only)';
export const WANTED = ['home', 'shop', 'category', 'brand', 'attribute', 'page', 'post', 'topic', 'store'];

/**
 * How many products a list says it has: «Showing 1–24 of 929 results» · «عرض 3 من كل النتائج» · one · none; null on a
 * page that is not a list.
 */
export function foundOf(html) {
  const line = String(html).match(/class="woocommerce-result-count"[^>]*>([\s\S]*?)<(?:span|\/p)/)?.[1];
  if (line == null) return /class="[^"]*woocommerce-no-products-found/.test(html) ? 0 : null;
  return /single|الوحيدة/.test(line)
    ? 1
    : Number(line.replace(/&#?\w+;/g, ' ').match(/\d+(?=\D*$)/)?.[0] ?? NaN) || null;
}
/** What one page says of itself: { title, description, index, found }. */
export function wordsOf(html) {
  const head = String(html).split(/<\/head>|<body/i)[0],
    meta = (n) => plain(head.match(new RegExp(`<meta name="${n}" content="([^"]*)"`, 'i'))?.[1] ?? '');
  return {
    title: plain(head.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? ''),
    description: meta('description'),
    index: !/noindex/i.test(meta('robots')),
    found: foundOf(html),
  };
}
/** The site's template: a name, then the site's name. Such a title is not written: whoever has the name has it. */
export const templated = (title, name, lang) => title === `${name} - ${lang === 'ar' ? 'ابتكر كلوب' : 'Ibtekr club'}`;
export const lineOf = (r) =>
  [r.path, r.index ? 'index' : 'noindex', String(r.found ?? '-'), r.title || '-', r.description || '-'].map((x) =>
    x.replace(/[\t\n]+/g, ' ')
  ).join('\t');
export const readTitles = (text) =>
  String(text).split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
    const [path, index, found, title, description] = l.split('\t');
    return {
      path,
      index: index === 'index',
      found: found === '-' ? null : Number(found),
      title: title === '-' ? null : title,
      description: description === '-' ? null : description,
    };
  });

async function main() {
  const rows = readFile(readFileSync(at('urls-2026-12.txt'), 'utf8')).rows.filter((r) =>
      WANTED.includes(r.kind) && r.status === 200
    ),
    done = new Map(),
    t0 = Date.now();
  for (let turn = 1; turn <= 3 && done.size < rows.length; turn++) {
    const left = rows.filter((r) => !done.has(r.path));
    await Promise.all([1, 2, 3, 4].map(async () => {
      for (let r; (r = left.shift());) {
        const a = await fetch(HOST + r.path, {
          headers: { 'User-Agent': UA },
          redirect: 'manual',
          signal: AbortSignal.timeout(40000),
        }).catch(() => null);
        // a refusal is the end of the run
        if (a && [403, 429].includes(a.status)) throw new Error(`the site said ${a.status}: stopping`);
        if (a?.status === 200) {
          done.set(r.path, { path: r.path, ...wordsOf(await a.text()) });
          if (done.size % 200 === 0) {
            console.log(`${done.size} of ${rows.length}, ${Math.round((Date.now() - t0) / 1000)} s`);
          }
        } else await a?.body?.cancel();
      }
    }));
  }
  const kept = rows.filter((r) => done.has(r.path)).map((r) => ({ ...r, ...done.get(r.path) })),
    own = kept.filter((r) => !templated(r.title, r.name, r.lang));
  writeFileSync(
    at('titles-2026-12.txt'),
    [
      `# what Google reads of ${kept.length} pages of ${HOST}, ${
        new Date().toISOString().slice(0, 10)
      }: all but the products (their title is the template: the name - Ibtekr club / ابتكر كلوب)`,
      `# ${own.length} have a title of their own, ${kept.filter((r) => r.description).length} a description, ${
        kept.filter((r) => r.found === 0).length
      } are lists with nothing in them; did not answer: ${rows.length - kept.length}`,
      '# path\tindex\tproducts shown\ttitle\tdescription',
      ...kept.map(lineOf),
    ].join('\n') + '\n',
  );
  console.log(`${kept.length} of ${rows.length}: ${own.length} with a title of their own`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
