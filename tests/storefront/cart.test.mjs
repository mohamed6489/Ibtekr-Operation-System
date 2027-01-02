// SF-016 · the cart's list and the words around it: a line added, a number changed, a line taken out, equal lines put
// together, what the device kept that is not a line cleaned away, and a device that keeps nothing still a shop.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  add,
  clean,
  KEYS,
  lineOf,
  MOST_LINES,
  MOST_QTY,
  pieces,
  sameLine,
  setQty,
  take,
} from '../../storefront/lib/cart.js';

const lamp = { id: 105, qty: 1 };
const line = (extra = {}) => ({ ...lamp, ...extra });
const two = [{ id: 1, qty: 1 }, { id: 2, qty: 1 }];

test('16.1 · thirty cases of the list, each one a rule', () => {
  const cases = [
    ['a line keeps only the contract keys', lineOf({ ...line(), price: 1, name: 'x', total: 9 }), {
      id: 105,
      variation: null,
      qty: 1,
    }],
    ['no id is not a line', lineOf({ qty: 1 }), null],
    ['no qty is not a line', lineOf({ id: 105 }), null],
    ['zero pieces is not a line', lineOf({ id: 105, qty: 0 }), null],
    ['a negative number is not a line', lineOf({ id: 105, qty: -2 }), null],
    ['a fractional number is not a line', lineOf({ id: 105, qty: 1.5 }), null],
    ['fifty is the most', lineOf({ id: 105, qty: 80 }).qty, MOST_QTY],
    ['one is the fewest', lineOf({ id: 105, qty: 1 }).qty, 1],
    ['a string id is kept as words', lineOf({ id: 'abc', qty: 1 }).id, 'abc'],
    ['an empty answers list is not written', 'answers' in lineOf({ id: 105, qty: 1, answers: [] }), false],
    ['an empty design is not written', 'design' in lineOf({ id: 105, qty: 1, design: '' }), false],
    ['a design is kept', lineOf({ id: 105, qty: 1, design: 'u.t' }).design, 'u.t'],
    [
      'broken answers are dropped',
      lineOf({ id: 105, qty: 1, answers: [{ field: 'a', value: 1 }, { x: 1 }] }).answers.length,
      1,
    ],
    ['the keys are the six of the contract', KEYS.join(','), 'id,variation,qty,options,answers,design'],
  ];
  for (const [why, got, want] of cases) assert.deepEqual(got, want, why);
  assert.equal(sameLine(line(), line()), true, 'two equal lines are one');
  assert.equal(sameLine(line(), line({ variation: 7 })), false, 'a variation is another line');
  assert.equal(sameLine(line(), line({ options: { color: 'beige' } })), false, 'a choice is another line');
  assert.equal(
    sameLine(line({ options: { color: 'beige', size: 'm' } }), line({ options: { size: 'm', color: 'beige' } })),
    true,
    'the same choices in another order are one line',
  );
  assert.equal(
    sameLine(
      line({ answers: [{ field: 'name', value: 'A' }, { field: 'size', value: 1 }] }),
      line({ answers: [{ field: 'size', value: 1 }, { field: 'name', value: 'A' }] }),
    ),
    true,
    'the same answers in another order are one line',
  );
  assert.equal(sameLine(line(), line({ design: 'u.t' })), false, 'a design is another line');
  assert.equal(add([], lamp).length, 1, 'an empty cart takes the first line');
  assert.equal(add([line({ qty: 2 })], lamp)[0].qty, 3, 'an equal line takes the pieces');
  assert.equal(add([line()], { id: 105, variation: 7, qty: 1 }).length, 2, 'a variation is a second line');
  assert.equal(add([line()], { id: 105, qty: 1, options: { color: 'beige' } }).length, 2, 'a choice is a second line');
  assert.equal(add([line({ qty: 49 })], lamp)[0].qty, MOST_QTY, 'the most is fifty');
  const full = Array.from({ length: MOST_LINES }, (_, at) => ({ id: 1000 + at, qty: 1 }));
  assert.equal(add(full, { id: 9999, qty: 1 }).length, MOST_LINES, 'a full cart takes no new line');
  assert.equal(add(full, { id: 1000, qty: 1 })[0].qty, 2, 'but an equal line still takes its pieces');
  assert.equal(setQty([line({ qty: 2 })], 0, 5)[0].qty, 5, 'a number changes');
  assert.equal(setQty([line({ qty: 2 })], 0, 0)[0].qty, 2, 'zero is not a number the shop takes');
  assert.equal(setQty([line({ qty: 2 })], 0, 99)[0].qty, MOST_QTY, 'and not above fifty');
  assert.equal(setQty([line({ qty: 2 })], 9, 3).length, 1, 'a line that is not there is not changed');
  assert.equal(take([line(), line({ variation: 3 })], 0).lines.length, 1, 'a line is taken out');
  assert.equal(take([line()], 0).gone.id, 105, 'and the answer says which one, so it can come back');
  assert.equal(
    clean([{ id: 1, qty: 1 }, { id: 1, qty: 2 }]).length,
    1,
    'the device kept two equal lines: they are one',
  );
  assert.equal(clean([{ id: 1, qty: 1 }, { junk: true }, { id: 2, qty: 1 }]).length, 2, 'a broken one is dropped');
  assert.deepEqual(clean('not a list'), [], 'a device that kept words holds no lines');
  assert.equal(pieces([{ id: 1, qty: 2 }, { id: 2, qty: 3 }]), 5, 'the count is the pieces');
});

