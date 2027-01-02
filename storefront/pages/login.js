// SF-019 · the login screen's empty template: the words the script reads off the region, and the four regions it draws
// into (the phone, the code, the ask-us line, the signed-in self). Nothing of the person is here — the script asks.
import { esc } from '../ui/escape.js';
import { loginWords } from '../words/login.js';
import { messageWords } from '../words/messages.js';

/** The two forms the screen starts with: the phone, and the code that follows it. */
function formsHtml(words) {
  return `<form class="sf-login-phone" data-sf-login-phone novalidate>
    <label class="sf-login-label" for="sf-login-phone">${esc(words.phone)}</label>
    <input class="sf-login-input" id="sf-login-phone" name="phone" type="tel" inputmode="tel"
      autocomplete="tel" dir="ltr" data-sf-login-phone-input placeholder="${esc(words.phoneHint)}">
    <button class="sf-login-go" type="submit" data-sf-login-send>${esc(words.send)}</button>
    <div class="sf-human" data-sf-human-box hidden></div>
  </form>
  <form class="sf-login-code" data-sf-login-code hidden novalidate>
    <label class="sf-login-label" for="sf-login-code">${esc(words.code)}</label>
    <input class="sf-login-input" id="sf-login-code" name="code" type="text" inputmode="numeric"
      autocomplete="one-time-code" dir="ltr" maxlength="6" data-sf-login-code-input
      placeholder="${esc(words.codeHint)}">
    <button class="sf-login-go" type="submit" data-sf-login-check>${esc(words.check)}</button>
    <button class="sf-login-again" type="button" data-sf-login-again hidden>${esc(words.again)}</button>
    <p class="sf-login-wait" data-sf-login-wait aria-live="polite" hidden></p>
  </form>`;
}

/** The page whole: one region, its words, and the answers the shop may give, all in the page's language. */
export function draw({ lang = 'en', wa = '', sitekey = '' } = {}) {
  const words = loginWords(lang);
  const answersJson = JSON.stringify(messageWords(lang));
  const attrsHtml = Object.entries(words).filter(([, v]) => typeof v === 'string')
    .map(([k, v]) => `data-sf-say-${esc(k)}="${esc(v)}"`).join(' ');
  return `<div class="sf-login" data-sf-login data-sf-lang="${esc(lang)}" data-sf-answers="${esc(answersJson)}"
    data-sf-wa="${esc(wa)}" data-sf-sitekey="${esc(sitekey)}" ${attrsHtml}>
  <h1 class="sf-login-title">${esc(words.title)}</h1>
  <p class="sf-login-intro">${esc(words.intro)}</p>
  ${formsHtml(words)}
  <p class="sf-login-say" data-sf-login-say role="status" aria-live="polite" hidden></p>
  <section class="sf-login-ask" data-sf-login-ask hidden>
    <p class="sf-login-label">${esc(words.ask)}</p>
    <p class="sf-login-hint">${esc(words.askHint)}</p>
    <a class="sf-login-word" data-sf-login-word dir="ltr" rel="noopener"></a>
  </section>
  <section class="sf-login-me" data-sf-login-me hidden>
    <p class="sf-login-label">${esc(words.me)}</p>
    <p class="sf-login-hint"><span>${esc(words.mePhone)}</span> <span dir="ltr" data-sf-login-mine></span></p>
    <button class="sf-login-out" type="button" data-sf-login-out>${esc(words.out)}</button>
  </section>
  <p class="sf-login-ways">
    <a class="sf-login-way" data-sf-login-track>${esc(words.track)}</a>
    <a class="sf-login-way" data-sf-login-shop>${esc(words.shop)}</a>
  </p>
</div>
<noscript><p class="sf-say">${esc(words.noScript)}</p></noscript>`;
}
