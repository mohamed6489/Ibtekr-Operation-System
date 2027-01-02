// SF-034 · the order's own act (contract §3.2, `place`): the key before anything, the sum counted again from the shop's
// facts, the trap and the clock, and a repeat that is the same order. The write itself is the database's, in 0458.
import test from 'node:test';
import assert from 'node:assert/strict';
import { askHashOf, placeAct } from '../../supabase/functions/store-checkout/acts/place.js';

const KEY = '11111111-2222-4333-8444-555555555555';
const SHOP = {
  lines: [{
    found: true,
    name: 'Chair',
    path: '/product/chair/',
    pic: null,
    price: 4999,
    was: null,
    stock: 'in',
    class: 'plain',
    varies: false,
    picked: [],
    fields: [],
    owner: null,
    left: 0,
    store: 'Maker Two',
    days: 14,
    eta: null,
  }],
  coupons: {},
  tiers: [],
  free: { open: false },
  deposit: { usual: 30, custom: 50 },
  usedBy: null,
  shipDoc: { zones: [{ key: 'cairo', states: ['EG-01'], cost: 150, kinds: ['plain', 'fragile', 'heavy'] }] },
};

/** The ask of one order as the page sends it. */
const askOf = (extra = {}) => ({
  key: KEY,
  lang: 'en',
  lines: [{ id: 102, qty: 2 }],
  coupons: [],
  seen: 10148,
  terms: true,
  trap: '',
  opened: 0,
  person: { name: 'Salma', phone: '01012345678' },
  to: { state: 'EG-01', area: '', street: '12 Nile street', mark: '' },
  pay: { kind: 'cod' },
  ...extra,
});

/** The shop's deps with a database that answers what the test wants and writes down every call. */
function depsOf(
  {
    known = null,
    placed = { number: '231045', token: 'tok' },
    take = async () => true,
    used = { used: [], human: [] },
    held = true,
    mine = null,
    prices = { [DESIGN]: 250 },
    designAnswer = null,
  } = {},
) {
  const calls = [];
  return {
    calls,
    // SF-037: the act asks the design function for the cart's design numbers; the test answers, and writes the call down
    call: async (fn, action, body) => {
      calls.push(fn + '.' + action);
      if (designAnswer) return designAnswer;
      return { status: 200, body: { ok: true, prices, gone: [], choose: [] } };
    },
    ip: 'dev-1',
    take,
    thanks: 'thanks-secret',
    phone: 'phone-secret',
    book: async () => ({ written: 1, kept: 0, unknown: [] }),
    sleep: async () => {},
    db: {
      rpc: async (name, args) => {
        calls.push(name);
        if (name === 'shop_order_of_key') return known;
        if (name === 'shop_facts') return SHOP;
        if (name === 'shop_place') return placed;
        if (name === 'shop_key_take') return held;
        if (name === 'shop_key_free') return true;
        if (name === 'shop_coupons_used') return used;
        if (name === 'shop_session_phone') {
          // the session is asked with the token hashed, never with the token
          if (!/^[0-9a-f]{64}$/.test(args.p_token_hash)) throw new Error('session asked unhashed');
          return mine;
        }
        return null;
      },
    },
  };
}

test('34.3 · the same key with the same ask is the same order, and the shop is not asked to write again', async () => {
  const first = askOf();
  const known = { order_id: 1, number: '231045', token: 'tok', ask_hash: askHashOf(first), sums: {} };
  const deps = depsOf({ known });
  const answer = await placeAct({ body: first }, deps);
  assert.equal(answer.status, 200);
  assert.equal(answer.body.order.number, '231045');
  assert.ok(answer.body.order.token, 'a repeat press answers with the token its key makes');
  assert.deepEqual(deps.calls, ['shop_order_of_key'], 'the facts were not read and nothing was written');
});

test('34.3 · the same key with another cart is `twice`, not a second order', async () => {
  const known = { order_id: 1, number: '231045', token: 'tok', ask_hash: askHashOf(askOf()), sums: {} };
  const other = askOf({ lines: [{ id: 102, qty: 1 }], seen: 5149 });
  const answer = await placeAct({ body: other }, depsOf({ known }));
  assert.equal(answer.status, 409);
  assert.equal(answer.error, 'twice');
});

test("34.3 · a total that does not match the shop is `changed`, with the shop's own quote", async () => {
  const answer = await placeAct({ body: askOf({ seen: 1 }) }, depsOf());
  assert.equal(answer.status, 409);
  assert.equal(answer.error, 'changed');
  assert.equal(answer.quote.sums.total, 10148);
});

