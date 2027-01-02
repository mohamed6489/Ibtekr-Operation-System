// What a customer finds when he types (package storefront-0): the words people write for the same thing, in groups.
// The truth is the shop's own product names (tests/fixtures/urls-2026-12.txt): `named` = the Arabic products whose
// name holds a word of the group. The new search is held to it — ANY word of a group finds every one of them, and its
// first page holds nothing else.
//
// Beside each word, what the live Arabic site's box did with it: [the number it counts, how many of the first
// products it shows are of the group, how many it shows]. Its number is not how much it finds: a word it does not
// know it answers with words that look like it («فاظة» → a cushion, a mirror, a purse, «319 results»). It asks
// nothing under three letters.
//
//   node tools/storefront/search.mjs            asks the site again and rewrites the numbers of tests/fixtures/search-2026-12.json
//   node tools/storefront/search.mjs --lines    prints the groups as FiboSearch's «Synonyms» box takes them: a group a line
//
// One request of the search box per word, three at a time. Reads only.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const at = (f) => fileURLToPath(new URL(`../../tests/fixtures/${f}`, import.meta.url));
const FILE = at('search-2026-12.json'), LINKS = at('urls-2026-12.txt');
const BOX =
  '/wp-content/plugins/ajax-search-for-woocommerce-premium/includes/Engines/TNTSearchMySQL/Endpoints/search.php';
const UA = 'Mozilla/5.0 (compatible; storefront-inventory/1.0; read-only)';

/**
 * The letters people mix up made one (أ إ آ ٱ → ا, ؤ → و, ئ → ي, ة → ه, ى → ي, é → e, no marks), a number apart from
 * the word it is stuck to («2مكرمية»), the words apart by one space.
 */
export const plain = (s) =>
  String(s).normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '').normalize('NFC').toLowerCase()
    .replace(/ٱ/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/(\p{N})(?=\p{L})|(\p{L})(?=\p{N})/gu, '$& ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/**
 * Is the word (or the words in a row) in the name: a whole word, alone or with what Arabic glues before it (ال · بال ·
 * وال · لل · و · ب · ل).
 */
export const holds = (name, word) =>
  new RegExp(`(?:^| )(?:[وبلك]?ال|لل|[وبل])?${plain(word).replace(/ ال/g, ' ').split(' ').join(' (?:ال)?')}(?: |$)`)
    .test(plain(name));
export const namedWith = (names, words) => names.filter((n) => words.some((w) => holds(n, w)));
/** The names of the Arabic products in the links file. */
export const arabicNames = (text) =>
  text.split('\n').map((l) => l.split('\t')).filter((r) => r[1] === 'product' && r[2] === 'ar').map((r) => r[7]);
/** The words of a group for which the box shows nothing of the group first: no product, or others. */
export const blindIn = (group) => Object.keys(group.words).filter((w) => !group.words[w][1]);
/** The words whose number is under half of the products named so: at best they find that many. */
export const fewIn = (group) => Object.keys(group.words).filter((w) => group.words[w][0] * 2 < group.named);
/** The box's own form: one group per line, a Latin comma between its words. */
export const linesOf = (groups) => groups.map((g) => Object.keys(g.words).join(', ')).join('\n');
/** The file, one group per line, so a change of a number is a change of one line. */
export const textOf = (d) =>
  `{\n${
    ['taken', 'site', 'lang'].map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(d[k])}`).join(',\n')
  },\n  "groups": [\n${
    d.groups.map((g) =>
      `    {"named": ${g.named}, "words": {${
        Object.entries(g.words).map(([w, n]) => `${JSON.stringify(w)}: [${n.join(', ')}]`).join(', ')
      }}}`
    ).join(',\n')
  }\n  ]\n}\n`;

async function askBox(site, lang, word, words) {
  if ([...word].length < 3) return [0, 0, 0];
  const r = await fetch(`${site}${BOX}?s=${encodeURIComponent(word)}&l=${lang}`, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(20000),
  });
  // a refusal is the end of the run, not something to go around
  if (r.status !== 200) throw new Error(`the search box said ${r.status}`);
  const { total, suggestions } = await r.json();
  if (!Number.isInteger(total)) throw new Error('the search box gave no number');
  const shown = (suggestions ?? []).filter((s) => s.post_id).map((s) =>
    String(s.value ?? '').replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, ' ')
  );
  return [total, namedWith(shown, words).length, shown.length];
}

async function main() {
  const d = JSON.parse(readFileSync(FILE, 'utf8'));
  if (process.argv.includes('--lines')) return console.log(linesOf(d.groups));
  const names = arabicNames(readFileSync(LINKS, 'utf8')),
    left = d.groups.flatMap((g) => Object.keys(g.words).map((w) => [g, w])),
    all = left.length;
  for (const g of d.groups) g.named = namedWith(names, Object.keys(g.words)).length;
  await Promise.all([1, 2, 3].map(async () => {
    for (let x; (x = left.shift());) x[0].words[x[1]] = await askBox(d.site, d.lang, x[1], Object.keys(x[0].words));
  }));
  d.taken = new Date().toISOString().slice(0, 10);
  writeFileSync(FILE, textOf(d));
  console.log(
    `${all} words in ${d.groups.length} groups: ${
      d.groups.flatMap(fewIn).length
    } find under half of the products named so, and for ${
      d.groups.flatMap(blindIn).length
    } the box shows nothing of the group first`,
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
