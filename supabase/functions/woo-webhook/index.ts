// woo-webhook: WooCommerce → Postgres deliveries (deployed with verify_jwt false: the HMAC signature authenticates).
// Flow: POST only → WOO_WEBHOOK_SECRET must be set (500 otherwise, never "allow") → WooCommerce's activation ping (no
// topic header, body `webhook_id=N`, sent unsigned) gets 200 ignored with no read or write → X-WC-Webhook-Signature
// over the raw body bytes (bad or missing → 401 + a woo_sync_log error row) → JSON → idempotency: the delivery is
// claimed by inserting the woo_webhook_events row whose unique delivery_id is the key
// `<X-WC-Webhook-Delivery-ID>:<X-WC-Webhook-Signature>` — WooCommerce builds the delivery id from the webhook id and
// the current second, so two deliveries of one webhook within a second share it; the signature (the body's HMAC)
// keeps them apart while an exact replay stays a duplicate. The row starts as 'error'/'in progress' so a delivery
// that never finished is processed again if it arrives again; a duplicate of any other delivery → 200 duplicate, nothing else written; a
// duplicate whose earlier row cannot be read back → error (500); no delivery id → processed, delivery_id null (no
// dedupe) → dispatch by X-WC-Webhook-Topic: order.* (a sub-order → sub_orders only, recorded 'ignored'; a parent →
// orders + lines, then its Dokan sub-orders from wc/v3/orders?parent={id} — a failure of that list is logged, not
// fatal: the sub-orders also arrive in their own deliveries and the backup sync), product.* → products, anything else
// 'ignored' → the event row gets its status → 200 { status, id }. Headers are not signed, so the body must look like
// the topic's resource. Any thrown error: the event is marked 'error' (scrubbed text), a woo_sync_log error row is added, 500.
// The delivered order / sub-order / product row itself refused by the database (a data error: woo-write logs it per
// row) counts as an error too (500; the event reads 'error', not 'ignored' — WooCommerce never re-sends a failed
// delivery; the backup sync picks the object up again when it changes or the cursor is reset).
// woo_webhook_events.payload keeps { id, number, status, parent_id, date_modified_gmt, topic } only (no PII).
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { isSubOrder, redactPII, verifySignature } from '../_shared/woo-core.js';
import { logSync } from '../_shared/db.js';
import { vaultEnv } from '../_shared/secrets.js';
import { readStore, wooActive } from '../_shared/store/index.js';
import { WooError, errorText, makeScrubber, wooApi } from '../_shared/woo-api.js';
import { mirrorVariation, wooId, writeContext, writeOrders, writeProducts, writeSubOrders } from '../_shared/woo-write.js';
import { BALANCE_STATUSES, makersOfOrder, readBalances } from '../_shared/dokan-balances.js';

// deno-lint-ignore no-explicit-any
type Db = any;
export type Deps = { env: Record<string, string | undefined>; fetch: typeof fetch; db: Db; now: () => string };
type Body = Record<string, unknown>;
type Status = 'ok' | 'ignored';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Body => v !== null && typeof v === 'object' && !Array.isArray(v);
const scalar = (v: unknown) => (typeof v === 'number' || typeof v === 'boolean' ? v : typeof v === 'string' ? v.slice(0, 64) : null);
const header = (req: Request, name: string, max: number) => (req.headers.get(name) ?? '').trim().slice(0, max) || null;
/** The delivery's site = the linked one (host, without «www.»); no source header (an old WooCommerce) passes as before. */
export function sameSite(source: string | null, wooUrl: string): boolean {
  if (!source) return true;
  const host = (u: string) => { try { return new URL(u).host.toLowerCase().replace(/^www\./, ''); } catch { return null; } };
  const a = host(source); const b = host(wooUrl);
  return !!a && !!b && a === b;
}

// WooCommerce's ping when a webhook is saved: `webhook_id=123` (form-encoded), or the same as JSON, nothing else.
function isPing(raw: string): boolean {
  if (/^webhook_id=\d+$/.test(raw.trim())) return true;
  try {
    const body = JSON.parse(raw);
    return isObj(body) && Object.keys(body).length === 1 && 'webhook_id' in body;
  } catch {
    return false;
  }
}

const verifyFailed = (db: Db, error: string) =>
  logSync(db, { kind: 'webhook', direction: 'in', entity: 'webhook', action: 'verify', result: 'error', detail: { error } });

