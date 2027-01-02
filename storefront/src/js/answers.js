// The answers of an order's line, drawn where the customer can read them back: the field's own label in the page's
// language, and the value as it was given — a word, a size, or the number of photos.
import { text } from './checkout-draw.js';

/** The label of one answer: the field's, in the page's language, and the field's name when the shop has no label. */
export const labelOf = (answer, lang) => {
  const label = (answer && answer.label) || {};
  return String(label[lang] || label.en || label.ar || (answer && answer.field) || '');
};

/** The order a size's parts are said in, whatever order the answer stored them. */
const ORDER = ['length', 'width'];

/** One part of a size: the page's own word for it, and its key when the page has none. */
const partOf = (key, one, say) => (say(key) || key) + ' ' + one;

/** The value as one line: a word as it is, a size as its parts in the page's language, a photo answer as its count. */
export function valueOf(value, say = (key) => key) {
  if (value == null) return '';
  if (Array.isArray(value)) return String(value.length);
  if (typeof value === 'object') {
    const keys = [
      ...ORDER.filter((key) => value[key] != null),
      ...Object.keys(value).filter((key) => !ORDER.includes(key)),
    ];
    return keys.filter((key) => value[key] != null && value[key] !== '')
      .map((key) => partOf(key, value[key], say)).join(' · ');
  }
  return String(value);
}

/** The photos of a photo answer: a picture each, from the shop's own link, and never the id on its own. */
function photosHtml(value, links) {
  const box = document.createElement('span');
  box.className = 'sf-answer-photos';
  let shown = 0;
  for (const id of value) {
    const url = links && links[id];
    if (!url) continue;
    // a picture a customer can recognise, and a tap that opens the full one in its own tab
    const link = document.createElement('a');
    link.className = 'sf-answer-photo-link';
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    const picture = document.createElement('img');
    picture.className = 'sf-answer-photo';
    picture.src = url;
    picture.alt = '';
    link.append(picture);
    box.append(link);
    shown += 1;
  }
  return shown ? box : null;
}

/** The answers of one line: nothing at all when the line asked for nothing. `links` is id → a link the shop minted. */
export function answersOf(line, say, links = null) {
  const list = document.createElement('dl');
  list.className = 'sf-line-answers';
  for (const answer of (line && line.answers) || []) {
    const value = answer.value;
    const pictures = Array.isArray(value) ? photosHtml(value, links) : null;
    const said = valueOf(value, say);
    if (!pictures && !said) continue;
    list.append(text('dt', 'sf-answer-label', labelOf(answer, say.lang || 'en')));
    if (pictures) {
      const cell = document.createElement('dd');
      cell.className = 'sf-answer-value sf-answer-photos-cell';
      cell.append(pictures);
      list.append(cell);
    } else {
      list.append(text('dd', 'sf-answer-value', said));
    }
  }
  return list.children.length ? list : null;
}
