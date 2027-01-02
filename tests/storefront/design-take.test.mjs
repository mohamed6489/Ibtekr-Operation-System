// SF-037 · `design_take`: the page comes back from the design with a number that works once, and the shop's server asks the
// design function for the lines. Nothing here reaches the network: the call is the test's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designTakeAct } from '../../supabase/functions/store-checkout/acts/design_take.js';

const LINE = { design: 'd-1', product: 9001, variation: 555, price: 250, cart: 'd-1.sig' };

/** The act with a `call` that answers what the test wants, and writes down what it was asked. */
function depsOf(answer = { status: 200, body: { ok: true, lines: [LINE] } }) {
  const calls = [];
  return {
    calls,
    call: async (fn, action, body) => {
      calls.push({ fn, action, body });
      return answer;
    },
  };
}

test('SF-037 · the number goes to the design function as it came, and its lines come back', async () => {
  const deps = depsOf();
  const answer = await designTakeAct({ body: { token: 'tok-1' } }, deps);
  assert.deepEqual(answer, { status: 200, body: { ok: true, lines: [LINE] } });
  assert.deepEqual(
    deps.calls,
    [{ fn: 'design', action: 'cart_take', body: { token: 'tok-1', site: 'new' } }],
    'one call, to the design function, with the site named so the design knows where to send the customer back',
  );
});

test("SF-037 · a number the design does not know is the design's own 404, and no lines are invented", async () => {
  const answer = await designTakeAct({ body: { token: 'spent' } }, depsOf({ status: 404, body: { error: 'link' } }));
  assert.deepEqual(answer, { status: 404, error: 'link' });
});

test('SF-037 · a design function that does not answer is the shop failing, not the customer', async () => {
  assert.deepEqual(await designTakeAct({ body: { token: 't' } }, depsOf(null)), { status: 502, error: 'failed' });
  assert.deepEqual(await designTakeAct({ body: { token: 't' } }, depsOf({ status: 500, body: null })), {
    status: 502,
    error: 'failed',
  });
  assert.deepEqual(
    await designTakeAct({ body: { token: 't' } }, depsOf({ status: 200, body: { ok: false, error: 'x' } })),
    { status: 502, error: 'failed' },
  );
});

test("SF-037 · no number at all is the page's mistake, and it never reaches the design function", async () => {
  const deps = depsOf();
  assert.deepEqual(await designTakeAct({ body: {} }, deps), { status: 400, error: 'bad_request', field: 'token' });
  assert.deepEqual(await designTakeAct({ body: { token: 5 } }, deps), {
    status: 400,
    error: 'bad_request',
    field: 'token',
  });
  assert.deepEqual(deps.calls, [], 'nothing was asked');
});

test("SF-037 · the lines are only ever the design's own list, never something else the answer carried", async () => {
  const answer = await designTakeAct(
    { body: { token: 't' } },
    depsOf({ status: 200, body: { ok: true, lines: 'nope' } }),
  );
  assert.deepEqual(answer, { status: 200, body: { ok: true, lines: [] } });
});
