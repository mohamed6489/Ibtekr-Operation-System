// SF-011 · the information table: the product's own attributes in the order the data gives them, the hidden ones left
// out, and the brand last when the data did not put it among them (§2 row 37).
import { esc, href } from '../escape.js';

/** One value: a link when the shop gave it a page, the plain name when it did not. */
const valueHtml = (value) => (value.to ? `<a href="${href(value.to)}">${esc(value.label)}</a>` : esc(value.label));

/** One row: its name and its values, comma-joined. */
const rowHtml = (label, valuesHtml) =>
  `<tr class="sf-fact"><th class="sf-fact-n" scope="row">${
    esc(label)
  }</th><td class="sf-fact-v">${valuesHtml}</td></tr>`;

/** The values of one attribute group, as links or names in the order the group gave them. */
function valuesOf(group) {
  const ones = (group.values || []).map(valueHtml);
  return ones.join('، ');
}

/** The brand row: only when the data did not already carry a brand attribute of its own. */
function brandRowHtml(product, groups, words) {
  if (groups.some((group) => group.key === 'pa_brand')) return '';
  const brand = product.brand;
  if (!brand) return '';
  return rowHtml(words.brand, valueHtml({ label: brand.name, to: brand.to }));
}

/** The table, or nothing at all when the product has no attribute to show. */
export function facts({ product, words }) {
  const groups = (product.options || []).filter((group) => group.show && (group.values || []).length);
  const rows = groups.map((group) => rowHtml(group.label || group.key, valuesOf(group))).join('');
  const rowsHtml = rows;
  const brandHtml = brandRowHtml(product, groups, words);
  if (!rows && !brandHtml) return '';
  return `<table class="sf-facts" data-sf-facts><caption class="sf-sr">${esc(words.tabInfo)}</caption>
<tbody>${rowsHtml}${brandHtml}</tbody></table>`;
}
