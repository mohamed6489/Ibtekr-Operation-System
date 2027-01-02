// A picture with things to find in it: each spot is a product, at its own percent of the picture.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** The stored percent as the nearest step of five: the class the style sheet knows the place by. */
const stepOf = (value) => Math.min(95, Math.max(0, Math.round((Number(value) || 0) / 5) * 5));

/** One spot: where it sits, and the product it opens. Without a product it is not drawn. */
const spotHtml = (spot) => {
  const to = spot.to || (spot.id ? `/product/${spot.id}/` : '');
  if (!to) return '';
  const place = `sf-x-${stepOf(spot.x)} sf-y-${stepOf(spot.y)}`;
  return `<a class="sf-spot ${esc(place)}" href="${href(to)}" aria-label="${esc(spot.name || '')}">
<span class="sf-spot-d"></span></a>`;
};

/** A picture and its spots; a picture with no live spot stands alone. */
export const look = (block) => {
  if (!block.pic) return '';
  const spotsHtml = (block.spots || []).map(spotHtml).filter(Boolean).join('');
  const pictureHtml = picture(block.pic, { alt: block.title || '', sizes: '(max-width:1023px) 96vw, 1080px' });
  return `<section class="sf-look" data-sf-block="look"${onAttr(block)}><div class="sf-wrap">
<div class="sf-look-pic">${pictureHtml}${spotsHtml}</div>
</div></section>`;
};
