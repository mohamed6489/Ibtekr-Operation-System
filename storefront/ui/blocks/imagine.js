// «ابني أوضتك» (SF-023 §2): صورة وزرار. الصورة من عندنا، والزرار بيودّي على صفحة التخيّل — ومفيش سكريبت من برّه.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** الصورة والزرار: صورة من غير زرار تفضل صورة، وزرار من غير صورة مابيرسمش البلوك. */
export const imagine = (block) => {
  if (!block || !block.pic || !block.pic.src) return '';
  const to = block.to || '/imagine/';
  return `<section class="sf-imagine" data-sf-block="imagine"${onAttr(block)}><div class="sf-wrap">
${picture(block.pic, { alt: block.button || '', sizes: '(max-width:1023px) 90vw, 960px' })}
${block.button ? `<a class="sf-btn sf-imagine-a" href="${href(to)}">${esc(block.button)}</a>` : ''}</div></section>`;
};
