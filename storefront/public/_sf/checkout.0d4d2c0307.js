import { cartOf, codesOf, forgetOld, keep, keepCodes } from './store.bf69c89f0b.js';
import { askOf, askQuote, onQuote } from './quote.18e07cad72.js';
import { ownPath } from './swap.047698d919.js';
import {
  areasOf,
  askFieldsOf,
  checkOf,
  drawSummary,
  money,
  openSummary,
  say,
  sayIn,
  sayWrong,
  valueOf,
} from './checkout-draw.60be8f78a5.js';
import { askerOf, gate, wireOf } from './checkout-wire.4e806081ed.js';
import { keepOf, prefillOf } from './checkout-saved.246c8f7838.js';

const KEY = 'sf:key';
const MOST_TRIES = 3;
const WAIT = 1200;
const FIELDS = ['name', 'phone', 'state', 'area', 'street', 'mark', 'email', 'note'];

const openedAt = Date.now();

function keyOf() {
  try {
    const kept = sessionStorage.getItem(KEY);
    if (/^[0-9a-f-]{36}$/i.test(kept || '')) return kept;
    const made = crypto.randomUUID();
    sessionStorage.setItem(KEY, made);
    return made;
  } catch (error) {
    return crypto.randomUUID(); // a tab that keeps nothing still gets one press, not two orders
  }
}

function dropKey() {
  try {
    sessionStorage.removeItem(KEY);
  } catch (error) { /* a tab that keeps nothing */ }
}

export function hold(form, held) {
  const go = form.querySelector('[data-sf-go]');
  if (!go) return;
  go.dataset.sfHeld = held ? '1' : '0';
  go.disabled = held;
  go.classList.toggle('sf-btn-off', held);
}

async function post(body) {
  const response = await fetch('/api', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-store-action': 'place' },
    body: JSON.stringify(body),
  });
  const answer = await response.json().catch(() => null);
  return { status: response.status, body: answer || {} };
}

function bodyOf(form, seen, human) {
  const fields = askFieldsOf(form);
  const cart = askOf(cartOf(), codesOf(), fields.to.state);
  return {
    lines: cart.lines,
    coupons: cart.codes || [],
    lang: form.dataset.sfLang === 'ar' ? 'ar' : 'en',
    key: keyOf(),
    person: fields.person,
    to: fields.to,
    note: fields.note,
    terms: fields.terms,
    trap: valueOf('self', 'trap'),
    opened: openedAt,
    seen: seen == null ? null : seen,
    human: human || null,
  };
}

function leaveTo(path) {
  const to = ownPath(path, location.origin);
  if (to) location.assign(ownPath(to, location.origin));
}

function doneOf(lang, order) {
  keep('sf:cart', []);
  keepCodes([]);
  dropKey();
  try {
    sessionStorage.setItem('sf:pass', String(order.token || ''));
  } catch (error) { /* a tab that keeps nothing */ }
  leaveTo(`${lang === 'ar' ? '/ar' : ''}/checkout/order-received/${order.number}/`);
}

function dropCodes(form, codes) {
  const list = Array.isArray(codes) ? codes : [];
  keepCodes(codesOf().filter((one) => !list.includes(one)));
  say(form, 'used');
}

function changedOf(form, state) {
  form.dataset.sfAgree = '1';
  openSummary(form, true);
  const line = form.querySelector('[data-sf-sum-changed]');
  if (line) {
    line.hidden = false;
    line.textContent = sayIn(form, 'changed');
  }
  const go = form.querySelector('[data-sf-go]');
  if (go) go.disabled = false;
  state.seen = null;
  askQuote(askOf(cartOf(), codesOf(), askFieldsOf(form).to.state));
}

function linkIn(where, words, path) {
  const to = ownPath(path, location.origin);
  if (!to) return;
  const one = document.createElement('a');
  one.className = 'sf-btn';
  one.href = to;
  one.textContent = words;
  where.append(one);
}

