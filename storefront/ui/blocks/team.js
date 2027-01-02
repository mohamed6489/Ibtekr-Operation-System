// The people of the page: a picture, a name and what they do.
import { esc } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** One person: their picture, their name and their role. */
const personHtml = (item) =>
  `<li class="sf-person">
${item.pic ? picture(item.pic, { alt: item.name || '', sizes: '220px' }) : ''}
${item.name ? `<h3 class="sf-person-n">${esc(item.name)}</h3>` : ''}
${item.role ? `<p class="sf-person-r">${esc(item.role)}</p>` : ''}</li>`;

/** The people of the page, in their order. */
export const team = (block) => {
  const items = (block.items || []).filter((one) => one && (one.name || one.pic));
  if (!items.length) return '';
  return `<section class="sf-team" data-sf-block="team"${onAttr(block)}><div class="sf-wrap">
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
<ul class="sf-team-in">${items.map(personHtml).join('')}</ul></div></section>`;
};
