// How a node of the tree is called: the last name of `a.b.c`, the first one, and the name of what is being called.

/** The last name: `c` of `a.b.c`, and the word of `a['c']`. */
export function nameOf(node) {
  if (!node) return '';
  if (node.name !== undefined) return node.name;
  const last = node.property;
  if (!last) return '';
  return last.name ?? (last.value === undefined ? '' : String(last.value));
}

/** The first name: `a` of `a.b.c`. */
export function rootOf(node) {
  if (!node) return '';
  return node.type === 'MemberExpression' ? rootOf(node.object) : node.name ?? '';
}

const CALLS = new Set(['CallExpression', 'NewExpression']);

/** The name of what is being called or made: `c` of `a.b.c(…)`, and '' for a node that calls nothing. */
export const calledName = (node) => (CALLS.has(node.type) ? nameOf(node.callee) : '');

/** Is this a call of `root.name(…)`, or of `name(…)` when there is no root? */
export function isCallOf(node, name, root = null) {
  if (node.type !== 'CallExpression' || nameOf(node.callee) !== name) return false;
  return root === null ? node.callee.type === 'Identifier' : rootOf(node.callee) === root;
}
