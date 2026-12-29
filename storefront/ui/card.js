// A product in a list: the same card on the home page, in a category, in the search and under a product.
import { esc, href } from './escape.js';
import { I } from './icons.js';
import { picture } from './picture.js';

const AR = (l) => l === 'ar', T = (l, en, ar) => (AR(l) ? ar : en);
/** 2650 → «2,650 EGP», the digits of the site in both languages, the number first in both (`bdi`: an Arabic line would turn them round). */
export const money = (n) => `<bdi>${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}\u00a0EGP</bdi>`;
export function price(c, lang) {
  if (c.price === null || c.price === undefined) return '';
  const from = c.to ? `<span class="sf-from">${T(lang, 'From', 'من')}</span> ` : '', was = c.was ? `<del><span class="sf-sr">${T(lang, 'It was ', 'كان ')}</span>${money(c.was)}</del> ` : '';
  return `<p class="sf-price">${was}${from}<ins>${c.was ? `<span class="sf-sr">${T(lang, 'now ', 'دلوقتي ')}</span>` : ''}${money(c.price)}</ins></p>`;
}
export function card(c, lang, { sizes = '(min-width:1024px) 300px, (min-width:600px) 30vw, 62vw', level = 3 } = {}) {
  const to = href(c.path), name = esc(c.name), go = c.choose || c.custom;
  const act = c.stock === false ? `<a class="sf-add sf-gone" href="${to}">${T(lang, 'Out of stock', 'خلص دلوقتي')}</a>` : go ? `<a class="sf-add" href="${to}" aria-label="${T(lang, 'Select options', 'اختار')}: ${name}">${c.custom && !c.choose ? T(lang, 'Customize', 'خصّصها') : T(lang, 'Select options', 'حدد الاختيارات')}</a>`
    : c.price === null || c.price === undefined ? `<a class="sf-add" href="${to}" aria-label="${T(lang, 'Read more', 'اقرأ المزيد')}: ${name}">${T(lang, 'Read more', 'اقرأ المزيد')}</a>`
    : `<button class="sf-add" type="button" data-sf-add="${esc(c.id)}" aria-label="${T(lang, 'Add to cart', 'أضف إلى السلة')}: ${name}">${T(lang, 'Add to cart', 'أضف إلى السلة')}</button>`;
  return `<article class="sf-card" data-sf-card="${esc(c.id)}"><a class="sf-card-p" href="${to}" tabindex="-1" aria-hidden="true">${picture({ src: c.image, set: c.set }, { sizes })}</a>${c.off ? `<span class="sf-off"><span class="sf-sr">${T(lang, 'Discount ', 'خصم ')}</span><bdi>-${esc(c.off)}%</bdi></span>` : ''}<button class="sf-wish" type="button" data-sf-wish="${esc(c.id)}" aria-pressed="false" aria-label="${T(lang, 'Add to wishlist', 'أضف إلى المفضلة')}: ${name}">${I.heart}</button>
<h${level} class="sf-card-n"><a href="${to}">${name}</a></h${level}>${price(c, lang)}${act}</article>`;
}
