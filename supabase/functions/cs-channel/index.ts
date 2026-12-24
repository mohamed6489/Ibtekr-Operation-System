// cs-channel: the Meta channel (Messenger + Instagram) of customer service — phase 6.2, decisions 10–15 of
// docs/superpowers/plans/2026-11-02-phase-6-customer-service.md. Deployed with verify_jwt false; it authenticates each request itself:
//   GET  ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…   Meta's webhook verification (META_VERIFY_TOKEN) → the challenge.
//   POST with X-Hub-Signature-256 and no Authorization              a webhook delivery: HMAC-SHA256 of the raw body with META_APP_SECRET
//        (constant-time compare; a bad one is 401 + a cs_channel_events row), then the entries become our rows: a customer's message
//        → the contact (cs_contacts by PSID / IGSID; a new customer `channel` named from the profile) → the conversation (one per
//        user and channel; «مستنية ردنا» again when it was closed / waiting) → an `in` message (mid as external_id: a redelivery is
//        a duplicate, ignored); an echo (a reply sent from Meta's inbox) → an `out` message without an author; delivery / read
//        receipts → the `out` messages' delivery; a Facebook feed comment or an Instagram comment → a `comments` conversation per
//        (post × commenter) with the comment as an `in` message (the page's own comment: an echo). Only the linked page's entries
//        (its id or its Instagram account's id) are read — nothing before a page is linked. Always 200 after the signature
//        (Meta resends on anything else) except a database failure (500 → Meta retries); the delivery is summarised in
//        cs_channel_events (counts, an error code — never a text, a name or a token).
//   POST { action, … } with a member's Authorization: Bearer <jwt>:
//     status           (cs.view ≠ N) → the channels' state; the admin also: configured (the app secrets), redirect, webhook_url, page.
//     connect_start    (the admin) { channel } → the Facebook dialog url (the nine scopes, or a Facebook Login for Business configuration), a state kept ten minutes in cs_oauth_states.
//     connect_callback (the admin) { code, state } → the state spent, the code → a long-lived user token → /me/accounts: one page →
//                      linked now; several → { result: 'choose', pages } with the candidates kept in Vault for connect_pick.
//     connect_pick     (the admin) { page_id } → the candidate linked.
//                      Linking = POST /{page}/subscribed_apps (SUBSCRIBED_FIELDS) + the page (token, Instagram account) in Vault
//                      (0035 cs_secret_set «meta_pages») + cs_channels messenger connected (instagram too when the page has an
//                      Instagram account) + activity_log cs.channel.connect.
//     disconnect       (the admin) → DELETE subscribed_apps (best effort), the secret removed, both channels disconnected.
//     send             (cs.reply, on a conversation the member sees — cs.view F, or P and assigned to them — and their own row unless
//                      the admin) { message_id } → the member's queued `out` message sent: a DM through the Send API (RESPONSE), a
//                      comments conversation's reply through POST /{comment}/comments (Facebook) or /replies (Instagram) on the last
//                      incoming comment → delivery sent + Meta's id; a refusal → delivery failed + meta.error (a code) and 502.
//     comment_private  (cs.reply) { message_id } → the queued message as a private reply to the last incoming comment (opens a DM).
//     comment_hide     (cs.reply) { conversation_id } → the last incoming comment hidden + an `event` message.
//     comments_delete  (cs.manage F, 29 Nov) { conversation_ids ≤ 25 } → each thread's comments deleted on Facebook / Instagram, then
//                      off the inbox (0176 cs_comments_drop) → { deleted, comments, failed }.
//     comments_pull    (the admin by hand; the cron every minute with X-Sync-Secret) → the last 30 days of comments (29 Nov).
//     dms_pull         (the admin by hand; the cron every minute with X-Sync-Secret — 0181) → the page's Instagram DMs read from
//                      the Conversations API through the webhook's own path (30 Nov, docs/superpowers/plans/2026-11-30-ig-dms-pull.md):
//                      the conversations updated since the last run, the first run the last 30 days (older than 24 hours = history).
//     meta_pull        (the cron every 5 minutes with X-Sync-Secret — usage plan decision 23) → comments_pull and dms_pull side by side
//                      in one call: one secret check, one read of the page's token and one read of the two pulls' states (each pull
//                      keeps its own rules, state, summary row and answer — { comments, dms }; one falling over never stops the other).
// Secrets: META_APP_ID, META_APP_SECRET, META_VERIFY_TOKEN (Supabase secrets — the owner sets them); META_LOGIN_CONFIG_ID (the
// Facebook Login for Business configuration of a Business app — the dialog then takes config_id instead of the scopes) and
// META_REDIRECT_URI optional.
// Errors: 400 bad_request { field }, 401 unauthorized / bad_signature, 403 verify_failed, 404 not_found, 409 not_queued, 502 graph
// codes, 503 not_configured / not_linked. Nothing here logs a token, a message's text or a phone.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import {
  DEFAULT_NAME, SUBSCRIBED_FIELDS, authUrl, businessIdsOf, subscribedFieldsOf, mergePages, permissionsOf, tokenlessCount, commentThreadId, graphErrorCode, graphPath, hideBody, igProbeOf, pagesOf, parseWebhook, privateReplyBody, profileHandle, profileName, publicPages,
  sendBody, statusAfterIn, tokenScopesOf, commentsProbeOf, waProbeOf, pulledComments, PULL_WINDOW_MS, DEEP_CAPS, postsOf, postOf, attachmentBody, attachmentKind,
  nextPageUrl, moreCommentsOf, deleteTargetsOf, goneCode, COMMENT_ID_RE, igDmEvents, DM_AUTO_MS } from '../_shared/cs-channel.js';
import { arInboundSafe } from '../_shared/ar-run.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = {
  env: Record<string, string | undefined>; db: Db; now: () => string;
  userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null>;
  fetch?: typeof fetch;
};

const ACTIONS = ['status', 'connect_start', 'connect_callback', 'connect_pick', 'disconnect', 'send', 'comment_private', 'comment_hide', 'comments_pull', 'comments_delete', 'dms_pull'];
const CRON_ACTIONS = ['comments_pull', 'dms_pull', 'meta_pull']; // the sync secret runs the pulls only (meta_pull = both — decision 23)
const REDIRECT_DEFAULT = 'https://operation-system.ibtekr.club/meta-callback.html';
const STATE_MINUTES = 10;
const GRAPH_MS = 15_000;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const UUID = /^[0-9a-f-]{36}$/i;
const redirectUri = (env: Deps['env']) => { const v = (env.META_REDIRECT_URI ?? '').trim(); return /^https:\/\/[^\s]+$/.test(v) ? v : REDIRECT_DEFAULT; };
const appOf = (env: Deps['env']) => { const id = (env.META_APP_ID ?? '').trim(); const secret = (env.META_APP_SECRET ?? '').trim(); return /^\d{5,30}$/.test(id) && secret.length >= 16 ? { id, secret } : null; };
const loginConfig = (env: Deps['env']) => { const v = (env.META_LOGIN_CONFIG_ID ?? '').trim(); return /^\d{5,30}$/.test(v) ? v : null; }; // Facebook Login for Business
const webhookUrl = (env: Deps['env']) => (env.SUPABASE_URL ?? '').replace(/\/$/, '') + '/functions/v1/cs-channel';
export function randomText(bytes = 32) { const a = new Uint8Array(bytes); crypto.getRandomValues(a); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }

// ---------------------------------------------------------------- the signature of a delivery (constant time over the hex digests)

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function verifySignature(bytes: Uint8Array, header: string, secret: string): Promise<boolean> {
  const given = /^sha256=([0-9a-f]{64})$/i.exec(header.trim())?.[1]?.toLowerCase();
  if (!given) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, bytes as BufferSource));
  let diff = want.length ^ given.length;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (given.charCodeAt(i) || 0);
  return diff === 0;
}
export async function signBody(bytes: Uint8Array, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return 'sha256=' + hex(await crypto.subtle.sign('HMAC', key, bytes as BufferSource));
}

// ---------------------------------------------------------------- Graph (the page token in the header, never in a url or a log)

class GraphError extends Error { constructor(public code: string, public status: number | null = null) { super(code); this.name = 'GraphError'; } }
type Page = { id: string; name: string; token: string; ig: { id: string; username: string | null } | null };
type Secret = { page?: Page | null; candidates?: Page[]; linked_by?: string; linked_at?: string };

async function graph(deps: Deps, method: 'GET' | 'POST' | 'DELETE', url: string, opts: { token?: string | null; body?: Json; form?: Record<string, string>; timeoutMs?: number } = {}): Promise<Json> {
  const f = deps.fetch ?? fetch; const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? GRAPH_MS);
  const headers: Record<string, string> = { accept: 'application/json' };
  if (opts.token) headers.authorization = 'Bearer ' + opts.token;
  let body: string | undefined;
  if (opts.form) { headers['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(opts.form).toString(); }
  else if (opts.body) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.body); }
  let res: Response;
  try { res = await f(url, { method, headers, body, signal: ctl.signal, redirect: 'manual' }); }
  catch (e) { throw new GraphError((e as Error)?.name === 'AbortError' ? 'graph_timeout' : 'graph_network'); }
  finally { clearTimeout(timer); }
  let out: unknown = null;
  try { out = await res.json(); } catch { out = null; }
  if (!res.ok) throw new GraphError(graphErrorCode(out), res.status);
  return isObj(out) ? out : {};
}
const graphFail = (e: unknown) => {
  if (e instanceof GraphError) return json(e.code === 'graph_timeout' || e.code === 'graph_network' ? 502 : 502, { error: e.code, status: e.status });
  throw e;
};

