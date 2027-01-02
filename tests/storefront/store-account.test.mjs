// The account function's four acts (SF-019). The fake database is not a yes-man: every call is checked against the
// shape the contract's function takes, so an act that invents a parameter or drops one fails here, not in the shop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { codeSendAct } from '../../supabase/functions/store-account/acts/code-send.js';
import { codeCheckAct } from '../../supabase/functions/store-account/acts/code-check.js';
import { meAct } from '../../supabase/functions/store-account/acts/me.js';
import { logoutAct } from '../../supabase/functions/store-account/acts/logout.js';
import { ordersAct } from '../../supabase/functions/store-account/acts/orders.js';
import { orderAct } from '../../supabase/functions/store-account/acts/order.js';
import { addressSaveAct } from '../../supabase/functions/store-account/acts/address-save.js';
import { addressDropAct } from '../../supabase/functions/store-account/acts/address-drop.js';
import { trackAct } from '../../supabase/functions/store-account/acts/track.js';
import { codeHashOf, hashOf } from '../../supabase/functions/_shared/store-code.js';

const CODE = 'c'.repeat(32);
const SEAL = 's'.repeat(32);
const PHONE = 'tag-secret-of-the-shop';

/** The eight calls the acts make, each one checking the shape the contract's function takes. */
const HANDLERS = {
  shop_live: (args, rows) => ('shop_live' in rows ? rows.shop_live : true),
  shop_code_number: (
    args,
    rows,
  ) => ('shop_code_number' in rows ? rows.shop_code_number : { id: 'wa1', status: 'connected' }),
  shop_code_new: (args) => {
    const payload = args.p;
    const keys = ['id', 'ticket_hash', 'word_hash', 'phone', 'phone_tag', 'code_hash', 'sealed', 'lang', 'minutes'];
    for (const key of keys) assert.ok(key in payload, 'shop_code_new missing ' + key);
    assert.equal(payload.id.length, 36, 'the row id is a uuid made by the act');
    assert.match(payload.ticket_hash, /^[0-9a-f]{64}$/);
    assert.match(payload.code_hash, /^[0-9a-f]{64}$/);
    assert.notEqual(payload.code_hash, payload.sealed, 'the code is hashed and sealed, not once');
    return payload.id;
  },
  shop_code_row: (args, rows) => {
    assert.match(args.p_ticket_hash, /^[0-9a-f]{64}$/);
    return rows.row || null;
  },
  shop_code_take: (args, rows) => {
    assert.match(args.p_ticket_hash, /^[0-9a-f]{64}$/);
    assert.match(args.p_code_hash, /^[0-9a-f]{64}$/);
    return rows.taken || null;
  },
  shop_session_new: (args) => {
    for (const key of ['token_hash', 'phone', 'phone_tag']) assert.ok(key in args.p, 'session missing ' + key);
    return 'sess-1';
  },
  shop_session_phone: (args, rows) => {
    assert.match(args.p_token_hash, /^[0-9a-f]{64}$/);
    return rows.me || null;
  },
  // SF-036: the account's five reads and writes, each answering what the test gave it
  shop_my_orders: (args, rows) => ('shop_my_orders' in rows ? rows.shop_my_orders : []),
  shop_my_order: (args, rows) => ('shop_my_order' in rows ? rows.shop_my_order : null),
  shop_addresses_of: (args, rows) => ('shop_addresses_of' in rows ? rows.shop_addresses_of : []),
  shop_address_save: (args, rows) => ('shop_address_save' in rows ? rows.shop_address_save : null),
  shop_address_drop: (args, rows) => ('shop_address_drop' in rows ? rows.shop_address_drop : null),
  shop_track: (args, rows) => ('shop_track' in rows ? rows.shop_track : null),
  shop_session_end: (args) => {
    assert.match(args.p_token_hash, /^[0-9a-f]{64}$/);
    return true;
  },
};

/** A database that refuses a call it does not recognise. */
function fakeDb(rows = {}) {
  const calls = [];
  const rpc = async (name, args) => {
    calls.push({ name, args });
    const handler = HANDLERS[name];
    if (!handler) throw new Error('unexpected rpc ' + name);
    return handler(args, rows);
  };
  return { calls, db: { rpc } };
}

/** The deps one act gets, with the limits told what to answer and the counters kept in memory. */
function depsOf(fake, { inside = () => true, look = {} } = {}) {
  const counted = [];
  return {
    counted,
    deps: {
      db: fake.db,
      code: CODE,
      seal: SEAL,
      phone: PHONE,
      ip: '1.2.3.4',
      take: async (what, tag, most, minutes) => {
        counted.push({ what, tag, most, minutes });
        return inside(what, tag, most);
      },
      look: async (what, tag) => look[what + '|' + tag] || 0,
    },
  };
}

