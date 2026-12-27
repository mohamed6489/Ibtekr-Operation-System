// imagine: the one door of the public page «تخيّل مع ابتكر» (docs/superpowers/plans/2026-12-23-imagine.md, phase 1). No sign-in:
// deployed with verify_jwt false; the function (service_role) reads the published looks and the products' public fields only, signs the
// pictures of the private bucket «imagine» for an hour, and counts anonymous events. Every call passes the request limit first
// (imagine_rate_take on a salted hash of the caller — the address itself is never stored).
//   POST { action: 'config' }                                   → { on: false } | { on: true, rooms, styles, colors, budgets, fashion, home?, site?, pics }
//   POST { action: 'looks', room, styles?, colors?, budget? }   → { looks: [publicLook] } (the room's published looks, best fit first)
//   POST { action: 'catalog' }                                  → { looks: [protoLook], products: { id: protoProduct }, tree } (part two — the prototype's shape)
//   POST { action: 'shelf' }                                    → { products, tree, roots } (the studio's shelf: every product on sale under the home roots)
//   POST { action: 'items', ids: [≤200], over? }                → { products, alias?, tree? } (named products in the prototype's shape — the team's panel; over =
//                                                                  the popup over a product's page: an Arabic page's number answers with its piece, alias = { arId: id },
//                                                                  the places it stands in, and a few on sale of the same kind)
//   shelf / items answer with the page off too (public product fields only — the team builds looks before the page opens)
//   POST { action: 'track', kind, key? }                        → { ok }
//   429 { error: 'busy' } over the limit · 403 { error: 'off' } when the page is off (looks / track)
//   GET ?buttons=1                                              → { on: false } | { on: true, look, both, room, piece } (decision 34: which product pages carry
//                                                                  «ابني أوضتك» / «جرّبها في أوضتك» — one answer for the whole store, kept ten minutes by the browser)
//   GET ?seller=<product>&lang=ar|en                            → { on: false } | { on: true, say, line, voice, ready, eta } («البائع الذكي», docs/superpowers/plans/
//                                                                  2026-12-26-smart-seller.md task 2: the seller's words, the piece's line, made for him or
//                                                                  ready and when it arrives — public words only, kept an hour by the browser; a caller's limit)
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import '../_shared/seller-line.js';
import '../_shared/seller-say.js';
import '../_shared/seller-voice.js';
import '../_shared/notif-catalog.js';
import { delayRules, leadBy } from '../_shared/delay.js';
import { HOME_ROOTS, arabicOf, buttonList, buttonsOf, catsOf, cleanQuery, homePics, isTwin, protoLook, protoProduct, publicItem, publicLook, rankLooks, rateTag, scoreLook, smallOf, trackInput } from '../_shared/imagine.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = { env: Record<string, string | undefined>; db: Db; now: () => string; fetch?: typeof fetch };

const ACTIONS = ['config', 'looks', 'catalog', 'shelf', 'items', 'track'];
const SHELF_MAX = 3000; // the studio's whole shelf (the prototype's 1,024 + room to grow)
const ALT_MAX = 4; // in-stock alternatives per piece (same category)
const ALIKE_MAX = 10; // of the same kind as the piece a popup was opened on
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);
const SIGN_SECONDS = 6 * 3600; // a picture's link
const SIGN_KEEP = 3 * 3600_000; // … handed out again while it has half its life left
const CATALOG_KEEP = 120_000; // the catalogue is remembered two minutes (until the team saves something — imagine_public's stamp)
const SHELF_KEEP = 600_000;
const BTN_NEAR = 60_000; // the buttons' answer is given again as it is for a minute; and made again from the products every half an hour
const BTN_KEEP = 30 * 60_000;
const RATE_MAX = 300; // requests an hour from one caller
const RATE_ALL = 20000; // requests an hour from everyone together (the backstop)
const LOOKS_MAX = 60;

