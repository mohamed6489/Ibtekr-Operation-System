// imagine: the one door of the public page «تخيّل مع ابتكر» (docs/superpowers/plans/2026-12-23-imagine.md, phase 1). No sign-in:
// deployed with verify_jwt false; the function (service_role) reads the published looks and the products' public fields only, signs the
// pictures of the private bucket «imagine» for an hour, and counts anonymous events. Every call passes the request limit first
// (imagine_rate_take on a salted hash of the caller — the address itself is never stored).
//   POST { action: 'config' }                                   → { on: false } | { on: true, rooms, styles, colors, budgets, fashion: 'soon' }
//   POST { action: 'looks', room, styles?, colors?, budget? }   → { looks: [publicLook] } (the room's published looks, best fit first)
//   POST { action: 'catalog' }                                  → { looks: [protoLook], products: { id: protoProduct }, tree } (part two — the prototype's shape)
//   POST { action: 'shelf' }                                    → { products, tree, roots } (the studio's shelf: every product on sale under the home roots)
//   POST { action: 'items', ids: [≤200] }                       → { products } (named products in the prototype's shape — the team's panel)
//   shelf / items answer with the page off too (public product fields only — the team builds looks before the page opens)
//   POST { action: 'track', kind, key? }                        → { ok }
//   429 { error: 'busy' } over the limit · 403 { error: 'off' } when the page is off (looks / track)
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { piecesOf, roomPct } from '../_shared/imagine.js';
import { wooApi } from '../_shared/woo-api.js';
import { vaultEnv } from '../_shared/secrets.js';
import { cleanQuery, protoLook, protoProduct, publicItem, publicLook, rankLooks, rateTag, scoreLook, trackInput } from '../_shared/imagine.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
// woo: the site's REST client with the keys from the settings page (Vault) over the Supabase secrets — the room coupon only
export type Deps = { env: Record<string, string | undefined>; db: Db; now: () => string; woo?: () => Promise<{ env: Record<string, string | undefined>; api: Json }>; random?: () => string };

const ACTIONS = ['config', 'looks', 'catalog', 'shelf', 'items', 'track', 'room_coupon'];
const SHELF_MAX = 3000; // the studio's whole shelf (the prototype's 1,024 + room to grow)
const ROOTS = [241, 42, 3672, 1624]; // the home roots on the site: furniture · lighting · textiles · decor (the prototype's data.roots)
const ALT_MAX = 4; // in-stock alternatives per piece (same category)
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);
const SIGN_SECONDS = 3600;
const RATE_MAX = 300; // requests an hour from one caller
const RATE_ALL = 20000; // requests an hour from everyone together (the backstop)
const LOOKS_MAX = 60;

const cairoDay = (iso: string) => new Date(Date.parse(iso) + 2 * 3600_000).toISOString().slice(0, 10); // the tag's day only (a day's drift is harmless)
export { callerOf, ipKey } from '../_shared/caller.ts';
import { callerOf } from '../_shared/caller.ts';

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

