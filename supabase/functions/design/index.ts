// design: the one door of «اعمل تصميمك» (docs/superpowers/plans/2026-12-23-design-editor.md). Phase 1 — the link only: a trial design
// walks from the product to the cart, to the order, to the system. No sign-in: deployed with verify_jwt false, and the function
// (service_role) checks every call itself. Two kinds of callers:
//   the customer's page (design.ibtekr.club) — a browser on one of our own addresses (CORS; any other Origin → 403), and a design opens
//   only with its id and its long token together (we keep the token's SHA-256)
//     { action: 'start', product, variation?, lang }  → { id, no, token }        the trial copy only (DESIGN_TRIAL = 1; else 403 'off');
//                                                       a product with sizes / colours and none chosen → 409 'variation' { url } (its page)
//     { action: 'load', id, token }                   → { no, status, locked, lang, variation, product: { name, price, image, url } }
//     { action: 'to_cart', id, token }                → { url }                  the store's page + a number that works once, for 10 minutes
//   the store's own server (tools/wp-snippets/ibtekr-design.php) — signed with WOO_WEBHOOK_SECRET (x-ibtekr-time / x-ibtekr-sign)
//     every call names the site it comes from — `site: 'https://ibtekr.club'`, in the signed body — and a host that is not the linked
//     site's answers 403 'site' (a copy of the site carrying the same secret does not speak in its name)
//     { action: 'products', site }                    → { page, ids: [..] }      every id (Arabic and English) whose button is «ابدأ التصميم»
//     { action: 'cart_take', token, site }            → { design, no, lang, product, variation }
//     { action: 'lock', order, designs: [..], site }  → { locked }               the order is placed: the design cannot change any more
// The price never comes from here: the store's cart prices the product itself.
//   401 'signature' · 403 'origin' / 'off' / 'site' · 404 'product' / 'design' / 'link' · 409 'locked' · 503 'not_linked' (no store address)
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { CART_MINUTES, PAGE, cartUrl, idsOf, isId, isToken, langOf, newToken, originsOf, productIn, sameHash, siteOk, storeOk, storePage, tokenHash, wooId } from '../_shared/design.js';
import { withVault } from '../_shared/secrets.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = { env: Record<string, string | undefined>; db: Db; now: () => string };

const STORE = ['products', 'cart_take', 'lock'];
const CUSTOMER = ['start', 'load', 'to_cart'];
const BODY_MAX = 20_000;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);
const fail = (what: string, error: unknown): never => { throw new Error(what + ' ' + ((error as { code?: string })?.code ?? 'db')); };

// ---------------------------------------------------------------- reading

const DESIGN = 'id, no, design_product_id, variation_id, lang, status, token_hash, locked_at';
async function oneOf(db: Db, table: string, cols: string, col: string, value: unknown): Promise<Json | null> {
  const { data, error } = await db.from(table).select(cols).eq(col, value).maybeSingle();
  if (error) fail(table, error);
  return data ?? null;
}
async function productOf(db: Db, designProduct: string): Promise<Json | null> {
  const dp = await oneOf(db, 'design_products', 'id, product_id', 'id', designProduct);
  return dp ? await oneOf(db, 'products', 'id, name, type, price, image_url, permalink, translation_ids', 'id', dp.product_id) : null;
}
// the design this customer holds: the id finds it, the token opens it — a wrong token answers exactly like a design that does not exist
async function mine(db: Db, args: Json): Promise<Json | null> {
  if (!isId(args.id) || !isToken(args.token)) return null;
  const d = await oneOf(db, 'designs', DESIGN, 'id', args.id);
  return d && sameHash(d.token_hash, await tokenHash(args.token)) ? d : null;
}
// the product in the customer's language: its own row when the site translated it
async function shown(db: Db, product: Json, lang: string): Promise<Json> {
  const id = productIn(product, lang);
  return (id !== null && id !== Number(product.id) && await oneOf(db, 'products', 'id, name, price, image_url, permalink', 'id', id)) || product;
}

// ---------------------------------------------------------------- the customer's page

type Answer = [number, Json];

async function start({ db, env }: Deps, args: Json): Promise<Answer> {
  if (env.DESIGN_TRIAL !== '1') return [403, { error: 'off' }]; // phase 2 opens it for customers, behind Turnstile and the request limits
  const product = wooId(args.product);
  const variation = args.variation == null || args.variation === '' ? null : wooId(args.variation);
  if (product === null || (args.variation && variation === null)) return [400, { error: 'product' }];
  const { data: dp, error } = await db.rpc('design_product_of', { p_product: product });
  if (error) fail('design_product_of', error);
  const p = dp && await productOf(db, dp);
  if (!p) return [404, { error: 'product' }];
  const lang = langOf(args.lang);
  if (p.type === 'variable' && variation === null) return [409, { error: 'variation', url: storePage(env.WOO_URL, (await shown(db, p, lang)).permalink) }];
  const token = newToken();
  const { data, error: e } = await db.from('designs')
    .insert({ design_product_id: dp, variation_id: variation, lang, token_hash: await tokenHash(token) }).select('id, no').single();
  if (e) fail('designs', e);
  return [200, { id: data.id, no: Number(data.no), token }];
}