async function secretGet(deps: Deps): Promise<Secret | null> {
  const { data, error } = await deps.db.rpc('cs_secret_get', { p_name: 'meta_pages' });
  if (error || typeof data !== 'string' || !data) return null;
  try { const j = JSON.parse(data); return isObj(j) ? j as Secret : null; } catch { return null; }
}
async function secretSet(deps: Deps, value: Secret | null) {
  const { error } = await deps.db.rpc('cs_secret_set', { p_name: 'meta_pages', p_value: value === null ? null : JSON.stringify(value) });
  if (error) throw new Error('vault: ' + (error.code ?? 'error'));
}
const pageOf = async (deps: Deps): Promise<Page | null> => { const s = await secretGet(deps); return s && isObj(s.page) && typeof s.page.token === 'string' && typeof s.page.id === 'string' ? s.page : null; };

// ---------------------------------------------------------------- auth of a member

// manage (cs.manage F, or the admin) is read only by the action that needs it — the comments' delete (29 Nov)
type Who = { uid: string; admin: boolean; view: boolean; viewAll: boolean; reply: boolean; manage: () => Promise<boolean> };
async function whoIs(req: Request, deps: Deps): Promise<Who | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const member = deps.userDb(jwt);
  const perm = async (key: string) => { const { data, error } = await member.rpc('has_perm', { key }); return error ? 'N' : String(data ?? 'N'); };
  const { data: adminData, error: adminErr } = await member.rpc('is_admin');
  const admin = !adminErr && adminData === true;
  const uid = await deps.userId(jwt);
  if (!uid) return null;
  const view = admin ? 'F' : await perm('cs.view');
  let manage: Promise<boolean> | null = null;
  return { uid, admin, view: view !== 'N', viewAll: view === 'F', reply: admin || (await perm('cs.reply')) === 'F', manage: () => (manage ??= admin ? Promise.resolve(true) : perm('cs.manage').then((v) => v === 'F')) };
}
// 0034 cs_conv_visible, repeated here on the service client: cs.view F sees every conversation, P the ones assigned to them
const canSee = (who: Who, conv: Json) => who.viewAll || (who.view && conv.assignee === who.uid);
async function logActivity(deps: Deps, who: Who, action: string, entityId: string, value: string | null) {
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: who.uid, action, entity: 'cs_channel', entity_id: entityId, new_value: value }); } catch { /* the log never blocks the action */ }
}

// ---------------------------------------------------------------- the webhook → our rows

type Summary = Record<string, number>;
const bump = (s: Summary, k: string) => { s[k] = (s[k] ?? 0) + 1; };
const isoOf = (ms: number | null, deps: Deps) => (ms != null && Number.isFinite(ms) ? new Date(ms).toISOString() : deps.now());
const platformOf = (ev: Json): 'messenger' | 'instagram' => (ev.platform === 'instagram' ? 'instagram' : 'messenger'); // a comment on facebook lives on the messenger channel
const sourceOf = (platform: string) => (platform === 'instagram' ? 'إنستجرام' : platform === 'facebook' ? 'فيسبوك' : 'ماسنجر');

