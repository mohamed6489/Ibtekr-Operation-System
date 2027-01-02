import { text } from './checkout-draw.60be8f78a5.js';

export const labelOf = (answer, lang) => {
  const label = (answer && answer.label) || {};
  return String(label[lang] || label.en || label.ar || (answer && answer.field) || '');
};

const ORDER = ['length', 'width'];

const partOf = (key, one, say) => (say(key) || key) + ' ' + one;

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

function photosHtml(value, links) {
  const box = document.createElement('span');
  box.className = 'sf-answer-photos';
  let shown = 0;
  for (const id of value) {
    const url = links && links[id];
    if (!url) continue;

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
