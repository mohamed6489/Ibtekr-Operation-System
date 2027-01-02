// design: the one door of «اعمل تصميمك» (docs/superpowers/plans/2026-12-23-design-editor.md). Phase 2a — the customer's editor for the
// `full` shape: the product's configuration, a design that starts, saves by version, confirms and uploads its own photos.
// No sign-in: deployed with verify_jwt false, and the function (service_role) checks every call itself. Two kinds of callers:
//   the customer's page (design.ibtekr.club) — a browser on one of our own addresses (CORS; any other Origin → 403), and a design opens
//   only with its id and its long token together (we keep the token's SHA-256)
//     { action: 'config', product, lang }              → the product, its print areas, templates, fonts, occasions and limits
//     { action: 'start', product, variation?, lang, turnstile } → { id, no, token }   Turnstile first (403 'turnstile' { siteKey });
//                                                       the trial copy (DESIGN_TRIAL = 1) skips the check; a product with sizes / colours
//                                                       and none chosen → 409 'variation' { url } (its page)
//     { action: 'load', id, token }                    → { no, status, locked, lang, variation, area, version, doc, photos, product }
//     { action: 'save', id, token, version, area, doc } → { version }               409 'version' { version } when another tab wrote first
//     { action: 'confirm', id, token, version, notes } → { confirmed }               the copy that gets printed
//     { action: 'photo_start', id, token, mime, bytes } → { url, path }              one file, straight to its own link
//     { action: 'photo_done', id, token, path }        → { id, w, h, url }           the server reads the bytes and decides; the photo
//                                                       becomes one of the eight in the same moment it is written (migration 0333)
//     { action: 'ai_preview', id, token, pic }          → { image, left }            «شوفه بالذكاء الاصطناعي»: 429 'max' / 'day' · 403 'off'
//     { action: 'to_cart', id, token }                 → { url }                     the store's page + a number that works once, 10 minutes
//   the review's popup (the system's own address, a member's JWT, design_can('review')):
//     { action: 'team_ways', id }                      → { mail } does the order have an e-mail (never the address)
//     { action: 'team_open', id }                      → { url } the customer's page on this design, for the popup's frame (wait = team)
//     { action: 'team_send', id, via: ['wa','mail'], mail? } → { sent } a new link (or none: the design is approved already) and the message
//     { action: 'font_google', family }              → { path, family } design_can('library'): one family from Google Fonts, whole, into design-lib
//   the store's own server (tools/wp-snippets/ibtekr-design.php) — signed with WOO_WEBHOOK_SECRET (x-ibtekr-time / x-ibtekr-sign)
//     every call names the site it comes from — `site: 'https://ibtekr.club'`, in the signed body — and a host that is not the linked
//     site's answers 403 'site' (a copy of the site carrying the same secret does not speak in its name)
//     { action: 'products', site } · { action: 'cart_take', token, site } · { action: 'lock', order, designs: [..], site }
// The price never comes from here: the store's cart prices the product itself. The stored document is cleaned by
// ../_shared/design-doc.js — known kinds, bounded numbers, hex colours, our fonts, and this design's own photos only.
//   400 'doc' / 'args' · 401 'signature' · 403 'origin' / 'off' / 'site' / 'turnstile' · 404 'product' / 'design' / 'link'
//   409 'locked' / 'version' / 'variation' / 'photos' · 413 'too_big' · 429 'rate' · 503 'not_linked' (no store address)
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { doorOf } from '../_shared/store-door.js';
import { cartOk, cartSign, cartToken, CART_MINUTES, PAGE, cartUrl, idsOf, isId, isToken, langOf, lineSign, newToken, originsOf, productIn, sameHash, siteOk, storeOk, storePage, tokenHash, wooId } from '../_shared/design.js';
import { MAX_PHOTOS, answersAt, askedOf, cartLines, cleanDoc, cleanNotes, configOf, variantsOver } from '../_shared/design-doc.js';
import { designText } from '../_shared/design-msg.js';
import { called, linkFor, orderMail, pageUrl, sayDesign } from '../_shared/design-tell.ts';
import { designPaid, DESIGN_SEEN, printPaths } from '../_shared/portal.js';
import { extOf, sniffImage } from '../_shared/design-image.js';
import { DAY, MAX, PER_NET, TRIES, aiOn, makePicture, netOf, picIn } from '../_shared/design-ai.js';
import { clientIp, turnstileOk } from '../_shared/design-turnstile.js';
import { withVault } from '../_shared/secrets.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = { env: Record<string, string | undefined>; db: Db; now: () => string; fetchImpl?: typeof fetch; userId?: (jwt: string) => Promise<string | null>; userDb?: (jwt: string) => Db };

const STORE = ['products', 'cart_take', 'prices', 'lock', 'vendor_files'];
// the review's popup in the system (a member's own JWT, from the system's own address): design_can('review') answers for each call
const MEMBER = ['team_open', 'team_ways', 'team_send', 'font_google'];
const DEFAULT_APP = 'https://operation-system.ibtekr.club';
const appOrigin = (env: Record<string, string | undefined>) => { try { return new URL((env.APP_URL ?? '').trim() || DEFAULT_APP).origin; } catch { return DEFAULT_APP; } };
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,180}\.[a-z]{2,24}$/i;
const CUSTOMER = ['start', 'load', 'to_cart', 'config', 'save', 'confirm', 'photo_start', 'photo_done', 'photo_remove', 'photo_restore', 'open_link', 'ai_preview', 'preview_start', 'preview_done', 'approve_take', 'approve_decide', 'look'];
const BODY_MAX = 20_000;
const DOC_BODY_MAX = 120_000; // a design's document is the one big body this door takes
const PHOTO_MAX = 50 * 1024 * 1024;
// [calls, minutes]. A save is one change the customer made, and the page saves every 1.2 s of quiet: someone working normally for
// ten minutes makes a few hundred of them, so the save limit is far above that and the page's own retry is what keeps a broken
// connection from spending them (REVIEW items 4 and 21)
// photo_done has its own key: a photo is one upload and one finish, and counting the finish against the upload's own limit made one
// picture cost two of the forty (P3 · the photo cap)
const LIMITS = { start: [20, 60], save: [600, 60], photo: [40, 60], photo_done: [120, 60], confirm: [20, 60], preview: [40, 60], ai: [PER_NET, 1440] } as const; // [calls, minutes]
// A start from one network address: 20 an hour is nothing for the shared address a phone network gives thousands of people, so it is
// 200 while Turnstile is on, and the old 20 only where there is no Turnstile at all (REVIEW item 21)
const START_OPEN = 200;
const HEAD_BYTES = 512 * 1024; // a phone photo's EXIF can be 70 KB before the frame header: read enough to find it
// An upload that never said it was done stops counting as one of the eight after three hours. That is longer than the upload link
// itself lives (Supabase's signed upload URL is good for two hours), so a link can never outlive the row that names its file: a file
// put through it after the row was cleared would have nothing left to delete it (his note, 27 Dec).
const UNFINISHED_MINUTES = 180;
// the design's rows in all, the ones the customer deleted included: without a ceiling of its own, delete-then-upload fills the table
// for ever. 24 is three times the eight a design may hold, which is room for a customer who changes their mind twice (P3)
const MAX_PHOTO_ROWS = 24;
// an upload that has started and not finished is one of the product's photos only while it is plausibly still on its way: ten
// minutes. After that it is still a row — it counts towards the design's rows and the cleanup finds it — but it does not take a
// photo's place for three hours because a page was closed (his review of P2-fix2, point 1).
const PHOTO_HOLD_MINUTES = 10;
/** How many photo calls one design gets in the hour: forty, and four for every photo the product takes, because a forty-photo album
 *  spends delete and undo out of the same allowance and would stall halfway (his review of P2-fix2). */
const EDIT_DAYS = 30; // the edit link a cart line carries works for a month, and more than once
const photoCalls = (cap: number) => Math.max(LIMITS.photo[0], cap * 4);
/** The design's rows in all: three for every photo it may hold, and never fewer than the plan's twenty-four. */
const photoRows = (cap: number) => Math.max(MAX_PHOTO_ROWS, cap * 3);
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);
const nowIso = () => new Date().toISOString();
const fail = (what: string, error: unknown): never => { throw new Error(what + ' ' + ((error as { code?: string })?.code ?? 'db')); };

// ---------------------------------------------------------------- reading

const DESIGN = 'id, no, design_product_id, variation_id, variant_group, variant_key, lang, site, status, token_hash, locked_at, area_id, doc, doc_version, confirmed_version, confirmed_at, notes, price, preview_path, order_id, wait, asked, opened_at, copied_from, viewed_at, rule';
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

/** What a design made earlier already holds: a place, a template or a font the team closed since stays with it, and nobody else sees it. */
const holds = (d: Json | null | undefined, id: unknown): boolean => !!d && (String(d.area_id ?? '') === String(id) || JSON.stringify(d.doc ?? null).includes(`"${id}"`));
/** The settings the customer's page runs by («الإعدادات» in the system): design_page_rules(), with the page's own defaults under it. */
async function rulesOf(db: Db): Promise<Json> {
  const { data, error } = await db.rpc('design_page_rules');
  if (error && !['PGRST202', '42883'].includes(String((error as Json).code ?? ''))) fail('design_page_rules', error);
  return isObj(data) ? data : {};
}
const mbOf = (rules: Json): number => { const n = Number(rules.mb); return Number.isInteger(n) && n >= 1 && n <= 50 ? n : 20; };
const TYPE_MIME: Record<string, string> = { JPG: 'image/jpeg', PNG: 'image/png', WebP: 'image/webp' };
const mimesOf = (rules: Json): string[] => { const l = (Array.isArray(rules.types) ? rules.types : []).map((x: unknown) => TYPE_MIME[String(x)]).filter(Boolean); return l.length ? l : Object.values(TYPE_MIME); };
/** `design-lib:<path>` is how a row names a file of ours; the page gets its public address. */
const libUrl = (env: Deps['env'], path: string) => `${String(env.SUPABASE_URL ?? '').replace(/\/+$/, '')}/storage/v1/object/public/design-lib/${path}`;
const withLib = <T>(env: Deps['env'], v: T): T => { const t = JSON.stringify(v ?? null); return t.includes('design-lib:') ? JSON.parse(t.replace(/design-lib:([A-Za-z0-9._/-]+)/g, (_, p) => libUrl(env, p))) : v; };

