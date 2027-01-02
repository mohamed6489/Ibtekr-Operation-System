// SF-018 · the checkout's fields, one field drawn one way: its label, its own input, and the line under it that says
// what is wrong, tied by aria-describedby. The same six fields are drawn twice — the buyer's, and the other address the
// brief opens under the checkbox. Brief: brief-SF-018-v1.md §2 (the order of the fields, the governorate at 3).
import { esc } from '../escape.js';

/** The three steps over the page, the first one behind and this one now. */
export const stepsHtml = (words) =>
  `<ol class="sf-steps">${
    words.steps.map((step, at) => {
      const now = at === 1;
      return `<li class="sf-step${now ? ' sf-step-now' : ''}"${now ? ' aria-current="step"' : ''}>${esc(step)}</li>`;
    }).join('')
  }</ol>`;

/** The name a field's id starts with: the buyer's fields are `sf-`, the other address's are `sf-other-`. */
export const prefixOf = (group) => (group === 'other' ? 'sf-other-' : 'sf-');

/** One field: label, input, and the say line the script writes the sentence into. */
export function fieldHtml(id, words, extraHtml = '', group = 'self') {
  const at = prefixOf(group) + id;
  return `<div class="sf-co-field" data-sf-co-field="${esc(id)}">
  <label class="sf-label" for="${esc(at)}">${esc(words[id] || '')}</label>
  <input class="sf-input" id="${esc(at)}" name="${esc(id)}" type="text" ${extraHtml}>
  <p class="sf-say" id="${esc(at)}-say" data-sf-say-for="${esc(id)}" aria-live="polite">
    ${esc(words[`${id}Hint`] || '')}</p>
</div>`;
}

/** The governorate: the shop's own list, drawn where the page is served, so the field works before the script runs. */
export function stateHtml(words, states = [], group = 'self') {
  const at = prefixOf(group) + 'state';
  const optionsHtml = states.map((one) => `<option value="${esc(one.code)}">${esc(one.label)}</option>`).join('');
  return `<div class="sf-co-field" data-sf-co-field="state">
  <label class="sf-label" for="${esc(at)}">${esc(words.state)}</label>
  <select class="sf-input" id="${esc(at)}" name="state" required>
    <option value="">${esc(words.stateHint)}</option>${optionsHtml}</select>
  <p class="sf-say" id="${esc(at)}-say" data-sf-say-for="state" aria-live="polite">${esc(words.stateHint)}</p></div>`;
}

/** The area: a search field over the list the script brings when a governorate is chosen. */
export function areaHtml(words, group = 'self') {
  const at = prefixOf(group) + 'area';
  return `<div class="sf-co-field" data-sf-co-field="area">
  <label class="sf-label" for="${esc(at)}">${esc(words.area)}</label>
  <input class="sf-input" id="${esc(at)}" name="area" type="search" autocomplete="off" list="${esc(at)}-list">
  <datalist id="${esc(at)}-list" data-sf-areas></datalist>
  <p class="sf-say" id="${esc(at)}-say" data-sf-say-for="area" aria-live="polite">${esc(words.areaHint)}</p></div>`;
}

/** The six fields of one address, in the brief's order: the person's three, then the delivery's four. */
export const addressHtml = (words, states = [], group = 'self') =>
  [
    fieldHtml('name', words, 'autocomplete="name" maxlength="80" required', group),
    fieldHtml('phone', words, 'inputmode="tel" autocomplete="tel" maxlength="20" dir="ltr" required', group),
    stateHtml(words, states, group),
    areaHtml(words, group),
    fieldHtml('street', words, 'autocomplete="street-address" maxlength="200" required', group),
    fieldHtml('mark', words, 'maxlength="120"', group),
  ].join('');

/** The other address: the same six, out of sight and out of the tab order until the checkbox opens them. */
export const otherHtml = (words, states = []) =>
  `<div class="sf-other-fields" data-sf-other-fields hidden>
${addressHtml(words, states, 'other')}</div>`;
