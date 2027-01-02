// What people said: their words, their name and their picture.
import { esc } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** One quote: its words, then who said it. */
const quoteHtml = (item) =>
  `<li class="sf-quote">
${item.words ? `<blockquote class="sf-quote-w">${esc(item.words)}</blockquote>` : ''}
${item.pic ? picture(item.pic, { alt: item.name || '', sizes: '96px' }) : ''}
${item.name ? `<cite class="sf-quote-n">${esc(item.name)}</cite>` : ''}</li>`;

/** The quotes of a page, in their order. */
export const quotes = (block) => {
  const items = (block.items || []).filter((one) => one && one.words);
  if (!items.length) return '';
  return `<section class="sf-quotes" data-sf-block="quotes"${onAttr(block)}><div class="sf-wrap">
<ul class="sf-quotes-in">${items.map(quoteHtml).join('')}</ul></div></section>`;
};