// the customer behind a PSID / IGSID: the contact, else a new customer «channel» named from the profile (best effort) + the contact;
// hint: the @username the DMs pull read beside the message — the name and handle when the profile cannot be read (decision 5)
async function ensureCustomer(deps: Deps, page: Page | null, platform: string, userId: string, hint: string | null = null): Promise<{ id: string; handle: string | null }> {
  const { data: contact } = await deps.db.from('cs_contacts').select('customer_id, handle').eq('platform', platform).eq('external_id', userId).maybeSingle();
  if (isObj(contact) && contact.customer_id) return { id: String(contact.customer_id), handle: contact.handle ? String(contact.handle) : null };
  let name: string | null = null; let handle: string | null = null;
  if (page) { try { const p = await graph(deps, 'GET', graphPath.profile(userId, platform), { token: page.token }); name = profileName(p); handle = profileHandle(p); } catch { name = null; } }
  if (hint && /^@[A-Za-z0-9._]{1,118}$/.test(hint)) { handle = handle ?? hint; name = name ?? hint.slice(1); }
  const row: Json = { name: name ?? (DEFAULT_NAME as Json)[platform] ?? 'عميل', created_from: 'channel', source: sourceOf(platform), created_by: null, created_at: deps.now() };
  if (platform === 'instagram' && handle) row.ig = handle;
  const { data: cu, error } = await deps.db.from('cs_customers').insert(row).select('id').single();
  if (error || !isObj(cu)) throw new Error('cs_customers: ' + (error?.code ?? 'insert'));
  const ins = await deps.db.from('cs_contacts').insert({ customer_id: cu.id, platform, external_id: userId, handle, created_at: deps.now() });
  if (ins.error && ins.error.code === '23505') { // a parallel delivery made it first: use theirs
    const { data: again } = await deps.db.from('cs_contacts').select('customer_id, handle').eq('platform', platform).eq('external_id', userId).maybeSingle();
    if (isObj(again) && again.customer_id) return { id: String(again.customer_id), handle: again.handle ? String(again.handle) : null };
  }
  return { id: String(cu.id), handle };
}
// the conversation of a user on a channel (one per channel + external id), made when missing — «جديدة» now, or (the DMs pull's
// history, 2026-11-30-ig-dms-pull.md decision 2) «اتحلت» at its first message's own time, as WhatsApp 1's history
async function ensureConversation(deps: Deps, row: Json, made0: { status?: string; at?: string } = {}): Promise<{ id: string; status: string; fresh: boolean }> {
  const { data: found } = await deps.db.from('cs_conversations').select('id, status').eq('channel', row.channel).eq('external_id', row.external_id).maybeSingle();
  if (isObj(found) && found.id) return { id: String(found.id), status: String(found.status), fresh: false };
  const status = made0.status ?? 'جديدة'; const at = made0.at ?? deps.now();
  const { data: made, error } = await deps.db.from('cs_conversations').insert({ ...row, status, created_by: null, created_at: at, updated_at: at }).select('id, status').single();
  if (error?.code === '23505') { const { data: again } = await deps.db.from('cs_conversations').select('id, status').eq('channel', row.channel).eq('external_id', row.external_id).maybeSingle(); if (isObj(again) && again.id) return { id: String(again.id), status: String(again.status), fresh: false }; }
  if (error || !isObj(made)) throw new Error('cs_conversations: ' + (error?.code ?? 'insert'));
  return { id: String(made.id), status, fresh: true };
}
async function setStatus(deps: Deps, convId: string, status: string) {
  const { error } = await deps.db.from('cs_conversations').update({ status, snoozed_until: null, updated_at: deps.now() }).eq('id', convId);
  if (error) throw new Error('cs_conversations: ' + (error.code ?? 'update'));
}
// an incoming / echoed message row; false when its external id is already there (a redelivery, or our own send)
async function putMessage(deps: Deps, row: Json): Promise<boolean> {
  const { error } = await deps.db.from('cs_messages').insert(row);
  if (!error) return true;
  if (error.code === '23505') return false;
  throw new Error('cs_messages: ' + (error.code ?? 'insert'));
}
const OWN_ECHO_MS = 15 * 60_000; // decision 4 of 2026-11-30-ig-dms-pull.md
async function onMessage(deps: Deps, page: Page | null, ev: Json, s: Summary) {
  const platform = platformOf(ev);
  // the DMs pull (2026-11-30-ig-dms-pull.md): a message older than Instagram's 24-hour window comes as history — its own time, no
  // unread (0043 cs_messages_after), no auto rule, a conversation it opens «اتحلت» (decision 2); every pulled row carries meta.pulled
  const pulled = ev.pulled === true; const history = pulled && ev.history === true;
  const mark = { ...(history ? { history: true } : {}), ...(pulled ? { pulled: true } : {}) };
  const hint = pulled && typeof ev.handle === 'string' ? ev.handle : null;
  const opened = history ? { status: 'اتحلت', at: isoOf(ev.at, deps) } : {};
  if (ev.echo) {
    const { data: found } = await deps.db.from('cs_conversations').select('id, status').eq('channel', platform).eq('external_id', ev.userId).maybeSingle();
    let conv = isObj(found) && found.id ? { id: String(found.id), status: String(found.status), fresh: false } : null;
    if (!conv) { const cu = await ensureCustomer(deps, page, platform, ev.userId, hint); conv = await ensureConversation(deps, { seg: 'customers', platform, channel: platform, customer_id: cu.id, external_id: ev.userId, handle: cu.handle }, opened); }
    // our own send whose echo arrived before the Send API's answer was written: the member's row with that text and no id yet takes the mid
    const { data: mine } = await deps.db.from('cs_messages').select('id').eq('conversation_id', conv.id).eq('kind', 'out').eq('text', ev.text).is('external_id', null).not('author', 'is', null).limit(1);
    const own = Array.isArray(mine) && isObj(mine[0]) ? mine[0] : null;
    if (own) { const { error } = await deps.db.from('cs_messages').update({ external_id: ev.mid, delivery: 'sent' }).eq('id', own.id); if (error && error.code !== '23505') throw new Error('cs_messages: ' + error.code); bump(s, 'ignored'); return; }
    // decision 4: a pulled echo of our own send or auto reply (the Conversations API's id may differ from the Send API's) — the same
    // text from us in this conversation within 15 minutes of it — is ours, not the page's second message
    if (pulled && Number.isFinite(ev.at)) {
      const { data: near } = await deps.db.from('cs_messages').select('id').eq('conversation_id', conv.id).in('kind', ['out', 'auto']).eq('text', ev.text)
        .gte('created_at', new Date(ev.at - OWN_ECHO_MS).toISOString()).lte('created_at', new Date(ev.at + OWN_ECHO_MS).toISOString()).limit(1);
      if (Array.isArray(near) && near.length) { bump(s, 'ignored'); return; }
    }
    const put = await putMessage(deps, { conversation_id: conv.id, kind: 'out', text: ev.text, author: null, external_id: ev.mid, delivery: 'sent', meta: { echo: true, attachments: ev.attachments, at: ev.at, ...mark }, created_at: isoOf(ev.at, deps) });
    if (!put) { bump(s, 'ignored'); return; } // our own send (its mid is on the row already)
    if (history) { bump(s, 'history'); return; }
    if (conv.status !== 'مستنية العميل' && conv.status !== 'اتحلت') await setStatus(deps, conv.id, 'مستنية العميل');
    bump(s, 'echoes'); return;
  }
  const cu = await ensureCustomer(deps, page, platform, ev.userId, hint);
  const conv = await ensureConversation(deps, { seg: 'customers', platform, channel: platform, customer_id: cu.id, external_id: ev.userId, handle: cu.handle }, opened);
  const put = await putMessage(deps, { conversation_id: conv.id, kind: 'in', text: ev.text, author: null, external_id: ev.mid, delivery: null, meta: { attachments: ev.attachments, reply_to: ev.replyTo, at: ev.at, ...(ev.unsupported ? { unsupported: true } : {}), ...mark }, created_at: isoOf(ev.at, deps) });
  if (!put) { bump(s, 'duplicates'); return; }
  if (history) { bump(s, 'history'); return; } // the conversation's status stays (a new one is «اتحلت» already)
  const next = statusAfterIn(conv.fresh ? null : conv.status);
  if (next !== conv.status) await setStatus(deps, conv.id, next);
  // «الرد الآلي» (2026-12-06-autoreply-live.md phase 3) — decision 3 of the DMs pull: not for a pulled message older than DM_AUTO_MS
  if (!pulled || Date.parse(deps.now()) - Number(ev.at) <= DM_AUTO_MS) await arInboundSafe(deps, { conversationId: conv.id, channel: platform, text: String(ev.text ?? ''), messageId: ev.mid ? String(ev.mid) : null });
  bump(s, 'messages');
}
async function onReceipt(deps: Deps, ev: Json, s: Summary) {
  const platform = platformOf(ev);
  const { data: found } = await deps.db.from('cs_conversations').select('id').eq('channel', platform).eq('external_id', ev.userId).maybeSingle();
  if (!isObj(found) || !found.id || ev.watermark == null) { bump(s, 'ignored'); return; }
  const to = ev.type === 'read' ? 'read' : 'delivered'; const from = ev.type === 'read' ? ['sent', 'delivered'] : ['sent'];
  const { error } = await deps.db.from('cs_messages').update({ delivery: to }).eq('conversation_id', found.id).in('kind', ['out', 'auto']).in('delivery', from).lte('created_at', isoOf(ev.watermark, deps));
  if (error) throw new Error('cs_messages: ' + (error.code ?? 'update'));
  bump(s, ev.type === 'read' ? 'reads' : 'deliveries');
}
// decision 19: a post not kept yet is read once from Graph (best effort — a comment never fails on it)
async function ensurePost(deps: Deps, page: Page, postId: string, platform: string) {
  try {
    if (!postId || !/^[0-9_]{1,80}$/.test(postId)) return;
    const { data: had } = await deps.db.from('cs_posts').select('id').eq('id', postId).maybeSingle();
    if (isObj(had)) return;
    const row = postOf(await graph(deps, 'GET', graphPath.post(postId, platform), { token: page.token }), platform);
    if (row) await deps.db.from('cs_posts').upsert({ ...row, seen_at: deps.now() }, { onConflict: 'id' });
  } catch { /* the post card stays empty */ }
}
// 29 Nov (the 30-day deep read brings old comments late): a comment moves its thread's status only when nothing of the other side is
// newer — an old comment under our newer reply leaves it answered, an old reply of the page under a newer comment leaves it waiting
async function newerOf(deps: Deps, convId: string, kinds: string[], at: string): Promise<boolean> {
  const t = Date.parse(at); if (!Number.isFinite(t)) return false;
  const { data } = await deps.db.from('cs_messages').select('kind, delivery, created_at').eq('conversation_id', convId).in('kind', kinds).gte('created_at', at).limit(50);
  return (Array.isArray(data) ? data : []).some((m) => isObj(m) && m.delivery !== 'failed' && Date.parse(String(m.created_at)) > t);
}
async function onComment(deps: Deps, page: Page | null, ev: Json, s: Summary) {
  const platform = ev.platform === 'instagram' ? 'instagram' : 'facebook'; const channel = platform === 'instagram' ? 'instagram' : 'messenger';
  const ours = !!ev.fromId && !!page && (ev.fromId === page.id || (page.ig && ev.fromId === page.ig.id));
  // 29 Nov (Safwat — «synced دايما»): a comment deleted on Facebook leaves the inbox too — its row, the replies under it, and a
  // thread left with no comment of its customer (0176 cs_comments_drop)
  if (ev.removed) { const n = await dropComments(deps, [ev.commentId]); bump(s, n ? 'removed' : 'ignored:removed'); return; }
  if (ours) { // the page's own reply: an echo on the thread of the parent comment
    const { data: parent } = ev.parentId ? await deps.db.from('cs_messages').select('conversation_id').eq('external_id', ev.parentId).maybeSingle() : { data: null };
    if (!isObj(parent) || !parent.conversation_id) { bump(s, 'ignored:page_comment'); return; }
    const convId = String(parent.conversation_id);
    // our own reply whose comment came back before the Graph answer was written: the member's row with that text and no id yet takes it
    const { data: mine } = await deps.db.from('cs_messages').select('id').eq('conversation_id', convId).eq('kind', 'out').eq('text', ev.text).is('external_id', null).not('author', 'is', null).limit(1);
    const own = Array.isArray(mine) && isObj(mine[0]) ? mine[0] : null;
    if (own) { const { error } = await deps.db.from('cs_messages').update({ external_id: ev.commentId, delivery: 'sent' }).eq('id', own.id); if (error && error.code !== '23505') throw new Error('cs_messages: ' + error.code); bump(s, 'ignored'); return; }
    const at = isoOf(ev.at, deps);
    const put = await putMessage(deps, { conversation_id: convId, kind: 'out', text: ev.text, author: null, external_id: ev.commentId, delivery: 'sent', meta: { echo: true, comment_id: ev.commentId, post_id: ev.postId, parent_id: ev.parentId }, created_at: at });
    if (!put) { bump(s, 'ignored'); return; }
    // 29 Nov: a reply written on Facebook / Instagram itself answers the thread as ours does (the tabs count the unanswered ones) —
    // unless the customer commented again after it (an old reply the deep read brought late)
    const { data: cv } = await deps.db.from('cs_conversations').select('id, status').eq('id', convId).maybeSingle();
    if (isObj(cv) && cv.status !== 'مستنية العميل' && cv.status !== 'اتحلت' && !(await newerOf(deps, convId, ['in'], at))) await setStatus(deps, convId, 'مستنية العميل');
    bump(s, 'echoes'); return;
  }
  if (ev.edited) {
    const { error } = await deps.db.from('cs_messages').update({ text: ev.text || '[تعليق]' }).eq('external_id', ev.commentId).eq('kind', 'in');
    if (error) throw new Error('cs_messages: ' + (error.code ?? 'update'));
    bump(s, 'edits'); return;
  }
  if (!ev.pulled && page) await ensurePost(deps, page, ev.postId, platform); // a webhook comment: the post it is on, once
  const topId = ev.parentId && ev.parentId !== ev.postId ? ev.parentId : ev.commentId; // a hidden commenter: the thread of the top-level comment
  const threadId = commentThreadId(ev.postId, ev.fromId, ev.fromId ? null : topId);
  const conv = await ensureConversation(deps, { seg: 'comments', platform, channel, customer_id: null, external_id: threadId, handle: ev.fromName });
  const at = isoOf(ev.at, deps);
  const put = await putMessage(deps, { conversation_id: conv.id, kind: 'in', text: ev.text, author: null, external_id: ev.commentId, delivery: null, meta: { comment_id: ev.commentId, post_id: ev.postId, parent_id: ev.parentId, from_id: ev.fromId, at: ev.at }, created_at: at });
  if (!put) { bump(s, 'duplicates'); return; }
  // an old comment under our newer reply (the deep read brought it late): the thread stays answered
  if (!conv.fresh && (await newerOf(deps, conv.id, ['out', 'auto'], at))) { bump(s, 'comments'); return; }
  const next = statusAfterIn(conv.fresh ? null : conv.status);
  if (next !== conv.status) await setStatus(deps, conv.id, next);
  bump(s, 'comments');
}

async function logEvent(deps: Deps, row: Json) {
  try { await deps.db.from('cs_channel_events').insert({ received_at: deps.now(), ...row }); } catch { console.error('cs_channel_events insert failed'); }
}
async function webhook(req: Request, deps: Deps): Promise<Response> {
  const secret = (deps.env.META_APP_SECRET ?? '').trim();
  if (!secret) { await logEvent(deps, { object: 'unknown', status: 'error', error: 'not_configured' }); return json(500, { error: 'not_configured' }); }
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!(await verifySignature(bytes, req.headers.get('x-hub-signature-256') ?? '', secret))) { await logEvent(deps, { object: 'unknown', status: 'error', error: 'bad_signature' }); return json(401, { error: 'bad_signature' }); }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { await logEvent(deps, { object: 'unknown', status: 'error', error: 'bad_json' }); return json(200, { status: 'ignored' }); }
  const parsed = parseWebhook(body);
  if (!parsed) { await logEvent(deps, { object: isObj(body) && typeof body.object === 'string' ? body.object.slice(0, 40) : 'unknown', status: 'ignored', error: 'unknown_object' }); return json(200, { status: 'ignored' }); }
  // the linked page is the only tenant: nothing is written before a page is linked, and only its own entries (the page's id, or
  // its Instagram account's id) are read — another page the app happens to be subscribed to is ignored
  const page = await pageOf(deps);
  if (!page) { await logEvent(deps, { object: parsed.object, status: 'ignored', error: 'not_linked', summary: { entries: parsed.entries.length } }); return json(200, { status: 'ignored' }); }
  let failed = false;
  for (const entry of parsed.entries) {
    const s: Summary = {}; let error: string | null = null;
    if (entry.id !== page.id && entry.id !== page.ig?.id) { await logEvent(deps, { object: parsed.object, entry_id: entry.id, status: 'ignored', error: 'other_page', summary: { events: entry.events.length } }); continue; }
    for (const ev of entry.events) {
      try {
        if (ev.type === 'message') await onMessage(deps, page, ev, s);
        else if (ev.type === 'delivery' || ev.type === 'read') await onReceipt(deps, ev, s);
        else if (ev.type === 'comment') await onComment(deps, page, ev, s);
        else bump(s, 'ignored:' + String(ev.field ?? 'other').replace(/[^a-z_]/g, '').slice(0, 30));
      } catch (e) { failed = true; bump(s, 'errors'); error = String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200); console.error('cs-channel webhook: ' + error); }
    }
    const handled = Object.keys(s).some((k) => !k.startsWith('ignored') && !['duplicates', 'errors'].includes(k));
    await logEvent(deps, { object: parsed.object, entry_id: entry.id, status: error ? 'error' : handled ? 'ok' : 'ignored', error, summary: s });
  }
  return failed ? json(500, { status: 'error' }) : json(200, { status: 'ok' });
}

