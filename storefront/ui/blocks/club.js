// The club: its lines with a picture among them, then what a member says about it.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** One piece of a line: a word, a word in gold, or a picture that stands among them. */
const piece = (one) => {
  if (one && one.pic) return picture(one.pic, { alt: '', sizes: '393px' });
  return `<span class="sf-club-w${one && one.gold ? ' sf-gold' : ''}">${esc(one && one.text)}</span>`;
};

/** One line of the club's words, its pictures standing among them. */
const lineHtml = (line) => `<p class="sf-club-l">${line.map(piece).join(' ')}</p>`;

/** Who says it: the face, the name, and the part he plays. */
function whoHtml(block) {
  const faceHtml = block.face
    ? picture(block.face, { alt: block.name || '', sizes: '95px', className: 'sf-club-face' })
    : '';
  if (!block.name) return `<div class="sf-club-who">${faceHtml}</div>`;
  return `<div class="sf-club-who">${faceHtml}<p class="sf-club-n">${esc(block.name)}${
    block.role ? ` · ${esc(block.role)}` : ''
  }</p></div>`;
}

/** The club on the shop's green: its lines, a member's words, and the way to join. */
export const club = (block) => {
  const lines = (block.lines || []).filter((line) => Array.isArray(line) && line.length);
  if (!lines.length) return '';
  const pictureHtml = block.pic
    ? picture(block.pic, { alt: block.quote || '', sizes: '(max-width:1023px) 90vw, 600px' })
    : '';
  const quoteHtml = block.quote ? `<blockquote class="sf-club-q"><p>${esc(block.quote)}</p></blockquote>` : '';
  const buttonHtml = block.to && block.button
    ? `<a class="sf-btn" href="${href(block.to)}">${esc(block.button)}</a>`
    : '';
  return `<section class="sf-club" data-sf-block="club"${onAttr(block)}><div class="sf-wrap">
${pictureHtml}<div class="sf-club-in">${lines.map(lineHtml).join('')}</div>
${quoteHtml}${whoHtml(block)}${buttonHtml}</div></section>`;
};
