// store-account: the sign-in door of the store (SF-019; contract §11). The work is in handle.js, which runs in Node
// too; this file is only the real things: the client, the secrets, the clock, and the header the contract names.
import { handle } from './handle.js';
import { serveOf } from '../_shared/store-serve.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

/** What `handle` needs: the database, the two secrets, the clock, and the counters it reads and takes. */
export type Deps = Parameters<typeof handle>[1];

/** The database as `handle` sees it: only `rpc`, which is all the acts call. */
export type Db = Deps['db'];

/** What every answer carries, whatever the function said: the shop's headers and nothing of the function's. */
export function headersOf(session: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  // the Worker accepts this from `code_check` (a session) and `logout` (a dash) only, and builds the cookie itself
  if (session) headers['x-store-session'] = session;
  return headers;
}

/**
 * The things only this machine has: the secrets, the clock, and the two counters. `phone` is the tag's secret, the same
 * one store-checkout uses, because a session's phone and an order's phone are the same key.
 */
export function depsOf(env: Record<string, string | undefined>, db: Db, nowMs: number): Deps {
  return {
    secret: env.STORE_DOOR_SECRET ?? '',
    code: env.STORE_CODE_SECRET ?? '',
    seal: env.STORE_SEAL_SECRET ?? '',
    phone: env.STORE_PHONE_SECRET ?? '',
    now: Math.floor(nowMs / 1000),
    db,
    take: async (what: string, tag: string, most: number, minutes: number) => {
      const { data } = await db.rpc('shop_rate_take', { p_what: what, p_tag: tag, p_most: most, p_minutes: minutes });
      return data === true;
    },
    look: async (what: string, tag: string, minutes: number) => {
      const { data } = await db.rpc('shop_rate_look', { p_what: what, p_tag: tag, p_minutes: minutes });
      return Number(data) || 0;
    },
    // SF-020: an order's photos for its own customer — one hour each, minted by the service client
    signDownload: async (path: string, name: string) => {
      const shop = createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '');
      const { data } = await shop.storage.from('shop-uploads').createSignedUrl(path, 3600, { download: name });
      return data?.signedUrl ?? null;
    },
    log: (line: string) => console.error(line),
  };
}

/** One request in, one answer out, with the header the Worker reads the session from. */
export async function handler(request: Request, deps: Deps): Promise<Response> {
  const answer = await handle(request, deps);
  const session = answer.session || answer.cookie || null;
  return new Response(JSON.stringify(answer.body), { status: answer.status, headers: headersOf(session) });
}

serveOf(handler as never, depsOf as never);
