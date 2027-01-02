// A visitor of the real shop in the smallest form: one browser with its own cookies and its own address, that opens
// pages and presses what pages press. It sends what the contract says a page sends (§4) and nothing else, so a journey
// written with it is a customer's.
import { randomUUID } from 'node:crypto';

import { human } from './shop.mjs';

const UNREAD = /<(script|style|template|svg)[\s\S]*?<\/\1>/g;
const ADDRESS = { street: '12 Trial street, third floor', mark: '', area: '' };

/** The words a person reads in a page: no tags, no scripts, no space twice. */
export const wordsOf = (html) =>
  html.replace(UNREAD, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();

/** One line of a cart (contract §4): a product, its variation, how many, and the answers a product asks for. */
export const lineOf = (id, qty = 1, { variation = null, options = null, ...more } = {}) => ({
  id,
  variation,
  qty,
  options,
  ...more,
});

/** Keeps the cookies of an answer the way a browser does: one that is over is gone. */
function keep(jar, answer) {
  for (const said of answer.headers.getSetCookie()) {
    const [pair] = said.split(';');
    const name = pair.slice(0, pair.indexOf('=')).trim();
    const value = pair.slice(pair.indexOf('=') + 1);
    if (!value || /;\s*max-age=0\b/i.test(said)) jar.delete(name);
    else jar.set(name, { value, said });
  }
}

/** The page a path answers: `words` is all a person reads, `main` the page's own part without header and footer. */
async function pageOf(answer) {
  const html = await answer.text();
  const [own = ''] = /<main[\s\S]*<\/main>/.exec(html) ?? [];
  const to = answer.headers.get('location');
  return { status: answer.status, to, headers: answer.headers, html, words: wordsOf(html), main: wordsOf(own) };
}

/** A browser that keeps its cookies and comes from one address. */
function browserOf(shop, ip) {
  const jar = new Map();
  const ask = async (path, init = {}) => {
    const cookie = [...jar].map(([name, one]) => `${name}=${one.value}`).join('; ');
    const headers = { ...init.headers, 'cf-connecting-ip': ip, ...(cookie ? { cookie } : {}) };
    const answer = await fetch(shop.url + path, { redirect: 'manual', ...init, headers });
    keep(jar, answer);
    return answer;
  };
  return { jar, ask };
}

let visitors = 0;
/** A new visitor of `shop`, on an address of their own unless one is given. */
export function visitor(shop, { lang = 'en', ip = `198.51.100.${++visitors}` } = {}) {
  const { jar, ask } = browserOf(shop, ip);
  /** One action of the contract, pressed from a page of the shop: its status, and the keys of its answer. */
  const press = async (action, body) => {
    const headers = { origin: shop.url, 'content-type': 'application/json' };
    const answer = await ask('/api/' + action, { method: 'POST', body: JSON.stringify(body), headers });
    return { status: answer.status, ...await answer.json().catch(() => ({})) };
  };
  /** The cart's sum, as the cart page asks for it. */
  const quote = (lines, { state = 'EG-01', coupons = [] } = {}) => press('quote', { lang, lines, state, coupons });
  /** What the checkout sends when the order is placed: what is agreed to is the sum this visitor was shown. */
  const place = async (lines, { state = 'EG-01', coupons = [], phone = '01012345678', seen, ...over } = {}) => {
    const agreed = seen ?? (await quote(lines, { state, coupons })).quote?.sums?.total ?? null;
    const person = { name: 'Salma Adel', phone };
    const agreement = { pay: 'cod', terms: true, trap: '', opened: Date.now() - 60000, human: human('place') };
    const order = { key: randomUUID(), lang, lines, coupons, seen: agreed, person, to: { state, ...ADDRESS } };
    return press('place', { ...order, ...agreement, ...over });
  };
  return { jar, lang, press, quote, place, open: async (path) => pageOf(await ask(path)) };
}
