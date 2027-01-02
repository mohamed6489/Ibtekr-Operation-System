// SF-020 · the fields a product asks for, in the buy column's `data-sf-slot="fields"`: a name, a size that moves the
// price, photos, and the two kinds the dashboard writes later. The page draws them; `src/js/fields.js` counts the
// letters and prices the size, and `src/js/photos.js` reads and uploads. The words of a refusal are `lib/fields.js`'s,
// so the sentence under the field and the server's answer are the same word (brief §2).
import { esc } from '../escape.js';

/** A number as an attribute, empty when the shop set no bound. */
const attrOf = (value) => esc(value == null || value === '' ? '' : String(value));

/** A field's own name in the data: `id` is what the money rules and the server use, `key` what a fixture may carry. */
const keyOf = (field) => field.key || field.id || '';

/** The name of a field, in the page's language, from the data: the shop wrote it, the screen does not. */
const labelOf = (field, lang) => {
  const said = field.label || {};
  return said[lang] || said.en || said.ar || keyOf(field);
};

/** The note the shop put beside the field — the deposit, mostly — in the page's language. */
const noteOf = (field, lang) => {
  const said = field.note || {};
  return said[lang] || said.en || said.ar || '';
};

/** The star, and the word a screen reader hears instead of it. */
const requiredHtml = (
  field,
  words,
) => (field.required
  ? `<span class="sf-req" aria-hidden="true">*</span><span class="sf-sr"> ${esc(words.required)}</span>`
  : `<span class="sf-opt">${esc(words.optional)}</span>`);

/** ` required`, or nothing: what the browser checks before the form is sent. */
const reqAttr = (field) => (field.required ? ' required' : '');

/** The line under a field: its count while typing, the shop's note, and the sentence a refusal writes. */
function underHtml(field, words, lang) {
  const countHtml = field.kind === 'text' ? '<p class="sf-letters" data-sf-letters role="status" dir="ltr"></p>' : '';
  const note = noteOf(field, lang);
  const noteHtml = note ? `<p class="sf-note">${esc(note)}</p>` : '';
  return `${countHtml}${noteHtml}<p class="sf-field-msg" data-sf-msg role="alert"></p>`;
}

/** The bounds a part carries, as data the counter and the price read. */
const boundsAttr = (rule) => ` data-sf-least="${attrOf(rule.least)}" data-sf-most="${attrOf(rule.most)}"`;

/** One line of text: the box, its bounds as data for the counter, and the count under it. */
function textHtml(field, words, lang) {
  const idHtml = `sf-f-${esc(keyOf(field))}`;
  return `<label class="sf-label" for="${idHtml}">${esc(labelOf(field, lang))}${requiredHtml(field, words)}</label>
<input class="sf-in" id="${idHtml}" name="field_${esc(keyOf(field))}" type="text" autocomplete="off"${reqAttr(field)}${
    boundsAttr(field)
  }>${underHtml(field, words, lang)}`;
}

/** One number of a size: its own label, its own box, and the part's name for the script. */
function partHtml(field, name, rule, lang) {
  const idHtml = `sf-f-${esc(keyOf(field))}-${esc(name)}`;
  return `<div class="sf-part"><label class="sf-label" for="${idHtml}">${esc(labelOf(rule, lang))}</label>
<input class="sf-in" id="${idHtml}" name="field_${esc(keyOf(field))}_${esc(name)}" type="number" inputmode="decimal"${
    boundsAttr(rule)
  } data-sf-part="${esc(name)}" step="${attrOf(rule.step || 1)}"></div>`;
}

/** A size: one number per part, both or neither, and the price line under them. */
function sizeHtml(field, words, lang) {
  const parts = Object.entries(field.parts || {});
  const partsHtml = parts.map(([name, rule]) => partHtml(field, name, rule, lang)).join('');
  const bothHtml = `<p class="sf-both">${esc(words.sizeBoth)}</p>`;
  return `<fieldset class="sf-size"><legend class="sf-label">${esc(labelOf(field, lang))}${
    requiredHtml(field, words)
  }</legend><div class="sf-parts">${partsHtml}</div>${bothHtml}${underHtml(field, words, lang)}</fieldset>`;
}