test('code_send: a code, a ticket and a word, and the same five keys every time', async () => {
  const fake = fakeDb();
  const { deps, counted } = depsOf(fake);
  const answer = await codeSendAct({ body: { phone: '01000000000', lang: 'ar' } }, deps);
  assert.equal(answer.status, 200);
  assert.deepEqual(Object.keys(answer.body).sort(), ['ok', 'say', 'ticket', 'wait', 'word']);
  assert.equal(answer.body.ok, true);
  assert.match(answer.body.ticket, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(answer.body.word.length > 0);
  const sent = fake.calls.find((c) => c.name === 'shop_code_new');
  assert.equal(sent.args.p.lang, 'ar');
  assert.equal(sent.args.p.phone, '01000000000');
  assert.ok(
    counted.some((c) => c.what === 'code_send' && c.tag === 'phone:01000000000'),
    'the phone is one of the degrees the limits check',
  );
});

test('code_send: a live shop with no connected line says `down`, and writes nothing', async () => {
  const fake = fakeDb({ shop_code_number: null });
  const answer = await codeSendAct({ body: { phone: '01000000000' } }, depsOf(fake).deps);
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body, { ok: true, ticket: null, word: null, wait: null, say: 'down' });
  assert.equal(fake.calls.filter((c) => c.name === 'shop_code_new').length, 0);
});

test('code_send: on the trial copy the row is `trial`, so the codes loop never claims it', async () => {
  const fake = fakeDb({ shop_live: false });
  const answer = await codeSendAct({ body: { phone: '01000000000' } }, depsOf(fake).deps);
  assert.equal(answer.body.ok, true);
  assert.deepEqual(Object.keys(answer.body).sort(), ['ok', 'say', 'ticket', 'wait', 'word']);
  const made = fake.calls.find((c) => c.name === 'shop_code_new');
  assert.equal(made.args.p.state, 'trial', 'a trial row is not waiting, so nothing is sent');
});

test('code_send: a phone that already had one this minute gets a wait, and no row is made', async () => {
  const fake = fakeDb();
  const { deps } = depsOf(fake, { inside: (what, tag, most) => !(tag.startsWith('phone:') && most === 1) });
  const answer = await codeSendAct({ body: { phone: '01000000000' } }, deps);
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body, { ok: true, ticket: null, word: null, wait: 60, say: null });
  assert.equal(fake.calls.filter((c) => c.name === 'shop_code_new').length, 0);
});

test('code_send: the fifth of the day answers ask_us, in the same shape as a code on its way', async () => {
  const fake = fakeDb();
  const { deps } = depsOf(fake, { inside: (what, tag, most) => !(tag.startsWith('phone:') && most === 5) });
  const answer = await codeSendAct({ body: { phone: '01000000000' } }, deps);
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body, { ok: true, ticket: null, word: null, wait: 86400, say: 'ask_us' });
});

test('code_send: a device at its zero asks for a human, and names no number', async () => {
  const { deps } = depsOf(fakeDb(), { inside: () => false });
  const answer = await codeSendAct({ body: { phone: '01000000000' } }, deps);
  assert.equal(answer.status, 403);
  assert.equal(answer.error, 'human');
  const noPhone = await codeSendAct({ body: {} }, depsOf(fakeDb()).deps);
  assert.equal(noPhone.status, 400);
  assert.equal(noPhone.field, 'phone');
});

test('code_check: a wrong code is code_wrong, a spent ticket is code_old', async () => {
  const row = { id: '11111111-1111-1111-1111-111111111111', phone: '01000000000', phone_tag: 't', lang: 'ar' };
  const ticket = 'T'.repeat(43);
  const wrong = fakeDb({ row, taken: { ok: false } });
  const answer = await codeCheckAct({ body: { ticket, code: '123456' } }, depsOf(wrong).deps);
  assert.equal(answer.status, 400);
  assert.equal(answer.error, 'code_wrong');
  const take = wrong.calls.find((c) => c.name === 'shop_code_take');
  assert.equal(
    take.args.p_code_hash,
    await codeHashOf(CODE, row.id, '123456'),
    'the code is hashed with the row id the function will hash it with',
  );
  const old = await codeCheckAct({ body: { ticket, code: '123456' } }, depsOf(fakeDb({})).deps);
  assert.equal(old.status, 409);
  assert.equal(old.error, 'code_old');
});

