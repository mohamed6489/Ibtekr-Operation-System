// thirdparty — the four shops beside the site, the server side (T2 · Jumia, 28 Dec; brief-bundles-thirdparty-seller-28-dec.md §2.6 and
// plan-reply-T2-جوميا.md). One function for every shop's actions, so T3 (orders_pull) and T4 (status_push) join it instead of adding a
// function a bundle:
//   POST { action: 'products_pull', store: 'jumia', shop?: <shop uuid>, size?: 1..100, pages?: 1..10 }
//        → reads the shop's catalogue (GET /shops once, then GET /catalog/products page by page) and writes the matching into
//          tp_products: a SKU that is ours = «مربوط», a name alone = «محتاجة مراجعة», nothing = «مش لاقيينه». The bookmark is
//          tp_pull_state (0353), so a run that is cut — the function's own time limit, a 429 — goes on from its page next time.
// What is NOT here: no write to any shop (the only POST is the token), and the keys never leave the server (they are the Vault's
// app_jumia, read through app_secret_get).
// The caller: a member whose has_perm('thirdparty.manage') = 'F' on their own JWT — or the sync secret (x-sync-secret, the one secret
// every cron sends — 0008's, checked by sync_secret_matches like every other function's), for the cron that comes later. verify_jwt = false in config.toml because the second caller has no JWT; the check is here, not there.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { secretOf, withVault } from '../_shared/secrets.js';
import { jumiaToken } from '../_shared/tp-auth.js';
import { jumiaShops, jumiaProducts } from '../_shared/tp-jumia.js';
import { candidatesOf, indexOf, planMatch, writeOf } from '../_shared/tp-match.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = {
  env: Record<string, string | undefined>; db: Db; fetch: typeof fetch; now: () => string;
  userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null>;
};

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-secret', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (v == null ? '' : String(v));

export const STORES = ['amazon', 'noon', 'jumia', 'etsy'];
export const PAGE_SIZE = 100;     // Jumia's own maximum for /catalog/products
export const MAX_PAGES = 10;      // pages one call may read (the function's time limit is the other half of that)
const MAX_MS = 100_000;           // the run stops before the platform does, and keeps its place
const READ_CHUNK = 1000;          // rows read from our own tables a round trip

const jwtOf = (req: Request) => /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? null;

/** Who is calling: a manager of «الطرف التالت» ({ id }), the sync secret ('sync'), or nobody (null). */
async function callerOf(req: Request, deps: Deps): Promise<{ id: string } | 'sync' | null> {
  const given = str(req.headers.get('x-sync-secret'));
  if (given && !req.headers.get('authorization')) {
    const { data, error } = await deps.db.rpc('sync_secret_matches', { candidate: given });
    return !error && data === true ? 'sync' : null;
  }
  const jwt = jwtOf(req);
  if (!jwt || !deps.userDb) return null;
  const { data, error } = await deps.userDb(jwt).rpc('has_perm', { key: 'thirdparty.manage' });
  if (error || data !== 'F') return null;
  const id = deps.userId ? await deps.userId(jwt) : '';
  return { id: str(id) || 'member' };
}

/** Every row of a table our own side reads, a chunk at a time — PostgREST stops at 1,000, and the catalogue is 3,998 products. */
async function readAll(db: Db, table: string, cols: string, order = 'id'): Promise<Json[]> {
  const out: Json[] = [];
  for (let from = 0; ; from += READ_CHUNK) {
    const { data, error } = await db.from(table).select(cols).order(order, { ascending: true }).range(from, from + READ_CHUNK - 1);
    if (error) throw new Error(table + ': ' + error.message);
    const rows = Array.isArray(data) ? data : [];
    out.push(...rows);
    if (rows.length < READ_CHUNK) return out;
  }
}

const objOf = (v: unknown): Json => {
  if (isObj(v)) return v;
  if (typeof v === 'string') { try { const o = JSON.parse(v); return isObj(o) ? o : {}; } catch { return {}; } }
  return {};
};
/** Every row of a table where a column has a value — the variations of our own, read once a pull. */
async function readAllWhere(db: Db, table: string, cols: string, where: string, value: unknown): Promise<Json[]> {
  const out: Json[] = [];
  for (let from = 0; ; from += READ_CHUNK) {
    const { data, error } = await db.from(table).select(cols).eq(where, value).order('id', { ascending: true }).range(from, from + READ_CHUNK - 1);
    if (error) throw new Error(table + ': ' + error.message);
    const rows = Array.isArray(data) ? data : [];
    out.push(...rows);
    if (rows.length < READ_CHUNK) return out;
  }
}
const stateOf = (db: Db, store: string) => db.from('tp_pull_state').select('cursor, page, done, cycle_at').eq('store', store).maybeSingle();
const saveState = (db: Db, store: string, v: Json) =>
  db.from('tp_pull_state').upsert({ store, ...v, updated_at: new Date().toISOString() }, { onConflict: 'store' });