// ---------------------------------------------------------------- the comments pull (decision 18: cron every minute, X-Sync-Secret)
// 29 Nov (Safwat — «التعليقات تبقي synced دايما يبقي ظاهرلي اخر 30 يوم»; docs/superpowers/plans/2026-11-29-cs-comments.md):
//   * the window is 30 days (KEEP_DAYS) — the same 0176 cs_comments_expire deletes past, so a comment gone never comes back;
//   * every minute the latest ten posts / media (as before); every 15 minutes (and the minute after while a backfill has more) a deep
//     read too: the page's posts of the window, its Instagram media of the window, and every post the inbox already has a thread on
//     (an ad's post comes in by its webhook) — a full post's next comments by its cursor;
//   * at most RUN_CAP new comments are written a run (oldest first), the rest the next minute;
//   * a reply written on Facebook / Instagram itself lands as our reply (onComment above).
const SYNC_KEY = 'cs_comments_sync';
const SYNC_EVERY_MS = 15 * 60_000;
const NEAR_MS = 2 * SYNC_EVERY_MS; // the comments a run between two deep reads asks the inbox about (decision 22)
const RUN_CAP = 200;      // new comments written a run
const KNOWN_CHUNK = 150;  // comment ids a «already in the inbox?» read
const BY_IDS = 25;        // posts a read by id
const KNOWN_POSTS = 200;  // the inbox's posts a deep read (the latest threads first)
const DEEP_PAGES = 4;     // pages of the feed / the media
const MORE_PAGES = 3;     // more pages of a full post's comments
type Reader = (url: string) => Promise<Json | null>;

