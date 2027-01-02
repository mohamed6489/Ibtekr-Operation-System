// SF-015 · the money rules: the coupons the shop itself took, case for case, and the same file on the page and in the
// Worker. The cases are the shop's own — 429 carts run through WooCommerce and written down in
// tests/fixtures/coupons-2026-12.json — so this file compares against the shop, not against an idea of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const HERE = new URL('.', import.meta.url);
const FILE = readFileSync(new URL('../../storefront/lib/money-rules.js', import.meta.url), 'utf8');
const SANDBOX = {};
SANDBOX.globalThis = SANDBOX;
runInNewContext(FILE, SANDBOX);
// SF-037: a kit's price and stock are the bundle rules' own file, the same bytes the function has
runInNewContext(readFileSync(new URL('../../storefront/lib/bundle-rules.js', import.meta.url), 'utf8'), SANDBOX);
const MONEY = SANDBOX.IBMoney;
const CASES = JSON.parse(readFileSync(new URL('../fixtures/coupons-2026-12.json', import.meta.url), 'utf8'));

/** The shop writes its codes in capitals; the fixture keeps them as the shop's export wrote them. */
const coupons = Object.fromEntries(
  Object.entries(CASES.coupons)
    .map(([code, one]) => [code.toUpperCase(), { ...one, code: code.toUpperCase() }]),
);
const lower = (one) => Object.fromEntries(Object.entries(one).map(([code, value]) => [code.toLowerCase(), value]));
const sorted = (one) => JSON.stringify(Object.fromEntries(Object.entries(one).sort(([a], [b]) => a.localeCompare(b))));

/** One cart of the shop's, as the rules take it: its lines at their prices, its codes, and nothing from the phone. */
const askOf = (one) => ({
  lines: one.cart.map(([name, qty]) => ({
    id: name,
    qty,
    unit: CASES.products[name].price,
    groups: CASES.products[name].groups,
    was: CASES.products[name].was,
  })),
  coupons,
  codes: one.coupons,
  usedBy: null,
});

test('15.1 · the 429 carts the shop took, line by line, and what each coupon took or why it did not', () => {
  const wrong = [];
  for (const one of CASES.cases) {
    const answer = MONEY.takeCoupons(askOf(one));
    const lines = answer.lines.map(({ line, off }) => [MONEY.sumOf(line), MONEY.sumOf(line) - off]);
    const off = lower(Object.fromEntries(Object.entries(answer.off)));
    const say = lower(answer.say);
    if (
      JSON.stringify(lines) !== JSON.stringify(one.lines) ||
      sorted(off) !== sorted(one.off) || sorted(say) !== sorted(one.refused)
    ) {
      wrong.push({
        cart: one.cart,
        codes: one.coupons,
        want: one.lines,
        got: lines,
        wantOff: one.off,
        off,
        wantSay: one.refused,
        say,
      });
    }
  }
  assert.deepEqual(wrong.slice(0, 3), [], `${wrong.length} of ${CASES.cases.length} carts came out different`);
  assert.equal(wrong.length, 0);
});

test('15.10 · the page and the Worker load the same file, byte for byte, as a plain script', () => {
  const there = readFileSync(new URL('../../supabase/functions/_shared/money-rules.js', import.meta.url), 'utf8');
  assert.equal(there, FILE);
  const G2 = {};
  G2.globalThis = G2;
  runInNewContext(FILE, G2);
  assert.equal(typeof G2.IBMoney.takeCoupons, 'function');
  assert.doesNotMatch(FILE, /^\s*(import|export)\s/m, 'no import and no export: it is loaded as it stands');
});

const SHIP = JSON.parse(readFileSync(new URL('../fixtures/shipping-2026-12.json', import.meta.url), 'utf8'));
const SHIP_GLOBAL = {};
SHIP_GLOBAL.globalThis = SHIP_GLOBAL;
runInNewContext(readFileSync(new URL('../../storefront/lib/shipping.js', import.meta.url), 'utf8'), SHIP_GLOBAL);

