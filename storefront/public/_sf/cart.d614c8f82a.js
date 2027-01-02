export const KEYS = ['id', 'variation', 'qty', 'options', 'answers', 'design'];

export const MOST_LINES = 60;

export const MOST_QTY = 50;

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const int = (v) => (Number.isSafeInteger(v) ? v : null);

const word = (value) => {
  if (value == null) return '';
  if (Array.isArray(value)) return '[' + value.map(word).sort().join(',') + ']';
  if (isObj(value)) {
    return '{' + Object.keys(value).sort().map((key) => `${key}:${word(value[key])}`).join(',') + '}';
  }
  return String(value);
};

const idOf = (raw) => int(raw) ?? (typeof raw === 'string' && raw ? raw : null);

const answersOf = (raw) => (Array.isArray(raw)
  ? raw.filter((one) =>
    isObj(one) && typeof one.field === 'string' &&
    'value' in one
  )
  : []);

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

export const sameLine = (one, other) =>
  word([one.id, one.variation, one.options, one.answers, one.design]) ===
    word([other.id, other.variation, other.options, other.answers, other.design]);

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

export function setQty(list, at, qty) {
  const lines = clean(list);
  const value = int(qty);
  if (at < 0 || at >= lines.length || value === null || value < 1) return lines;
  lines[at] = { ...lines[at], qty: Math.min(value, MOST_QTY) };
  return lines;
}

export function take(list, at) {
  const lines = clean(list);
  if (at < 0 || at >= lines.length) return { lines, gone: null };
  const gone = { ...lines[at], at };
  return { lines: lines.filter((_, index) => index !== at), gone };
}

export const pieces = (list) => clean(list).reduce((all, line) => all + line.qty, 0);
