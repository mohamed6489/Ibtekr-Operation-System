// SF-010 · the filter form: one `<form method="get">`, written once, that works with no script at all. The price
// first, then the groups in the order the shop gave them, each value with the number of products behind it
// (brief §2, spec §2 rows 12–19).
import { esc, href } from '../escape.js';

/** The price's two ends: from and to, in steps of fifty, and nothing when the list has no price to speak of. */
export function priceHtml(price, words, chosen = {}) {
  if (!price || price.min == null || price.min === price.max) return '';
  // empty unless the visitor chose an end: the range the list has is in the placeholders, and an empty box is not sent
  const ends = [['min_price', words.min, words.minSay, price.min, chosen.min], [
    'max_price',
    words.max,
    words.maxSay,
    price.max,
    chosen.max,
  ]];
  const inputsHtml = ends.map(([name, label, say, most, at]) =>
    `<label class="sf-price-end"><span>${esc(label)}</span><input type="number" name="${
      esc(name)
    }" inputmode="numeric" step="50" min="0"${at == null ? '' : ` value="${esc(at)}"`} placeholder="${
      esc(say)
    }" aria-label="${esc(say)}"
  data-sf-most="${esc(most)}"></label>`
  ).join('');
  return `<fieldset class="sf-group sf-group-price"><legend>${esc(words.price)}</legend>${inputsHtml}</fieldset>`;
}

/** One value of a filter: a checkbox carrying its slug, ticked when it is chosen, and the number behind it. */
function valueHtml(tax, value) {
  const on = value.on === true;
  return `<label class="sf-value${on ? ' sf-value-on' : ''}">
<input type="checkbox" name="filter_${esc(tax)}" value="${esc(value.slug)}"${on ? ' checked' : ''}>
<span class="sf-value-name">${esc(value.label)}</span><span class="sf-value-count">${esc(value.count)}</span></label>`;
}

/** One group: its own name, and the values that bring something or are chosen. */
function groupHtml(group) {
  const values = (group.values || []).filter((one) => one.count > 0 || one.on === true);
  if (!values.length) return '';
  const tax = group.taxonomy || group.key;
  const valuesHtml = values.map((one) => valueHtml(tax, one)).join('');
  return `<fieldset class="sf-group"><legend>${esc(group.label)}</legend>${valuesHtml}</fieldset>`;
}

/** The whole form: the price, the groups, and a button for the visitor who has no script. */
export function filters({ list, words, bare = '/' }) {
  const groupsHtml = (list.groups || []).map(groupHtml).filter(Boolean).join('');
  const insideHtml = `${priceHtml(list.price, words, (list.question && list.question.filters) || {})}${groupsHtml}`;
  if (!insideHtml) return '';
  return `<form class="sf-filters" id="sf-ask" method="get" data-sf-filters>
<button class="sf-filters-shut" type="button" data-sf-shut aria-label="${esc(words.shut)}">×</button>
${insideHtml}
<div class="sf-filters-foot"><button class="sf-filters-apply" type="submit">${esc(words.apply)}</button>
<a class="sf-filters-clear" href="${href(bare)}">${esc(words.clear)}</a></div></form>`;
}