/** The print areas of a design's product, in their own order: a piece, a face or a page each. The ones the team closed or took away are
 *  only for the design that already uses them. */
async function areasOf(db: Db, designProduct: string, d: Json | null = null): Promise<Json[]> {
  const { data, error } = await db.from('design_areas')
    .select('id, design_product_id, side, name_ar, name_en, w_mm, h_mm, clip, locked, extra_price, position, opt, opt_value, first_template, page_key, question, off, gone_at, pic, pic_w, pic_h, pic_dark, img_x, img_y, img_w, img_h')
    .eq('design_product_id', designProduct).order('position');
  if (error) fail('design_areas', error);
  return (data ?? []).filter((a: Json) => !(a.off || a.gone_at) || holds(d, a.id));
}

/** The product's own shape — the row that says how it is designed (PLAN section 3). Everything the page does differently for a
 *  t-shirt, a board or an album comes from here: no line of this function names a product. */
async function shapeOf(db: Db, designProduct: string): Promise<Json | null> {
  return await oneOf(db, 'design_products', 'id, product_id, shape, active, print, ink, ink_note, tools, copy, multi, gate, pages, photos, letters, safe, dpi, fields, name_buttons, mug, opts, layout, card_mm, threads, draw, name_box, turn, faces, note, scene, frame, ai', 'id', designProduct);
}

/** The safe margin in millimetres: the row's own finite number, and the plan's three where the row says nothing. `Number(null)` is
 *  zero and `Number(undefined)` is NaN, so neither is a number to read — the row is checked, not coalesced (REVIEW point 23). */
function safeOf(shape: Json | null): number {
  const n = Number(shape?.safe);
  return Number.isFinite(n) && n >= 0 && n <= 20 ? n : 3;
}

/** How many photos one design of this product may hold: the row's own number, and the plan's eight where the row says nothing. */
function photoCapOf(shape: Json | null): number {
  const n = Number(shape?.photos);
  return Number.isFinite(n) && n >= 1 ? Math.min(100, Math.floor(n)) : MAX_PHOTOS;
}
/** The templates this product may start from (active ones only), and their ids for the document's own check. */
async function templatesOf(db: Db, designProduct: string, d: Json | null = null): Promise<Json[]> {
  const { data: links, error } = await db.from('design_product_templates').select('template_id').eq('design_product_id', designProduct).eq('active', true).limit(500);
  if (error) fail('design_product_templates', error);
  const open = new Set((links ?? []).map((r: Json) => String(r.template_id)));
  // the ones this design was drawn on stay drawn, whatever became of them since
  const held = [...JSON.stringify(d?.doc ?? null).matchAll(/"tpl":"([a-z0-9-]{2,41})"/g)].map((m) => m[1]);
  const ids = [...new Set([...open, ...held])];
  if (!ids.length) return [];
  // the templates in the order they were made in — the prototype's own order — never in whatever order the database hands them
  // back: without it «the first template» was a different one from one call to the next, and a design opened on a different one
  // each time (REVIEW item 6). `position` is the seed's own order, and the id breaks a tie, so two calls always answer the same
  // thing whatever the database does with a query that has no order of its own
  const { data, error: e } = await db.from('design_templates')
    .select('id, name_ar, name_en, occasions, bg, artwork, artwork_over, elements, w_mm, h_mm, size_w, size_h, pinned, used_count, position, archived, gone_at, page')
    .in('id', ids);
  if (e) fail('design_templates', e);
  return (data ?? []).map((t: Json) => ({ ...t, hid: !!(t.archived || t.gone_at || !open.has(String(t.id))) })).filter((t: Json) => !t.hid || held.includes(String(t.id))).sort((a: Json, b: Json) => (Number(a.position) || 0) - (Number(b.position) || 0) || String(a.id).localeCompare(String(b.id)));
}
async function fontsOf(db: Db, d: Json | null = null): Promise<Json[]> {
  const { data, error } = await db.from('design_fonts').select('slug, name_ar, name_en, family, weight, file_path, is_default, active, source').order('position');
  if (error) fail('design_fonts', error);
  return (data ?? []).map((f: Json) => ({ ...f, hid: f.active === false })).filter((f: Json) => !f.hid || holds(d, f.slug));
}
async function occasionsOf(db: Db): Promise<Json[]> {
  const { data, error } = await db.from('design_occasions').select('slug, name_ar, name_en, starts_on, ends_on').eq('active', true).order('position');
  if (error) fail('design_occasions', error);
  return data ?? [];
}

/** One answer for a limit: a hash of the network address (never the address), or of the design for its own calls.
 *  'error' is its own answer: a limit that cannot be read is not the same as a call that may pass (REVIEW item 14). */
async function within(db: Db, key: string, action: keyof typeof LIMITS, limit: number = LIMITS[action][0]): Promise<'ok' | 'over' | 'error'> {
  const minutes = LIMITS[action][1];
  const { data, error } = await db.rpc('design_rate_take', { p_key: await tokenHash(key), p_action: action, p_limit: limit, p_minutes: minutes });
  if (error) return 'error';
  return data === false ? 'over' : 'ok';
}

/** Turnstile on every call that writes: the start, a save, and each photo. The trial copy (DESIGN_TRIAL = 1) walks past it. */
async function human(deps: Deps, args: Json, req: Request): Promise<'ok' | 'off' | 'no'> {
  if (deps.env.DESIGN_TRIAL === '1') return 'ok';
  const secret = deps.env.TURNSTILE_SECRET;
  if (!secret) return 'off';
  return await turnstileOk({ secret, token: args.turnstile, ip: clientIp(req), fetchImpl: deps.fetchImpl }) ? 'ok' : 'no';
}

// ---------------------------------------------------------------- the customer's page

type Answer = [number, Json];

/** What the page is told about a product it may design. `config` answers with it, and `load` and `start` carry it too, so the page
 *  does not spend a round trip asking for it after it already has the design (REVIEW: the load speed). */
