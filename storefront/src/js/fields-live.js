// SF-020 · the fields' own script: the letter count under a text, the size's price as it is typed, and the sentence
// beside a field when its answer is not one the shop can take. The rules are `lib/fields.js`'s (IBFields) and the
// price is `lib/money-rules.js`'s (IBMoney.unitOf), so the page says what the server will say.
const fieldBox = document.querySelector('[data-sf-fields]');
const fieldData = fieldBox ? JSON.parse(fieldBox.getAttribute('data-sf-fields-data') || '[]') : [];
const fieldSay = fieldBox ? JSON.parse(fieldBox.getAttribute('data-sf-say') || '{}') : {};
const fieldCurrency = fieldBox ? fieldBox.getAttribute('data-sf-currency') || '' : '';
const fieldMetre = fieldBox ? fieldBox.getAttribute('data-sf-metre') || '' : '';
const fieldLine = fieldBox ? fieldBox.querySelector('[data-sf-field-price]') : null;
const barPrice = document.querySelector('.sf-bar-price');
const barWas = barPrice ? barPrice.textContent : '';

/** A number as the shop writes it: thousands apart, piasters kept when there are any. */
const fieldMoney = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  const [whole, part] = amount.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1').split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (part ? `.${part}` : '');
};

/** The box a field was drawn in. */
const holderOf = (field) => (fieldBox ? fieldBox.querySelector(`[data-sf-field="${field.id}"]`) : null);

/** A size's answer: the two numbers that were typed, or nothing when neither was. */
function sizeAnswerOf(holder, field) {
  const size = {};
  for (const name of Object.keys(field.parts || {})) {
    const one = holder.querySelector(`[data-sf-part="${name}"]`);
    if (one && one.value !== '') size[name] = Number(one.value);
  }
  return Object.keys(size).length ? size : null;
}

/** A choice's answer: the one option picked. */
function choiceAnswerOf(holder) {
  const picked = holder.querySelector('input[type="radio"]:checked');
  return picked ? picked.value : null;
}

/** A text's or a number's answer: what the box holds, and nothing when it is empty. */
function plainAnswerOf(holder, field) {
  const one = holder.querySelector('.sf-in');
  if (!one || one.value === '') return null;
  return field.kind === 'number' ? Number(one.value) : one.value;
}

const ANSWERS = { size: sizeAnswerOf, choice: choiceAnswerOf };

/** The answer a field holds right now, in the shape `whyOf` and the price rules read. */
function answerOf(field) {
  const holder = holderOf(field);
  if (!holder) return null;
  return (ANSWERS[field.kind] || plainAnswerOf)(holder, field);
}

/** The count under a text: where it stands, and the word when it is over its bound. */
function countOf(field) {
  const holder = holderOf(field);
  const under = holder && holder.querySelector('[data-sf-letters]');
  const one = holder && holder.querySelector('.sf-in');
  if (!under || !one) return;
  const length = window.IBFields.lengthOf(one.value);
  const most = field.most == null ? null : Number(field.most);
  if (most != null && length > most) under.textContent = (fieldSay.over || '').replace('{n}', String(length - most));
  else under.textContent = most != null ? `${length} / ${most}` : String(length);
}

/** The sentence beside a field, from the reason `whyOf` gives — the same word the server sends. */
function messageOf(field) {
  const holder = holderOf(field);
  const under = holder && holder.querySelector('[data-sf-msg]');
  if (!under) return;
  const why = window.IBFields.whyOf(field, answerOf(field));
  under.textContent = why ? (fieldSay.missing || why) : '';
}

/** The price the size makes: the metre price over the area, half up — the same sum the server makes. */
function priceOf() {
  const size = fieldData.find((field) => field.kind === 'size');
  if (!fieldLine || !size || !size.price || size.price.kind !== 'area') return;
  const value = answerOf(size) || {};
  const length = Number(value.length), width = Number(value.width);
  if (!(length > 0) || !(width > 0)) {
    fieldLine.textContent = '';
    if (barPrice) barPrice.textContent = barWas;
    return;
  }
  const meter = Number(size.price.meter) || 0;
  const area = Math.floor(((length * width * meter) + 5000) / 10000);
  const said = `${(length / 100).toFixed(2)} × ${(width / 100).toFixed(2)} ${fieldMetre}`.trim();
  paintPrice(`${said} = ${fieldMoney(area)} ${fieldCurrency}`.trim(), `${fieldMoney(area)} ${fieldCurrency}`.trim());
}

/** The price line and the bar's number: the size's price is the price, so both say the same figure. */
function paintPrice(line, money) {
  fieldLine.textContent = line;
  if (barPrice) barPrice.textContent = money;
}

/** Every press and every key in the fields: the count, the sentence, and the price. */
function fieldsPaint() {
  for (const field of fieldData) {
    countOf(field);
    messageOf(field);
  }
  priceOf();
}

/** The photos a field holds, in the order the cart sends them: `<id>.<token>`, and only the ones that are ready. */
function photoTokensOf(field) {
  const holder = holderOf(field);
  if (!holder) return [];
  return [...holder.querySelectorAll('[data-token]')].map((one) => one.getAttribute('data-token')).filter(Boolean);
}

/** The uuid of every ready photo of a field: what the line's answers carry, and what the customer sees. */
const photoIdsOf = (field) => photoTokensOf(field).map((one) => String(one).split('.')[0]).filter(Boolean);

/** The hash of every ready photo's token: what the claim is made by, so the token never leaves the page twice. */
async function photoHashesOf(field) {
  const tokens = photoTokensOf(field).map((one) => String(one).split('.').slice(1).join('.')).filter(Boolean);
  const out = [];
  for (const token of tokens) {
    const bytes = new TextEncoder().encode(token);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    out.push([...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''));
  }
  return out;
}

/** A photo still on its way: the line waits until every one of them is done. */
function waitingOf(field) {
  if (field.kind !== 'photos') return false;
  const holder = holderOf(field);
  if (!holder) return false;
  return [...holder.querySelectorAll('li[data-state]')].some((tile) => tile.getAttribute('data-state') !== 'ready');
}

/**
 * What the buy column answers right now, for the cart: every field's answer, and the first reason it cannot be sent.
 * A photo still uploading is a reason — the cart does not take a line whose photos are not done.
 */
function fieldAnswers() {
  const answers = [];
  let wrong = null;
  for (const field of fieldData) {
    const value = field.kind === 'photos' ? photoIdsOf(field) : answerOf(field);
    const why = waitingOf(field) ? 'answer.count' : window.IBFields.whyOf(field, value);
    if (why && !wrong) wrong = why;
    if (value != null && !(Array.isArray(value) && !value.length)) answers.push({ field: field.id, value });
  }
  return { answers, wrong };
}

/** The hashes the claim is made by, one list per photos field: `shop_place` reads them as the line's `photos`. */
async function fieldPhotos() {
  const out = [];
  for (const field of fieldData) {
    if (field.kind !== 'photos') continue;
    out.push(...await photoHashesOf(field));
  }
  return out;
}

/** Everything the cart needs at once: the answers, the reason it cannot go, and the hashes the claim is made by. */
async function fieldLineOf() {
  const said = fieldAnswers();
  return { ...said, photos: await fieldPhotos() };
}

if (fieldBox && window.IBFields) {
  window.IBFieldAnswers = fieldAnswers;
  window.IBFieldLine = fieldLineOf;
  fieldBox.addEventListener('input', fieldsPaint);
  fieldBox.addEventListener('change', fieldsPaint);
  fieldsPaint();
}
