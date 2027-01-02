// SF-036 · «تتبع أوردر»'s empty template: the number and the phone, the three things the answer may show, and the two
// ways on (sign in, or back to the shop). Nothing of any order is here — the page asks with the pair. Brief: §3.
import { esc } from '../ui/escape.js';
import { trackWords } from '../words/track.js';
import { statusWords } from '../words/status.js';

/** The form: the order's number, the phone, and one button. */
function formHtml(words) {
  return `<form class="sf-track-form" data-sf-track-form novalidate>
    <label class="sf-field">
      <span class="sf-field-say">${esc(words.number)}</span>
      <input class="sf-field-in" type="text" name="number" inputmode="numeric" dir="ltr"
        autocomplete="off" data-sf-track-number placeholder="${esc(words.numberHint)}">
    </label>
    <label class="sf-field">
      <span class="sf-field-say">${esc(words.phone)}</span>
      <input class="sf-field-in" type="tel" name="phone" inputmode="tel" dir="ltr"
        autocomplete="tel" data-sf-track-phone placeholder="${esc(words.phoneHint)}">
    </label>
    <button class="sf-track-go" type="submit" data-sf-track-send>${esc(words.send)}</button>
  </form>`;
}

/** The answer's three lines: the state, when it comes, and the parcel when there is one. */
function answerHtml(words) {
  return `<section class="sf-track-answer" data-sf-track-answer hidden>
    <dl class="sf-track-pairs">
      <div class="sf-track-pair"><dt>${esc(words.status)}</dt><dd data-sf-track-status></dd></div>
      <div class="sf-track-pair"><dt>${esc(words.eta)}</dt><dd data-sf-track-eta></dd></div>
      <div class="sf-track-pair"><dt>${esc(words.ship)}</dt>
        <dd><a data-sf-track-ship target="_blank" rel="noopener noreferrer"></a></dd></div>
    </dl>
    <button class="sf-track-again" type="button" data-sf-track-again>${esc(words.again)}</button>
  </section>`;
}

/** The page whole: one region, its words, the form, the answer, and the line for the shop's refusals. */
export function draw({ lang = 'en' } = {}) {
  const words = trackWords(lang);
  const attrsHtml = Object.entries(words).filter(([, v]) => typeof v === 'string')
    .map(([k, v]) => `data-sf-say-${esc(k)}="${esc(v)}"`).join(' ');
  const statesJson = JSON.stringify(statusWords(lang));
  return `<div class="sf-track" data-sf-track data-sf-lang="${esc(lang)}" data-sf-states="${esc(statesJson)}"
    ${attrsHtml}>
  <h1 class="sf-track-title">${esc(words.title)}</h1>
  <p class="sf-track-intro">${esc(words.intro)}</p>
  ${formHtml(words)}
  <p class="sf-track-say" data-sf-track-say role="status" aria-live="polite" hidden></p>
  ${answerHtml(words)}
  <p class="sf-track-ways"><a class="sf-track-way" href="${lang === 'ar' ? '/ar/login/' : '/login/'}">${
    esc(words.signIn)
  }</a></p>
</div>
<noscript><p class="sf-say">${esc(words.noScript)}</p></noscript>`;
}
