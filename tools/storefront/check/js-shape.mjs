// The shape of the code (rules F and O2): what makes a file read from top to bottom the first time.
import { childrenOf, isFunction, lineOf, walk } from './parse.mjs';

const MOST = {
  line: 120,
  wordsLine: 200,
  file: 300,
  testFile: 500,
  body: 40,
  testBody: 80,
  args: 4,
  deep: 3,
  ways: 10,
};
const LONG_BY_NATURE = /https?:\/\/\S{50,}|\bd="[^"]{50,}"|\/[^/\s]{70,}\//;
const WAYS = new Set([
  'IfStatement',
  'ConditionalExpression',
  'LogicalExpression',
  'ForStatement',
  'ForOfStatement',
  'ForInStatement',
  'WhileStatement',
  'DoWhileStatement',
  'CatchClause',
]);
const BLOCKS = new Set([
  'IfStatement',
  'ForStatement',
  'ForOfStatement',
  'ForInStatement',
  'WhileStatement',
  'DoWhileStatement',
  'TryStatement',
  'SwitchStatement',
]);
const LEAVES = new Set(['ReturnStatement', 'ThrowStatement', 'ContinueStatement', 'BreakStatement']);

/** The lines and the length of the file (F1, O2). */
export function linesOf({ file, text, report }) {
  const rows = text.split('\n');
  const most = file.layer === 'words' ? MOST.wordsLine : MOST.line;
  rows.forEach((row, i) => {
    if (row.length <= most || LONG_BY_NATURE.test(row)) return;
    report('F1', i + 1, `line of ${row.length} characters (most is ${most})`);
  });
  const lines = rows.length - 1;
  const top = file.test ? MOST.testFile : MOST.file;
  if (lines > top) report('O2', 1, `file of ${lines} lines (most is ${top}): split it by what it does`);
}

/** How many ways there are through one function, without the functions inside it. */
function waysIn(node) {
  let ways = 1;
  const look = (inner) => {
    if (inner !== node && isFunction(inner)) return;
    if (WAYS.has(inner.type) || (inner.type === 'SwitchCase' && inner.test)) ways += 1;
    childrenOf(inner).forEach(look);
  };
  look(node);
  return ways;
}

const isElseIf = (parent, child) => child.type === 'IfStatement' && child === parent.alternate;

/** How deep the blocks go in one function: `else if` is the same step, not one more. */
function depthIn(node) {
  let deepest = 0;
  const look = (inner, depth) => {
    if (inner !== node && isFunction(inner)) return;
    deepest = Math.max(deepest, depth);
    for (const child of childrenOf(inner)) {
      look(child, BLOCKS.has(child.type) && !isElseIf(inner, child) ? depth + 1 : depth);
    }
  };
  look(node, 0);
  return deepest;
}

function oneFunction(node, file, report) {
  const say = (words) => report('F2', lineOf(node), words);
  const lines = node.loc.end.line - node.loc.start.line + 1;
  const most = file.test ? MOST.testBody : MOST.body;
  if (lines > most) say(`function of ${lines} lines (most is ${most})`);
  if (node.params.length > MOST.args) say(`${node.params.length} arguments (most is ${MOST.args}): take one object`);
  const ways = waysIn(node);
  if (ways > MOST.ways) say(`${ways} ways through one function (most is ${MOST.ways})`);
  const deep = depthIn(node);
  if (deep > MOST.deep) say(`blocks ${deep} deep (most is ${MOST.deep}): return early`);
}

function twoOnALine(node, report) {
  const body = node.type === 'SwitchCase' ? node.consequent : node.body;
  if (!Array.isArray(body)) return;
  for (let i = 1; i < body.length; i += 1) {
    const same = body[i].type !== 'EmptyStatement' && lineOf(body[i]) === body[i - 1].loc.end.line;
    if (same) report('F3', lineOf(body[i]), 'two statements on one line');
  }
}

const isNull = (node) => node.type === 'Literal' && node.value === null;
const isFlag = (node) => node.type === 'Literal' && typeof node.value === 'boolean';

function insideAnother(node, above) {
  const last = above.findLastIndex((one) => one.type === 'ConditionalExpression');
  return last >= 0 && !above.slice(last).some(isFunction);
}

