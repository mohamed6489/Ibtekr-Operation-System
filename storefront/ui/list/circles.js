// SF-010 · the circles under the title: the list's own categories, a round picture and the name under it, in the order
// the shop put them, and nothing at all when there are none (spec §2 row 6).
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';

/** One circle: the category's picture, its name, and the address it opens. */
function circleHtml(child) {
  const imageHtml = child.image
    ? picture({ src: child.image, set: child.set }, { alt: '', sizes: '100px', className: 'sf-circle-pic' })
    : '<span class="sf-circle-pic sf-circle-none" aria-hidden="true"></span>';
  return `<li class="sf-circle"><a class="sf-circle-link" href="${href(child.to)}">${imageHtml}
<span class="sf-circle-name">${esc(child.label)}</span></a></li>`;
}

/** The row of circles, or nothing when the list has no categories under it. */
export function circles({ children = [] } = {}) {
  const ones = (children || []).filter((child) => child && child.label && child.to);
  if (!ones.length) return '';
  const onesHtml = ones.map(circleHtml).join('');
  return `<ul class="sf-circles" data-sf-circles>${onesHtml}</ul>`;
}
