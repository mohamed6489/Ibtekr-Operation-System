// The looks of the shop as numbers, and how a browser is asked about them. A page of browsing.mjs or buying.mjs is a
// list of pieces; a piece is found by `pick`, and everything else said about it is measured on the phone, the tablet
// and the desk:
//   { name: 'the title', pick: '.sf-band-h', 'font-size': ['26px', '36px', '60px'], 'text-align': 'center' }
// One value is for the three widths, and null in a list of three is a width no source speaks about. A number is in
// pixels and may be `near` away (2 when nothing is said), and a `count` or a number of `columns` is exact; { min },
// { max } and { like } are a least, a most and a pattern.
export const WIDTHS = [390, 820, 1440];

const EXACT = new Set(['count', 'columns']); // these are counted, not measured: one more or less is another page
const NOT_MEASURES = new Set(['name', 'pick', 'near', 'from', 'only']);

/** What is wanted of a piece at one width, as [measure, wanted] pairs. */
const wantedAt = (piece, at) =>
  Object.entries(piece).filter(([key]) => !NOT_MEASURES.has(key))
    .map(([key, value]) => [key, Array.isArray(value) ? value[at] : value]).filter(([, value]) => value !== null);

/* c8 ignore start — this function runs in the page */
/** In the page: each piece, as it is drawn now. */
function drawnHere(asked) {
  const isSeen = (el) => el.checkVisibility() && el.getBoundingClientRect().width > 0;
  // without a grid of its own: how many of its pieces stand side by side with the first one
  const besideFirst = ([first, ...others]) => {
    const row = first?.getBoundingClientRect();
    return row
      ? 1 + others.filter((one) => Math.abs(one.getBoundingClientRect().top - row.top) < row.height / 2).length
      : 0;
  };
  const columnsOf = (el) => {
    if (!isSeen(el)) return 0;
    const grid = getComputedStyle(el).gridTemplateColumns;
    return grid === 'none' ? besideFirst([...el.children].filter(isSeen)) : grid.split(' ').length;
  };
  const ownPress = (el) => {
    el.scrollIntoView({ block: 'center' });
    const { left, top, width, height } = el.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    return el === hit || el.contains(hit);
  };
  const MEASURES = {
    count: (el, all) => all.filter(isSeen).length,
    columns: (el) => columnsOf(el),
    text: (el) => el.innerText.trim(),
    pressed: (el) => ownPress(el),
    ratio: (el) => Number((el.offsetWidth / el.offsetHeight).toFixed(3)),
  };
  const BOX = new Set(['width', 'height', 'left', 'right', 'top', 'bottom']);
  return asked.map(({ pick, measures }) => {
    const all = [...document.querySelectorAll(pick)];
    const el = all.find(isSeen) ?? all[0];
    if (!el) return null;
    return measures.map((one) => {
      if (MEASURES[one]) return MEASURES[one](el, all);
      if (BOX.has(one)) return Math.round(el.getBoundingClientRect()[one] * 10) / 10;
      if (one.startsWith('attr:')) return el.getAttribute(one.slice(5));
      return getComputedStyle(el).getPropertyValue(one).trim();
    });
  });
}
/* c8 ignore stop */

/** Whether what is drawn is what is wanted. */
function isSo(drawn, wanted, near) {
  if (typeof wanted === 'number') return Math.abs(Number.parseFloat(drawn) - wanted) <= near;
  if (wanted === null || typeof wanted !== 'object') return drawn === wanted;
  if (wanted.like) return new RegExp(wanted.like).test(String(drawn));
  const number = Number.parseFloat(drawn);
  return number >= (wanted.min ?? -Infinity) && number <= (wanted.max ?? Infinity);
}

const said = (wanted) => {
  if (wanted === null || typeof wanted !== 'object') return String(wanted);
  if (wanted.like) return `/${wanted.like}/`;
  return [wanted.min !== undefined && `at least ${wanted.min}`, wanted.max !== undefined && `at most ${wanted.max}`]
    .filter(Boolean).join(', ');
};

/** What is wrong with one piece, in words. */
function wrongWith(piece, wanted, drawn) {
  if (wanted.length === 1 && wanted[0][0] === 'count' && wanted[0][1] === 0 && !drawn) return [];
  if (!drawn) return [`${piece.name}: not on the page (${piece.pick})`];
  return wanted.map(([key, value], at) => [key, value, drawn[at]])
    .filter(([key, value, is]) => !isSo(is, value, EXACT.has(key) ? 0 : piece.near ?? 2))
    .map(([key, value, is]) => `${piece.name}: ${key} is ${is}, and it is ${said(value)} — ${piece.from}`);
}

/**
 * Everything on a page that is not as it should look.
 * @param {import('@playwright/test').Page} page the page, open and still
 * @param {object[]} pieces the pieces of this page (shop.mjs)
 * @param {number} width one of WIDTHS
 */
export async function wrongOn(page, pieces, width) {
  const at = WIDTHS.indexOf(width);
  const here = pieces.filter((piece) => !piece.only || piece.only.includes(width))
    .map((piece) => ({ piece, wanted: wantedAt(piece, at) })).filter(({ wanted }) => wanted.length);
  const asked = here.map(({ piece, wanted }) => ({ pick: piece.pick, measures: wanted.map(([key]) => key) }));
  const drawn = await page.evaluate(drawnHere, asked);
  return here.flatMap(({ piece, wanted }, one) => wrongWith(piece, wanted, drawn[one]));
}