test('34.3 · a first press writes once and answers with the number and the token', async () => {
  const deps = depsOf();
  const answer = await placeAct({ body: askOf() }, deps);
  assert.equal(answer.status, 200);
  assert.equal(answer.body.order.number, '231045');
  assert.match(answer.body.order.token, /^[A-Za-z0-9_-]{43}$/, 'the token is base64url of an HMAC');
  assert.deepEqual(
    deps.calls,
    ['shop_order_of_key', 'shop_key_take', 'shop_facts', 'shop_place'],
    'the key was taken, the sum read, and the order written once',
  );
});

test('34.2 · the trap filled, or a form sent in under three seconds, asks for a human', async () => {
  const trapped = await placeAct({ body: askOf({ trap: 'bot' }) }, depsOf());
  assert.equal(trapped.status, 403);
  assert.equal(trapped.error, 'human');
  const quick = await placeAct({ body: askOf({ opened: Date.now() - 500 }) }, depsOf());
  assert.equal(quick.status, 403);
  assert.equal(quick.error, 'human');
  const slow = await placeAct({ body: askOf({ opened: Date.now() - 9000 }) }, depsOf());
  assert.equal(slow.status, 200, 'a form filled by a person goes through');
});

test('34.2 · a key that is not a key is a bad request with its field', async () => {
  const answer = await placeAct({ body: askOf({ key: 'not-a-key' }) }, depsOf());
  assert.equal(answer.status, 400);
  assert.equal(answer.field, 'key');
});

test('34.9 · a device over its number is `too_many` with a wait, before the facts are read', async () => {
  const deps = depsOf({ take: async () => false });
  const answer = await placeAct({ body: askOf() }, deps);
  assert.equal(answer.status, 429);
  assert.equal(answer.error, 'too_many');
  assert.deepEqual(
    deps.calls,
    ['shop_order_of_key', 'shop_key_take', 'shop_key_free'],
    'the key was taken and let go, and nothing was read or written',
  );
});

test('34.3 · a press that is `changed` lets the key go, so the same press can be made again', async () => {
  const deps = depsOf();
  const answer = await placeAct({ body: askOf({ seen: 1 }) }, deps);
  assert.equal(answer.status, 409);
  assert.deepEqual(deps.calls.slice(-1), ['shop_key_free'], 'the key was let go on the way out');
});

test('34.3 · a key another press holds waits for its order, then answers `busy`', async () => {
  const deps = depsOf({ held: false });
  const pauses = [];
  deps.sleep = async (ms) => pauses.push(ms);
  const answer = await placeAct({ body: askOf() }, deps);
  assert.equal(answer.status, 503);
  assert.equal(answer.error, 'busy');
  assert.equal(pauses.length, 20, 'it asked every half second for ten seconds');
  assert.deepEqual(pauses.slice(0, 2), [500, 500]);
});

test('34.19 · a coupon the phone used is `used`, and the press after it without the code is an order', async () => {
  const used = depsOf({ used: { used: ['TEN'], human: [] } });
  const stopped = await placeAct({ body: askOf({ coupons: ['TEN'] }) }, used);
  assert.equal(stopped.status, 409);
  assert.equal(stopped.error, 'used');
  assert.deepEqual(used.calls.slice(-1), ['shop_key_free']);
  const again = await placeAct({ body: askOf() }, depsOf());
  assert.equal(again.status, 200, 'without the code the same cart is an order');
});

test('34.8 · a coupon whose condition is the phone asks for a human before anything is said about it', async () => {
  const deps = depsOf({ used: { used: ['TEN'], human: ['TEN'] } });
  const answer = await placeAct({ body: askOf({ coupons: ['TEN'] }) }, deps);
  assert.equal(answer.status, 403);
  assert.equal(answer.error, 'human');
  assert.ok(!JSON.stringify(answer).includes('used'), 'nothing about the phone was said before the human');
});

/** The keys `shop_place` writes an item from: a line without one of them is an empty name or a zero in the row. */
const LINE_KEYS = ['name', 'unit', 'was', 'sum', 'store', 'days', 'eta', 'left'];

/** A line the database would accept, or the loud failure a fake that accepts anything would have hidden. */
function strictLine(line) {
  const missing = LINE_KEYS.filter((key) => !(key in line));
  if (missing.length) throw new Error('shop_place: the line has no ' + missing.join(', '));
}

/** The deps again, with the row's own payload kept: the fake checks the shape the database's `shop_place` reads. */
function sentOf(deps) {
  const out = { payload: null };
  const rpc = deps.db.rpc;
  deps.db.rpc = async (name, args) => {
    if (name === 'shop_place') {
      out.payload = args.p;
      // the fake refuses what the real function refuses: a row with no fingerprint is a not-null violation there
      if (!/^[0-9a-f]{64}$/.test(String(args.p && args.p.ask_hash))) throw new Error('shop_place: ask_hash');
      for (const line of (args.p && args.p.lines) || []) strictLine(line);
    }
    return rpc(name, args);
  };
  return out;
}

