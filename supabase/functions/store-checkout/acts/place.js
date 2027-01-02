// place.js — SF-034 · one press, one order: the key first, then the limits, then the shop's own sum, then the write.
// Brief: brief-SF-034-v1.md §2. Every answer that is not an order lets the key go, so the customer can press again.
import { createHash } from 'node:crypto';
import { allowedOf } from '../../_shared/store-limits.js';
import { quoteOf, shipOf } from '../../_shared/store-facts.js';
import { designNumbers } from '../../_shared/store-designs.js';
import { bookOf, placeOrder, tagOf, tokenOf } from '../../_shared/store-place.js';
import { placeAskOf } from '../../_shared/store-shape.js';
import { normPhone } from '../../_shared/address.js';
import { hashOf } from '../../_shared/store-code.js';
import { cartOk } from '../../_shared/design.js';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** The parts of an ask that make it the same ask: everything the order says, and nothing of the browser's own. */
const HASHED = ['lines', 'coupons', 'person', 'to', 'pay', 'note'];

/** The ask as one text: the keys in order, so two spellings of the same ask are the same text. */
function textOf(ask) {
  const parts = HASHED.map((key) => [key, ask[key] === undefined ? null : ask[key]]);
  return JSON.stringify(parts);
}

/** The fingerprint of an ask: the same order asked twice is the same fingerprint. */
export const askHashOf = (ask) => createHash('sha256').update(textOf(ask)).digest('hex');

/** Whether the hidden trap was filled, or the form was sent sooner than a person could fill it. */
const humanNeeded = (ask) =>
  Boolean(String(ask.trap || '').trim()) ||
  (Number(ask.opened) > 0 && Date.now() - Number(ask.opened) < 3000);

/** The order's own answer: the number it was given, and the token its key makes. */
const orderOf = async (known, body, deps) => ({
  status: 200,
  body: { ok: true, order: { number: known.number, token: await tokenOf(deps.thanks, body.key) } },
});

/** The key's own answer: the order it already made, or `twice` when the ask is not the one it was made with. */
async function knownKey(body, deps) {
  if (typeof body.key !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.key)) {
    return { stop: { status: 400, error: 'bad_request', field: 'key' } };
  }
  const known = await deps.db.rpc('shop_order_of_key', { p_key: body.key });
  if (!known) return {};
  if (known.ask_hash !== askHashOf(body)) return { stop: { status: 409, error: 'twice', id: null } };
  return { stop: await orderOf(known, body, deps) };
}

/** The key when another press is working on it: ask for its order every half second, then give up with `busy`. */
async function waitForKey(body, deps) {
  if (await deps.db.rpc('shop_key_take', { p_key: body.key })) return {};
  const pause = deps.sleep || sleep;
  for (let tries = 0; tries < 20; tries += 1) {
    await pause(500);
    const known = await deps.db.rpc('shop_order_of_key', { p_key: body.key });
    if (known) return { stop: await orderOf(known, body, deps) };
  }
  return { stop: { status: 503, error: 'busy' } };
}

/** The trap and the limits: the word `human`, or nothing. */
async function guardOf(body, deps) {
  if (humanNeeded(body) && !body.human) return { stop: { status: 403, error: 'human' } };
  const limits = await allowedOf('place', { device: 'device:' + (deps.ip || '-') }, deps.take);
  if (limits.ok) return {};
  const why = limits.why === 'human' ? 'human' : 'too_many';
  return { stop: { status: 429, error: why, wait: limits.wait } };
}

/** The sum again, from the shop's own facts: the browser's total is only a question. */
async function sumAgain(body, ask, deps) {
  // SF-037: the same design numbers the quote took, from the design function, before the sum is counted again
  const designs = await designNumbers(deps.call, ask.lines);
  if (!designs) return { stop: { status: 502, error: 'failed' } };
  const shop = await deps.db.rpc('shop_facts', { p_lang: ask.lang, p_lines: ask.lines, p_codes: ask.codes });
  if (!shop) return { stop: { status: 500, error: 'failed' } };
  const quote = quoteOf(shop, { ...ask, ...designs, state: body.to && body.to.state }, { ship: shipOf(shop.shipDoc) });
  if (quote.ready && (body.seen == null || quote.sums.total === body.seen)) return { quote };
  return { stop: { status: 409, error: 'changed', quote } };
}

/** A list from an answer that may not be one. */
const listOf = (value) => (Array.isArray(value) ? value : []);

/** The codes the page sent, as strings only. */
const codesOf = (body) => listOf(body.coupons).filter((one) => typeof one === 'string');

/** What a photo's claim is checked against: the browser's own id, which sign-in never changes; the address only for a
 *  request that carried no cookie at all. */
async function claimTagOf(request) {
  const device = (request && request.device) || '';
  return device ? 'device:' + await hashOf(device) : 'device:' + ((request && request.ip) || '-');
}

/** The phone the session belongs to, when the request carries one (SF-019): the coupon exemption reads only this.
 *  The session is the request's own (`request.session`, put there by the shared runner), not the deps'. */