const cairoDay = (iso: string) => new Date(Date.parse(iso) + 2 * 3600_000).toISOString().slice(0, 10); // the tag's day only (a day's drift is harmless)
export { callerOf, ipKey } from '../_shared/caller.ts';
import { callerOf } from '../_shared/caller.ts';

// decision 24: the pictures' links in one call, and the same link for hours — a visitor who comes back has the picture already, and
// Storage is not asked again for every visitor of the site's banner. A file that is not there has no link.
const links = new Map<string, { url: string; until: number }>();
async function signAll(deps: Deps, paths: (string | null)[]): Promise<Map<string, string>> {
  const now = Date.parse(deps.now()); const out = new Map<string, string>(); const want: string[] = [];
  for (const p of new Set(paths)) { if (!p) continue; const hit = links.get(p); if (hit && hit.until > now) out.set(p, hit.url); else want.push(p); }
  for (let i = 0; i < want.length; i += 100) {
    const { data } = await deps.db.storage.from('imagine').createSignedUrls(want.slice(i, i + 100), SIGN_SECONDS);
    for (const r of Array.isArray(data) ? data : []) {
      if (!isObj(r) || r.error || typeof r.signedUrl !== 'string' || !r.signedUrl || typeof r.path !== 'string') continue;
      out.set(r.path, r.signedUrl); links.set(r.path, { url: r.signedUrl, until: now + SIGN_KEEP });
    }
  }
  if (links.size > 500) for (const [k, v] of links) if (v.until <= now) links.delete(k);
  return out;
}
// an answer asked by every visitor, made once: under its key (what it was made from) for `ms`; one that failed is forgotten
const memory = new WeakMap<Db, Map<string, { key: string; until: number; body: Promise<Json> }>>();
async function remembered(deps: Deps, name: string, key: string | null, ms: number, make: () => Promise<Json>): Promise<Json> {
  if (key === null) return await make();
  if (!memory.has(deps.db)) memory.set(deps.db, new Map());
  const kept = memory.get(deps.db)!; const now = Date.parse(deps.now()); const hit = kept.get(name);
  if (hit && hit.key === key && hit.until > now) return await hit.body;
  const body = make(); kept.set(name, { key, until: now + ms, body });
  try { return await body; } catch (e) { if (kept.get(name)?.body === body) kept.delete(name); throw e; }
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

// part two: the whole catalogue in the prototype's shape (decisions 13 / 20)
const P_COLS = 'id, name, type, lang, price, regular_price, image_url, permalink, status, stock_status, trashed_at, translation_ids, category_ids, attrs, vendor_id';
const inBits = <T>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
// the site's tree (the mirror's own names are the English ones; `ar` = the Arabic, from arabicCats)
async function tree(deps: Deps): Promise<Map<number, Json>> {
  const { data } = await deps.db.from('woo_categories').select('id, name, parent_id, ar_id').limit(3000);
  return new Map<number, Json>((Array.isArray(data) ? data : []).map((c: Json) => [Number(c.id), c]));
}
const word = (s: unknown) => String(s ?? '').replace(/&amp;/g, '&').replace(/[<>]/g, '').trim().slice(0, 60);
const nodeOf = (id: number, cats: Map<number, Json>, ar: Json) => { const c: Json = cats.get(id) ?? {}; const en = word(c.name); return { id, ar: word(ar[String(c.ar_id)]) || en, en, parent: Number(c.parent_id) || 0 }; };
// product rows → the page's pieces (protoProduct): the Arabic copy's name and page, the maker's public name, the place in the tree; a row
// that is not on sale, or that the store has joined to another product's Arabic page, is left out
async function pieces(deps: Deps, rows: Json[], cats: Map<number, Json>, roots: number[]): Promise<Json[]> {
  const ar = new Map<number, Json>(rows.map((p) => [Number(p.id), p])), makers = new Map<string, string>();
  const arIds = [...new Set(rows.map((p) => Number(p.translation_ids?.ar)).filter((n) => Number.isInteger(n) && n > 0 && !ar.has(n)))];
  const vIds = [...new Set(rows.map((p) => p.vendor_id).filter(Boolean))];
  await Promise.all([
    ...inBits(arIds, 300).map(async (ids) => { const { data } = await deps.db.from('products').select('id, name, status, stock_status, price, regular_price, image_url').in('id', ids); for (const r of Array.isArray(data) ? data : []) ar.set(Number(r.id), r); }),
    ...inBits(vIds, 300).map(async (ids) => { const { data } = await deps.db.from('vendors').select('id, name').in('id', ids); for (const v of Array.isArray(data) ? data : []) makers.set(String(v.id), String(v.name ?? '')); }),
  ]);
  return rows.map((p) => protoProduct(p, arabicOf(p, ar.get(Number(p.translation_ids?.ar))), makers.get(String(p.vendor_id)) ?? '', cats, roots)).filter(Boolean) as Json[];
}
// the categories' Arabic names: this system keeps the English ones only, so they come from the store's own public list — asked once a day
// and kept (sync_state «imagine_cats_ar» — names only); a store that does not answer is asked again after an hour, the English name meanwhile
const CATS_KEY = 'imagine_cats_ar'; const CATS_KEEP = 24 * 3600_000; const CATS_RETRY = 3600_000;
async function arabicCats(deps: Deps, site: string | null): Promise<Json> {
  const now = Date.parse(deps.now()); let kept: Json = {};
  try { const { data } = await deps.db.from('sync_state').select('value').eq('key', CATS_KEY).maybeSingle(); if (isObj(data) && isObj(data.value)) kept = data.value; } catch { kept = {}; }
  const names = isObj(kept.names) ? kept.names : {};
  if (!site || now - (Date.parse(kept.at) || 0) < CATS_KEEP || now - (Date.parse(kept.tried) || 0) < CATS_RETRY) return names;
  const ask = async (): Promise<Json> => {
    const out: Json = {}; let full = false;
    try {
      for (let page = 1; page <= 6 && !full; page++) {
        const res = await (deps.fetch ?? fetch)(site + '/ar/wp-json/wc/store/v1/products/categories?per_page=100&page=' + page, { signal: AbortSignal.timeout(6000) });
        const list = res.ok ? await res.json() : null; if (!Array.isArray(list)) break;
        for (const c of list) if (Number.isInteger(c?.id)) out[String(c.id)] = word(c.name);
        full = list.length < 100;
      }
    } catch { full = false; }
    const next = full && Object.keys(out).length ? { at: deps.now(), names: out } : { ...kept, tried: deps.now() };
    await deps.db.from('sync_state').upsert({ key: CATS_KEY, value: next }, { onConflict: 'key' });
    return isObj(next.names) ? next.names : {};
  };
  if (!Object.keys(names).length) return await ask();
  const later = ask().catch(() => ({})); // the names of yesterday now, today's for the next visitor
  try { (globalThis as Json).EdgeRuntime?.waitUntil?.(later); } catch { /* not on the platform */ }
  return names;
}
const siteOf = (rows: Json[]): string | null => { for (const p of rows) { try { const u = new URL(String(p.permalink ?? '')); if (u.protocol === 'https:') return u.origin; } catch { /* the next one */ } } return null; };
async function catalog(deps: Deps, cfg: Json): Promise<Json> {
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
  const [cats] = await Promise.all([tree(deps), read([...pieceIds])]);
  const roots = rootsOf(cfg);
  // the alternatives: products on sale in the category the piece stands in (catsOf), in stock, not already in a look
  const firstCats = [...new Set([...raw.values()].map((p) => catsOf(p.category_ids, cats, roots)[0]).filter(Number.isInteger))] as number[];
  for (let i = 0; i < Math.min(60, firstCats.length); i += 8) { // eight at a time (one after the other the page waited seconds for them)
    const got = await Promise.all(firstCats.slice(i, Math.min(60, i + 8)).map((c) => deps.db.from('products').select(P_COLS).contains('category_ids', [c])
      .eq('status', 'publish').eq('stock_status', 'instock').is('trashed_at', null).order('total_sales', { ascending: false }).limit(ALT_MAX + 3)));
    for (const { data } of got) for (const p of Array.isArray(data) ? data : []) if (!isTwin(p) && !raw.has(Number(p.id))) raw.set(Number(p.id), p);
  }
  const [list2, ar] = await Promise.all([pieces(deps, [...raw.values()], cats, roots), arabicCats(deps, siteOf([...raw.values()]))]);
  const products: Json = {}; const live = new Map<number, Json>();
  for (const x of list2) { products[x.id] = x; live.set(x.id, x); }
  const looks: Json[] = [];
  const url = await signAll(deps, list.flatMap((l) => (l.image_path ? [String(l.image_path), smallOf(String(l.image_path))] : [])));
  for (const l of list) {
    if (!l.image_path) continue;
    const look = protoLook(l, live, url.get(String(l.image_path)) ?? null, url.get(smallOf(String(l.image_path)) ?? '') ?? null);
    if (look) looks.push(look);
  }
  return { looks, products, tree: placesOf([...live.values()], cats, ar) };
}
// the tree: every category a piece stands in, with the ones above it
function placesOf(list: Json[], cats: Map<number, Json>, ar: Json): Json {
  const nodes: Json = {}; const used = new Set<number>();
  for (const p of list) for (let c of (p.cats ?? [p.cat]) as number[]) while (cats.has(c) && !used.has(c)) { used.add(c); c = Number(cats.get(c)?.parent_id) || 0; }
  for (const id of used) nodes[id] = nodeOf(id, cats, ar);
  return nodes;
}

// part two: the studio's shelf — every product on sale under the home roots, the tree with kids and counts (decision 15 / phase 8)
const rootsOf = (cfg: Json): number[] => (Array.isArray(cfg.roots) ? cfg.roots : HOME_ROOTS).map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 10);
// the places under some of the tree's, with who is right under whom
function below(cats: Map<number, Json>, from: number[]): { under: Set<number>; kids: Map<number, number[]> } {
  const kids = new Map<number, number[]>();
  for (const c of cats.values()) { const p = Number(c.parent_id) || 0; if (!kids.has(p)) kids.set(p, []); kids.get(p)!.push(Number(c.id)); }
  const under = new Set<number>(); const stack = from.filter((r: number) => cats.has(r));
  while (stack.length) { const id = stack.pop() as number; if (under.has(id)) continue; under.add(id); for (const k of kids.get(id) ?? []) stack.push(k); }
  return { under, kids };
}
async function shelf(deps: Deps, cfg: Json): Promise<Json> {
  const roots = rootsOf(cfg);
  const cats = await tree(deps);
  const { under, kids } = below(cats, roots);
  const raw: Json[] = [];
  const ids = [...under];
  for (let off = 0; raw.length < SHELF_MAX; off += 1000) {
    const { data, error } = await deps.db.from('products').select(P_COLS).overlaps('category_ids', ids).eq('status', 'publish').is('trashed_at', null)
      .order('id', { ascending: false }).range(off, off + 999);
    if (error) throw new Error('shelf ' + (error.code ?? ''));
    const page = Array.isArray(data) ? data : [];
    for (const p of page) if (!isTwin(p)) raw.push(p);
    if (page.length < 1000) break;
  }
  const [list, ar] = await Promise.all([pieces(deps, raw.slice(0, SHELF_MAX), cats, roots), arabicCats(deps, siteOf(raw))]);
  const products: Json = {}; const count = new Map<number, number>();
  for (const x of list) {
    if (x.oos) continue;
    products[x.id] = x;
    const seen = new Set<number>(); // once in every place it stands, and above it
    for (let c of (x.cats ?? [x.cat]) as number[]) while (cats.has(c) && !seen.has(c)) { seen.add(c); count.set(c, (count.get(c) ?? 0) + 1); c = Number(cats.get(c)?.parent_id) || 0; }
  }
  const nodes: Json = {};
  for (const id of under) nodes[id] = { ...nodeOf(id, cats, ar), kids: (kids.get(id) ?? []).filter((k) => under.has(k)), n: count.get(id) ?? 0 };
  return { products, tree: nodes, roots: roots.filter((r: number) => nodes[r]) };
}