type Claim = { id: number } | { duplicate: true };

// Inserts the event row; on a duplicate delivery id, takes the row back only when its last attempt failed.
async function claimDelivery(db: Db, row: Body): Promise<Claim> {
  const start = { ...row, status: 'error', error: 'in progress' };
  const ins = await db.from('woo_webhook_events').insert(start).select('id').single();
  if (!ins.error) return { id: ins.data.id };
  if (ins.error.code !== '23505') throw new Error(`woo_webhook_events: ${ins.error.message}`);
  const prev = await db.from('woo_webhook_events').select('id, status').eq('delivery_id', row.delivery_id).maybeSingle();
  if (prev.error || !prev.data) throw new Error(`woo_webhook_events: duplicate delivery key, earlier row unreadable${prev.error ? ` (${prev.error.message})` : ''}`);
  if (prev.data.status !== 'error') return { duplicate: true };
  const again = await db.from('woo_webhook_events').update({ error: 'in progress (redelivery)' }).eq('id', prev.data.id);
  if (again.error) throw new Error(`woo_webhook_events: ${again.error.message}`);
  return { id: prev.data.id };
}

async function finishEvent(db: Db, id: number, patch: Body) {
  const { error } = await db.from('woo_webhook_events').update(patch).eq('id', id);
  if (error) throw new Error(`woo_webhook_events: ${error.message}`);
}

// A delivery whose own row was refused (woo-write logged the reason per row).
const refused = (what: string) => new Error(`${what}: the row was refused by the database (see woo_sync_log)`);

// the owner 18 Nov («راجع حساب المبتكر antekama»): an order (or a maker's sub-order) that closed moves the maker's Dokan balance —
// it is read now, not at the next hourly run. Best effort: a failure is logged by readBalances and never fails the delivery.
async function refreshBalances(o: Body, ctx: { db: Db; woo: ReturnType<typeof wooApi> }, deps: Deps) {
  if (!BALANCE_STATUSES.includes(String(o.status ?? ''))) return;
  try {
    const makers = await makersOfOrder(deps.db, wooId(o.id));
    if (makers.length) await readBalances({ db: deps.db, woo: ctx.woo, kind: 'webhook', now: deps.now(), scrub: ctx.woo.scrub, limit: 4 }, makers);
  } catch (e) {
    await logSync(deps.db, { kind: 'webhook', direction: 'in', entity: 'dokan_balances', entity_id: String(wooId(o.id)), action: 'stats', result: 'error', detail: { error: errorText(e, ctx.woo.scrub) } }).catch(() => {});
  }
}

async function orderDelivery(o: Body, deps: Deps): Promise<Status> {
  const ctx = await writeContext({ db: deps.db, woo: wooApi(deps.env, deps.fetch), kind: 'webhook', now: deps.now });
  if (isSubOrder(o)) {
    if ((await writeSubOrders(ctx, [o])).failed) throw refused('sub_orders');
    await refreshBalances(o, ctx, deps);
    return 'ignored'; // the maker's sub-order is mirrored; no operational status changes
  }
  const parent = await writeOrders(ctx, [o]);
  if (!parent.written.length) {
    if (parent.failed) throw refused('orders');
    return 'ignored';
  }
  let subs: unknown;
  try {
    subs = (await ctx.woo.get('wc/v3/orders', { parent: wooId(o.id), per_page: 100 })).data;
  } catch (e) {
    // The parent and its lines are written; WooCommerce never re-sends a failed delivery, so answering 500 gains nothing.
    await logSync(deps.db, { kind: 'webhook', direction: 'in', entity: 'sub_order', entity_id: String(wooId(o.id)), action: 'parent_list', result: 'error', detail: { error: errorText(e, ctx.woo.scrub) } });
    return 'ok';
  }
  const list = Array.isArray(subs) ? subs : [];
  await writeSubOrders(ctx, list);
  // a parent with no sub-orders is one maker's order — its own status moves his balance (the sub-orders send their own deliveries)
  if (!list.length) await refreshBalances(o, ctx, deps);
  return 'ok';
}

// a variation's own delivery (product.updated, type 'variation', parent_id): its row in the storefront's mirror only — the variation is
// not a product in `products`, and nothing else about it changes here (SF-005).
async function variationDelivery(p: Body, deps: Deps): Promise<Status> {
  const ctx = await writeContext({ db: deps.db, woo: wooApi(deps.env, deps.fetch), kind: 'webhook', now: deps.now });
  return (await mirrorVariation(ctx, p)) ? 'ok' : 'ignored';
}

