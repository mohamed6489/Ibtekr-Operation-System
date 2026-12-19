// bosta-hook — Bosta's call when a delivery the system created changes (Safwat 7 Dec — the shipping plan task 1, decision 5: «بوسطة
// تبعتلنا أول ما الحالة تتغيّر»). Bosta signs nothing, so:
//   · the URL carries a token (0236 bosta_hook_token — derived from the sync secret, never the secret); a wrong / missing one = 404, nothing
//     read or written;
//   · the call is a nudge only — it names a delivery (hookIdsOf: its id / tracking number) and the state is read from Bosta with our
//     key (trackRun — the plugin's read), never taken from the call; a delivery that is not an open Bosta row of ours changes nothing.
// 200 always after the token (Bosta retries on errors) unless the database is down (500). Logs counts only — no body, no word of the call.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { BOSTA_API, bostaKey, hookIdsOf } from '../_shared/bosta.js';
import { trackRun } from '../_shared/bosta-track.ts';
import { logSync } from '../_shared/db.js';
import { secretOf } from '../_shared/secrets.js';

export type Deps = { env: Record<string, string | undefined>; fetch: typeof fetch; db: any; now: () => string };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const BOSTA_MS = 25_000;

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(404, { error: 'not_found' });
  const t = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[0-9a-f]{64}$/.test(t)) return json(404, { error: 'not_found' });
  const { data: ok, error: aerr } = await deps.db.rpc('bosta_hook_matches', { candidate: t });
  if (aerr) return json(500, { error: 'unavailable' });
  if (ok !== true) return json(404, { error: 'not_found' });
  let body: unknown = null;
  try { const text = await req.text(); body = text.length <= 20_000 ? JSON.parse(text) : null; } catch { body = null; }
  const only = hookIdsOf(body) as { ids: string[]; tracking: string[] };
  if (!only.ids.length && !only.tracking.length) return json(200, { result: 'skipped', reason: 'no_delivery' });
  const key = bostaKey(await secretOf(deps.db, 'bosta'));
  if (!key) return json(200, { result: 'skipped', reason: 'no_key' });
  const read = async (ids: string[]) => {
    const r = await deps.fetch(BOSTA_API + '/deliveries/woocommerce-data', { method: 'POST', headers: { 'Content-Type': 'application/json', authorization: key, 'X-Requested-By': 'WooCommerce' }, body: JSON.stringify({ deliveriesIds: ids }), signal: AbortSignal.timeout(BOSTA_MS) });
    let b: unknown = null; try { b = await r.json(); } catch { b = null; }
    return { status: r.status, body: b };
  };
  // decision 34: a delivery the read drops is asked by its own GET — «Delivery not found» = terminated at Bosta
  const one = async (id: string) => {
    const r = await deps.fetch(BOSTA_API + '/deliveries/business/' + encodeURIComponent(id), { method: 'GET', headers: { 'Content-Type': 'application/json', authorization: key, 'X-Requested-By': 'WooCommerce' }, signal: AbortSignal.timeout(BOSTA_MS) });
    let b: unknown = null; try { b = await r.json(); } catch { b = null; }
    return { status: r.status, body: b };
  };
  try {
    const r = await trackRun(deps.db, read, { source: 'hook', now: deps.now(), only, one }) as any;
    if (r.counts.moved || r.reason) await logSync(deps.db, { kind: 'webhook', direction: 'in', entity: 'order', entity_id: null, action: 'bosta_hook', result: r.result, detail: { ...r.counts, ...(r.reason ? { reason: r.reason } : {}) } });
    return json(200, { result: r.result, moved: r.counts.moved });
  } catch {
    return json(500, { error: 'processing_failed' });
  }
}

let service: any = null;
function realDeps(): Deps {
  const raw = Deno.env.toObject();
  service ??= createClient(raw.SUPABASE_URL ?? '', raw.SUPABASE_SERVICE_ROLE_KEY ?? '', { auth: { persistSession: false, autoRefreshToken: false } });
  return { env: raw, fetch: globalThis.fetch, db: service, now: () => new Date().toISOString() };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve((req) => handler(req, realDeps()));
