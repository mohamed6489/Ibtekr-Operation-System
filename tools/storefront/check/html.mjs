// What stands inside a page written as a template (rules G1 and G3): every value escaped, and no style, script or
// on… written in it.
import { calledName, nameOf, rootOf } from './names.mjs';
import { lineOf, walk } from './parse.mjs';

const A_TAG = /<\/?[a-z][a-z0-9-]*[\s>]/i;
const TAKES_A_LINK = /\b(href|action|formaction)\s*=\s*["']$/i;
const GIVES_A_LINK = /^(href|url|asset)|(Path|Url|Href)$/i;
const NOT_DRAWN = new Set([
  'String',
  'Object',
  'decodeURIComponent',
  'decodeURI',
  'unescape',
  'trim',
  'slice',
  'replace',
  'replaceAll',
  'toString',
  'toLowerCase',
  'toUpperCase',
  'concat',
  'at',
  'get',
]);
const WRITTEN_IN_THE_PAGE = [
  [/\sstyle\s*=\s*["']/i, 'style="…" in the page: the policy blocks it, use a class'],
  [/\son[a-z]+\s*=\s*["']/i, 'on…="…" in the page: listen from src/ instead'],
  [/<script(?![^>]*(src=|application\/ld\+json))/i, 'a script written in the page'],
  [/["']\s*javascript:/i, 'javascript: in the page'],
];

const SAFE = {
  Literal: () => true,
  TemplateLiteral: (node, all) => node.expressions.every(all),
  ConditionalExpression: (node, all) => all(node.consequent) && all(node.alternate),
  LogicalExpression: (node, all) => all(node.right) && (node.operator === '&&' || all(node.left)),
  BinaryExpression: (node, all) => node.operator !== '+' || (all(node.left) && all(node.right)),
  CallExpression: (node) => !NOT_DRAWN.has(calledName(node)),
  AwaitExpression: (node, all) => all(node.argument),
  Identifier: (node, all, fixed) => /Html$/.test(node.name) || fixed.has(node.name),
  MemberExpression: (node) => /Html$|^length$/.test(nameOf(node)) || /^(ICONS|I)$/.test(rootOf(node)),
};

/** The names that hold a word or a number written in this same file. */
function fixedNames(tree) {
  const outer = tree.body.map((node) => (node.type === 'ExportNamedDeclaration' && node.declaration) || node);
  const given = outer.filter((node) => node.type === 'VariableDeclaration' && node.kind === 'const');
  const written = given.flatMap((node) => node.declarations).filter((one) => one.init?.type === 'Literal');
  return new Set(written.map((one) => nameOf(one.id)));
}

/** A word written here, or one of two: `/ar/` or `/`. */
const isWritten = (node) =>
  node.type === 'Literal' ||
  (node.type === 'ConditionalExpression' && isWritten(node.consequent) && isWritten(node.alternate));

function oneTemplate(node, fixed, report) {
  const around = node.quasis.map((part) => part.value.raw);
  if (!A_TAG.test(around.join(' '))) return;
  const whole = around.join('\u0000');
  for (const [seen, words] of WRITTEN_IN_THE_PAGE) if (seen.test(whole)) report('G3', lineOf(node), words);
  const safe = (value) => Boolean(SAFE[value.type]?.(value, safe, fixed));
  node.expressions.forEach((value, i) => {
    const isLink = TAKES_A_LINK.test(around[i]);
    if (isLink && !isWritten(value) && !GIVES_A_LINK.test(calledName(value))) {
      report('G1', lineOf(value), 'an address that did not go through href()');
      return;
    }
    if (safe(value)) return;
    report('G1', lineOf(value), 'a value in HTML without esc(): wrap it, or name it …Html if it is drawn');
  });
}

/** Every template of the file that draws a page. */
export function htmlOf({ file, tree, report }) {
  if (file.test) return;
  const fixed = fixedNames(tree);
  walk(tree, (node) => {
    if (node.type === 'TemplateLiteral') oneTemplate(node, fixed, report);
  });
}
