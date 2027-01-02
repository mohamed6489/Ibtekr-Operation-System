// أكواد الكوبونات (SF-023 §2 · 23.7): الأكواد اللي عليها `is_public` بس، بنصها، وضغطة = نسخ.
// الأكواد بتيجي من القراية (`block.codes`)، والمستند بيقول العنوان والعدد بس — فكود بقى خاص بعد النشر مابيبانش،
// لأن اللي بيقرا مابيقراهوش أصلًا.
import { esc } from '../escape.js';
import { onAttr } from './on.js';
import { marksHtml } from './marks.js';

/** الأكواد: زرار لكل كود، ونصه هو اللي بيتنسخ، والكلام اللي جنبه (لو فيه). */
export const coupons = (block) => {
  const codes = (block.codes || []).filter((one) => one && one.code);
  if (!codes.length) return '';
  const words = marksHtml(block.words || '', block.pictures, '(max-width:1023px) 90vw, 720px');
  const list = codes.map((one) =>
    `<li class="sf-code"><button type="button" class="sf-copy" data-sf-copy="${esc(one.code)}">${
      esc(one.code)
    }</button>${one.say ? `<span class="sf-say">${esc(one.say)}</span>` : ''}</li>`
  ).join('');
  return `<section class="sf-coupons" data-sf-block="coupons"${onAttr(block)}><div class="sf-wrap">
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
${words ? `<div class="sf-rich">${words}</div>` : ''}
<ul class="sf-codes">${list}</ul></div></section>`;
};
