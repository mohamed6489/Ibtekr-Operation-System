// One thing on offer: its picture on one side, its name, its words and its price on the other.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';
import { marksHtml } from './marks.js';

/** The price line: the price, and the price before it when there is one; nothing at all when there is no price. */
const priceHtml = (block) => {
  if (!block.price) return '';
  const wasHtml = block.was ? `<s class="sf-was">${esc(block.was)}</s>` : '';
  return `<p class="sf-price">${esc(block.price)}${wasHtml}</p>`;
};

/** One thing on offer: its picture, its title, its words, its price and the way to it. */
export const feature = (block) => {
  const richHtml = marksHtml(block.rich || '', block.pictures, '(max-width:1023px) 90vw, 560px');
  const sizes = '(max-width:1023px) 90vw, 560px';
  const pictureHtml = block.pic ? picture(block.pic, { alt: block.title || '', sizes }) : '';
  if (!richHtml && !pictureHtml && !block.title) return '';
  const buttonHtml = block.to && block.button
    ? `<a class="sf-btn" href="${href(block.to)}">${esc(block.button)}</a>`
    : '';
  return `<section class="sf-feature" data-sf-block="feature"${onAttr(block)}><div class="sf-wrap">
${pictureHtml}<div class="sf-feature-in">
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
${priceHtml(block)}<div class="sf-rich">${richHtml}</div>${buttonHtml}</div></div></section>`;
};
