// SF-017 · the numbers of contract §3.3, checked against the table the contract writes, and the order they are asked
// in: the device, then `human`, then the site, then the thing. Whatever stops at one degree is not counted at the next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedOf, degreeOf, LIMITS } from '../../supabase/functions/_shared/store-limits.js';

/** The contract's table, written once here as the numbers a person reads: action · degree · most · minutes. */
const CONTRACT = [
  ['quote', 'device', 600, 10],
  ['place', 'device', 3, 60],
  ['place', 'human', 200, 60],
  ['place', 'site', 600, 60],
  ['place', 'thing', 8, 1440],
  ['code_send', 'device', 0, 60],
  ['code_send', 'human', 200, 60],
  ['code_send', 'site', 60, 60],
  ['code_send', 'thing', 1, 1],
  ['code_send', 'day', 5, 1440],
  ['code_check', 'device', 60, 60],
  ['code_check', 'human', 200, 60],
  ['code_check', 'site', 300, 60],
  ['code_check', 'ticket', 5, 1440],
  ['code_check', 'thing', 10, 1440],
  ['track', 'device', 5, 60],
  ['track', 'human', 60, 60],
  ['track', 'site', 2000, 60],
  ['track', 'thing', 10, 60],
  ['track', 'day', 10, 1440],
  ['quiet', 'device', 300, 10],
  ['photo_start', 'device', 5, 60],
  ['photo_start', 'human', 40, 60],
  ['photo_start', 'site', 300, 60],
  ['form', 'device', 1, 60],
  ['form', 'human', 10, 60],
  ['form', 'site', 200, 60],
  ['coupon_unknown', 'device', 20, 60],
  ['coupon_unknown', 'site', 2000, 60],
];

test("17.7 · every number in the code is the contract's, and nothing is there the contract does not say", () => {
  const written = CONTRACT.map(([what, degree, most, minutes]) => {
    const one = degreeOf(what, degree);
    return one ? [what, degree, one.most, one.minutes] : [what, degree, null, null];
  });
  assert.deepEqual(written, CONTRACT, 'each row of the contract is in the code with the same numbers');
  const inCode = [];
  for (const [what, degrees] of Object.entries(LIMITS)) {
    for (const [degree, one] of Object.entries(degrees)) inCode.push([what, degree, one.most, one.minutes]);
  }
  assert.deepEqual(
    inCode.sort(),
    CONTRACT.map((one) => [...one]).sort(),
    'and the code carries no row the contract does not',
  );
});

test('17.7 · a degree that asks for a human answers `human` when its own number is passed', async () => {
  const asked = [];
  const take = async (what, tag) => {
    asked.push(what + ':' + tag);
    return tag !== 's1';
  };
  const answer = await allowedOf('place', { device: 'd1', site: 's1' }, take);
  assert.equal(answer.why, 'human');
  assert.deepEqual(asked, ['place:d1', 'place:s1'], 'the device was counted, then the site');
  const inside = await allowedOf('place', { device: 'd1', site: 's1' }, async () => true);
  assert.equal(inside.ok, true, 'inside its number the site degree asks for nothing');
});

test('17.7 · the first degree that says no stops the request, with its wait and its word', async () => {
  const take = async (what, tag) => tag !== 'site-1';
  const answer = await allowedOf('code_send', { device: 'd1', human: 'h1', site: 'site-1' }, take);
  assert.equal(answer.ok, false);
  assert.equal(answer.why, 'too_many');
  assert.equal(answer.say, 'ask_us', 'the site degree of a sent code says ask us, it does not refuse');
  assert.equal(answer.wait, 3600);
});

test('17.7 · a limit of zero asks for a human rather than a refusal', async () => {
  const take = async () => false;
  const answer = await allowedOf('code_send', { device: 'd1' }, take);
  assert.equal(answer.why, 'human', 'sending a code needs a human from the first one');
});

test('17.7 · everything inside its number goes on, and a degree with no tag is skipped', async () => {
  const asked = [];
  const take = async (what, tag) => {
    asked.push(tag);
    return true;
  };
  assert.equal((await allowedOf('quote', { device: 'd1' }, take)).ok, true);
  assert.deepEqual(asked, ['d1']);
  assert.equal(
    (await allowedOf('photo_start', { device: 'd1' }, take)).ok,
    true,
    'no human tag is fine where the degree does not ask for one',
  );
});
