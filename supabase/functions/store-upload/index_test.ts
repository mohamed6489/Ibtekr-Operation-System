// store-upload's own door (SF-020; contract §3.2, §3.3, §11): the real index.ts, with a database and a storage that
// answer the calls the acts make. This is the part the Node tests cannot see — the signed request, the counters, the
// signed upload link, and the bytes the server reads for itself before it keeps a photo.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { depsOf, handler } from './index.ts';
import { tagOf } from './acts/photo-start.js';
import type { Db } from './index.ts';

const SECRET = 'd'.repeat(40);
const NOW_MS = 1_800_000_000_000;
const NOW_S = Math.floor(NOW_MS / 1000);

type Call = { name: string; args: Record<string, unknown> };

/** A real 1×1 PNG: the bytes the server sniffs, not a name that says so. */
const PNG = new Uint8Array([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
  0x00,
  0x00,
  0x00,
  0x0d,
  0x49,
  0x48,
  0x44,
  0x52,
  0x00,
  0x00,
  0x00,
  0x01,
  0x00,
  0x00,
  0x00,
  0x01,
  0x08,
  0x06,
  0x00,
  0x00,
  0x00,
  0x1f,
  0x15,
  0xc4,
  0x89,
  0x00,
  0x00,
  0x00,
  0x0a,
  0x49,
  0x44,
  0x41,
  0x54,
  0x78,
  0x9c,
  0x63,
  0x00,
  0x01,
  0x00,
  0x00,
  0x05,
  0x00,
  0x01,
  0x0d,
  0x0a,
  0x2d,
  0xb4,
  0x00,
  0x00,
  0x00,
  0x00,
  0x49,
  0x45,
  0x4e,
  0x44,
  0xae,
  0x42,
  0x60,
  0x82,
]);

/**
 * The database and the storage the acts see: each call written down, and an unknown one is an error rather than a quiet
 * null. The two counters come wrapped as the client's own `{ data }`, because index.ts's adapters read `data`.
 */
function fakeDb(answers: Record<string, unknown> = {}, file: Uint8Array | null = null) {
  const calls: Call[] = [];
  const wrapped = (value: unknown) => ({ data: value, error: null });
  const rpc = async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    if (name === 'shop_rate_take') return wrapped(name in answers ? answers[name] : true);
    if (name === 'shop_rate_look') return wrapped(name in answers ? answers[name] : 0);
    if (name in answers) return answers[name];
    throw new Error('unexpected rpc ' + name);
  };
  const storage = {
    from: () => ({
      createSignedUploadUrl: async (path: string) => ({
        data: { signedUrl: 'https://storage.test/' + path },
        error: null,
      }),
      download:
        async () => (file
          ? { data: { arrayBuffer: async () => file.buffer }, error: null }
          : { data: null, error: { message: 'not found' } }),
      remove: async (paths: string[]) => {
        calls.push({ name: 'storage.remove', args: { paths } });
        return { error: null };
      },
    }),
  };
  return { db: { rpc, storage } as unknown as Db, calls };
}

/** A request as the Worker sends it: the six headers, and a signature over the body. */
async function signed(action: string, body: unknown, at = NOW_S): Promise<Request> {
  const text = JSON.stringify(body);
  const parts = { time: at, id: 'req-' + action, action, ip: '203.0.113.9', session: '', body: text };
  const sign = await globalThis.IBStoreSign.signOf(SECRET, parts);
  return new Request('http://shop.test/', {
    method: 'POST',
    headers: {
      'x-store-action': action,
      'x-store-time': String(at),
      'x-store-id': parts.id,
      'x-store-ip': parts.ip,
      'x-store-session': '',
      'x-store-sign': sign,
      'content-type': 'application/json',
    },
    body: text,
  });
}

const depsWith = (answers: Record<string, unknown> = {}, file: Uint8Array | null = null) => {
  const fake = fakeDb(answers, file);
  return { calls: fake.calls, deps: depsOf({ STORE_DOOR_SECRET: SECRET }, fake.db, NOW_MS) };
};

const TOKEN = 'T'.repeat(43);
const UPLOAD = '11111111-1111-1111-1111-111111111111';