test(
  "15.2 · the shop's 120 shipping prices, read through a whole quote and not through the shipping file alone",
  () => {
    const wrong = [];
    for (const one of SHIP.prices) {
      const zone = SHIP.zones.find((z) => z.key === one.zone);
      // a made- zone is the shop's own test zone and carries no governorate: it is asked with a state made for it
      const made = !zone.states || !zone.states.length;
      const zones = made ? SHIP.zones.map((z) => (z.key === zone.key ? { ...z, states: ['EG-99'] } : z)) : SHIP.zones;
      const state = made ? 'EG-99' : zone.states[0];
      const cart = Object.entries(one.cart);
      const ask = { state, codes: [], lines: cart.map(([kind, qty], at) => ({ id: 'p' + at, qty })) };
      const facts = {
        lines: cart.map(([kind]) => ({
          found: true,
          name: 'x',
          path: '/p/',
          price: 100,
          class: kind,
          fields: [],
          picked: [],
        })),
        coupons: {},
        tiers: [],
        free: SHIP.free,
        deposit: { usual: 30, custom: 50 },
        check: () => null,
        ship: (st, kinds) => SHIP_GLOBAL.IBShipPrice.quoteOf(st, kinds, zones),
      };
      const answer = MONEY.quoteOf(facts, ask);
      if (answer.ship.price !== one.price || answer.sums.ship !== one.price) wrong.push({ one, got: answer.ship });
    }
    assert.deepEqual(wrong.slice(0, 3), []);
    assert.equal(wrong.length, 0);
  },
);

const FIELD_GLOBAL = {};
FIELD_GLOBAL.globalThis = FIELD_GLOBAL;
runInNewContext(readFileSync(new URL('../../storefront/lib/fields.js', import.meta.url), 'utf8'), FIELD_GLOBAL);
const FIELD_CHECK = FIELD_GLOBAL.IBFields;
const FIELDS = JSON.parse(readFileSync(new URL('../fixtures/fields-2026-12.json', import.meta.url), 'utf8'));

test('15.15 · every field kind: good, empty, short, over the bound, wrong type, extra key', () => {
  const text = { ...FIELDS.fields.name };
  const size = { ...FIELDS.fields.size, required: true };
  const photos = { ...FIELDS.fields.photo };
  const number = { id: 'n', kind: 'number', required: true, least: 1, most: 50 };
  const choice = { id: 'c', kind: 'choice', required: true, options: ['beige', 'grey'] };
  const cases = [
    ['text', text, 'Salma', '', 'a'.repeat(0), 'x'.repeat(11), 5, { a: 1 }],
    ['size', size, { length: 100, width: 150 }, {}, { length: 100, width: 400 }, '100x150', {
      length: 100,
      width: 150,
      depth: 2,
    }],
    [
      'photos',
      photos,
      ['a.b'],
      [],
      ['a.b', 'c.d', 'e.f', 'g.h', 'i.j', 'k.l'],
      ['a.b', 'c.d', 'e.f', 'g.h', 'i.j', 'k.l'],
      'a.b',
      [1, 2],
    ],
    ['number', number, 3, null, 0, 51, '3', { value: 3 }],
    ['choice', choice, 'beige', '', 'black', 7, ['beige'], { value: 'beige' }],
  ];
  const wrong = [];
  for (const [kind, field, good, ...others] of cases) {
    if (FIELD_CHECK.check(field, good) !== null) wrong.push({ kind, good, got: FIELD_CHECK.check(field, good) });
    for (const one of others) {
      const answer = FIELD_CHECK.check(field, one);
      if (answer !== 'answer') wrong.push({ kind, one, got: answer });
    }
  }
  assert.deepEqual(wrong, []);
});

test('15.15 · a size with one side written is an answer the shop can take, it just carries no area price', () => {
  assert.equal(FIELD_CHECK.check({ ...FIELDS.fields.size, required: true }, { length: 100 }), null);
});

test('15.15 · an optional field that was left empty is not an answer at all', () => {
  assert.equal(FIELD_CHECK.check({ ...FIELDS.fields.size }, null), null);
  assert.equal(FIELD_CHECK.check({ ...FIELDS.fields.name, required: false }, ''), null);
  assert.equal(FIELD_CHECK.check({ ...FIELDS.fields.name, required: true }, ''), 'answer');
});

