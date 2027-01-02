// SF-010 · the `tiles` layout's children: square tiles with the picture, the name and the count, in place of the
// circles, for a category that has categories under it (spec §1, row 6).
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';

/** How many products stand behind one child, in the page's own words, or nothing when the shop did not count. */
function countHtmlOf(child, words) {
  if (child.count == null) return '';
  const one = child.count === 1;
  return `<span class="sf-child-n">${esc(child.count)} ${esc(one ? words.product : words.products)}</span>`;
}

/** One child: its picture, its name, and how many products are behind it. */
function tileHtml(child, words) {
  const imageHtml = child.image
    ? picture({ src: child.image, set: child.set }, {
      alt: '',
      sizes: '(min-width:1024px) 240px, 45vw',
      className: 'sf-child-pic',
    })
    : '<span class="sf-child-pic sf-child-none" aria-hidden="true"></span>';
  const countHtml = countHtmlOf(child, words);
  return `<li class="sf-child"><a class="sf-child-link" href="${href(child.to)}">${imageHtml}
<span class="sf-child-name">${esc(child.label)}</span>${countHtml}</a></li>`;
}

/** The tiles of the children, or nothing when the list has none. */
export function childTiles({ children = [], words }) {
  const ones = (children || []).filter((child) => child && child.label && child.to);
  if (!ones.length || !words) return '';
  const onesHtml = ones.map((child) => tileHtml(child, words)).join('');
  return `<ul class="sf-children" data-sf-children>${onesHtml}</ul>`;
}
