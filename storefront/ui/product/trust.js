// SF-011 · under the buy column: the installment picture the shop drew for this language, three lines it promises,
// and the three empty places the next packages fill — seller, imagine, bundle — with no height of their own (§2 29–30).
import { esc } from '../escape.js';
import { picture } from '../picture.js';
import { I } from '../icons.js';

/** One promise: its icon, and its words. */
const lineHtml = (iconHtml, said) => `<li class="sf-trust-one">${iconHtml}<span>${esc(said)}</span></li>`;

/** The three lines, in the order the shop promises them. */
export function trustHtml(words) {
  const onesHtml = lineHtml(I.eye, words.trustInspect) + lineHtml(I.badge, words.trustWarranty) +
    lineHtml(I.hand, words.trustMade);
  return `<ul class="sf-trust" data-sf-trust>${onesHtml}</ul>`;
}

/** The places the next packages fill, kept in the page so their order is settled here and nowhere else. */
export const slotsHtml = () =>
  '<div class="sf-slots"><div class="sf-slot" data-sf-slot="seller"></div>' +
  '<div class="sf-slot" data-sf-slot="imagine"></div><div class="sf-slot" data-sf-slot="bundle"></div></div>';

/** The installment picture of this language, or nothing when the shop has none. */
export function bannerHtml(site) {
  const banner = site && site.banner;
  if (!banner || !banner.src) return '';
  const alt = banner.alt || '';
  const picHtml = picture({ src: banner.src, set: banner.set }, { alt, sizes: '(min-width:1024px) 50vw, 100vw' });
  return `<div class="sf-banner-in" data-sf-banner>${picHtml}</div>`;
}