async function syncStateOf(deps: Deps): Promise<Json | null> {
  const { data } = await deps.db.from('sync_state').select('value').eq('key', SYNC_KEY).maybeSingle();
  return isObj(data) && isObj(data.value) ? data.value : null;
}
// the posts of a paged answer while they are inside the window (the feed asks Graph for the window itself; the media are cut here)
async function windowPages(read: Reader, first: string, sinceMs: number, timeOf: (x: Json) => unknown): Promise<Json[]> {
  const out: Json[] = []; let url: string | null = first;
  for (let i = 0; url && i < DEEP_PAGES; i++) {
    const j = await read(url); if (!j) break;
    const list = (Array.isArray(j.data) ? j.data : []).filter(isObj);
    const inside = list.filter((x: Json) => { const t = Date.parse(String(timeOf(x) ?? '')); return !Number.isFinite(t) || t >= sinceMs; });
    out.push(...inside);
    if (inside.length < list.length) break; // the window's start reached
    url = nextPageUrl(j);
  }
  return out;
}
// the posts the inbox has a thread on (a comments conversation's external_id is «<post>:<commenter>»), the latest threads first
async function knownPosts(deps: Deps, sinceIso: string): Promise<{ facebook: string[]; instagram: string[] }> {
  const { data } = await deps.db.from('cs_conversations').select('external_id, platform, updated_at').eq('seg', 'comments').gte('updated_at', sinceIso).order('updated_at', { ascending: false }).limit(2000);
  const fb = new Set<string>(); const ig = new Set<string>();
  for (const r of (Array.isArray(data) ? data : []) as Json[]) {
    if (fb.size + ig.size >= KNOWN_POSTS) break;
    const id = String(r.external_id ?? '').split(':')[0];
    if (COMMENT_ID_RE.test(id)) (r.platform === 'instagram' ? ig : fb).add(id);
  }
  return { facebook: [...fb], instagram: [...ig] };
}
// posts' comments by id, BY_IDS a call; one id Graph cannot read (a post deleted since) fails the whole call — then each alone, quietly
async function byIds(quiet: Reader, ids: string[], platform: string, s: Summary): Promise<Json[]> {
  const out: Json[] = [];
  for (let i = 0; i < ids.length; i += BY_IDS) {
    const chunk = ids.slice(i, i + BY_IDS);
    const j = await quiet(graphPath.byIds(chunk, platform));
    if (j) { chunk.forEach((id) => { if (isObj(j[id])) out.push({ ...j[id], id }); }); continue; }
    for (const id of chunk) { const one = await quiet(graphPath.oneById(id, platform)); if (one) out.push({ ...one, id }); else bump(s, 'unreadable'); }
  }
  return out;
}
async function deepRead(page: Page, sinceMs: number, read: Reader, quiet: Reader, known: { facebook: string[]; instagram: string[] }, s: Summary) {
  const fbPosts = await windowPages(read, graphPath.feedDeep(page.id, sinceMs / 1000), sinceMs, (p) => p.created_time);
  const igMedia = page.ig ? await windowPages(read, graphPath.mediaDeep(page.ig.id), sinceMs, (m) => m.timestamp) : [];
  const covered = new Set([...fbPosts, ...igMedia].map((p) => String(p.id)));
  const fbKnown = await byIds(quiet, known.facebook.filter((id) => !covered.has(id)), 'facebook', s);
  const igKnown = page.ig ? await byIds(quiet, known.instagram.filter((id) => !covered.has(id)), 'instagram', s) : [];
  // a Facebook post whose first hundred comments are all inside the window: its next pages by the cursor
  for (const p of [...fbPosts, ...fbKnown]) {
    let after = moreCommentsOf(p, sinceMs, 100);
    for (let i = 0; after && i < MORE_PAGES; i++) {
      const j = await read(graphPath.postComments(String(p.id), after)); if (!j) break;
      p.comments.data.push(...(Array.isArray(j.data) ? j.data : []));
      after = moreCommentsOf({ comments: j }, sinceMs, 100);
    }
  }
  return {
    events: pulledComments({ data: [...fbPosts, ...fbKnown] }, { data: [...igMedia, ...igKnown] }, page.id, sinceMs, DEEP_CAPS),
    posts: postsOf({ data: fbPosts }, { data: igMedia }),
  };
}
async function knownIds(deps: Deps, ids: string[]): Promise<Set<string>> {
  const known = new Set<string>(); const list = [...new Set(ids)];
  for (let i = 0; i < list.length; i += KNOWN_CHUNK) {
    const { data } = await deps.db.from('cs_messages').select('external_id').in('external_id', list.slice(i, i + KNOWN_CHUNK));
    (Array.isArray(data) ? data : []).forEach((r: Json) => known.add(String(r.external_id)));
  }
  return known;
}
// `pre` (meta_pull — decision 23): the page and the pull's sync_state row already read for both pulls (row undefined = read it here)
type Pre = { page: Page; row?: Json | null };
async function commentsPull(deps: Deps, pre?: Pre): Promise<Response> {
  const page = pre ? pre.page : await pageOf(deps);
  if (!page) return json(200, { result: 'skipped', reason: 'not_linked' });
  const s: Summary = {}; let error: string | null = null;
  const nowMs = Date.parse(deps.now()); const sinceMs = nowMs - PULL_WINDOW_MS;
  const read: Reader = async (url) => { try { return await graph(deps, 'GET', url, { token: page.token }); } catch (e) { error = (e instanceof GraphError ? e.code : 'error'); bump(s, 'errors'); return null; } };
  const quiet: Reader = async (url) => { try { return await graph(deps, 'GET', url, { token: page.token }); } catch { return null; } };
  const feed = await read(graphPath.feedPull(page.id));
  const media = page.ig ? await read(graphPath.mediaPull(page.ig.id)) : null;
  let events = pulledComments(feed, media, page.id, sinceMs);
  let posts = postsOf(feed, media);
  const state = pre && pre.row !== undefined ? (isObj(pre.row) && isObj(pre.row.value) ? pre.row.value : null) : await syncStateOf(deps);
  const last = Date.parse(String(state?.at ?? ''));
  const deep = !state || state.more === true || !Number.isFinite(last) || nowMs - last >= SYNC_EVERY_MS;
  if (deep) {
    const d = await deepRead(page, sinceMs, read, quiet, await knownPosts(deps, new Date(sinceMs).toISOString()), s);
    const seen = new Set<string>();
    events = [...events, ...d.events].sort((a, b) => a.at - b.at).filter((e) => (seen.has(e.commentId) ? false : (seen.add(e.commentId), true)));
    posts = posts.concat(d.posts);
  }
  // the ones already in the inbox (pulled before, or delivered by a webhook) are skipped before any write; the rest oldest first, RUN_CAP a run.
  // Between two deep reads (15–20 minutes apart — a run every 5) a run asks the inbox about the last NEAR_MS of comments only: anything
  // older was there for the last deep read, which asked about every comment of the window (usage plan decision 22 — one inbox read a run)
  const scope = deep ? events : events.filter((e) => !(e.at < nowMs - NEAR_MS));
  const known = await knownIds(deps, scope.map((e) => e.commentId));
  const fresh = scope.filter((e) => !known.has(e.commentId));
  const todo = fresh.slice(0, RUN_CAP);
  // the posts the window's comments are on (decision 19): their caption / link / picture kept fresh for the comments conversations — on
  // the deep read (every 15 minutes) and for a post a new comment came on now (usage plan decision 22: every 5 minutes for nothing before)
  const onPost = new Set((deep ? events : todo).map((e) => String(e.postId)));
  const rows = [...new Map(posts.filter((p) => onPost.has(String(p.id))).map((p) => [p.id, p])).values()];
  if (rows.length) { const { error: pe } = await deps.db.from('cs_posts').upsert(rows.map((p) => ({ ...p, seen_at: deps.now() })), { onConflict: 'id' }); if (pe) console.error('cs_posts: ' + (pe.code ?? 'upsert') + ' ' + String(pe.message ?? '').replace(/"[^"]*"/g, '"…"').slice(0, 160)); } // the value never in the log
  for (const ev of todo) {
    try { await onComment(deps, page, ev, s); } catch (e) { bump(s, 'errors'); error = String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200); }
  }
  const more = fresh.length - todo.length;
  if (more > 0) s.more = more;
  if (deep) await deps.db.from('sync_state').upsert({ key: SYNC_KEY, value: { at: deps.now(), more: more > 0 }, updated_at: deps.now() }, { onConflict: 'key' });
  // a row only when something came in or failed (not one a minute for nothing)
  const counted = Object.keys(s).filter((k) => k !== 'more' && k !== 'unreadable'); // a post deleted since alone writes no row every 15 minutes
  if (counted.length) await logEvent(deps, { object: 'pull', entry_id: page.id, status: error ? 'error' : counted.some((k) => !k.startsWith('ignored') && k !== 'duplicates' && k !== 'errors' && k !== 'unreadable') ? 'ok' : 'ignored', error, summary: { ...s, seen: events.length, deep } });
  return json(200, { result: 'ok', seen: events.length, deep, summary: s });
}
// comments gone from Facebook / Instagram leave the inbox (0176): their rows, the replies under them, a thread left without its customer
async function dropComments(deps: Deps, ids: string[]): Promise<number> {
  const list = [...new Set(ids.filter((x) => typeof x === 'string' && COMMENT_ID_RE.test(x)))];
  if (!list.length) return 0;
  const { data, error } = await deps.db.rpc('cs_comments_drop', { p_ids: list });
  if (error) throw new Error('cs_comments_drop: ' + (error.code ?? 'rpc'));
  return isObj(data) ? (Number(data.messages) || 0) : 0;
}
async function syncAllowed(deps: Deps, secret: string) {
  const { data, error } = await deps.db.rpc('sync_secret_matches', { candidate: secret });
  return !error && data === true;
}

// ---------------------------------------------------------------- the Instagram DMs pull (cron every minute — 0181)
// 30 Nov (Safwat — «هل محادثات انستجرام شغالة ؟», then «الاتنين مع بعض» and «آخر 30 يوم»; docs/superpowers/plans/2026-11-30-ig-dms-pull.md):
// Meta sends no Instagram DM webhook to the app in Development, so the page's Instagram conversations are read here, a page of ten
// (graphPath.igDms) at a time — Meta answers its Instagram conversations slowly (25 with their messages took it past 15 s live):
//   * a scan reads the list from its newest page down to `since` — the cursor (DM_OVERLAP_MS before it), the first time the last
//     30 days — one page a run, its next page kept in the state (`scan.next`, the list's own cursor — never a token) for the next
//     minute, DM_SCAN_PAGES pages at most (the latest 200 conversations); a minute with no scan going starts one at the newest page;
//   * while a scan is past its first page, the newest page is read too when the scan's page came quickly (DM_HEAD_BEFORE_MS — a slow
//     Meta leaves the run its time to write) — what came in since the scan started lands within the minute;
//   * one run at a time: a run notes its start in the state (`run`) and clears it at its end, and a minute that finds one going
//     (DM_RUN_MS) steps aside — a slow Meta can make a run outlast its minute, and two runs on the same page race on the same new
//     customers (the loser's customer row would be left without its contact);
//   * each conversation's latest 20 messages (Meta's own limit) through onMessage — the newest page's first, each conversation's
//     messages oldest first; the ones already in the inbox (a webhook, an earlier run, our own send) skipped before any write;
//     DM_CAP new ones a run and DM_BUDGET_MS of the run at most — what is left keeps the scan where it is, read again next minute;
//   * the scan done (down to `since`, the list's end or DM_SCAN_PAGES) → the cursor moves to the newest conversation it read;
//   * the full fields, else the basic ones once Graph refuses one of them (#100) — remembered in the state (decision 6);
//   * a cs_channel_events row «dm_pull» only when something came in or failed: counts, a code and the run's length — never a text,
//     a name or a person's id.
const DM_KEY = 'cs_ig_dms_sync';
const DM_SCAN_PAGES = 20;
const DM_OVERLAP_MS = 5 * 60_000;
const DM_CAP = 200;
const DM_READ_MS = 45_000;        // one read's wait (the cron waits 120 s)
const DM_HEAD_BEFORE_MS = 25_000; // the newest page is read too when the run is still this young
const DM_BUDGET_MS = 90_000;      // writing stops here; the rest the next minute
const DM_RUN_MS = 150_000;        // a run's start in the state this recent = it is still going (the function's own limit is 150 s)
const MID_CHUNK = 25;             // an Instagram message id is ≈ 200 characters: 25 a «already in the inbox?» read keeps the url short
type Scan = { next: string | null; since: number; started: number; newest: number; pages: number };
async function knownMids(deps: Deps, ids: string[]): Promise<Set<string>> {
  const known = new Set<string>(); const list = [...new Set(ids)];
  for (let i = 0; i < list.length; i += MID_CHUNK) {
    const { data, error } = await deps.db.from('cs_messages').select('external_id').in('external_id', list.slice(i, i + MID_CHUNK));
    if (error) throw new Error('cs_messages: ' + (error.code ?? 'select'));
    (Array.isArray(data) ? data : []).forEach((r: Json) => known.add(String(r.external_id)));
  }
  return known;
}
async function dmsPull(deps: Deps, pre?: Pre): Promise<Response> {
  const page = pre ? pre.page : await pageOf(deps);
  if (!page) return json(200, { result: 'skipped', reason: 'not_linked' });
  if (!page.ig) return json(200, { result: 'skipped', reason: 'no_instagram' });
  const started = Date.now();
  const nowMs = Date.parse(deps.now());
  const row = pre && pre.row !== undefined ? pre.row : (await deps.db.from('sync_state').select('value').eq('key', DM_KEY).maybeSingle()).data;
  const state: Json = isObj(row) && isObj(row.value) ? { ...row.value } : {};
  const ran = Date.parse(String(state.run ?? ''));
  if (Number.isFinite(ran) && Math.abs(nowMs - ran) < DM_RUN_MS) return json(200, { result: 'skipped', reason: 'running' });
  delete state.run;
  const { error: ce } = await deps.db.from('sync_state').upsert({ key: DM_KEY, value: { ...state, run: deps.now() }, updated_at: deps.now() }, { onConflict: 'key' });
  if (ce) console.error('sync_state: ' + (ce.code ?? 'upsert'));
  try { return await dmsRun(deps, { ...page, ig: page.ig }, state, started, nowMs); }
  catch (e) { // the run fell over: the state as it was, without its start, so the next minute runs
    await deps.db.from('sync_state').upsert({ key: DM_KEY, value: state, updated_at: deps.now() }, { onConflict: 'key' });
    throw e;
  }
}
async function dmsRun(deps: Deps, page: Page & { ig: NonNullable<Page['ig']> }, state: Json, started: number, nowMs: number): Promise<Response> {
  const s: Summary = {}; let scanError: string | null = null; let headError: string | null = null; let writeError: string | null = null;
  const windowMs = nowMs - PULL_WINDOW_MS;
  const cursor = Date.parse(String(state.cursor ?? ''));
  const going: Scan | null = isObj(state.scan) && typeof state.scan.next === 'string' && Number.isFinite(state.scan.since) ? state.scan as Scan : null;
  const scan: Scan = going ?? { next: null, since: Number.isFinite(cursor) ? Math.max(windowMs, cursor - DM_OVERLAP_MS) : windowMs, started: nowMs, newest: Number.isFinite(cursor) ? cursor : 0, pages: 0 };
  let full = state.basic !== true;
  // one page: our first page with the full fields (or the basic ones once Graph refuses one — #100, remembered), or a next page as Graph gave it
  const read = async (url: string | null): Promise<{ j: Json | null; error: string | null }> => {
    for (;;) {
      try { return { j: await graph(deps, 'GET', url ?? graphPath.igDms(page.id, full), { token: page.token, timeoutMs: DM_READ_MS }), error: null }; }
      catch (e) {
        const code = e instanceof GraphError ? e.code : 'error';
        if (full && url === null && code.startsWith('graph_100')) { full = false; bump(s, 'basic_fields'); continue; } // decision 6
        bump(s, 'errors'); return { j: null, error: code };
      }
    }
  };
  let convs = 0; let hidden = 0;
  // the scan's page
  const sp = await read(scan.next);
  scanError = sp.error;
  let scanEvents: Json[] = []; let nextUrl: string | null = null; let reached = false; let pageNewest = 0;
  if (sp.j) {
    const r = igDmEvents(sp.j, page.ig, { sinceMs: scan.since, windowMs, nowMs });
    scanEvents = r.events; convs += r.convs; hidden += r.hidden; pageNewest = r.newest;
    nextUrl = nextPageUrl(sp.j);
    reached = r.reached || !nextUrl || scan.pages + 1 >= DM_SCAN_PAGES;
  }
  // a scan past its first page: the newest page too, for what came in since the scan started
  let headEvents: Json[] = []; let headNewest = 0;
  if (sp.j && scan.next && Date.now() - started < DM_HEAD_BEFORE_MS) {
    const hp = await read(null);
    headError = hp.error;
    if (hp.j) { const r = igDmEvents(hp.j, page.ig, { sinceMs: scan.started - DM_OVERLAP_MS, windowMs, nowMs }); headEvents = r.events; convs += r.convs; hidden += r.hidden; headNewest = r.newest; }
  }
  const seen = new Set<string>();
  const list = [...headEvents, ...scanEvents].filter((e) => (seen.has(e.mid) ? false : (seen.add(e.mid), true)));
  const known = await knownMids(deps, list.map((e) => e.mid));
  const fresh = list.filter((e) => !known.has(e.mid));
  let done = 0;
  for (const ev of fresh) {
    if (done >= DM_CAP || Date.now() - started > DM_BUDGET_MS) break;
    try { await onMessage(deps, page, ev, s); } catch (e) { bump(s, 'errors'); writeError = String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200); }
    done += 1;
  }
  const more = fresh.length - done;
  if (more > 0) s.more = more;
  if (hidden) s.hidden = hidden; // a person Graph does not name: never guessed (the App Review step)
  // the state: the scan moves on only when its page was read and all it brought was written (a message that failed to write does
  // not hold it — its error is in the row below; a broken message never stops the inbox); done → the cursor
  const newest = Math.max(scan.newest, pageNewest, headNewest);
  let next: Json;
  if (!sp.j || more > 0) next = { at: deps.now(), cursor: state.cursor ?? null, scan: going, basic: !full };
  else if (reached) next = { at: deps.now(), cursor: new Date(newest || nowMs).toISOString(), scan: null, basic: !full };
  else next = { at: deps.now(), cursor: state.cursor ?? null, scan: { ...scan, next: nextUrl, newest, pages: scan.pages + 1 }, basic: !full };
  const { error: se } = await deps.db.from('sync_state').upsert({ key: DM_KEY, value: next, updated_at: deps.now() }, { onConflict: 'key' });
  if (se) console.error('sync_state: ' + (se.code ?? 'upsert'));
  const error = scanError ?? headError ?? writeError;
  const got = ['messages', 'history', 'echoes'].some((k) => s[k]);
  const scanning = isObj(next.scan);
  if (Object.keys(s).length) await logEvent(deps, { object: 'dm_pull', entry_id: page.ig.id, status: error ? 'error' : got ? 'ok' : 'ignored', error, summary: { ...s, convs, seen: list.length, scan: scanning ? next.scan.pages : 0, ms: Date.now() - started } });
  return json(200, { result: 'ok', convs, seen: list.length, scanning, summary: s });
}

