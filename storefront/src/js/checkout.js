// SF-018 · the checkout's page (the press flow): one key for one press, the fields asked once when left, and every
// answer `place` can give drawn as the sentence that fits it. The drawing lives next door in checkout-draw.js.
// Brief: brief-SF-018-v1.md §2 and §4.
import { cartOf, codesOf, forgetOld, keep, keepCodes } from './store.js';
import { askOf, askQuote, onQuote } from './quote.js';
import { ownPath } from './swap.js';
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
} from './checkout-draw.js';
import { askerOf, gate, wireOf } from './checkout-wire.js';
import { keepOf, prefillOf } from './checkout-saved.js';

const KEY = 'sf:key';
const MOST_TRIES = 3;
const WAIT = 1200;
const FIELDS = ['name', 'phone', 'state', 'area', 'street', 'mark', 'email', 'note'];
/** When the page opened, for the server's own check that a person could have filled it. */
const openedAt = Date.now();

/** The key of this press: made when the page opened, kept in the tab, and the same one until the order is made. */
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

/** A key that was used, or a visitor who asked for a new order: the next press is a new order. */
function dropKey() {
  try {
    sessionStorage.removeItem(KEY);
  } catch (error) { /* a tab that keeps nothing */ }
}

/** The button held while a press is out, and let go when the press is answered. */
export function hold(form, held) {
  const go = form.querySelector('[data-sf-go]');
  if (!go) return;
  go.dataset.sfHeld = held ? '1' : '0';
  go.disabled = held;
  go.classList.toggle('sf-btn-off', held);
}

/** The press itself: the body, the door, and the answer as JSON. */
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

/** The body of one press: the cart's ask, the key, the address, the trap, and the sum the visitor was shown. */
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

/** A move to one of our own addresses, and nowhere else. */
function leaveTo(path) {
  const to = ownPath(path, location.origin);
  if (to) location.assign(ownPath(to, location.origin));
}

/**
 * The order is made: the cart and the key go, the token goes into the tab's own store, and the page moves to its
 * thanks page with a plain address. A move of ours carries no `#` (ownPath keeps the path and the search), and the
 * token in the tab is the same one a shared `#t=` link would carry — the thanks page reads either.
 */
function doneOf(lang, order) {
  keep('sf:cart', []);
  keepCodes([]);
  dropKey();
  try {
    sessionStorage.setItem('sf:pass', String(order.token || ''));
  } catch (error) { /* a tab that keeps nothing */ }
  leaveTo(`${lang === 'ar' ? '/ar' : ''}/checkout/order-received/${order.number}/`);
}

/** The codes the shop says were used before: out of the device, and said under the field. */
function dropCodes(form, codes) {
  const list = Array.isArray(codes) ? codes : [];
  keepCodes(codesOf().filter((one) => !list.includes(one)));
  say(form, 'used');
}

/**
 * The price moved: the summary opens, the sentence says so, and the button asks for the new agreement. The sum is asked
 * again rather than read off the refusal — the shop's door answers a refusal with the word and nothing else.
 */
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

/** A link beside a sentence: one of our own addresses only. */
function linkIn(where, words, path) {
  const to = ownPath(path, location.origin);
  if (!to) return;
  const one = document.createElement('a');
  one.className = 'sf-btn';
  one.href = to;
  one.textContent = words;
  where.append(one);
}

/** The last order was already recorded: its sentence, the way to the orders, and a new key only when asked for. */
function twiceOf(form) {
  say(form, 'twice');
  const head = form.dataset.sfLang === 'ar' ? '/ar' : '';
  const bar = form.querySelector('.sf-co-bar');
  if (bar) {
    // SF-036: the orders live at /my-account/orders/ now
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

/** The check that the visitor is a person: the widget where the button was, and the same press once it answers. */
function humanOf(form, again) {
  const box = form.querySelector('[data-sf-human-box]');
  const api = globalThis.IBHuman;
  if (!box || !api) return;
  box.hidden = false;
  box.setAttribute('data-sf-sitekey', String(form.getAttribute('data-sf-sitekey') || ''));
  say(form, 'human');
  api.ask(box, (token) => again(token));
}

/**
 * The word for one answer from `place`: the sentence the page will say, and nothing drawn. `done` is the order, and the
 * rest are the contract's own refusals — `human`, `changed`, `twice`, `used`, `too_many`, `busy`, a field that was
 * wrong, and the failure that says nothing.
 */
/** The refusal words the contract names: each one has its own sentence on the page. */
const REFUSALS = new Set(['human', 'changed', 'twice', 'used', 'too_many', 'busy']);

export function verdictOf(status, body = {}) {
  const one = body && typeof body === 'object' ? body : {};
  if (status === 200) return one.order ? 'done' : 'failed';
  if (one.field) return 'field';
  return REFUSALS.has(one.error) ? one.error : 'failed';
}

/** The sentences of the answers that are not the order: one way to say each. */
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

/** One answer, drawn: the sentence that fits it, and what the page does next. */
function drawnOf(form, state, answer, again) {
  const word = verdictOf(answer.status, answer.body);
  const draw = DRAWN[word];
  if (draw) draw(form, state, answer.body || {}, again);
  return word;
}

/**
 * What the page does after one word: `done` is the order made; `stop` leaves the press to the visitor (a new
 * agreement, a new key, a field to fix, the human check); anything else is the same press again with the same key.
 */
export const nextOf = (word) => {
  if (word === 'done') return 'done';
  if (['changed', 'twice', 'human', 'field'].includes(word)) return 'stop';
  return 'again';
};

/** One press, and the word that says what it came back with. */
async function attemptOf(form, state, human) {
  const answer = await post(bodyOf(form, state.seen, human));
  const again = (token) => submitOf(form, state, token);
  const word = drawnOf(form, state, answer, again);
  return { answer, next: nextOf(word) };
}

/** The press: the fields checked first, then the same key until it is spent. */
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
      // the address is kept before the page leaves: the thanks page is a new page, and a fetch cut by the move is lost
      await keepOf(form, state);
      doneOf(state.lang, answer.body.order);
      return;
    }
    if (next !== 'again') {
      // the press stops for the visitor: the button is his again (a new agreement, a new key, a field to fix)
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

/** The page: the summary from the server's sum, a field asked once when it is left, and the press. */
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

// the page calls it when it is there, and every other page leaves the checkout alone
if (typeof document !== 'undefined' && document.querySelector('[data-sf-checkout]')) run();
