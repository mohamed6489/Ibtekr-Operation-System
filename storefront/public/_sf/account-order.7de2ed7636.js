import { money, sayIn, text } from './checkout-draw.60be8f78a5.js';
import { ask, dayOf } from './ask.1d08b03fa7.js';
import { answersOf } from './answers.014a4b08e8.js';

function linesOf(order, where, links) {
  const list = document.createElement('ul');
  list.className = 'sf-acc-lines';
  for (const line of order.lines || []) {
    const row = document.createElement('li');
    row.className = 'sf-acc-line';
    row.append(text('span', 'sf-acc-line-name', line.name || ''));
    row.append(text('span', 'sf-acc-line-qty', '×' + line.qty));
    row.append(text('span', 'sf-acc-line-cash', money(line.sum)));
    const say = (key) => sayIn(where.region, key);
    say.lang = where.region.dataset.sfLang || 'en';
    const answers = answersOf(line, say, links);
    if (answers) row.append(answers);
    list.append(row);
  }
  return list;
}

function sumsOf(where, order) {
  const table = document.createElement('dl');
  table.className = 'sf-acc-sums';
  const sums = order.sums || {};
  for (const key of ['goods', 'off', 'ship', 'total']) {
    table.append(text('dt', 'sf-acc-sum-' + key, sayIn(where.region, key)));
    table.append(text('dd', 'sf-acc-sum-' + key, money(sums[key])));
  }
  return table;
}

function waysOf(where, order) {
  const lang = where.region.dataset.sfLang || 'en';
  const ways = document.createElement('p');
  ways.className = 'sf-acc-ways-row';
  const track = document.createElement('a');
  track.className = 'sf-acc-link';
  const number = encodeURIComponent(String(order.number || ''));
  track.href = (lang === 'ar' ? '/ar/order-tracking/' : '/order-tracking/') + '?n=' + number;
  track.textContent = sayIn(where.region, 'orderTrack');
  ways.append(track);
  const wa = String(where.region.getAttribute('data-sf-wa') || '');
  if (wa) {
    const talk = document.createElement('a');
    talk.className = 'sf-acc-link';
    const said = sayIn(where.region, 'orderTalk') + ' ' + String(order.number || '');
    talk.href = wa + '?text=' + encodeURIComponent(said);
    talk.rel = 'noopener';
    talk.textContent = sayIn(where.region, 'orderTalk');
    ways.append(talk);
  }
  return ways;
}

export function orderView(where, order, links = null) {
  const lang = where.region.dataset.sfLang || 'en';
  const box = document.createElement('div');
  box.className = 'sf-acc-order-body';

  const head = sayIn(where.region, 'orderOf');
  const number = String(order.number || '');
  const title = head.includes('{number}') ? head.replace('{number}', number) : (head + ' ' + number).trim();
  box.append(text('h2', 'sf-acc-h2', title));
  const when = dayOf(order.at, lang);
  const day = sayIn(where.region, 'orderDay');
  box.append(text('p', 'sf-acc-day', day.includes('{day}') ? day.replace('{day}', when) : (day + ' ' + when).trim()));
  box.append(text('p', 'sf-acc-state', where.states[order.status] || String(order.status || '')));
  box.append(linesOf(order, where, links));
  box.append(sumsOf(where, order));
  const to = order.to || {};
  const place = [to.name, to.street, to.city, to.phone].filter(Boolean).join(' · ');
  if (place) box.append(text('p', 'sf-acc-one-street', place));
  if (order.first == null) box.append(text('p', 'sf-acc-one-mark', sayIn(where.region, 'old')));
  box.append(waysOf(where, order));
  return box;
}

function withoutThisOne(region, number) {
  const list = region.querySelector('[data-sf-acc-orders-list]');
  if (!list) return;
  for (const row of list.querySelectorAll('.sf-acc-order')) {
    if (String(row.dataset.sfOrder || '') === String(number)) row.hidden = true;
  }
}

export async function openOrder(where, number) {
  const region = where.region;
  const section = region.querySelector('[data-sf-acc-order]');
  const answer = await ask('order', { number });
  if (!section) return;
  if (!answer || !answer.ok || !answer.order) {
    const body = region.querySelector('[data-sf-acc-body]');
    if (body) body.hidden = false;
    return; // not this session's order: the page is the account's own, and the list says nothing about it
  }

  const photos = await ask('my_photos', { number });
  const links = {};
  for (const one of (photos && photos.photos) || []) links[one.id] = one.url;
  section.hidden = false;
  section.append(orderView(where, answer.order, links));

  withoutThisOne(region, number);
}
