// `/api/quote` on the test server (SF-016): the cart's sum, from the same file the real server will use. SF-017
// replaces the fixture behind it and nothing in this file's answer changes.
import { readFileSync } from 'node:fs';
// the rules file has no exports on purpose: it puts IBMoney on the global, and the page loads it the same way
import '../lib/money-rules.js';

const FIXTURE = JSON.parse(readFileSync(new URL('../../tests/fixtures/coupons-2026-12.json', import.meta.url), 'utf8'));

/**
 * The picture a line carries until the shop's own media is behind the same answer (SF-017): drawn here as a data URI,
 * so the box has its shape and the page asks for nothing extra.
 */
const PLACEHOLDER = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 750">' +
  '<rect width="600" height="750" fill="#e6e2dc"/>' +
  '<path d="M180 430h240v18H180zM215 300h170v130H215z" fill="#cfc8bf"/>' +
  '</svg>';
const PIC = { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(PLACEHOLDER), width: 600, height: 750 };

/** A product of the fixture as a line's facts: its price, whether it has choices, and what it carries. */
const factOf = (id) => {
  const one = FIXTURE.products[String(id).replace(/^\d+-/, '')] || Object.values(FIXTURE.products)[0];
  return {
    found: true,
    name: String(id),
    path: '/product/' + id + '/',
    pic: PIC,
    price: one.price,
    was: one.was,
    stock: 'in',
    class: 'plain',
    groups: one.groups,
    fields: [],
    picked: [],
  };
};

/** The codes the visitor typed, as the shop's rows, and the ones nobody knows left out. */
const couponsOf = (codes) => {
  const out = {};
  for (const raw of codes || []) {
    const code = String(raw).trim().toUpperCase();
    const one = FIXTURE.coupons[code.toLowerCase()];
    if (one) out[code] = { ...one, code };
  }
  return out;
};

/** The sum of one cart: the answer the drawer and the page both draw. */
export function quoteOf(ask) {
  const lines = Array.isArray(ask && ask.lines) ? ask.lines : [];
  const facts = {
    lines: lines.map((one) => factOf(one.id)),
    coupons: couponsOf(ask && ask.codes),
    tiers: [{ min: 10000, pct: 5 }],
    free: { open: false, from: 20000, before_discount: true },
    deposit: { usual: 30, custom: 50 },
    usedBy: null,
    check: () => null,
    ship: (state) => (state ? { price: 150, reason: 'ok' } : { price: null, reason: 'no_state' }),
  };
  return globalThis.IBMoney.quoteOf(facts, ask || {});
}

/** The route: a POST of `{ lines, codes, state }` answers with the sum, and nothing else is taken. */
export async function quoteAnswer(request) {
  let ask = null;
  try {
    ask = await request.json();
  } catch (error) {
    ask = null;
  }
  const body = JSON.stringify(quoteOf(ask || {}));
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  return new Response(body, { status: 200, headers });
}
