// SF-017 · the door itself (contract §3.2): a signed request comes in, an unsigned one is refused before anything is
// read, and the one line it writes carries three words and never a word from the body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { doorOf, logLineOf, partsOf } from '../../supabase/functions/_shared/store-door.js';

const SECRET = 'a-secret-only-the-worker-and-the-function-have';
const NOW = 1798747200;
const BODY = '{"lang":"ar","lines":[{"id":105,"qty":2}],"person":{"name":"سلمى","phone":"01012345678"}}';

/**
 * A request as the Worker sends it. `parts` are the headers it carries; `signed` is what the signature was made over,
 * so a case can change the header after signing or sign something else than it sends.
 */
async function requestOf(parts = {}, signed = {}, body = BODY) {
  const base = { action: 'quote', time: NOW, id: 'req-1', ip: 'dev-1', session: 'sess-1' };
  const sent = { ...base, ...parts };
  const sign = await globalThis.IBStoreSign.signOf(SECRET, { ...base, ...signed, body });
  const headers = new Map(Object.entries({
    'x-store-action': sent.action,
    'x-store-time': String(sent.time),
    'x-store-id': sent.id,
    'x-store-ip': sent.ip,
    'x-store-session': sent.session,
    'x-store-sign': sent.sign || sign,
  }));
  return { headers: { get: (name) => headers.get(name) ?? null } };
}

test('17.3 · a signed request comes in and the door says which action it is', async () => {
  const answer = await doorOf(await requestOf(), { secret: SECRET, now: NOW, body: BODY, action: 'quote' });
  assert.equal(answer.ok, true);
  assert.equal(answer.action, 'quote');
  assert.equal(answer.session, 'sess-1');
});

test('17.3 · nine wrong signatures are refused before anything is read, none of them calls the database', async () => {
  const one = await requestOf();
  const cases = [
    ['a changed byte', await requestOf({ sign: 'deadbeef' })],
    ['an old time', await requestOf({ time: NOW - 121 })],
    ['a time ahead', await requestOf({ time: NOW + 121 })],
    ['another action', await requestOf({}, { action: 'place' })],
    ['another address', await requestOf({ ip: 'dev-2' })],
    ['another session', await requestOf({ session: 'sess-2' })],
    ['a missing header', { headers: { get: (name) => (name === 'x-store-sign' ? null : one.headers.get(name)) } }],
    ['an empty request', { headers: { get: () => null } }],
    ['a body that changed after signing', await requestOf({}, {}, BODY + ' ')],
  ];
  for (const [why, request] of cases) {
    let read = false;
    const answer = await doorOf(request, {
      secret: SECRET,
      now: NOW,
      body: BODY,
      action: 'quote',
      db: {
        rpc: () => {
          read = true;
        },
      },
    });
    assert.equal(answer.ok, false, why);
    assert.equal(answer.status, 401, why);
    assert.equal(answer.error, 'signature', why);
    assert.equal(read, false, why + ': the database was reached');
  }
  const noSecret = await doorOf(one, { secret: '', now: NOW, body: BODY, action: 'quote' });
  assert.equal(noSecret.why, 'secret', 'an empty secret opens nothing');
});

test('17.3 · a signature for one action does not open another', async () => {
  const answer = await doorOf(await requestOf(), { secret: SECRET, now: NOW, body: BODY, action: 'place' });
  assert.equal(answer.ok, false);
  assert.equal(answer.status, 404);
  assert.equal(answer.error, 'not_found');
});

test('17.10 · the one line a failure writes is three words, and no word of the body is in it', async () => {
  const said = [];
  const request = await requestOf({ action: 'place' }, { action: 'place' });
  await doorOf(request, { secret: SECRET, now: NOW, body: BODY, action: 'quote', log: (line) => said.push(line) });
  assert.equal(said.length, 1, 'one line, not two');
  assert.equal(said[0], 'place · not_found · req-1');
  for (const secret of ['سلمى', '01012345678', 'lines', 'qty']) {
    assert.equal(said[0].includes(secret), false, 'the line carries nothing of the body');
  }
  const parts = partsOf(request);
  assert.deepEqual(Object.keys(parts).sort(), ['action', 'device', 'id', 'ip', 'session', 'sign', 'time']);
  assert.equal(logLineOf(parts, 'signature'), 'place · signature · req-1');
});