async function sessionPhoneOf(session, deps) {
  if (!session) return null;
  const answer = await deps.db.rpc('shop_session_phone', { p_token_hash: await hashOf(session) });
  return answer ? String(answer) : null;
}

/** Whether the person at the form is the one signed in: the same number, as `norm_phone` reads it. */
const samePhone = (mine, theirs) => Boolean(mine) && normPhone(mine) === normPhone(theirs);

/** What the phone's coupon answer means: a human first, then the codes that are spent. */
function verdictOf(answer, body, tag, mine) {
  if (!answer) return { stop: { status: 500, error: 'failed' } };
  const human = listOf(answer.human);
  const used = listOf(answer.used);
  // inside with one number and typing another is a human like anyone else; the same number signed in is not
  if (human.length && !body.human && !samePhone(mine, body.person?.phone)) {
    return { stop: { status: 403, error: 'human' } };
  }
  if (used.length) return { stop: { status: 409, error: 'used', codes: used } };
  return { tag };
}

/** The coupons whose condition is the phone: asked after the total matched, and never before a human answered. */
async function couponsOf(body, session, deps) {
  const codes = codesOf(body);
  if (!codes.length) return {};
  const phone = String(body.person?.phone ?? '');
  const tag = phone ? await tagOf(deps.phone, phone) : null;
  if (!tag) return {};
  const answer = await deps.db.rpc('shop_coupons_used', { p_codes: codes, p_phone: phone, p_tag: tag });
  return verdictOf(answer, body, tag, await sessionPhoneOf(session, deps));
}

/** The write itself, and the order's number and token back. */
async function writeOf({ body, quote, coupons, deps, tag }) {
  const book = deps.book || ((one, asked) => bookOf(deps, one, asked));
  // the ask's own fingerprint goes into the row: the key's next press is compared with it, so it is written with the
  // same function that reads it back
  const made = await placeOrder(
    { ...deps, book }, // the tag is what a photo's claim is checked against: the session the cookie carries, the address only without one
    { ...body, ask_hash: askHashOf(body), phone_tag: coupons.tag, device: tag },
    quote,
  );
  if (made.error) return { status: made.status || 500, error: made.error, quote: made.quote || null };
  return { status: 200, body: { ok: true, order: made.order } };
}

/** The last two steps: the coupons whose condition is the phone, then the write itself. */
async function finishOf({ body, summed, session, deps, tag }) {
  const coupons = await couponsOf(body, session, deps);
  if (coupons.stop) return { stop: coupons.stop };
  return { made: await writeOf({ body, quote: summed.quote, coupons, deps, tag }) };
}

/** Every answer that is not an order lets the key go, so the same press can be made again. */
async function letGo(body, deps, stop) {
  await deps.db.rpc('shop_key_free', { p_key: body.key });
  return stop;
}

/** The shape, the key and the hold: nothing is counted and nothing is written before them. */
async function openingOf(body, deps) {
  const shape = placeAskOf(body);
  if (!shape.ok) return { stop: { status: 400, error: 'bad_request', field: shape.field } };
  const already = await knownKey(body, deps);
  if (already.stop) return already;
  const held = await waitForKey(body, deps);
  if (held.stop) return held;
  return { ask: shape.ask };
}

/** The trap, the limits, and the sum counted again from the shop's own facts. */
async function countedOf(body, ask, deps) {
  const guard = await guardOf(body, deps);
  if (guard.stop) return { stop: guard.stop };
  const design = await designOf(ask, deps);
  if (design.stop) return { stop: design.stop };
  const summed = await sumAgain(body, ask, deps);
  if (summed.stop) return { stop: summed.stop };
  return { summed };
}

/**
 * SF-037 · a line that carries a design carries the shop's own token for it — `<design>.<signature>`, signed over the
 * design AND the product and variation it rides — and a token that does not verify stops the order. It is refused and not
 * dropped: an order that quietly became the plain product is worse than one that did not happen. What goes on to the
 * write is the id alone; the signature has done its work by then.
 */
async function designOf(ask, deps) {
  const secret = String(deps?.env?.STORE_DESIGN_SECRET ?? '');
  for (const line of Array.isArray(ask?.lines) ? ask.lines : []) {
    if (!line || !line.design) continue;
    const product = line.product ?? line.id;
    if (!(await cartOk(secret, line.design, product, line.variation ?? null))) {
      return { stop: { status: 409, body: { ok: false, error: 'design' } } };
    }
    line.design_id = String(line.design).split('.')[0];
  }
  return {};
}

/** The answer of one `place`: the order's number and token, or the word that stopped it. */
export async function placeAct(request, deps) {
  const body = request.body || {};
  const open = await openingOf(body, deps);
  if (open.stop) return open.stop;
  const counted = await countedOf(body, open.ask, deps);
  if (counted.stop) return letGo(body, deps, counted.stop);
  const finish = await finishOf({
    body,
    summed: counted.summed,
    session: request.session || null,
    deps,
    tag: await claimTagOf(request),
  });
  if (finish.stop) return letGo(body, deps, finish.stop);
  if (finish.made.error) return letGo(body, deps, finish.made);
  return finish.made;
}
