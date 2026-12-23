// imagine: the one door of the public page «تخيّل مع ابتكر» (docs/superpowers/plans/2026-12-23-imagine.md, phase 1). No sign-in:
// deployed with verify_jwt false; the function (service_role) reads the published looks and the products' public fields only, signs the
// pictures of the private bucket «imagine» for an hour, and counts anonymous events. Every call passes the request limit first
// (imagine_rate_take on a salted hash of the caller — the address itself is never stored).
//   POST { action: 'config' }                                   → { on: false } | { on: true, rooms, styles, colors, budgets, fashion: 'soon' }
//   POST { action: 'looks', room, styles?, colors?, budget? }   → { looks: [publicLook] } (the room's published looks, best fit first)
//   POST { action: 'track', kind, key? }                        → { ok }
//   429 { error: 'busy' } over the limit · 403 { error: 'off' } when the page is off (looks / track)
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { cleanQuery, publicItem, publicLook, rankLooks, rateTag, scoreLook, trackInput } from '../_shared/imagine.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = { env: Record<string, string | undefined>; db: Db; now: () => string };

const ACTIONS = ['config', 'looks', 'track'];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);
const SIGN_SECONDS = 3600;
const RATE_MAX = 300; // requests an hour from one caller
const RATE_ALL = 20000; // requests an hour from everyone together (the backstop)
const LOOKS_MAX = 60;

const cairoDay = (iso: string) => new Date(Date.parse(iso) + 2 * 3600_000).toISOString().slice(0, 10); // the tag's day only (a day's drift is harmless)
// the caller as the platform sees it: Cloudflare's own header first, else the last x-forwarded-for entry (the one the proxy appended —
// the client writes the leftmost ones). Normalised before the hash (security review): IPv4 as is (an IPv4-mapped IPv6 back to IPv4),
// IPv6 by its /64 prefix — one host cannot rotate addresses inside its own block. Anything that does not parse = 'unknown'.
const V4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
function v4(a: string): string | null { const m = V4.exec(a); return m && m.slice(1).every((x) => Number(x) <= 255) ? m.slice(1).map(Number).join('.') : null; }
function v6prefix(a: string): string | null {
  const s = a.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!/^[0-9a-f:.]+$/.test(s) || (s.match(/::/g) || []).length > 1) return null;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s); if (mapped) return v4(mapped[1]);
  const [head, tail] = s.includes('::') ? s.split('::') : [s, null];
  const hs = head ? head.split(':') : []; const ts = tail ? tail.split(':') : [];
  const groups = tail === null ? hs : [...hs, ...Array(8 - hs.length - ts.length).fill('0'), ...ts];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.slice(0, 4).map((g) => g.padStart(4, '0')).join(':') + '::/64';
}
export function ipKey(raw: string): string | null { const a = String(raw ?? '').trim(); return a ? (v4(a) ?? (a.includes(':') ? v6prefix(a) : null)) : null; }
export function callerOf(req: Request): string {
  const cf = ipKey(req.headers.get('cf-connecting-ip') ?? '');
  if (cf) return cf;
  const parts = (req.headers.get('x-forwarded-for') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return (parts.length && ipKey(parts[parts.length - 1])) || 'unknown';
}

async function config(deps: Deps) {
  const { data, error } = await deps.db.rpc('imagine_public');
  if (error || !isObj(data)) throw new Error('config ' + (error?.code ?? 'none'));
  return data;
}

async function looks(deps: Deps, cfg: Json, args: Json) {
  const q = cleanQuery(args, cfg);
  if (!q.room) return json(400, { error: 'room' });
  const { data: rows, error } = await deps.db.from('imagine_looks')
    .select('id, title, title_en, descr, room, styles, colors, image_path, items, sort')
    .eq('status', 'pub').eq('room', q.room).order('sort', { ascending: true }).limit(LOOKS_MAX);
  if (error) throw new Error('looks ' + (error.code ?? ''));
  const list: Json[] = Array.isArray(rows) ? rows : [];
  const ids = [...new Set(list.flatMap((l) => (Array.isArray(l.items) ? l.items : []).map((it: Json) => Number(it?.id)).filter(Number.isFinite)))];
  const prods = new Map<number, Json>(); const arName = new Map<number, string>();
  if (ids.length) {
    const { data: ps, error: pe } = await deps.db.from('products')
      .select('id, name, price, image_url, permalink, status, stock_status, trashed_at, translation_ids').in('id', ids);
    if (pe) throw new Error('products ' + (pe.code ?? ''));
    for (const p of Array.isArray(ps) ? ps : []) prods.set(Number(p.id), p);
    const arIds = [...prods.values()].map((p) => Number(p.translation_ids?.ar)).filter((n) => Number.isInteger(n) && !prods.has(n));
    if (arIds.length) {
      const { data: ar } = await deps.db.from('products').select('id, name').in('id', arIds);
      const byId = new Map<number, string>((Array.isArray(ar) ? ar : []).map((r: Json) => [Number(r.id), String(r.name ?? '')]));
      for (const p of prods.values()) { const t = Number(p.translation_ids?.ar); if (byId.has(t)) arName.set(Number(p.id), byId.get(t) as string); }
    }
  }
  const out: Json[] = [];
  for (const l of list) {
    if (!l.image_path) continue;
    const items: Json[] = (Array.isArray(l.items) ? l.items : []).map((it: Json) => publicItem(prods.get(Number(it?.id)), arName.get(Number(it?.id)), it)).filter(Boolean) as Json[];
    if (!items.length) continue;
    const { data: s } = await deps.db.storage.from('imagine').createSignedUrl(String(l.image_path), SIGN_SECONDS);
    const image = isObj(s) && typeof s.signedUrl === 'string' ? s.signedUrl : null;
    const total = items.reduce((t: number, it: Json) => t + (it.price || 0), 0);
    const look = publicLook(l, items, image, scoreLook(l, total, q, cfg));
    if (look) out.push(look);
  }
  return json(200, { looks: rankLooks(out) });
}

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  let args: Json;
  try { args = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  if (!isObj(args)) return json(400, { error: 'bad_json' });
  const action = String(args.action ?? '');
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  try {
    const tag = await rateTag(callerOf(req), deps.env.IMAGINE_SALT || deps.env.SUPABASE_SERVICE_ROLE_KEY || '', cairoDay(deps.now()));
    const { data: ok, error: re } = await deps.db.rpc('imagine_rate_take', { p_tag: tag, p_max: RATE_MAX, p_all: RATE_ALL });
    if (re) throw new Error('rate ' + (re.code ?? ''));
    if (ok !== true) return json(429, { error: 'busy' });
    const cfg = await config(deps);
    if (action === 'config') return json(200, cfg.on ? { ...cfg, fashion: 'soon' } : { on: false });
    if (!cfg.on) return json(403, { error: 'off' });
    if (action === 'looks') return await looks(deps, cfg, args);
    const t = trackInput(args, cfg);
    if (!t) return json(400, { error: 'track' });
    await deps.db.rpc('imagine_count', { p_kind: t.kind, p_key: t.key });
    return json(200, { ok: true });
  } catch (e) {
    console.error('imagine ' + action + ': ' + errText(e));
    return json(500, { error: 'failed' });
  }
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let service: Db = null;
function realDeps(): Deps {
  const env = Deno.env.toObject();
  service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  return { env, db: service, now: () => new Date().toISOString() };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve((req) => handler(req, realDeps()));
