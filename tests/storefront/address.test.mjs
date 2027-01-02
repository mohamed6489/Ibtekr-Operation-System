// SF-018 · the checkout's fields, one rule for the page and the server (18.2): empty, wrong, right, Arabic digits, +20,
// spaces — and the same answer from `storefront/lib/address.js` as from `_shared/address.js`.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as server from '../../supabase/functions/_shared/address.js';
import * as page from '../../storefront/lib/address.js';

const LISTS = { states: ['EG-01', 'EG-25'], areas: [{ id: '12' }, { id: '13' }] };
const good = (extra = {}) => ({
  person: { name: 'سلمى محمود', phone: '01012345678', email: '' },
  to: { state: 'EG-01', areaId: '12', street: '12 شارع 9 المعادي', mark: '' },
  note: '',
  terms: true,
  ...extra,
});

test('18.2 · the phone: Arabic digits, +20, spaces and a bare 1… all reach the same key', () => {
  for (
    const raw of ['01012345678', '٠١٠١٢٣٤٥٦٧٨', '+20 101 234 5678', '00201012345678', '1012345678', ' 010 1234 5678 ']
  ) {
    assert.equal(server.normPhone(raw), '01012345678', raw);
    assert.equal(server.phoneOk(raw), true, raw);
  }
  for (const raw of ['', '0101234567', '02012345678', '010123456789', 'abc']) {
    assert.equal(server.phoneOk(raw), false, raw);
  }
});

test('18.2 · the name is letters and the few marks a name has, never a link', () => {
  for (const name of ['سلمى', 'سلمى محمود', "O'Brien", 'د. سلمى', 'Ann-Marie']) {
    assert.equal(server.nameOk(name), true, name);
  }
  for (const name of ['', 'س', 'evil.com', 'see evil.com now', '<b>سلمى</b>', 'محمد ٢', 'x'.repeat(81)]) {
    assert.equal(server.nameOk(name), false, name);
  }
});

test('18.2 · the email is optional, and wrong is wrong', () => {
  assert.equal(server.emailOk(''), true);
  assert.equal(server.emailOk('a@b.co'), true);
  assert.equal(server.emailOk('a@b'), false);
  assert.equal(server.emailOk('a b@c.co'), false);
});

test('18.2 · a whole ask: the right one passes and carries the normalised values', () => {
  const answer = server.addressOf(good(), LISTS);
  assert.equal(answer.ok, true);
  assert.deepEqual(answer.errors, {});
  assert.equal(answer.ask.person.phone, '01012345678');
  assert.equal(answer.ask.person.email, null, 'an empty email is no email');
  assert.equal(answer.ask.to.areaId, '12');
});

test('18.2 · every field that can be wrong names itself', () => {
  const cases = [
    ['name', { person: { name: 'x', phone: '01012345678' } }],
    ['phone', { person: { name: 'سلمى', phone: '0101234567' } }],
    ['email', { person: { name: 'سلمى', phone: '01012345678', email: 'nope' } }],
    ['state', { to: { state: 'EG-99', areaId: '12', street: '12 شارع 9 المعادي' } }],
    ['area', { to: { state: 'EG-01', areaId: '99', street: '12 شارع 9 المعادي' } }],
    ['street', { to: { state: 'EG-01', areaId: '12', street: 'قصير' } }],
    ['mark', { to: { state: 'EG-01', areaId: '12', street: '12 شارع 9 المعادي', mark: 'x'.repeat(121) } }],
    ['note', { note: 'x'.repeat(501) }],
    ['terms', { terms: false }],
  ];
  for (const [field, patch] of cases) {
    const answer = server.addressOf(good(patch), LISTS);
    assert.equal(answer.ok, false, field);
    assert.equal(answer.errors[field], field, field);
  }
});

test('18.2 · a state with no areas takes an empty area, and a list-less call still checks the code', () => {
  const noAreas = server.addressOf(good({ to: { state: 'EG-01', areaId: null, street: '12 شارع 9 المعادي' } }), {
    states: ['EG-01'],
  });
  assert.equal(noAreas.ok, true);
  const bare = server.addressOf(good());
  assert.equal(bare.ok, true, 'with no lists the shape of the code is enough');
});

test('18.2 · the page and the server give the same answer, field for field', () => {
  const cases = [
    good(),
    good({ terms: false }),
    good({ person: { name: 'evil.com', phone: 'x' } }),
    good({ to: { state: 'EG-01', areaId: '99', street: 'قصير' } }),
  ];
  for (const one of cases) {
    assert.deepEqual(page.addressOf(one, LISTS), server.addressOf(one, LISTS), JSON.stringify(one));
  }
  for (const raw of ['01012345678', '٠١٠١٢٣٤٥٦٧٨', '+201012345678']) {
    assert.equal(page.normPhone(raw), server.normPhone(raw));
  }
});

test('18.6 · the thanks act answers the order, and a wrong token is the same 404 as no page', async () => {
  const { thanksAct } = await import('../../supabase/functions/store-checkout/acts/thanks.js');
  const deps = {
    db: {
      rpc: async (
        _name,
        args,
      ) => (args.p_order === 5 && args.p_hash === 'a'.repeat(64)
        ? { order: { number: '5', first: 'سلمى' }, fresh: true }
        : null),
    },
  };
  const good = await thanksAct({ body: { order: 5, hash: 'a'.repeat(64) } }, deps);
  assert.equal(good.status, 200);
  assert.equal(good.body.fresh, true);
  assert.equal(good.body.order.first, 'سلمى');
  const other = await thanksAct({ body: { order: 6, hash: 'a'.repeat(64) } }, deps);
  assert.deepEqual(other, { status: 404, error: 'not_found' }, 'another order is not this one');
  const broken = await thanksAct({ body: { order: 5, hash: 'a'.repeat(63) + 'z' } }, deps);
  assert.deepEqual(broken, { status: 404, error: 'not_found' }, 'a hash that is not a hash is not found, not a 400');
  const none = await thanksAct({ body: { order: 0, hash: 'a'.repeat(64) } }, deps);
  assert.equal(none.status, 400);
});

test('18.2 · the place ask takes the address through the same rule as the page', async () => {
  const { placeAskOf } = await import('../../supabase/functions/_shared/store-shape.js');
  const body = {
    key: '11111111-2222-4333-8444-555555555555',
    lang: 'en',
    lines: [{ id: 102, qty: 2 }],
    coupons: [],
    person: { name: 'Salma', phone: '+20 101 234 5678', email: '' },
    to: { state: 'EG-01', areaId: '12', street: '12 Nile street', mark: '' },
    terms: true,
    seen: 10148,
  };
  const good = placeAskOf(body, LISTS);
  assert.equal(good.ok, true);
  assert.equal(good.ask.person.phone, '01012345678', 'the ask carries the normalised phone');
  assert.equal(good.ask.to.areaId, '12');
  assert.equal(good.ask.seen, 10148);
  const bad = placeAskOf({ ...body, to: { ...body.to, street: 'short' } }, LISTS);
  assert.deepEqual(bad, { ok: false, field: 'street' });
  const noTerms = placeAskOf({ ...body, terms: false }, LISTS);
  assert.deepEqual(noTerms, { ok: false, field: 'terms' });
});
