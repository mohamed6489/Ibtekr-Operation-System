// SF-018 · the checkout's summary, drawn from the server's own sum: the head's total, the lines with their choices and
// dates, the money under them, the deposit, the areas a governorate brings, and the sentences under the fields. Nothing
// here counts money. Brief: brief-SF-018-v1.md §2.
import { addressOf } from '../../lib/address.js';

/** A word the page wrote on the form, with its numbers filled in. */
export const sayIn = (host, key, fill = {}) =>
  String((host && host.getAttribute(`data-sf-say-${key}`)) || '')
    .replace(/\{(\w+)\}/g, (_, name) => (fill[name] == null ? '' : fill[name]));

export const money = (
  amount,
) => (amount == null
  ? '—'
  : `${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`);

/** An element with words in it: the shop writes text, never markup. */
export const text = (tag, className, words) => {
  const one = document.createElement(tag);
  if (className) one.className = className;
  one.textContent = words;
  return one;
};

/** The id a field's line has: the buyer's fields are `sf-`, the other address's are `sf-other-`. */
const at = (group, field) => (group === 'other' ? 'sf-other-' : 'sf-') + field;

/** One field of one address, trimmed; nothing when the field is not there. */
export const valueOf = (group, field) => {
  const el = document.getElementById(at(group, field));
  return el ? String(el.value || '').trim() : '';
};

/** The six fields of one address, as the rule reads them. */
export const addressFieldsOf = (group) => ({
  name: valueOf(group, 'name'),
  phone: valueOf(group, 'phone'),
  state: valueOf(group, 'state'),
  areaId: valueOf(group, 'area'),
  street: valueOf(group, 'street'),
  mark: valueOf(group, 'mark'),
});

/** Everything the ask holds: the buyer, the address it goes to, the note and the terms. */
export function askFieldsOf(form) {
  const other = Boolean(form.querySelector('[data-sf-other]') && form.querySelector('[data-sf-other]').checked);
  const person = addressFieldsOf('self');
  const to = other ? addressFieldsOf('other') : person;
  return {
    person: { name: person.name, phone: person.phone, email: valueOf('self', 'email') },
    to: { state: to.state, areaId: to.areaId, street: to.street, mark: to.mark },
    note: valueOf('self', 'note'),
    terms: Boolean(
      form.querySelector('[data-sf-terms]') &&
        form.querySelector('[data-sf-terms]').checked,
    ),
    other,
  };
}

/** What the rule says about the whole form, with the governorates and the areas the shop gave. */
export const checkOf = (form, lists) => addressOf(askFieldsOf(form), lists);

/** The sentence under one field, or the hint back when the field is right. */
export function sayField(group, field, words, wrong) {
  const line = document.getElementById(at(group, field) + '-say');
  if (!line) return;
  const hint = String(words.getAttribute(`data-sf-say-${field}Hint`) || '');
  line.textContent = wrong ? sayIn(words, field + 'Wrong') : hint;
  line.classList.toggle('sf-say-wrong', Boolean(wrong));
  const input = document.getElementById(at(group, field));
  if (input) {
    if (wrong) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

/** The fields the rule found wrong said under themselves, and the first one taken there. */
export function sayWrong(form, words, errors) {
  const groups = askFieldsOf(form).other ? ['self', 'other'] : ['self'];
  for (const group of groups) {
    for (const field of ['name', 'phone', 'state', 'area', 'street', 'mark']) {
      sayField(group, field, words, errors[field]);
    }
  }
  const first = Object.keys(errors)[0];
  if (!first) return;
  const one = document.getElementById(at('self', first)) || document.getElementById('sf-' + first);
  if (one && one.focus) one.focus();
}

/** The lines of the summary: what each line is, how many, when it arrives, and what it costs. */
function linesHtml(form, answer) {
  const list = form.querySelector('[data-sf-sum-lines]');
  if (!list) return;
  list.textContent = '';
  const answers = (answer && answer.lines) || [];
  answers.forEach((one) => {
    const row = document.createElement('li');
    row.className = 'sf-sum-line';
    row.append(text('span', 'sf-sum-name', one.name || ''));
    row.append(text('span', 'sf-sum-qty', '×' + one.qty));
    if (one.eta) row.append(text('span', 'sf-sum-eta', sayIn(form, 'arrives', one.eta)));
    row.append(text('span', 'sf-sum-cash', money(one.sum)));
    list.append(row);
  });
}

/** The money under the lines: the goods, what came off, the shipping, the total, and the deposit. */
function sumsHtml(form, answer) {
  const table = form.querySelector('[data-sf-sum-sums]');
  if (!table) return;
  table.textContent = '';
  const sums = (answer && answer.sums) || {};
  for (const key of ['goods', 'off', 'ship', 'total']) {
    table.append(text('dt', 'sf-sum-' + key, sayIn(form, key)));
    table.append(text('dd', 'sf-sum-' + key, money(sums[key])));
  }
  const deposit = form.querySelector('[data-sf-sum-deposit]');
  if (!deposit) return;
  const amount = answer && answer.deposit;
  deposit.hidden = amount == null;
  if (amount != null) deposit.textContent = sayIn(form, 'deposit') + ': ' + money(amount);
}

/** The summary whole: its head's total, the lines, the money, and the button's own number. */
export function drawSummary(form, answer) {
  const head = form.querySelector('[data-sf-sum-total]');
  const total = answer && answer.sums ? answer.sums.total : null;
  if (head) head.textContent = money(total);
  linesHtml(form, answer);
  sumsHtml(form, answer);
  const go = form.querySelector('[data-sf-go]');
  if (!go) return;
  const agree = form.dataset.sfAgree === '1' && total != null;
  const name = agree ? sayIn(form, 'changedOk', { total: money(total) }) : sayIn(form, 'submit');
  go.textContent = agree || total == null || answer.ready === false ? name : name + ' · ' + money(total);
}

/** The open and shut of the summary: shut on a phone, open when something changed and needs reading. */
export function openSummary(form, open) {
  const body = form.querySelector('#sf-sum-body');
  const head = form.querySelector('[data-sf-sum-toggle]');
  if (!body || !head) return;
  body.hidden = !open;
  head.setAttribute('aria-expanded', open ? 'true' : 'false');
}

/** The list the area field searches: the governorate's own areas, and nothing when it has none. */
export function fillAreas(form, areas) {
  for (const group of ['self', 'other']) {
    const list = document.querySelector(`#${at(group, 'area')}-list`);
    if (!list) continue;
    list.textContent = '';
    for (const one of areas) {
      const option = document.createElement('option');
      option.value = String(one.id);
      option.label = one.label || String(one.id);
      list.append(option);
    }
  }
}

/** The areas of one governorate, asked of the page itself. */
export async function areasOf(state, lang) {
  if (!state) return [];
  try {
    const response = await fetch(`/checkout/?part=areas&state=${encodeURIComponent(state)}&lang=${lang}`, {
      headers: { accept: 'application/json' },
    });
    const answer = await response.json();
    return Array.isArray(answer.areas) ? answer.areas : [];
  } catch (error) {
    return []; // no list: the field stays optional and the server still checks it
  }
}

/** The words under the bar: the sentence that says where the press has got to. */
export function say(form, key, fill) {
  const line = form.querySelector('[data-sf-status]');
  if (line) line.textContent = sayIn(form, key, fill);
}