// ---------------------------------------------------------------- the one Meta pull (usage plan decision 23)
// The comments pull and the Instagram DMs pull were two cron calls every 5 minutes, each with its own secret check, page token read and
// state read. meta_pull reads those once and runs both pulls side by side — each keeps its own rules, state, summary row and answer. A
// failed state read leaves each pull to read its own (never a pull on a guessed state); one pull falling over never stops the other.
async function metaPull(deps: Deps): Promise<Response> {
  const page = await pageOf(deps);
  if (!page) return json(200, { result: 'skipped', reason: 'not_linked' });
  const { data, error } = await deps.db.from('sync_state').select('key, value').in('key', [SYNC_KEY, DM_KEY]);
  const rowOf = (key: string): Json | null | undefined => (error ? undefined : (Array.isArray(data) ? data : []).find((r: Json) => r.key === key) ?? null);
  const run = async (name: string, f: () => Promise<Response>): Promise<Json> => {
    try { const res = await f(); return { status: res.status, ...(await res.json()) }; }
    catch (e) { console.error('cs-channel meta_pull ' + name + ': ' + String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200)); return { status: 500, result: 'failed' }; }
  };
  const [comments, dms] = await Promise.all([run('comments', () => commentsPull(deps, { page, row: rowOf(SYNC_KEY) })), run('dms', () => dmsPull(deps, { page, row: rowOf(DM_KEY) }))]);
  return json(200, { result: 'ok', comments, dms });
}

// ---------------------------------------------------------------- the members' actions

