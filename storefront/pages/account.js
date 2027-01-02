// SF-036 · «حسابي»'s empty template: the two sections the script fills (the orders and the address book), the way out,
// and the login screen that stands in its place for a visitor who is not signed in. Nothing of the person is here.
// Brief: brief-SF-036-v1.md §3.
import { esc } from '../ui/escape.js';
import { accountWords } from '../words/account.js';
import { messageWords } from '../words/messages.js';
import { statusWords } from '../words/status.js';
import { ordersHtml } from '../ui/account/orders.js';
import { addressesHtml } from '../ui/account/addresses.js';
import { draw as drawLogin } from './login.js';

/** The two ways out: the one device, and every device that number is signed in on. */
function outHtml(words) {
  return `<section class="sf-acc-out" data-sf-acc-out>
    <button class="sf-acc-leave" type="button" data-sf-acc-leave>${esc(words.out)}</button>
    <button class="sf-acc-leave-all" type="button" data-sf-acc-leave-all>${esc(words.outAll)}</button>
    <p class="sf-acc-note">${esc(words.outAllNote)}</p>
  </section>`;
}

/** The visitor's place: the login screen as it is, and the words that say why it is there. */
function gateHtml(words, lang, wa, sitekey) {
  return `<section class="sf-acc-gate" data-sf-acc-gate hidden>
    <p class="sf-acc-why">${esc(words.signedOutWhy)}</p>
    ${drawLogin({ lang, wa, sitekey })}
  </section>`;
}

/** The page whole: one region, its words, the two sections, and the two states of the visitor. */
export function draw({ lang = 'en', wa = '', sitekey = '', open = '', edit = false } = {}) {
  const words = accountWords(lang);
  const answersJson = JSON.stringify(messageWords(lang));
  const statesJson = JSON.stringify(statusWords(lang));
  const attrsHtml = Object.entries(words).filter(([, v]) => typeof v === 'string')
    .map(([k, v]) => `data-sf-say-${esc(k)}="${esc(v)}"`).join(' ');
  return `<div class="sf-acc" data-sf-account data-sf-lang="${esc(lang)}" data-sf-answers="${esc(answersJson)}"
    data-sf-acc-open="${esc(open)}" data-sf-states="${esc(statesJson)}" data-sf-wa="${esc(wa)}"${
    edit ? ' data-sf-acc-edit="1"' : ''
  } ${attrsHtml}>
  <h1 class="sf-acc-title">${esc(words.title)}</h1>
  <p class="sf-acc-intro">${esc(words.intro)}</p>
  <p class="sf-acc-wait" data-sf-acc-wait aria-live="polite">${esc(words.waiting)}</p>
  <div class="sf-acc-body" data-sf-acc-body hidden>
    <section class="sf-acc-order-one" data-sf-acc-order hidden></section>
    ${ordersHtml(words)}
    ${addressesHtml(words)}
    ${outHtml(words)}
  </div>
  ${gateHtml(words, lang, wa, sitekey)}
  <p class="sf-acc-ways"><a class="sf-acc-way" href="${lang === 'ar' ? '/ar/shop/' : '/shop/'}">${
    esc(words.shop)
  }</a></p>
</div>
<noscript><p class="sf-say">${esc(words.noScript)}</p></noscript>`;
}