async function productDelivery(p: Body, deps: Deps): Promise<Status> {
  const ctx = await writeContext({ db: deps.db, woo: wooApi(deps.env, deps.fetch), kind: 'webhook', now: deps.now });
  const r = await writeProducts(ctx, [p]);
  if (!r.written.length && r.failed) throw refused('products');
  return r.written.length ? 'ok' : 'ignored';
}

// the owner 20 Nov («خلي الأوردر اللي يتمسح من الموقع يتمسح من السيستم كمان»): order.deleted (the site's trash or a permanent delete —
// WooCommerce sends { id } only) hides the order here the way «مسح» does: deleted_at + the reason SITE_DELETED, and an open order turns
// «ملغي» first (the system's «مسح» cancels first too — the sales reports count a deleted order by its status); a completed or returned
// order keeps its status (its money stays counted). Only a parent order in orders: Dokan deletes and remakes sub-orders all the time
// (0079), and their ids are in sub_orders, never here. order.restored (out of the site's trash) brings back an order this hid.
export const SITE_DELETED = 'اتمسح من الموقع';
const KEEP_STATUS = ['مكتمل', 'استرجاع'];
// The topic header is not signed (only the body is): a signed body of another topic re-sent with «order.deleted» must hide nothing — so
// the site itself is asked first, and only an order it no longer has (404 / 410 / invalid id) or has in its trash is hidden here.
async function goneOnSite(id: number, deps: Deps): Promise<boolean> {
  try {
    const { data } = await wooApi(deps.env, deps.fetch).get(`wc/v3/orders/${id}`);
    return isObj(data) && data.status === 'trash';
  } catch (e) {
    if (e instanceof WooError && (e.status === 404 || e.status === 410 || (e.status === 400 && /woocommerce_rest_shop_order_invalid_id/.test(e.message)))) return true;
    throw e; // the site did not answer: the delivery fails (an error row), nothing hidden
  }
}
async function orderDeleted(id: number, deps: Deps): Promise<Status> {
  const { data: o, error } = await deps.db.from('orders').select('id, status, deleted_at').eq('id', id).maybeSingle();
  if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
  if (!o || o.deleted_at) return 'ignored';
  if (!(await goneOnSite(id, deps))) {
    await logSync(deps.db, { kind: 'webhook', direction: 'in', entity: 'order', entity_id: String(id), action: 'site_delete', result: 'skipped', detail: { reason: 'still_on_site' } });
    return 'ignored';
  }
  const patch: Body = { deleted_at: deps.now(), deleted_by: null, delete_reason: SITE_DELETED };
  if (!KEEP_STATUS.includes(String(o.status))) patch.status = 'ملغي';
  const { error: werr } = await deps.db.from('orders').update(patch).eq('id', id).is('deleted_at', null);
  if (werr) throw new Error(`orders write failed (${werr.code ?? 'error'})`);
  await logSync(deps.db, { kind: 'webhook', direction: 'in', entity: 'order', entity_id: String(id), action: 'site_delete', result: 'ok', detail: { cancelled: !!patch.status } });
  return 'ok';
}
async function orderRestored(o: Body, deps: Deps): Promise<Status> {
  const id = wooId(o.id) as number;
  if (o.status === 'trash') return 'ignored'; // the signed body itself says it is still in the trash
  const { error } = await deps.db.from('orders').update({ deleted_at: null, deleted_by: null, delete_reason: null }).eq('id', id).eq('delete_reason', SITE_DELETED);
  if (error) throw new Error(`orders write failed (${error.code ?? 'error'})`);
  return orderDelivery(o, deps); // the site's own status comes back with it
}

