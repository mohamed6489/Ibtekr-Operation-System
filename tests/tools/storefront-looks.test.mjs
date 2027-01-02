// What the shop is looked at with (tests/looks/measure.mjs · tests/e2e/storefront-look.mjs) says no when it should: a
// count is exact, a size in pixels may be a little away, and a question with its size left out is not answered «fine».
import assert from 'node:assert/strict';
import test from 'node:test';

import { tooSmall } from '../e2e/storefront-look.mjs';
import { wrongOn } from '../looks/measure.mjs';

/** What is said of one piece when this is what the browser drew. */
const saidOf = (measures, drawn) =>
  wrongOn({ evaluate: () => [drawn] }, [{ name: 'a piece', pick: '.a', from: 'a rule', ...measures }], 390);

test('a count and a number of columns are exact', async () => {
  for (const measure of ['count', 'columns']) {
    assert.deepEqual(await saidOf({ [measure]: 1 }, [1]), [], measure);
    for (const drawn of [0, 2, 3]) {
      assert.deepEqual(await saidOf({ [measure]: 1, near: 5 }, [drawn]), [
        `a piece: ${measure} is ${drawn}, and it is 1 — a rule`,
      ]);
    }
  }
});

test('a size in pixels may be two away, or as far as its piece says', async () => {
  assert.deepEqual(await saidOf({ height: 44 }, [42]), []);
  assert.equal((await saidOf({ height: 44 }, [41])).length, 1);
  assert.deepEqual(await saidOf({ height: 44, near: 4 }, [40]), []);
});

test('tooSmall without a size is a mistake in the test, not a page with nothing small on it', () => {
  const page = { locator: () => ({ evaluateAll: (_, least) => [`asked with ${least}`] }) };
  assert.deepEqual(tooSmall(page, 'a', 44), ['asked with 44']);
  for (const least of [undefined, null, 0, Number.NaN]) {
    assert.throws(() => tooSmall(page, 'a', least), /needs the least/);
  }
});