// part two: the whole catalogue in the prototype's shape (decisions 13 / 20)
const P_COLS = 'id, name, price, regular_price, image_url, permalink, status, stock_status, trashed_at, translation_ids, category_ids, attrs, vendor_id';
async function catalog(deps: Deps, cfg: Json) {
  const { data: rows, error } = await deps.db.from('imagine_looks')
    .select('id, title, title_en, descr, descr_en, room, light, styles, colors, image_path, items, hero, sort')
    .eq('status', 'pub').order('sort', { ascending: true }).limit(LOOKS_MAX);
  if (error) throw new Error('looks ' + (error.code ?? ''));
  const list: Json[] = Array.isArray(rows) ? rows : [];
  const pieceIds = new Set<number>(list.flatMap((l) => (Array.isArray(l.items) ? l.items : []).map((it: Json) => Number(it?.id)).filter(Number.isFinite)));
  for (const r of Array.isArray(cfg.rooms) ? cfg.rooms : []) if (Number.isInteger(Number(r?.img)) && Number(r.img) > 0) pieceIds.add(Number(r.img));
  const raw = new Map<number, Json>();
  const read = async (ids: number[]) => {
    const want = ids.filter((i) => !raw.has(i));
    for (let i = 0; i < want.length; i += 200) {
      const { data, error: pe } = await deps.db.from('products').select(P_COLS).in('id', want.slice(i, i + 200));
      if (pe) throw new Error('products ' + (pe.code ?? ''));
      for (const p of Array.isArray(data) ? data : []) raw.set(Number(p.id), p);
    }
  };
  await read([...pieceIds]);
  // the alternatives: products on sale in the piece's first category, in stock, not already in a look
  const firstCats = [...new Set([...raw.values()].map((p) => Number((p.category_ids || [])[0])).filter(Number.isInteger))];
  for (const c of firstCats.slice(0, 60)) {
    const { data } = await deps.db.from('products').select(P_COLS).contains('category_ids', [c]).eq('status', 'publish').eq('stock_status', 'instock')
      .is('trashed_at', null).order('total_sales', { ascending: false }).limit(ALT_MAX + 3);
    for (const p of Array.isArray(data) ? data : []) if (!raw.has(Number(p.id))) raw.set(Number(p.id), p);
  }
  const { data: catRows } = await deps.db.from('woo_categories').select('id, name, parent_id, ar_id').limit(2000);
  const cats = new Map<number, Json>((Array.isArray(catRows) ? catRows : []).map((c: Json) => [Number(c.id), c]));
  const arIds = [...raw.values()].map((p) => Number(p.translation_ids?.ar)).filter((n) => Number.isInteger(n) && !raw.has(n));
  const arName = new Map<number, string>();
  for (let i = 0; i < arIds.length; i += 200) {
    const { data } = await deps.db.from('products').select('id, name').in('id', arIds.slice(i, i + 200));
    for (const r of Array.isArray(data) ? data : []) arName.set(Number(r.id), String(r.name ?? ''));
  }
  const vIds = [...new Set([...raw.values()].map((p) => p.vendor_id).filter(Boolean))];
  const makers = new Map<string, string>();
  if (vIds.length) {
    const { data } = await deps.db.from('vendors').select('id, name').in('id', vIds);
    for (const v of Array.isArray(data) ? data : []) makers.set(String(v.id), String(v.name ?? ''));
  }
  const products: Json = {}; const live = new Map<number, Json>();
  for (const p of raw.values()) {
    const x = protoProduct(p, arName.get(Number(p.translation_ids?.ar)), makers.get(String(p.vendor_id)) ?? '', cats);
    if (x) { products[x.id] = x; live.set(x.id, x); }
  }
  const looks: Json[] = [];
  for (const l of list) {
    if (!l.image_path) continue;
    const { data: s } = await deps.db.storage.from('imagine').createSignedUrl(String(l.image_path), SIGN_SECONDS);
    const image = isObj(s) && typeof s.signedUrl === 'string' ? s.signedUrl : null;
    const look = protoLook(l, live, image);
    if (look) looks.push(look);
  }
  // the tree: every category a product sits in, with its ancestors (names for the groups and the PDP crumbs)
  const tree: Json = {}; const used = new Set<number>();
  for (const p of live.values()) { let c = Number(p.cat); while (cats.has(c) && !used.has(c)) { used.add(c); c = Number(cats.get(c)?.parent_id) || 0; } }
  const arCat = new Map<number, string>();
  for (const c of cats.values()) if (Number.isInteger(Number(c.ar_id))) arCat.set(Number(c.id), String(cats.get(Number(c.ar_id))?.name ?? ''));
  for (const id of used) { const c: Json = cats.get(id) ?? {}; tree[id] = { id, ar: String(arCat.get(id) || c.name || '').replace(/[<>]/g, '').slice(0, 60), en: String(c.name || '').replace(/[<>]/g, '').slice(0, 60), parent: Number(c.parent_id) || 0 }; }
  return json(200, { looks, products, tree });
}