test("15.3 · the shop's eight sizes, both sides missing, and a choice that adds with a share on the same line", () => {
  const sizeField = { ...FIELDS.fields.size, id: 'size', required: false };
  const check = (field, value) => FIELD_CHECK.check(field, value);
  for (const one of FIELDS.area) {
    const answer = MONEY.unitOf({
      price: 1000,
      fields: [sizeField],
      answers: [{ field: 'size', value: { length: one.length, width: one.width } }],
      check,
    });
    if (one.unit === 0) {
      // the fixture carries the raw area; the brief turns a size worth nothing into an answer, not into a free piece
      assert.equal(answer.say, 'answer', `${one.length}x${one.width} is worth nothing`);
      continue;
    }
    assert.equal(answer.unit, one.unit, `${one.length}x${one.width}`);
    assert.equal(answer.was, null, 'the was price goes when the size decides the price');
  }
  const missing = MONEY.unitOf({
    price: 2650,
    fields: [sizeField],
    answers: [{ field: 'size', value: { length: 100 } }],
    check,
  });
  assert.equal(missing.unit, 2650, 'one side written: the price stands as it is');
  const adding = {
    id: 'extra',
    kind: 'text',
    required: false,
    least: 1,
    most: 20,
    price: { kind: 'add', amount: 250 },
  };
  const both = MONEY.unitOf({ price: 2650, fields: [adding], answers: [{ field: 'extra', value: 'Salma' }], check });
  assert.equal(both.unit, 2900);
  const line = MONEY.takeCoupons({
    lines: [{ id: 'lamp', unit: both.unit, qty: 1, groups: [] }],
    coupons: { TEN: { kind: 'percent', amount: 10 } },
    codes: ['ten'],
    usedBy: null,
  });
  assert.equal(line.off.TEN, 290, 'the share is taken from the price the choices made');
});

/** A cart's facts, with sane defaults, so each test says only what it is about. */
const factsOf = (over = {}) => ({
  lines: [{ found: true, name: 'Lamp', path: '/product/lamp/', price: 2650, stock: 'in', fields: [], picked: [] }],
  coupons: {},
  tiers: [],
  free: { open: false, from: 20000, before_discount: true },
  deposit: { usual: 30, custom: 50 },
  check: () => null,
  ship: () => ({ price: 150, reason: 'ok' }),
  ...over,
});
const askOfLine = (over = {}) => ({ state: 'EG-01', codes: [], lines: [{ id: 1, qty: 1, ...over }] });

test(
  '15.4 · the cart gift at a pound before the tier, on it exactly, with a working coupon and with a refused one',
  () => {
    const tiers = [{ min: 10000, pct: 5 }, { min: 20000, pct: 10 }];
    const at = (goods, extra = {}) => MONEY.giftOf({ goods, tiers, ...extra });
    assert.equal(at(9999).off, 0, 'a pound before the first tier takes nothing');
    assert.equal(at(10000).off, 500, 'on the tier exactly it takes the share');
    assert.equal(at(10000).next, 10000);
    assert.equal(at(20000).off, 2000);
    assert.equal(at(20000, { hasCoupon: true }).off, 0, 'a cart with a coupon of its own gets no gift');
    const facts = factsOf({
      tiers,
      lines: [{ found: true, name: 'Sofa', path: '/p/', price: 10000, stock: 'in', fields: [], picked: [] }],
    });
    const refused = MONEY.quoteOf({ ...facts, coupons: { BIG: { kind: 'percent', amount: 20, least: 50000 } } }, {
      state: 'EG-01',
      codes: ['big'],
      lines: [{ id: 1, qty: 1 }],
    });
    assert.equal(refused.gift.off, 500, 'a coupon that was refused leaves the gift standing');
    const working = MONEY.quoteOf({ ...facts, coupons: { TEN: { kind: 'percent', amount: 10 } } }, {
      state: 'EG-01',
      codes: ['ten'],
      lines: [{ id: 1, qty: 1 }],
    });
    assert.equal(working.gift.off, 0, 'a coupon that worked stops the gift');
  },
);