function twiceOf(form) {
  say(form, 'twice');
  const head = form.dataset.sfLang === 'ar' ? '/ar' : '';
  const bar = form.querySelector('.sf-co-bar');
  if (bar) {

    linkIn(bar, sayIn(form, 'seeOrders'), head + '/my-account/orders/');
    const wa = String(form.getAttribute('data-sf-wa') || '');
    if (wa) linkIn(bar, sayIn(form, 'whatsapp'), wa);
  }
  const go = form.querySelector('[data-sf-go]');
  if (!go) return;
  go.disabled = false;
  go.textContent = sayIn(form, 'newOrder');
  go.dataset.sfFresh = '1';
}

function humanOf(form, again) {
  const box = form.querySelector('[data-sf-human-box]');
  const api = globalThis.IBHuman;
  if (!box || !api) return;
  box.hidden = false;
  box.setAttribute('data-sf-sitekey', String(form.getAttribute('data-sf-sitekey') || ''));
  say(form, 'human');
  api.ask(box, (token) => again(token));
}

const REFUSALS = new Set(['human', 'changed', 'twice', 'used', 'too_many', 'busy']);

export function verdictOf(status, body = {}) {
  const one = body && typeof body === 'object' ? body : {};
  if (status === 200) return one.order ? 'done' : 'failed';
  if (one.field) return 'field';
  return REFUSALS.has(one.error) ? one.error : 'failed';
}

const DRAWN = {
  human: (form, state, body, again) => humanOf(form, again),
  changed: (form, state) => changedOf(form, state),
  twice: (form) => twiceOf(form),
  used: (form, state, body) => dropCodes(form, body.codes),
  too_many: (form, state, body) => say(form, 'tooMany', { wait: Math.max(1, Math.round(Number(body.wait) || 1)) }),
  busy: (form) => say(form, 'busy'),
  field: (form, state, body) => sayWrong(form, form, { [body.field]: body.field }),
  failed: (form) => say(form, 'failed'),
};

function drawnOf(form, state, answer, again) {
  const word = verdictOf(answer.status, answer.body);
  const draw = DRAWN[word];
  if (draw) draw(form, state, answer.body || {}, again);
  return word;
}

export const nextOf = (word) => {
  if (word === 'done') return 'done';
  if (['changed', 'twice', 'human', 'field'].includes(word)) return 'stop';
  return 'again';
};

async function attemptOf(form, state, human) {
  const answer = await post(bodyOf(form, state.seen, human));
  const again = (token) => submitOf(form, state, token);
  const word = drawnOf(form, state, answer, again);
  return { answer, next: nextOf(word) };
}

export async function submitOf(form, state, human = null) {
  const checked = checkOf(form, state);
  if (!checked.ok) {
    sayWrong(form, form, checked.errors);
    return;
  }
  hold(form, true);
  say(form, 'submitting');
  for (let tries = 1; tries <= MOST_TRIES; tries += 1) {
    if (tries > 1) say(form, 'checking');
    const { answer, next } = await attemptOf(form, state, human);
    if (next === 'done') {

      await keepOf(form, state);
      doneOf(state.lang, answer.body.order);
      return;
    }
    if (next !== 'again') {

      hold(form, false);
      gate(form, state);
      return;
    }
    await new Promise((done) => setTimeout(done, WAIT * tries));
  }
  hold(form, false);
  say(form, 'failed');
  const wa = String(form.getAttribute('data-sf-wa') || '');
  const bar = form.querySelector('.sf-co-bar');
  if (bar && wa) linkIn(bar, sayIn(form, 'whatsapp'), wa);
}

export function run() {
  const form = document.querySelector('[data-sf-checkout]');
  if (!form) return;
  forgetOld();
  const lang = form.dataset.sfLang === 'ar' ? 'ar' : 'en';
  if (!cartOf().length) {
    leaveTo(`${lang === 'ar' ? '/ar' : ''}/cart/`);
    return;
  }
  const state = {
    lang,
    areas: [],
    seen: null,
    answer: null,
    saved: [],
    states: [...form.querySelectorAll('#sf-state option')].map((one) => one.value).filter(Boolean),
  };
  const ask = askerOf(form, state);
  onQuote((answer) => {
    state.answer = answer;
    state.seen = answer && answer.sums ? answer.sums.total : null;
    drawSummary(form, answer);
    gate(form, state);
  });
  wireOf(form, state, ask);
  prefillOf(form, state);
  keyOf();
  drawSummary(form, null);
  ask();
}

if (typeof document !== 'undefined' && document.querySelector('[data-sf-checkout]')) run();
