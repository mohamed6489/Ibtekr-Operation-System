// A function the system already has is written again from its LAST text, so nothing another feature put in it is lost.
// (0452 once wrote the map of «امسح كل حاجة» from a text months old, and the tables of ten features fell out of it.)
// And a function of the shop has one text, in its own file, as long as no migration of the shop is on the live system:
// 26 of them had been written again in a later package, and a repair of the first text would have changed nothing.
import { lineAt } from './tree.mjs';

const MIGRATIONS = /^supabase\/migrations\/\d+_[\w-]+\.sql$/;
const OPEN = /\/\d+_(storefront_mirror|maker_book|sf_|shop_)\w*\.sql$/; // the shop's: written, and not applied yet
const START = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z_]\w*)\s*\(/gi;
const WORD = /'[^'\n]{2,80}'|[a-z_][a-z0-9_]{2,}/gi;
const plain = (text) => text.replace(/--[^\n]*/g, '');
// the words of the language itself, and the names a function gives its own arguments and variables
const OF_SQL = /^(sql|plpgsql|declare|begin|end|language|stable|immutable|volatile|strict|parallel|safe|[pv]_\w+)$/;

/** Every function a migration writes: its name, where, and its whole text. */
function functionsOf(text) {
  return [...text.matchAll(START)].map((hit) => {
    const rest = text.slice(hit.index);
    const quote = rest.match(/\$[a-z_]*\$/i)?.[0];
    const open = quote ? rest.indexOf(quote) : 0;
    const shut = quote ? rest.indexOf(quote, open + quote.length) : rest.indexOf(';');
    return { name: hit[1].toLowerCase(), line: lineAt(text, hit.index), text: rest.slice(0, shut) };
  });
}

/** The last text of each function among these migrations, in the order they are applied. */
function lastOf(paths, read) {
  const last = new Map();
  for (const path of [...paths].sort()) {
    for (const one of functionsOf(plain(read(path)))) last.set(one.name, { ...one, path });
  }
  return last;
}

const wordsOf = (text) =>
  new Set((text.match(WORD) ?? []).map((one) => one.toLowerCase()).filter((one) => !OF_SQL.test(one)));

/** The migrations that changed a function in place after its last whole text (pg_get_functiondef, replace, execute). */
function patchesOf(tree, name, after) {
  const asked = new RegExp(`pg_get_functiondef\\(\\s*'(?:public\\.)?${name}\\b`, 'i');
  return tree.held.filter((path) => MIGRATIONS.test(path) && path > after && asked.test(tree.before(path)));
}

/** The author said what is taken out and why: `-- <name>() loses <what>: <why>`. */
const isSaid = (text, name) => new RegExp(`--\\s*${name}\\(\\)\\s+loses\\s+\\S+`, 'i').test(text);

const numberOf = (path) => path.slice(20, 24);

/** What is wrong with a second text of a function, or nothing. */
function wrongOf(tree, one, old) {
  if (OPEN.test(old.path)) return `has its text in ${numberOf(old.path)}, and no one applied it: change it there`;
  const patches = tree.held.includes(old.path) ? patchesOf(tree, one.name, old.path) : [];
  if (patches.length) {
    const some = patches.slice(-3).map(numberOf).join(' · ');
    return `was changed in place ${patches.length} times since its last text (${some}): patch it so`;
  }
  const kept = wordsOf(one.text);
  const lost = [...wordsOf(old.text)].filter((word) => !kept.has(word));
  if (!lost.length) return null;
  return `lost ${lost.length} words of its last text (${numberOf(old.path)}): ${lost.slice(0, 6).join(' ')}`;
}

/**
 * What a rewritten function lost of its last text.
 * @param {object} tree from treeOf()
 * @param {(path: string, line: number, words: string) => void} report
 */
export function sqlKept(tree, report) {
  const mine = [...tree.added, ...tree.changed].filter((path) => MIGRATIONS.test(path)).sort();
  const last = lastOf(tree.held.filter((path) => MIGRATIONS.test(path)), tree.before);
  for (const path of mine) {
    const text = tree.now(path);
    for (const one of functionsOf(plain(text))) {
      const old = last.get(one.name);
      last.set(one.name, { ...one, path });
      if (!old || old.path === path || isSaid(text, one.name)) continue;
      const words = wrongOf(tree, one, old);
      if (words) report(path, one.line, `${one.name}() ${words}`);
    }
  }
}
