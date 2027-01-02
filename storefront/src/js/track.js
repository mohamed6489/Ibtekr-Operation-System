// SF-036 · «تتبع أوردر»: the number and the phone together, and back come three lines — the state, when it comes, and
// where the parcel is. The page never says whether a number exists: a wrong pair and a wrong number answer the same.
// Brief: brief-SF-036-v1.md §3, 36.3.
import { sayIn } from './checkout-draw.js';
import { ask, dayOf, sayOf } from './ask.js';

/** When it comes: a number of days, a day of its own, or nothing when the order is old enough to have no promise. */
function etaOf(where, eta) {
  if (eta == null || eta === '') return '';
  if (typeof eta === 'number' || /^\d+$/.test(String(eta))) {
    return sayIn(where.region, 'etaSoon').replace('{days}', String(eta));
  }
  return dayOf(eta, where.region.dataset.sfLang || 'en');
}

/** The page's one line: what is wrong with the form, or what the shop said. */
function tell(where, sentence) {
  const node = where.parts.say;
  if (!node) return;
  node.textContent = sentence || '';
  node.hidden = !sentence;
}

/** The answer's three lines, filled; the parcel's line goes when the order has no parcel yet. */
function showAnswer(where, track) {
  const { parts, states } = where;
  if (parts.status) parts.status.textContent = states[track.status] || String(track.status || '');
  if (parts.eta) parts.eta.textContent = etaOf(where, track.eta);
  const url = track.ship && track.ship.url ? String(track.ship.url) : '';
  if (parts.ship) {
    parts.ship.href = url;
    parts.ship.textContent = url ? sayIn(where.region, 'shipGo') : '';
    parts.ship.hidden = !url;
  }
  parts.answer.hidden = false;
  parts.form.hidden = true;
  tell(where, '');
}

/** The screen's parts, so each handler reads its own few lines. */
function partsOf(region) {
  return {
    region,
    form: region.querySelector('[data-sf-track-form]'),
    number: region.querySelector('[data-sf-track-number]'),
    phone: region.querySelector('[data-sf-track-phone]'),
    send: region.querySelector('[data-sf-track-send]'),
    say: region.querySelector('[data-sf-track-say]'),
    answer: region.querySelector('[data-sf-track-answer]'),
    status: region.querySelector('[data-sf-track-status]'),
    eta: region.querySelector('[data-sf-track-eta]'),
    ship: region.querySelector('[data-sf-track-ship]'),
    again: region.querySelector('[data-sf-track-again]'),
  };
}

/** The two values the form holds, or the word that says which one is missing. */
function pairOf(where) {
  const number = String(where.parts.number?.value || '').trim();
  const phone = String(where.parts.phone?.value || '').trim();
  if (!number) return { say: sayIn(where.region, 'missingNumber') };
  if (!phone) return { say: sayIn(where.region, 'missingPhone') };
  return { number, phone };
}

/** One press: the pair goes to the shop, and the three lines or the one refusal come back. */
async function onLook(where, event) {
  event.preventDefault();
  const { parts } = where;
  const pair = pairOf(where);
  if (!pair.number) {
    tell(where, pair.say);
    return;
  }
  const { number, phone } = pair;
  if (parts.send) parts.send.disabled = true;
  tell(where, sayIn(where.region, 'sending'));
  const answer = await ask('track', { number, phone, lang: where.region.dataset.sfLang || 'en' });
  if (parts.send) parts.send.disabled = false;
  if (answer && answer.ok && answer.track) {
    showAnswer(where, answer.track);
    return;
  }
  // the refusal is one sentence for every wrong pair: a number that is not there and a phone that is not its own
  tell(
    where,
    answer && answer.error === 'not_found'
      ? sayIn(where.region, 'none') + ' ' + sayIn(where.region, 'noneWhy')
      : sayIn(where.region, 'failed'),
  );
}

/** The tracking screen, wired: the pair, the three lines, and the way back to the form. */
export function wireTrack(region) {
  if (!region || region.dataset.sfWired) return;
  region.dataset.sfWired = '1';
  const { say, states } = sayOf(region);
  const parts = partsOf(region);
  const where = { region, parts, say, states };
  parts.form?.addEventListener('submit', (event) => onLook(where, event));
  parts.again?.addEventListener('click', () => {
    parts.answer.hidden = true;
    parts.form.hidden = false;
    tell(where, '');
    parts.number?.focus();
  });
}

wireTrack(document.querySelector('[data-sf-track]'));
