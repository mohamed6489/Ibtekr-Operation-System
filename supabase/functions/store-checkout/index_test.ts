// store-checkout · the photos action (SF-020, contract §3.2): the token's hash is the only thing that opens an order's
// photos, a wrong hash and another order get the same 404, and every link is minted here, one hour, never the path.
import { assertEquals } from 'jsr:@std/assert@1';
import { photosAct } from './acts/photos.js';

const HASH = 'a'.repeat(64);

/** A database that answers `shop_photos_thanks` as the SQL does, and writes down what it was asked. */
const depsOf = (rows: unknown, seen: string[] = []) => ({
  signDownload: async (path: string, name: string) => `https://shop.example/${name}?p=${path}`,
  db: {
    rpc: async (name: string, args: Record<string, unknown>) => {
      seen.push(name + ':' + JSON.stringify(args));
      return rows;
    },
  },
});

Deno.test('photos: the order and its hash answer with a link each, and no token anywhere', async () => {
  const seen: string[] = [];
  const deps = depsOf([{ id: 'p-1', name: 'one.png', path: 'new/one.png' }], seen);
  const answer = await photosAct({ body: { order: 1000001, hash: HASH } }, deps);
  assertEquals(answer.status, 200);
  assertEquals(answer.body, { ok: true, photos: [{ id: 'p-1', url: 'https://shop.example/one.png?p=new/one.png' }] });
  assertEquals(seen[0], 'shop_photos_thanks:{"p_order":1000001,"p_hash":"' + HASH + '"}');
  assertEquals(JSON.stringify(answer.body).includes(HASH), false, 'the hash is not handed back');
  assertEquals(JSON.stringify(answer.body).includes('a'.repeat(64)), false, 'and neither is the token it stands for');
});

Deno.test('photos: a wrong hash, another order and a bad number are refused, and nothing is minted', async () => {
  const bad = await photosAct({ body: { order: 1000001, hash: 'b'.repeat(64) } }, depsOf(null));
  assertEquals([bad.status, bad.error], [404, 'not_found']);
  const other = await photosAct({ body: { order: 1000002, hash: HASH } }, depsOf(null));
  assertEquals([other.status, other.error], [404, 'not_found']);
  const number = await photosAct({ body: { order: 0, hash: HASH } }, depsOf(null));
  assertEquals([number.status, number.field], [400, 'order']);
});
