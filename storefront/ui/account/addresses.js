// SF-036 · the account's addresses: the book, the form that adds one, and the count that says how many are left of the
// ten. The fields are the checkout's own names, so the same address travels between the two screens. Brief: §3.
import { esc } from '../escape.js';

/** One field of the address form: its label, its input, and the name the act reads it by. */
function field(words, key, input = 'text', extraHtml = '') {
  return `<label class="sf-field">
      <span class="sf-field-say">${esc(words[key])}</span>
      <input class="sf-field-in" type="${esc(input)}" name="${esc(key)}" data-sf-acc-field="${esc(key)}"${extraHtml}>
    </label>`;
}

/** The form that adds one address: five fields, the mark that tells it apart, and the first-one switch. */
function formHtml(words) {
  return `<form class="sf-acc-form" data-sf-acc-form novalidate>
    ${field(words, 'name', 'text', ' autocomplete="name"')}
    ${field(words, 'toPhone', 'tel', ' inputmode="tel" autocomplete="tel" dir="ltr"')}
    ${field(words, 'state', 'text', ' autocomplete="address-level1"')}
    ${field(words, 'area', 'text', ' autocomplete="address-level2"')}
    ${field(words, 'street', 'text', ' autocomplete="street-address"')}
    ${field(words, 'mark', 'text', ' autocomplete="off"')}
    <label class="sf-acc-first"><input type="checkbox" name="first" data-sf-acc-field="first">
      <span>${esc(words.first)}</span></label>
    <p class="sf-acc-say" data-sf-acc-form-say role="status" aria-live="polite" hidden></p>
    <button class="sf-acc-save" type="submit" data-sf-acc-save>${esc(words.save)}</button>
  </form>`;
}

/** The addresses section: its heading, the count, the book the script fills, and the form under it. */
export function addressesHtml(words) {
  return `<section class="sf-acc-addresses" data-sf-acc-addresses>
    <div class="sf-acc-head">
      <h2 class="sf-acc-h2">${esc(words.addresses)}</h2>
      <span class="sf-acc-count" data-sf-acc-count></span>
    </div>
    <p class="sf-acc-empty" data-sf-acc-addresses-empty hidden>${esc(words.addressesEmpty)}</p>
    <ul class="sf-acc-book" data-sf-acc-book></ul>
    ${formHtml(words)}
  </section>`;
}