/** The shop the pull reads: the one asked for, else the first shop that sells in Egypt, else the first shop at all. */
export function pickShop(shops: Json[], asked?: string) {
  const list = Array.isArray(shops) ? shops : [];
  if (asked) return list.find((s) => str(s.id) === str(asked)) ?? null;
  return list.find((s) => s.clients?.some((c: Json) => c.status === 'ACTIVE' && c.country === 'EG')) ?? list[0] ?? null;
}

/** The shop's id in tp_stores, made sure the row says it is connected. */
async function storeRow(deps: Deps, key: string): Promise<Json> {
  const { data, error } = await deps.db.from('tp_stores').select('id, state').eq('key', key).maybeSingle();
  if (error) throw new Error('tp_stores: ' + error.message);
  if (!data) throw new Error('tp_stores: ' + key + ' is missing');
  return data;
}

/**
 * The pull of one shop's catalogue into tp_products. Answers { status, body } — the body is what the page shows as its line of numbers.
 * Every page read is written before the next one is asked for, and the bookmark is saved after each page, so nothing is read twice and
 * nothing is lost when the run stops in the middle.
 */
async function pullJumia(deps: Deps, req: Json): Promise<{ status: number; body: Json }> {
  const link = await secretOf(deps.db, 'jumia');
  if (!link || !link.client_id || !link.refresh_token) return { status: 400, body: { error: 'needs_link', store: 'jumia' } };
  const t = (await jumiaToken(deps.fetch, link)) as { ok: boolean; token?: string; error?: string; step?: string };
  if (!t.ok || !t.token) return { status: 502, body: { error: t.error || 'unauthorized', step: t.step || 'token', store: 'jumia' } };
  const shops = await jumiaShops(deps.fetch, t.token);
  if (!shops.ok) return { status: shops.error === 'rate' ? 429 : 502, body: { error: shops.error, step: 'shops', store: 'jumia', retry_after: shops.retry_after ?? null } };
  const shop = pickShop((shops.shops ?? []) as Json[], str(req.shop) || undefined);
  if (!shop) return { status: 400, body: { error: 'no_shop', store: 'jumia', shops: (shops.shops as Json[]).map((s) => ({ id: s.id, name: s.name })) } };

  const row = await storeRow(deps, 'jumia');
  const storeId = Number(row.id);
  const products = await readAll(deps.db, 'products', 'id, sku, name, image_url, lang, translation_ids, type, status, trashed_at');
  // a variation's SKU is on our own products rows (type 'variation'), and its parent is the raw.parent_id the site wrote (review T2-v1,
  // item 4: product_stock carries one row on the live site, so it is not where the variations are). The English copy is the one matched.
  const variations = await readAllWhere(deps.db, 'products', 'id, sku, name, image_url, lang, translation_ids, type, status, trashed_at, raw', 'type', 'variation');
  const stock = variations
    .filter((v) => isObj(v) && str((v as Json).raw) !== '' && objOf((v as Json).raw).parent_id != null)
    // a trashed variation is not sold, and the Arabic copy is not a product of its own (review T2-v2 H5)
    .filter((v) => v.status !== 'trash' && !v.trashed_at && (v.lang == null || v.lang !== 'ar'))
    .map((v) => ({ sku: v.sku, product_id: Number(objOf(v.raw).parent_id), variation_id: v.id }));
  const candidates = candidatesOf(products, stock);
  const index = indexOf(candidates);
  // the rows a member decided (confirmed · linked · refused) are kept by the database itself: tp_pull_write
  const runAt = deps.now();

  const size = Math.min(Math.max(Number(req.size) || PAGE_SIZE, 1), PAGE_SIZE);
  const pages = Math.min(Math.max(Number(req.pages) || MAX_PAGES, 1), MAX_PAGES);
  const started = Date.now();
  const prev = await stateOf(deps.db, 'jumia');
  let cursor: string | null = prev.data?.cursor ?? null;
  // the cycle the cursor belongs to: a press that starts a list sets its clock, a press that resumes keeps it — `gone` is judged by it
  // and never by this press's own start (review T2-v2 H3: a shop of more than 1,000 rows took several presses, and the last one marked
  // the earlier presses' rows «اتشال من المتجر»)
  let cycleAt: string | null = cursor == null ? runAt : (prev.data?.cycle_at ?? null);
  let read = 0, pagesRead = 0, matched = 0, review = 0, unmatched = 0;
  let stopped: string | null = null;

  for (let i = 0; i < pages; i++) {
    const page = (await jumiaProducts(deps.fetch, t.token, { shopId: shop.id, cursor, size })) as { ok: boolean; rows?: Json[]; next?: string | null; error?: string; step?: string; retry_after?: number | null };
    if (!page.ok) {
      // the page is not lost: the bookmark stays where it is, and the next press asks for the same one — except a resumed page the shop
      // refused: its token of the next page is likely stale, and a bookmark kept on it would refuse every press after; that one starts
      // over (the rows are kept by their ref, so a second read writes the same rows)
      stopped = page.error === 'rate' ? 'rate' : (page.error ?? 'refused');
      const restart = page.error === 'refused' && cursor != null;
      if (restart) cycleAt = null;
      await saveState(deps.db, 'jumia', { cursor: restart ? null : cursor, page: pagesRead, done: false, last_run: deps.now(), count: read, cycle_at: cycleAt });
      return { status: page.error === 'rate' ? 429 : 502,
        body: { error: page.error, step: page.step, store: 'jumia', retry_after: page.retry_after ?? null, read, pages: pagesRead, matched, review, unmatched, stopped, restart } };
    }
    const rows = page.rows ?? [];
    const plan = planMatch(rows, candidates, index);
    // one write per shop row: a row with no ref is not kept (it would be a new row on every pull), and a ref twice on a page is written
    // once — Postgres refuses an upsert that meets one row twice (21000)
    const byRef = new Map<string, Json>();
    for (const line of plan) {
      const w = writeOf(line);
      if (!w.channel_ref) continue;
      byRef.set(String(w.channel_ref), w);
    }
    // one statement writes the page: it keeps every link a member decided («أكّد المطابقة» · «اربط بمنتج» · «فك») and writes the shop's
    // own columns over the rest, and it counts the page by the state it really saved (review T2-v2 H1 and H2)
    const writes = [...byRef.values()];
    if (writes.length) {
      const { data, error } = await deps.db.rpc('tp_pull_write', { p_store: 'jumia', p_rows: writes, p_seen: runAt });
      if (error) throw new Error('tp_pull_write: ' + error.message);
      const byState = objOf(data);
      matched += Number(byState.matched ?? 0); review += Number(byState.review ?? 0); unmatched += Number(byState.unmatched ?? 0);
    }
    read += rows.length;
    pagesRead += 1;
    const next: string | null = page.next ?? null;
    cursor = next;
    await saveState(deps.db, 'jumia', { cursor, page: pagesRead, done: next == null, last_run: deps.now(), count: read, cycle_at: cycleAt });
    if (next == null) { stopped = 'done'; break; }
    if (Date.now() - started > MAX_MS) { stopped = 'time'; break; }
  }
  if (!stopped) stopped = 'more';
  // the shop's list ended: a row of this shop that the run did not see is «اتشال من المتجر» — marked, never deleted
  let gone = 0;
  if (stopped === 'done') {
    const { data, error } = await deps.db.rpc('tp_pull_gone', { p_store: 'jumia', p_since: cycleAt });
    // a gone pass that fails is not a pass that found nothing: the page must know
    if (error) throw new Error('tp_pull_gone: ' + error.message);
    gone = Number(data ?? 0) || 0;
    cycleAt = null; // the cycle is closed: the next press starts a new one
    await saveState(deps.db, 'jumia', { cursor, page: pagesRead, done: true, last_run: deps.now(), count: read, cycle_at: null });
  }

  // the shop says it is connected and when it was last read; a pull that stopped on a refusal keeps its error for the page to show
  await deps.db.from('tp_stores').update({ state: 'connected', last_sync_at: deps.now(), last_error: null }).eq('key', 'jumia');

  return { status: 200, body: { ok: true, store: 'jumia', shop: { id: shop.id, name: shop.name, country: shop.country }, read, pages: pagesRead,
    matched, review, unmatched, gone, stopped, next: cursor } };
}