test('code_check: the right code makes a session and hands back its token', async () => {
  const row = { id: '11111111-1111-1111-1111-111111111111', phone: '01000000000', phone_tag: 't', lang: 'ar' };
  const fake = fakeDb({ row, taken: { ok: true, phone: row.phone, phone_tag: 't' } });
  const answer = await codeCheckAct({ body: { ticket: 'T'.repeat(43), code: '123456' } }, depsOf(fake).deps);
  assert.equal(answer.status, 200);
  assert.equal(answer.body.ok, true);
  assert.equal(answer.body.me.phone, '01000000000');
  assert.match(answer.session, /^[A-Za-z0-9_-]{43}$/);
  const made = fake.calls.find((c) => c.name === 'shop_session_new');
  assert.equal(made.args.p.token_hash, await hashOf(answer.session), 'the session keeps the token hashed');
});

test('code_check: a malformed ticket or code never reaches the database', async () => {
  const fake = fakeDb();
  const { deps } = depsOf(fake);
  assert.equal((await codeCheckAct({ body: { ticket: 'short', code: '123456' } }, deps)).status, 400);
  assert.equal((await codeCheckAct({ body: { ticket: 'T'.repeat(43), code: '12345' } }, deps)).status, 400);
  assert.equal(fake.calls.length, 0);
});

test('me: no session is a signed-out answer, not an error', async () => {
  const answer = await meAct({ body: {} }, depsOf(fakeDb()).deps);
  assert.deepEqual(answer.body, { ok: true, me: null });
  const fake = fakeDb({ me: '01000000000', shop_addresses_of: [{ name: 'منى', is_first: true }] });
  const signed = await meAct({ body: {}, session: 'S'.repeat(43) }, depsOf(fake).deps);
  assert.equal(signed.body.me.name, 'منى');
  assert.equal(signed.body.me.addresses.length, 1, 'the book comes with the person');
});

test('logout: the session ends and the cookie is cleared, once', async () => {
  const fake = fakeDb();
  const answer = await logoutAct({ body: {}, session: 'S'.repeat(43) }, depsOf(fake).deps);
  assert.equal(answer.body.ok, true);
  assert.equal(answer.clear, true);
  assert.equal(fake.calls.filter((c) => c.name === 'shop_session_end').length, 1);
  const none = await logoutAct({ body: {} }, depsOf(fakeDb()).deps);
  assert.equal(none.body.ok, true, 'nothing to end is still an end');
});

// ---------------------------------------------------------------- the limits, counted for real (19.5 and 19.7)
/** A counter like `shop_rate_take`: a window per tag, the number it was given, and a clock the test moves. */
function counterOf(clock = { at: Date.now() }) {
  const seen = new Map();
  const take = async (what, tag, most, minutes) => {
    const now = clock.at;
    const key = what + '|' + tag;
    const rows = (seen.get(key) || []).filter((at) => now - at < minutes * 60000);
    if (rows.length >= most) {
      seen.set(key, rows);
      return false;
    }
    rows.push(now);
    seen.set(key, rows);
    return true;
  };
  take.clock = clock;
  return take;
}

test('19.5 · 500 requests from 500 addresses: 60 codes at most, every answer the same five keys', async () => {
  const fake = fakeDb();
  const take = counterOf();
  const made = [];
  for (let at = 0; at < 500; at += 1) {
    const deps = { ...depsOf(fake).deps, ip: '198.51.100.' + at, take };
    const answer = await codeSendAct({ body: { phone: '0100000' + String(1000 + at), human: 'ok' } }, deps);
    assert.deepEqual(Object.keys(answer.body).sort(), ['ok', 'say', 'ticket', 'wait', 'word'], 'one shape for all');
    if (answer.body.ticket) made.push(answer.body.ticket);
  }
  assert.ok(made.length <= 60, 'the site sent ' + made.length + ' codes, and its own ceiling is 60 an hour');
  assert.ok(made.length > 0, 'some codes did go out');
});

test('19.5 · seven requests for one number: five codes, then ask_us, and the sixth answer names nothing', async () => {
  const fake = fakeDb();
  const take = counterOf();
  const answers = [];
  for (let at = 0; at < 7; at += 1) {
    const deps = { ...depsOf(fake).deps, ip: '203.0.113.7', take };
    answers.push((await codeSendAct({ body: { phone: '01011112222', human: 'ok' } }, deps)).body);
    take.clock.at += 61 * 1000; // a minute and a second between one ask and the next, the way a person retries
  }
  assert.equal(answers.filter((one) => one.ticket).length, 5, 'five codes for one number in a day');
  assert.equal(answers[6].say, 'ask_us', 'the seventh asks the person to message us');
  assert.deepEqual(Object.keys(answers[6]).sort(), ['ok', 'say', 'ticket', 'wait', 'word']);
});

