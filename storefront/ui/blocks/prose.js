// Words of a page: a small line above the title, the title, and the text the old site wrote.
import { esc } from '../escape.js';
import { onAttr } from './on.js';
import { marksHtml } from './marks.js';

/** Words of a page: the kicker, the title, and the text with its pictures where the old page had them. */
export const prose = (block) => {
  const richHtml = marksHtml(block.rich || block.html || '', block.pictures, '(max-width:1023px) 90vw, 720px');
  if (!richHtml && !block.title) return '';
  return `<section class="sf-prose" data-sf-block="prose"${onAttr(block)}><div class="sf-wrap">
${block.kicker ? `<p class="sf-kicker">${esc(block.kicker)}</p>` : ''}
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
<div class="sf-rich">${richHtml}</div></div></section>`;
};
