// SF-016 · the cart's page: the band with the three steps, and the region the script fills. The page opens with its
// lines already on it - the script draws them from the last answer it had, then asks the server for the prices - so a
// visitor never sees an empty screen and then a jump. Without a script it says so, and offers the shop and WhatsApp.
import { esc, href } from '../ui/escape.js';
import { cartWords } from '../words/cart.js';

/** The three steps over the cart: which one this page is, and which ones are still ahead. */
const stepsHtml = (words) =>
  `<ol class="sf-steps">${
    words.steps.map((step, at) => {
      const now = at === 0;
      return `<li class="sf-step${now ? ' sf-step-now' : ''}"${now ? ' aria-current="step"' : ''}>${esc(step)}</li>`;
    }).join('')
  }</ol>`;

/** The way back to the shop, drawn with the shop's own button, the address going through href() where it is written. */
const shopLink = (lang, words) =>
  `<a class="sf-btn" href="${href(lang === 'ar' ? '/ar/shop/' : '/shop/')}">${esc(words.keepLooking)}</a>`;

/** The words the script needs, on the region the way the rest of the shop carries them: one attribute a word. */
const sayAttrs = (words) =>
  Object.entries(words)
    .filter(([, value]) => typeof value === 'string')
    .map(([key, value]) => `data-sf-say-${esc(key)}="${esc(value)}"`).join(' ');

/** The page whole: its steps, the region the script fills, and what it says without a script. */
export function draw({ lang = 'en', band = '' } = {}) {
  const words = cartWords(lang);

  // the page's one h1 is the shell's, the way every other page carries it: the cart adds the steps and the region
  return `${stepsHtml(words)}
<form class="sf-cart-coupon" data-sf-coupon>
  <label class="sf-cart-coupon-label" for="sf-code">${esc(words.coupon)}</label>
  <input class="sf-cart-coupon-field" id="sf-code" name="code" type="text" autocomplete="off" maxlength="30"
    inputmode="latin" spellcheck="false">
  <button class="sf-cart-coupon-go" type="submit">${esc(words.couponApply)}</button>
</form>
<p class="sf-cart-announce" data-sf-announce role="status" aria-live="polite"></p>
<div class="sf-cart" data-sf-cart data-sf-lang="${esc(lang)}"
  data-sf-next="${href(lang === 'ar' ? '/ar/checkout/' : '/checkout/')}" ${sayAttrs(words)}>
  <p class="sf-cart-empty">${esc(words.empty)}</p>
  <p class="sf-cart-empty-words">${esc(words.emptyWords)}</p>
</div>
<noscript><div class="sf-cart-noscript"><p>${esc(words.noScript)}</p>
<p>${shopLink(lang, words)}</p></div></noscript>`;
}
