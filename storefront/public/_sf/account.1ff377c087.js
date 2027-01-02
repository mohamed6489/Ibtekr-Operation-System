import { money, sayIn, text } from './checkout-draw.60be8f78a5.js';
import { ask, dayOf, sayOf } from './ask.1d08b03fa7.js';
import { openOrder } from './account-order.7de2ed7636.js';

const stateOf = (states, status) => states[status] || String(status || '');

function topOf(where, order) {
  const top = document.createElement('div');
  top.className = 'sf-acc-order-top';
  top.append(text('span', 'sf-acc-num', String(order.number || '')));
  top.append(text('span', 'sf-acc-day', dayOf(order.at, where.region.dataset.sfLang || 'en')));
  top.append(text('span', 'sf-acc-state', stateOf(where.states, order.status)));
  return top;
}

function openOf(where, order) {
  const lang = where.region.dataset.sfLang || 'en';
  const links = document.createElement('div');
  links.className = 'sf-acc-links';
  const open = document.createElement('a');
  open.className = 'sf-acc-link';
  open.href = (lang === 'ar' ? '/ar/orders/' : '/orders/') + encodeURIComponent(String(order.number || '')) + '/';
  open.textContent = sayIn(where.region, 'orderView');
  links.append(open);
  return links;
}

const markOf = (row, order) => {
  row.dataset.sfOrder = String(order.number || '');
  return row;
};

function orderRow(where, order) {
  const row = document.createElement('li');
  row.className = 'sf-acc-order';
  row.append(topOf(where, order));
  const pics = document.createElement('div');
  pics.className = 'sf-acc-pics';
  for (const one of Array.isArray(order.pics) ? order.pics : []) {
    const url = (one && ((one.pic && (one.pic.path || one.pic.url)) || one.path)) || '';
    if (!url) continue;
    const box = document.createElement('span');
    box.className = 'sf-acc-pic';
    const img = document.createElement('img');
    img.src = String(url);
    img.alt = '';
    img.loading = 'lazy';
    box.append(img);
    pics.append(box);
  }
  if (pics.children.length) row.append(pics);
  row.append(text('span', 'sf-acc-cash', money(order.total)));
  row.append(openOf(where, order));
  return markOf(row, order);
}

function drawOrders(where, items, more) {
  const { parts } = where;
  if (!parts.list) return;
  for (const order of items) parts.list.append(orderRow(where, order));
  if (parts.empty) parts.empty.hidden = Boolean(parts.list.children.length);
  if (parts.wait) parts.wait.hidden = true;
  if (parts.ordersWait) parts.ordersWait.hidden = true;
  if (parts.more) {
    parts.more.hidden = !more;
    parts.more.disabled = false;
    parts.more.textContent = sayIn(where.region, 'ordersMore');
  }
}

function addressRow(where, one) {
  const row = document.createElement('li');
  row.className = 'sf-acc-one';
  const top = document.createElement('div');
  top.className = 'sf-acc-one-top';
  top.append(text('span', 'sf-acc-num', String(one.name || one.to_phone || '')));
  if (one.is_first) top.append(text('span', 'sf-acc-one-mark', sayIn(where.region, 'firstBadge')));
  row.append(top);
  const place = [one.street, one.area, one.state].filter(Boolean).join(' · ');
  row.append(text('p', 'sf-acc-one-street', place));
  if (one.to_phone) row.append(text('p', 'sf-acc-one-mark', String(one.to_phone)));
  if (one.mark) row.append(text('p', 'sf-acc-one-mark', String(one.mark)));
  const acts = document.createElement('div');
  acts.className = 'sf-acc-one-acts';
  const drop = document.createElement('button');
  drop.className = 'sf-acc-leave';
  drop.type = 'button';
  drop.textContent = sayIn(where.region, 'drop');
  drop.addEventListener('click', () => onDrop(where, one.id, drop));
  acts.append(drop);
  row.append(acts);
  return row;
}

function drawAddresses(where, list) {
  const { parts } = where;
  if (!parts.book) return;
  parts.book.textContent = '';
  for (const one of list) parts.book.append(addressRow(where, one));
  if (parts.addressesEmpty) parts.addressesEmpty.hidden = Boolean(list.length);
  if (parts.count) {

    const line = sayIn(where.region, 'count');
    const many = String(list.length);
    const said = line.includes('{n}') ? line.replace('{n}', many) : [many, line].filter(Boolean).join(' ');
    parts.count.textContent = said;
  }
}

