// design: the pure rules of «اعمل تصميمك» (docs/superpowers/plans/2026-12-23-design-editor.md) shared by the function `design` and its
// tests. Plain ESM, standard Web APIs only (crypto.subtle), no I/O and no clock (the caller passes `now`).
//   * a design is opened by its id AND its long token together; we keep the token's SHA-256 only
//   * the store's own server signs every call with the webhook secret the site and the system already share (storeSign / storeOk):
//     a purpose line and the time go into the signature, so a webhook's own signature never opens this door and an old call dies
//   * the number that takes a design to the cart works once and for ten minutes (CART_MINUTES)

export const CART_MINUTES = 10;
export const SIGN_MINUTES = 5;
export const PAGE = 'https://design.ibtekr.club';
export const CART_PARAM = 'ibtekr-design';
const PURPOSE = 'ibtekr-design.v1';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export const isId = (v) => typeof v === 'string' && UUID.test(v);
export const isToken = (v) => typeof v === 'string' && TOKEN.test(v);
// a WooCommerce id: a positive whole number, as a number or as its digits
export const wooId = (v) => { const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : NaN; return Number.isSafeInteger(n) && n > 0 ? n : null; };
export const langOf = (v) => (v === 'en' ? 'en' : 'ar');

/** 32 random bytes as 43 url-safe characters. */
export function newToken(random = (b) => crypto.getRandomValues(b)) {
  const s = String.fromCharCode(...random(new Uint8Array(32)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** What we store of a token. */
export const tokenHash = async (token) => hex(await crypto.subtle.digest('SHA-256', enc.encode(String(token))));
/** Two hex digests, compared without telling where they part. */
export function sameHash(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !HEX64.test(a) || !HEX64.test(b)) return false;
  let d = 0; for (let i = 0; i < 64; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** The store's signature of one call: HMAC-SHA256 over the purpose, the time (unix seconds) and the raw body. */
export async function storeSign(secret, time, body) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${PURPOSE}\n${time}\n${body}`)));
}
/** A cart line's price, signed on its own (P5, point 7): the store charges what this function worked out, and a line whose number was
 *  changed on the way is not charged at all. The design's id and the price are inside the signature, so one line's signature never
 *  pays for another's. */
export async function lineSign(secret, design, price) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`ibtekr-design.line.v1\n${String(design)}\n${Number(price)}`)));
}

/**
 * SF-037 · a design's place in a cart line: `<design>.<signature>`, and the signature covers the design AND the product and
 * variation it is being bought with — so a cheap design cannot ride a dear product, and the price itself is not in the
 * line at all (the shop works it out at the call). The key is the shop's own `store-design`.
 */
export async function cartSign(secret, design, product, variation) {
  // no key configured = the shop signs nothing, and says so by signing nothing: a caller that has not set the key must not
  // fail the whole design flow with it
  if (!String(secret ?? '').trim()) return '';
  const key = await crypto.subtle.importKey('raw', enc.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const v = variation === null || variation === undefined || variation === '' ? '' : String(Number(variation));
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`ibtekr-design.cart.v1\n${String(design)}\n${Number(product)}\n${v}`)));
}

/** The token as the line carries it. */
export const cartToken = (design, signature) => `${String(design)}.${String(signature)}`;

/** Whether a line's design token is this design, for this product and this variation. No secret = nothing verifies. */
export async function cartOk(secret, token, product, variation) {
  if (typeof secret !== 'string' || !secret.trim()) return false;
  const at = String(token ?? '').indexOf('.');
  if (at < 1) return false;
  const design = String(token).slice(0, at), sig = String(token).slice(at + 1);
  if (!isId(design) || !HEX64.test(sig)) return false;
  return sameHash(await cartSign(secret, design, product, variation), sig);
}

/** Is this call the store's? No secret configured = nobody is. */
export async function storeOk({ secret, time, sign, body, now }) {
  if (typeof secret !== 'string' || !secret.trim() || !/^\d{9,11}$/.test(String(time ?? '')) || !HEX64.test(String(sign ?? ''))) return false;
  if (Math.abs(Date.parse(now) / 1000 - Number(time)) > SIGN_MINUTES * 60) return false;
  return sameHash(await storeSign(secret, String(time), body), String(sign));
}

/** The site the store's calls must come from: the host of WOO_URL (the site this system is linked to), or '' when none is linked. */
export function boundHost(env) {
  try { const u = new URL(String(env?.WOO_URL ?? '')); return /^https?:$/.test(u.protocol) ? u.host.toLowerCase() : ''; } catch { return ''; }
}
/** Is this call from the linked site? The store puts its own address in the signed body (tools/wp-snippets/ibtekr-design.php): a copy
 *  of the site that carries the same secret names its own host, and the host is not the bound one. No site, no host, no answer. */
export function siteOk(env, site) {
  const bound = boundHost(env);
  if (!bound || typeof site !== 'string' || site.length > 300) return false;
  let u; try { u = new URL(site); } catch { return false; }
  return /^https?:$/.test(u.protocol) && u.host.toLowerCase() === bound;
}

/** The addresses that may call from a browser: DESIGN_ORIGINS (comma separated, the trial copy) or the page's own. */
export function originsOf(env) {
  const list = String(env?.DESIGN_ORIGINS ?? '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter((s) => /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(s));
  return list.length ? list : [PAGE];
}

/** The product's own page on the linked store (its language comes with the path); a permalink we cannot read → the store's front page. */
export function storePage(store, permalink) {
  let base; try { base = new URL(String(store)); } catch { return null; }
  if (!/^https?:$/.test(base.protocol)) return null;
  const out = new URL('/', base);
  try { const p = new URL(String(permalink ?? ''), base); out.pathname = p.pathname; out.search = p.search; } catch { /* the front page */ }
  return out.toString();
}
/** The store's address that puts the design in the cart: the product's page + a number that works once. */
export function cartUrl(store, permalink, token) {
  const page = storePage(store, permalink);
  if (!page) return null;
  const out = new URL(page);
  out.searchParams.set(CART_PARAM, token);
  return out.toString();
}

/** The product's id on the store in this language: its translation, else the product itself. */
export const productIn = (product, lang) => wooId(isObj(product?.translation_ids) ? product.translation_ids[lang] : null) ?? wooId(product?.id);
/** Every id that means this product on the store (the English one and its translations). */
export const idsOf = (product) => [...new Set([wooId(product?.id), ...Object.values(isObj(product?.translation_ids) ? product.translation_ids : {}).map(wooId)].filter((n) => n !== null))];
