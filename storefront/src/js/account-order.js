// SF-036 · one order of the account's own, drawn where the address `/orders/<n>/` asked for it: its number and day,
// its state, its lines, its money, where it went, and the two ways on — the tracking screen and WhatsApp. The five
// fields an old order covers are covered by the SQL, so the page draws what it is given.
import { money, sayIn, text } from './checkout-draw.js';
import { ask, dayOf } from './ask.js';
import { answersOf } from './answers.js';

/** The lines of the order: what each one is, how many, what it cost, and what the customer asked for. */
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

/** The money: the goods, what came off, the shipping and the total, in the order's own numbers. */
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

/** The two ways on: the tracking screen with this number in it, and the shop's own WhatsApp for this order. */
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

/** The order whole: its head, its state, its lines, its money, where it went, and the ways on. */
export function orderView(where, order, links = null) {
  const lang = where.region.dataset.sfLang || 'en';
  const box = document.createElement('div');
  box.className = 'sf-acc-order-body';
  // the heading carries the number: the words may hold `{number}`, and a page whose words lost it still names the order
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

/** The orders list without the order this page is about: the rest of the customer's orders stay where they were. */
function withoutThisOne(region, number) {
  const list = region.querySelector('[data-sf-acc-orders-list]');
  if (!list) return;
  for (const row of list.querySelectorAll('.sf-acc-order')) {
    if (String(row.dataset.sfOrder || '') === String(number)) row.hidden = true;
  }
}

/** The address asked for one order: ask the shop for it, and draw it, or say it is not there. */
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
  // the photos come after the order: the shop mints a link each for the session that owns it
  const photos = await ask('my_photos', { number });
  const links = {};
  for (const one of (photos && photos.photos) || []) links[one.id] = one.url;
  section.hidden = false;
  section.append(orderView(where, answer.order, links));
  // the order is on the page already: the list keeps the others, and this one is not repeated under itself
  withoutThisOne(region, number);
}