test('15.6 · a line that arrives with a price, a total and a name is priced the same as one without them', () => {
  const plain = MONEY.quoteOf(factsOf(), askOfLine());
  const noisy = MONEY.quoteOf(factsOf(), askOfLine({ price: 1, total: 1, name: 'Free lamp' }));
  assert.deepEqual(JSON.parse(JSON.stringify(noisy.sums)), JSON.parse(JSON.stringify(plain.sums)));
  assert.equal(noisy.lines[0].name, 'Lamp', 'the name comes from the server, not from the ask');
});

test('15.11 · a variation with no price, a null price, a zero and a varied product with no variation', () => {
  const cases = [
    [{ found: true, price: null, varies: true, stock: 'in', fields: [], picked: [] }, { id: 1, variation: 51, qty: 1 }],
    [{ found: true, price: 0, stock: 'in', fields: [], picked: [] }, { id: 2, qty: 1 }],
    [{ found: true, price: 2650, varies: true, stock: 'in', fields: [], picked: [] }, { id: 3, qty: 1 }],
    [{ found: false }, { id: 4, qty: 1 }],
  ];
  for (const [line, ask] of cases) {
    const answer = MONEY.quoteOf(factsOf({ lines: [line] }), { state: 'EG-01', codes: [], lines: [ask] });
    assert.equal(answer.sums.goods, 0, JSON.stringify(ask));
    assert.ok(['gone', 'choose'].includes(answer.lines[0].say), answer.lines[0].say);
    assert.equal(answer.ready, false);
  }
});

test('15.12 · two lines of one maker with three left: two and one, not two and two', () => {
  const facts = factsOf({
    lines: [
      { found: true, name: 'A', path: '/a/', price: 100, stock: 'in', owner: 'p105', left: 3, fields: [], picked: [] },
      { found: true, name: 'B', path: '/b/', price: 100, stock: 'in', owner: 'p105', left: 3, fields: [], picked: [] },
    ],
  });
  const answer = MONEY.quoteOf(facts, { state: 'EG-01', codes: [], lines: [{ id: 1, qty: 2 }, { id: 2, qty: 2 }] });
  assert.deepEqual(answer.lines.map((one) => one.qty), [2, 1]);
  assert.equal(answer.lines[1].say, 'less');
  assert.equal(answer.lines[1].left, 0);
  assert.equal(answer.sums.goods, 300);
});

test('15.13 · a quote without a phone never refuses a coupon for a phone condition', () => {
  const coupons = { FIRST: { kind: 'percent', amount: 10, first_only: true, uses_each: 1 } };
  const answer = MONEY.takeCoupons({
    lines: [{ id: 1, unit: 1000, qty: 1, groups: [] }],
    coupons,
    codes: ['first'],
    usedBy: null,
  });
  assert.equal(answer.say.FIRST, undefined, 'nothing was refused');
  assert.equal(answer.off.FIRST, 100);
});

test('15.14 · free shipping a pound below the line, on it exactly, before and after the discount, and closed', () => {
  const line = (price) =>
    factsOf({ lines: [{ found: true, name: 'x', path: '/p/', price, stock: 'in', fields: [], picked: [] }] });
  const open = { open: true, from: 20000, before_discount: true };
  assert.equal(MONEY.quoteOf({ ...line(19999), free: open }, askOfLine()).ship.price, 150, 'a pound below');
  assert.equal(MONEY.quoteOf({ ...line(20000), free: open }, askOfLine()).ship.price, 0, 'on it exactly');
  assert.equal(MONEY.quoteOf({ ...line(20000), free: open }, askOfLine()).ship.say, 'free');
  const after = { open: true, from: 20000, before_discount: false };
  const coupon = { TEN: { kind: 'percent', amount: 10 } };
  assert.equal(
    MONEY.quoteOf({ ...line(20000), free: after, coupons: coupon }, { ...askOfLine(), codes: ['ten'] }).ship.price,
    150,
    'after the discount the goods are below the line',
  );
  const closed = MONEY.quoteOf({ ...line(20000), free: { ...open, open: false } }, askOfLine());
  assert.equal(closed.ship.price, 150, 'closed');
});

/** A generator with a fixed seed, so the two thousand carts are the same two thousand every run. */
const seeded = (seed) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

