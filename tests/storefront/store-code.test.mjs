// SF-019 · the sign-in code's own rules, without a database: what is made, what is stored instead of it, and the one
// message a customer sends back. Contract §3.2 and §3.3; brief §2, §4.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  askLineOf,
  askWordIn,
  codeHashOf,
  codeOf,
  hashOf,
  messageOf,
  openOf,
  sealOf,
  ticketOf,
  tokenOf,
  WORD_LETTERS,
  wordHashOf,
  wordOf,
} from '../../supabase/functions/_shared/store-code.js';

/** A random that answers with the bytes it is given, in order: how a bias or a rejection is made visible. */
const stub = (...rounds) => {
  let at = 0;
  return (count) => {
    const one = Uint8Array.from(rounds[at] || Array.from({ length: count }, (_, i) => i + 1));
    at += 1;
    return one.slice(0, count);
  };
};

test('19.1 · a code is six digits, and the million are equally likely: 1000000 is refused, not wrapped', () => {
  // 0x0F4240 = 1000000, one past the last code: the first answer is refused and the second is the code
  assert.equal(codeOf(stub([0x0f, 0x42, 0x40], [0x00, 0x00, 0x01])), '000001');
  for (let i = 0; i < 50; i += 1) assert.match(codeOf(), /^[0-9]{6}$/);
  // the top of the range is reachable: 999999 is 0x0F423F
  assert.equal(codeOf(stub([0x0f, 0x42, 0x3f])), '999999');
});

test('19.1 · a word is eight letters of the shop alphabet: no I, no O, no 0, no 1', () => {
  for (let i = 0; i < 50; i += 1) {
    const word = wordOf();
    assert.match(word, /^[A-HJ-NP-Z2-9]{8}$/);
    assert.equal(word.length, 8);
  }
  assert.equal(wordOf(stub([0, 1, 2, 3, 4, 5, 6, 7])), [...Array(8).keys()].map((i) => WORD_LETTERS[i]).join(''));
  assert.equal(WORD_LETTERS.length, 32, 'thirty-two letters: a byte picks one without a bias worth naming');
});

test('19.1 · what is stored is never the code: an HMAC of the row and the code', async () => {
  const one = await codeHashOf('store-code', 'row-1', '482913');
  assert.match(one, /^[0-9a-f]{64}$/);
  assert.equal(one, await codeHashOf('store-code', 'row-1', '482913'), 'the same row and code hash the same');
  assert.notEqual(one, await codeHashOf('store-code', 'row-2', '482913'), 'the id is in the hash');
  assert.notEqual(one, await codeHashOf('store-code', 'row-1', '482914'), 'the code is in the hash');
  assert.notEqual(one, await codeHashOf('another', 'row-1', '482913'), 'the secret is in the hash');
  await assert.rejects(() => codeHashOf('', 'row-1', '482913'), /secret/, 'an empty secret hashes nothing');
});

test('19.4 · a word is stored as its hash, and the same word in another case is the same word', async () => {
  const one = await wordHashOf('store-code', 'ABCDEFGH');
  assert.match(one, /^[0-9a-f]{64}$/);
  assert.equal(one, await wordHashOf('store-code', 'abcdefgh'));
  assert.notEqual(one, await wordHashOf('store-code', 'ABCDEFGJ'));
});

test('19.6 · the sealed code opens only on its own row, its own secret, and untouched', async () => {
  const sealed = await sealOf('store-seal', 'row-1', '482913');
  assert.equal(await openOf('store-seal', 'row-1', sealed), '482913');
  assert.equal(await openOf('store-seal', 'row-2', sealed), null, 'the row id is the additional data');
  assert.equal(await openOf('another-seal', 'row-1', sealed), null, 'another secret does not open it');
  const [iv, body] = sealed.split('.');
  const tampered = iv + '.' + body.slice(0, -2) + (body.endsWith('AA') ? 'BB' : 'AA');
  assert.equal(await openOf('store-seal', 'row-1', tampered), null, 'a changed byte does not open');
  assert.equal(await openOf('store-seal', 'row-1', 'nonsense'), null);
  const again = await sealOf('store-seal', 'row-1', '482913');
  assert.notEqual(again, sealed, 'a fresh iv every time, so the same code is not the same bytes');
});

test('19.8 · a ticket and a token are 32 bytes as base64url, and the database keeps their hash', async () => {
  for (let i = 0; i < 20; i += 1) {
    assert.match(ticketOf(), /^[A-Za-z0-9_-]{43}$/);
    assert.match(tokenOf(), /^[A-Za-z0-9_-]{43}$/);
  }
  assert.equal(await hashOf('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.notEqual(await hashOf('a'), await hashOf('b'));
});

test('19.6 · the message carries the code and its ten minutes, in both languages, and the warning', () => {
  const ar = messageOf('ar', '482913');
  const en = messageOf('en', '482913');
  for (const one of [ar, en]) {
    assert.ok(one.includes('482913'), 'the code is in it');
    assert.ok(/10/.test(one), 'the ten minutes are in it');
  }
  assert.ok(ar.includes('محدش من فريقنا هيطلبه منك'));
  assert.ok(en.includes('Nobody on our team will ask you for it'));
  assert.ok(ar !== en);
});

test('19.2 · the ask line is «دخول <الكلمة>» or «login <word>», and nothing else is', () => {
  assert.equal(askLineOf('ABCDEFGH'), 'دخول ABCDEFGH');
  assert.equal(askWordIn('دخول ABCDEFGH'), 'ABCDEFGH');
  assert.equal(askWordIn('  login abcdefgh  '), 'ABCDEFGH');
  assert.equal(askWordIn('دخول ABCDEFGI'), null, 'I is not in the alphabet');
  assert.equal(askWordIn('دخول ABCDEFG'), null, 'seven letters is not a word');
  assert.equal(askWordIn('دخول ABCDEFGHH'), null);
  assert.equal(askWordIn('أهلا دخول ABCDEFGH'), null, 'nothing in front of it');
  assert.equal(askWordIn('دخول ABCDEFGH وبعدين'), null, 'and nothing after it');
  assert.equal(askWordIn(''), null);
  assert.equal(askWordIn(null), null);
});