async function load({ db, env }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  const p = d && await productOf(db, d.design_product_id);
  if (!d || !p) return [404, { error: 'design' }];
  const own = await shown(db, p, d.lang);
  return [200, { no: Number(d.no), status: d.status, locked: !!d.locked_at, lang: d.lang, variation: d.variation_id ?? null,
    product: { name: own.name ?? '', price: Number(p.price) || null, image: own.image_url ?? p.image_url ?? null, url: storePage(env.WOO_URL, own.permalink) } }];
}

async function toCart({ db, env, now }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  const p = d && await productOf(db, d.design_product_id);
  if (!d || !p) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const token = newToken();
  const url = cartUrl(env.WOO_URL, (await shown(db, p, d.lang)).permalink, token);
  if (!url) return [503, { error: 'not_linked' }];
  const { error } = await db.from('design_links').insert({ hash: await tokenHash(token), design_id: d.id, kind: 'cart', expires_at: new Date(Date.parse(now()) + CART_MINUTES * 60_000).toISOString() });
  if (error) fail('design_links', error);
  return [200, { url }];
}

// ---------------------------------------------------------------- the store's server

async function products({ db, env }: Deps): Promise<Answer> {
  const { data, error } = await db.from('design_products').select('product_id').eq('active', true).limit(1000);
  if (error) fail('design_products', error);
  const ids = (data ?? []).map((r: Json) => Number(r.product_id));
  if (!ids.length) return [200, { page: env.DESIGN_PAGE || PAGE, ids: [] }];
  const { data: rows, error: e } = await db.from('products').select('id, translation_ids').in('id', ids);
  if (e) fail('products', e);
  return [200, { page: env.DESIGN_PAGE || PAGE, ids: [...new Set((rows ?? []).flatMap(idsOf))].sort((a, b) => Number(a) - Number(b)) }];
}

async function cartTake({ db }: Deps, args: Json): Promise<Answer> {
  if (!isToken(args.token)) return [404, { error: 'link' }];
  const { data: id, error } = await db.rpc('design_link_take', { p_hash: await tokenHash(args.token), p_kind: 'cart' });
  if (error) fail('design_link_take', error);
  const d = id ? await oneOf(db, 'designs', DESIGN, 'id', id) : null;
  const p = d && await productOf(db, d.design_product_id);
  if (!d || !p) return [404, { error: 'link' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  if (d.status === 'draft') {
    const { error: e } = await db.from('designs').update({ status: 'in_cart' }).eq('id', d.id).eq('status', 'draft');
    if (e) fail('designs', e);
  }
  return [200, { design: d.id, no: Number(d.no), lang: d.lang, product: productIn(p, d.lang), variation: d.variation_id ?? null }];
}

async function lock({ db, now }: Deps, args: Json): Promise<Answer> {
  const ids = [...new Set((Array.isArray(args.designs) ? args.designs : []).filter(isId))].slice(0, 100);
  if (!ids.length) return [400, { error: 'designs' }];
  const { data, error } = await db.from('designs').update({ locked_at: now() }).in('id', ids).is('locked_at', null).select('id');
  if (error) fail('designs', error);
  return [200, { locked: (data ?? []).length }];
}

// ---------------------------------------------------------------- the door

export async function handler(req: Request, deps: Deps): Promise<Response> {
  const origin = req.headers.get('origin');
  const ours = origin !== null && originsOf(deps.env).includes(origin);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin',
    ...(ours ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' } : {}) };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: ours ? 204 : 403, headers });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const raw = await req.text();
  if (raw.length > BODY_MAX) return json(413, { error: 'too_big' });
  let args: Json;
  try { args = JSON.parse(raw); } catch { return json(400, { error: 'bad_json' }); }
  const action = isObj(args) ? String(args.action ?? '') : '';
  try {
    if (STORE.includes(action)) {
      if (!await storeOk({ secret: deps.env.WOO_WEBHOOK_SECRET, time: req.headers.get('x-ibtekr-time'), sign: req.headers.get('x-ibtekr-sign'), body: raw, now: deps.now() })) return json(401, { error: 'signature' });
      // the site in the signed body must be the linked one: a copy of the site with the same secret does not speak in its name
      if (!siteOk(deps.env, args.site)) return json(403, { error: 'site' });
      return json(...(action === 'products' ? await products(deps) : action === 'cart_take' ? await cartTake(deps, args) : await lock(deps, args)));
    }
    if (!CUSTOMER.includes(action)) return json(400, { error: 'unknown_action' });
    if (!ours) return json(403, { error: 'origin' });
    return json(...(action === 'start' ? await start(deps, args) : action === 'load' ? await load(deps, args) : await toCart(deps, args)));
  } catch (e) {
    console.error('design ' + action + ': ' + errText(e));
    return json(500, { error: 'failed' });
  }
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let service: Db = null;
async function realDeps(): Promise<Deps> {
  const env = Deno.env.toObject();
  service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  return await withVault({ env, db: service, now: () => new Date().toISOString() });
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await realDeps()));
