// The brands: a picture and a name each, the way to the brand.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** The brands of the shop, on the shop's green, with their names in gold. */
export const brands = (block) => {
  const logos = (block.logos || []).filter((logo) => logo && logo.label);
  if (!logos.length) return '';
  const logosHtml = logos.map((logo) => {
    const drawnHtml = logo.pic ? picture(logo.pic, { alt: logo.label, sizes: '160px' }) : '';
    return `<a class="sf-brand" href="${href(logo.to)}">${drawnHtml}<span class="sf-brand-n">${
      esc(logo.label)
    }</span></a>`;
  }).join('');
  return `<section class="sf-brands" data-sf-block="brands"${onAttr(block)}><div class="sf-wrap">
${block.kicker ? `<p class="sf-kicker">${esc(block.kicker)}</p>` : ''}
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
<div class="sf-brands-in">${logosHtml}</div></div></section>`;
};