// the page's settings as the visitor gets them: the lists, the home page's words, and the links of its own pictures (decision 28)
async function publicConfig(deps: Deps, cfg: Json): Promise<Json> {
  if (!cfg.on) return { on: false };
  const { stamp: _stamp, looks_n: _n, buttons: _b, ...rest } = cfg; // the buttons are the store's pages' (GET ?buttons=1), not this page's
  const paths = homePics(cfg.home); const pics: Json = {};
  if (paths.length) {
    const url = await signAll(deps, paths.flatMap((p: string) => [p, smallOf(p)]));
    for (const p of paths) { const u = url.get(p); if (u) pics[p] = { l: u, s: url.get(smallOf(p) ?? '') ?? u }; }
  }
  return { ...rest, fashion: cfg.fashion === 'hidden' ? 'hidden' : 'soon', pics };
}

// part two: named products in the prototype's shape (the team's panel reads its looks' pieces through this) — public fields only. The popup
// over a product's page of the store knows that page's number alone: the Arabic page's (its own product, a copy — isTwin) answers with the
// piece it copies, named in `alias`; and over: true adds what that popup shows without the whole shelf: the places the piece stands in (where
// it goes in a room is read from them) and a few on sale of its kind, to try in the same photo
async function items(deps: Deps, args: Json, cfg: Json) {
  const ids = [...new Set((Array.isArray(args.ids) ? args.ids : []).map(Number).filter((n: number) => Number.isInteger(n) && n > 0))].slice(0, 200) as number[];
  if (!ids.length) return json(200, { products: {} });
  const read = async (want: number[]): Promise<Json[]> => {
    const { data, error } = await deps.db.from('products').select(P_COLS).in('id', want);
    if (error) throw new Error('items ' + (error.code ?? ''));
    return Array.isArray(data) ? data : [];
  };
  const raw = await read(ids); const alias: Json = {};
  for (const p of raw) if (isTwin(p)) alias[Number(p.id)] = Number(p.translation_ids.en);
  const more = [...new Set(Object.values(alias) as number[])].filter((i) => !raw.some((p) => Number(p.id) === i));
  if (more.length) raw.push(...await read(more));
  const cats = await tree(deps), roots = rootsOf(cfg), over = args.over === true;
  const at = over && raw.length ? catsOf((raw.find((p) => !isTwin(p)) ?? raw[0]).category_ids, cats, roots)[0] : undefined;
  if (at) {
    const { data } = await deps.db.from('products').select(P_COLS).contains('category_ids', [at]).eq('status', 'publish').eq('stock_status', 'instock').is('trashed_at', null)
      .order('total_sales', { ascending: false }).limit(ALIKE_MAX * 2);
    raw.push(...(Array.isArray(data) ? data : []).filter((p: Json) => !isTwin(p) && !raw.some((x) => Number(x.id) === Number(p.id))).slice(0, ALIKE_MAX));
  }
  const products: Json = {}; const list = await pieces(deps, raw, cats, roots);
  for (const x of list) products[x.id] = x;
  return json(200, { products, ...(Object.keys(alias).length ? { alias } : {}), ...(over ? { tree: placesOf(list, cats, await arabicCats(deps, siteOf(raw))) } : {}) });
}

