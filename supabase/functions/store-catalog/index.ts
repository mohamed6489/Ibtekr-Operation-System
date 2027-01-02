// store-catalog: the store's catalog function (SF-026; contract §11). The work is in handle.js, which runs in Node too;
// this file is only the real things: the two clients, the secrets, the clock, the bucket and the signed upload.
//   · a member calls it with their own JWT — the anon client carries that token, so `auth.uid()` and `has_perm` in every
//     act's first call are the caller's, not the function's;
//   · `mkt-publish` calls `social_keep` with the sync secret, which the database itself checks (`sync_secret_matches`),
//     and then the service client is the one that reads the marketing bucket and writes the row.
// `picture_start` signs each size's address with the door's secret, the same line the Worker checks on `PUT /media-up`.
import { handle } from './handle.js';
import '../_shared/media-path.js';
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

type Env = Record<string, string | undefined>;
export type Deps = Parameters<typeof handle>[1];

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });

/** One request in, one answer out. Nothing of the function's own leaves in the answer but the acts' bodies. */
export async function handler(request: Request, env: Env, nowMs: number): Promise<Response> {
  const body = await request.json().catch(() => null);
  if (body === null) return json(400, { ok: false, error: 'bad_request', field: 'body' });
  const auth = request.headers.get('authorization') || '';
  const syncHeader = request.headers.get('x-sync-secret') || '';
  const url = env.SUPABASE_URL ?? '', anon = env.SUPABASE_ANON_KEY ?? '', service = env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const memberDb = createClient(url, anon, {
    auth: { persistSession: false },
    global: auth ? { headers: { authorization: auth } } : {},
  });
  const serviceDb = createClient(url, service, { auth: { persistSession: false } });
  let sync = false;
  if (syncHeader) {
    const { data } = await serviceDb.rpc('sync_secret_matches', { candidate: syncHeader });
    sync = data === true;
  }
  const db = sync ? serviceDb : memberDb;
  const secret = env.STORE_DOOR_SECRET ?? '';
  const site = env.SITE ?? '';
  const ops = env.OPS ?? '';
  const deps: Deps = {
    db,
    member: auth ? auth.replace(/^Bearer\s+/i, '') : null,
    sync,
    now: Math.floor(nowMs / 1000),
    site,
    secret,
    // the marketing bucket's thumbnail, as the bytes it is: the service client is the only one that may read it
    readThumb: async (path: string) => {
      const { data } = await serviceDb.storage.from(env.MKT_THUMBS_BUCKET ?? 'mkt-thumbs').download(path);
      return data ? new Uint8Array(await data.arrayBuffer()) : null;
    },
    // the signed upload the Worker answers: the same line the member's browser would send, made here instead
    upload: async (path: string, bytes: Uint8Array, type: string) => {
      if (!ops || !secret) return false;
      const M = (globalThis as any).IBMediaPath;
      const until = Math.floor(nowMs / 1000) + M.TTL;
      const sign = await M.signOf(secret, { path, size: bytes.length, type, until });
      const answer = await fetch(ops + '/media-up' + path, {
        method: 'PUT',
        headers: {
          origin: ops,
          'content-type': type,
          'content-length': String(bytes.length),
          'x-media-until': String(until),
          'x-media-sign': sign,
        },
        body: new Blob([bytes as unknown as BlobPart]),
      });
      return answer.ok;
    },
  };
  const answer = await handle({ body }, deps);
  return json(answer.status, answer.body);
}

Deno.serve((request: Request) => handler(request, Deno.env.toObject(), Date.now()));
