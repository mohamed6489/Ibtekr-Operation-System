// The last line of every store function (SF-019; contract §11): the service client, the env, and the one guard that
// keeps an imported function from starting a server in a test. The function keeps its own deps and its own answer.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

/** The database as the functions see it: only `rpc`, which is all the acts call. */
export type Db = { rpc: (name: string, args: Record<string, unknown>) => Promise<unknown> };

/** A function's own work: one request in, one answer out. */
export type Handler = (request: Request, deps: never) => Promise<Response>;

/**
 * Serves `handler` with the env's secrets and one service client, when this file is the program or the edge runtime is
 * running it. Imported by a test, it does nothing at all.
 */
export function serveOf(
  handler: (request: Request, deps: never) => Promise<Response>,
  depsOf: (env: Record<string, string | undefined>, db: Db, nowMs: number) => never,
): void {
  if (!import.meta.main && !('EdgeRuntime' in globalThis)) return;
  let service: Db | null = null;
  Deno.serve((request: Request) => {
    const env = Deno.env.toObject();
    service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', {
      auth: { persistSession: false },
    }) as unknown as Db;
    return handler(request, depsOf(env, service, Date.now()));
  });
}