/** Photos: the picker, the count, and the list the page fills as each one is read and uploaded. */
function photosHtml(field, words, lang) {
  const most = Number(field.most) || 5;
  const least = Number(field.least) || 1;
  const idHtml = `sf-f-${esc(keyOf(field))}`;
  const count = words.photosCount(0, most);
  return `<div class="sf-photos" data-sf-photos data-sf-key="${esc(keyOf(field))}" data-sf-least="${attrOf(least)}"
  data-sf-most="${attrOf(most)}" data-sf-say="${esc(photosSayOf(words))}">
<p class="sf-label" id="${idHtml}-label">${esc(labelOf(field, lang))}${requiredHtml(field, words)}</p>
<input class="sf-photo-in" id="${idHtml}" type="file" accept="image/jpeg,image/png,image/webp" multiple
  aria-labelledby="${idHtml}-label" data-sf-photo-input>
<p class="sf-hint">${esc(words.photosHint)}</p>
<p class="sf-letters" data-sf-photo-count role="status" dir="ltr">${esc(count)}</p>
<ul class="sf-photo-list" data-sf-photo-list></ul>
<p class="sf-field-msg" data-sf-msg role="alert"></p></div>`;
}

/** The words the photo script says on its own: the picker, a failure and its two ways out, the warning, the count. */
const photosSayOf = (words) =>
  JSON.stringify({
    pick: words.photosPick,
    failed: words.photosFailed,
    retry: words.photosRetry,
    remove: words.photosRemove,
    small: words.photosSmall,
    count: words.photosCount('<n>', '<most>'),
  });

/** A number on its own: the box, with the bounds the browser itself enforces. */
function numberHtml(field, words, lang) {
  const idHtml = `sf-f-${esc(keyOf(field))}`;
  return `<label class="sf-label" for="${idHtml}">${esc(labelOf(field, lang))}${requiredHtml(field, words)}</label>
<input class="sf-in" id="${idHtml}" name="field_${esc(keyOf(field))}" type="number" inputmode="numeric"${
    boundsAttr(field)
  }>${underHtml(field, words, lang)}`;
}

/** One option of a choice field: a radio, so the form sends one answer. */
function optionHtml(field, option, at) {
  const idHtml = `sf-f-${esc(keyOf(field))}-${at}`;
  return `<li><label class="sf-pick-line" for="${idHtml}"><input class="sf-pick-in" id="${idHtml}" type="radio"
    name="field_${esc(keyOf(field))}" value="${esc(option)}">${esc(option)}</label></li>`;
}

/** A choice: the options the field wrote, and the same line under it as any other field. */
function choiceHtml(field, words, lang) {
  const optionsHtml = (field.options || []).map((option, at) => optionHtml(field, option, at)).join('');
  return `<fieldset class="sf-choice"><legend class="sf-label">${esc(labelOf(field, lang))}${
    requiredHtml(field, words)
  }</legend><ul class="sf-picks">${optionsHtml}</ul>${underHtml(field, words, lang)}</fieldset>`;
}

/** What the page script needs to price and count, as data: the same fields, cut to what a script reads. */
const dataOf = (asked) =>
  JSON.stringify(asked.map((field) => ({
    id: keyOf(field),
    kind: field.kind || 'text',
    required: !!field.required,
    least: field.least,
    most: field.most,
    parts: field.parts || null,
    price: field.price || null,
    options: field.options || null,
  })));

const DRAW = { text: textHtml, size: sizeHtml, photos: photosHtml, number: numberHtml, choice: choiceHtml };

/** One field, in the box the kind decides, with its key on the outside so the script finds it again. */
function fieldHtml(field, words, lang) {
  const draw = DRAW[field.kind] || textHtml;
  return `<div class="sf-field" data-sf-field="${esc(keyOf(field))}" data-sf-kind="${esc(field.kind || 'text')}">${
    draw(field, words, lang)
  }</div>`;
}

/**
 * The whole set: the fields in the order the shop wrote them, and the price line under them that moves as the size is
 * typed. With no fields there is nothing to draw, and the buy column's button already asks for the price instead.
 */
export function fields({ product, words, lang = 'ar', currency = '' }) {
  const asked = (product && product.fields) || [];
  if (!asked.length) return '';
  const fieldsHtml = asked.map((field) => fieldHtml(field, words, lang)).join('');
  const said = { left: words.lettersLeft, over: words.lettersOver, missing: words.missing };
  return `<div class="sf-fields" data-sf-fields data-sf-product="${esc(String(product.id == null ? '' : product.id))}"
data-sf-fields-data="${esc(dataOf(asked))}"
data-sf-say="${esc(JSON.stringify(said))}"
data-sf-metre="${esc(words.metre || '')}" data-sf-currency="${esc(currency)}" data-sf-say-line="${
    esc(words.priceLine('<said>', '<total>'))
  }">${fieldsHtml}
<p class="sf-field-price" data-sf-field-price role="status" dir="ltr"></p></div>`;
}
