// The shop's own pictures, side by side: what a visitor sees before he reads a word.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** The shop's pictures in a row, and the whole row a link to where they are kept — named by the row's title. */
export const photos = (block) => {
  const pics = (block.pics || []).filter((one) => one && one.src);
  if (!pics.length) return '';
  const picsHtml = pics.map((one) => picture(one, { alt: '', sizes: '(max-width:1023px) 45vw, 220px' })).join('');
  const rowHtml = `<div class="sf-photos-in">${picsHtml}</div>`;
  const linkedHtml = block.to && block.title
    ? `<a class="sf-photos-a" href="${href(block.to)}" aria-label="${esc(block.title)}">${rowHtml}</a>`
    : rowHtml;
  return `<section class="sf-photos" data-sf-block="photos"${onAttr(block)}><div class="sf-wrap">
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
${linkedHtml}</div></section>`;
};
