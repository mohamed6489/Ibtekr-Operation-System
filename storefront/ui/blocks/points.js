// What the page wants to say in a list: a number, a title and a line for each.
import { esc } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** One point: its number when it has one, its picture when it has one, its title and its words. */
const pointHtml = (item) => {
  const pictureHtml = item.pic ? picture(item.pic, { alt: item.title || '', sizes: '160px' }) : '';
  return `<li class="sf-point">${item.n ? `<span class="sf-point-n">${esc(item.n)}</span>` : ''}${pictureHtml}
${item.title ? `<h3 class="sf-point-h">${esc(item.title)}</h3>` : ''}
${item.words ? `<p class="sf-point-w">${esc(item.words)}</p>` : ''}</li>`;
};

/** The points of a page, in their order. */
export const points = (block) => {
  const items = (block.items || []).filter((one) => one && (one.title || one.words || one.pic));
  if (!items.length) return '';
  return `<section class="sf-points" data-sf-block="points"${onAttr(block)}><div class="sf-wrap">
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
<ul class="sf-points-in">${items.map(pointHtml).join('')}</ul></div></section>`;
};