// part two: the studio's shelf — every product on sale under the home roots, the tree with kids and counts (decision 15 / phase 8)
async function shelf(deps: Deps, cfg: Json) {
  const roots = (Array.isArray(cfg.roots) ? cfg.roots : ROOTS).map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 10);
  const { data: catRows } = await deps.db.from('woo_categories').select('id, name, parent_id, ar_id').limit(3000);
  const cats = new Map<number, Json>((Array.isArray(catRows) ? catRows : []).map((c: Json) => [Number(c.id), c]));
  const kids = new Map<number, number[]>();
  for (const c of cats.values()) { const p = Number(c.parent_id) || 0; if (!kids.has(p)) kids.set(p, []); kids.get(p)!.push(Number(c.id)); }
  const under = new Set<number>(); const stack = roots.filter((r: number) => cats.has(r));
  while (stack.length) { const id = stack.pop() as number; if (under.has(id)) continue; under.add(id); for (const k of kids.get(id) ?? []) stack.push(k); }
  const raw: Json[] = [];
  const ids = [...under];
  for (let off = 0; raw.length < SHELF_MAX; off += 1000) {
    const { data, error } = await deps.db.from('products').select(P_COLS).overlaps('category_ids', ids).eq('status', 'publish').is('trashed_at', null)
      .order('id', { ascending: false }).range(off, off + 999);
    if (error) throw new Error('shelf ' + (error.code ?? ''));
    const page = Array.isArray(data) ? data : [];
    for (const p of page) if (p.lang !== 'ar') raw.push(p);
    if (page.length < 1000) break;
  }
  const arIds = raw.map((p) => Number(p.translation_ids?.ar)).filter(Number.isInteger);
  const arName = new Map<number, string>();
  for (let i = 0; i < arIds.length; i += 300) {
    const { data } = await deps.db.from('products').select('id, name').in('id', arIds.slice(i, i + 300));
    for (const r of Array.isArray(data) ? data : []) arName.set(Number(r.id), String(r.name ?? ''));
  }
  const vIds = [...new Set(raw.map((p) => p.vendor_id).filter(Boolean))];
  const makers = new Map<string, string>();
  for (let i = 0; i < vIds.length; i += 300) {
    const { data } = await deps.db.from('vendors').select('id, name').in('id', vIds.slice(i, i + 300));
    for (const v of Array.isArray(data) ? data : []) makers.set(String(v.id), String(v.name ?? ''));
  }
  const products: Json = {}; const count = new Map<number, number>();
  for (const p of raw.slice(0, SHELF_MAX)) {
    const x = protoProduct(p, arName.get(Number(p.translation_ids?.ar)), makers.get(String(p.vendor_id)) ?? '', cats);
    if (!x || x.oos) continue;
    products[x.id] = x;
    let c = Number(x.cat); const seen = new Set<number>();
    while (cats.has(c) && !seen.has(c)) { seen.add(c); count.set(c, (count.get(c) ?? 0) + 1); c = Number(cats.get(c)?.parent_id) || 0; }
  }
  const tree: Json = {};
  for (const id of under) {
    const c: Json = cats.get(id) ?? {};
    const ar = Number.isInteger(Number(c.ar_id)) ? String(cats.get(Number(c.ar_id))?.name ?? '') : '';
    tree[id] = { id, ar: String(ar || c.name || '').replace(/[<>]/g, '').slice(0, 60), en: String(c.name || '').replace(/[<>]/g, '').slice(0, 60),
      parent: Number(c.parent_id) || 0, kids: (kids.get(id) ?? []).filter((k) => under.has(k)), n: count.get(id) ?? 0 };
  }
  return json(200, { products, tree, roots: roots.filter((r: number) => tree[r]) });
}

// part two: named products in the prototype's shape (the team's panel reads its looks' pieces through this) — public fields only
async function items(deps: Deps, args: Json) {
  const ids = [...new Set((Array.isArray(args.ids) ? args.ids : []).map(Number).filter((n: number) => Number.isInteger(n) && n > 0))].slice(0, 200);
  if (!ids.length) return json(200, { products: {} });
  const { data, error } = await deps.db.from('products').select(P_COLS).in('id', ids);
  if (error) throw new Error('items ' + (error.code ?? ''));
  const raw: Json[] = Array.isArray(data) ? data : [];
  const { data: catRows } = await deps.db.from('woo_categories').select('id, name, parent_id').limit(3000);
  const cats = new Map<number, Json>((Array.isArray(catRows) ? catRows : []).map((c: Json) => [Number(c.id), c]));
  const arIds = raw.map((p) => Number(p.translation_ids?.ar)).filter(Number.isInteger);
  const arName = new Map<number, string>();
  if (arIds.length) { const { data: ar } = await deps.db.from('products').select('id, name').in('id', arIds); for (const r of Array.isArray(ar) ? ar : []) arName.set(Number(r.id), String(r.name ?? '')); }
  const vIds = [...new Set(raw.map((p) => p.vendor_id).filter(Boolean))];
  const makers = new Map<string, string>();
  if (vIds.length) { const { data: vs } = await deps.db.from('vendors').select('id, name').in('id', vIds); for (const v of Array.isArray(vs) ? vs : []) makers.set(String(v.id), String(v.name ?? '')); }
  const products: Json = {};
  for (const p of raw) { const x = protoProduct(p, arName.get(Number(p.translation_ids?.ar)), makers.get(String(p.vendor_id)) ?? '', cats); if (x) products[x.id] = x; }
  return json(200, { products });
}