/** The handler the tests call: one request in, one response out. Nothing here throws. */
export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  let body: Json;
  try { body = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  if (!isObj(body)) return json(400, { error: 'bad_json' });
  const action = str(body.action);
  if (!action) return json(400, { error: 'action' });
  const who = await callerOf(req, deps);
  if (!who) return json(403, { error: 'forbidden' });
  if (action !== 'products_pull') return json(400, { error: 'unknown_action', action });
  const store = str(body.store);
  if (!STORES.includes(store)) return json(400, { error: 'invalid', field: 'store' });
  if (store !== 'jumia') return json(400, { error: 'not_supported', store, reason: 'its own bundle' });
  try {
    const r = await pullJumia(deps, body);
    return json(r.status, r.body);
  } catch (e) {
    return json(500, { error: 'failed', message: String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200) });
  }
}

// deno-lint-ignore no-explicit-any
const realDeps = (): Deps => {
  const env = Deno.env.toObject();
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  return {
    env, db, now: () => new Date().toISOString(),
    fetch: ((u: string, o?: RequestInit) => fetch(u, o)) as unknown as typeof fetch,
    userDb: (jwt: string) => createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { global: { headers: { Authorization: 'Bearer ' + jwt } }, auth: { persistSession: false } }),
    userId: async (jwt: string) => { const { data } = await createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: { persistSession: false } }).auth.getUser(jwt); return data?.user?.id ?? null; },
  };
};
if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await withVault(realDeps())));
