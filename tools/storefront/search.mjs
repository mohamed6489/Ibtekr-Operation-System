// What a customer finds when he types (package storefront-0): the usual spellings and names of the same thing, in groups, with
// how many products the Arabic site's search box gives for each. The new search is held to these groups: any word of one finds
// at least what the group's best word finds here.
//
//   node tools/storefront/search.mjs            asks the site again and rewrites the numbers of tests/fixtures/search-2026-12.json
//   node tools/storefront/search.mjs --lines    prints the groups as FiboSearch's «Synonyms» box takes them: a group a line
//
// One request of the search box per word, three at a time. Reads only.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FILE = fileURLToPath(new URL('../../tests/fixtures/search-2026-12.json', import.meta.url));
const BOX = '/wp-content/plugins/ajax-search-for-woocommerce-premium/includes/Engines/TNTSearchMySQL/Endpoints/search.php';
const UA = 'Mozilla/5.0 (compatible; storefront-inventory/1.0; read-only)';

/** The words of a group that find less than a tenth of what its best word finds. */
export const lostIn = (group) => { const best = Math.max(...Object.values(group)); return Object.keys(group).filter((w) => group[w] * 10 < best); };
/** The box's own form: one group per line, a Latin comma between its words. */
export const linesOf = (groups) => groups.map((g) => Object.keys(g).join(', ')).join('\n');
/** The file, one group per line, so a change of a number is a change of one line. */
export const textOf = (d) => `{\n${['taken', 'site', 'lang'].map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(d[k])}`).join(',\n')},\n  "groups": [\n${d.groups.map((g) => '    ' + JSON.stringify(g).replace(/":(?=\d)/g, '": ').replace(/,"/g, ', "')).join(',\n')}\n  ]\n}\n`;

async function countOf(site, lang, word) {
  const r = await fetch(`${site}${BOX}?s=${encodeURIComponent(word)}&l=${lang}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (r.status !== 200) throw new Error(`the search box said ${r.status}`); // a refusal is the end of the run, not something to go around
  const { total } = await r.json(); if (!Number.isInteger(total)) throw new Error('the search box gave no number');
  return total;
}

async function main() {
  const d = JSON.parse(readFileSync(FILE, 'utf8'));
  if (process.argv.includes('--lines')) return console.log(linesOf(d.groups));
  const words = d.groups.flatMap((g, i) => Object.keys(g).map((w) => [i, w])), left = [...words];
  await Promise.all([1, 2, 3].map(async () => { for (let x; (x = left.shift());) d.groups[x[0]][x[1]] = await countOf(d.site, d.lang, x[1]); }));
  d.taken = new Date().toISOString().slice(0, 10); writeFileSync(FILE, textOf(d));
  console.log(`${words.length} words in ${d.groups.length} groups; ${d.groups.flatMap(lostIn).length} find less than a tenth of what their group does`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
