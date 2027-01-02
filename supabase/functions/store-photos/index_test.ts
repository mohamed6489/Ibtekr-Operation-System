// store-photos — SF-020 · the door's four answers: a member with `orders.view` gets one-hour download links, without it
// the same 404 a missing order gets, a maker gets their own line's photos only, and nobody at all gets a 401.
import { assertEquals } from 'jsr:@std/assert@1';
import { handle } from './handle.js';

const HOUR = 3600;

/** The deps the act reads, with the reads written down: what was asked, and what came back. */
function depsWith(photos: unknown[], asked: string[] = []) {
  return {
    now: 1,
    callerOf: async (request: Request) => {
      const portal = request.headers.get('x-portal-token');
      if (portal === 'good') return { kind: 'maker', vendor: 'v-1' };
      if (portal) return null;
      return request.headers.get('authorization') ? { kind: 'member', token: 'jwt-1' } : null;
    },
    photosForMember: async (order: number, token: string) => {
      asked.push(`member:${order}:${token}`);
      return photos;
    },
    photosForVendor: async (order: number, vendor: string) => {
      asked.push(`vendor:${order}:${vendor}`);
      return photos;
    },
    signDownload: async (path: string, name: string) => {
      asked.push(`sign:${path}:${name}:${HOUR}`);
      return `https://shop.test/${path}?download=${encodeURIComponent(name)}`;
    },
    log: () => {},
  };
}

/** One request as the dashboard or the portal sends it. */
function requestOf(body: unknown, headers: Record<string, string> = { authorization: 'Bearer jwt-1' }) {
  return new Request('https://fn.test/', { method: 'POST', headers, body: JSON.stringify(body) });
}

Deno.test('order_photos: a member with orders.view gets the photos, each with a one-hour download link', async () => {
  const asked: string[] = [];
  const deps = depsWith([{ id: 'p-1', name: 'photo', path: 'new/aa.jpg' }], asked);
  const answer = await handle(requestOf({ action: 'order_photos', order: 990900 }), deps);
  assertEquals(answer.status, 200);
  assertEquals(answer.body, {
    ok: true,
    photos: [{ id: 'p-1', line: null, name: 'photo', url: 'https://shop.test/new/aa.jpg?download=photo' }],
  });
  assertEquals(asked, ['member:990900:jwt-1', 'sign:new/aa.jpg:photo:3600']);
});

Deno.test('order_photos: without orders.view the 404 a missing order gets, never an empty list', async () => {
  const deps = depsWith([]);
  const answer = await handle(requestOf({ action: 'order_photos', order: 990900 }), deps);
  assertEquals([answer.status, answer.body], [404, { ok: false, error: 'order' }]);
});

Deno.test('order_photos: a maker reads their own line through the portal token, and the read is theirs', async () => {
  const asked: string[] = [];
  const deps = depsWith([{ id: 'p-2', name: 'photo', path: 'new/bb.jpg' }], asked);
  const answer = await handle(requestOf({ action: 'order_photos', order: 7 }, { 'x-portal-token': 'good' }), deps);
  assertEquals(answer.status, 200);
  assertEquals(asked[0], 'vendor:7:v-1');
});

Deno.test(
  'order_photos: no caller, a bad token, a bad order and an unknown action are each their own answer',
  async () => {
    const deps = depsWith([]);
    assertEquals((await handle(requestOf({ action: 'order_photos', order: 7 }, {}), deps)).status, 401);
    assertEquals(
      (await handle(requestOf({ action: 'order_photos', order: 7 }, { 'x-portal-token': 'bad' }), deps))
        .status,
      401,
    );
    assertEquals((await handle(requestOf({ action: 'order_photos', order: 0 }), deps)).status, 422);
    assertEquals((await handle(requestOf({ action: 'nope', order: 7 }), deps)).status, 404);
  },
);
