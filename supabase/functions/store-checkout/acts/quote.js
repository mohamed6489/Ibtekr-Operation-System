// `quote` — the cart's sum, asked of the server (SF-017; contract §3.2 and §4). The shape is cleaned first, then the
// limits, then one call for the facts of the whole cart, then the money rules. Nothing here reads a price from the ask:
// a price or a name the device sent is dropped by the shape before it can reach the sum.
import { quoteAskOf } from '../../_shared/store-shape.js';
import { allowedOf } from '../../_shared/store-limits.js';
import { quoteOf, shipOf } from '../../_shared/store-facts.js';
import { designNumbers } from '../../_shared/store-designs.js';

/** The rate tag of one degree: what was counted, and who it was counted for. */
const tagOf = (what, who) => what + ':' + who;

/** How many unknown codes one device may try in an hour before its codes are all unknown without being read. */
export const MOST_UNKNOWN = 20;

/** Whether this device has spent its unknown codes: each one counts, and the one over the line turns them all. */
async function overUnknown(codes, device, take) {
  for (let at = 0; at < codes.length; at += 1) {
    const inside = await take('coupon_unknown', 'device:' + device, MOST_UNKNOWN, 60);
    if (!inside) return true;
  }
  return false;
}

/** The answer of one `quote`: the contract's shape, or the word that stopped it. */
export async function quoteAct(request, deps) {
  const shape = quoteAskOf(request.body);
  if (!shape.ok) return { status: 400, error: 'bad_request', field: shape.field };
  const ask = shape.ask;
  const limits = await allowedOf('quote', {
    device: tagOf('device', deps.ip || '-'),
  }, deps.take);
  if (!limits.ok) return { status: 429, error: limits.why === 'human' ? 'human' : 'too_many', wait: limits.wait };
  // SF-037: the cart's design lines, priced by the design function before the sum is counted
  const designs = await designNumbers(deps.call, ask.lines);
  if (!designs) return { status: 502, error: 'failed' };
  const shop = await deps.db.rpc('shop_facts', { p_lang: ask.lang, p_lines: ask.lines, p_codes: ask.codes });
  if (!shop) return { status: 500, error: 'failed' };
  let quote = quoteOf(shop, { ...ask, ...designs }, { ship: shipOf(shop.shipDoc, shop.areas) });
  // a device that has spent its unknown codes gets them all back unknown, and the cart is still counted.
  // The unknown ones are the codes the facts do not know: `shop_facts` only brings back the codes that are the shop's.
  const unknown = ask.codes.filter((code) => !shop.coupons || !shop.coupons[code]);
  if (unknown.length && await overUnknown(unknown, deps.ip || '-', deps.take)) {
    quote = quoteOf(shop, { ...ask, ...designs, codes: [] }, { ship: shipOf(shop.shipDoc, shop.areas) });
  }
  return { status: 200, body: { ok: true, quote } };
}
