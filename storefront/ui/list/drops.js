// SF-010 · the `top` layout's filters: one dropdown for each group, in a row above the grid, with the same values
// and the same form as the sheet so the address they send is the one the sheet sends (spec §1, row 12).
import { esc, href } from '../escape.js';
import { priceHtml } from './filters.js';

/** One value of a group inside a dropdown: the box, the name, and the number behind it. */
function dropValueHtml(tax, value) {
  const on = value.on === true;
  return `<label class="sf-value${on ? ' sf-value-on' : ''}">
<input type="checkbox" name="filter_${esc(tax)}" value="${esc(value.slug)}"${on ? ' checked' : ''}>
<span class="sf-value-name">${esc(value.label)}</span><span class="sf-value-count">${esc(value.count)}</span></label>`;
}

/** One dropdown: the group's name on the button, its values under it, and whether any of them is chosen. */
function dropHtml(group) {
  const values = (group.values || []).filter((one) => one.count > 0 || one.on === true);
  if (!values.length) return '';
  const tax = group.taxonomy || group.key;
  const chosen = values.filter((one) => one.on === true).length;
  const valuesHtml = values.map((one) => dropValueHtml(tax, one)).join('');
  const chosenHtml = chosen ? ` <span class="sf-drop-n">${esc(chosen)}</span>` : '';
  return `<details class="sf-drop${chosen ? ' sf-drop-on' : ''}" data-sf-drop>
<summary class="sf-drop-head">${esc(group.label)}${chosenHtml}</summary>
<div class="sf-drop-in">${valuesHtml}</div></details>`;
}

/** The row of dropdowns: the price first, then the groups, and a way to apply them for a visitor with no script. */
export function drops({ list, words, bare = '/' }) {
  const priceBlockHtml = priceHtml(list.price, words, (list.question && list.question.filters) || {});
  const priceDropHtml = priceBlockHtml
    ? `<details class="sf-drop sf-drop-price" data-sf-drop><summary class="sf-drop-head">${
      esc(words.price)
    }</summary><div class="sf-drop-in">${priceBlockHtml}</div></details>`
    : '';
  const groupsHtml = priceDropHtml + (list.groups || []).map(dropHtml).filter(Boolean).join('');
  if (!groupsHtml) return '';
  return `<form class="sf-drops" id="sf-ask" method="get" data-sf-filters data-sf-drops>
<div class="sf-drops-row">${groupsHtml}</div>
<div class="sf-drops-foot"><button class="sf-drops-apply" type="submit">${esc(words.apply)}</button>
<a class="sf-drops-clear" href="${href(bare)}">${esc(words.clear)}</a></div></form>`;
}
