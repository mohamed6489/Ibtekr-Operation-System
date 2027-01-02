// store-checkout: the writing door of the store (SF-017; contract §11). The work is in handle.js, which runs in Node
// too; this file is only the real things: the client, the secrets, the clock, and a response built from scratch.
import { handle } from './handle.js';
import { serveOf } from '../_shared/store-serve.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

/** What `handle` needs: the database, the secrets the token and the phone's tag are made with, and the clock. */
export type Deps = Parameters<typeof handle>[1];

/** The database as `handle` sees it: only `rpc`, which is all the acts call. */
export type Db = Deps['db'];

/** What every answer carries, whatever the function said: the shop's own headers and nothing of the function's. */
export function headersOf(cookie: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  if (cookie) headers['set-cookie'] = cookie;
  return headers;
}

/**
 * The things only this machine has. Every secret an act reads is here, by the name the act uses: `secret` for the door,
 * `thanks` for the order's token, `phone` for a coupon's phone tag. An act that finds one missing must fail here, at
 * start-up, not mid-order.
 */
export function depsOf(env: Record<string, string | undefined>, db: Db, nowMs: number): Deps {
  return {
    secret: env.STORE_DOOR_SECRET ?? '',
    thanks: env.STORE_THANKS_SECRET ?? '',
    phone: env.STORE_PHONE_SECRET ?? '',
    now: Math.floor(nowMs / 1000),
    db,
    take: async (what: string, tag: string, most: number, minutes: number) => {
      const { data } = await db.rpc('shop_rate_take', { p_what: what, p_tag: tag, p_most: most, p_minutes: minutes });
      return data === true;
    },
    // SF-020: the order's photos for its thanks page — one hour each, minted by the service client, and the path never
    // leaves this function. The bucket is private, so the link is the only way to the bytes.
    signDownload: async (path: string, name: string) => {
      const shop = createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '');
      const { data } = await shop.storage.from('shop-uploads').createSignedUrl(path, 3600, { download: name });
      return data?.signedUrl ?? null;
    },
    log: (line: string) => console.error(line),
    // SF-037: the shop's server calling another function of its own, signed with the store door's line. Used for the design
    // function's `cart_take`; a missing secret or a missing base is not an error here but an answer the act can read.
    call: async (fn: string, action: string, body: unknown) => {
      const base = env.SUPABASE_URL ?? '', secret = env.STORE_DOOR_SECRET ?? '';
      if (!base || !secret) return null;
      const raw = JSON.stringify(body), time = Math.floor(nowMs / 1000), id = crypto.randomUUID(), ip = '0.0.0.0';
      const sign = await (globalThis as any).IBStoreSign.signOf(secret, {
        time,
        id,
        action,
        ip,
        session: '',
        device: '',
        body: raw,
      });
      const headers: Record<string, string> = {
        'content-type': 'application/json',
        'x-store-action': action,
        'x-store-time': String(time),
        'x-store-id': id,
        'x-store-ip': ip,
        'x-store-session': '',
        'x-store-device': '',
        'x-store-sign': sign,
      };
      try {
        const answer = await fetch(base + '/functions/v1/' + fn, { method: 'POST', headers, body: raw });
        return { status: answer.status, body: await answer.json().catch(() => null) };
      } catch (error) {
        return null;
      }
    },
  };
}

/** One request in, one answer out, with the cookie the Worker passes on. */
export async function handler(request: Request, deps: Deps): Promise<Response> {
  const answer = await handle(request, deps);
  return new Response(JSON.stringify(answer.body), { status: answer.status, headers: headersOf(answer.cookie) });
}

serveOf(handler as never, depsOf as never);
