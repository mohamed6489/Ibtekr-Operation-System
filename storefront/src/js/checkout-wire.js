// SF-018 · the checkout page's own wiring: the fields asked once when left, the governorate's areas and the cart's sum,
// the summary's open and shut, the code typed, and the press. Brief: brief-SF-018-v1.md §2.
import { cartOf, codesOf, keepCodes } from './store.js';
import { askOf, askQuote } from './quote.js';
import { areasOf, askFieldsOf, checkOf, fillAreas, openSummary, sayField, sayIn } from './checkout-draw.js';
import { hold, submitOf } from './checkout.js';

const FIELDS = ['name', 'phone', 'state', 'area', 'street', 'mark', 'email', 'note'];

/** The button is off until the terms are agreed and the server says the cart can be bought. */
export function gate(form, state) {
  const go = form.querySelector('[data-sf-go]');
  const terms = form.querySelector('[data-sf-terms]');
  if (!go) return;
  const agreed = Boolean(terms && terms.checked);
  go.disabled = go.dataset.sfHeld === '1' || !agreed || state.answer == null || state.answer.ready === false;
}

/** The areas of the chosen governorate, then the sum of the cart: what the page asks for when something moved. */
export function askerOf(form, state) {
  return async () => {
    const fields = askFieldsOf(form);
    state.areas = await areasOf(fields.to.state, state.lang);
    fillAreas(form, state.areas);
    askQuote(askOf(cartOf(), codesOf(), fields.to.state));
  };
}

export function leftOf(form, state, event) {
  const field = event.target && event.target.name;
  if (!FIELDS.includes(field)) return;
  const group = String(event.target.id || '').startsWith('sf-other-') ? 'other' : 'self';
  const checked = checkOf(form, state);
  sayField(group, field, form, checked.errors[field]);
  gate(form, state);
}

/** The bar's own height, written where the page reads it: the room the fields keep clear under themselves. */
export function measureBar(form) {
  const bar = form.querySelector('.sf-co-bar');
  if (!bar) return;
  const set = () => document.documentElement.style.setProperty('--sf-bar-h', bar.offsetHeight + 'px');
  set();
  if (typeof ResizeObserver === 'function') new ResizeObserver(set).observe(bar);
}

/** The page's own presses: the fields, the governorates, the summary, the code, and the order. */
export function wireOf(form, state, ask) {
  const toggle = form.querySelector('[data-sf-other]');
  const other = form.querySelector('[data-sf-other-fields]');
  const showOther = () => {
    if (!toggle || !other) return;
    other.hidden = !toggle.checked;
    toggle.setAttribute('aria-expanded', toggle.checked ? 'true' : 'false');
  };
  form.addEventListener('focusout', (event) => leftOf(form, state, event));
  form.addEventListener('change', (event) => {
    if (event.target === toggle) showOther();
    if (event.target === toggle || (event.target.name === 'state')) ask();
    gate(form, state);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const go = form.querySelector('[data-sf-go]');
    if (go && go.dataset.sfFresh === '1') {
      dropKey();
      delete go.dataset.sfFresh;
      go.textContent = sayIn(form, 'submit');
      gate(form, state);
      return;
    }
    submitOf(form, state);
  });
  const head = form.querySelector('[data-sf-sum-toggle]');
  const body = form.querySelector('#sf-sum-body');
  if (head && body) head.addEventListener('click', () => openSummary(form, body.hidden));
  const code = form.querySelector('[data-sf-code]');
  const codeGo = form.querySelector('[data-sf-code-go]');
  // the code field is a box, not a form of its own: a form inside the checkout's form closes the checkout in the parser
  if (code && codeGo) codeGo.addEventListener('click', () => typedCode(code, ask));
  showOther();
  measureBar(form);
}

/** The code typed in the summary: kept with the others, and the cart asked again. */
function typedCode(code, ask) {
  const field = code.querySelector('input[name="code"]');
  const typed = ((field && field.value) || '').trim();
  if (!typed) return;
  keepCodes([...codesOf(), typed]);
  field.value = '';
  ask();
}
