// store-place.js — SF-034 · the write of an order: the token, the phone's tag, `shop_place`, and the book.
// Brief: brief-SF-034-v1.md §2–§4. Everything it touches comes from `deps`, so SF-035's chat order uses this file too.
import { sharesFrom } from './maker-book.js';

const enc = new TextEncoder();
const hexOf = (buffer) =>
  Array.from(new Uint8Array(buffer))
    .map((one) => one.toString(16).padStart(2, '0')).join('');

/** The token's own alphabet: base64url, so it survives a link. */
const b64Of = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** One HMAC-SHA-256 with a named secret: the token's, and the phone's tag. */
async function signOf(secret, text) {
  const raw = enc.encode(String(secret || ''));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', key, enc.encode(String(text == null ? '' : text)));
}

/** The order's token: the same key gives the same token, so a repeat press shows the same page. */
export const tokenOf = async (secret, key) => b64Of(await signOf(secret, key));

/** The phone's tag: HMAC with `store-phone`, so the number itself is never stored. */
export const tagOf = async (secret, text) => hexOf(await signOf(secret, text));

/** SHA-256 of a text as hex: what `shop_orders.token_hash` and `ask_hash` carry. */
export const digestOf = async (text) => hexOf(await crypto.subtle.digest('SHA-256', enc.encode(String(text))));

/** The Cairo day of an order: the book counts its days by Cairo, not by the machine's clock. */
export const cairoDayOf = (seconds) =>
  new Date(Number(seconds) * 1000)
    .toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });

/** The order as the book takes it: one entry per maker, its lines, and the shipping on a single maker's order. */
function bookOrderOf(made, ask, day) {
  const lines = Array.isArray(made.lines) ? made.lines : [];
  const vendors = [...new Set(lines.map((one) => one.vendor).filter(Boolean))];
  const orders = vendors.map((vendor) => ({
    id: (made.subs ?? []).find((sub) => sub.vendor === vendor)?.id ?? Number(made.order),
    vendor,
    lines: lines.filter((one) => one.vendor === vendor).map((one) => ({
      id: one.id,
      product: one.product,
      price: one.price,
      qty: one.qty,
      discount: one.discount ?? 0,
      discount_from: 'ibtekr',
    })),
  }));
  const sums = ask?.quote?.sums ?? {};
  return { main: Number(made.order), day, cash: true, shipping: sums.ship ?? 0, fee: 0, orders };
}

/** A book that could not be written: the order stands, and a row in the alerts waits for a person. */
async function alertOf(deps, order, why) {
  await deps.db.rpc('shop_alert', {
    p_kind: 'store',
    p_title: 'نصيب أوردر IB-' + order + ' محتاج مراجعة',
    p_body: String(why),
    p_entity: 'orders',
    p_entity_id: String(order),
  });
  return { error: String(why) };
}

/** The book of one order: its shares from `shop_book_facts`, then `mk_order`. A failure is an alert. */
export async function bookOf(deps, made, ask) {
  const day = cairoDayOf(deps.now ?? Math.floor(Date.now() / 1000));
  const order = bookOrderOf(made, ask, day);
  const vendors = order.orders.map((one) => one.vendor);
  const products = [...new Set(order.orders.flatMap((one) => one.lines.map((line) => line.product)))];
  const facts = await deps.db.rpc('shop_book_facts', { p_vendors: vendors, p_products: products, p_day: day });
  const shares = sharesFrom(facts, order);
  if (shares.error) return alertOf(deps, order.main, shares.error);
  const answer = await deps.db.rpc('mk_order', {
    p: { main: shares.main, day: shares.day, cash: shares.cash, orders: shares.orders },
  });
  if (answer?.error) return alertOf(deps, order.main, answer.error);
  return { written: answer?.written ?? 0, kept: answer?.kept ?? 0, unknown: shares.unknown };
}

/**
 * The lines the row is written from: what the sum said about each one — its name, its price, its store and when it
 * arrives — with the ask's own id and quantity on top. `shop_place` writes the item from the line it is given.
 */
function linesOf(ask, quote) {
  const quoted = Array.isArray(quote && quote.lines) ? quote.lines : [];
  const asked = Array.isArray(ask.lines) ? ask.lines : [];
  return asked.map((line, at) => ({ ...(quoted[at] || {}), ...line }));
}

/** The order written, or the word that stopped it. The book comes after it, and its failure is an alert. */
export async function placeOrder(deps, ask, quote) {
  const token = await tokenOf(deps.thanks, ask.key);
  const phone = String(ask.person?.phone ?? '');
  const payload = {
    ...ask,
    lines: linesOf(ask, quote),
    quote,
    token_hash: await digestOf(token),
    phone_tag: phone ? await tagOf(deps.phone, phone) : null,
  };
  const made = await deps.db.rpc('shop_place', { p: payload });
  if (!made) return { error: 'failed', status: 500 };
  if (made.error) return { error: made.error, status: made.status || 409, quote: made.quote || null };
  const book = deps.book ? await deps.book(made, ask) : null;
  if (book && book.error) deps.log?.('store: the book of order ' + made.number + ' needs a look: ' + book.error);
  return { order: { number: made.number, token }, made };
}
