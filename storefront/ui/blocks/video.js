// A video the page shows as its own picture: nothing is asked of YouTube until the visitor follows the link.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** The address of a video, from the id the old page kept. */
const toOf = (id) => (id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : '');

/** The picture of the video, as a link that opens it in a new tab. */
export const video = (block) => {
  const to = toOf(block.id);
  const sizes = '(max-width:1023px) 96vw, 960px';
  const pictureHtml = block.pic ? picture(block.pic, { alt: block.title || '', sizes }) : '';
  if (!pictureHtml) return '';
  const playHtml = `<span class="sf-play" aria-hidden="true"></span>`;
  return `<section class="sf-video" data-sf-block="video"${onAttr(block)}><div class="sf-wrap">
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
${
    to
      ? `<a class="sf-video-a" href="${href(to)}" target="_blank" rel="noopener">${pictureHtml}${playHtml}</a>`
      : pictureHtml
  }
</div></section>`;
};
