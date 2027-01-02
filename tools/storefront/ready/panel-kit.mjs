// A screen of the system is made of the system's own pieces (U1 and U2 of docs/superpowers/build-rules.md, and its
// table «عايز تعمل X ← استخدم Y»): a list, a button or a table made by hand is the browser's grey one, and it shows.
import { lineOf, parse, walk } from '../check/parse.mjs';
import { beyond, lineAt } from './tree.mjs';

const SCREEN = /^app\/js\/pages\/(?!store-lib-)[\w-]+\.js$/;
const SHEET = /^app\/css\/[\w-]+\.css$/;
const INSTEAD = {
  select: 'IBUI.Select({ id, label, options, value, onChange })',
  button: 'IBUI.Button({ type, label, onClick })',
  table: 'IBKit.TableSection({ title, body, noun })',
  dialog: 'IBUI.Modal({ title, body, footer })',
  textarea: 'IBUI.Textarea({ id, label, value, onInput })',
};
// the kinds of a field the kit has a piece of its own for
const FIELD = {
  checkbox: 'IBKit.Checkbox or IBKit.Switch',
  radio: 'IBKit.Radios',
  date: 'IBUI.DateField',
  'datetime-local': 'IBUI.DateField',
};
const OWN_LOOK = new Set(['hidden', 'file', 'color']); // the kit has no piece of its own for these
const textOf = (node) => (node?.type === 'Literal' && typeof node.value === 'string' ? node.value : null);
const nameOf = (node) => node?.name ?? node?.property?.name ?? null;

/** The value written for one key of an object in the code. */
const given = (object, key) => {
  const pair = object?.properties?.find((one) => (one.key?.name ?? one.key?.value) === key);
  return pair?.value ?? null;
};

/** What a call draws: the name of the element, and what was said about it. */
function drawn(node) {
  if (node.type !== 'CallExpression') return null;
  const by = nameOf(node.callee);
  if (by !== 'h' && by !== 'createElement') return null;
  const tag = textOf(node.arguments[0]);
  return tag ? { tag, said: node.arguments[1] } : null;
}

/** Why a piece drawn by hand is not the system's, or null. */
function byHand({ tag, said }) {
  const style = given(said, 'style');
  if (style && !/^--/.test(textOf(style) ?? '--')) return 'a style written by hand: a class of the kit, or a token';
  if (INSTEAD[tag]) return `a ${tag} drawn by hand: ${INSTEAD[tag]}`;
  if (tag !== 'input') return null;
  const kind = textOf(given(said, 'type')) ?? 'text';
  if (OWN_LOOK.has(kind)) return null;
  return `a ${kind} field drawn by hand: ${FIELD[kind] ?? 'IBUI.TextInput({ id, label, value, error, onInput })'}`;
}

/** The pieces a text draws by hand, as [line, words]. */
function handsOf(text) {
  const found = [];
  walk(parse(text, 'js').tree, (node) => {
    const one = drawn(node);
    const words = one && byHand(one);
    if (words) found.push([lineOf(node), words]);
  });
  return found;
}

const SIZE = /(?:^|[;{\s])(font-size|border-radius)\s*:\s*(?!var\(|inherit|0\b|100%|50%)[\d.]/g;
const COLOUR =
  /(?:^|[;{\s])(?:color|background(?:-color)?|border(?:-[a-z]+)*|box-shadow|outline)\s*:[^;{}]*#[0-9a-f]{3,8}\b/gi;

/** The colours and sizes a sheet writes with its own numbers, as [line, words]. */
function numbersOf(text) {
  const colours = [...text.matchAll(COLOUR)].map((
    hit,
  ) => [lineAt(text, hit.index + 1), 'a colour of its own: var(--color-…)']);
  const sizes = [...text.matchAll(SIZE)].map((
    hit,
  ) => [lineAt(text, hit.index + 1), `${hit[1]} of its own: a token or a class of the kit`]);
  return [...colours, ...sizes];
}

/** Are the screens this package draws made of the system's pieces? */
export function panelKit(tree, report) {
  for (const path of [...tree.added, ...tree.changed]) {
    if (SCREEN.test(path)) beyond(tree, path, handsOf, report);
    if (SHEET.test(path)) beyond(tree, path, numbersOf, report);
  }
}
