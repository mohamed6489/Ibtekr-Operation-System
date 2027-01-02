import { money, sayIn, text } from './checkout-draw.60be8f78a5.js';
import { ownPath } from './swap.047698d919.js';
import { answersOf } from './answers.014a4b08e8.js';

const PASS = 'sf:pass';

function tokenOf() {
  const hash = String(location.hash || '');

  const found = /(?:^#|&)t=([A-Za-z0-9_-]{43})/.exec(hash);
  if (!found) {
    try {
      return sessionStorage.getItem(PASS) || '';
    } catch (error) {
      return '';
    }
  }

  try {
    sessionStorage.setItem(PASS, found[1]);
  } catch (error) { /* a tab that keeps nothing */ }
  history.replaceState(null, '', location.pathname + location.search);
  return found[1];
}

async function hashOf(token) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((one) => one.toString(16).padStart(2, '0')).join('');
}

async function orderOf(number, hash) {
  const response = await fetch('/api', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-store-action': 'thanks' },
    body: JSON.stringify({ order: Number(number), hash }),
  });
  const answer = await response.json().catch(() => null);
  return answer && answer.ok && answer.order ? answer.order : null;
}

async function photosOf(number, hash) {
  const response = await fetch('/api', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-store-action': 'photos' },
    body: JSON.stringify({ order: Number(number), hash }),
  });
  const answer = await response.json().catch(() => null);
  const links = {};
  for (const one of (answer && answer.photos) || []) links[one.id] = one.url;
  return links;
}

function dayOf(stamp, lang) {
  if (!stamp) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      timeZone: 'Africa/Cairo',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(stamp));
  } catch (error) {
    return String(stamp).slice(0, 10); // an old browser that cannot format still shows the day
  }
}

const thanksLine = (
  host,
  order,
) => (order.first ? sayIn(host, 'thanks', { first: order.first }) : sayIn(host, 'thanksNoName'));

function stepsHtml(steps) {
  const list = document.createElement('ol');
  list.className = 'sf-thanks-steps';
  for (const step of steps) {
    const one = document.createElement('li');
    one.className = 'sf-thanks-step';
    one.append(text('span', 'sf-step-say', step.say));
    one.append(text('span', 'sf-step-when', step.when));
    list.append(one);
  }
  return list;
}

function linesHtml(order, host, links) {
  const list = document.createElement('ul');
  list.className = 'sf-thanks-lines';
  for (const line of order.lines || []) {
    const row = document.createElement('li');
    row.className = 'sf-thanks-line';
    row.append(text('span', 'sf-line-name', line.name || ''));
    row.append(text('span', 'sf-line-qty', '×' + line.qty));
    row.append(text('span', 'sf-line-cash', money(line.sum)));
    const say = (key) => sayIn(host, key);
    say.lang = host.dataset.sfLang || 'en';
    const answers = answersOf(line, say, links);
    if (answers) row.append(answers);
    list.append(row);
  }
  return list;
}

function sumsHtml(host, order) {
  const table = document.createElement('dl');
  table.className = 'sf-thanks-sums';
  const sums = order.sums || {};
  for (const key of ['goods', 'off', 'ship', 'total']) {
    table.append(text('dt', 'sf-sum-' + key, sayIn(host, key)));
    table.append(text('dd', 'sf-sum-' + key, money(sums[key])));
  }
  if (order.deposit != null) {
    table.append(text('dt', 'sf-sum-deposit', sayIn(host, 'deposit')));
    table.append(text('dd', 'sf-sum-deposit', money(order.deposit)));
  }
  return table;
}

function numberHtml(host, order) {
  const box = document.createElement('p');
  box.className = 'sf-thanks-number';
  box.append(text('span', 'sf-number-name', sayIn(host, 'number')));
  const value = text('strong', 'sf-number-value', String(order.number));
  box.append(value);
  const copy = document.createElement('button');
  copy.className = 'sf-btn sf-btn-copy';
  copy.type = 'button';
  copy.textContent = sayIn(host, 'copy');
  copy.addEventListener('click', () => {
    const done = () => {
      copy.textContent = sayIn(host, 'copied');
    };
    const clip = navigator.clipboard;
    if (clip && clip.writeText) clip.writeText(String(order.number)).then(done, done);
  });
  box.append(copy);
  return box;
}

function orderHtml(host, order, links) {
  const box = document.createElement('div');
  box.className = 'sf-thanks-body';
  const hello = thanksLine(host, order);
  box.append(text('h2', 'sf-thanks-hello', hello));
  box.append(numberHtml(host, order));
  box.append(text('p', 'sf-thanks-at', sayIn(host, 'at') + ': ' + dayOf(order.at, host.dataset.sfLang)));
  box.append(text('h3', 'sf-thanks-next', sayIn(host, 'next')));
  box.append(stepsHtml(stepsOf(host)));
  box.append(text('h3', 'sf-thanks-lines-name', sayIn(host, 'lines')));
  box.append(linesHtml(order, host, links));
  box.append(sumsHtml(host, order));
  const to = order.to || {};
  box.append(text('h3', 'sf-thanks-to', sayIn(host, 'to')));
  const where = [to.name, to.phone, to.street, to.city].filter(Boolean).join(' · ');
  box.append(text('p', 'sf-thanks-addr', where));
  const pay = (order.pay && order.pay.words) || sayIn(host, 'cod');
  box.append(text('p', 'sf-thanks-pay', sayIn(host, 'pay') + ': ' + pay));
  return box;
}

function stepsOf(host) {
  try {
    const read = JSON.parse(host.getAttribute('data-sf-steps') || '[]');
    return Array.isArray(read) && read.length ? read : [];
  } catch (error) {
    return []; // no steps rather than a page that stops
  }
}

function closedOf(host, words) {
  const box = document.createElement('div');
  box.className = 'sf-thanks-closed-body';
  box.append(text('h2', 'sf-closed-name', sayIn(host, 'closed')));
  box.append(text('p', 'sf-closed-why', sayIn(host, 'closedWhy')));

  const to = ownPath((host.dataset.sfLang === 'ar' ? '/ar' : '') + '/my-account/orders/', location.origin);
  if (to) {
    const link = document.createElement('a');
    link.className = 'sf-btn';
    link.href = to;
    link.textContent = words.orders;
    box.append(link);
  }
  return box;
}

export async function run() {
  const host = document.querySelector('[data-sf-thanks]');
  if (!host) return;
  const words = { orders: sayIn(host, 'orders') };
  const token = tokenOf();
  const hash = token ? await hashOf(token) : '';
  const order = hash ? await orderOf(host.dataset.sfNumber, hash) : null;

  const links = order ? await photosOf(host.dataset.sfNumber, hash) : null;
  const wait = host.querySelector('[data-sf-thanks-wait]');
  if (wait) wait.hidden = true;
  const box = host.querySelector(order ? '[data-sf-thanks-order]' : '[data-sf-thanks-closed]');
  if (!box) return;
  box.hidden = false;
  box.append(order ? orderHtml(host, order, links) : closedOf(host, words));

  if (order && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent('sf:purchase', {
        detail: { number: String(order.number || host.dataset.sfNumber || ''), total: order.total },
      }),
    );
  }
}

if (typeof document !== 'undefined' && document.querySelector('[data-sf-thanks]')) run();
