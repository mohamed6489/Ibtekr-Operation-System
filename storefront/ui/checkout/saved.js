// SF-036 · the two things the checkout shows a visitor who is signed in: the addresses the account already holds, and
// the box that keeps this one for the next order. Both start hidden — the script shows them only for a session.
import { esc } from '../escape.js';

/** The saved addresses, and the box that saves this one: an empty region until the shop says who is asking. */
export function savedHtml(words) {
  return `<div class="sf-co-saved" data-sf-co-saved hidden>
    <div class="sf-co-field" data-sf-co-saved-pick hidden>
      <label class="sf-label" for="sf-saved">${esc(words.saved)}</label>
      <select class="sf-input" id="sf-saved" data-sf-saved>
        <option value="">${esc(words.savedPick)}</option>
      </select>
    </div>
    <label class="sf-other"><input type="checkbox" id="sf-keep-address" name="keep" data-sf-keep>
      ${esc(words.saveThis)}</label>
    <p class="sf-say">${esc(words.saveThisHint)}</p>
  </div>`;
}
