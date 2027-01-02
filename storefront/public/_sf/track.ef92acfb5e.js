import { sayIn } from './checkout-draw.60be8f78a5.js';
import { ask, dayOf, sayOf } from './ask.1d08b03fa7.js';

function etaOf(where, eta) {
  if (eta == null || eta === '') return '';
  if (typeof eta === 'number' || /^\d+$/.test(String(eta))) {
    return sayIn(where.region, 'etaSoon').replace('{days}', String(eta));
  }
  return dayOf(eta, where.region.dataset.sfLang || 'en');
}

function tell(where, sentence) {
  const node = where.parts.say;
  if (!node) return;
  node.textContent = sentence || '';
  node.hidden = !sentence;
}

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

function pairOf(where) {
  const number = String(where.parts.number?.value || '').trim();
  const phone = String(where.parts.phone?.value || '').trim();
  if (!number) return { say: sayIn(where.region, 'missingNumber') };
  if (!phone) return { say: sayIn(where.region, 'missingPhone') };
  return { number, phone };
}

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

  tell(
    where,
    answer && answer.error === 'not_found'
      ? sayIn(where.region, 'none') + ' ' + sayIn(where.region, 'noneWhy')
      : sayIn(where.region, 'failed'),
  );
}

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