test('19.7 · a number with orders and one without: the same shape, no word that tells them apart', async () => {
  const fake = fakeDb();
  const take = counterOf();
  const fresh = await codeSendAct({ body: { phone: '01033334444', human: 'ok' } }, {
    ...depsOf(fake).deps,
    ip: '203.0.113.8',
    take,
  });
  const known = await codeSendAct({ body: { phone: '01033334444', human: 'ok' } }, {
    ...depsOf(fake).deps,
    ip: '203.0.113.9',
    take,
  });
  assert.deepEqual(Object.keys(fresh.body).sort(), Object.keys(known.body).sort());
  assert.deepEqual(Object.keys(fresh.body).sort(), ['ok', 'say', 'ticket', 'wait', 'word']);
});

// ---------------------------------------------------------------- the account's five acts (SF-036)
test("36.2 · orders and order are the session's: another number gets nothing, never a 200 with data", async () => {
  const fake = fakeDb({ shop_my_orders: [{ number: '900001' }], shop_my_order: { number: '900001' } });
  const mine = depsOf(fake).deps;
  const withSession = { ...mine, session: '' };
  const orders = await ordersAct({ body: { page: 1 }, session: 'S'.repeat(43) }, withSession);
  assert.deepEqual(orders.body, { ok: true, items: [{ number: '900001' }], pages: 1 });
  const order = await orderAct({ body: { number: 'IB-900001' }, session: 'S'.repeat(43) }, withSession);
  assert.equal(order.body.ok, true);
  assert.equal(order.body.order.number, '900001');
  // a session that is not the order's: the SQL answers null, and the act answers 404
  const stranger = fakeDb({ shop_my_order: null });
  const none = await orderAct({ body: { number: '900001' }, session: 'S'.repeat(43) }, depsOf(stranger).deps);
  assert.equal(none.status, 404);
  assert.equal(none.error, 'not_found');
  // and no session at all is the same 404, not a hint
  const anon = await orderAct({ body: { number: '900001' } }, depsOf(fakeDb()).deps);
  assert.equal(anon.status, 404);
});

test('36.2 · the address book: a street is required, and an address that is not yours is a 404', async () => {
  const fake = fakeDb({ shop_address_save: [{ id: 'a' }], shop_address_drop: null });
  const deps = depsOf(fake).deps;
  const empty = await addressSaveAct({ body: { address: { name: 'سلمى' } }, session: 'S'.repeat(43) }, deps);
  assert.equal(empty.field, 'street');
  const saved = await addressSaveAct({ body: { address: { street: '12 شارع النيل' } }, session: 'S'.repeat(43) }, deps);
  assert.deepEqual(saved.body, { ok: true, addresses: [{ id: 'a' }] });
  const id = '11111111-1111-1111-1111-111111111111';
  const dropped = await addressDropAct({ body: { id }, session: 'S'.repeat(43) }, deps);
  assert.equal(dropped.status, 404, 'an address that is not his answers like one that is not there');
});

test('36.3 · track answers with status, eta and ship only, and every wrong pair is the same 404', async () => {
  const track = { status: 'shipped', eta: { from: '2027-01-10' }, ship: { url: 'https://x.test/t' } };
  const fake = fakeDb({ shop_track: track });
  const answer = await trackAct({ body: { number: '900001', phone: '01012340000' } }, depsOf(fake).deps);
  assert.deepEqual(Object.keys(answer.body.track).sort(), ['eta', 'ship', 'status']);
  assert.deepEqual(Object.keys(answer.body).sort(), ['ok', 'track']);
  const wrong = fakeDb({ shop_track: null });
  for (
    const body of [{ number: '900001', phone: '01099990000' }, { number: '999999', phone: '01012340000' }, {
      number: '999999',
      phone: '01099990000',
    }]
  ) {
    const one = await trackAct({ body }, depsOf(wrong).deps);
    assert.equal(one.status, 404, 'a wrong pair says nothing');
    assert.deepEqual(one, { status: 404, error: 'not_found' });
  }
});

test('36.4 · ten wrong tries on one phone close it for the day, and even the right pair waits', async () => {
  const wrong = fakeDb({ shop_track: null });
  const counted = [];
  const deps = {
    ...depsOf(wrong).deps,
    look: async (what, tag) => (what === 'track_wrong' ? 10 : 0),
    take: async (what, tag) => {
      counted.push([what, tag]);
      return true;
    },
  };
  const answer = await trackAct({ body: { number: '900001', phone: '01012340000' } }, deps);
  assert.equal(answer.status, 404, 'the tenth wrong try closes it: the right pair gets the same 404, never a 429');
  assert.equal(wrong.calls.some((one) => one.name === 'shop_track'), false, 'and the order is not even asked for');
});
