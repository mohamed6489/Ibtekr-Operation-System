// store-upload: the photos' door (SF-020; contract §11). The work is in handle.js and the acts, which run in Node too;
// this file is only the real things — the client, the private bucket, and the one link each upload gets.
import { handle } from './handle.js';
import { serveOf } from '../_shared/store-serve.ts';

/** What `handle` needs: the database, the clock, and the three things only this machine can do. */
export type Deps = Parameters<typeof handle>[1];

/** The database as `handle` sees it: `rpc`, and the storage calls the photos need. */
export type Db = Deps['db'];

/** What every answer carries: the shop's headers and nothing of the function's. */
export function headersOf(): Record<string, string> {
  return {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
}

/** The bucket the photos live in: private, and its own limits are written on it (contract §3.3). */
const BUCKET = 'shop-uploads';

/** The things only this machine has: the secrets, the clock, and the storage. */
export function depsOf(env: Record<string, string | undefined>, db: Db, nowMs: number): Deps {
  return {
    secret: env.STORE_DOOR_SECRET ?? '',
    now: Math.floor(nowMs / 1000),
    db,
    ip: '',
    take: async (what: string, tag: string, most: number, minutes: number) => {
      const { data } = await db.rpc('shop_rate_take', { p_what: what, p_tag: tag, p_most: most, p_minutes: minutes });
      return data === true;
    },
    /** One link that works once, for the path the server chose. */
    signUpload: async (path: string) => {
      const { data } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
      return data?.signedUrl ?? null;
    },
    /** The file as it landed: the bytes the server reads itself. */
    readFile: async (path: string) => {
      const { data, error } = await db.storage.from(BUCKET).download(path);
      if (error || !data) return null;
      return { bytes: new Uint8Array(await data.arrayBuffer()) };
    },
    /** A file we will not keep. */
    removeFile: async (path: string) => {
      await db.storage.from(BUCKET).remove([path]);
    },
    log: (line: string) => console.error(line),
  };
}

/** One request in, one answer out. */
export async function handler(request: Request, deps: Deps): Promise<Response> {
  const answer = await handle(request, deps);
  return new Response(JSON.stringify(answer.body), { status: answer.status, headers: headersOf() });
}

serveOf(handler as never, depsOf as never);