test('15.5 · two thousand carts: the total, no line below zero, the order of the lines', () => {
  const next = seeded(20261230);
  const pick = (list) => list[Math.floor(next() * list.length)];
  const products = [
    { price: 2650, was: 3690, groups: ['light'] },
    { price: 999, groups: ['wall'] },
    { price: 719, groups: ['wall'] },
    { price: 350, was: 450, groups: ['rug'] },
    { price: 21000, groups: ['rug'] },
    { price: 1, groups: ['wall'] },
  ];
  const coupons = {
    TEN: { kind: 'percent', amount: 10 },
    SEVEN: { kind: 'percent', amount: 7.5 },
    THOUSAND: { kind: 'cart', amount: 1000 },
    WALLS: { kind: 'percent', amount: 10, groups: ['wall'] },
    BIG: { kind: 'percent', amount: 20, least: 20000 },
  };
  const wrong = [];
  for (let n = 0; n < 2000; n += 1) {
    const count = 1 + Math.floor(next() * 4);
    const lines = [];
    for (let at = 0; at < count; at += 1) {
      const one = pick(products);
      lines.push({
        found: true,
        name: 'p' + at,
        path: '/p/' + at + '/',
        price: one.price,
        was: one.was,
        groups: one.groups,
        stock: 'in',
        fields: [],
        picked: [],
      });
    }
    const codes = next() < 0.5 ? [] : [pick(Object.keys(coupons))];
    const facts = factsOf({
      lines,
      coupons,
      tiers: [{ min: 10000, pct: 5 }],
      free: { open: next() < 0.3, from: 20000, before_discount: true },
    });
    const ask = { state: 'EG-01', codes, lines: lines.map((one, at) => ({ id: at, qty: 1 + Math.floor(next() * 3) })) };
    const answer = MONEY.quoteOf(facts, ask);
    const sums = answer.sums;
    if (sums.total !== sums.goods - sums.off + (sums.ship || 0)) wrong.push({ n, why: 'total', sums });
    if (answer.lines.some((one) => one.sum - (one.off || 0) < 0)) wrong.push({ n, why: 'line below zero' });
    // the facts come in the ask's own order, so a reversed cart reverses both: the sum must not care
    const back = MONEY.quoteOf({ ...facts, lines: facts.lines.slice().reverse() }, {
      ...ask,
      lines: ask.lines.slice().reverse(),
    });
    if (back.sums.total !== sums.total) wrong.push({ n, why: 'order', a: sums.total, b: back.sums.total });
  }
  assert.deepEqual(wrong.slice(0, 3), []);
  assert.equal(wrong.length, 0);
});

test('15.7 · twenty numbers the shop will not take are an answer, never a sum', () => {
  const odd = [
    -1,
    0,
    0.5,
    1.5,
    -0.5,
    1e12,
    Number.MAX_SAFE_INTEGER + 1,
    51,
    50.1,
    '2',
    null,
    undefined,
    NaN,
    Infinity,
    -Infinity,
    true,
    {},
    [],
    'two',
    1e-9,
  ];
  for (const qty of odd) {
    const answer = MONEY.quoteOf(factsOf(), { state: 'EG-01', codes: [], lines: [{ id: 1, qty }] });
    assert.equal(answer.lines[0].unit === null || answer.lines[0].qty > 0, true, String(qty));
    if (answer.lines[0].say === null) assert.ok(answer.lines[0].qty >= 1 && answer.lines[0].qty <= 50, String(qty));
    else assert.equal(answer.lines[0].say, 'answer', String(qty));
  }
  const sizeField = { ...FIELDS.fields.size, id: 'size', required: false };
  for (const length of [-1, 0.5, 1e12, '100']) {
    const answer = MONEY.unitOf({
      price: 1000,
      fields: [sizeField],
      answers: [{ field: 'size', value: { length, width: 100 } }],
      check: (field, value) => FIELD_CHECK.check(field, value),
    });
    assert.equal(answer.say, 'answer', `length ${String(length)}`);
  }
  // a side left unwritten is not a wrong answer: the price stands as it is (the brief's own rule)
  const half = MONEY.unitOf({
    price: 1000,
    fields: [sizeField],
    answers: [{ field: 'size', value: { length: null, width: 100 } }],
    check: (field, value) => FIELD_CHECK.check(field, value),
  });
  assert.equal(half.unit, 1000);
});

