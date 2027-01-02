// store-account's own door (SF-019; contract §3.2 and §11): the real index.ts, with a database that answers the six
// calls the acts make. This covers the wiring the Node tests cannot see — the signed request, the secrets, the counter
// adapters, and the `x-store-session` header the Worker builds its cookie from.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { depsOf, handler, headersOf } from './index.ts';
import { photosAct } from './acts/photos.js';
import type { Db } from './index.ts';

const SECRET = 'd'.repeat(40);
const CODE = 'c'.repeat(32);
const SEAL = 's'.repeat(32);
const PHONE = 'tag-secret-of-the-shop';
const NOW_MS = 1_800_000_000_000;
const NOW_S = Math.floor(NOW_MS / 1000);

type Call = { name: string; args: Record<string, unknown> };

/**
 * The database the acts see: each call written down, and an unknown one is an error rather than a quiet null. The two
 * counters come wrapped as the client's own `{ data, error }`, because index.ts's adapters read `data` — a bare value
 * there would pass a test the real function fails. The acts read the other calls' answers directly.
 */
function fakeDb(answers: Record<string, unknown> = {}): { db: Db; calls: Call[] } {
  const calls: Call[] = [];
  const wrapped = (value: unknown) => ({ data: value, error: null });
  const rpc = async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    if (name === 'shop_rate_take') return wrapped(name in answers ? answers[name] : true);
    if (name === 'shop_rate_look') return wrapped(name in answers ? answers[name] : 0);
    if (name in answers) return answers[name];
    if (name === 'shop_live') return true;
    if (name === 'shop_code_number') return { id: 'wa1', status: 'connected' };
    if (name === 'shop_code_new') return 'made';
    if (name === 'shop_session_new') return 'sess-1';
    throw new Error('unexpected rpc ' + name);
  };
  return { db: { rpc } as unknown as Db, calls };
}

/** A request as the Worker sends it: the six headers, and a signature over the body. */
async function signed(action: string, body: unknown, session = '', at = NOW_S): Promise<Request> {
  const text = JSON.stringify(body);
  const parts = { time: at, id: 'req-' + action, action, ip: '203.0.113.9', session, body: text };
  const sign = await globalThis.IBStoreSign.signOf(SECRET, parts);
  return new Request('http://shop.test/', {
    method: 'POST',
    headers: {
      'x-store-action': action,
      'x-store-time': String(at),
      'x-store-id': parts.id,
      'x-store-ip': parts.ip,
      'x-store-session': session,
      'x-store-sign': sign,
      'content-type': 'application/json',
    },
    body: text,
  });
}

const depsWith = (answers: Record<string, unknown> = {}) => {
  const fake = fakeDb(answers);
  return {
    ...fake,
    deps: depsOf(
      {
        STORE_DOOR_SECRET: SECRET,
        STORE_CODE_SECRET: CODE,
        STORE_SEAL_SECRET: SEAL,
        STORE_PHONE_SECRET: PHONE,
      },
      fake.db,
      NOW_MS,
    ),
  };
};

Deno.test('every secret and function an act reads is in deps: a missing one fails here, not mid-request', () => {
  const { deps } = depsWith();
  for (const key of ['secret', 'code', 'seal', 'phone']) {
    assert(String((deps as Record<string, unknown>)[key] || '').length > 0, 'deps is missing ' + key);
  }
  // the acts call these, and a deps without one throws at the worst moment — the shop's own builder must carry them
  for (const key of ['take', 'look', 'log']) {
    assert(typeof (deps as Record<string, unknown>)[key] === 'function', 'deps is missing ' + key);
  }
  assert((deps as Record<string, unknown>).db, 'deps is missing db');
});

Deno.test('19.8 · a request with no signature never reaches an act, and carries no session header', async () => {
  const { deps, calls } = depsWith();
  const answer = await handler(
    new Request('http://shop.test/', { method: 'POST', body: '{"phone":"01000000000"}' }),
    deps,
  );
  assertEquals(answer.status, 401);
  const body = await answer.json();
  assertEquals(body.ok, false);
  assertEquals(body.error, 'signature');
  assertEquals(answer.headers.get('x-store-session'), null);
  assertEquals(calls.length, 0, 'nothing was asked of the database');
});

