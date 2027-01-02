// SF-018 · the summary the script fills: closed on a phone with the total in its head, open to the lines, their choices
// and dates, the code field, the shipping and the deposit. The page draws the frame; the numbers are the server's own
// sum, never a count the page did. Brief: brief-SF-018-v1.md §2 (the summary).
import { esc } from '../escape.js';

/** The head: the summary's name and the total, and the press that opens and closes it. */
const headHtml = (words) =>
  `<button class="sf-sum-head" type="button" data-sf-sum-toggle aria-expanded="false"
    aria-controls="sf-sum-body"><span class="sf-sum-name">${esc(words.summary)}</span>
    <span class="sf-sum-total" data-sf-sum-total>${esc(words.empty)}</span></button>`;

/** The body: the lines, the money under them, the deposit, and the code field. */
const bodyHtml = (words) =>
  `<div class="sf-sum-body" id="sf-sum-body" hidden>
  <ul class="sf-sum-lines" data-sf-sum-lines></ul>
  <dl class="sf-sum-sums" data-sf-sum-sums></dl>
  <p class="sf-sum-deposit" data-sf-sum-deposit hidden></p>
  <div class="sf-sum-code" data-sf-code><label class="sf-label" for="sf-code">${esc(words.code)}</label>
    <input class="sf-input" id="sf-code" name="code" type="text" autocomplete="off" dir="ltr">
    <button class="sf-btn" type="button" data-sf-code-go>${esc(words.codeApply)}</button></div>
  <p class="sf-say" data-sf-say-for="code" aria-live="polite"></p></div>`;

/** The whole summary: the head, the body, and the line that says what changed when the price did. */
export const summaryHtml = (words) =>
  `<section class="sf-summary" data-sf-summary>
  ${headHtml(words)}${bodyHtml(words)}
  <p class="sf-sum-changed" data-sf-sum-changed aria-live="polite" hidden></p>
</section>`;
