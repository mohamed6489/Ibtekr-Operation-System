// SF-009 · test v1 · on e7f16421 · 2026-12-29 · its place in the repository: tests/storefront/read-html.mjs
// The little reading of HTML the home's server test needs: its words, its elements, its blocks and its cards.

const CODES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', '#39': "'" };
const decoded = (text) => text.replace(/&(#39|amp|lt|gt|quot|apos|nbsp);/g, (_, code) => CODES[code]);

/** The words a piece of HTML shows: no drawings, styles or tags, its codes read and its spaces made one. */
export function plain(html) {
  const untagged = String(html ?? '')
    .replace(/<(svg|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');
  return decoded(untagged).replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
}

/** A text with every run of white space made one space, to compare two ways of writing the same words. */
export const flat = (text) => String(text).replace(/\s+/g, ' ').trim();

/** The attributes written inside one opening tag, by their names in small letters. */
function attributesOf(inside) {
  const written = [...inside.matchAll(/([a-z][\w:-]*)(?:\s*=\s*"([^"]*)")?/gi)];
  return Object.fromEntries(written.map((found) => [found[1].toLowerCase(), decoded(found[2] ?? '')]));
}

/** Every element of one name that may hold words: its attributes, its words, and the HTML inside it. */
export function elementsOf(html, name) {
  const found = [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>(?:([\\s\\S]*?)</${name}>)?`, 'gi'))];
  return found.map(([, inside, raw = '']) => ({ a: attributesOf(inside), text: plain(raw), raw }));
}

/** The attributes of every opening tag of one name, for elements that hold nothing (a picture, a source). */
export function openTagsOf(html, name) {
  const found = [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, 'gi'))];
  return found.map((tag) => attributesOf(tag[1]));
}

/** The blocks of a page: what is written between one `data-sf-block` and the next. */
export function blocksOf(main) {
  const pieces = main.split(/(?=<(?:section|div)\b[^>]*\bdata-sf-block=)/i).slice(1);
  return pieces.map((html) => ({ kind: html.match(/data-sf-block="([^"]*)"/)[1], html }));
}

/** Whether a piece of HTML says these words: in its text, as a picture's `alt`, or as an `aria-label`. */
export function isSaid(html, words) {
  const wanted = flat(words);
  if (flat(plain(html)).includes(wanted)) return true;
  if (openTagsOf(html, 'img').some((picture) => flat(picture.alt) === wanted)) return true;
  const labels = [...html.matchAll(/aria-label="([^"]*)"/g)];
  return labels.some((label) => flat(plain(label[1])).includes(wanted));
}

/** The HTML of the card with this id, from its opening tag to the next card; '' when the page has none. */
export function cardOf(main, id) {
  const pieces = main.split(/(?=<[a-z]+\b[^>]*\bdata-sf-card=)/i);
  return pieces.find((piece) => piece.includes(`data-sf-card="${id}"`)) ?? '';
}