Deno.test('19.1 · code_send through the real door: 200, the five keys, and no session header', async () => {
  const { deps, calls } = depsWith();
  const answer = await handler(await signed('code_send', { phone: '01000000000', lang: 'ar' }), deps);
  assertEquals(answer.status, 200);
  assertEquals(answer.headers.get('content-type'), 'application/json; charset=utf-8');
  assertEquals(answer.headers.get('x-store-session'), null);
  const body = await answer.json();
  assertEquals(Object.keys(body).sort(), ['id', 'ok', 'say', 'ticket', 'wait', 'word']);
  assertEquals(body.ok, true);
  const made = calls.find((one) => one.name === 'shop_code_new');
  assert(made, 'a row was made');
  const payload = made.args.p as Record<string, unknown>;
  assertEquals(payload.phone, '01000000000');
  assertEquals(payload.lang, 'ar');
  assert(/^[0-9a-f]{64}$/.test(String(payload.code_hash)));
});

Deno.test('19.8 · a right code answers with the session in x-store-session, and the row keeps its hash', async () => {
  const row = { id: '11111111-1111-1111-1111-111111111111', phone: '01000000000', phone_tag: 'tag' };
  const { deps, calls } = depsWith({
    shop_code_row: row,
    shop_code_take: { ok: true, phone: row.phone, phone_tag: 'tag' },
  });
  const answer = await handler(await signed('code_check', { ticket: 'T'.repeat(43), code: '123456' }), deps);
  assertEquals(answer.status, 200);
  const token = answer.headers.get('x-store-session') || '';
  assert(/^[A-Za-z0-9_-]{43}$/.test(token), 'the session is the token, 43 letters');
  const body = await answer.json();
  assertEquals(body.me.phone, '01000000000');
  const made = calls.find((one) => one.name === 'shop_session_new');
  assert(made, 'a session was made');
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))))
    .map((one) => one.toString(16).padStart(2, '0')).join('');
  const kept = (made.args.p as Record<string, unknown>).token_hash;
  assertEquals(kept, digest, 'the database keeps the hash, never the token');
  assertEquals(JSON.stringify(body).includes(token), false, 'the token is in no body');
});

Deno.test('19.8 · logout ends the session and tells the Worker to clear the cookie with a dash', async () => {
  const { deps, calls } = depsWith({ shop_session_end: true });
  const answer = await handler(await signed('logout', {}, 'S'.repeat(43)), deps);
  assertEquals(answer.status, 200);
  assertEquals(answer.headers.get('x-store-session'), '-');
  assert(calls.some((one) => one.name === 'shop_session_end'), 'the session was ended on the server');
});

Deno.test("19.4 · the counters go through the database with the contract's four arguments", async () => {
  const { deps, calls } = depsWith();
  await handler(await signed('code_send', { phone: '01000000000' }), deps);
  const take = calls.find((one) => one.name === 'shop_rate_take');
  assert(take, 'the limits took their count');
  for (const key of ['p_what', 'p_tag', 'p_most', 'p_minutes']) {
    assert(key in take.args, 'shop_rate_take missing ' + key);
  }
  assertEquals(take.args.p_what, 'code_send');
  assertEquals(deps.now, NOW_S, "the clock is the function's, in seconds");
  assertEquals(headersOf(null)['x-store-session'], undefined);
  assertEquals(headersOf('abc')['x-store-session'], 'abc');
});

Deno.test('photos: an order of this session answers with a link each; no session, or not his, is 404', async () => {
  const seen: string[] = [];
  const deps = (rows: unknown) => ({
    signDownload: async (path: string, name: string) => `https://shop.example/${name}?p=${path}`,
    db: {
      rpc: async (name: string, args: Record<string, unknown>) => {
        seen.push(name + ':' + JSON.stringify(args));
        return rows;
      },
    },
  });
  const mine = await photosAct(
    { session: 'S'.repeat(43), body: { number: 'IB-1096002' } },
    deps([{ id: 'p-1', name: 'one.png', path: 'new/one.png' }]),
  );
  assertEquals(mine.status, 200);
  assertEquals(mine.body.photos.length, 1);
  assertEquals(seen[0].startsWith('shop_photos_mine:'), true, 'the session is the guard');
  assertEquals(JSON.stringify(mine.body).includes('S'.repeat(43)), false, 'the session never comes back');
  const none = await photosAct({ session: '', body: { number: '1096002' } }, deps(null));
  assertEquals([none.status, none.error], [404, 'not_found']);
  const other = await photosAct({ session: 'S'.repeat(43), body: { number: '1096003' } }, deps(null));
  assertEquals([other.status, other.error], [404, 'not_found']);
  const bad = await photosAct({ session: 'S'.repeat(43), body: { number: 'abc' } }, deps(null));
  assertEquals([bad.status, bad.field], [400, 'number']);
});