function leavesBefore(node) {
  if (!node.alternate) return false;
  const last = node.consequent.type === 'BlockStatement' ? node.consequent.body.at(-1) : node.consequent;
  return Boolean(last) && LEAVES.has(last.type);
}

const bareFlags = (node) => node.arguments.filter(isFlag).length > 1;
const looseEqual = (node) => /^[=!]=$/.test(node.operator) && !isNull(node.left) && !isNull(node.right);

/** One line for each small rule: the kind of node, when it is broken, its number, and the words. */
const SMALL = [
  ['ConditionalExpression', insideAnother, 'F4', 'a ? : inside a ? :'],
  ['VariableDeclaration', (node) => node.kind === 'var', 'F6', 'var: use const, or let'],
  ['BinaryExpression', looseEqual, 'F7', '== changes the kind before it compares: use ==='],
  ['IfStatement', leavesBefore, 'F12', 'else after a return: drop the else'],
  ['CallExpression', bareFlags, 'F15', 'two bare true/false in one call: name them'],
];

function smallThings(node, above, report) {
  for (const [type, broken, rule, words] of SMALL) {
    if (node.type === type && broken(node, above)) report(rule, lineOf(node), words);
  }
}

const SAYS_ENOUGH = /^(..+|[ij_])$/;

function shortNames(node, above, report) {
  if (!isFunction(node) && node.type !== 'VariableDeclarator') return;
  const small = isFunction(node) && node.loc.start.line === node.loc.end.line;
  if (small || above.slice(-2).some((one) => one.type.startsWith('For'))) return;
  const names = isFunction(node) ? node.params : [node.id];
  for (const { type, name, loc } of names) {
    if (type !== 'Identifier' || SAYS_ENOUGH.test(name)) continue;
    report('F5', loc.start.line, `"${name}" says nothing: its whole name`);
  }
}

/**
 * The one function a shared rule is written inside, `(function (root) { … })(globalThis)`, when the file holds nothing
 * else. It is the file, not a function in it: its length is O2's, and every function inside it is measured like any
 * other. `null` = the file has none.
 */
function wrapperOf(tree) {
  const body = tree.body.filter((node) => !node.directive);
  const only = body.length === 1 && body[0].type === 'ExpressionStatement' ? body[0].expression : null;
  return only?.type === 'CallExpression' && isFunction(only.callee) ? only.callee : null;
}

const DECLARES = /^(Variable|Function|Class)Declaration$/;

/** The scripts of the system share one room: a name outside the function of its file is a name of every page (O10). */
function looseNames(tree, report) {
  for (const node of tree.body.filter((one) => DECLARES.test(one.type))) {
    report('O10', lineOf(node), 'a name every page of the system sees: put the file inside (function (root) { … })');
  }
}

/** Everything the tree says about the shape (F2 to F7, F12, F15, O10). */
export function shapeOf({ file, tree, report }) {
  const wrapper = wrapperOf(tree);
  if (file.app) looseNames(tree, report);
  walk(tree, (node, above) => {
    if (isFunction(node) && node !== wrapper) oneFunction(node, file, report);
    twoOnALine(node, report);
    smallThings(node, above, report);
    shortNames(node, above, report);
  });
}

const IS_CODE = /^\s*(const|let|var|return|if \(|for \(|await|import|export) .*[;{]\s*$/;

/** The comments: no dead code, no promise for later, and a line above everything that is given to others (F8, F9). */
export function commentsOf({ file, tree, comments, report }) {
  for (const comment of comments) {
    const line = lineOf(comment);
    if (/\b(TODO|FIXME|XXX|HACK)\b/.test(comment.value)) report('F9', line, 'a promise for later: do it now');
    if (IS_CODE.test(comment.value)) report('F9', line, 'code that is commented out: delete it');
  }
  if (file.test || file.browser || file.app || file.layer === 'words') return;
  const ends = new Set(comments.map((comment) => comment.loc.end.line));
  const given = tree.body.filter((node) => /^Export(Named|Default)Declaration$/.test(node.type) && node.declaration);
  for (const node of given) {
    if (ends.has(lineOf(node) - 1)) continue;
    report('F8', lineOf(node), 'an export with no line above it that says what it gives');
  }
}
