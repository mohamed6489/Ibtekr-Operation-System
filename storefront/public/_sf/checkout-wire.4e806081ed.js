import { cartOf, codesOf, keepCodes } from './store.bf69c89f0b.js';
import { askOf, askQuote } from './quote.18e07cad72.js';
import { areasOf, askFieldsOf, checkOf, fillAreas, openSummary, sayField, sayIn } from './checkout-draw.60be8f78a5.js';
import { hold, submitOf } from './checkout.0d4d2c0307.js';

const FIELDS = ['name', 'phone', 'state', 'area', 'street', 'mark', 'email', 'note'];

export function gate(form, state) {
  const go = form.querySelector('[data-sf-go]');
  const terms = form.querySelector('[data-sf-terms]');
  if (!go) return;
  const agreed = Boolean(terms && terms.checked);
  go.disabled = go.dataset.sfHeld === '1' || !agreed || state.answer == null || state.answer.ready === false;
}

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

export function measureBar(form) {
  const bar = form.querySelector('.sf-co-bar');
  if (!bar) return;
  const set = () => document.documentElement.style.setProperty('--sf-bar-h', bar.offsetHeight + 'px');
  set();
  if (typeof ResizeObserver === 'function') new ResizeObserver(set).observe(bar);
}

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

  if (code && codeGo) codeGo.addEventListener('click', () => typedCode(code, ask));
  showOther();
  measureBar(form);
}

function typedCode(code, ask) {
  const field = code.querySelector('input[name="code"]');
  const typed = ((field && field.value) || '').trim();
  if (!typed) return;
  keepCodes([...codesOf(), typed]);
  field.value = '';
  ask();
}