function addressOf(form) {
  const field = (key) => String(form.querySelector('[data-sf-acc-field="' + key + '"]')?.value || '').trim();
  const first = form.querySelector('[data-sf-acc-field="first"]');
  return {
    name: field('name'),
    to_phone: field('toPhone'),
    state: field('state'),
    area: field('area'),
    street: field('street'),
    mark: field('mark'),
    first: Boolean(first && first.checked),
  };
}

function tell(where, sentence) {
  const node = where.parts.formSay;
  if (!node) return;
  node.textContent = sentence || '';
  node.hidden = !sentence;
}

async function onSave(where, event) {
  event.preventDefault();
  const address = addressOf(where.parts.form);
  if (!address.street) {
    tell(where, sayIn(where.region, 'missingStreet'));
    return;
  }
  const save = where.parts.save;
  if (save) save.disabled = true;
  tell(where, sayIn(where.region, 'saving'));
  const answer = await ask('address_save', { address });
  if (save) save.disabled = false;
  if (!answer || !answer.ok || !Array.isArray(answer.addresses)) {
    tell(where, sayIn(where.region, 'failed'));
    return;
  }
  drawAddresses(where, answer.addresses);
  where.parts.form.reset();
  tell(where, sayIn(where.region, 'done'));
}

async function onDrop(where, id, button) {
  if (button) button.disabled = true;
  const answer = await ask('address_drop', { id });
  if (!answer || !answer.ok || !Array.isArray(answer.addresses)) {
    if (button) button.disabled = false;
    tell(where, sayIn(where.region, 'failed'));
    return;
  }
  drawAddresses(where, answer.addresses);
  tell(where, sayIn(where.region, 'dropped'));
}

async function onMore(where) {
  const { parts, state } = where;
  if (parts.more) {
    parts.more.disabled = true;
    parts.more.textContent = sayIn(where.region, 'ordersMoreing');
  }
  const answer = await ask('orders', { page: state.page + 1 });
  if (!answer || !answer.ok) {
    if (parts.more) parts.more.disabled = false;
    return;
  }
  state.page += 1;
  drawOrders(where, answer.items || [], answer.pages > state.page);
}

async function onLeave(where, all) {
  await ask('logout', all ? { all: true } : {});
  where.parts.body.hidden = true;
  where.parts.gate.hidden = false;
  where.parts.gate.scrollIntoView({ block: 'start' });
}

function partsOf(region) {
  return {
    region,
    body: region.querySelector('[data-sf-acc-body]'),
    gate: region.querySelector('[data-sf-acc-gate]'),
    wait: region.querySelector('[data-sf-acc-wait]'),
    list: region.querySelector('[data-sf-acc-orders-list]'),
    empty: region.querySelector('[data-sf-acc-orders-empty]'),
    more: region.querySelector('[data-sf-acc-more]'),
    ordersWait: region.querySelector('[data-sf-acc-orders-wait]'),
    book: region.querySelector('[data-sf-acc-book]'),
    addressesEmpty: region.querySelector('[data-sf-acc-addresses-empty]'),
    count: region.querySelector('[data-sf-acc-count]'),
    form: region.querySelector('[data-sf-acc-form]'),
    formSay: region.querySelector('[data-sf-acc-form-say]'),
    save: region.querySelector('[data-sf-acc-save]'),
  };
}

async function start(where) {
  const me = await ask('me', {});
  where.parts.wait.hidden = true;
  if (!me || !me.ok || !me.me) {
    where.parts.gate.hidden = false;
    return;
  }
  where.parts.body.hidden = false;

  const open = String(where.region.dataset.sfAccOpen || '');
  if (open) openOrder(where, open);

  if (Array.isArray(me.me.addresses)) drawAddresses(where, me.me.addresses);
  const orders = await ask('orders', { page: 1 });
  if (orders && orders.ok) drawOrders(where, orders.items || [], orders.pages > 1);
}

export function wireAccount(region) {
  if (!region || region.dataset.sfWired) return;
  region.dataset.sfWired = '1';
  const { say, states } = sayOf(region);
  const parts = partsOf(region);
  const state = { page: 1 };
  const where = { region, parts, say, states, state };
  parts.more?.addEventListener('click', () => onMore(where));
  parts.form?.addEventListener('submit', (event) => onSave(where, event));
  region.querySelector('[data-sf-acc-leave]')?.addEventListener('click', () => onLeave(where, false));
  region.querySelector('[data-sf-acc-leave-all]')?.addEventListener('click', () => onLeave(where, true));
  region.querySelector('[data-sf-acc-track]')?.setAttribute(
    'href',
    region.dataset.sfLang === 'ar' ? '/ar/order-tracking/' : '/order-tracking/',
  );
  start(where);
}

wireAccount(document.querySelector('[data-sf-account]'));