// ---------------------------------------------------------------- «صمّم أوضتك»: a one-use coupon for the customer's own room
// (decision 16 — صفوت «بالظبط»): at «كمّل الشراء» the server makes a WooCommerce coupon for this room only — the tier of the lower of
// the area the customer gave and its pieces (roomPct), on these pieces only (product_ids, limit_usage_to_x_items = the pieces), one use,
// a minimum of the room's value, gone after a day. A few a caller an hour; never without WOO_PUSH_ENABLED; prices from our mirror only.
const COUPON_PER_CALLER = 6;
const COUPON_ALL = 2000;
export const ROOM_PREFIX = 'tkroom-'; // never under «takhayal-» — the team's coupons sync never lists these (security review)
async function roomCoupon(deps: Deps, req: Request, cfg: Json, args: Json) {
  const raw = Array.isArray(args.items) ? args.items : null; const area = Number(args.area);
  if (!raw || raw.length < 2 || raw.length > 20 || !(area >= 1 && area <= 500)) return json(400, { error: 'room' });
  const items: { id: number; qty: number }[] = [];
  for (const it of raw) {
    const id = Number(it?.id), qty = Number(it?.qty ?? 1);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty < 1 || qty > 9 || items.some((x) => x.id === id)) return json(400, { error: 'room' });
    items.push({ id, qty });
  }
  const sell: Json = isObj(cfg.sell) ? cfg.sell : {};
  const pct = roomPct(area, { items }, sell.discount, sell.tiers);
  if (!(pct > 0)) return json(200, { coupon: null });
  if (!deps.woo) return json(503, { error: 'unavailable' });
  const tag = await rateTag('coupon|' + callerOf(req), deps.env.IMAGINE_SALT || deps.env.SUPABASE_SERVICE_ROLE_KEY || '', cairoDay(deps.now()));
  const { data: ok, error: re } = await deps.db.rpc('imagine_rate_take', { p_tag: tag, p_max: COUPON_PER_CALLER, p_all: COUPON_ALL });
  if (re || ok !== true) return json(429, { error: 'busy' });
  const allTag = await rateTag('coupon-all', deps.env.IMAGINE_SALT || deps.env.SUPABASE_SERVICE_ROLE_KEY || '', cairoDay(deps.now())); // the coupons' own backstop
  const { data: ok2, error: re2 } = await deps.db.rpc('imagine_rate_take', { p_tag: allTag, p_max: COUPON_ALL, p_all: RATE_ALL });
  if (re2 || ok2 !== true) return json(429, { error: 'busy' });
  const { data: ps, error: pe } = await deps.db.from('products').select('id, price, status, stock_status, trashed_at').in('id', items.map((x) => x.id));
  if (pe) throw new Error('products ' + (pe.code ?? ''));
  const price = new Map<number, number>();
  for (const p of Array.isArray(ps) ? ps : []) if (p.status === 'publish' && p.stock_status !== 'outofstock' && !p.trashed_at && Number(p.price) > 0) price.set(Number(p.id), Number(p.price));
  if (items.some((x) => !price.has(x.id))) return json(400, { error: 'items' }); // every piece on sale here, or no coupon
  const total = items.reduce((t, x) => t + price.get(x.id)! * x.qty, 0);
  const w = await deps.woo();
  if (w.env.WOO_PUSH_ENABLED?.trim() !== '1') return json(503, { error: 'unavailable' });
  const code = ROOM_PREFIX + (deps.random ? deps.random() : [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('')).replace(/[^a-z0-9]/g, '').slice(0, 12);
  const expires = new Date(Date.parse(deps.now()) + 2 * 86400_000).toISOString().slice(0, 10); // the end of tomorrow — WooCommerce's date is a day
  try {
    await w.api.post('wc/v3/coupons', { code, discount_type: 'percent', amount: String(pct), individual_use: true, product_ids: items.map((x) => x.id),
      limit_usage_to_x_items: piecesOf({ items }), usage_limit: 1, usage_limit_per_user: 1, minimum_amount: String(Math.floor(total)), date_expires: expires,
      description: 'تخيّل — أوضة عميل', status: 'publish' });
  } catch (e) { console.error('imagine room_coupon: ' + errText(e)); return json(502, { error: 'unavailable' }); }
  return json(200, { coupon: code, pct });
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
    if (action === 'shelf') return await shelf(deps, cfg);
    if (action === 'items') return await items(deps, args);
    if (!cfg.on) return json(403, { error: 'off' });
    if (action === 'looks') return await looks(deps, cfg, args);
    if (action === 'catalog') return await catalog(deps, cfg);
    if (action === 'room_coupon') return await roomCoupon(deps, req, cfg, args);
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
  return { env, db: service, now: () => new Date().toISOString(), woo: async () => { const e = await vaultEnv(service, env); return { env: e, api: wooApi(e, fetch) }; } };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve((req) => handler(req, realDeps()));
