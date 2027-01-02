const fieldBox = document.querySelector('[data-sf-fields]');
const fieldData = fieldBox ? JSON.parse(fieldBox.getAttribute('data-sf-fields-data') || '[]') : [];
const fieldSay = fieldBox ? JSON.parse(fieldBox.getAttribute('data-sf-say') || '{}') : {};
const fieldCurrency = fieldBox ? fieldBox.getAttribute('data-sf-currency') || '' : '';
const fieldMetre = fieldBox ? fieldBox.getAttribute('data-sf-metre') || '' : '';
const fieldLine = fieldBox ? fieldBox.querySelector('[data-sf-field-price]') : null;
const barPrice = document.querySelector('.sf-bar-price');
const barWas = barPrice ? barPrice.textContent : '';

const fieldMoney = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  const [whole, part] = amount.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1').split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (part ? `.${part}` : '');
};

const holderOf = (field) => (fieldBox ? fieldBox.querySelector(`[data-sf-field="${field.id}"]`) : null);

function sizeAnswerOf(holder, field) {
  const size = {};
  for (const name of Object.keys(field.parts || {})) {
    const one = holder.querySelector(`[data-sf-part="${name}"]`);
    if (one && one.value !== '') size[name] = Number(one.value);
  }
  return Object.keys(size).length ? size : null;
}

function choiceAnswerOf(holder) {
  const picked = holder.querySelector('input[type="radio"]:checked');
  return picked ? picked.value : null;
}

function plainAnswerOf(holder, field) {
  const one = holder.querySelector('.sf-in');
  if (!one || one.value === '') return null;
  return field.kind === 'number' ? Number(one.value) : one.value;
}

const ANSWERS = { size: sizeAnswerOf, choice: choiceAnswerOf };

function answerOf(field) {
  const holder = holderOf(field);
  if (!holder) return null;
  return (ANSWERS[field.kind] || plainAnswerOf)(holder, field);
}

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

function messageOf(field) {
  const holder = holderOf(field);
  const under = holder && holder.querySelector('[data-sf-msg]');
  if (!under) return;
  const why = window.IBFields.whyOf(field, answerOf(field));
  under.textContent = why ? (fieldSay.missing || why) : '';
}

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

function paintPrice(line, money) {
  fieldLine.textContent = line;
  if (barPrice) barPrice.textContent = money;
}

function fieldsPaint() {
  for (const field of fieldData) {
    countOf(field);
    messageOf(field);
  }
  priceOf();
}

function photoTokensOf(field) {
  const holder = holderOf(field);
  if (!holder) return [];
  return [...holder.querySelectorAll('[data-token]')].map((one) => one.getAttribute('data-token')).filter(Boolean);
}

const photoIdsOf = (field) => photoTokensOf(field).map((one) => String(one).split('.')[0]).filter(Boolean);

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

function waitingOf(field) {
  if (field.kind !== 'photos') return false;
  const holder = holderOf(field);
  if (!holder) return false;
  return [...holder.querySelectorAll('li[data-state]')].some((tile) => tile.getAttribute('data-state') !== 'ready');
}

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

async function fieldPhotos() {
  const out = [];
  for (const field of fieldData) {
    if (field.kind !== 'photos') continue;
    out.push(...await photoHashesOf(field));
  }
  return out;
}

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