test('15.8 · ten spellings of one code are one code, and closed, not started and unknown are one word', () => {
  const coupons = { TEN: { kind: 'percent', amount: 10 } };
  const lines = [{ id: 1, unit: 1000, qty: 1, groups: [] }];
  for (const spelling of ['TEN', 'ten', 'Ten', ' tEn ', 'TEN\n', 'ten ', 'TeN', 'TEN ', ' ten', '\tTEN\t']) {
    const answer = MONEY.takeCoupons({ lines, coupons, codes: [spelling], usedBy: null });
    const got = answer.off.TEN;
    assert.equal(got === undefined ? 0 : got, 100, spelling);
  }
  const hidden = {
    SECRET: { kind: 'percent', amount: 10, is_on: false },
    SOON: { kind: 'percent', amount: 10, soon: true },
    SOONPUB: { kind: 'percent', amount: 10, soon: true, is_public: true },
  };
  const words = ['SECRET', 'NOSUCH', 'SOON', 'SOONPUB'].map((code) =>
    MONEY.takeCoupons({ lines, coupons: hidden, codes: [code], usedBy: null }).say[code]
  );
  assert.deepEqual(words, ['unknown', 'unknown', 'unknown', 'soon']);
});

test("15.1 · a code that is not the shop's comes back with its word, and takes nothing", () => {
  const facts = {
    lines: [{ found: true, price: 2650, was: null, stock: 'in', class: 'plain', groups: [] }],
    coupons,
    tiers: [],
    free: { open: false },
    deposit: { usual: 30, custom: 50 },
    usedBy: null,
  };
  const answer = MONEY.quoteOf(facts, { lines: [{ id: 'lamp', qty: 1 }], codes: ['NOPE'], state: 'EG-01' });
  // the answer is built in another realm (the file runs in a sandbox), so it is compared as JSON
  assert.equal(
    JSON.stringify(answer.coupons),
    JSON.stringify([{ code: 'NOPE', off: 0, say: 'unknown', least: null, most: null }]),
    'the code is in the answer with the word that refuses it',
  );
  assert.equal(answer.sums.off, 0, 'and it takes nothing');
  assert.equal(answer.sums.goods, 2650);
  const both = MONEY.quoteOf(facts, { lines: [{ id: 'lamp', qty: 1 }], codes: ['NOPE', 'TEN'], state: 'EG-01' });
  assert.equal(
    JSON.stringify(both.coupons.map((one) => [one.code, one.say])),
    JSON.stringify([['NOPE', 'unknown'], ['TEN', null]]),
    'a good code beside it still works, in the order they were typed',
  );
  assert.equal(both.sums.off, 265);
});

// SF-037 §2 · a design's line: the design's own number when it is higher than the product's, and the shop's own word for a design
// it will not price. The numbers are the design function's `prices` answer; the page never sends a price.
const designFacts = () => ({
  lines: [{
    found: true,
    name: 'Mug',
    path: '/product/mug/',
    pic: null,
    price: 250,
    was: null,
    fields: [],
    stock: 'in',
    class: 'plain',
    varies: false,
    picked: [],
    owner: null,
    left: 0,
    store: 'Maker',
    days: 3,
    eta: null,
  }],
  coupons: {},
  tiers: [],
  free: { open: false },
  deposit: { usual: 30, custom: 50 },
  usedBy: null,
  check: () => null,
  ship: () => ({ price: 0, reason: 'ok' }),
});
const designAsk = (line, cart = {}) => ({
  lines: [{ id: 9001, qty: 1, ...line }],
  codes: [],
  state: 'EG-01',
  kinds: {},
  ...cart,
});
// the numbers belong to the cart (`ask.designs` / `ask.designSay`), the way `quote` and `place` hand them in
const firstLine = (line, cart = {}) => MONEY.quoteOf(designFacts(), designAsk(line, cart)).lines[0];

test('SF-037 · a design line is worth the higher of the product and the design, and the product when the design is cheaper', () => {
  assert.equal(
    firstLine({ design: 'd-1.sig' }, { designs: { 'd-1': 400 } }).unit,
    400,
    'a dear design on a cheap product',
  );
  assert.equal(
    firstLine({ design: 'd-1.sig' }, { designs: { 'd-1': 100 } }).unit,
    250,
    'a cheap design does not cut the product',
  );
  assert.equal(
    firstLine({ design: 'd-1.sig' }, { designs: {} }).unit,
    250,
    'a design the answer does not name is the product',
  );
  assert.equal(firstLine({}).unit, 250, 'a line with no design is untouched');
});

