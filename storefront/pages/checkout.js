// SF-018 · the checkout's page: the three steps, the fields in the order the brief gives them, the summary the script
// fills, and the bar at the bottom with the button. The page opens with the fields it can draw without the shop; the
// script adds the governorates and the lines. Without a script it says so and sends the visitor back to the cart.
import { esc, href } from '../ui/escape.js';
import { addressHtml, fieldHtml, otherHtml, stepsHtml } from '../ui/checkout/fields.js';
import { savedHtml } from '../ui/checkout/saved.js';
import { summaryHtml } from '../ui/checkout/summary.js';
import { checkoutWords } from '../words/checkout.js';

/** The page whole: steps, form, summary, the bar, and the words the script reads off the region. */
export function draw({ lang = 'en', data = null, sitekey = '', wa = '' } = {}) {
  const base = checkoutWords(lang);
  const words = { ...base, cod: (data && data.words && data.words.cod) || base.cod };
  const states = data && Array.isArray(data.states) ? data.states : [];
  const attrsHtml = Object.entries(words).filter(([, v]) => typeof v === 'string')
    .map(([k, v]) => `data-sf-say-${esc(k)}="${esc(v)}"`).join(' ');
  return `${stepsHtml(words)}
<form class="sf-checkout" data-sf-checkout data-sf-lang="${esc(lang)}" data-sf-sitekey="${esc(sitekey)}"
  data-sf-wa="${esc(wa)}" novalidate ${attrsHtml}>
  <fieldset class="sf-fields"><legend class="sf-legend">${esc(words.title)}</legend>
  ${savedHtml(words)}
  ${addressHtml(words, states)}
  ${fieldHtml('email', words, 'type="email" autocomplete="email" maxlength="120" dir="ltr"')}
  <div class="sf-co-field" data-sf-co-field="note"><label class="sf-label" for="sf-note">${esc(words.note)}</label>
  <textarea class="sf-input" id="sf-note" name="note" maxlength="500" rows="2"></textarea>
  <p class="sf-say" id="sf-note-say" data-sf-say-for="note" aria-live="polite">${esc(words.noteHint)}</p></div>
  <label class="sf-other"><input type="checkbox" id="sf-other" name="other" data-sf-other
    aria-controls="sf-other-fields">${esc(words.otherAddress)}</label>
  ${otherHtml(words, states)}
  <div class="sf-trap" aria-hidden="true"><label for="sf-trap">trap</label>
  <input id="sf-trap" name="trap" type="text" tabindex="-1" autocomplete="off" data-sf-trap></div>
  <label class="sf-terms"><input type="checkbox" id="sf-terms" name="terms" data-sf-terms required>
    <span>${esc(words.terms)}</span></label>
  </fieldset>
  ${summaryHtml(words)}
  <p class="sf-pay"><span class="sf-pay-name">${esc(words.payment)}</span>
    <span class="sf-pay-cod" data-sf-cod>${esc(words.cod)}</span></p>
  <div class="sf-co-bar"><a class="sf-btn" href="${href(lang === 'ar' ? '/ar/cart/' : '/cart/')}">${esc(words.back)}</a>
    <p class="sf-say" data-sf-say-for="submit" data-sf-status aria-live="polite"></p>
    <div class="sf-human" data-sf-human-box hidden></div>
    <button class="sf-btn sf-btn-go" type="submit" data-sf-go disabled>${esc(words.submit)}</button></div>
</form>
<noscript><div class="sf-noscript"><p>${esc(words.noScript)}</p></div></noscript>`;
}