test('16.11 · a link adds one piece once, cleans the address, and opens a product that has choices', async () => {
  const { wantedFrom, cleanedHref, actionFor } = await import('../../storefront/src/js/add-link.js');
  assert.equal(wantedFrom('?add-to-cart=105'), 105);
  assert.equal(wantedFrom('?x=1&add-to-cart=7'), 7);
  assert.equal(wantedFrom('?add-to-cart=abc'), null, 'not a number, not a product');
  assert.equal(wantedFrom('?add-to-cart=-3'), null);
  assert.equal(wantedFrom('?add-to-cart=0'), null);
  assert.equal(wantedFrom('?other=1'), null);
  assert.equal(cleanedHref('/shop/?add-to-cart=105&color=red'), '/shop/?color=red');
  assert.equal(cleanedHref('/product/lamp/?add-to-cart=105'), '/product/lamp/');
  assert.equal(actionFor(105, { found: true }).do, 'add');
  assert.equal(actionFor(105, { found: true }).qty, 1);
  assert.equal(actionFor(105, { found: true, choose: true }).do, 'open');
  assert.equal(actionFor(105, { found: false }).do, 'none');
  assert.equal(actionFor(null, { found: true }).do, 'none');
});

test('16.3 · ten quick asks make one call at a time and the last answer is the one drawn', async () => {
  const { askQuote } = await import('../../storefront/src/js/quote.js');
  let calls = 0;
  const slow = () =>
    new Promise((resolve) =>
      setTimeout(() => {
        calls += 1;
        resolve({ json: async () => ({ n: calls }) });
      }, 5)
    );
  const asked = [];
  for (let n = 1; n <= 10; n += 1) asked.push(askQuote({ n }, slow));
  const answers = await Promise.all(asked);
  assert.equal(calls, 2, 'ten asks, two calls: the one in flight and the last one waiting');
  assert.equal(answers[answers.length - 1].n, calls, 'the last answer is the one the page ends with');
});

test("16.5 · the server answers a cart with one sum, and the fixture is the shop's own prices", async () => {
  const { quoteOf } = await import('../../storefront/server/quote.js');
  const answer = quoteOf({ lines: [{ id: 'lamp', qty: 2 }], codes: ['ten'], state: 'EG-01' });
  assert.deepEqual(
    answer.sums,
    { goods: 5300, off: 530, ship: 150, total: 4920 },
    "the contract's own example: 2,650 twice, ten percent, 150 shipping",
  );
  const noState = quoteOf({ lines: [{ id: 'lamp', qty: 1 }], codes: [] });
  assert.equal(noState.ship.say, 'state', 'no governorate yet: the shipping is not in the total');
  // the contract blocks the cart on a line's say or a shipping `none`, not on a governorate the checkout asks for
  assert.equal(noState.ready, true, 'a cart with no governorate can still go to the checkout');
  assert.equal(noState.sums.ship, null, 'and the shipping is not in the total');
  const free = quoteOf({ lines: [{ id: 'sofa', qty: 1 }], codes: [], state: 'EG-01' });
  assert.equal(free.sums.goods, 21000);
});

