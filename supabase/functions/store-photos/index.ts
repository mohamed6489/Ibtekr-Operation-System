// store-photos: the photos' other door (SF-020; contract §11). A member holding `orders.view` reads an order's photos
// with their own JWT; a maker reads their own line's with the portal's token. Every link is minted here, fresh, for one
// hour and as a download, so no photo ever has a public address. The work is in handle.js and the act, which run in
// Node too; this file is only the real things — the two clients, the token, and the signed link.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { handle } from './handle.js';

/** What `handle` needs: the database, the clock, and the three things only this machine can do. */
export type Deps = Parameters<typeof handle>[1];

const BUCKET = 'shop-uploads';
const HOUR = 3600;

/** The shop's headers, and nothing of the function's own. */
export function headersOf(): Record<string, string> {
  return {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type, x-portal-token',
    'access-control-allow-methods': 'POST, OPTIONS',
  };
}

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (text: string) => {
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
};

/** The portal's own token: HS256, and the vendor is the claim this door reads (portal/index.ts signs it). */
export async function portalWho(secret: string, token: string, nowSec: number): Promise<{ vendor: string } | null> {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'verify',
  ]);
  const good = await crypto.subtle.verify('HMAC', key, fromB64url(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
  if (!good) return null;
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  if (!claims || typeof claims.vendor !== 'string') return null;
  if (Number(claims.exp || 0) && Number(claims.exp) < nowSec) return null;
  return { vendor: claims.vendor };
}

/** The two clients: the member's own (so `has_perm` sees who is asking) and the service one (the maker's rows). */
export function clientsOf(env: Record<string, string | undefined>) {
  const url = env.SUPABASE_URL ?? '';
  const service = env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  return {
    service: createClient(url, service),
    member: (token: string) =>
      createClient(url, env.SUPABASE_ANON_KEY ?? '', {
        global: { headers: { Authorization: `Bearer ${token}` } },
      }),
  };
}

/** The things only this machine has: the secrets, the clock, the two reads, and the one-hour link. */
export function depsOf(
  env: Record<string, string | undefined>,
  db: ReturnType<typeof clientsOf>,
  nowSec: number,
): Deps {
  return {
    now: nowSec,
    /** Who is asking: the portal's token first, then a member's JWT. Neither = 401. */
    callerOf: async (request: Request) => {
      const portal = request.headers.get('x-portal-token');
      if (portal) {
        const who = await portalWho(env.PORTAL_JWT ?? '', portal, nowSec);
        return who ? { kind: 'maker', vendor: who.vendor } : null;
      }
      const auth = String(request.headers.get('authorization') || '');
      const token = auth.replace(/^Bearer\s+/i, '').trim();
      if (!token) return null;
      const { data } = await db.member(token).auth.getUser(token);
      return data && data.user ? { kind: 'member', token } : null;
    },
    /** The team's read: `shop_photos_of` checks `orders.view` with the member's token, and gives nothing without it. */
    photosForMember: async (order: number, token: string) => {
      const { data } = await db.member(token).rpc('shop_photos_of', { p_order: order });
      return Array.isArray(data) ? data : [];
    },
    /** The maker's read: their own lines of that order, and never another maker's. */
    photosForVendor: async (order: number, vendor: string) => {
      const { data } = await db.service.rpc('shop_photos_vendor', { p_order: order, p_vendor: vendor });
      return Array.isArray(data) ? data : [];
    },
    /** A fresh link each time: one hour, and the file comes down as a download rather than opening in the tab. */
    signDownload: async (path: string, name: string) => {
      const { data } = await db.service.storage.from(BUCKET).createSignedUrl(path, HOUR, { download: name });
      return data?.signedUrl ?? null;
    },
    log: (line: string) => console.error(line),
  };
}

/** One request in, one answer out. */
export async function handler(request: Request, deps: Deps): Promise<Response> {
  const answer = await handle(request, deps);
  return new Response(answer.body ? JSON.stringify(answer.body) : null, {
    status: answer.status,
    headers: headersOf(),
  });
}

if (import.meta.main) {
  const db = clientsOf(Deno.env.toObject());
  Deno.serve((request) => handler(request, depsOf(Deno.env.toObject(), db, Math.floor(Date.now() / 1000))));
}
