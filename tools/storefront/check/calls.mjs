// What the code asks the browser and the machine for: HTML by hand, chance, moves, the clock, the network
// (rules G2, G12, G16, G17, G22, F10, F11, C7).
import { calledName, isCallOf, nameOf, rootOf } from './names.mjs';
import { lineOf, walk } from './parse.mjs';

const SINKS = new Set(['innerHTML', 'outerHTML', 'srcdoc']);
const SINK_CALLS = new Set(['insertAdjacentHTML', 'createContextualFragment', 'setHTMLUnsafe']);
const MOVES = new Set(['assign', 'replace', 'open']);
const SWAP = '/js/swap.js';

function htmlByHand(node, { file }) {
  if (file.path.startsWith('tools/')) return false;
  if (node.type === 'AssignmentExpression') return SINKS.has(nameOf(node.left));
  if (node.type === 'NewExpression') return calledName(node) === 'DOMParser' && !file.path.endsWith(SWAP);
  if (node.type !== 'CallExpression') return false;
  const whole = `${rootOf(node.callee)}.${calledName(node)}`;
  return SINK_CALLS.has(calledName(node)) || /^document\.write(ln)?$/.test(whole);
}

const isTextRun = (node) =>
  isCallOf(node, 'eval') ||
  (node.type === 'NewExpression' && calledName(node) === 'Function');

const isLocation = (left) =>
  nameOf(left) === 'location' ||
  (nameOf(left) === 'href' && /location/.test(nameOf(left.object)));

/** Where the page is sent, when this node sends it somewhere. */
function movesTo(node) {
  if (node.type === 'AssignmentExpression') {
    return isLocation(node.left) ? node.right : null;
  }
  if (node.type !== 'CallExpression' || !MOVES.has(calledName(node))) return null;
  const from = nameOf(node.callee.object);
  const opens = from === 'window' && calledName(node) === 'open';
  return from === 'location' || opens ? node.arguments[0] : null;
}

const isChecked = (to) => to.type === 'Literal' || calledName(to) === 'ownPath';
const movesBlindly = (node) => {
  const to = movesTo(node);
  return Boolean(to) && !isChecked(to);
};
const givesSignal = (one) => one.type === 'SpreadElement' || nameOf(one.key) === 'signal';
const hasSignal = (node) => node.arguments[1]?.properties?.some(givesSignal);
const waitsForever = (node, { file }) => file.server && isCallOf(node, 'fetch') && !hasSignal(node);

/** The day of this machine, or the day of London cut out of a stamp. */
function wrongDay(node) {
  if (node.type !== 'CallExpression') return false;
  if (/^get(Hours|Date|Day|Month|FullYear)$/.test(calledName(node))) return true;
  return /^(slice|substring)$/.test(calledName(node)) && calledName(node.callee.object ?? {}) === 'toISOString';
}

function swallowed(node, comments) {
  if (node.type !== 'CatchClause' || node.body.body.length) return false;
  const inside = comments.filter((one) => one.start > node.body.start && one.end < node.body.end);
  return !inside.some((one) => one.value.trim().split(/\s+/).length > 3);
}

const isLoud = (node, file) =>
  rootOf(node.callee) === 'console' && calledName(node) !== 'error' &&
  !file.path.startsWith('tools/');

// the doors a visitor reaches speak to the database by the names of its functions, never to a table. A bucket of the
// storage is no table: db.storage.from(…) is how its files are reached
const PUBLIC_DOOR = /^supabase\/functions\/(store-(checkout|account|upload|forms)\/|_shared\/store-)/;
const readsTable = (node, { file }) =>
  PUBLIC_DOOR.test(file.path) && node.type === 'CallExpression' && calledName(node) === 'from' &&
  nameOf(node.callee.object) !== 'storage' &&
  /^(db|deps|client|supabase)$/.test(rootOf(node.callee));

/** One line for each rule: when it is broken, its number, and the words. */
const RULES = [
  [htmlByHand, 'G2', 'HTML written by hand: textContent, or swap() of src/js/swap.js'],
  [isTextRun, 'G2', 'code made out of text'],
  [(node) => isCallOf(node, 'random', 'Math'), 'G16', 'Math.random can be guessed: crypto.getRandomValues'],
  [movesBlindly, 'G17', 'moves to an address nobody checked: ownPath(…)'],
  [waitsForever, 'F11', 'fetch with no time limit: signal'],
  [wrongDay, 'C7', "the machine's day, or London's: the shop's day is Cairo's"],
  [readsTable, 'G22', 'a table read from a public door: db.rpc() of a function that says what it gives'],
  [(node, { comments }) => swallowed(node, comments), 'F10', 'a failure swallowed with no reason'],
  [(node, { file }) => isLoud(node, file), 'G12', 'console: only a cleaned console.error'],
];

/** Every call and every assignment that asks for something from outside the file. */
export function callsOf({ file, tree, comments, report }) {
  if (file.test) return;
  walk(tree, (node) => {
    for (const [broken, rule, words] of RULES) {
      if (broken(node, { file, comments })) report(rule, lineOf(node), words);
    }
  });
}