function dispatch(topic: string, body: unknown, deps: Deps): Promise<Status> {
  const [resource, event] = topic.split('.');
  if (!isObj(body) || wooId(body.id) === null) return Promise.resolve('ignored');
  if (resource === 'order' && event === 'deleted') return orderDeleted(wooId(body.id) as number, deps);
  if (resource === 'order' && event === 'restored' && Array.isArray(body.line_items) && !isSubOrder(body)) return orderRestored(body, deps);
  if (resource === 'order' && Array.isArray(body.line_items)) return orderDelivery(body, deps);
  if (resource === 'product' && event !== 'deleted' && !('line_items' in body) && typeof body.name === 'string') return productDelivery(body, deps);
  if (resource === 'product' && event !== 'deleted' && body.type === 'variation' && wooId(body.parent_id) !== null) return variationDelivery(body, deps);
  return Promise.resolve('ignored');
}

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const secret = deps.env.WOO_WEBHOOK_SECRET?.trim();
  if (!secret) {
    await verifyFailed(deps.db, 'not_configured');
    return json(500, { error: 'not_configured' });
  }
  const bytes = new Uint8Array(await req.arrayBuffer()); // the HMAC covers these exact bytes
  const raw = new TextDecoder().decode(bytes);
  const topic = header(req, 'x-wc-webhook-topic', 64) ?? '';
  if (!topic && isPing(raw)) return json(200, { status: 'ignored' });
  const signature = (req.headers.get('x-wc-webhook-signature') ?? '').trim();
  if (!(await verifySignature(bytes, signature, secret))) {
    await verifyFailed(deps.db, 'bad_signature');
    return json(401, { error: 'bad_signature' });
  }
  // 0127: WooCommerce is no longer the store (the admin switched to another platform) — its deliveries change nothing here
  if (!wooActive(await readStore(deps.db))) return json(200, { status: 'ignored', reason: 'store_off' });
  // data-real decision 8 (0139): the site paused or unlinked («فصل» / «إيقاف مؤقت») — its keys are gone, and its deliveries change nothing
  if (!deps.env.WOO_URL) return json(200, { status: 'ignored', reason: 'not_linked' });
  // data-real decision 10 (the switch to the live site): a delivery whose X-WC-Webhook-Source names another site (the staging's webhooks
  // still on with the same secret) changes nothing here — only the linked site's deliveries are written
  if (!sameSite(header(req, 'x-wc-webhook-source', 300), deps.env.WOO_URL)) return json(200, { status: 'ignored', reason: 'other_site' });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    await logSync(deps.db, { kind: 'webhook', direction: 'in', entity: 'webhook', action: topic || null, result: 'error', detail: { error: 'bad_json' } });
    return json(400, { error: 'bad_json' });
  }
  const b = isObj(body) ? body : {};
  const resourceId = wooId(b.id);
  const payload = redactPII({ id: scalar(b.id), number: scalar(b.number), status: scalar(b.status), parent_id: scalar(b.parent_id), date_modified_gmt: scalar(b.date_modified_gmt), topic: topic || null });
  const deliveryId = header(req, 'x-wc-webhook-delivery-id', 128);
  let eventId: number | null = null;
  try {
    const claim = await claimDelivery(deps.db, {
      delivery_id: deliveryId ? `${deliveryId}:${signature}` : null, webhook_id: header(req, 'x-wc-webhook-id', 32), topic: topic || 'unknown', resource_id: resourceId, payload,
    });
    if ('duplicate' in claim) return json(200, { status: 'duplicate' });
    eventId = claim.id;
    const status = await dispatch(topic, body, deps);
    await finishEvent(deps.db, eventId, { status, resource_id: resourceId, error: null });
    return json(200, { status, id: resourceId });
  } catch (e) {
    const message = errorText(e, makeScrubber(deps.env));
    if (eventId !== null) await finishEvent(deps.db, eventId, { status: 'error', error: message }).catch(() => {});
    await logSync(deps.db, { kind: 'webhook', direction: 'in', entity: topic.split('.')[0] || null, entity_id: resourceId === null ? null : String(resourceId), action: topic || null, result: 'error', detail: { error: message } });
    return json(500, { error: 'processing_failed' });
  }
}

// ---------------------------------------------------------------- runtime wiring

let service: Db = null;
async function realDeps(): Promise<Deps> {
  const raw = Deno.env.toObject();
  service ??= createClient(raw.SUPABASE_URL ?? '', raw.SUPABASE_SERVICE_ROLE_KEY ?? '', { auth: { persistSession: false, autoRefreshToken: false } });
  const env = await vaultEnv(service, raw); // the keys written from the settings page win over the Supabase secrets (0056)
  return { env, fetch: globalThis.fetch, db: service, now: () => new Date().toISOString() };
}

// Serve only as the entry point (the Supabase Edge Runtime defines EdgeRuntime); importing the module (tests) does not.
if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await realDeps()));