Deno.test('photo_start: a real product and field get one link, and the token is only in the answer', async () => {
  const { deps, calls } = depsWith({ shop_photo_field_ok: true, shop_upload_new: { id: 'u-1', path: 'new/abc.jpg' } });
  const answer = await handler(
    await signed('photo_start', { product: 105, field: 'photo', type: 'image/jpeg', bytes: 1000 }),
    deps,
  );
  const body = await answer.json();
  assertEquals(answer.status, 200);
  assertEquals(body.ok, true);
  assertEquals(body.url, 'https://storage.test/new/abc.jpg');
  assert(/^[A-Za-z0-9_-]{43}$/.test(body.token), 'the token is forty-three letters');
  const made = calls.find((one) => one.name === 'shop_upload_new');
  assert(made, 'the row was made');
  const sent = made.args.p as Record<string, unknown>;
  assertEquals(sent.token_hash === body.token, false, 'the row keeps the hash, never the token');
  assert(/^[0-9a-f]{64}$/.test(String(sent.token_hash)), 'the hash is sixty-four hex letters');
  assertEquals(sent.ext, 'jpg');
});

Deno.test('photo_start: a type that is not a picture, a size over the bucket, and no such field', async () => {
  const bad = depsWith({});
  const type = await handler(
    await signed('photo_start', { product: 105, field: 'photo', type: 'image/svg+xml', bytes: 1000 }),
    bad.deps,
  );
  assertEquals(type.status, 415);
  const big = await handler(
    await signed('photo_start', { product: 105, field: 'photo', type: 'image/png', bytes: 15728641 }),
    bad.deps,
  );
  assertEquals(big.status, 413);
  const none = depsWith({ shop_photo_field_ok: false });
  const noField = await handler(
    await signed('photo_start', { product: 105, field: 'photo', type: 'image/png', bytes: 1000 }),
    none.deps,
  );
  assertEquals(noField.status, 400);
  assertEquals((await noField.json()).field, 'field');
});

Deno.test('photo_done: the server reads the bytes — a real PNG is kept, anything else refused', async () => {
  const good = depsWith({
    shop_upload_row: { id: 'u-1', path: 'new/a.png', mime: 'image/png', bytes: PNG.length },
    shop_photo_taken: { id: 'u-1', w: 1, h: 1 },
  }, PNG);
  const kept = await handler(await signed('photo_done', { id: UPLOAD, token: TOKEN }), good.deps);
  assertEquals(kept.status, 200);
  const said = await kept.json();
  assertEquals([said.ok, said.error], [true, undefined], 'the photo is kept');
  assert(!good.calls.some((one) => one.name === 'storage.remove'), 'a real picture is kept');

  const text = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const bad = depsWith({
    shop_upload_row: { id: 'u-2', path: 'new/b.jpg', mime: 'image/jpeg', bytes: text.length },
    shop_photo_taken: null,
  }, text);
  const refused = await handler(await signed('photo_done', { id: UPLOAD, token: TOKEN }), bad.deps);
  assertEquals(refused.status, 422);
  assertEquals(await refused.json().then((one) => one.error), 'photo');
  assert(bad.calls.some((one) => one.name === 'storage.remove'), 'a file that is not a picture is removed');
});

Deno.test('photo_drop: a photo with no order goes, a token that is not a token is a bad request', async () => {
  const yes = depsWith({ shop_upload_drop: true });
  assertEquals((await handler(await signed('photo_drop', { token: TOKEN }), yes.deps)).status, 200);
  const no = depsWith({ shop_upload_drop: false });
  assertEquals((await handler(await signed('photo_drop', { token: TOKEN }), no.deps)).status, 404);
  const bad = depsWith({});
  assertEquals((await handler(await signed('photo_drop', { token: 'short' }), bad.deps)).status, 400);
});

Deno.test('photo_start: the claim tag is the browser id, so neither a new address nor a sign-in changes it', async () => {
  const same = await tagOf({ device: 'D'.repeat(43), session: '', ip: '41.1.1.1' });
  const moved = await tagOf({ device: 'D'.repeat(43), session: '', ip: '156.2.2.2' });
  assertEquals(same, moved, 'the same browser is the same tag on a new address');
  const signed = await tagOf({ device: 'D'.repeat(43), session: 'S'.repeat(43), ip: '41.1.1.1' });
  assertEquals(signed, same, 'signing in does not change the tag a photo was uploaded under');
  assertEquals(same.startsWith('device:'), true);
  const bare = await tagOf({ device: '', session: '', ip: '41.1.1.1' });
  assertEquals(bare, 'device:41.1.1.1', 'only a request with no cookie at all falls back to the address');
});