async function channelsOf(deps: Deps) {
  const { data } = await deps.db.from('cs_channels').select('id, name, status, number, since, last_message_at, meta').in('id', ['messenger', 'instagram']);
  return (Array.isArray(data) ? data : []).map((r: Json) => ({ id: r.id, name: r.name, status: r.status, number: r.number ?? null, since: r.since ?? null, last_message_at: r.last_message_at ?? null }));
}
async function status(deps: Deps, who: Who) {
  if (!who.view) return json(401, { error: 'unauthorized' });
  const page = await pageOf(deps);
  const out: Json = { result: 'ok', linked: !!page, channels: await channelsOf(deps) };
  if (who.admin) {
    out.configured = !!appOf(deps.env); out.verify_configured = !!(deps.env.META_VERIFY_TOKEN ?? '').trim(); out.login_config = !!loginConfig(deps.env); out.redirect = redirectUri(deps.env); out.webhook_url = webhookUrl(deps.env); out.page = page ? { id: page.id, name: page.name, ig: page.ig } : null;
    // the page's live subscription to this app (Graph): the fields, re-subscribed once when one is missing; the permissions the link holds
    if (page) {
      const app = appOf(deps.env);
      const read = async () => { try { return subscribedFieldsOf(await graph(deps, 'GET', graphPath.subscribedFields(page.id), { token: page.token }), app?.id ?? ''); } catch { return null; } };
      let fields = await read();
      if (fields && SUBSCRIBED_FIELDS.some((x) => !fields!.includes(x))) {
        try { await graph(deps, 'POST', graphPath.subscribe(page.id), { token: page.token, form: { subscribed_fields: SUBSCRIBED_FIELDS.join(',') } }); out.resubscribed = true; fields = await read(); } catch (e) { out.resubscribe_error = e instanceof GraphError ? e.code : 'error'; }
      }
      out.subscribed_fields = fields;
      // the scopes of the page token: debug_token with the app token (/me/permissions does not answer a page token)
      let scopes: Json | null = null;
      try { scopes = app ? tokenScopesOf(await graph(deps, 'GET', graphPath.debugToken(page.token), { token: app.id + '|' + app.secret })) : null; } catch (e) { out.scopes_error = e instanceof GraphError ? e.code : 'error'; }
      out.missing_permissions = scopes ? scopes.missing : null;
      // the comments probe (decision 17): can the app see the latest comments and their commenter — counts only, logged for the diagnosis
      const own = [page.id, page.ig?.id].filter(Boolean) as string[];
      const probe = async (url: string, platform: string) => { try { return commentsProbeOf(await graph(deps, 'GET', url, { token: page.token }), platform, own); } catch (e) { return { error: e instanceof GraphError ? e.code : 'error' }; } };
      const fb = await probe(graphPath.feedProbe(page.id), 'facebook');
      const ig = page.ig ? await probe(graphPath.mediaProbe(page.ig.id), 'instagram') : null;
      out.comments_probe = { facebook: fb, instagram: ig };
      // the WhatsApp probe: the number field and the whatsapp conversations, each its own call (one may fail alone)
      const get = async (url: string) => { try { return { ok: await graph(deps, 'GET', url, { token: page.token }) }; } catch (e) { return { err: e instanceof GraphError ? e.code : 'error' }; } };
      const waNum = await get(graphPath.waNumberProbe(page.id));
      const waConv = await get(graphPath.waConvProbe(page.id));
      const waReduced = waProbeOf(waNum.ok, waConv.ok);
      const wa = { ...waReduced, number_error: waNum.err ?? null, conversations_error: waConv.err ?? null };
      out.whatsapp_probe = wa;
      // the Instagram DMs (29 Nov — «الرسائل لا تعمل علي انستجرام», docs/superpowers/plans/2026-11-29-cs-phase-2.md decision 6), read-only:
      // the app's webhook subscription for the «instagram» object (the app token), the page's Instagram conversations (the page token),
      // and the last Instagram delivery we got — nothing is written to the Meta app from here
      let igDm: Json | null = null;
      if (page.ig) {
        let subs: unknown = null; let subsErr: string | null = null; let conv: unknown = null; let convErr: string | null = null;
        if (app) { try { subs = await graph(deps, 'GET', graphPath.appSubscriptions(app.id), { token: app.id + '|' + app.secret }); } catch (e) { subsErr = e instanceof GraphError ? e.code : 'error'; } } else subsErr = 'not_configured';
        try { conv = await graph(deps, 'GET', graphPath.igConvProbe(page.id), { token: page.token }); } catch (e) { convErr = e instanceof GraphError ? e.code : 'error'; }
        // the last Instagram message in: a delivery of the webhook, or a run of the DMs pull that brought one (2026-11-30-ig-dms-pull.md decision 7)
        const { data: lastIg } = await deps.db.from('cs_channel_events').select('received_at').in('object', ['instagram', 'dm_pull']).eq('status', 'ok').order('received_at', { ascending: false }).limit(1);
        igDm = igProbeOf(subs, subsErr, conv, convErr, Array.isArray(lastIg) && lastIg[0] ? lastIg[0].received_at : null, webhookUrl(deps.env));
        out.ig_probe = igDm;
      }
      await logEvent(deps, { object: 'probe', entry_id: page.id, status: 'ok', summary: { facebook: fb, instagram: ig, whatsapp: wa, ig_dm: igDm, fields: fields ?? null, scopes: scopes ? scopes.granted : null, token_valid: scopes ? scopes.valid : null } });
    }
  }
  return json(200, out);
}
async function connectStart(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const app = appOf(deps.env); if (!app) return json(503, { error: 'not_configured', configured: false });
  const channel = args.channel === 'instagram' ? 'instagram' : args.channel === 'messenger' || args.channel == null ? 'messenger' : null;
  if (!channel) return json(400, { error: 'bad_request', field: 'channel' });
  const state = randomText();
  const { error } = await deps.db.from('cs_oauth_states').insert({ state, verifier: randomText(48), channel, created_by: who.uid, created_at: deps.now() });
  if (error) return json(500, { error: 'failed' });
  return json(200, { result: 'ok', url: authUrl(app.id, redirectUri(deps.env), state, loginConfig(deps.env)), channel });
}
// the page linked: subscribed to the app's webhooks, kept in Vault, the channels connected
async function linkPage(deps: Deps, who: Who, page: Page) {
  try { await graph(deps, 'POST', graphPath.subscribe(page.id), { token: page.token, form: { subscribed_fields: SUBSCRIBED_FIELDS.join(',') } }); } catch (e) { return graphFail(e); }
  const before = await pageOf(deps); // another page linked before: its subscription goes (best effort), so only one page feeds the inbox
  if (before && before.id !== page.id) { try { await graph(deps, 'DELETE', graphPath.subscribe(before.id), { token: before.token }); } catch { /* the old token may be gone */ } }
  await secretSet(deps, { page, linked_by: who.uid, linked_at: deps.now() });
  const meta = { page_id: page.id, page_name: page.name, ig_id: page.ig?.id ?? null, ig_username: page.ig?.username ?? null, fields: SUBSCRIBED_FIELDS };
  const now = deps.now();
  await deps.db.from('cs_channels').update({ status: 'connected', number: page.name, since: now, meta, updated_at: now }).eq('id', 'messenger');
  await deps.db.from('cs_channels').update(page.ig ? { status: 'connected', number: page.ig.username ? '@' + page.ig.username : page.ig.id, since: now, meta, updated_at: now } : { status: 'disconnected', number: null, since: null, meta: { ...meta, note: 'no_instagram_account' }, updated_at: now }).eq('id', 'instagram');
  await logActivity(deps, who, 'cs.channel.connect', 'messenger', page.name + (page.ig ? ' + instagram' : ''));
  return json(200, { result: 'ok', linked: true, page: { id: page.id, name: page.name, ig: page.ig }, instagram: !!page.ig, channels: await channelsOf(deps) });
}
async function connectCallback(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const app = appOf(deps.env); if (!app) return json(503, { error: 'not_configured', configured: false });
  const code = typeof args.code === 'string' && /^[A-Za-z0-9._~#-]{8,2048}$/.test(args.code) ? args.code : null;
  const state = typeof args.state === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(args.state) ? args.state : null;
  if (!code) return json(400, { error: 'bad_request', field: 'code' });
  if (!state) return json(400, { error: 'bad_request', field: 'state' });
  const { data: found } = await deps.db.from('cs_oauth_states').select('state, created_at, used_at').eq('state', state).maybeSingle();
  const row = isObj(found) ? { createdAt: String(found.created_at ?? ''), used: !!found.used_at } : null;
  if (row && !row.used) await deps.db.from('cs_oauth_states').update({ used_at: deps.now() }).eq('state', state); // spent, whatever follows
  if (!row || row.used || Date.parse(deps.now()) - Date.parse(row.createdAt) > STATE_MINUTES * 60_000) return json(400, { error: 'bad_request', field: 'state' });
  let pages: Page[] = []; let seen = 0; let perms: { granted: string[]; declined: string[]; missing: string[] } | null = null;
  try {
    const short = await graph(deps, 'GET', graphPath.tokenExchange(app.id, redirectUri(deps.env), code) + encodeURIComponent(app.secret));
    if (typeof short.access_token !== 'string' || !short.access_token) throw new GraphError('graph_no_token');
    const long = await graph(deps, 'GET', graphPath.longLived(app.id) + encodeURIComponent(app.secret) + '&fb_exchange_token=' + encodeURIComponent(short.access_token));
    const userToken = typeof long.access_token === 'string' && long.access_token ? long.access_token : short.access_token;
    const accounts = await graph(deps, 'GET', graphPath.accounts(), { token: userToken });
    pages = pagesOf(accounts); seen = tokenlessCount(accounts);
    if (!pages.length) { // a page owned by a Business Portfolio: through the portfolio's pages (business_management), best effort
      const found: Page[][] = [];
      try {
        for (const biz of businessIdsOf(await graph(deps, 'GET', graphPath.businesses(), { token: userToken }))) {
          for (const kind of ['owned', 'client']) { try { found.push(pagesOf(await graph(deps, 'GET', graphPath.businessPages(biz, kind), { token: userToken }))); } catch { /* not this kind */ } }
        }
      } catch { /* no business_management */ }
      pages = mergePages(...found);
    }
    if (!pages.length) { try { perms = permissionsOf(await graph(deps, 'GET', graphPath.permissions(), { token: userToken })); } catch { perms = null; } }
  } catch (e) { return graphFail(e); }
  // nothing to link: the diagnosis for the admin — how many pages came without a token, the permissions granted / declined / missing (names only)
  if (!pages.length) return json(400, { error: 'no_pages', seen, granted: perms?.granted ?? null, declined: perms?.declined ?? null, missing: perms?.missing ?? null });
  if (pages.length === 1) return linkPage(deps, who, pages[0]);
  await secretSet(deps, { page: (await pageOf(deps)) ?? null, candidates: pages });
  return json(200, { result: 'choose', pages: publicPages(pages) });
}
async function connectPick(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const id = typeof args.page_id === 'string' && /^\d{1,30}$/.test(args.page_id) ? args.page_id : null;
  if (!id) return json(400, { error: 'bad_request', field: 'page_id' });
  const s = await secretGet(deps); const page = (Array.isArray(s?.candidates) ? s!.candidates! : []).find((p) => isObj(p) && p.id === id && typeof p.token === 'string');
  if (!page) return json(404, { error: 'not_found' });
  return linkPage(deps, who, page);
}
async function disconnect(deps: Deps, who: Who) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const page = await pageOf(deps);
  if (page) { try { await graph(deps, 'DELETE', graphPath.subscribe(page.id), { token: page.token }); } catch { /* best effort: the token may be gone already */ } }
  await secretSet(deps, null);
  const now = deps.now();
  await deps.db.from('cs_channels').update({ status: 'disconnected', number: null, since: null, meta: {}, updated_at: now }).in('id', ['messenger', 'instagram']);
  await logActivity(deps, who, 'cs.channel.disconnect', 'messenger', page ? page.name : null);
  return json(200, { result: 'ok', linked: false, channels: await channelsOf(deps) });
}

