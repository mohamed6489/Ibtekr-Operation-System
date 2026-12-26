// «اعمل تصميمك», phase 1 — the link only: ?product=<store id>&lang=ar|en[&variation=<store id>] → a trial design → the store's cart.
import { call } from './api.js';
import { drop, keep, kept } from './keep.js';
import { leave } from './frame.js';
import { TEXT } from './text.js';

const STORE = 'https://ibtekr.club/';
const here = new URLSearchParams(location.search);
const digits = (k) => (/^[1-9]\d{0,14}$/.test(here.get(k) ?? '') ? here.get(k) : null);
const product = digits('product'), variation = digits('variation');
const lang = here.get('lang') === 'en' ? 'en' : 'ar';
const t = TEXT[lang];
const page = document.getElementById('page');
document.documentElement.lang = lang;
document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
document.title = lang === 'en' ? 'Design it yourself | Ibtekr' : 'اعمل تصميمك | ابتكر';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const show = (...kids) => page.replaceChildren(...kids.filter(Boolean));
const link = (text, href, kind = 'line') => el('a', { className: 'btn ' + kind, href, textContent: text });
// a button that works once at a time: it says what it is doing, and comes back if the work did not finish
function button(text, busy, work, kind = 'main') {
  const b = el('button', { type: 'button', className: 'btn ' + kind, textContent: text });
  b.onclick = async () => {
    if (b.getAttribute('aria-disabled') === 'true') return;
    b.setAttribute('aria-disabled', 'true'); b.textContent = busy; page.querySelector('.err')?.remove();
    const done = await work();
    if (done !== false) return;
    b.removeAttribute('aria-disabled'); b.textContent = text;
    page.append(el('p', { className: 'err', role: 'alert', textContent: t.failed }));
  };
  return b;
}
const stop = (title, text, ...acts) => show(el('h1', { textContent: title }), el('p', { className: 'lead', textContent: text }), el('div', { className: 'acts' }, ...acts));

function first() {
  show(el('h1', { textContent: t.title }), el('p', { className: 'lead', textContent: t.first }), el('div', { className: 'acts' }, button(t.make, t.making, start)));
}
async function start() {
  const r = await call('start', { product, variation, lang });
  if (r.ok) { keep(product, variation, r.data); await open(); return true; }
  if (r.status === 409 && r.data.error === 'variation') stop(t.choose, t.chooseText, link(t.back, r.data.url ?? STORE, 'main'));
  else if (r.status === 404) stop(t.none, t.noneText, link(t.shop, STORE, 'main'));
  else if (r.status === 403) stop(t.off, t.offText, link(t.shop, STORE, 'main'));
  else return false;
  return true;
}
async function open() {
  const mine = kept(product, variation);
  if (!mine) return first();
  const r = await call('load', mine);
  if (r.status === 404) { drop(product, variation); return first(); }
  if (!r.ok) return stop(t.lost, t.lostText, button(t.reload, t.wait, open));
  const d = r.data, p = d.product;
  const picture = p.image && /^https:\/\//.test(p.image) ? el('img', { src: p.image, alt: '', width: 88, height: 88 }) : null;
  const card = el('div', { className: 'piece' }, picture, el('div', {}, el('b', { textContent: p.name }), p.price ? el('span', { textContent: t.price(p.price) }) : null, el('div', { className: 'no num', textContent: 'D-' + d.no })));
  const fresh = button(t.again, t.making, start, 'line');
  if (d.locked) return show(el('h1', { textContent: t.ordered }), card, el('p', { className: 'lead', textContent: t.orderedText }), el('div', { className: 'acts' }, fresh, p.url ? link(t.back, p.url) : null));
  show(el('h1', { textContent: t.ready }), card, el('p', { className: 'lead', textContent: t.readyText }), el('div', { className: 'acts' }, button(t.cart, t.adding, () => toCart(mine)), fresh));
}
async function toCart(mine) {
  const r = await call('to_cart', mine);
  if (r.status === 409 || r.status === 404) { await open(); return true; }
  if (!r.ok || typeof r.data.url !== 'string' || !/^https:\/\//.test(r.data.url)) return false;
  leave(r.data.url);
  return true;
}

function begin() {
  if (!product) return stop(t.none, t.noneText, link(t.shop, STORE, 'main'));
  show(el('p', { className: 'lead', textContent: t.wait }));
  open();
}
addEventListener('pageshow', (e) => { if (e.persisted) begin(); }); // «رجوع» from the store: the page comes back as it was left, so ask again
begin();