async function configPayload({ db, env }: { db: Deps['db']; env: Deps['env'] }, args: Json, dp: string, p: Json, d: Json | null = null): Promise<Json> {
  const [areas, templates, fonts0, occasions, shape, rules] = await Promise.all([areasOf(db, dp, d), templatesOf(db, dp, d), fontsOf(db, d), occasionsOf(db), shapeOf(db, dp), rulesOf(db)]);
  // a font the team added is not in the page's own files: its address goes with it
  const fonts = fonts0.map((f) => ({ ...f, url: f.source && f.source !== 'seed' ? libUrl(env, String(f.file_path).replace(/^design-lib\//, '')) : null }));
  const lang = langOf(args.lang);
  const own = await shown(db, p, lang);
  return {
    ...withLib(env, configOf({
      product: { ...p, name: own.name ?? p.name, image_url: own.image_url ?? p.image_url, price: p.price },
      areas, templates, fonts, occasions, lang, shape: shape ?? undefined,
      limits: { photos: photoCapOf(shape), maxBytes: mbOf(rules) * 1024 * 1024, chars: Number(shape?.letters) || 60, textPx: 200, safe: safeOf(shape) }, rules,
    })),
    // «شوفه بالذكاء الاصطناعي»: picked for this product, and the tool is linked
    ai: shape?.ai === true && aiOn(env),
    // Turnstile runs on every write, not only on the start: the page asks for a token when this key is here
    turnstile: env.DESIGN_TRIAL === '1' ? null : (env.TURNSTILE_SITE_KEY || null),
  };
}

async function config(deps: Deps, args: Json): Promise<Answer> {
  const { db } = deps;
  // a design that is already here is answered by its own row: its product may have been closed since, and what it holds stays with it
  const d = await mine(db, args), its = d && await productOf(db, d.design_product_id);
  if (d && its) return [200, await configPayload(deps, args, d.design_product_id, its, d)];
  const product = wooId(args.product);
  if (product === null) return [400, { error: 'product' }];
  const { data: dp, error } = await db.rpc('design_product_of', { p_product: product });
  if (error) fail('design_product_of', error);
  const p = dp && await productOf(db, dp);
  if (!p) return [404, { error: 'product' }];
  return [200, await configPayload(deps, args, dp, p)];
}

async function start({ db, env, fetchImpl }: Deps, args: Json, req: Request): Promise<Answer> {
  const product = wooId(args.product);
  const variation = args.variation == null || args.variation === '' ? null : wooId(args.variation);
  if (product === null || (args.variation && variation === null)) return [400, { error: 'product' }];
  const rules = await rulesOf(db);
  if (rules.on === false) return [403, { error: 'off' }]; // «زرار التصميم» is off: no new design; the ones made already go on
  // the trial copy (the reviewer's) walks past the human check; a customer's page does not
  if (env.DESIGN_TRIAL !== '1') {
    const secret = env.TURNSTILE_SECRET;
    if (!secret) return [403, { error: 'off' }];
    const ok = await turnstileOk({ secret, token: args.turnstile, ip: clientIp(req), fetchImpl });
    if (!ok) return [403, { error: 'turnstile', siteKey: env.TURNSTILE_SITE_KEY || null }];
  }
  const startLimit = await within(db, clientIp(req) || 'unknown', 'start', env.TURNSTILE_SECRET ? START_OPEN : LIMITS.start[0]);
  if (startLimit === 'error') return [503, { error: 'limit' }];
  if (startLimit === 'over') return [429, { error: 'rate' }];
  const { data: dp, error } = await db.rpc('design_product_of', { p_product: product });
  if (error) fail('design_product_of', error);
  const p = dp && await productOf(db, dp);
  if (!p) return [404, { error: 'product' }];
  const lang = rules.en === false ? 'ar' : langOf(args.lang);
  if (p.type === 'variable' && variation === null) return [409, { error: 'variation', url: storePage(env.WOO_URL, (await shown(db, p, lang)).permalink) }];
  const areas = await areasOf(db, dp);
  // several variants at once: the first design of the group makes it and the next ones join it — same product, same group
  const group = typeof args.group === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(args.group) ? args.group : null;
  let variantGroup: string | null = null;
  if (group) {
    // the group is joined by a design that is already in it, proved by its own id and token: a group id on its own joins nothing
    // (REVIEW point 24), and a design of another product is not this product's group
    const mine = typeof args.id === 'string' ? args.id : '';
    const token = typeof args.token === 'string' ? args.token : '';
    if (!isId(mine) || !isToken(token)) return [400, { error: 'group' }];
    const { data: sib } = await db.from('designs').select('id, design_product_id, token_hash, variant_group').eq('id', mine).maybeSingle();
    if (!sib || sib.variant_group !== group || sib.design_product_id !== dp) return [404, { error: 'design' }];
    if (!sameHash(sib.token_hash, await tokenHash(token))) return [403, { error: 'token' }];
    variantGroup = group;
  } else if (args.multi === true) variantGroup = crypto.randomUUID();
  const token = newToken();
  const { data, error: e } = await db.from('designs')
    .insert({ design_product_id: dp, variation_id: variation, variant_group: variantGroup, lang, token_hash: await tokenHash(token), area_id: areas[0]?.id ?? null,
      // SF-037 §2: which site the customer started from. Anything but the new site's own word is the old one, and the empty case is
      // the old one too — a page that does not send it is the site that was here first
      site: args.site === 'new' ? 'new' : 'old' })
    .select('id, no').single();
  if (e) fail('designs', e);
  // the page opens on this answer alone (REVIEW: the load speed): the start carries what `load` carries for a brand-new design and
  // what `config` carries, so the two requests after it are gone — no load follows a start
  const [area0, photos] = [areas[0] ?? null, {} as Json];
  const own = await shown(db, p, lang);
  const configBody = await configPayload({ db, env }, { product, lang }, dp, p);
  return [200, {
    id: data.id, no: Number(data.no), token, group: variantGroup,
    design: {
      no: Number(data.no), status: 'draft', locked: false, lang, variation, group: variantGroup,
      area: area0 ? { id: area0.id, ar: area0.name_ar ?? '', en: area0.name_en ?? '', w: Number(area0.w_mm), h: Number(area0.h_mm), shape: area0.clip || 'rect', lock: !!area0.locked } : null,
      areas: areas.map(areaOut), version: 0, doc: null, photos,
      product: { name: own.name ?? '', price: Number(p.price) || null, image: own.image_url ?? p.image_url ?? null, url: storePage(env.WOO_URL, own.permalink) },
    },
    config: configBody,
  }];
}

/** Every design that is one of this design's own lines: the source and the rows the cart made for its variants (P5, point 5). A row
 *  holds no photo rows of its own — the pictures are the design's — so anything that reads or counts them reads them for the group. */
async function groupIds(db: Db, d: Json): Promise<string[]> {
  let group = d.variant_group ?? d.id;
  const own = [d.id];
  // «اطلب تاني»: the copy's pictures are the first design's
  if (d.copied_from) { const from = await oneOf(db, 'designs', 'id, variant_group', 'id', d.copied_from); if (from) { own.push(String(from.id)); group = from.variant_group ?? from.id; } }
  const { data, error } = await db.from('designs').select('id').eq('variant_group', group);
  if (error) fail('designs', error);
  return [...new Set([...own, ...(data ?? []).map((r: Json) => String(r.id))])];
}

/** The photos of one design that may be shown: the ones the server looked at (w known) and the customer did not delete. A row of the
 *  cart sees the design's photos, because its document names them. */
async function photosOf(db: Db, designIds: string[]): Promise<Json> {
  const rows: Json[] = [];
  for (const id of designIds) {
    const { data, error } = await db.from('design_assets').select('id, storage_path, mime, w, h').eq('design_id', id).eq('kind', 'original').not('w', 'is', null).is('removed_at', null);
    if (error) fail('design_assets', error);
    rows.push(...(data ?? []));
  }
  if (!rows.length) return {};
  const { data: links } = await db.storage.from('designs').createSignedUrls(rows.map((r: Json) => r.storage_path), 3600);
  const byPath = new Map((links ?? []).map((l: Json) => [l.path, l.signedUrl]));
  return Object.fromEntries(rows.filter((r: Json) => byPath.get(r.storage_path)).map((r: Json) => [r.id, byPath.get(r.storage_path)]));
}

/** One print area as the page reads it: its name in both languages, its millimetres, its shape, and the choice that opens it. */
const areaOut = (a: Json) => ({ id: a.id, ar: a.name_ar ?? '', en: a.name_en ?? '', w: Number(a.w_mm), h: Number(a.h_mm), shape: a.clip || 'rect', lock: !!a.locked, opt: a.opt ?? null, optValue: a.opt_value ?? null, first: a.first_template ?? null });

async function load({ db, env }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  const p = d && await productOf(db, d.design_product_id);
  if (!d || !p) return [404, { error: 'design' }];
  const own = await shown(db, p, d.lang);
  const areas = await areasOf(db, d.design_product_id, d);
  const area = areas.find((a) => a.id === d.area_id) || areas[0] || null;
  const photos = await photosOf(db, await groupIds(db, d));
  // the page asks for `config` in the same breath, so `load` does not build it again (REVIEW of p3-fix1, point 17): one request does
  // that work, and the two answers come back together
  return [200, { no: Number(d.no), status: d.status, locked: !!d.locked_at, lang: d.lang, variation: d.variation_id ?? null, group: d.variant_group ?? null,
    // an order's design that is open again: the customer's edit we asked for, or the team's own (the review's popup)
    ...(d.order_id && d.status === 'needs_changes' && ['edit', 'team'].includes(d.wait) ? { review: d.wait, asked: d.asked ?? null } : {}),
    area: area ? { id: area.id, ar: area.name_ar ?? '', en: area.name_en ?? '', w: Number(area.w_mm), h: Number(area.h_mm), shape: area.clip || 'rect', lock: !!area.locked } : null,
    areas: areas.map(areaOut), version: Number(d.doc_version) || 0, doc: d.doc ?? null, photos,
    product: { name: own.name ?? '', price: Number(p.price) || null, image: own.image_url ?? p.image_url ?? null, url: storePage(env.WOO_URL, own.permalink) } }];
}

/** One save: the document is cleaned against this design's own area, fonts, templates and photos, then the version decides. */
/** «عدّل التصميم» from the cart (P5, point 6): the edit link carries a number the store was given for one line, and the page opens
 *  that line's own variant with it. The answer is the load's own, plus a fresh token for this visit — the design's token is never
 *  handed out twice, and the edit link works again from the cart. */
// ---------------------------------------------------------------- the review's popup: a member's calls
async function member(deps: Deps, req: Request, action: string, args: Json): Promise<Answer> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  const uid = jwt && deps.userId ? await deps.userId(jwt) : null;
  if (!jwt || !uid || !deps.userDb) return [401, { error: 'unauthorized' }];
  const { data: may } = await deps.userDb(jwt).rpc('design_can', { p_what: action === 'font_google' ? 'library' : 'review' });
  if (may !== true) return [403, { error: 'forbidden' }];
  const { db } = deps;
  if (action === 'font_google') return await fontGoogle(deps, args);
  const d = isId(args.id) ? await oneOf(db, 'designs', DESIGN, 'id', args.id) : null;
  const o = d?.order_id != null ? await oneOf(db, 'orders', 'id, number, customer_name, customer_phone, status, deleted_at, archived_at, raw', 'id', d.order_id) : null;
  if (!d || !o || o.deleted_at) return [404, { error: 'design' }];
  if (action === 'team_ways') return [200, { mail: !!orderMail(o) }];
  if (action === 'team_open') {
    if (d.status !== 'needs_changes' || d.wait !== 'team' || d.locked_at) return [409, { error: 'status' }];
    return [200, { url: await pageUrl(deps.env, await productOf(deps.db, d.design_product_id), d, 'edit', await linkFor(deps.db, d, 'edit', 1, uid), '&team=1') }];
  }
  return await teamSend(deps, d, o, args, uid);
}

/** One family from Google Fonts, whole, into our own bucket: the page and the print file read it from us, never from Google. An old
 *  browser's name gets one TTF with every letter in it, instead of a woff2 cut up by alphabet. */
async function fontGoogle({ db, fetchImpl }: Deps, args: Json): Promise<Answer> {
  const family = typeof args.family === 'string' ? args.family.trim().replace(/\s+/g, ' ') : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 ]{0,60}$/.test(family)) return [400, { error: 'font' }];
  const get = fetchImpl ?? fetch, opts = () => ({ headers: { 'User-Agent': 'Mozilla/4.0' }, redirect: 'error' as const, signal: AbortSignal.timeout(15_000) });
  try {
    // the bold file where the family has one (what the popup showed), else its plain one
    const ask = (w: string) => get('https://fonts.googleapis.com/css?family=' + encodeURIComponent(family).replace(/%20/g, '+') + w, opts());
    const bold = await ask(':700'), css = bold.ok ? bold : await ask('');
    if (!css.ok) return [404, { error: 'font' }];
    const text = await css.text(), url = /src:\s*url\((https:\/\/fonts\.gstatic\.com\/[^)\s'"]+)\)/.exec(text)?.[1];
    if (!url) return [404, { error: 'font' }];
    const res = await get(url, opts());
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > FONT_MAX) return [502, { error: 'font' }];
    const bytes = new Uint8Array(await res.arrayBuffer());
    const kind = fontKind(bytes);
    if (!kind || bytes.length > FONT_MAX) return [502, { error: 'font' }];
    const path = `fonts/${family.toLowerCase().replace(/ /g, '-')}-${crypto.randomUUID().slice(0, 8)}.${kind}`;
    const { error } = await db.storage.from('design-lib').upload(path, bytes, { contentType: 'font/' + kind });
    if (error) return [503, { error: 'storage' }];
    return [200, { path: 'design-lib/' + path, family, weight: Number(/font-weight:\s*(\d{3})/.exec(text)?.[1]) || 400 }];
  } catch { return [502, { error: 'font' }]; }
}
const FONT_MAX = 10 * 1024 * 1024;
const fontKind = (b: Uint8Array): string | null => { const h = [...b.slice(0, 4)].map((x) => x.toString(16).padStart(2, '0')).join(''); return ({ '00010000': 'ttf', '74727565': 'ttf', '4f54544f': 'otf', '774f4646': 'woff', '774f4632': 'woff2' } as Record<string, string>)[h] ?? null; };

/** «عاين»: the customer looked at the design on its product. Once for a design, for the overview's own row. */
async function look({ db }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  if (!d.viewed_at && !d.locked_at) await db.rpc('design_seen', { p_id: d.id, p_hash: d.token_hash });
  return [200, { ok: true }];
}

/** The message about his design: his to edit, ours to agree to, or ours and already on its way. It goes the way every customer message
 *  goes — the customers' number on his own chat (customerSend) — and by Resend to the order's address or the one the member typed. */
async function teamSend(deps: Deps, d: Json, o: Json, args: Json, uid: string): Promise<Answer> {
  const { db, env, now } = deps;
  const kind = d.status === 'needs_changes' && d.wait === 'edit' && !d.locked_at ? 'edit' : d.status === 'needs_changes' && d.wait === 'agree' ? 'approve' : d.status === 'approved' && args.done === true ? 'done' : null;
  if (!kind) return [409, { error: 'status', status: d.status }];
  const limit = await within(db, 'team:' + d.id, 'confirm');
  if (limit !== 'ok') return limit === 'error' ? [503, { error: 'limit' }] : [429, { error: 'rate' }];
  const { data: c0 } = await db.rpc('design_cfg');
  const cfg: Json = isObj(c0) ? c0 : {}, chan: Json = isObj(cfg.chan) ? cfg.chan : {};
  const via = ['wa', 'mail'].filter((k) => (Array.isArray(args.via) ? args.via : []).includes(k) && chan[k] !== false);
  if (!via.length) return [400, { error: 'via' }];
  const typed = typeof args.mail === 'string' && EMAIL.test(args.mail.trim()) ? args.mail.trim() : '';
  const to = typed || orderMail(o);
  if (via.includes('mail') && !to && via.length === 1) return [400, { error: 'mail' }];
  const days = Math.min(60, Math.max(1, Math.floor(Number(cfg.link_days)) || 7));
  const link = kind === 'done' ? '' : await pageUrl(deps.env, await productOf(deps.db, d.design_product_id), d, kind, await linkFor(deps.db, d, kind, days, uid));
  const p = await productOf(db, d.design_product_id);
  const msg = designText({ kind, no: d.no, customer: called(o.customer_name), product: p ? (await shown(db, p, langOf(d.lang))).name : '', note: d.asked ?? '', link, days });
  if (!msg.ok) return [400, { error: msg.reason }];
  const sent = await sayDesign({ env, db, now, fetch: deps.fetchImpl ?? fetch }, o, { text: String(msg.text), subject: String(msg.subject) }, via, to);
  const went = via.filter((k) => ['sent', 'queued'].includes(sent[k]));
  if (went.length) {
    // asked again: the reminder starts over; «عدّلنا تصميمك وده اللي هيتطبع» is the approval's own message, and he is not told twice
    const { error } = await db.from('designs').update({ sent: went, sent_at: now(), opened_at: null, told: kind === 'done' ? ['ok'] : [] }).eq('id', d.id);
    if (error) fail('designs', error);
    await db.from('design_events').insert({ design_id: d.id, what: 'sent', who: uid });
  }
  return [200, { ok: went.length > 0, sent, days }];
}

/** The customer opened the link: once, for the review's «اللينك اتفتح». */
async function openedNow(deps: Deps, d: Json): Promise<void> {
  if (d.opened_at || !d.order_id || !['edit', 'agree'].includes(String(d.wait))) return;
  const { data } = await deps.db.from('designs').update({ opened_at: deps.now() }).eq('id', d.id).is('opened_at', null).select('id');
  if ((data ?? []).length) await deps.db.from('design_events').insert({ design_id: d.id, what: 'opened' });
}

/** The print files of an order's designs for the maker's dashboard on the store (Dokan) — decision 38, the portal's own rule: approved,
 *  and the money in. Signed for an hour; nothing of the customer in the answer. */
async function vendorFiles({ db }: Deps, args: Json): Promise<Answer> {
  const ids = [...new Set((Array.isArray(args.designs) ? args.designs : []).filter(isId))].slice(0, 100);
  if (!ids.length) return [400, { error: 'designs' }];
  const { data, error } = await db.from('designs').select('id, no, status, order_id, print_path, print_files, preview_path, rule').in('id', ids);
  if (error) fail('designs', error);
  const { data: c0 } = await db.rpc('design_cfg');
  const out: Json[] = [];
  for (const d of data ?? []) {
    const o = d.order_id != null ? await oneOf(db, 'orders', 'id, confirm, payment_method, raw->>date_paid_gmt, deleted_at', 'id', d.order_id) : null;
    if (o && isObj(c0)) o.after = (isObj(d.rule) && d.rule.after) || c0.after; // the rule of the day it was ordered
    const ready = !!o && !o.deleted_at && DESIGN_SEEN.includes(d.status) && designPaid(o);
    const files: Json[] = [];
    if (ready) for (const path of printPaths(d)) {
      const { data: s } = await db.storage.from('design-print').createSignedUrl(path, (isObj(c0) && Number(c0.file_min) >= 5 ? Math.min(1440, Number(c0.file_min)) : 60) * 60);
      if (s?.signedUrl) files.push({ name: path.split('/').pop(), url: s.signedUrl });
    }
    out.push({ design: d.id, no: Number(d.no), ready: ready && files.length > 0, printed: d.status === 'printed', files, image: ready ? await previewUrlOf(db, d) : null });
  }
  return [200, { designs: out }];
}

/** «عدّل التصميم»: from the cart (P5, point 6), and an order's design we asked the customer to change. The answer is the load's own,
 *  plus a fresh token for this visit — the design's token is never handed out twice, and the edit link works again. */
async function openLink(deps: Deps, args: Json): Promise<Answer> {
  const { db } = deps;
  if (!isToken(args.token)) return [404, { error: 'link' }];
  const { data: id, error } = await db.rpc('design_link_take', { p_hash: await tokenHash(args.token), p_kind: 'edit' });
  if (error) fail('design_link_take', error);
  const d = id ? await oneOf(db, 'designs', DESIGN, 'id', id) : null;
  if (!d) return [404, { error: 'link' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const token = newToken();
  const { error: e } = await db.from('designs').update({ token_hash: await tokenHash(token) }).eq('id', d.id);
  if (e) fail('designs', e);
  await openedNow(deps, d);
  const answer = await load(deps, { id: d.id, token });
  return answer[0] === 200 ? [200, { ...(answer[1] as Json), id: d.id, token }] : answer;
}

async function save(deps: Deps, args: Json, req: Request): Promise<Answer> {
  const { db } = deps;
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const who = await human(deps, args, req);
  if (who === 'off') return [403, { error: 'off' }];
  if (who === 'no') return [403, { error: 'turnstile', siteKey: deps.env.TURNSTILE_SITE_KEY || null }];
  const saveLimit = await within(db, d.id, 'save');
  if (saveLimit === 'error') return [503, { error: 'limit' }];
  if (saveLimit === 'over') return [429, { error: 'rate' }];
  const areas = await areasOf(db, d.design_product_id, d);
  if (!areas.length) return [400, { error: 'area' }];
  const [templates, fonts, assets] = await Promise.all([templatesOf(db, d.design_product_id, d), fontsOf(db, d), assetsOf(db, await groupIds(db, d))]);
  // the document is cleaned against every area the product has: one sheet for a mug, one per piece or page for everything else
  // seven variants: refused with its own error, so nothing the customer made disappears quietly (the page's own button stops at six)
  if (variantsOver(args.doc)) return [400, { error: 'variants' }];
  const shape = await shapeOf(db, d.design_product_id);
  const doc = cleanDoc(args.doc, { areas: areas.filter((a) => !answersAt(a, areas)).map((a) => ({ id: a.id, w: Number(a.w_mm), h: Number(a.h_mm) })), fonts: fonts.map((f) => f.slug), defaultFont: fonts.find((f) => f.is_default)?.slug, templates: templates.map((t) => t.id), assets, fields: shape?.fields, chars: Number(shape?.letters) || undefined,
    pages: askedOf(areas) });
  if (!doc) return [400, { error: 'doc' }];
  const version = Number(args.version);
  if (!Number.isSafeInteger(version) || version < 0) return [400, { error: 'args' }];
  const { data, error } = await db.rpc('design_save', { p_id: d.id, p_hash: d.token_hash, p_version: version, p_doc: doc });
  if (error) fail('design_save', error);
  if (!isObj(data) || data.ok !== true) {
    if (data?.reason === 'locked') return [409, { error: 'locked' }];
    if (data?.reason === 'version') return [409, { error: 'version', version: Number(data.version) || 0 }];
    return [404, { error: 'design' }];
  }
  return [200, { version: Number(data.version) }];
}

/** The photos a document may name: verified by the server, and not deleted by the customer (REVIEW items 11 and 12). */
async function assetsOf(db: Db, designIds: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const id of designIds) {
    const { data, error } = await db.from('design_assets').select('id').eq('design_id', id).not('w', 'is', null).is('removed_at', null);
    if (error) fail('design_assets', error);
    for (const r of data ?? []) out.add(String(r.id));
  }
  return out;
}

async function confirm({ db, now }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const confirmLimit = await within(db, d.id, 'confirm');
  if (confirmLimit === 'error') return [503, { error: 'limit' }];
  if (confirmLimit === 'over') return [429, { error: 'rate' }];
  const version = Number(args.version);
  if (!Number.isSafeInteger(version) || version < 0) return [400, { error: 'args' }];
  const { data, error } = await db.rpc('design_confirm', { p_id: d.id, p_hash: d.token_hash, p_version: version, p_notes: cleanNotes(args.notes) });
  if (error) fail('design_confirm', error);
  if (!isObj(data) || data.ok !== true) {
    if (data?.reason === 'locked') return [409, { error: 'locked' }];
    if (data?.reason === 'version') return [409, { error: 'version', version: Number(data.version) || 0 }];
    return [404, { error: 'design' }];
  }
  // the photos the customer deleted: the rows stayed for «تراجع», and the files go with the copy that gets printed. A row younger
  // than the upload link's own life stays marked — the link can still put a file in the bucket, and a row that is gone cannot name
  // it. And a row goes only when its file really went (his review of P2-fix2, points 2 and 3)
  // a photo the customer deleted goes, unless another line of the same design still has it in its document (P5, point 5): the rows
  // share the design's pictures, and a file deleted for one line leaves the other with a picture that is not there
  const used = await usedByOthers(db, d);
  const { data: gone } = await db.from('design_assets').select('id, storage_path, created_at').eq('design_id', d.id).not('removed_at', 'is', null);
  const mineGone = (gone ?? []).filter((r: Json) => !used.has(String(r.id)));
  const paths = d.order_id ? [] : mineGone.map((r: Json) => String(r.storage_path)).filter(Boolean); // an order's pictures stay: the reviewer compares
  if (paths.length) {
    const { error: goneErr } = await db.storage.from('designs').remove(paths);
    const old = mineGone.filter((r: Json) => String(r.created_at) < new Date(Date.parse(now()) - UNFINISHED_MINUTES * 60_000).toISOString());
    if (!goneErr && old.length) await db.from('design_assets').delete().in('id', old.map((r: Json) => r.id));
  }
  return [200, { confirmed: version, ...(data.sent ? { sent: true, team: data.team === true } : {}) }];
}

async function photoStart(deps: Deps, args: Json, req: Request): Promise<Answer> {
  const { db, env, now } = deps;
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const who = await human(deps, args, req);
  if (who === 'off') return [403, { error: 'off' }];
  if (who === 'no') return [403, { error: 'turnstile', siteKey: env.TURNSTILE_SITE_KEY || null }];
  const cap = photoCapOf(await shapeOf(db, d.design_product_id));
  const photoLimit = await within(db, d.id, 'photo', photoCalls(cap));
  if (photoLimit === 'error') return [503, { error: 'limit' }];
  if (photoLimit === 'over') return [429, { error: 'rate' }];
  const mime = String(args.mime ?? '');
  const ext = extOf(mime);
  const bytes = Number(args.bytes);
  const rules = await rulesOf(db);
  const max = Math.min(PHOTO_MAX, Number(env.DESIGN_PHOTO_MAX) || mbOf(rules) * 1024 * 1024);
  if (!ext || !mimesOf(rules).includes(mime) || !Number.isSafeInteger(bytes) || bytes <= 0 || bytes > max) return [400, { error: 'photo' }];
  // an upload that started and never said it was done (no width: the server never read its bytes) is cleared three hours later —
  // longer than the upload link itself lives. Its file goes first, and the row goes only when the file really went: a row deleted
  // on its own left the picture in the bucket for good, with nothing left to name it (REVIEW item 5, his review point 3)
  const staleBefore = new Date(Date.parse(now()) - UNFINISHED_MINUTES * 60_000).toISOString();
  const { data: stale } = await db.from('design_assets').select('id, storage_path').eq('design_id', d.id).is('w', null).lt('created_at', staleBefore);
  const stalePaths = (stale ?? []).map((r: Json) => String(r.storage_path)).filter(Boolean);
  if (stalePaths.length) {
    const { error: gone } = await db.storage.from('designs').remove(stalePaths);
    if (!gone) await db.from('design_assets').delete().in('id', (stale ?? []).map((r: Json) => r.id));
  }
  // what takes a photo's place: a picture the server has seen and the customer has not deleted, and an upload that is still on its
  // way — but only for ten minutes, so a page closed mid-upload does not hold a place for three hours
  const { data: rows, error: re } = await db.from('design_assets').select('id, w, removed_at, created_at').eq('design_id', d.id);
  if (re) fail('design_assets', re);
  const all = rows ?? [];
  const held = new Date(Date.parse(now()) - PHOTO_HOLD_MINUTES * 60_000).toISOString();
  const taken = all.filter((r: Json) => r.removed_at == null && (r.w != null || String(r.created_at) >= held)).length;
  if (taken >= cap) return [409, { error: 'photos', max: cap }];
  // the rows in all have a ceiling of their own, and it says so with its own code: «try again in a while» is the truth, and
  // «delete a photo» is not, when the design holds none (his review point 1)
  if (all.length >= photoRows(cap)) return [409, { error: 'rows' }];
  const path = `${d.id}/${crypto.randomUUID()}.${ext}`;
  const { data: signed, error } = await db.storage.from('designs').createSignedUploadUrl(path);
  if (error || !signed?.signedUrl) fail('photo_start', error);
  const { error: e } = await db.from('design_assets').insert({ design_id: d.id, storage_path: path, mime, bytes });
  if (e) fail('design_assets', e);
  return [200, { url: signed.signedUrl, path }];
}

/** The answer a photo gets once the server has looked at it: its own size, and a link for the hour. */
// the design's own picture, for the cart line, the order and the email. Thirty days: a cart can sit for a while and an email is read
// later than it is sent, and a link that has expired is a broken picture in somebody's inbox.
const PREVIEW_URL_SECONDS = 30 * 86_400;

async function previewUrlOf(db: Db, row: Json): Promise<string | null> {
  if (!row.preview_path) return null;
  const { data } = await db.storage.from('designs').createSignedUrl(String(row.preview_path), PREVIEW_URL_SECONDS);
  return data?.signedUrl ?? null;
}

async function photoShown(db: Db, row: Json): Promise<Json> {
  const { data: signed } = await db.storage.from('designs').createSignedUrl(String(row.storage_path), 3600);
  return { id: row.id, w: row.w, h: row.h, url: signed?.signedUrl ?? null };
}

/** The storage's own answer when the file is not there yet, as against the storage being down: only the first is the customer's. */
const missingInStorage = (error: unknown): boolean => {
  const e = error as { statusCode?: string | number; status?: number; message?: string } | null;
  const code = String(e?.statusCode ?? e?.status ?? '');
  return code === '404' || code === '400' || /not found|does not exist/i.test(String(e?.message ?? ''));
};

/** A file we will not keep: the file goes, the row stays — marked as gone, with no width, so it still counts towards the design's
 *  twenty-four rows and the cleanup can still find it. Deleting the row here would leave a file nobody could ever name again,
 *  because the upload link keeps working after the row is gone (his note, 27 Dec). */
async function photoRefuse(db: Db, row: Json, now: () => string): Promise<void> {
  await db.storage.from('designs').remove([String(row.storage_path)]);
  await db.from('design_assets').update({ removed_at: now(), w: null, h: null }).eq('id', row.id);
}

/** The one place a photo becomes active: the design's own row is locked while it is counted and written, so two finishes at the same
 *  moment cannot both be the eighth (P3 · the photo cap, migration 0333). */
async function photoTake(db: Db, d: Json, asset: string, size: { w?: number; h?: number } | null, max: number): Promise<{ ok: true; n: number } | { ok: false; reason: string }> {
  const { data, error } = await db.rpc('design_photo_set', { p_id: d.id, p_hash: d.token_hash, p_asset: asset,
    p_w: size?.w ?? null, p_h: size?.h ?? null, p_on: true, p_max: max });
  if (error) fail('design_photo_set', error);
  if (!isObj(data) || data.ok !== true) return { ok: false, reason: String(data?.reason ?? 'photo') };
  return { ok: true, n: Number(data.n) || 0 };
}

async function photoDone({ db, env, now }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  // the order went through: nothing about the design is the customer's any more, its half-finished uploads included
  if (d.locked_at) return [409, { error: 'locked' }];
  // a finish is its own call, and its own limit: counting it against the upload's forty made one picture cost two of them
  const doneLimit = await within(db, d.id, 'photo_done', Math.max(LIMITS.photo_done[0], photoCapOf(await shapeOf(db, d.design_product_id)) * 4));
  if (doneLimit === 'error') return [503, { error: 'limit' }];
  if (doneLimit === 'over') return [429, { error: 'rate' }];
  const path = String(args.path ?? '');
  if (!/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/.test(path) || !path.startsWith(d.id + '/')) return [400, { error: 'photo' }];
  const { data: row, error } = await db.from('design_assets').select('id, storage_path, mime, bytes, w, h').eq('design_id', d.id).eq('storage_path', path).maybeSingle();
  if (error) fail('design_assets', error);
  if (!row) return [404, { error: 'photo' }];
  // a photo the server has already looked at (its width is known) is answered as it is: the bytes are not fetched a second time
  if (row.w != null && row.h != null) return [200, await photoShown(db, row)];
  const max = Math.min(PHOTO_MAX, Number(env.DESIGN_PHOTO_MAX) || mbOf(await rulesOf(db)) * 1024 * 1024);
  // the size is in the bucket's own record of the file: a file that is not the one the page announced is refused before it is read.
  // A storage that cannot answer is not the customer's mistake, and the row is left where the cleanup can find it.
  const { data: meta, error: me } = await db.storage.from('designs').info(path);
  if (me || !meta) {
    if (me && !missingInStorage(me)) return [503, { error: 'storage' }];
    // the file has not arrived: this upload stops taking one of the product's photo places at once, and its row stays — a retry on
    // the same path takes it back through design_photo_set, which clears the mark (his review point 1)
    await db.from('design_assets').update({ removed_at: now() }).eq('id', row.id);
    return [400, { error: 'photo' }];
  }
  const size = Number(meta.size);
  if (!Number.isFinite(size) || size > max || size !== Number(row.bytes)) { await photoRefuse(db, row, now); return [400, { error: 'photo' }]; }
  const { data: blob, error: de } = await db.storage.from('designs').download(path);
  if (de || !blob) {
    if (de && !missingInStorage(de)) return [503, { error: 'storage' }];
    return [400, { error: 'photo' }];
  }
  // the real size again, from the bytes themselves: a 4000 × 3000 photo carries 72 KB of camera data before its frame header
  if (blob.size > max || blob.size !== size) { await photoRefuse(db, row, now); return [400, { error: 'photo' }]; }
  const head = new Uint8Array(await blob.slice(0, Math.min(HEAD_BYTES, blob.size)).arrayBuffer());
  const got = sniffImage(head);
  if (!got || got.mime !== row.mime) { await photoRefuse(db, row, now); return [400, { error: 'photo' }]; }
  // it becomes one of the eight in the same moment it is written, not in a second call that a ninth upload can slip between
  const took = await photoTake(db, d, String(row.id), { w: got.w, h: got.h }, photoCapOf(await shapeOf(db, d.design_product_id)));
  if (!took.ok) {
    if (took.reason === 'locked') return [409, { error: 'locked' }];
    // over the cap: the file goes and the row is marked, never deleted — the row is what still knows the file's name
    if (took.reason === 'photos') { await photoRefuse(db, row, now); return [409, { error: 'photos' }]; }
    if (took.reason === 'design') return [404, { error: 'design' }];
    return [404, { error: 'photo' }];
  }
  return [200, await photoShown(db, { ...row, w: got.w, h: got.h })];
}

/** Delete a photo: the row stays for «تراجع» and stops counting; the file goes when the design is confirmed. */
async function photoRemove({ db, now }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  // a design that was ordered is not the customer's to change any more — not its pictures either (REVIEW item 3)
  if (d.locked_at) return [409, { error: 'locked' }];
  const photoLimit = await within(db, d.id, 'photo', photoCalls(photoCapOf(await shapeOf(db, d.design_product_id))));
  if (photoLimit === 'error') return [503, { error: 'limit' }];
  if (photoLimit === 'over') return [429, { error: 'rate' }];
  const id = String(args.asset ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return [400, { error: 'photo' }];
  const { data, error } = await db.from('design_assets').update({ removed_at: now() }).eq('design_id', d.id).eq('id', id).select('id');
  if (error) fail('design_assets', error);
  if (!(data ?? []).length) return [404, { error: 'photo' }];
  return [200, { removed: id }];
}

/** Undo a delete: the same photo is the customer's again. */
async function photoRestore({ db }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const photoLimit = await within(db, d.id, 'photo', photoCalls(photoCapOf(await shapeOf(db, d.design_product_id))));
  if (photoLimit === 'error') return [503, { error: 'limit' }];
  if (photoLimit === 'over') return [429, { error: 'rate' }];
  const id = String(args.asset ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return [400, { error: 'photo' }];
  // back on the design only if it still fits: the same count as a new photo, under the same lock (P3 · the photo cap)
  const took = await photoTake(db, d, id, null, photoCapOf(await shapeOf(db, d.design_product_id)));
  if (!took.ok) {
    if (took.reason === 'locked') return [409, { error: 'locked' }];
    if (took.reason === 'photos') return [409, { error: 'photos' }];
    return [404, { error: 'photo' }];
  }
  return [200, { restored: id }];
}

/** What one line of the cart costs (P5, point 7): the product's own price plus what its choices add — a printed side's `add` and a
 *  choice's own `price`, both read from the product's rows. The browser never names a price; the store is given this one. */
function priceOf(p: Json, fields: Json, opts: Json): number {
  let total = Number(p.price) || 0;
  for (const f of Array.isArray(fields) ? fields : []) {
    if (!f || !f.key) continue;
    const val = String(opts?.[f.key] ?? '');
    if (f.check) { if (val === '1') total += Number(f.add) || 0; continue; }
    const list = f.choicesBy && f.by ? (f.choicesBy[opts?.[f.by]] || []) : (f.choices || []);
    const found = (list || []).find((c: Json) => String(c.value) === val);
    total += Number(found && found.price) || 0;
  }
  return Math.max(0, Math.round(total));
}

/** What a line's open faces cost on top of the product: the areas' own rows, and only those the document has open. */
async function extraPriceOf(db: Db, row: Json): Promise<number> {
  const v = (Array.isArray(row.doc?.variants) && row.doc.variants[0]) || {};
  const open = Array.isArray(v.order) && v.order.length ? v.order : (Array.isArray(v.areas) ? v.areas.map((a: Json) => a.id) : []);
  if (!open.length) return 0;
  // with the design itself: a face closed since is still on it, still printed, and still paid for
  const areas = await areasOf(db, row.design_product_id, row);
  return open.reduce((sum: number, id: string) => {
    const a = areas.find((x: Json) => String(x.id) === String(id));
    if (!a) fail('design_areas', { code: 'missing' }); // a face with no row has no price: no line, never a line for less
    return sum + (Number(a!.extra_price) || 0);
  }, 0);
}

/** What a line's choices are called in the customer's language, so the store can name the line it could not add («الأسود، مقاس L»). */
function labelOf(fields: Json, opts: Json, lang: string): string {
  const out: string[] = [];
  for (const f of Array.isArray(fields) ? fields : []) {
    if (!f || !f.key) continue;
    const val = String(opts?.[f.key] ?? '');
    if (!val) continue;
    if (f.check) { if (val === '1' && (f[lang === 'ar' ? 'ar' : 'en'] || f.name)) out.push(String(f[lang === 'ar' ? 'ar' : 'en'] || f.name)); continue; }
    const list = f.choicesBy && f.by ? (f.choicesBy[opts?.[f.by]] || []) : (f.choices || []);
    const found = (list || []).find((c: Json) => String(c.value) === val);
    const name = found && (found[lang === 'ar' ? 'ar' : 'en'] || found.value);
    if (name) out.push(String(name));
  }
  return out.join('، ');
}

/** A line's choices in every word the store may call them by: its variation is the one whose own values are among them. */
function wordsOf(fields: Json, opts: Json): string[][] {
  const out: string[][] = [];
  for (const f of Array.isArray(fields) ? fields : []) {
    const val = f?.key && !f.check ? String(opts?.[f.key] ?? '') : '';
    if (!val) continue;
    const found = ((f.choicesBy && f.by ? f.choicesBy[opts?.[f.by]] : f.choices) || []).find((c: Json) => String(c.value) === val) ?? {};
    out.push([...new Set([val, found.ar, found.en].filter(Boolean).map(String))]);
  }
  return out;
}

/** The photo ids the other lines of this design name in their own documents: those pictures stay, whatever this line does. */
async function usedByOthers(db: Db, d: Json): Promise<Set<string>> {
  const ids = (await groupIds(db, d)).filter((id) => id !== d.id);
  const [near, copies] = await Promise.all([db.from('designs').select('id, doc, prev_doc').in('id', [...ids, d.id]), db.from('designs').select('id, doc, prev_doc').in('copied_from', [...ids, d.id])]);
  if (near.error || copies.error) fail('designs', near.error || copies.error);
  const out = new Set<string>();
  // the other lines' drawings, and «قبل التعديل» of any of them: the reviewer still opens it
  const docs = [...(near.data ?? []), ...(copies.data ?? [])].flatMap((row: Json) => [row.id === d.id ? null : row.doc, row.prev_doc]).filter(Boolean);
  for (const doc of docs) {
    const variants = Array.isArray(doc?.variants) ? doc.variants : [];
    const sheets = variants.length ? variants.flatMap((v: Json) => (Array.isArray(v?.areas) ? v.areas : [])) : (Array.isArray(doc?.areas) ? doc.areas : [doc]);
    for (const sheet of sheets) for (const o of (Array.isArray(sheet?.objs) ? sheet.objs : [])) if (o && o.k === 'photo' && o.p) out.add(String(o.p));
  }
  return out;
}

/** The cart refuses a design nobody confirmed, or one that changed after the sentence was ticked (P5): the customer reads what
 *  they are buying, and the copy that gets printed is the one they read. */
function confirmedNow(d: Json): boolean {
  // a design that was never saved is version 0, and so is the sentence ticked on it: the moment of the confirmation is what says it
  // happened at all, and the version says it was the copy on the screen
  if (d.confirmed_at == null) return false;
  const confirmed = Number(d.confirmed_version);
  return Number.isFinite(confirmed) && confirmed >= (Number(d.doc_version) || 0);
}

/**
 * The address a design goes back to (SF-037 §2, 37.3): the settings' own `sites` for the site the design was started from, and
 * the linked store when that key is not there. The address never comes from the request — the design's row says which site it
 * was made on, and only `old` and `new` are read: a third entry in `sites` is not a way in.
 */
function storeOf(env: Deps['env'], rules: Json, site: unknown): string {
  const sites = isObj(rules?.sites) ? rules.sites : {};
  const key = site === 'new' ? 'new' : 'old';
  const one = typeof sites[key] === 'string' && /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(sites[key].replace(/\/+$/, '')) ? sites[key].replace(/\/+$/, '') : '';
  const fallback = key === 'new' ? String(env.SITE_URL ?? '') : '';
  return one || fallback || String(env.WOO_URL ?? '');
}

async function toCart({ db, env, now }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  const p = d && await productOf(db, d.design_product_id);
  if (!d || !p) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  if (!confirmedNow(d)) return [409, { error: 'confirm', version: Number(d.doc_version) || 0 }];
  // a design made several times at once is several lines of the cart (P5): one row for each variant, its own number and its own
  // document, all of them in one group. The rows are made once: the ids are kept on the design, so a second press reuses them and
  // the cart never gets the same variant twice.
  const split = cartLines(d.doc);
  if (split) {
    // one row for every variant, keyed by the variant's own id: the rows are written together in one call that locks the design's row,
    // so two presses at once make one set, and a variant keeps its own row and its own number (P5, points 1, 2, 3, 8)
    const shape = await shapeOf(db, d.design_product_id);
    const areaRows = await areasOf(db, d.design_product_id, d);
    // a face the customer opened that the product charges for (the back, the second piece): its price is the area's own row, added here
    // and nowhere in the browser (P5, point 7)
    const extraOf = (one: Json) => {
      const v = one.variants[0];
      const open = Array.isArray(v.order) && v.order.length ? v.order : (Array.isArray(v.areas) ? v.areas.map((a: Json) => a.id) : []);
      return open.reduce((sum: number, id: string) => sum + (Number(areaRows.find((a: Json) => String(a.id) === String(id))?.extra_price) || 0), 0);
    };
    const rows = [];
    for (const one of split) {
      const v = one.variants[0];
      rows.push({ key: String(v.id), doc: one, price: priceOf(p, shape?.fields as Json, v.opts || {}) + extraOf(one), hash: await tokenHash(newToken()), variation: d.variation_id ?? null });
    }
    const { data, error } = await db.rpc('design_cart_rows', { p_id: d.id, p_hash: d.token_hash, p_rows: rows });
    if (error) fail('design_cart_rows', error);
    if (!isObj(data) || data.ok !== true) {
      if (data?.reason === 'locked') return [409, { error: 'locked' }];
      if (data?.reason === 'args') return [400, { error: 'args' }];
      return [404, { error: 'design' }];
    }
  }
  const token = newToken();
  // the site the design was started from, not the site that asks now (37.3)
  const url = cartUrl(storeOf(env, await rulesOf(db), d.site), (await shown(db, p, d.lang)).permalink, token);
  if (!url) return [503, { error: 'not_linked' }];
  const { error } = await db.from('design_links').insert({ hash: await tokenHash(token), design_id: d.id, kind: 'cart', expires_at: new Date(Date.parse(now()) + CART_MINUTES * 60_000).toISOString() });
  if (error) fail('design_links', error);
  return [200, { url, ...(split ? { keys: split.map((one: Json) => String(one.variants[0].id)) } : {}) }];
}

// ---------------------------------------------------------------- the store's server

async function products({ db, env }: Deps): Promise<Answer> {
  const rules = await rulesOf(db);
  const btn = { ar: String(rules.btn_ar ?? '') || 'ابدأ التصميم', en: String(rules.btn_en ?? '') || 'Start designing' };
  if (rules.on === false) return [200, { page: env.DESIGN_PAGE || PAGE, ids: [], btn }];
  const { data, error } = await db.from('design_products').select('product_id').eq('active', true).limit(1000);
  if (error) fail('design_products', error);
  const ids = (data ?? []).map((r: Json) => Number(r.product_id));
  if (!ids.length) return [200, { page: env.DESIGN_PAGE || PAGE, ids: [], btn }];
  const { data: rows, error: e } = await db.from('products').select('id, translation_ids').in('id', ids);
  if (e) fail('products', e);
  return [200, { page: env.DESIGN_PAGE || PAGE, btn, ids: [...new Set((rows ?? []).flatMap(idsOf))].sort((a, b) => Number(a) - Number(b)) }];
}

async function cartTake({ db, env, now }: Deps, args: Json): Promise<Answer> {
  if (!isToken(args.token)) return [404, { error: 'link' }];
  const { data: id, error } = await db.rpc('design_link_take', { p_hash: await tokenHash(args.token), p_kind: 'cart' });
  if (error) fail('design_link_take', error);
  const d = id ? await oneOf(db, 'designs', DESIGN, 'id', id) : null;
  const p = d && await productOf(db, d.design_product_id);
  if (!d || !p) return [404, { error: 'link' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  // the same rule at the door the site comes through: a design that changed after it was confirmed does not enter the cart
  if (!confirmedNow(d)) return [409, { error: 'confirm' }];
  if (d.status === 'draft') {
    const { error: e } = await db.from('designs').update({ status: 'in_cart' }).eq('id', d.id).eq('status', 'draft');
    if (e) fail('designs', e);
  }
  // the cart's lines: the design and the rows of its other variants, one line each in the design's own order, each with its own number,
  // its own price and its own way back to the variant it is (P5, points 1, 6 and 7). A variant that was deleted has no row: the
  // function dropped it on the last press.
  const group = d.variant_group ?? d.id;
  const { data: made, error: madeErr } = await db.from('designs').select(DESIGN).eq('variant_group', group).not('variant_key', 'is', null).is('order_id', null);
  if (madeErr) fail('designs', madeErr);
  const rows = (made ?? []).slice().sort((a: Json, b: Json) => String(a.variant_key ?? '').localeCompare(String(b.variant_key ?? ''), 'en', { numeric: true }));
  // a design made once is one line, and it is the design itself
  if (!rows.length) rows.push(d);
  const lines = [];
  for (const row of rows) {
    // «عدّل التصميم»: a link that opens this row's own variant, good more than once and for a month (design_links kind 'edit')
    const editToken = newToken();
    const { error: linkErr } = await db.from('design_links').insert({ hash: await tokenHash(editToken), design_id: row.id, kind: 'edit', expires_at: new Date(Date.parse(now()) + EDIT_DAYS * 86_400_000).toISOString() });
    if (linkErr) fail('design_links', linkErr);
    // a design made once is one line, and its price is worked out here the same way (point 7): the number the store charges is never
    // one the browser sent
    const opts = (Array.isArray(row.doc?.variants) && row.doc.variants[0]?.opts) || {};
    const fields = (await shapeOf(db, row.design_product_id))?.fields as Json;
    // a design made once is priced here too, with the faces it opened that the product charges for
    // worked out now, for every line: a line whose design was changed from the cart has other choices than the day its row was made
    const price = priceOf(p, fields, opts) + await extraPriceOf(db, row);
    const lang = row.lang ?? d.lang;
    // SF-037: the new site's cart line carries the design AND the product and variation it rides, signed with the shop's
    // `store-design` — the price stays out of the line, because the shop works it out at the call
    const rideProduct = productIn(p, lang), rideVariation = row.variation_id ?? d.variation_id ?? null;
    const cartSig = await cartSign(env.STORE_DESIGN_SECRET ?? '', row.id, rideProduct, rideVariation);
    lines.push({ design: row.id, group: String(group), no: Number(row.no), key: row.variant_key ?? 'v1', lang, product: rideProduct,
      variation: rideVariation, price, priceSig: await lineSign(env.WOO_WEBHOOK_SECRET ?? '', row.id, price),
      cart: cartSig ? cartToken(row.id, cartSig) : null,
      opts, words: wordsOf(fields, opts), label: labelOf(fields, opts, lang), image: await previewUrlOf(db, row),
      // the page that opens it is the product's own page, so the link carries the product and the language with the number
      edit: `${env.DESIGN_PAGE || PAGE}/?edit=${editToken}&product=${productIn(p, lang)}&lang=${lang}` });
  }
  return [200, { ...lines[0], lines }];
}

/**
 * `prices` — the cart's design lines, priced at the call (SF-037 §2). One call for the whole cart, the same `priceOf` and
 * `extraPriceOf` the cart's own `cart_take` uses, so a line is worth the same in the cart and in the order. Each line carries
 * its own signed design; a line whose token is not this design on this product and this variation is `choose` (the shop asks
 * the customer to open the design), one whose design is locked, ordered or gone is `gone`, and the rest answer a number.
 * Nothing here trusts a price from the ask: the number is worked out from the rows.
 */
async function prices({ db, env }: Deps, args: Json): Promise<Answer> {
  const secret = env.STORE_DESIGN_SECRET ?? '';
  const list = Array.isArray(args.lines) ? args.lines.slice(0, 30) : [];
  const numbers: Record<string, number> = {};
  const gone: string[] = [], choose: string[] = [];
  for (const one of list) {
    if (!isObj(one)) continue;
    const token = typeof one.design === 'string' ? one.design : '';
    const at = token.indexOf('.');
    const id = at > 0 ? token.slice(0, at) : '';
    const product = Number(one.product);
    const variation = one.variation === null || one.variation === undefined || one.variation === '' ? null : Number(one.variation);
    // a token that is not this design for this product and this variation: the line is not the shop's to price
    if (!isId(id) || !(await cartOk(secret, token, product, variation))) { if (isId(id)) choose.push(id); continue; }
    const d = await oneOf(db, 'designs', DESIGN, 'id', id);
    const p = d && await productOf(db, d.design_product_id);
    if (!d || !p || d.locked_at || d.order_id) { gone.push(id); continue; }
    // a design changed after the customer's sentence is not the one they agreed to: the shop asks again
    if (!confirmedNow(d)) { choose.push(id); continue; }
    const opts = (Array.isArray(d.doc?.variants) && d.doc.variants[0]?.opts) || {};
    const fields = (await shapeOf(db, d.design_product_id))?.fields as Json;
    numbers[id] = priceOf(p, fields, opts) + await extraPriceOf(db, d);
  }
  return [200, { ok: true, prices: numbers, gone, choose }];
}

// ---------------------------------------------------------------- the customer's approval of the team's edit
// The team edits a design and sends a link; the customer opens it, looks at the design as it now stands, and says «موافق، اطبعوه» or
// «عايز أغيّر حاجة». Looking does not spend the link — only the decision does — so a customer who opens it twice is not locked out.
async function approveLinkOf({ db, now }: Deps, token: unknown): Promise<Json | null> {
  if (!isToken(token)) return null;
  const { data, error } = await db.from('design_links').select('design_id, expires_at, used_at')
    .eq('hash', await tokenHash(String(token))).eq('kind', 'approve').is('used_at', null).maybeSingle();
  if (error) fail('design_links', error);
  if (!data) return null;
  if (Date.parse(String(data.expires_at)) <= Date.parse(now())) return null;
  return data;
}

async function approveTake(deps: Deps, args: Json): Promise<Answer> {
  const { db } = deps;
  const link = await approveLinkOf(deps, args.token);
  if (!link) return [404, { error: 'link' }];
  const d = await oneOf(db, 'designs', DESIGN, 'id', link.design_id);
  const p = d && await productOf(db, d.design_product_id);
  if (!d || !p) return [404, { error: 'link' }];
  if (d.status !== 'needs_changes' || d.wait !== 'agree') return [404, { error: 'link' }];
  await openedNow(deps, d);
  const lang = d.lang ?? 'ar';
  const areas = await areasOf(db, d.design_product_id, d);
  // the page needs the same configuration it draws the customer's own design with, or the design would be drawn with somebody else's
  // fonts and somebody else's areas
  const conf = await configPayload(deps, { lang }, d.design_product_id, p, d);
  return [200, {
    no: d.no, version: Number(d.doc_version) || 0, status: d.status, lang, doc: d.doc,
    area: d.area_id ?? null, areas: areas.map(areaOut), photos: await photosOf(db, await groupIds(db, d)), asked: d.asked ?? null, product: productIn(p, lang), config: conf,
  }];
}

async function approveDecide(deps: Deps, args: Json): Promise<Answer> {
  const { db } = deps;
  if (!isToken(args.token)) return [404, { error: 'link' }];
  const decision = args.decision === 'change' ? 'change' : args.decision === 'ok' ? 'ok' : null;
  if (!decision) return [400, { error: 'args' }];
  const { data, error } = await db.rpc('design_link_decide', { p_hash: await tokenHash(String(args.token)), p_decision: decision });
  if (error) fail('design_link_decide', error);
  if (!isObj(data) || data.ok !== true) {
    const reason = String(data?.reason ?? '');
    if (reason === 'link') return [404, { error: 'link' }];
    if (reason === 'file') return [409, { error: 'file' }];
    if (reason === 'version') return [409, { error: 'version', version: Number(data?.version) || 0 }];
    if (reason === 'decision') return [400, { error: 'args' }];
    return [409, { error: 'locked' }];
  }
  return [200, { status: String(data.status ?? '') }];
}

// ---------------------------------------------------------------- the design's own picture
// The cart line, the order and the email show the design, and a picture is what they can show. The page draws it with the same
// render.js the print file uses (raster.js) and puts it here: one PNG per design, at a fixed path, so an hour of editing leaves one
// file. It is not one of the customer's photos: it takes no place among the eight, and it is not deleted with them.
const PREVIEW_MAX = 2 * 1024 * 1024;

/** Whose picture: the design's own, or the cart line's of one of its versions (`key`) — a row the last «أضف للسلة» made. */
async function pictureOf(db: Db, d: Json, key: unknown): Promise<Json | null> {
  if (key == null) return d;
  if (typeof key !== 'string' || key.length > 40) return null;
  const { data, error } = await db.from('designs').select('id, locked_at').eq('variant_group', d.variant_group ?? d.id).eq('variant_key', key).is('order_id', null).maybeSingle();
  if (error) fail('designs', error);
  return data && !data.locked_at ? data : null;
}

async function previewStart(deps: Deps, args: Json): Promise<Answer> {
  const { db } = deps;
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const limit = await within(db, d.id, 'preview', LIMITS.preview[0]);
  if (limit === 'error') return [503, { error: 'limit' }];
  if (limit === 'over') return [429, { error: 'rate' }];
  const row = await pictureOf(db, d, args.key);
  if (!row) return [404, { error: 'design' }];
  const path = `${row.id}/preview.png`;
  const { data: signed, error } = await db.storage.from('designs').createSignedUploadUrl(path, { upsert: true }); // the same file every time: the new picture takes the old one's place
  if (error || !signed?.signedUrl) fail('preview_start', error);
  return [200, { url: signed.signedUrl, path }];
}

async function previewDone({ db, env, now }: Deps, args: Json): Promise<Answer> {
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const limit = await within(db, d.id, 'preview', LIMITS.preview[0]);
  if (limit === 'error') return [503, { error: 'limit' }];
  if (limit === 'over') return [429, { error: 'rate' }];
  const path = String(args.path ?? '');
  const row = await pictureOf(db, d, args.key);
  if (!row) return [404, { error: 'design' }];
  // one path per design: a preview written anywhere else is not this design's picture
  if (path !== `${row.id}/preview.png`) return [400, { error: 'preview' }];
  const { data: meta, error: me } = await db.storage.from('designs').info(path);
  if (me || !meta) {
    if (me && !missingInStorage(me)) return [503, { error: 'storage' }];
    return [400, { error: 'preview' }];
  }
  const size = Number(meta.size);
  if (!Number.isFinite(size) || size <= 0 || size > PREVIEW_MAX) return [400, { error: 'preview' }];
  const { data: blob, error: de } = await db.storage.from('designs').download(path);
  if (de || !blob) {
    if (de && !missingInStorage(de)) return [503, { error: 'storage' }];
    return [400, { error: 'preview' }];
  }
  const head = new Uint8Array(await blob.slice(0, Math.min(HEAD_BYTES, blob.size)).arrayBuffer());
  const got = sniffImage(head);
  // the bytes have to be the picture we asked for: a PNG, and the page says how big it is
  if (!got || got.mime !== 'image/png' || blob.size !== size) return [400, { error: 'preview' }];
  const { error } = await db.from('designs').update({ preview_path: path }).eq('id', row.id);
  if (error) fail('designs', error);
  return [200, { path, w: got.w, h: got.h }];
}

/** «شوفه بالذكاء الاصطناعي» (decision 58): the page's own small picture of the design, back as a photograph. Only for a product the team
 *  picked it for, with the free tool linked; three for a design, and the day's own ceiling under what is free. Nothing is kept. */
async function aiPreview({ db, env, fetchImpl }: Deps, args: Json, req: Request): Promise<Answer> {
  if (!aiOn(env)) return [403, { error: 'off' }];
  const d = await mine(db, args);
  if (!d) return [404, { error: 'design' }];
  if (d.locked_at) return [409, { error: 'locked' }];
  const shape = await shapeOf(db, d.design_product_id);
  if (shape?.ai !== true) return [403, { error: 'off' }];
  const pic = picIn(args.pic);
  if (!pic) return [400, { error: 'pic' }];
  const who = await human({ db, env, fetchImpl } as Deps, args, req);
  if (who === 'off') return [403, { error: 'off' }];
  if (who === 'no') return [403, { error: 'turnstile', siteKey: env.TURNSTILE_SITE_KEY || null }];
  for (const [key, limit] of [['ai:' + d.id, TRIES], ['ai:' + netOf(clientIp(req)), PER_NET]] as const) {
    const left = await within(db, key, 'ai', limit);
    if (left === 'error') return [503, { error: 'limit' }];
    if (left === 'over') return [429, { error: 'day' }];
  }
  const { data: got, error } = await db.rpc('design_ai_take', { p_id: d.id, p_hash: d.token_hash, p_max: MAX, p_day: DAY });
  if (error) return [503, { error: 'limit' }];
  if (got?.ok !== true) return got?.reason === 'max' || got?.reason === 'day' ? [429, { error: got.reason }] : got?.reason === 'locked' ? [409, { error: 'locked' }] : [404, { error: 'design' }];
  const p = await productOf(db, d.design_product_id);
  const made = await makePicture({ env, pic, name: p?.name, fetchImpl });
  if (made.ok) return [200, { image: made.image, left: Number(got.left) || 0 }];
  console.error('design ai_preview: ' + made.why + ' ' + made.status);
  await db.rpc('design_ai_back', { p_id: d.id, p_hash: d.token_hash });
  return made.why === 'day' ? [429, { error: 'day' }] : [502, { error: 'ai' }];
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
  const team = origin !== null && origin === appOrigin(deps.env); // the system itself: the review's calls only
  const ours = origin !== null && originsOf(deps.env).includes(origin);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin',
    ...(ours || team ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': team ? 'authorization, x-client-info, apikey, content-type' : 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' } : {}) };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: ours || team ? 204 : 403, headers });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const raw = await req.text();
  if (raw.length > DOC_BODY_MAX) return json(413, { error: 'too_big' });
  // every call stays small except a save, whose body is the document itself, and the AI preview's small picture
  if (raw.length > BODY_MAX && !/"action"\s*:\s*"(save|ai_preview)"/.test(raw.slice(0, 200))) return json(413, { error: 'too_big' });
  let args: Json;
  try { args = JSON.parse(raw); } catch { return json(400, { error: 'bad_json' }); }
  const action = isObj(args) ? String(args.action ?? '') : '';
  try {
    if (STORE.includes(action)) {
      const oldSign = req.headers.get('x-ibtekr-sign');
      if (oldSign) {
        // the WordPress site's own signature (SF-017): its two headers, and the site named in the signed body must be the linked one
        if (!await storeOk({ secret: deps.env.WOO_WEBHOOK_SECRET, time: req.headers.get('x-ibtekr-time'), sign: oldSign, body: raw, now: deps.now() })) return json(401, { error: 'signature' });
        // a copy of the site with the same secret does not speak in its name
        if (!siteOk(deps.env, args.site)) return json(403, { error: 'site' });
      } else {
        // the new site's own signature (SF-037 §2; contract §3.2): the store door's line and headers, the store's own secret, and
        // no site row to name — the call comes from the shop's server, not from a page. The old one is removed after the move.
        const door = await doorOf(req, { secret: deps.env.STORE_DOOR_SECRET ?? '', now: Math.floor(Date.parse(deps.now()) / 1000), body: raw, action }) as { ok: boolean; status?: number; error?: string };
        if (!door.ok) return json(door.status ?? 401, { error: door.error ?? 'signature' });
      }
      return json(...(action === 'products' ? await products(deps) : action === 'cart_take' ? await cartTake(deps, args) : action === 'prices' ? await prices(deps, args) : action === 'vendor_files' ? await vendorFiles(deps, args) : await lock(deps, args)));
    }
    if (MEMBER.includes(action)) return json(...(team ? await member(deps, req, action, args) : [403, { error: 'origin' }] as Answer));
    if (!CUSTOMER.includes(action)) return json(400, { error: 'unknown_action' });
    if (!ours) return json(403, { error: 'origin' });
    if (action === 'start') return json(...await start(deps, args, req));
    if (action === 'config') return json(...await config(deps, args));
    if (action === 'load') return json(...await load(deps, args));
    if (action === 'save') return json(...await save(deps, args, req));
    if (action === 'confirm') return json(...await confirm(deps, args));
    if (action === 'approve_take') return json(...await approveTake(deps, args));
    if (action === 'approve_decide') return json(...await approveDecide(deps, args));
    if (action === 'preview_start') return json(...await previewStart(deps, args));
    if (action === 'preview_done') return json(...await previewDone(deps, args));
    if (action === 'photo_start') return json(...await photoStart(deps, args, req));
    if (action === 'photo_done') return json(...await photoDone(deps, args));
    if (action === 'photo_remove') return json(...await photoRemove(deps, args));
    if (action === 'photo_restore') return json(...await photoRestore(deps, args));
    if (action === 'open_link') return json(...await openLink(deps, args));
    if (action === 'look') return json(...await look(deps, args));
    if (action === 'ai_preview') return json(...await aiPreview(deps, args, req));
    return json(...await toCart(deps, args));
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
  return await withVault({ env, db: service, now: () => new Date().toISOString(),
    userId: async (jwt: string) => { const { data } = await service.auth.getUser(jwt); return data?.user?.id ?? null; },
    userDb: (jwt: string) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: 'Bearer ' + jwt } } }) });
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await realDeps()));