// the member's queued message with its conversation (a Meta channel, the member's own row)
async function queuedOf(deps: Deps, who: Who, args: Json) {
  const id = typeof args.message_id === 'string' && UUID.test(args.message_id) ? args.message_id : null;
  if (!id) return { res: json(400, { error: 'bad_request', field: 'message_id' }) };
  const { data: m } = await deps.db.from('cs_messages').select('id, conversation_id, kind, text, author, delivery, meta').eq('id', id).maybeSingle();
  if (!isObj(m)) return { res: json(404, { error: 'not_found' }) };
  if (m.kind !== 'out' || m.delivery !== 'queued') return { res: json(409, { error: 'not_queued', delivery: m.delivery ?? null }) };
  if (!who.admin && m.author && m.author !== who.uid) return { res: json(401, { error: 'unauthorized' }) };
  const { data: v } = await deps.db.from('cs_conversations').select('id, seg, platform, channel, external_id, status, assignee').eq('id', m.conversation_id).maybeSingle();
  if (!isObj(v) || !canSee(who, v)) return { res: json(404, { error: 'not_found' }) };
  if (v.channel !== 'messenger' && v.channel !== 'instagram') return { res: json(400, { error: 'bad_request', field: 'channel' }) };
  return { msg: m, conv: v };
}
async function lastIncomingComment(deps: Deps, convId: string) {
  const { data } = await deps.db.from('cs_messages').select('id, external_id, meta, created_at').eq('conversation_id', convId).eq('kind', 'in').order('created_at', { ascending: false }).limit(1);
  const r = Array.isArray(data) ? data[0] : null;
  return isObj(r) && r.external_id ? String(r.external_id) : null;
}
async function settle(deps: Deps, msg: Json, patch: Json) {
  const { error } = await deps.db.from('cs_messages').update(patch).eq('id', msg.id);
  if (error?.code === '23505' && 'external_id' in patch) { // the echo of this very send landed first and holds the id: keep the delivery only
    const rest: Json = {}; for (const k of Object.keys(patch)) if (k !== 'external_id') rest[k] = patch[k];
    const again = await deps.db.from('cs_messages').update(rest).eq('id', msg.id);
    if (!again.error) return;
    throw new Error('cs_messages: ' + (again.error.code ?? 'update'));
  }
  if (error) throw new Error('cs_messages: ' + (error.code ?? 'update'));
}
async function deliver(deps: Deps, who: Who, args: Json, mode: 'send' | 'private') {
  if (!who.reply) return json(401, { error: 'unauthorized' });
  const q = await queuedOf(deps, who, args); if (q.res) return q.res;
  const { msg, conv } = q as { msg: Json; conv: Json };
  const page = await pageOf(deps); if (!page) return json(503, { error: 'not_linked' });
  const meta = isObj(msg.meta) ? msg.meta : {};
  try {
    let out: Json;
    if (conv.seg === 'comments') {
      const commentId = await lastIncomingComment(deps, conv.id);
      if (!commentId) return json(409, { error: 'no_comment' });
      out = mode === 'private'
        ? await graph(deps, 'POST', graphPath.send(), { token: page.token, body: privateReplyBody(commentId, msg.text) })
        : await graph(deps, 'POST', graphPath.commentReply(commentId, conv.platform), { token: page.token, body: { message: msg.text } });
      const id = typeof out.id === 'string' ? out.id : typeof out.message_id === 'string' ? out.message_id : null;
      await settle(deps, msg, { delivery: 'sent', external_id: id, meta: { ...meta, ...(mode === 'private' ? { private: true } : { reply_to_comment: commentId }) } });
      await logActivity(deps, who, mode === 'private' ? 'cs.channel.private' : 'cs.channel.send', conv.id, conv.platform);
      return json(200, { result: 'ok', delivery: 'sent', external_id: id, private: mode === 'private' });
    }
    if (mode === 'private') return json(400, { error: 'bad_request', field: 'conversation' });
    if (!conv.external_id) return json(409, { error: 'no_thread' });
    // phase 13 T3 (decision 6): the member's attachment (cs-media/<their uid>/…) by a signed link — Messenger images and files, Instagram
    // images only; a caption that is not the placeholder follows as a second text message
    if (isObj(meta.media) && typeof meta.media.path === 'string') {
      if (!meta.media.path.startsWith((msg.author ?? '') + '/') && !who.admin) return json(401, { error: 'unauthorized' });
      const kind = attachmentKind(meta.media.type); if (!kind) return json(400, { error: 'bad_request', field: 'media' });
      if (conv.platform === 'instagram' && kind !== 'image') return json(400, { error: 'ig_file' });
      const { data: sg } = await deps.db.storage.from('cs-media').createSignedUrl(meta.media.path, 3600);
      if (!sg?.signedUrl) return json(409, { error: 'no_media' });
      out = await graph(deps, 'POST', graphPath.send(), { token: page.token, body: attachmentBody(String(conv.external_id), kind, sg.signedUrl) });
      const mid = typeof out.message_id === 'string' ? out.message_id : null;
      const caption = String(msg.text ?? ''); if (caption && !caption.startsWith('📎')) { try { await graph(deps, 'POST', graphPath.send(), { token: page.token, body: sendBody(String(conv.external_id), caption) }); } catch { /* the attachment went; the caption is best effort */ } }
      await settle(deps, msg, { delivery: 'sent', external_id: mid });
      await logActivity(deps, who, 'cs.channel.send', conv.id, conv.platform + ' · media');
      return json(200, { result: 'ok', delivery: 'sent', external_id: mid, media: true });
    }
    out = await graph(deps, 'POST', graphPath.send(), { token: page.token, body: sendBody(String(conv.external_id), msg.text) });
    const id = typeof out.message_id === 'string' ? out.message_id : null;
    await settle(deps, msg, { delivery: 'sent', external_id: id });
    await logActivity(deps, who, 'cs.channel.send', conv.id, conv.platform);
    return json(200, { result: 'ok', delivery: 'sent', external_id: id });
  } catch (e) {
    if (!(e instanceof GraphError)) throw e;
    await settle(deps, msg, { delivery: 'failed', meta: { ...meta, error: e.code } });
    await logActivity(deps, who, 'cs.channel.failed', conv.id, e.code);
    return json(502, { error: e.code, status: e.status, delivery: 'failed' });
  }
}
async function commentHide(deps: Deps, who: Who, args: Json) {
  if (!who.reply) return json(401, { error: 'unauthorized' });
  const id = typeof args.conversation_id === 'string' && UUID.test(args.conversation_id) ? args.conversation_id : null;
  if (!id) return json(400, { error: 'bad_request', field: 'conversation_id' });
  const { data: v } = await deps.db.from('cs_conversations').select('id, seg, platform, channel, assignee').eq('id', id).maybeSingle();
  if (!isObj(v) || !canSee(who, v)) return json(404, { error: 'not_found' });
  if (v.seg !== 'comments') return json(400, { error: 'bad_request', field: 'conversation' });
  const page = await pageOf(deps); if (!page) return json(503, { error: 'not_linked' });
  const commentId = await lastIncomingComment(deps, id); if (!commentId) return json(409, { error: 'no_comment' });
  try { await graph(deps, 'POST', graphPath.commentHide(commentId), { token: page.token, body: hideBody(v.platform) }); } catch (e) { return graphFail(e); }
  await deps.db.from('cs_messages').insert({ conversation_id: id, kind: 'event', text: 'التعليق اتخفى من على البوست', author: who.uid, delivery: null, meta: { hidden: commentId }, created_at: deps.now() });
  await logActivity(deps, who, 'cs.channel.hide', id, v.platform);
  return json(200, { result: 'ok', hidden: commentId });
}
// 29 Nov (Safwat — «امسح مجموعة كومنتات» → «من الفيسبوك والسيستم»): the members' bulk delete. cs.manage F (or the admin), on the
// comments conversations they see, DELETE_MAX a call: each thread's comments are deleted on Facebook / Instagram (the customer's first,
// then the page's own replies in it — a private reply is a DM, left alone; one Meta says is gone already counts as deleted), then
// 0176 cs_comments_drop takes what went off the inbox — a thread whose customer comments all went goes whole. A thread with a comment
// Meta refused stays with it (failed, its code). Nothing in the log but counts.
const DELETE_MAX = 25;
async function commentsDelete(deps: Deps, who: Who, args: Json) {
  if (!(await who.manage())) return json(401, { error: 'unauthorized' });
  const ids = Array.isArray(args.conversation_ids) ? [...new Set((args.conversation_ids as unknown[]).filter((x): x is string => typeof x === 'string' && UUID.test(x)))] : [];
  if (!ids.length || ids.length > DELETE_MAX) return json(400, { error: 'bad_request', field: 'conversation_ids' });
  const page = await pageOf(deps); if (!page) return json(503, { error: 'not_linked' });
  const { data: found } = await deps.db.from('cs_conversations').select('id, seg, platform, channel, assignee').in('id', ids);
  const convs = (Array.isArray(found) ? found : []).filter((v: Json) => isObj(v) && v.seg === 'comments' && canSee(who, v));
  const failed: Json[] = ids.filter((id) => !convs.some((v: Json) => v.id === id)).map((id) => ({ id, error: 'not_found' }));
  const { data: msgs } = convs.length ? await deps.db.from('cs_messages').select('id, conversation_id, kind, external_id, meta').in('conversation_id', convs.map((v: Json) => v.id)) : { data: [] };
  const gone: string[] = []; const done: string[] = [];
  for (const v of convs) {
    const t = deleteTargetsOf((Array.isArray(msgs) ? msgs : []).filter((m: Json) => m.conversation_id === v.id));
    let refused: string | null = null;
    for (const id of [...t.theirs, ...t.ours]) {
      try { await graph(deps, 'DELETE', graphPath.commentDelete(id), { token: page.token }); gone.push(id); }
      catch (e) {
        if (!(e instanceof GraphError)) throw e;
        if (goneCode(e.code, e.status)) gone.push(id);
        else if (t.theirs.includes(id)) refused ??= e.code; // the page's own reply that would not go stays on the post, the thread still goes
      }
    }
    if (refused) failed.push({ id: v.id, error: refused }); else done.push(String(v.id));
  }
  if (gone.length) await dropComments(deps, gone);
  await logActivity(deps, who, 'cs.comment.delete', 'comments', done.length + ' · ' + gone.length);
  const status = done.length || !failed.length ? 200 : 502;
  return json(status, { result: failed.length ? (done.length ? 'partial' : 'failed') : 'ok', deleted: done, comments: gone.length, failed });
}

// ---------------------------------------------------------------- entry

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') {
    const u = new URL(req.url); const token = (deps.env.META_VERIFY_TOKEN ?? '').trim();
    if (u.searchParams.get('hub.mode') === 'subscribe' && token && u.searchParams.get('hub.verify_token') === token && u.searchParams.get('hub.challenge')) {
      return new Response(String(u.searchParams.get('hub.challenge')).slice(0, 200), { status: 200, headers: { 'Content-Type': 'text/plain' } });
    }
    return json(403, { error: 'verify_failed' });
  }
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!req.headers.get('authorization') && req.headers.get('x-hub-signature-256')) return webhook(req, deps);
  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  const args: Json = isObj(body) ? body : {};
  const action = typeof args.action === 'string' ? args.action : '';
  // the cron (decision 18): the sync secret of 0008 (Vault), the comments pull and the Instagram DMs pull (0181) only — never a member's action
  const syncSecret = req.headers.get('x-sync-secret');
  if (syncSecret && !req.headers.get('authorization')) {
    if (!CRON_ACTIONS.includes(action) || !(await syncAllowed(deps, syncSecret))) return json(401, { error: 'unauthorized' });
    try { return action === 'meta_pull' ? await metaPull(deps) : action === 'dms_pull' ? await dmsPull(deps) : await commentsPull(deps); } catch (e) { console.error('cs-channel ' + action + ': ' + String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200)); return json(500, { error: 'failed' }); }
  }
  const who = await whoIs(req, deps);
  if (!who) return json(401, { error: 'unauthorized' });
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  try {
    if (action === 'status') return await status(deps, who);
    if (action === 'connect_start') return await connectStart(deps, who, args);
    if (action === 'connect_callback') return await connectCallback(deps, who, args);
    if (action === 'connect_pick') return await connectPick(deps, who, args);
    if (action === 'disconnect') return await disconnect(deps, who);
    if (action === 'send') return await deliver(deps, who, args, 'send');
    if (action === 'comment_private') return await deliver(deps, who, args, 'private');
    if (action === 'comments_pull') return who.admin ? await commentsPull(deps) : json(401, { error: 'unauthorized' }); // the admin, by hand
    if (action === 'dms_pull') return who.admin ? await dmsPull(deps) : json(401, { error: 'unauthorized' }); // the admin, by hand
    if (action === 'comments_delete') return await commentsDelete(deps, who, args);
    return await commentHide(deps, who, args);
  } catch (e) {
    console.error('cs-channel ' + action + ': ' + String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200));
    return json(500, { error: 'failed' });
  }
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let service: Db = null;
function realDeps(): Deps {
  const env = Deno.env.toObject();
  service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  return {
    env, db: service, now: () => new Date().toISOString(),
    userDb: (jwt) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } }),
    userId: async (jwt) => { const { data, error } = await service.auth.getUser(jwt); return error ? null : data?.user?.id ?? null; },
  };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve((req) => handler(req, realDeps()));