test('SF-037 · a design the shop will not price says its own word, and its number is never used', () => {
  assert.equal(
    firstLine({ design: 'd-1.sig' }, { designSay: { 'd-1': 'choose' }, designs: { 'd-1': 400 } }).say,
    'choose',
  );
  assert.equal(firstLine({ design: 'd-1.sig' }, { designSay: { 'd-1': 'gone' }, designs: { 'd-1': 400 } }).say, 'gone');
  assert.equal(
    firstLine({ design: 'd-1.sig' }, { designSay: { 'd-1': 'choose' }, designs: { 'd-1': 400 } }).unit,
    null,
  );
  // the sum of the cart is the line's own number: one design at 400 and a quantity of two is 800
  const two = MONEY.quoteOf(designFacts(), {
    lines: [{ id: 9001, qty: 2, design: 'd-1.sig' }],
    codes: [],
    state: 'EG-01',
    kinds: {},
    designs: { 'd-1': 400 },
  });
  assert.equal(two.lines[0].sum, 800);
  assert.equal(two.sums.goods, 800);
});

// SF-037 §3 · a kit: priced from its pieces at the call, the discount off Ibtekr's share, and its stock the least of its pieces'.
// the kit's own row carries a price that is not its pieces' price, so a line that skips the rules is visible
const KIT = (extra = {}) => ({
  found: true,
  name: 'Kit',
  path: '/product/kit/',
  pic: null,
  price: 999,
  was: null,
  fields: [],
  stock: 'in',
  class: 'plain',
  varies: false,
  picked: [],
  owner: null,
  left: null,
  store: 'Maker',
  days: 3,
  eta: null,
  bundle: {
    discount: 10,
    pieces: [
      { product: 1, qty: 1, price: 60, was: 80, rate: 20, fee: 0, stock: 5, out: false, vendor: 'a' },
      { product: 2, qty: 1, price: 50, was: 50, rate: 20, fee: 0, stock: 2, out: false, vendor: 'b' },
    ],
    ...extra,
  },
});
const kitLine = (line = {}, extra = {}) =>
  MONEY.quoteOf({ ...designFacts(), lines: [KIT(extra)] }, {
    lines: [{ id: 9100, qty: 1, ...line }],
    codes: [],
    state: 'EG-01',
    kinds: {},
  }).lines[0];

test('SF-037 · a kit is its pieces minus the discount, and its stock is the least of its pieces', () => {
  const one = kitLine();
  assert.equal(one.unit, 100, 'the pieces are 110 and the discount is 10');
  assert.equal(one.sum, 100);
  // three kits asked for and only two possible: the cart takes two and says why
  const three = kitLine({ qty: 3 });
  assert.equal(three.qty, 2);
  assert.equal(three.say, 'less');
  assert.equal(three.sum, 200);
});

test('SF-037 · a kit with a piece that is out, or a piece whose rate the shop does not know, is not sold on a guess', () => {
  const out = MONEY.quoteOf({
    ...designFacts(),
    lines: [KIT({ pieces: [{ product: 1, qty: 1, price: 60, rate: 20, fee: 0, stock: 0, out: true, vendor: 'a' }] })],
  }, { lines: [{ id: 9100, qty: 1 }], codes: [], state: 'EG-01', kinds: {} }).lines[0];
  assert.equal(out.say, 'out', 'a piece that is out makes the kit «مش متاح مؤقتًا»');
  const unknown = MONEY.quoteOf({
    ...designFacts(),
    lines: [
      KIT({ pieces: [{ product: 1, qty: 1, price: 60, rate: null, fee: 0, stock: 5, out: false, vendor: 'a' }] }),
    ],
  }, { lines: [{ id: 9100, qty: 1 }], codes: [], state: 'EG-01', kinds: {} }).lines[0];
  assert.equal(unknown.say, 'gone', 'a rate nobody knows leaves the kit unpriced, not guessed');
});