test(
  '16.4 · every say the contract gives a line, a coupon and the shipping has a sentence, in both languages',
  async () => {
    const { cartWords } = await import('../../storefront/words/cart.js');
    const says = [
      'gone',
      'out',
      'less',
      'choose',
      'answer',
      'unknown',
      'soon',
      'old',
      'used',
      'least',
      'most',
      'not_these',
      'beside',
      'state',
      'none',
      'free',
      'offline',
      'retry',
      'priceChanged',
    ];
    for (const lang of ['en', 'ar']) {
      const words = cartWords(lang);
      const missing = says.filter((one) => !words[one] || typeof words[one] !== 'string');
      assert.deepEqual(missing, [], `${lang} is missing a sentence`);
    }
  },
);

test('16.9 · the sentence a screen reader hears is the pieces and the total, and it is written once', async () => {
  const { cartWords } = await import('../../storefront/words/cart.js');
  const said = (lang, pieces, total) => {
    const words = cartWords(lang);
    const which = { 1: words.countOne, 2: words.countTwo }[pieces] || words.countMany.replace('{n}', pieces);
    const count = which;
    return words.announce.replace('{count}', count).replace('{total}', total);
  };
  assert.equal(said('ar', 2, '4,920 EGP'), 'السلة: قطعتين، الإجمالي 4,920 EGP', "the brief's own sentence");
  assert.equal(said('en', 2, '4,920 EGP'), 'Cart: two pieces, 4,920 EGP');
  assert.equal(said('en', 1, '2,650 EGP'), 'Cart: one piece, 2,650 EGP');
  assert.equal(said('ar', 5, '9,000 EGP'), 'السلة: 5 قطع، الإجمالي 9,000 EGP');
});

test("16.7 · what the device keeps is the contract's keys and nothing else", () => {
  const kept = clean([{ id: 105, qty: 2, price: 1, name: 'x', total: 9, options: { color: 'beige' } }]);
  assert.deepEqual(Object.keys(kept[0]).sort(), ['id', 'options', 'qty', 'variation']);
  assert.equal(JSON.stringify(kept).includes('price'), false);
  assert.equal(JSON.stringify(kept).includes('total'), false);
});

test("16.6 · a cart hand-edited with a price and a script keeps the shop's price and plain words", () => {
  const tampered = [{ id: 105, qty: 1, price: 1, name: '<img src=x onerror=alert(1)>' }];
  const kept = clean(tampered);
  assert.equal(kept[0].price, undefined, 'a price on the device is not a price');
  assert.equal(kept[0].name, undefined, "and a name on the device is not the product's name");
  assert.deepEqual(kept[0], { id: 105, variation: null, qty: 1 }, 'the line is the product and its number');
});

test('16.8 · a device that keeps nothing still has a cart', async () => {
  const kept = globalThis.localStorage;
  globalThis.localStorage = {
    getItem() {
      throw new Error('private window');
    },
    setItem() {
      throw new Error('device full');
    },
  };
  try {
    const { addToCart, cartOf, setLineQty } = await import('../../storefront/src/js/store.js?keeps-nothing');
    addToCart(105);
    addToCart(105);
    assert.equal(cartOf().length, 1, 'the page holds the line itself');
    assert.equal(cartOf()[0].qty, 2, 'and counts the second piece');
    setLineQty(0, 5);
    assert.equal(cartOf()[0].qty, 5, 'a number changes without the device');
  } finally {
    globalThis.localStorage = kept;
  }
});

test('16.12 · a shop that cannot be reached leaves the lines on the page and says so', async () => {
  const { askQuote } = await import('../../storefront/src/js/quote.js');
  const answer = await askQuote({ lines: [{ id: 1, qty: 1 }] }, () => Promise.reject(new Error('offline')));
  assert.equal(answer, null, 'nothing is drawn over the lines that are already there');
});
