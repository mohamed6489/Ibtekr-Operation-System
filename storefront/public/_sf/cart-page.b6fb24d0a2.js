import { cartOf, codesOf, forgetOld, keepCodes, putBack, setLineQty, takeLine } from './store.bf69c89f0b.js';
import { askOf, askQuote, onQuote } from './quote.18e07cad72.js';

const sayIn = (host, key, fill = {}) =>
  String((host && host.getAttribute(`data-sf-say-${key}`)) || key)
    .replace(/\{(\w+)\}/g, (_, name) => (fill[name] == null ? '' : fill[name]));
const money = (n) => (n == null ? '—' : `${Number(n).toLocaleString('en-US')} EGP`);

const text = (tag, className, words) => {
  const one = document.createElement(tag);
  if (className) one.className = className;
  one.textContent = words;
  return one;
};

function pictureOf(answer) {
  if (!answer || !answer.pic || !answer.pic.src) return null;
  const pic = document.createElement('img');
  pic.className = 'sf-cart-pic';
  pic.src = answer.pic.src;
  pic.alt = answer.name || '';
  pic.loading = 'lazy';
  return pic;
}

function factsOf(line, answer, host) {
  const body = document.createElement('div');
  body.className = 'sf-cart-body';
  const name = text('a', 'sf-cart-name', (answer && answer.name) || '');
  if (answer && answer.path) name.href = answer.path;
  body.append(name);
  if (line.options) body.append(text('p', 'sf-cart-picked', Object.values(line.options).join(' · ')));
  if (answer && answer.store) body.append(text('p', 'sf-cart-store', answer.store));
  if (answer && answer.eta) {
    body.append(text('p', 'sf-cart-eta', sayIn(host, 'arrives', { from: answer.eta.from, to: answer.eta.to })));
  }
  return body;
}

function controlsOf(line, host) {
  const qty = document.createElement('input');
  qty.className = 'sf-cart-qty';
  qty.type = 'number';
  qty.min = '1';
  qty.max = '50';
  qty.value = String(line.qty);
  qty.dataset.sfQty = String(line.at);
  const off = document.createElement('button');
  off.className = 'sf-cart-off';
  off.type = 'button';
  off.dataset.sfRemove = String(line.at);
  off.textContent = sayIn(host, 'remove');
  return [qty, off];
}

function lineHtml(line, answer, host) {
  const row = document.createElement('li');
  row.className = 'sf-cart-line';
  row.dataset.at = String(line.at);
  const pic = pictureOf(answer);
  if (pic) row.append(pic);
  row.append(factsOf(line, answer, host));
  const acts = document.createElement('div');
  acts.className = 'sf-cart-acts';
  controlsOf(line, host).forEach((one) => acts.append(one));
  row.append(acts);
  row.append(text('p', 'sf-cart-cash', money(answer && answer.sum)));
  if (answer && answer.say) row.append(text('p', 'sf-cart-say', sayIn(host, answer.say, { left: answer.left })));
  return row;
}

function sumsHtml(host, answer) {
  const sums = answer.sums || {};
  const rows = [['goods', sums.goods], ['off', sums.off], ['ship', sums.ship], ['total', sums.total]];
  const table = document.createElement('dl');
  table.className = 'sf-cart-sums';
  for (const [key, value] of rows) {
    table.append(text('dt', 'sf-sum-' + key, sayIn(host, key)));
    table.append(text('dd', 'sf-sum-' + key, money(value)));
  }
  const panel = document.createElement('aside');
  panel.className = 'sf-cart-total';
  panel.append(table);
  const on = document.createElement('a');
  on.className = 'sf-btn sf-cart-on';
  on.href = host.dataset.sfNext || '/checkout/';
  on.textContent = sayIn(host, 'toCheckout');
  if (answer.ready === false) {
    on.setAttribute('aria-disabled', 'true');
    on.classList.add('sf-btn-off');
  }
  panel.append(on);
  return panel;
}

function announce(host, lines, answer) {
  const live = document.querySelector('[data-sf-announce]');
  if (!live || !answer || !lines.length) return;
  const howMany = lines.reduce((all, line) => all + line.qty, 0);
  const which = { 1: 'countOne', 2: 'countTwo' }[howMany] || 'countMany';
  const count = sayIn(host, which, { n: howMany });
  const said = sayIn(host, 'announce', { count, total: money(answer.sums && answer.sums.total) });
  if (live.textContent !== said) live.textContent = said;
}

export function drawCart(host, lines, answer) {
  if (!host) return;
  host.textContent = '';
  if (!lines.length) {
    host.append(text('p', 'sf-cart-empty', sayIn(host, 'empty')));
    host.append(text('p', 'sf-cart-empty-words', sayIn(host, 'emptyWords')));
    return;
  }
  const list = document.createElement('ul');
  list.className = 'sf-cart-lines';
  const answers = (answer && answer.lines) || [];
  lines.forEach((line, at) => list.append(lineHtml({ ...line, at }, answers[at], host)));
  host.append(list);
  if (!answer) {
    host.append(text('p', 'sf-cart-wait', sayIn(host, 'offline')));
    return;
  }
  host.append(sumsHtml(host, answer));
}

function offerBack(host, gone, again) {
  if (!gone) return;
  const back = document.createElement('button');
  back.className = 'sf-cart-back';
  back.type = 'button';
  back.textContent = sayIn(host, 'putBack');
  back.addEventListener('click', () => {
    putBack(gone);
    again();
  });
  host.append(back);
  setTimeout(() => back.remove(), 6000);
}

function wire(host, again) {
  host.addEventListener('change', (event) => {
    const at = Number(event.target.dataset.sfQty);
    if (Number.isNaN(at)) return;
    setLineQty(at, Number(event.target.value));
    again();
  });
  host.addEventListener('click', (event) => {
    const at = Number(event.target.dataset.sfRemove);
    if (Number.isNaN(at)) return;
    offerBack(host, takeLine(at), again);
    again();
  });
  window.addEventListener('storage', again);
  const form = document.querySelector('[data-sf-coupon]');
  if (!form) return;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const field = form.querySelector('input[name="code"]');
    const code = ((field && field.value) || '').trim();
    if (!code) return;
    keepCodes([...codesOf(), code]);
    field.value = '';
    again();
  });
}

export function run() {
  const host = document.querySelector('[data-sf-cart]');
  if (!host) return;
  forgetOld();
  let answer = null;
  const ask = () => askQuote(askOf(cartOf(), codesOf()));
  const paint = () => drawCart(host, cartOf(), answer);
  const again = () => {
    paint();
    ask();
  };

  onQuote((next) => {
    answer = next;
    paint();
    announce(host, cartOf(), answer);
  });
  paint();
  ask();
  wire(host, again);
}

if (typeof document !== 'undefined' && document.querySelector('[data-sf-cart]')) run();
