// SF-017 · the signature the Worker writes and the function checks (contract §3.2): nine ways to get it wrong, and the
// one way to get it right. Nothing here touches the network or the database.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../storefront/lib/store-sign.js';

const { lineOf, signOf, checkOf, PREFIX } = globalThis.IBStoreSign;
const SECRET = 'a-secret-only-the-worker-and-the-function-have';
const NOW = 1798747200;
// `device` is in the line since SF-020b: a value that decides who may claim a customer's photo must not be a header the
// signature never covered. The Worker's copy of this file had stayed on the older seven-part line, so this test never saw it.
const ask = {
  time: NOW,
  id: '8f14e45f-ceea-467a-9c05-1b1b0e1d0f11',
  action: 'quote',
  ip: '41.33.7.9',
  session: 'session-one',
  device: 'dev-1',
  body: '{"lang":"ar","lines":[]}',
};

/** The good signature of one request, so each case can break exactly one thing. */
const good = async (parts = ask) => ({ ...parts, sign: await signOf(SECRET, parts) });

test('17.3 · the signature covers the action, the address, the session and the body', async () => {
  const line = await lineOf(ask);
  assert.equal(
    line.split('\n').length,
    8,
    'eight parts: the prefix, the clock, the number, the action, the address, the session, the device and the body',
  );
  assert.equal(line.split('\n')[0], PREFIX);
  const one = await good();
  assert.deepEqual(await checkOf(one, SECRET, NOW), { ok: true, why: null }, 'the good one passes');
});

test('17.3 · ten wrong signatures, each with the reason it fails', async () => {
  const one = await good();
  const flipped = (one.sign[0] === 'a' ? 'b' : 'a') + one.sign.slice(1);
  const cases = [
    ['a changed byte', { ...one, sign: flipped }, SECRET, NOW, 'signature'],
    ['an old time', { ...one, time: NOW - 121 }, SECRET, NOW, 'time'],
    ['a time ahead', { ...one, time: NOW + 121 }, SECRET, NOW, 'time'],
    ['another action', { ...one, action: 'place' }, SECRET, NOW, 'signature'],
    ['another address', { ...one, ip: 'dev-2' }, SECRET, NOW, 'signature'],
    ['another session', { ...one, session: 'session-two' }, SECRET, NOW, 'signature'],
    ['another device', { ...one, device: 'dev-2' }, SECRET, NOW, 'signature'],
    ['an empty secret', one, '', NOW, 'secret'],
    ['a missing header', { ...one, sign: '' }, SECRET, NOW, 'missing'],
    ['a changed body', { ...one, body: '{"lang":"ar","lines":[{"id":105,"qty":9}]}' }, SECRET, NOW, 'signature'],
  ];
  for (const [why, parts, secret, now, want] of cases) {
    assert.deepEqual(await checkOf(parts, secret, now), { ok: false, why: want }, why);
  }
});

test('17.3 · a time inside the window passes and one at its edge does not', async () => {
  const early = await good({ ...ask, time: NOW - 120 });
  assert.equal((await checkOf(early, SECRET, NOW)).ok, true, 'two minutes early is inside');
  const late = await good({ ...ask, time: NOW - 121 });
  assert.equal((await checkOf(late, SECRET, NOW)).ok, false, 'one second past is not');
});
