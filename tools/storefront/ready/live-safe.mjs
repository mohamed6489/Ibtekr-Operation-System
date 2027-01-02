// The system is live: a merge puts its screens up at once, and its functions are deployed by anyone, days before the
// migrations of this package are applied. So what exists already has to work with them and without them. What exists is
// what main has (tree.live): a file the shop itself added, and nobody runs yet, is not asked about here.
import { lineAt } from './tree.mjs';

const LIVE = /^(app\/(js|index\.html)|supabase\/functions\/)/;
const SHARED = /^supabase\/functions\/_shared\/[\w-]+\.(js|ts)$/;
const TEST = /(_test\.ts|\.test\.mjs|\/_test\/)/;
const EXPORT = /export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+([A-Za-z_$][\w$]*)/g;
const EXPORTS = /export\s*\{([^}]*)\}/g;
const CALLED = /\.rpc\(\s*['"]([a-z_]\w*)['"]/g;
const SAID = /before the migration:/i;

function namesOut(text) {
  const names = [...text.matchAll(EXPORT)].map((hit) => hit[1]);
  const lists = [...text.matchAll(EXPORTS)].flatMap((hit) =>
    hit[1].split(',').map((one) => one.trim().split(/\s+as\s+/).pop())
  );
  return new Set([...names, ...lists].filter(Boolean));
}

/** The files this package changes that run today. */
const livesOf = (tree, kind) => tree.changed.filter((path) => kind.test(path) && tree.live.before(path) !== null);

/** A file others import keeps every name it gives. */
function exportsKept(tree, report) {
  for (const path of livesOf(tree, SHARED)) {
    const now = namesOut(tree.now(path));
    const lost = [...namesOut(tree.live.before(path))].filter((name) => !now.has(name));
    if (lost.length) report(path, 1, `no longer gives ${lost.join(' · ')}: other functions import them`);
  }
}

const STRINGS = /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*((?:(['"`])[^'"`]*\3\s*\+?\s*)+)/g;
const ASKED =
  /\.from\(\s*['"]([a-z_]\w*)['"]\s*\)(?:(?!\.from\()[\s\S]){0,400}?\.select\(\s*([^)]*(?:\([^)]*\)[^)]*)*)\)/g;
// a list of columns kept in a name and used elsewhere: 'id, number, status'
const LIST = /(['"`])((?:[a-z_][a-z0-9_]*\s*,\s*){2,}[a-z_][a-z0-9_]*)\s*,?\s*\1/g;
const wordsOf = (text) => [...text.matchAll(/[a-z_][a-z0-9_]*/g)].map((hit) => hit[0]);

/** What a text asks for, as [what, table, where]: a column ('' = of a list kept in a name), or a function (null). */
function asksOf(text) {
  const named = new Map([...text.matchAll(STRINGS)].map((hit) => [hit[1], hit[2]]));
  const asks = [];
  for (const hit of text.matchAll(ASKED)) {
    const quoted = hit[2].match(/^\s*(['"`])[^'"`]*\1/)?.[0] ?? named.get(hit[2].trim()) ?? '';
    for (const column of wordsOf(quoted)) asks.push([column, hit[1], hit.index]);
  }
  for (const hit of text.matchAll(LIST)) for (const column of wordsOf(hit[2])) asks.push([column, '', hit.index]);
  for (const hit of text.matchAll(CALLED)) asks.push([hit[1], null, hit.index]);
  return asks;
}

/** What the migrations of main say about each table or view: every word of its making and of each change to it. */
function schemaOf(tree) {
  const text = tree.live.held.filter((one) => /^supabase\/migrations\/.*\.sql$/.test(one)).map(tree.live.before)
    .join('\n');
  const of = new Map();
  const ABOUT =
    /(?:create\s+table(?:\s+if\s+not\s+exists)?|alter\s+table(?:\s+if\s+exists)?(?:\s+only)?|create(?:\s+or\s+replace)?\s+view)\s+(?:public\.)?([a-z_]\w*)([\s\S]*?);/gi;
  for (const hit of text.matchAll(ABOUT)) {
    of.set(hit[1], new Set([...(of.get(hit[1]) ?? []), ...wordsOf(hit[2].toLowerCase())]));
  }
  return { has: (name) => new RegExp(`\\b${name}\\b`).test(text), columns: (table) => of.get(table) ?? null };
}

const rowAt = (text, at, up = 0) => text.split('\n')[lineAt(text, at) - 1 - up] ?? '';
const isSaid = (text, at) => SAID.test(rowAt(text, at)) || SAID.test(rowAt(text, at, 1));

/** Code that runs today asks the database only for what the database has today. */
function asksWhatIsThere(tree, report) {
  const schema = schemaOf(tree);
  const isThere = (name, table) => {
    const columns = table && schema.columns(table);
    return columns ? columns.has(name) : schema.has(name);
  };
  for (const path of livesOf(tree, LIVE).filter((one) => !TEST.test(one))) {
    const text = tree.now(path);
    // a question the base asked already is not this package's
    const old = new Set(asksOf(tree.before(path)).map(([name, table]) => `${table}.${name}`));
    const said = new Set();
    for (const [name, table, at] of asksOf(text)) {
      const key = `${table}.${name}`;
      if (old.has(key) || said.has(name) || isThere(name, table) || isSaid(text, at)) continue;
      said.add(name);
      const what = table === null ? `${name}()` : `${table || 'the column'} ${name}`;
      report(path, lineAt(text, at), `asks the live database for ${what}, and no migration on main makes it`);
    }
  }
}

/** The system's pages are plain scripts that stand before the last blocks: a later one has no place to be drawn in. */
function pagesInPlace(tree, report) {
  const path = 'app/index.html';
  if (!tree.changed.includes(path)) return;
  const text = tree.now(path);
  const shell = text.indexOf('js/blocks/28-app.js');
  const old = tree.before(path);
  for (const hit of text.matchAll(/<script\b([^>]*)src="([^"]+)"[^>]*>/g)) {
    if (old.includes(`src="${hit[2]}"`)) continue;
    if (/type\s*=\s*"module"/.test(hit[0])) {
      report(path, lineAt(text, hit.index), `${hit[2]} is a module: a plain script`);
    }
    if (hit.index > shell) {
      report(path, lineAt(text, hit.index), `${hit[2]} stands after 28-app.js: the sign-in breaks`);
    }
  }
}

/** What this package does to the system that is running today. */
export function liveSafe(tree, report) {
  exportsKept(tree, report);
  asksWhatIsThere(tree, report);
  pagesInPlace(tree, report);
}