test("18.1 · the row is written with the ask's own fingerprint, the one the key is read back with", async () => {
  const deps = depsOf();
  const sent = sentOf(deps);
  const body = askOf();
  const answer = await placeAct({ body }, deps);
  assert.equal(answer.status, 200);
  assert.equal(sent.payload.ask_hash, askHashOf(body), 'the row carries the same hash the next press is compared with');
});

test('18.1 · every line reaches shop_place with what the sum said about it, not a bare id and quantity', async () => {
  const deps = depsOf();
  const sent = sentOf(deps);
  await placeAct({ body: askOf() }, deps);
  const line = sent.payload.lines[0];
  assert.deepEqual([line.id, line.qty], [102, 2], 'the ask keeps its own id and quantity');
  assert.equal(line.name, 'Chair', 'the item is written with its name');
  assert.equal(line.unit, 4999, 'and with the price the sum used');
  assert.equal(line.sum, 9998, "and with the line's own total");
  assert.equal(line.store, 'Maker Two');
  assert.equal(line.days, 14);
  assert.ok('eta' in line && 'left' in line, 'the two the screen shows a date and a stock from are carried too');
});

test('19.12 · a first-order coupon inside with one number and typing another asks for a human', async () => {
  const used = { used: ['FIRST'], human: ['FIRST'] };
  const other = await placeAct(
    { body: askOf({ coupons: ['FIRST'] }), session: 'S'.repeat(43) },
    depsOf({ used, mine: '01111111111' }),
  );
  assert.equal(other.error, 'human');
  const same = await placeAct(
    { body: askOf({ coupons: ['FIRST'] }), session: 'S'.repeat(43) },
    depsOf({ used, mine: '01012345678' }),
  );
  assert.notEqual(same.error, 'human', 'the same number, signed in, is not asked for a human');
  // the same person writes the number the other way: 0020… in the session, the local form on the form
  const written = await placeAct(
    { body: askOf({ coupons: ['FIRST'] }), session: 'S'.repeat(43) },
    depsOf({ used, mine: '00201012345678' }),
  );
  assert.notEqual(written.error, 'human', 'norm_phone on both sides, not a string compare');
});

test('19.12b · no session asks for the human, and so does a session that has ended', async () => {
  const used = { used: ['FIRST'], human: ['FIRST'] };
  const none = await placeAct({ body: askOf({ coupons: ['FIRST'] }) }, depsOf({ used }));
  assert.equal(none.error, 'human');
  const gone = await placeAct(
    { body: askOf({ coupons: ['FIRST'] }), session: 'S'.repeat(43) },
    depsOf({ used, mine: null }),
  );
  assert.equal(gone.error, 'human');
});

// SF-037 · a line that carries a design carries the shop's own token for it, signed over the design AND the product and
// the variation it rides. A token that does not verify stops the order — refused, never dropped, because an order that
// quietly became the plain product is worse than one that did not happen.
import { cartSign, cartToken } from '../../supabase/functions/_shared/design.js';

const DESIGN = '00000000-0000-4000-8000-0000000000e1';
const withDesign = (token) => askOf({ lines: [{ id: 102, qty: 2, design: token }] });

test('37.2 · a design line the shop did not sign is refused, and nothing is written', async () => {
  const deps = depsOf();
  deps.env = { STORE_DESIGN_SECRET: 'the-shop-key' };
  const answer = await placeAct({ body: withDesign(cartToken(DESIGN, 'a'.repeat(64))) }, deps);
  assert.equal(answer.status, 409);
  assert.equal(answer.body.error, 'design');
  assert.ok(!deps.calls.includes('shop_place'), 'the order was not written');
});

test('37.2 · a design signed for another product is refused', async () => {
  const deps = depsOf();
  deps.env = { STORE_DESIGN_SECRET: 'the-shop-key' };
  const elsewhere = cartToken(DESIGN, await cartSign('the-shop-key', DESIGN, 999, null));
  const answer = await placeAct({ body: withDesign(elsewhere) }, deps);
  assert.equal(answer.status, 409);
  assert.equal(answer.body.error, 'design');
});

test('37.2 · a design the shop did sign goes on to the write, as an id alone', async () => {
  const deps = depsOf();
  deps.env = { STORE_DESIGN_SECRET: 'the-shop-key' };
  const token = cartToken(DESIGN, await cartSign('the-shop-key', DESIGN, 102, null));
  const answer = await placeAct({ body: withDesign(token) }, deps);
  assert.notEqual(answer.status, 409, 'the token verified');
  const written = deps.calls.includes('shop_place');
  assert.ok(written || answer.status === 200, 'it reached the write, or the write was reached and answered');
});