// decision 34: which of the store's product pages carry the two buttons. Asked by every product page of the store (once in ten minutes for a
// visitor — his browser keeps it), so it costs a visitor nothing: no caller's limit to take, nothing written, the same answer for a minute;
// the list itself is made when the team's words or «open» change and twice an hour (a product added, sold out, moved), and kept in
// sync_state so an instance that has just started does not read the products again. Only the places that carry a button are read.
const BTN_KEY = 'imagine_buttons'; const BTN_COLS = 'id, lang, status, stock_status, trashed_at, translation_ids, category_ids, image_url';
async function buttons(deps: Deps): Promise<Json> {
  const cfg = await config(deps); if (cfg.on !== true) return { on: false }; // the page is off: a button would open nothing
  const b = buttonsOf(cfg.buttons); if (!b.on) return { on: false };
  const open = cfg.room_open === true, roots = rootsOf(cfg), now = Date.parse(deps.now());
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([b, open, roots]))));
  const key = [...sum.subarray(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const { data: was } = await deps.db.from('sync_state').select('value').eq('key', BTN_KEY).maybeSingle(); const v: Json = isObj(was) && isObj(was.value) ? was.value : {};
  if (v.key === key && isObj(v.body) && now - (Date.parse(v.at) || 0) < BTN_KEEP) return v.body;
  const cats = await tree(deps); const yes = (m: Json) => Object.keys(m).filter((k) => m[k] !== 'none').map(Number);
  const under = [...below(cats, b.all !== 'none' ? roots : yes(b.cats)).under]; const rows = new Map<number, Json>();
  const add = (data: unknown) => { for (const p of Array.isArray(data) ? data : []) rows.set(Number(p.id), p); return Array.isArray(data) ? data.length : 0; };
  for (let off = 0; under.length && off < SHELF_MAX * 2; off += 1000) {
    const { data, error } = await deps.db.from('products').select(BTN_COLS).overlaps('category_ids', under).eq('status', 'publish').is('trashed_at', null)
      .order('id', { ascending: false }).range(off, off + 999);
    if (error) throw new Error('buttons ' + (error.code ?? '')); if (add(data) < 1000) break;
  }
  const byId = async (ids: number[]) => { for (const x of await Promise.all(inBits(ids.filter((i) => Number.isInteger(i) && i > 0 && !rows.has(i)), 300).map((w) => deps.db.from('products').select(BTN_COLS).in('id', w)))) { if (x.error) throw new Error('buttons ' + (x.error.code ?? '')); add(x.data); } };
  await byId(yes(b.products)); await byId([...rows.values()].map((p) => Number(p.translation_ids?.ar))); // the Arabic pages of the same pieces
  const body = buttonList(cfg.buttons, [...rows.values()], cats, open, roots) as Json;
  await deps.db.from('sync_state').upsert({ key: BTN_KEY, value: { key, at: deps.now(), body } }, { onConflict: 'key' });
  return body;
}
async function buttonsAnswer(deps: Deps): Promise<Response> {
  try {
    const body = await remembered(deps, 'buttons', 'one', BTN_NEAR, () => buttons(deps));
    const res = json(200, body); res.headers.set('Cache-Control', 'public, max-age=' + (body.on ? 600 : 120)); return res;
  } catch (e) { console.error('imagine buttons: ' + errText(e)); return json(500, { error: 'failed' }); }
}

// «البائع الذكي» (task 2): one small answer for a product's page, the same for every visitor of it — the browser keeps it an hour. The
// settings «seller» and the delivery rules are read once a minute; the line is the team's kept one while its fingerprint matches the
// product's data (seller-line.js), else the system's own from the data. Nothing about a visitor reaches here, and nothing is written.
// deno-lint-ignore no-explicit-any
const G = globalThis as any;
const SELLER_COLS = 'id, name, lang, status, stock_status, stock_quantity, trashed_at, translation_ids, category_ids, attrs, brand_ids, vendor_id';
const SELLER_NEAR = 60_000;
async function sellerCfg(deps: Deps): Promise<Json> {
  const { data, error } = await deps.db.from('settings').select('section, data').in('section', ['seller', 'notif_eta', 'makers']);
  if (error) throw new Error('settings ' + (error.code ?? ''));
  const by: Json = {}; for (const r of Array.isArray(data) ? data : []) by[r.section] = isObj(r.data) ? r.data : {};
  return { say: G.IBSellerSay.clean(by.seller), eta: by.notif_eta ?? {}, delay: delayRules(isObj(by.makers) ? by.makers.delay : null) };
}
// the delivery's words in both languages — the Arabic is the alerts' own (etaOf); the English the same numbers
function etaWords(days: number, eta: Json, today: string): Json {
  const C = G.IBNotifCatalog; const c = C.etaCfgOf(eta); const ar = String(C.etaOf(days, eta, today) ?? '');
  if (c.mode === 'date') return { ar, en: ar };
  const from = days + c.ship; return { ar, en: c.span > 0 ? from + ' to ' + (from + c.span) + ' working days' : from + ' working days' };
}
async function seller(deps: Deps, id: number, lang: string): Promise<Json> {
  const cfg = await remembered(deps, 'seller-cfg', 'one', SELLER_NEAR, () => sellerCfg(deps));
  if (!cfg.say.on) return { on: false };
  const say = cfg.say; const one = async (pid: number) => { const { data } = await deps.db.from('products').select(SELLER_COLS).eq('id', pid).maybeSingle(); return isObj(data) ? data : null; };
  let base = await one(id);
  if (base && isTwin(base)) base = (await one(Number(base.translation_ids.en))) ?? base; // the Arabic page: its piece
  if (!base || base.status !== 'publish' || base.trashed_at) return { on: true, say, line: null, voice: null };
  const arId = Number(base.translation_ids?.ar); const ar = Number.isInteger(arId) && arId > 0 && arId !== Number(base.id) ? await one(arId) : null;
  const [lineQ, brandQ, leadQ, makerQ, cats] = await Promise.all([
    deps.db.from('product_seller_lines').select('ar, en, basis').eq('product_id', base.id).maybeSingle(),
    (Array.isArray(base.brand_ids) && base.brand_ids.length ? deps.db.from('woo_brands').select('id, name').in('id', base.brand_ids.slice(0, 10)) : Promise.resolve({ data: [] })),
    deps.db.from('product_lead_days').select('days').eq('product_id', base.id).maybeSingle(),
    (base.vendor_id ? deps.db.from('vendors').select('lead_days').eq('id', base.vendor_id).maybeSingle() : Promise.resolve({ data: null })),
    tree(deps),
  ]);
  const rootName = (c: number) => { const seen = new Set<number>(); let x = c, name = ''; while (cats.has(x) && !seen.has(x)) { seen.add(x); name = String(cats.get(x)?.name ?? ''); x = Number(cats.get(x)?.parent_id) || 0; } return name; };
  const best = G.IBSellerLine.bestOf((Array.isArray(base.category_ids) ? base.category_ids : []).map((c: number) => rootName(Number(c))));
  const brand = (Array.isArray(brandQ.data) ? brandQ.data : []).map((b: Json) => String(b.name ?? '')).filter(Boolean);
  const KEYS = ['colors', 'size', 'material', 'style']; const own: Json = isObj(base.attrs) ? base.attrs : {}; const tr: Json = isObj(ar?.attrs) ? ar.attrs : {};
  const arAttrs: Json = {}; for (const k of KEYS) { const v = Array.isArray(tr[k]) && tr[k].length ? tr[k] : own[k]; if (Array.isArray(v) && v.length) arAttrs[k] = v; } // as the system's page (products.js)
  const L = G.IBSellerLine;
  const factsAr = L.factsOf({ name: ar?.name || base.name, attrs: arAttrs, brand, best }); const factsEn = L.factsOf({ name: base.name, attrs: own, brand, best });
  const row: Json | null = isObj(lineQ.data) ? lineQ.data : null; const en = lang === 'en';
  const stale = !!(row && row.basis && row.basis !== L.basisOf(factsAr)); // the fingerprint is the Arabic facts', as the page saved it
  const kept = row && !stale ? String((en ? row.en : row.ar) || '') : '';
  const line = kept || L.autoLine(en ? factsEn : factsAr, en ? 'en' : 'ar');
  const ready = base.stock_status === 'instock' && Number(base.stock_quantity) > 0; // the store holds pieces of it now
  const days = leadBy(leadQ.data?.days ?? null, makerQ.data?.lead_days ?? null, cfg.delay);
  const voice = await voiceLink(deps, base.id, en ? 'en' : 'ar', line, say);
  return { on: true, say, line, voice, ready, eta: ready ? null : etaWords(days, cfg.eta, cairoDay(deps.now())) };
}
// the line's own audio (Safwat 27 Dec — brief-azure-voice.md §3): a signed link of the file `seller-voice` made, and only when that file
// is of the exact words this answer carries and the exact voice — an edited line or a changed voice answers null and is made again.
// The bucket is private and the link lives six hours: longer than the answer's own hour, so a cached answer never carries a dead link.
const VOICE_SIGN_SECONDS = 6 * 3600;
async function voiceLink(deps: Deps, pid: number, lang: string, text: string, say: Json): Promise<string | null> {
  const V = G.IBSellerVoice;
  if (!V || !V.mayVoice(say) || !text) return null;
  const voice = V.voiceFor(lang, say);
  const { data } = await deps.db.from('seller_voice').select('text_hash, voice, path').eq('product_id', pid).eq('lang', lang).maybeSingle();
  const row = isObj(data) ? data : null;
  if (!row || String(row.text_hash) !== V.textHash(lang, text, voice) || String(row.voice) !== voice) return null;
  const { data: sign } = await deps.db.storage.from('seller-voice').createSignedUrl(String(row.path), VOICE_SIGN_SECONDS);
  return sign && sign.signedUrl ? String(sign.signedUrl) : null;
}
async function sellerAnswer(req: Request, deps: Deps, q: URLSearchParams): Promise<Response> {
  const id = Number(q.get('seller')); const lang = q.get('lang') === 'en' ? 'en' : 'ar';
  if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'seller' });
  try {
    const tag = await rateTag(callerOf(req), deps.env.IMAGINE_SALT || deps.env.SUPABASE_SERVICE_ROLE_KEY || '', cairoDay(deps.now()));
    const { data: ok, error: re } = await deps.db.rpc('imagine_rate_take', { p_tag: tag, p_max: RATE_MAX, p_all: RATE_ALL });
    if (re) throw new Error('rate ' + (re.code ?? ''));
    if (ok !== true) return json(429, { error: 'busy' });
    const body = await seller(deps, id, lang);
    const res = json(200, body); res.headers.set('Cache-Control', 'public, max-age=' + (body.on ? 3600 : 600)); return res;
  } catch (e) { console.error('imagine seller: ' + errText(e)); return json(500, { error: 'failed' }); }
}

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET' && new URL(req.url).searchParams.get('buttons') === '1') return await buttonsAnswer(deps);
  if (req.method === 'GET' && new URL(req.url).searchParams.has('seller')) return await sellerAnswer(req, deps, new URL(req.url).searchParams);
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
    if (action === 'config') return json(200, await publicConfig(deps, cfg));
    if (action === 'shelf') return json(200, await remembered(deps, 'shelf', cfg.stamp ? rootsOf(cfg).join(',') : null, SHELF_KEEP, () => shelf(deps, cfg)));
    if (action === 'items') return await items(deps, args, cfg);
    if (!cfg.on) return json(403, { error: 'off' });
    if (action === 'looks') return await looks(deps, cfg, args);
    if (action === 'catalog') return json(200, await remembered(deps, 'catalog', cfg.stamp ? cfg.stamp + ':' + cfg.looks_n : null, CATALOG_KEEP, () => catalog(deps, cfg)));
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
