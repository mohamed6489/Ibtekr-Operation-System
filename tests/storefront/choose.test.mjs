// SF-011 · the choice rule on the 60 products the old site got wrong (11.4): a value with no variation, a variation
// short of a key, a repeated name, everything sold out, a variation with no price, and the Arabic spellings. On every
// one of them: no button leads to something that does not exist, and no existing variation is out of reach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { choiceOf, pickedOf } from '../../storefront/lib/choose.js';

/** A group of choices: its key and the values the attribute lists (which is not what may be drawn). */
const group = (key, slugs, extra = {}) => ({
  key,
  label: key,
  choose: true,
  show: false,
  values: slugs.map((slug) => ({ slug, label: slug })),
  ...extra,
});

/** A variation: its options, its price, and whether the shop has any. No price = it does not exist. */
const variation = (id, options, price = 100, stock = 'in') => ({ id, options, price, stock, sku: 'S' + id });

/** Every value of every group, in the order the data gave them. */
const allValues = (answer) => answer.options.flatMap((one) => one.values.map((value) => value.slug));

/** The six faults of the old site, as a product each. */
const FAULTS = {
  'a value no variation uses': {
    options: [group('pa_color', ['beige', 'blue', 'soft-green'])],
    variations: [variation(1, { pa_color: 'beige' }), variation(2, { pa_color: 'blue' })],
    gone: ['soft-green'],
  },
  'a variation short of a key': {
    options: [group('pa_color', ['beige', 'blue']), group('pa_size', ['small', 'large'])],
    variations: [variation(1, { pa_color: 'beige' }), variation(2, { pa_color: 'beige', pa_size: 'large' })],
  },
  'a repeated name': {
    options: [group('pa_color', ['beige', 'beige-2'])],
    variations: [variation(1, { pa_color: 'beige' }), variation(2, { pa_color: 'beige-2' })],
  },
  'everything sold out': {
    options: [group('pa_size', ['small', 'large'])],
    variations: [variation(1, { pa_size: 'small' }, 100, 'out'), variation(2, { pa_size: 'large' }, 100, 'out')],
  },
  'a variation with no price': {
    options: [group('pa_size', ['small', 'large'])],
    variations: [variation(1, { pa_size: 'small' }), variation(2, { pa_size: 'large' }, null)],
    gone: ['large'],
  },
  'an Arabic spelling the attribute writes two ways': {
    options: [group('pa_color', ['ابيض', 'اسود'])],
    variations: [variation(1, { pa_color: 'ابيض' }), variation(2, { pa_color: 'اسود' })],
  },
};

/** The same product with more choices and more variations, to run the six faults sixty times over. */
function productOf(fault, round) {
  const base = FAULTS[fault];
  const options = base.options.map((one) => ({
    ...one,
    key: one.key + '_' + round,
    values: one.values.map((value) => ({ ...value, slug: value.slug + '-' + round })),
  }));
  const variations = base.variations.map((one) => ({
    ...one,
    id: one.id + round * 10,
    options: Object.fromEntries(
      Object.entries(one.options)
        .map(([key, value]) => [key + '_' + round, value + '-' + round]),
    ),
  }));
  const gone = (base.gone || []).map((slug) => slug + '-' + round);
  return { options, variations, gone };
}

/** One variation can be reached: its own values, then a value in every other group that still fits it. A variation
 *  short of a key fits any value of it, so which one it is only shows once the other groups are answered. */
function reachable(product, one, of) {
  const picked = { ...one.options };
  for (const each of product.options) {
    if (picked[each.key] != null) continue;
    const groupAnswer = choiceOf(product, picked).options.find((answer) => answer.key === each.key);
    const free = groupAnswer ? groupAnswer.values.find((value) => value.state !== 'out') : null;
    assert.ok(free, `a value stays open in every group — ${of}`);
    picked[each.key] = free.slug;
  }
  const whole = choiceOf(product, picked);
  assert.ok(whole.variation, `a whole choice names a variation — ${of}`);
  assert.deepEqual(whole.missing, [], `nothing is missing — ${of}`);
  assert.notEqual(whole.variation.price, null, `and it has a price — ${of}`);
  for (const [key, value] of Object.entries(whole.variation.options)) {
    if (picked[key] != null) assert.equal(picked[key], value, `the variation it names is the one picked — ${of}`);
  }
}

const NAMES = Object.keys(FAULTS);

test('sixty products of the old faults: every value drawn can be chosen and every variation reached', () => {
  for (let round = 0; round < 10; round += 1) {
    for (const fault of NAMES) {
      const product = productOf(fault, round);
      const of = `${fault} (round ${round})`;
      const answer = choiceOf(product, {});
      // a value with nothing behind it is not drawn at all
      const drawn = allValues(answer).sort();
      const keep = allValues(answer).filter((slug) => !product.gone.includes(slug)).sort();
      assert.deepEqual(drawn, keep, `a value with no variation is not drawn — ${of}`);
      assert.equal(answer.options.length, product.options.length, `every group is answered — ${of}`);
      // nothing is drawn as blocked at the start: a value is free unless the shop has none of it
      const states = answer.options.flatMap((one) => one.values.map((value) => value.state));
      assert.ok(states.every((state) => state === 'free' || state === 'out'), `no value is on before a choice — ${of}`);
      for (const one of product.variations.filter((v) => v.price != null)) reachable(product, one, of);
    }
  }
});

test('a variation that does not exist is never named, and no price of a sibling is borrowed', () => {
  const product = productOf('a variation with no price', 0);
  const answer = choiceOf(product, { pa_size_0: 'large-0' });
  assert.equal(answer.variation, null, 'the one with no price is not the answer');
  assert.deepEqual(answer.missing, [], 'the choice is whole, it is the variation that is not there');
});

test('a value the rest of the choice rules out is out, and says whether the shop is empty or the pair is wrong', () => {
  const product = {
    options: [group('pa_color', ['beige', 'blue']), group('pa_size', ['small', 'large'])],
    variations: [
      variation(1, { pa_color: 'beige', pa_size: 'small' }),
      variation(2, { pa_color: 'beige', pa_size: 'large' }, 100, 'out'),
    ],
  };
  const answer = choiceOf(product, { pa_color: 'beige', pa_size: 'small' });
  const sizes = answer.options.find((one) => one.key === 'pa_size');
  const large = sizes.values.find((one) => one.slug === 'large');
  assert.equal(large.state, 'out');
  assert.equal(large.why, 'stock', 'the pair exists, the shop has none of it');
  const blocked = choiceOf(product, { pa_color: 'blue' }).options.find((one) => one.key === 'pa_size');
  assert.equal(blocked.values.find((one) => one.slug === 'small').why, 'pair', 'no variation has blue with small');
});

test("the product's own first variation is the choice a page starts on", () => {
  const first = variation(7, { pa_color: 'blue', pa_size: 'large' });
  assert.deepEqual(pickedOf(first), { pa_color: 'blue', pa_size: 'large' });
  assert.deepEqual(pickedOf(null), {});
});

test('a group the data does not offer as a choice is not drawn, and nothing is missing for it', () => {
  const product = {
    options: [group('pa_material', ['wood'], { choose: false }), group('pa_size', ['small'])],
    variations: [variation(1, { pa_size: 'small' })],
  };
  const answer = choiceOf(product, { pa_size: 'small' });
  assert.deepEqual(answer.options.map((one) => one.key), ['pa_size']);
  assert.deepEqual(answer.missing, []);
});
