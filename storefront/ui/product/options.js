// SF-011 · the choices: one form that works with no script at all, a swatch for a colour and a chip for anything else,
// every value any variation uses, and a message beside the control instead of a browser alert (§2 rows 15–18).
import { esc, href } from '../escape.js';

/** The words of one value: its name, and that the shop has none left of it. */
const labelOf = (value, words) => (value.state === 'out' ? `${value.label} — ${words.soldOut}` : value.label);

/** One value as a swatch: a radio, the colour's own patch, and its name under it. */
function swatchHtml(value, key, words) {
  const on = value.state === 'on';
  return `<li class="sf-pick"><label class="sf-swatch${value.state === 'out' ? ' sf-swatch-out' : ''}">
<input class="sf-pick-in" type="radio" name="attribute_${esc(key)}" value="${esc(value.slug)}"${
    on ? ' checked' : ''
  }><span class="sf-swatch-dot" data-sf-color="${esc(value.slug)}"></span>
<span class="sf-swatch-name">${esc(labelOf(value, words))}</span></label></li>`;
}

/** One value as a chip, for a group the shop has no colour for: still a radio, so the form sends the same thing. */
function chipHtml(value, key, words) {
  const on = value.state === 'on';
  const classes = `sf-chip-pick${on ? ' sf-chip-pick-on' : ''}${value.state === 'out' ? ' sf-chip-pick-out' : ''}`;
  return `<li class="sf-pick"><label class="${esc(classes)}"><input class="sf-pick-in" type="radio"
name="attribute_${esc(key)}" value="${esc(value.slug)}"${on ? ' checked' : ''}>${
    esc(labelOf(value, words))
  }</label></li>`;
}

/** The values of one group, as swatches when the shop gave it colours and as chips when it did not. */
function valuesHtml(group, words, colors) {
  const drawn = (group.values || []).filter((value) => value.state !== 'none');
  const swatches = colors.has(group.key);
  const ones = drawn.map((
    value,
  ) => (swatches ? swatchHtml(value, group.key, words) : chipHtml(value, group.key, words)));
  const classes = `sf-picks${swatches ? ' sf-picks-color' : ''}`;
  return `<ul class="${esc(classes)}">${ones.join('')}</ul>`;
}

/** One group: its name above the values, and the hidden empty answer that lets the visitor pick none of it. */
function groupHtml(group, words, colors, chosen) {
  const drawn = (group.values || []).filter((value) => value.state !== 'none');
  if (!drawn.length) return '';
  const noneHtml = chosen ? '' : `<input type="hidden" name="attribute_${esc(group.key)}" value="">`;
  const valuesDrawnHtml = valuesHtml(group, words, colors);
  return `<fieldset class="sf-opt" data-sf-opt="${esc(group.key)}">${noneHtml}<legend class="sf-opt-name">${
    esc(group.label || group.key)
  }</legend>${valuesDrawnHtml}</fieldset>`;
}

/** The variations, as the page's own script reads them: the data the choice is worked out from, not a second copy. */
const varsAttr = (product) => {
  if (!product || !(product.variations || []).length) return '';
  const said = JSON.stringify({ variations: product.variations, first: product.first || {} });
  return ` data-sf-vars="${esc(said)}"`;
};

/** The choices as one form: the groups, the message a choice writes beside itself, and the way to clear them. */
export function options({ product, answer, words, colors = new Set(), path = '', query = '' }) {
  const groups = answer.options || [];
  if (!groups.length) return '';
  const chosen = groups.some((group) => group.values.some((value) => value.state === 'on'));
  const groupsHtml = groups.map((group) => groupHtml(group, words, colors, chosen)).join('');
  const bare = query ? `${path}?${query}` : path;
  const clearHtml = chosen
    ? `<a class="sf-clear" href="${href(bare)}" data-sf-clear aria-label="${esc(words.clearAria)}">${
      esc(words.clear)
    }</a>`
    : '';
  const sayHtml = ` data-sf-say-nomatch="${esc(words.msgNoMatch)}" data-sf-say-unavailable="${
    esc(words.msgUnavailable)
  }" data-sf-say-first="${esc(words.msgFirst)}"`;
  return `<form class="sf-choose" method="get" action="${href(path)}" data-sf-choose${
    varsAttr(product)
  }${sayHtml}>${groupsHtml}
<p class="sf-opt-msg" data-sf-opt-msg role="status"></p>
<button class="sf-choose-go" type="submit">${esc(words.showChoice)}</button>${clearHtml}</form>`;
}
