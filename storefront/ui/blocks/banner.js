// The banner: a picture that is a link, the wide one or the phone's own, and the words that stand for it.
import { href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** The banner's slides, each a link around the picture made for the screen that shows it. */
export const banner = (block) => {
  const slides = (block.slides || []).filter((slide) => slide && (slide.wide || slide.phone));
  if (!slides.length) return '';
  const slidesHtml = slides.map((slide, i) => {
    const drawnHtml = picture(slide.wide || slide.phone, {
      alt: slide.label,
      sizes: '100vw',
      priority: i === 0,
      phone: slide.phone,
    });
    return `<a class="sf-slide" href="${href(slide.to)}">${drawnHtml}</a>`;
  }).join('');
  return `<section class="sf-banner" data-sf-block="banner"${onAttr(block)}>${slidesHtml}</section>`;
};
