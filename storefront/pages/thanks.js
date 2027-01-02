// SF-018 · the thanks page's empty template: the words the script reads off the region, the three regions it draws into
// (waiting, the order, the closed page), and nothing of the order itself — the token comes after the `#` and never
// reaches the server. Brief: brief-SF-018-v1.md §3.
import { esc } from '../ui/escape.js';
import { thanksWords } from '../words/thanks.js';
import { statusWords } from '../words/status.js';

/** The page whole: one region, its words, and the order's number off the address. */
export function draw({ lang = 'en', number = '' } = {}) {
  const words = thanksWords(lang);
  const attrsHtml = Object.entries(words).filter(([, v]) => typeof v === 'string')
    .map(([k, v]) => `data-sf-say-${esc(k)}="${esc(v)}"`).join(' ');
  const stepsJson = JSON.stringify(statusWords(lang).steps);
  return `<div class="sf-thanks" data-sf-thanks data-sf-lang="${esc(lang)}" data-sf-number="${esc(number)}"
    data-sf-steps="${esc(stepsJson)}" ${attrsHtml}>
  <p class="sf-thanks-wait" data-sf-thanks-wait aria-live="polite">${esc(words.waiting)}</p>
  <section class="sf-thanks-order" data-sf-thanks-order hidden></section>
  <section class="sf-thanks-closed" data-sf-thanks-closed hidden></section>
</div>
<noscript><p class="sf-say">${esc(words.noScript)}</p></noscript>`;
}
