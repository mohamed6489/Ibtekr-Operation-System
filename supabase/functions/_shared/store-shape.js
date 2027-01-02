// Store shape — what a request's body is allowed to be (SF-017; contract §4 and §3.2). The door cleans the body before
// anything reads it: a line is the contract's six keys, a number of pieces the shop takes, and nothing else. An unknown
// key is dropped without a word; a key that is there but wrong is refused with the field that was wrong.
/** The most lines one cart may carry. */
export const MOST_LINES = 60;
/** The most pieces of one line. */
export const MOST_QTY = 50;
/** The most codes one visitor may try at once. */
export const MOST_CODES = 5;
/** The longest code the shop writes. */
export const MOST_CODE_LENGTH = 30;

const isObj = (value) => value != null && typeof value === 'object' && !Array.isArray(value);
const intOf = (value) => (Number.isSafeInteger(value) ? value : null);

/** The product of a line: a number when it is one, and the same words when the shop named it that way. */
const idOf = (value) => intOf(value) ?? (typeof value === 'string' && value ? value : null);

/** The answers worth keeping: a field and a value, and nothing else. */
const answersOf = (raw) => (Array.isArray(raw)
  ? raw.filter((one) =>
    isObj(one) && typeof one.field === 'string' &&
    'value' in one
  ).map((one) => ({ field: one.field, value: one.value }))
  : []);

/** One line in the contract's shape, or the field that made it impossible. */
export function lineOf(raw) {
  if (!isObj(raw)) return { field: 'lines' };
  const id = idOf(raw.id);
  if (id === null) return { field: 'id' };
  const qty = intOf(raw.qty);
  if (qty === null || qty < 1 || qty > MOST_QTY) return { field: 'qty' };
  const line = { id, variation: intOf(raw.variation), qty };
  line.options = isObj(raw.options) ? raw.options : null;
  const answers = answersOf(raw.answers);
  if (answers.length) line.answers = answers;
  if (typeof raw.design === 'string' && raw.design) line.design = raw.design;
  return { line };
}

/** The lines of a request: at most sixty, each one in the contract's shape. */
export function linesOf(raw) {
  if (!Array.isArray(raw)) return { ok: false, field: 'lines' };
  if (raw.length > MOST_LINES) return { ok: false, field: 'lines' };
  const lines = [];
  for (const one of raw) {
    const read = lineOf(one);
    if (read.field) return { ok: false, field: read.field };
    lines.push(read.line);
  }
  return { ok: true, lines };
}

/** The codes the visitor typed: five at most, upper case, each one once, and nothing else. */
export const codesOf = (raw) =>
  [
    ...new Set(
      (Array.isArray(raw) ? raw : [])
        .filter((one) => typeof one === 'string' && one.trim() && one.trim().length <= MOST_CODE_LENGTH)
        .map((one) => one.trim().toUpperCase()),
    ),
  ].slice(0, MOST_CODES);

import { addressOf } from './address.js';

/** The state a cart ships to, or null when none was chosen yet. */
export const stateOf = (raw) => (typeof raw === 'string' && /^[A-Z]{2}-[0-9]{2}$/.test(raw) ? raw : null);

/**
 * The whole ask of a `place`: the cart's lines and codes, the address through the one rule the page also uses, and the
 * key. The first field that is wrong is the answer's `field`.
 */
export function placeAskOf(body, lists = {}) {
  const one = isObj(body) ? body : {};
  const cart = quoteAskOf(one);
  if (!cart.ok) return cart;
  const address = addressOf(one, lists);
  if (!address.ok) return { ok: false, field: Object.keys(address.errors)[0] };
  return { ok: true, ask: { ...cart.ask, ...address.ask, key: one.key, seen: one.seen == null ? null : one.seen } };
}

/** The whole ask of a `quote`, in the shape the action takes. */
export function quoteAskOf(body) {
  const one = isObj(body) ? body : {};
  const read = linesOf(one.lines);
  if (!read.ok) return { ok: false, field: read.field };
  return {
    ok: true,
    ask: {
      lang: one.lang === 'ar' ? 'ar' : 'en',
      lines: read.lines,
      codes: codesOf(one.coupons),
      state: stateOf(one.state),
    },
  };
}
