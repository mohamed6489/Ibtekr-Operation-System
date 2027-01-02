// A maker's story: the picture on one side, the words and the way to the story on the other.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** The words that stand for the picture: the heading of the story, or its title when it has none. */
const altOf = (block) => block.heading || block.title || '';

/** The story of a maker: its picture, then the words, and the way to the whole story. */
export const story = (block) => {
  const words = (block.words || []).filter(Boolean);
  const pictureHtml = block.pic
    ? picture(block.pic, { alt: altOf(block), sizes: '(max-width:1023px) 90vw, 600px' })
    : '';
  if (!words.length && !pictureHtml) return '';
  const buttonHtml = block.to && block.button
    ? `<a class="sf-btn" href="${href(block.to)}">${esc(block.button)}</a>`
    : '';
  return `<section class="sf-story" data-sf-block="story"${onAttr(block)}><div class="sf-wrap">
${pictureHtml}<div class="sf-story-in">
${block.kicker ? `<p class="sf-kicker">${esc(block.kicker)}</p>` : ''}
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
${block.heading ? `<h3 class="sf-story-h">${esc(block.heading)}</h3>` : ''}
${words.map((one) => `<p class="sf-story-w">${esc(one)}</p>`).join('')}
${buttonHtml}</div></div></section>`;
};
