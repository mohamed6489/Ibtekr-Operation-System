// A question to the database is asked by the names the database knows. The host looks for a function with exactly these
// arguments: one letter off is a 404, and what the customer sees is «One moment». Every call is read here against the
// last text of its function. (sf_list was asked without `ask` on six pages, and the way out of an account called
// shop_session_end by a name it does not have: nobody saw it, because every test answered with a fake of its own.)
import { lineAt } from './tree.mjs';

const MIGRATIONS = /^supabase\/migrations\/\d+_[\w-]+\.sql$/;
const CODE = /^(storefront\/(?!public\/)|supabase\/functions\/|app\/js\/(?!vendor\/)|design\/js\/).*\.(js|mjs|ts)$/;
const A_TEST = /_test\.ts$/;
const MADE = /(create\s+(?:or\s+replace\s+)?|drop\s+)function\s+(?:if\s+exists\s+)?(?:public\.)?([a-z_]\w*)\s*(\(?)/gi;
const ASKED = /\b(?:rpc\(\s*'([a-z_]\w*)'|(?:read|readCached)\(\s*(?:[\w.]+\s*,\s*)?'((?:sf|shop)_\w*)')\s*([,)])\s*/g;
// what load() of a page gives: { list: ['sf_list', { ask }], links: ['sf_links'] }; a bare list of names asks nothing
const LOADED = /(?:\[\s*'((?:sf|shop)_\w*)'\s*(,)(?!\s*['"])\s*|:\s*\[\s*'((?:sf|shop)_\w*)'\s*(\]))/g;
const STRING = /'[^']*'|"[^"]*"|`[^`]*`/g;
const LONG = 8000; // letters read of one list of arguments: no question is longer

/** What stands between a bracket and the one that shuts it, cut at its own commas. */
function partsOf(text, open) {
  const near = text.slice(open, open + LONG);
  const bare = near.replace(STRING, (one) => '_'.repeat(one.length)); // a comma in a string is not one
  const parts = [];
  let deep = 0, from = 1;
  for (const { 0: sign, index } of bare.matchAll(/[()[\]{},]/g)) {
    if ('([{'.includes(sign)) deep += 1;
    else if (sign !== ',') deep -= 1;
    if (deep > 1 || (sign !== ',' && deep === 1)) continue; // inside one of the arguments
    parts.push(near.slice(from, index));
    from = index + 1;
    if (!deep) break;
  }
  return parts.map((one) => one.trim()).filter(Boolean);
}

/** An argument of a function as its caller knows it: its name, and whether it may be left out. */
function argumentOf(text) {
  const [, mode, name, rest] = /^(?:(in|out|inout|variadic)\s+)?"?([a-z_]\w*)"?(\s+[\s\S]+)?$/i.exec(text) ?? [];
  if (!rest || /^out$/i.test(mode ?? '')) return null;
  return { name: name.toLowerCase(), free: /\bdefault\b|=/i.test(rest) };
}

/** The functions the migrations leave behind: every signature of each name, a dropped one forgotten. */
function signaturesOf(tree) {
  const all = new Map();
  const paths = [...new Set([...tree.held, ...tree.added])].filter((path) => MIGRATIONS.test(path)).sort();
  for (const path of paths) {
    const text = (tree.now(path) ?? '').replace(/--[^\n]*/g, '');
    for (const hit of text.matchAll(MADE)) {
      const name = hit[2].toLowerCase();
      const parts = hit[3] ? partsOf(text, hit.index + hit[0].length - 1) : null;
      const others = all.get(name) ?? [];
      if (/^create/i.test(hit[1])) all.set(name, [...others, (parts ?? []).map(argumentOf).filter(Boolean)]);
      // a dropped one is named by its types: the ones with another number of arguments stay
      else all.set(name, parts ? others.filter((takes) => takes.length !== parts.length) : []);
    }
  }
  return all;
}

/** The names a call gives, or null when they cannot be read where the question is asked. */
function givenOf(text, at, sign) {
  if (sign !== ',') return { names: [], whole: true };
  if (text[at] !== '{') return null;
  const parts = partsOf(text, at);
  const names = parts.map((one) => /^['"]?([\w$]+)['"]?\s*(?::|$)/.exec(one)?.[1]).filter(Boolean);
  return { names, whole: !parts.some((one) => one.startsWith('...')) };
}

const fits = (takes, { names, whole }) =>
  names.every((name) => takes.some((one) => one.name === name)) &&
  (!whole || takes.every((one) => one.free || names.includes(one.name)));

/** What is wrong with one call, or nothing. */
function wrongOf(name, given, signatures) {
  if (!signatures?.length) return `asks ${name}(), and no migration makes it`;
  if (!given) return `asks ${name}() with names nobody can read here: write them out where it is asked`;
  if (signatures.some((takes) => fits(takes, given))) return null;
  const takes = signatures.at(-1).map((one) => one.name + (one.free ? '?' : '')).join(', ');
  return `asks ${name}(${given.names.join(', ')}); it takes (${takes})`;
}

/** Every call in a text, with what is wrong with it. */
function callsOf(text, all) {
  const asked = [...text.matchAll(ASKED)].map((hit) => ({ hit, name: hit[1] ?? hit[2], sign: hit[3] }));
  const loaded = [...text.matchAll(LOADED)].map((hit) => ({ hit, name: hit[1] ?? hit[3], sign: hit[2] ?? hit[4] }));
  return [...asked, ...loaded].map(({ hit, name, sign }) => {
    const given = givenOf(text, hit.index + hit[0].length, sign);
    return { line: lineAt(text, hit.index), words: wrongOf(name, given, all.get(name)) };
  }).filter((one) => one.words);
}

/**
 * The questions of this package the database would not understand.
 * @param {object} tree from treeOf()
 * @param {(path: string, line: number, words: string) => void} report
 */
export function askedByName(tree, report) {
  const all = signaturesOf(tree);
  for (const path of [...tree.added, ...tree.changed].filter((one) => CODE.test(one) && !A_TEST.test(one)).sort()) {
    const old = new Set(callsOf(tree.before(path) ?? '', all).map((one) => one.words));
    for (const { line, words } of callsOf(tree.now(path), all)) if (!old.has(words)) report(path, line, words);
  }
}
