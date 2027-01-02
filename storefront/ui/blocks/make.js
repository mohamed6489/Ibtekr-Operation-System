// The cards of what can be made: a picture, a title of two lines, the words under it, and the button.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** A title as the data writes it: a newline is where the second line starts. */
const linesOf = (text) => esc(text).split('\n').join('<br>');

/** The cards of what can be made, one under the other on a phone and side by side above it. */
export const make = (block) => {
  const cards = (block.cards || []).filter((card) => card && (card.title || card.pic));
  if (!cards.length) return '';
  const cardsHtml = cards.map((card) => {
    const drawnHtml = card.pic
      ? picture(card.pic, { alt: card.title || '', sizes: '(max-width:1023px) 90vw, 600px' })
      : '';
    const buttonHtml = card.to && card.button
      ? `<a class="sf-btn" href="${href(card.to)}">${esc(card.button)}</a>`
      : '';
    return `<article class="sf-make-c">${drawnHtml}<h3 class="sf-make-h">${linesOf(card.title || '')}</h3>${
      card.words ? `<p class="sf-make-w">${esc(card.words)}</p>` : ''
    }${buttonHtml}</article>`;
  }).join('');
  return `<section class="sf-make" data-sf-block="make"${onAttr(block)}><div class="sf-wrap">
<div class="sf-make-in">${cardsHtml}</div></div></section>`;
};
