// A name in a style sheet is there, and it means one thing. A colour asked for by a name nobody wrote takes its whole
// line with it and the browser says nothing: the field of the phone lost its border that way, and a mistake lost its
// red. And a class that two sheets of the shop write has the looks of the one that came last: the footer was drawn over
// the results of a search.
import { beyond, lineAt } from './tree.mjs';

const SHEET = /^(app\/css|storefront\/src\/css)\/[\w-]+\.css$/;
const OF_THE_SHOP = /^storefront\/src\/css\//;
const SCRIPT = /^(app\/js\/(?!vendor\/)|storefront\/(?!public\/)).*\.js$/;
const USED = /var\(\s*(--[\w-]+)\s*(,\s*(?:#|rgb|hsl))?(,)?/g;
const OWN = /(?:^|[},])\s*((?:\.sf-[\w-]+\s*,\s*)*\.sf-[\w-]+)\s*\{/g;
const plain = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (one) => one.replace(/[^\n]/g, ' '));
const nameOf = (path) => path.split('/').at(-1);

/** Every name a sheet declares, and every one a script gives a value while the page runs. */
function namesOf(tree) {
  const all = new Set();
  for (const path of new Set([...tree.held, ...tree.added])) {
    const isSheet = SHEET.test(path);
    if (!isSheet && !SCRIPT.test(path)) continue;
    const text = tree.now(path) ?? '';
    for (const [, name] of text.matchAll(isSheet ? /(--[\w-]+)\s*:/g : /(--[a-z][\w-]*)/g)) all.add(name);
  }
  return all;
}

/** The names a sheet asks for and nobody wrote, as [line, words]. A spare token is an answer; a spare colour is not. */
function lostIn(text, names) {
  const lost = [...text.matchAll(USED)].filter(([, name, colour, spare]) => !names.has(name) && (colour || !spare));
  return lost.map((hit) => {
    const words = hit[2] ? 'a colour written by hand is drawn' : 'the browser drops the whole line';
    return [lineAt(text, hit.index), `${hit[1]} is written nowhere: ${words}`];
  });
}

/** The classes a sheet gives a rule of their own, as [class, line]. */
const ownIn = (text) =>
  [...text.matchAll(OWN)].flatMap((hit) =>
    hit[1].split(',').map((one) => one.trim()).map((one) => [one, lineAt(text, hit.index + hit[0].indexOf(one))])
  );

/** Every class of the shop that has a rule of its own: its sheets, and the first line in each. */
function ownersOf(tree) {
  const owners = new Map();
  const sheets = [...new Set([...tree.held, ...tree.added])].filter((path) => OF_THE_SHOP.test(path)).sort();
  for (
    const [path, [name, line]] of sheets.flatMap((path) => ownIn(plain(tree.now(path) ?? '')).map((one) => [path, one]))
  ) {
    const places = owners.get(name) ?? new Map();
    owners.set(name, places.has(path) ? places : places.set(path, line));
  }
  return owners;
}

/** Does every name in the sheets of this package exist, and mean one thing? */
export function styleNames(tree, report) {
  const mine = [...tree.added, ...tree.changed].filter((path) => SHEET.test(path));
  if (!mine.length) return;
  const names = namesOf(tree);
  const read = (text) => lostIn(plain(text), names);
  for (const path of mine) beyond(tree, path, read, report);
  for (const [name, sheets] of ownersOf(tree)) {
    const paths = [...sheets.keys()];
    const last = paths.findLast((path) => mine.includes(path));
    if (paths.length < 2 || !last) continue;
    const others = paths.filter((path) => path !== last).map(nameOf).join(' · ');
    report(last, sheets.get(last), `${name} has a rule of its own in ${others} too: another name, or one shared sheet`);
  }
}
