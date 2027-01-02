// Node carries a parser of JavaScript inside it. It is read from there (`--expose-internals`), so nothing is installed.
import { createRequire, stripTypeScriptTypes } from 'node:module';

const { Parser } = createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn');

const isNode = (v) => v !== null && typeof v === 'object' && typeof v.type === 'string';

/**
 * A file as a tree. Types of a .ts file become blanks of the same length, so every line keeps its number.
 * @returns {{ tree: object, comments: object[], tokens: object[] }}
 */
export function parse(text, ext) {
  const comments = [];
  const tokens = [];
  const source = ext === 'ts' ? stripTypeScriptTypes(text, { mode: 'strip' }) : text;
  const tree = Parser.parse(source, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    locations: true,
    allowHashBang: true,
    onComment: comments,
    onToken: tokens,
  });
  return { tree, comments, tokens };
}

/** The nodes right under one node, in the order they are written. */
export function childrenOf(node) {
  const out = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'type' || key === 'loc') continue;
    if (Array.isArray(value)) out.push(...value.filter(isNode));
    else if (isNode(value)) out.push(value);
  }
  return out;
}

/** Visits every node with the ones above it, the nearest last. */
export function walk(node, visit, above = []) {
  visit(node, above);
  const next = [...above, node];
  for (const child of childrenOf(node)) walk(child, visit, next);
}

/** A function, an arrow or a method. */
export const isFunction = (node) => /Function/.test(node.type);
/** The line a node or a comment starts on. */
export const lineOf = (node) => node.loc.start.line;
