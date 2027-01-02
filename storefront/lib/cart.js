// The cart's list itself (SF-016, contract §4 and §7): a line added, a number changed, a line taken out, two equal
// lines put together, and whatever the device kept that is not a line cleaned away. No DOM and no storage: the caller
// keeps the answer. The shape of a line is the contract's six keys and nothing else, so a hand-edited device cannot
// slip a price or a name into the cart.
/** The six keys a line carries, in the contract's order. */
export const KEYS = ['id', 'variation', 'qty', 'options', 'answers', 'design'];
/** The most lines a cart holds. */
export const MOST_LINES = 60;
/** The most pieces of one line. */
export const MOST_QTY = 50;

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const int = (v) => (Number.isSafeInteger(v) ? v : null);

/** A key of a line as one word: the same choice written in another order is the same choice. */
const word = (value) => {
  if (value == null) return '';
  if (Array.isArray(value)) return '[' + value.map(word).sort().join(',') + ']';
  if (isObj(value)) {
    return '{' + Object.keys(value).sort().map((key) => `${key}:${word(value[key])}`).join(',') + '}';
  }
  return String(value);
};

/** One line in the contract's shape: six keys, a number of pieces the shop takes, and nothing else. */
/** The id a line carries: a number when it is only digits, and the same words when it is not. */
const idOf = (raw) => int(raw) ?? (typeof raw === 'string' && raw ? raw : null);

/** The answers worth keeping: a field and a value, and nothing else. */
const answersOf = (raw) => (Array.isArray(raw)
  ? raw.filter((one) =>
    isObj(one) && typeof one.field === 'string' &&
    'value' in one
  )
  : []);

/** One line in the contract's shape: six keys, a number of pieces the shop takes, and nothing else. */
export function lineOf(raw) {
  if (!isObj(raw)) return null;
  const id = idOf(raw.id);
  const qty = int(raw.qty);
  if (id === null || qty === null || qty < 1) return null;
  const line = { id, variation: int(raw.variation), qty: Math.min(qty, MOST_QTY) };
  if (isObj(raw.options)) line.options = raw.options;
  const answers = answersOf(raw.answers);
  if (answers.length) line.answers = answers;
  if (typeof raw.design === 'string' && raw.design) line.design = raw.design;
  return line;
}

/** What makes two lines the same line: the product, its variation, its choices, its answers and its design. */
/** Whether two lines are the same line: one word from both, and the same word back. */
export const sameLine = (one, other) =>
  word([one.id, one.variation, one.options, one.answers, one.design]) ===
    word([other.id, other.variation, other.options, other.answers, other.design]);

/** What the device kept, read back as lines: the broken ones dropped and the equal ones put together. */
export function clean(raw) {
  const lines = [];
  for (const one of Array.isArray(raw) ? raw : []) {
    const line = lineOf(one);
    if (!line) continue;
    const found = lines.findIndex((kept) => sameLine(kept, line));
    if (found < 0) lines.push(line);
    else lines[found] = { ...lines[found], qty: Math.min(MOST_QTY, lines[found].qty + line.qty) };
    if (lines.length >= MOST_LINES) break;
  }
  return lines;
}

/** One more of a line: an equal line takes the pieces, and a full cart takes no new line. */
export function add(list, raw, more = 1) {
  const lines = clean(list);
  const line = lineOf({ ...raw, qty: Math.max(1, int(more) ?? 1) });
  if (!line) return lines;
  const found = lines.findIndex((kept) => sameLine(kept, line));
  if (found >= 0) {
    lines[found] = { ...lines[found], qty: Math.min(MOST_QTY, lines[found].qty + line.qty) };
    return lines;
  }
  return lines.length >= MOST_LINES ? lines : [...lines, line];
}

/** A line's number changed: nothing below one piece and nothing above fifty. */
export function setQty(list, at, qty) {
  const lines = clean(list);
  const value = int(qty);
  if (at < 0 || at >= lines.length || value === null || value < 1) return lines;
  lines[at] = { ...lines[at], qty: Math.min(value, MOST_QTY) };
  return lines;
}

/** A line taken out, and the answer says where it was so the drawer can offer it back. */
export function take(list, at) {
  const lines = clean(list);
  if (at < 0 || at >= lines.length) return { lines, gone: null };
  const gone = { ...lines[at], at };
  return { lines: lines.filter((_, index) => index !== at), gone };
}

/** How many pieces the cart holds, which is the number beside the cart's icon. */
export const pieces = (list) => clean(list).reduce((all, line) => all + line.qty, 0);
